param(
  [string]$FunctionName = "group-1091-api"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command yc -ErrorAction SilentlyContinue)) {
  throw "Не найден Yandex Cloud CLI (yc). Установите его и выполните 'yc init'."
}

Write-Host "Подключение Telegram-бота к $FunctionName" -ForegroundColor Cyan
Write-Host "1. Откройте @BotFather в Telegram -> /newbot -> скопируйте токен бота." -ForegroundColor DarkGray
Write-Host "2. Добавьте бота в чат группы и узнайте Chat ID (например через @userinfobot или @RawDataBot)." -ForegroundColor DarkGray
Write-Host "Совет: в Windows PowerShell вставляйте токен правой кнопкой мыши (не Ctrl+V)." -ForegroundColor DarkGray

$secureToken = Read-Host "TELEGRAM_BOT_TOKEN (ввод скрыт)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
  $rawToken = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
$botToken = ($rawToken -replace '\s+', '')
$rawToken = $null

if (-not $botToken) {
  throw "Токен пустой."
}
if ($botToken -notmatch '^\d+:[A-Za-z0-9_-]{20,}$') {
  throw "Неверный формат токена Telegram. Токен от @BotFather выглядит как 123456789:AAH..."
}
Write-Host "Принят токен длиной $($botToken.Length) символов (содержимое скрыто)." -ForegroundColor DarkGray

$versions = yc serverless function version list --function-name $FunctionName --format json | ConvertFrom-Json
$latest = ($versions | Sort-Object created_at -Descending | Select-Object -First 1)
if (-not $latest) { throw "Не найдена версия функции $FunctionName." }
$ver = yc serverless function version get $latest.id --format json | ConvertFrom-Json

$envDict = @{}
foreach ($p in $ver.environment.PSObject.Properties) {
  $val = if ($p.Name -eq 'YDB_ENDPOINT') { ($p.Value -replace '/+$', '') } else { $p.Value }
  $envDict[$p.Name] = $val
}
$envDict['TELEGRAM_BOT_TOKEN'] = $botToken

$envArg = ($envDict.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ','

$funcDir = Join-Path $PSScriptRoot "function"
$zipPath = Join-Path $env:TEMP "group-1091-api-tg.zip"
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
$botToken = $null

if ($ycExit -ne 0) {
  throw "Не удалось обновить функцию $FunctionName (код $ycExit). Telegram НЕ подключён."
}

Write-Host "`nTelegram-бот успешно подключён к $FunctionName!" -ForegroundColor Green
Write-Host "Откройте «Настройки» на сайте, укажите Chat ID, включите нужные уведомления и нажмите «Отправить тест»." -ForegroundColor Cyan
