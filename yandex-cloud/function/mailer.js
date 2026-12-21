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

async function sendVerificationCodeEmail(toEmail, fullName, code) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    const err = new Error('SMTP not configured');
    err.code = 'SMTP_MISSING';
    throw err;
  }

  const transporter = nodemailer.createTransport({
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

module.exports = {
  isSmtpConfigured,
  sendVerificationCodeEmail,
};
