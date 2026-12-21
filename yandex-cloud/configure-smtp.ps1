param(
  [string]$FunctionName = "group-1091-api"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command yc -ErrorAction SilentlyContinue)) {
  throw "Не найден Yandex Cloud CLI (yc). Установите его и выполните 'yc init'."
}

Write-Host "Выберите почтовый сервер для отправки кодов подтверждения:" -ForegroundColor Cyan
Write-Host "[1] Яндекс Почта (smtp.yandex.ru:465) — рекомендуется для РФ"
Write-Host "[2] Mail.ru (smtp.mail.ru:465)"
Write-Host "[3] Gmail (smtp.gmail.com:465)"
Write-Host "[4] Yandex Cloud Postbox (postbox.cloud.yandex.net:465)"
Write-Host "[5] Другой SMTP-сервер"
$choice = (Read-Host "Введите номер (1-5)").Trim()

switch ($choice) {
  "1" { $smtpHost = "smtp.yandex.ru"; $smtpPort = "465" }
  "2" { $smtpHost = "smtp.mail.ru"; $smtpPort = "465" }
  "3" { $smtpHost = "smtp.gmail.com"; $smtpPort = "465" }
  "4" { $smtpHost = "postbox.cloud.yandex.net"; $smtpPort = "465" }
  "5" {
    $smtpHost = (Read-Host "SMTP_HOST").Trim()
    $smtpPort = (Read-Host "SMTP_PORT (обычно 465 или 587)").Trim()
  }
  default { throw "Неверный выбор." }
}

$smtpUser = (Read-Host "Логин SMTP (обычно ваш email, напр. mybox@yandex.ru)").Trim()
$smtpFrom = (Read-Host "От кого отправлять (Enter = $smtpUser)").Trim()
if (-not $smtpFrom) { $smtpFrom = $smtpUser }

$securePass = Read-Host "Пароль приложения SMTP (ввод скрыт — НЕ обычный пароль от почты!)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePass)
try {
  $smtpPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}
if (-not $smtpUser -or -not $smtpPass -or -not $smtpHost) {
  throw "SMTP_HOST, SMTP_USER и SMTP_PASS обязательны."
}

$versions = yc serverless function version list --function-name $FunctionName --format json | ConvertFrom-Json
$latest = ($versions | Sort-Object created_at -Descending | Select-Object -First 1)
if (-not $latest) { throw "Не найдена версия функции $FunctionName." }
$ver = yc serverless function version get $latest.id --format json | ConvertFrom-Json

$envDict = @{}
foreach ($p in $ver.environment.PSObject.Properties) {
  $val = if ($p.Name -eq 'YDB_ENDPOINT') { ($p.Value -replace '/+$', '') } else { $p.Value }
  $envDict[$p.Name] = $val
}
$envDict['SMTP_HOST'] = $smtpHost
$envDict['SMTP_PORT'] = $smtpPort
$envDict['SMTP_USER'] = $smtpUser
$envDict['SMTP_PASS'] = $smtpPass
$envDict['SMTP_FROM'] = $smtpFrom

$envArg = ($envDict.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ','

$funcDir = Join-Path $PSScriptRoot "function"
$zipPath = Join-Path $env:TEMP "group-1091-api-smtp.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$funcFiles = @(
  (Join-Path $funcDir "index.js"),
  (Join-Path $funcDir "auth.js"),
  (Join-Path $funcDir "db.js"),
  (Join-Path $funcDir "mailer.js"),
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

Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
$smtpPass = $null

Write-Host "`nSMTP успешно подключён к $FunctionName!" -ForegroundColor Green
Write-Host "Отправка 6-значных кодов подтверждения при регистрации активна." -ForegroundColor Cyan
