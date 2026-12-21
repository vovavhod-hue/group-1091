# Развёртывание на Yandex Cloud (100% в РФ, без VPN, Free Tier 0 ₽/мес)

Этот каталог содержит готовый бэкенд и скрипт развёртывания портала группы `24290907/1091` на:
- **Yandex Object Storage** — статический хостинг сайта (`dist/`)
- **Yandex Cloud Functions** (Node.js 22) — API, регистрация, вход и проверка ролей (`admin` / `starosta` / `deputy` / `student`)
- **YDB Serverless** — облачная база данных в `ru-central1` (таблицы и группа `24290907/1091` создаются автоматически при первом запросе!)

Все три сервиса укладываются в постоянный бесплатный уровень (**Free Tier** Yandex Cloud) для учебной группы.

## Что нужно сделать один раз

1. Создай аккаунт и платёжный аккаунт (бесплатный Free Tier / стартовый грант) на [yandex.cloud](https://yandex.cloud).
2. Установи **Yandex Cloud CLI (`yc`)** в PowerShell:
   ```powershell
   iex (New-Object System.Net.WebClient).DownloadString('https://storage.yandexcloud.net/yandexcloud-yc/install.ps1')
   ```
   Перезапусти терминал и выполни:
   ```powershell
   yc init
   ```
   *(выбери своё облако, каталог и зону по умолчанию `ru-central1-a`)*
3. Из корня проекта запусти скрипт развёртывания:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\yandex-cloud\deploy.ps1
   ```
   Скрипт спросит:
   - имя бакета (например `group-1091-portal-твойник`) — должно быть уникальным во всём Yandex Cloud,
   - твой пароль администратора (`vovavhod@gmail.com`) — вводится скрыто и **нигде не сохраняется на диске**, только передаётся в переменные окружения функции Yandex Cloud.

4. Через 2–3 минуты скрипт выведет:
   - **URL API-функции**: `https://functions.yandexcloud.net/...`
   - **URL сайта (в РФ, без VPN)**: `https://<твой-бакет>.website.yandexcloud.net`

## Автоматическая синхронизация с GitHub Pages (по желанию)

Если захочешь, чтобы и `https://vovavhod-hue.github.io/group-1091/` ходил в Yandex Cloud вместо Supabase, добавь в GitHub → **Settings → Secrets and variables → Actions → Variables**:
- `VITE_API_URL` = URL API-функции, который вывел скрипт.

## Подключение отправки кодов подтверждения на почту (SMTP)

При регистрации портал отправляет 6-значный код подтверждения на почту (код хранится в YDB только в виде HMAC-SHA256 хэша, действует 10 минут, максимум 5 попыток, повторная отправка раз в 60 секунд).

Чтобы включить реальную отправку писем, один раз запусти:
```powershell
powershell -ExecutionPolicy Bypass -File .\yandex-cloud\configure-smtp.ps1
```
Рекомендуется **Яндекс Почта** (`smtp.yandex.ru:465`): создай *пароль приложения* в настройках Яндекс ID → Безопасность → Пароли приложений → Почта (обычный пароль от почты не подходит!). Пароль приложения вводится скрыто и передаётся только в переменные окружения Yandex Cloud Functions (в Git не попадает).
