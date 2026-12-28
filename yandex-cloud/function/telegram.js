'use strict';

const crypto = require('crypto');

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

function verifyTelegramInitData(initDataRaw, maxAgeSec = 86400) {
  const token = getTelegramToken();
  if (!token || !initDataRaw || typeof initDataRaw !== 'string') return null;

  const params = new URLSearchParams(initDataRaw);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const computedHex = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const compBuf = Buffer.from(computedHex, 'hex');
  if (hashBuf.length !== compBuf.length) return null;
  if (!crypto.timingSafeEqual(hashBuf, compBuf)) return null;

  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Math.abs(Math.floor(Date.now() / 1000) - authDate) > maxAgeSec) {
    return null;
  }

  try {
    const userStr = params.get('user');
    if (!userStr) return null;
    const tgUser = JSON.parse(userStr);
    if (!tgUser || !tgUser.id) return null;
    return {
      id: String(tgUser.id),
      firstName: String(tgUser.first_name || ''),
      lastName: String(tgUser.last_name || ''),
      username: String(tgUser.username || ''),
    };
  } catch {
    return null;
  }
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

function getMoscowWeekParity(refDateISO) {
  const mskNow = new Date(Date.now() + 3 * 3600 * 1000);
  const today = new Date(Date.UTC(mskNow.getUTCFullYear(), mskNow.getUTCMonth(), mskNow.getUTCDate()));
  const refParts = String(refDateISO || '2026-08-31').split('-').map(Number);
  const ref = new Date(Date.UTC(refParts[0] || 2026, (refParts[1] || 9) - 1, refParts[2] || 1));
  const diffDays = Math.floor((today.getTime() - ref.getTime()) / (24 * 3600 * 1000));
  const weekIdx = Math.floor(diffDays / 7);
  return Math.abs(weekIdx) % 2 === 0 ? 'odd' : 'even';
}

function buildMorningDigestHtml({ groupId, parityReferenceDate, schedule, subjects, homework, bellSlots }) {
  const mskNow = new Date(Date.now() + 3 * 3600 * 1000);
  const jsDay = mskNow.getUTCDay(); // 0=Sun..6=Sat
  const dayOfWeek = jsDay === 0 ? 7 : jsDay;
  const parity = getMoscowWeekParity(parityReferenceDate);
  const todayISO = mskNow.toISOString().slice(0, 10);
  const tmr = new Date(mskNow.getTime() + 24 * 3600 * 1000);
  const tomorrowISO = tmr.toISOString().slice(0, 10);

  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const slotMap = new Map((bellSlots || []).map((b) => [b.number, b]));
  const satSlots = [
    { number: 1, start: '09:00', end: '10:30' },
    { number: 2, start: '10:40', end: '12:10' },
    { number: 3, start: '12:30', end: '14:00' },
    { number: 4, start: '14:10', end: '15:40' },
  ];

  const todayLessons = (schedule || [])
    .filter((l) => l.dayOfWeek === dayOfWeek && (l.parity === 'both' || l.parity === parity))
    .sort((a, b) => a.pairNumber - b.pairNumber || (a.subgroup || 0) - (b.subgroup || 0));

  const dueSoon = (homework || []).filter((hw) => hw.dueDate === todayISO || hw.dueDate === tomorrowISO);

  const dayNames = ['', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const parityLabel = parity === 'odd' ? 'числитель' : 'знаменатель';

  const lines = [
    `<b>Доброе утро · ${escapeHtml(groupId)}</b>`,
    `${dayNames[dayOfWeek] || ''}, ${todayISO.split('-').reverse().join('.')} (${parityLabel})`,
    '',
  ];

  if (todayLessons.length === 0) {
    lines.push('Сегодня пар нет.');
  } else {
    lines.push('<b>Расписание на сегодня:</b>');
    for (const l of todayLessons) {
      const sub = subMap.get(l.subjectId);
      const slot = dayOfWeek === 6 ? satSlots.find((b) => b.number === l.pairNumber) : slotMap.get(l.pairNumber);
      const time = slot ? `${slot.start}–${slot.end}` : `${l.pairNumber} п.`;
      const sg = l.subgroup ? ` [п/г ${l.subgroup}]` : '';
      const room = l.building === 'Дистант' ? 'Дистант' : `${l.building}, ${l.room}`;
      lines.push(`• <code>${escapeHtml(time)}</code> — ${escapeHtml(sub ? sub.shortName || sub.name : 'Предмет')}${sg} (${escapeHtml(room)})`);
    }
  }

  if (dueSoon.length > 0) {
    lines.push('', '<b>Сдать сегодня / завтра:</b>');
    for (const hw of dueSoon) {
      const sub = subMap.get(hw.subjectId);
      const when = hw.dueDate === todayISO ? 'сегодня' : 'завтра';
      lines.push(`• [${when}] ${escapeHtml(sub ? sub.shortName : '')}: ${escapeHtml(hw.title)}`);
    }
  }

  return lines.join('\n');
}

module.exports = {
  isTelegramConfigured,
  escapeHtml,
  verifyTelegramInitData,
  sendTelegramMessage,
  buildMorningDigestHtml,
};
