param(
  [string]$BucketName = "",
  [string]$FunctionName = "group-1091-api",
  [string]$DbName = "group-1091-db",
  [string]$ServiceAccountName = "group-1091-sa",
  [string]$AdminEmail = "vovavhod@gmail.com",
  [string]$AdminName = "Выходец Владимир"
)

$ErrorActionPreference = "Stop"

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
$saJson = yc iam service-account get $ServiceAccountName --format json 2>$null
if (-not $saJson) {
  yc iam service-account create --name $ServiceAccountName --description "SA для портала группы 24290907/1091" | Out-Null
  $saJson = yc iam service-account get $ServiceAccountName --format json
}
$saId = ($saJson | ConvertFrom-Json).id
yc resource-manager folder add-access-binding $folderId --role ydb.editor --subject "serviceAccount:$saId" 2>$null | Out-Null

# 2. YDB Serverless
Write-Host "[2/5] Создаём/проверяем YDB Serverless ($DbName)..." -ForegroundColor Yellow
$dbJson = yc ydb database get $DbName --format json 2>$null
if (-not $dbJson) {
  yc ydb database create $DbName --serverless | Out-Null
  $dbJson = yc ydb database get $DbName --format json
}
$db = $dbJson | ConvertFrom-Json
$ydbEndpoint = $db.endpoint -replace '^grpcs://', ''
$ydbDatabase = $db.database_path
if (-not $ydbDatabase -and $db.endpoint -match '\?database=(.+)$') {
  $ydbDatabase = $matches[1]
  $ydbEndpoint = ($db.endpoint -replace '^grpcs://', '' -replace '\?.*$', '')
}
Write-Host "YDB endpoint: $ydbEndpoint | database: $ydbDatabase" -ForegroundColor Green

# 3. Package & Deploy Cloud Function
Write-Host "[3/5] Собираем и публикуем Cloud Function ($FunctionName)..." -ForegroundColor Yellow
$funcDir = Join-Path $PSScriptRoot "function"

$authSecretBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($authSecretBytes)
$authSecret = [Convert]::ToBase64String($authSecretBytes) -replace '[^a-zA-Z0-9]', ''

$funcJson = yc serverless function get $FunctionName --format json 2>$null
if (-not $funcJson) {
  yc serverless function create --name $FunctionName --description "API портала 24290907/1091" | Out-Null
}

$zipPath = Join-Path $env:TEMP "group-1091-api.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$funcFiles = @(
  (Join-Path $funcDir "index.js"),
  (Join-Path $funcDir "auth.js"),
  (Join-Path $funcDir "db.js"),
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
yc storage bucket create --name $BucketName --public-read --default-storage-class standard 2>$null | Out-Null
yc storage bucket update --name $BucketName --website-settings '{"index":"index.html","error":"index.html"}' | Out-Null

$distDir = Join-Path $repoRoot "dist"
Get-ChildItem -Recurse -File $distDir | ForEach-Object {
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
  yc storage s3api put-object --bucket $BucketName --key $rel --body $_.FullName --content-type $ct | Out-Null
}
Pop-Location

Write-Host "`nГОТОВО!" -ForegroundColor Green
Write-Host "Сайт (РФ, без VPN): https://$BucketName.website.yandexcloud.net" -ForegroundColor Cyan
Write-Host "API-функция:        $apiUrl" -ForegroundColor Cyan
Write-Host "Вход админа:        $AdminEmail" -ForegroundColor Cyan
