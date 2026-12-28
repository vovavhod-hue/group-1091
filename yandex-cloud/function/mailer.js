'use strict';

const nodemailer = require('nodemailer');

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const from = (process.env.SMTP_FROM || user).trim();
  return { host, port, user, pass, from };
}

function isSmtpConfigured() {
  const { host, user, pass } = getSmtpConfig();
  return Boolean(host && user && pass);
}

function createTransporter(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 12000,
  });
}

function classifySmtpError(err) {
  const code = String((err && err.code) || '');
  const responseCode = Number((err && err.responseCode) || 0) || null;
  const response = String((err && err.response) || '');
  const command = String((err && err.command) || '');

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return {
      code: code || 'EAUTH',
      responseCode,
      command,
      hint: 'Яндекс Почта отклонила логин или пароль приложения (535). Проверьте пароль приложения в Яндекс ID и включите доступ для почтовых программ (IMAP / пароли приложений) в настройках Яндекс Почты.',
    };
  }
  if (responseCode === 554 || /spam|rejected/i.test(response)) {
    return {
      code: code || 'ESPAM',
      responseCode,
      command,
      hint: 'Почтовый сервер отклонил письмо (антиспам 554). Подтвердите отправку в веб-интерфейсе Яндекс Почты или отправьте 1 тестовое письмо вручную.',
    };
  }
  if (responseCode === 553 || responseCode === 550 || responseCode === 501) {
    return {
      code: code || 'ERECIPIENT',
      responseCode,
      command,
      hint: 'Сервер отклонил адрес отправителя или получателя (проверьте SMTP_FROM и email получателя).',
    };
  }
  if (code === 'ETIMEDOUT' || code === 'ECONNECTION' || code === 'ESOCKET' || code === 'ECONNREFUSED') {
    return {
      code,
      responseCode,
      command,
      hint: 'Не удалось подключиться к SMTP-серверу (таймаут или закрытый порт).',
    };
  }
  return {
    code: code || 'UNKNOWN',
    responseCode,
    command,
    hint: 'Ошибка отправки через SMTP.',
  };
}

async function verifySmtpConnection() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { ok: false, code: 'SMTP_MISSING', responseCode: null, hint: 'SMTP не настроен.' };
  }
  const transporter = createTransporter(cfg);
  try {
    await transporter.verify();
    return { ok: true, host: cfg.host, port: cfg.port };
  } catch (err) {
    const info = classifySmtpError(err);
    return { ok: false, host: cfg.host, port: cfg.port, ...info };
  }
}

async function sendVerificationCodeEmail(toEmail, fullName, code) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    const err = new Error('SMTP not configured');
    err.code = 'SMTP_MISSING';
    throw err;
  }

  const transporter = createTransporter(cfg);

  const safeName = String(fullName || 'студент')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const text = [
    `Здравствуйте, ${fullName || 'студент'}.`,
    '',
    `Ваш код подтверждения для портала группы 24290907/1091: ${code}`,
    '',
    'Код действует 10 минут. Никому его не сообщайте.',
    'Если вы не регистрировались на портале — просто проигнорируйте это письмо.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #171717; background: #fafafa;">
      <div style="background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px; padding: 24px;">
        <div style="font-size: 13px; color: #6b6b70; margin-bottom: 6px;">Портал группы 24290907/1091</div>
        <h1 style="font-size: 18px; font-weight: 500; margin: 0 0 12px;">Подтверждение почты</h1>
        <p style="font-size: 14px; line-height: 1.5; color: #525252; margin: 0 0 16px;">
          Здравствуйте, ${safeName}. Введите этот код в окне регистрации:
        </p>
        <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 600; letter-spacing: 6px; text-align: center; background: #f4f4f5; border: 1px solid #e5e5e5; border-radius: 10px; padding: 14px 16px; color: #171717; margin-bottom: 16px;">
          ${code}
        </div>
        <p style="font-size: 12px; line-height: 1.5; color: #6b6b70; margin: 0;">
          Код действует 10 минут. Если вы не регистрировались на портале, просто проигнорируйте это письмо.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"Журнал 24290907/1091" <${cfg.from}>`,
    to: toEmail,
    subject: `Код подтверждения: ${code} — портал 24290907/1091`,
    text,
    html,
  });
}

async function sendPasswordResetEmail(toEmail, fullName, code) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    const err = new Error('SMTP not configured');
    err.code = 'SMTP_MISSING';
    throw err;
  }

  const transporter = createTransporter(cfg);

  const safeName = String(fullName || 'студент')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const text = [
    `Здравствуйте, ${fullName || 'студент'}.`,
    '',
    `Код для сброса пароля на портале группы 24290907/1091: ${code}`,
    '',
    'Код действует 10 минут. Никому его не сообщайте.',
    'Если вы не запрашивали сброс пароля — просто проигнорируйте это письмо.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #171717; background: #fafafa;">
      <div style="background: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px; padding: 24px;">
        <div style="font-size: 13px; color: #6b6b70; margin-bottom: 6px;">Портал группы 24290907/1091</div>
        <h1 style="font-size: 18px; font-weight: 500; margin: 0 0 12px;">Сброс пароля</h1>
        <p style="font-size: 14px; line-height: 1.5; color: #525252; margin: 0 0 16px;">
          Здравствуйте, ${safeName}. Введите этот код, чтобы задать новый пароль:
        </p>
        <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 600; letter-spacing: 6px; text-align: center; background: #f4f4f5; border: 1px solid #e5e5e5; border-radius: 10px; padding: 14px 16px; color: #171717; margin-bottom: 16px;">
          ${code}
        </div>
        <p style="font-size: 12px; line-height: 1.5; color: #6b6b70; margin: 0;">
          Код действует 10 минут. Если вы не запрашивали сброс пароля, просто проигнорируйте это письмо.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"Журнал 24290907/1091" <${cfg.from}>`,
    to: toEmail,
    subject: `Сброс пароля: ${code} — портал 24290907/1091`,
    text,
    html,
  });
}

module.exports = {
  isSmtpConfigured,
  classifySmtpError,
  verifySmtpConnection,
  sendVerificationCodeEmail,
  sendPasswordResetEmail,
};
