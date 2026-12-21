'use strict';

function getTelegramToken() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  return token || null;
}

function isTelegramConfigured() {
  return Boolean(getTelegramToken());
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function sendTelegramMessage(chatId, htmlText) {
  const token = getTelegramToken();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN не задан в переменных окружения Cloud Function.');
  }
  const cleanChatId = String(chatId || '').trim();
  if (!cleanChatId) {
    throw new Error('Не указан Chat ID Telegram.');
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: cleanChatId,
      text: String(htmlText || '').slice(0, 4000),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(5000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const desc = (data && data.description) || `HTTP ${res.status}`;
    throw new Error(`Telegram API: ${desc}`);
  }
  return data.result;
}

module.exports = {
  isTelegramConfigured,
  escapeHtml,
  sendTelegramMessage,
};
