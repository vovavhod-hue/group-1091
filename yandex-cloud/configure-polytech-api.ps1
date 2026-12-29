param(
  [string]$FunctionName = "group-1091-api"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command yc -ErrorAction SilentlyContinue)) {
  throw "Не найден Yandex Cloud CLI (yc). Установите его и выполните 'yc init'."
}

Write-Host "Подключение ключа API polytech-schedule.ru (X-Api-Key) к $FunctionName" -ForegroundColor Cyan
Write-Host "Ключ запрашивается у администратора polytech-schedule.ru (см. /llms.txt)." -ForegroundColor DarkGray
Write-Host "Совет: в Windows PowerShell вставляйте ключ правой кнопкой мыши (не Ctrl+V)." -ForegroundColor DarkGray

$secureKey = Read-Host "POLYTECH_API_KEY (ввод скрыт)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
  $rawKey = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
$apiKey = ($rawKey -replace '\s+', '')
$rawKey = $null

if (-not $apiKey -or $apiKey.Length -lt 16) {
  throw "Ключ пустой или слишком короткий."
}
if ($apiKey -notmatch '^[\x21-\x7E]+$' -or $apiKey -match ',') {
  throw "В ключе обнаружены недопустимые символы или запятая."
}
Write-Host "Принят ключ длиной $($apiKey.Length) символов (содержимое скрыто)." -ForegroundColor DarkGray

$versions = yc serverless function version list --function-name $FunctionName --format json | ConvertFrom-Json
$latest = ($versions | Sort-Object created_at -Descending | Select-Object -First 1)
if (-not $latest) { throw "Не найдена версия функции $FunctionName." }
$ver = yc serverless function version get $latest.id --format json | ConvertFrom-Json

$envDict = @{}
foreach ($p in $ver.environment.PSObject.Properties) {
  $val = if ($p.Name -eq 'YDB_ENDPOINT') { ($p.Value -replace '/+$', '') } else { $p.Value }
  $envDict[$p.Name] = $val
}
$envDict['POLYTECH_API_KEY'] = $apiKey

$envArg = ($envDict.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ','

$funcDir = Join-Path $PSScriptRoot "function"
$zipPath = Join-Path $env:TEMP "group-1091-api-polytech.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$funcFiles = @(
  (Join-Path $funcDir "index.js"),
  (Join-Path $funcDir "auth.js"),
  (Join-Path $funcDir "db.js"),
  (Join-Path $funcDir "mailer.js"),
  (Join-Path $funcDir "telegram.js"),
  (Join-Path $funcDir "sheets.js"),
  (Join-Path $funcDir "push.js"),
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
  --service-account-id $ver.service_account_id `
  --environment $envArg | Out-Null
$ycExit = $LASTEXITCODE

Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
$apiKey = $null

if ($ycExit -ne 0) {
  throw "Не удалось обновить функцию $FunctionName (код $ycExit). Ключ НЕ подключён."
}

Write-Host "`nPOLYTECH_API_KEY успешно подключён к $FunctionName!" -ForegroundColor Green
Write-Host "Теперь в разделе «Расписание» доступна кнопка синхронизации преподавателей и кабинетов с ИСПО." -ForegroundColor Cyan
