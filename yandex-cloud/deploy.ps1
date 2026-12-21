param(
  [string]$BucketName = "",
  [string]$FunctionName = "group-1091-api",
  [string]$DbName = "group-1091-db",
  [string]$ServiceAccountName = "group-1091-sa",
  [string]$AdminEmail = "vovavhod@gmail.com",
  [string]$AdminName = "Выходец Владимир"
)

$ErrorActionPreference = "Stop"

# Безопасный вызов yc в PowerShell 5.1 (stderr не обрывает скрипт при $ErrorActionPreference = "Stop")
function Invoke-YcTry {
  param([string[]]$YcArgs)
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $out = & yc @YcArgs 2>$null
    if ($LASTEXITCODE -eq 0) { return ($out -join "`n") }
    return $null
  } finally {
    $ErrorActionPreference = $prev
  }
}

if (-not (Get-Command yc -ErrorAction SilentlyContinue)) {
  throw "Не найден Yandex Cloud CLI (yc). Установите его по инструкции в yandex-cloud/DEPLOY.md и выполните 'yc init'."
}

if (-not $BucketName) {
  $BucketName = Read-Host "Введите уникальное имя бакета (латиница, цифры, дефис, напр. group-1091-portal-vova)"
}
$BucketName = $BucketName.Trim().ToLower()
if (-not $BucketName) { throw "Имя бакета не может быть пустым." }

$securePwd = Read-Host "Введите пароль администратора для $AdminEmail (ввод скрыт)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePwd)
try {
  $AdminPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
if ($AdminPassword.Length -lt 6) {
  throw "Пароль должен быть минимум 6 символов."
}

$folderId = (yc config get folder-id).Trim()
if (-not $folderId) {
  throw "Не задан folder-id. Выполните 'yc init'."
}
Write-Host "Используем каталог Yandex Cloud: $folderId" -ForegroundColor Cyan

# 1. Service account
Write-Host "`n[1/5] Настраиваем сервисный аккаунт $ServiceAccountName..." -ForegroundColor Yellow
$saJson = Invoke-YcTry @('iam', 'service-account', 'get', $ServiceAccountName, '--format', 'json')
if (-not $saJson) {
  yc iam service-account create --name $ServiceAccountName --description "SA для портала группы 24290907/1091" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Не удалось создать сервисный аккаунт." }
  $saJson = yc iam service-account get $ServiceAccountName --format json
}
$saId = ($saJson | ConvertFrom-Json).id
[void](Invoke-YcTry @('resource-manager', 'folder', 'add-access-binding', $folderId, '--role', 'ydb.editor', '--subject', "serviceAccount:$saId"))

# 2. YDB Serverless
Write-Host "[2/5] Создаём/проверяем YDB Serverless ($DbName)..." -ForegroundColor Yellow
$dbJson = Invoke-YcTry @('ydb', 'database', 'get', $DbName, '--format', 'json')
if (-not $dbJson) {
  yc ydb database create $DbName --serverless | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Не удалось создать YDB Serverless." }
  $dbJson = yc ydb database get $DbName --format json
}
$db = $dbJson | ConvertFrom-Json
$ydbEndpoint = ($db.endpoint -replace '^grpcs?://', '' -replace '\?.*$', '' -replace '/+$', '')
$ydbDatabase = $db.database_path
if (-not $ydbDatabase -and $db.endpoint -match '\?database=(.+)$') {
  $ydbDatabase = $matches[1]
}
Write-Host "YDB endpoint: $ydbEndpoint | database: $ydbDatabase" -ForegroundColor Green

# 3. Package & Deploy Cloud Function
Write-Host "[3/5] Собираем и публикуем Cloud Function ($FunctionName)..." -ForegroundColor Yellow
$funcDir = Join-Path $PSScriptRoot "function"

$authSecretBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($authSecretBytes)
$authSecret = [Convert]::ToBase64String($authSecretBytes) -replace '[^a-zA-Z0-9]', ''

$funcJson = Invoke-YcTry @('serverless', 'function', 'get', $FunctionName, '--format', 'json')
if (-not $funcJson) {
  yc serverless function create --name $FunctionName --description "API портала 24290907/1091" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Не удалось создать Cloud Function." }
}

$zipPath = Join-Path $env:TEMP "group-1091-api.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$funcFiles = @(
  (Join-Path $funcDir "index.js"),
  (Join-Path $funcDir "auth.js"),
  (Join-Path $funcDir "db.js"),
  (Join-Path $funcDir "mailer.js"),
  (Join-Path $funcDir "telegram.js"),
  (Join-Path $funcDir "package.json")
)
Compress-Archive -Path $funcFiles -DestinationPath $zipPath -Force

yc serverless function version create `
  --function-name $FunctionName `
  --runtime nodejs22 `
  --entrypoint index.handler `
  --memory 256m `
  --execution-timeout 15s `
  --source-path $zipPath `
  --service-account-id $saId `
  --environment "YDB_ENDPOINT=$ydbEndpoint,YDB_DATABASE=$ydbDatabase,YDB_METADATA_CREDENTIALS=1,AUTH_SECRET=$authSecret,ADMIN_EMAIL=$AdminEmail,ADMIN_NAME=$AdminName,ADMIN_PASSWORD=$AdminPassword" | Out-Null
if ($LASTEXITCODE -ne 0) {
  Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
  throw "Не удалось создать версию Cloud Function."
}

Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
$AdminPassword = $null

yc serverless function allow-unauthenticated-invoke $FunctionName | Out-Null
$funcInfo = yc serverless function get $FunctionName --format json | ConvertFrom-Json
$apiUrl = $funcInfo.http_invoke_url
Write-Host "API URL: $apiUrl" -ForegroundColor Green

# 4. Build frontend pointed at Yandex Cloud API
Write-Host "[4/5] Собираем фронтенд с VITE_API_URL=$apiUrl..." -ForegroundColor Yellow
$repoRoot = Split-Path $PSScriptRoot -Parent
Push-Location $repoRoot
$env:VITE_API_URL = $apiUrl
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Ошибка сборки фронтенда" }
Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue

# 5. Create Object Storage bucket & upload dist/
Write-Host "[5/5] Создаём бакет $BucketName и загружаем сайт..." -ForegroundColor Yellow
[void](Invoke-YcTry @('storage', 'bucket', 'create', '--name', $BucketName, '--public-read', '--default-storage-class', 'standard'))
$wsFile = Join-Path $env:TEMP "group-1091-website.json"
'{"index":"index.html","error":"index.html"}' | Set-Content -Path $wsFile -Encoding Ascii -NoNewline
yc storage bucket update --name $BucketName --website-settings-from-file $wsFile | Out-Null
Remove-Item $wsFile -Force -ErrorAction SilentlyContinue
if ($LASTEXITCODE -ne 0) {
  Write-Host "Предупреждение: настройте статический веб-сайт для бакета $BucketName в консоли Object Storage (index.html / index.html)." -ForegroundColor DarkYellow
}

$distDir = Join-Path $repoRoot "dist"
Push-Location $distDir
Get-ChildItem -Recurse -File . | ForEach-Object {
  $rel = $_.FullName.Substring($distDir.Length + 1).Replace('\', '/')
  $ext = $_.Extension.ToLower()
  $ct = switch ($ext) {
    ".html" { "text/html; charset=utf-8" }
    ".js"   { "application/javascript; charset=utf-8" }
    ".css"  { "text/css; charset=utf-8" }
    ".svg"  { "image/svg+xml" }
    ".png"  { "image/png" }
    ".woff2"{ "font/woff2" }
    ".woff" { "font/woff" }
    ".webmanifest" { "application/manifest+json; charset=utf-8" }
    default { "application/octet-stream" }
  }
  yc storage s3api put-object --bucket $BucketName --key $rel --body $rel --content-type $ct | Out-Null
  if ($LASTEXITCODE -ne 0) { Pop-Location; Pop-Location; throw "Не удалось загрузить файл $rel" }
}
Pop-Location
Pop-Location

Write-Host "`nГОТОВО!" -ForegroundColor Green
Write-Host "Сайт (РФ, без VPN): https://$BucketName.website.yandexcloud.net" -ForegroundColor Cyan
Write-Host "API-функция:        $apiUrl" -ForegroundColor Cyan
Write-Host "Вход админа:        $AdminEmail" -ForegroundColor Cyan
