'use strict';

const crypto = require('crypto');
const {
  hashPassword,
  verifyPassword,
  generateVerificationCode,
  hashVerificationCode,
  verifyCodeHash,
  signToken,
  verifyToken,
} = require('./auth');
const {
  isSmtpConfigured,
  classifySmtpError,
  verifySmtpConnection,
  sendVerificationCodeEmail,
  sendPasswordResetEmail,
} = require('./mailer');
const {
  isTelegramConfigured,
  escapeHtml,
  verifyTelegramInitData,
  sendTelegramMessage,
  buildMorningDigestHtml,
} = require('./telegram');
const { syncGroupGradesFromSheets } = require('./sheets');
const {
  isPushConfigured,
  getVapidPublicKey,
  normalizeSubscription,
  sendWebPush,
} = require('./push');

function pushKey(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 24);
}

async function notifyGroupPush(gId, payload, excludeUserId) {
  if (!isPushConfigured()) return;
  try {
    const subs = await listItemsByPk(`g#${gId}#pushSubs`);
    for (const row of subs) {
      const item = row.data;
      if (!item || !item.subscription) continue;
      if (excludeUserId && item.userId === excludeUserId) continue;
      try {
        await sendWebPush(item.subscription, payload);
      } catch (err) {
        const code = err && err.statusCode;
        if (code === 404 || code === 410) {
          await deleteItem(`g#${gId}#pushSubs`, row.sk);
        }
      }
    }
  } catch (err) {
    console.error('notifyGroupPush failed:', err && err.message);
  }
}

async function notifyUserDirect(gId, studentId, { title, body, url, tgHtml, tag }) {
  if (!studentId) return;
  if (isPushConfigured()) {
    try {
      const subs = await listItemsByPk(`g#${gId}#pushSubs`);
      for (const row of subs) {
        if (!row.data || row.data.userId !== studentId || !row.data.subscription) continue;
        try {
          await sendWebPush(row.data.subscription, { title, body, url, tag });
        } catch (err) {
          const code = err && err.statusCode;
          if (code === 404 || code === 410) {
            await deleteItem(`g#${gId}#pushSubs`, row.sk);
          }
        }
      }
    } catch (err) {
      console.error('Direct push failed:', err && err.message);
    }
  }
  if (isTelegramConfigured() && tgHtml) {
    try {
      const link = await getItem(`u#${studentId}`, 'telegram');
      if (link && link.tgId) {
        await sendTelegramMessage(link.tgId, tgHtml);
      }
    } catch (err) {
      console.error('Direct TG notify failed:', err && err.message);
    }
  }
}

const DEFAULT_SEMESTERS = [
  { id: '2026-fall', label: 'V семестр · Осень 2026', archived: true },
  { id: '2027-spring', label: 'VI семестр · Весна 2027', archived: false },
];

const CODE_TTL_MS = 10 * 60 * 1000; // 10 минут
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 секунд
const MAX_VERIFY_ATTEMPTS = 5;
const {
  AVATAR_PALETTE,
  uid,
  query,
  upsertItem,
  deleteItem,
  listItemsByPk,
  getItem,
  getUserByEmail,
  getUserById,
  listUsersByGroup,
  upsertUser,
  ensureInitialized,
  seedGroup,
} = require('./db');
const { TypedValues } = require('ydb-sdk');

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Auth-Token, Authorization',
  'Access-Control-Max-Age': '86400',
};

function respond(statusCode, bodyObj) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
    isBase64Encoded: false,
    body: JSON.stringify(bodyObj),
  };
}

function canManage(role) {
  return role === 'admin' || role === 'starosta' || role === 'deputy';
}

function makeShortName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]} ${parts[1][0]}.`;
  return String(fullName || '').trim();
}

function mapUserPublic(u) {
  return {
    id: u.id,
    name: u.full_name,
    email: u.email,
    groupId: u.group_id,
    role: u.role,
    subgroup: u.subgroup === 2 ? 2 : 1,
    avatarColor: u.avatar_color || 'bg-indigo-600',
    createdAt: u.created_at,
  };
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function extractBearer(headers) {
  if (!headers) return null;
  const custom = headers['X-Auth-Token'] || headers['x-auth-token'];
  if (custom) return String(custom).trim();
  const auth = headers.Authorization || headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function isPolytechConfigured() {
  return Boolean((process.env.POLYTECH_API_KEY || '').trim());
}

function mapCampusName(campus) {
  if (campus === 'Э') return 'Энгельса';
  if (campus === 'П') return 'Приморский';
  if (campus === 'Дистант') return 'Дистант';
  return 'ИСПО';
}

function detectLessonType(subjectText) {
  const low = String(subjectText || '').toLowerCase();
  if (low.includes('экзамен') || low.includes('зачет') || low.includes('зачёт')) return 'exam';
  if (low.includes('лаб') || low.includes('лр')) return 'lab';
  if (low.includes('практик') || low.includes('консультац')) return 'practice';
  return 'lecture';
}

function getMoscowMondayISO(offsetWeeks = 0) {
  const nowMsk = new Date(Date.now() + 3 * 3600 * 1000);
  const dow = nowMsk.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  nowMsk.setUTCDate(nowMsk.getUTCDate() + diffToMon + offsetWeeks * 7);
  return nowMsk.toISOString().slice(0, 10);
}

const MUTATING_ACTIONS = new Set([
  'profile.update',
  'telegram.link',
  'telegram.unlink',
  'admin.setRole',
  'admin.updateName',
  'admin.deleteMember',
  'group.updateMeta',
  'semester.create',
  'semester.setActive',
  'subject.add',
  'subject.update',
  'subject.delete',
  'schedule.add',
  'schedule.update',
  'schedule.delete',
  'announcement.add',
  'announcement.delete',
  'grade.add',
  'grade.update',
  'grade.delete',
  'grades.syncSheets',
  'attendance.addSession',
  'attendance.setStatus',
  'attendance.deleteSession',
  'homework.add',
  'homework.delete',
  'queue.addTopic',
  'queue.deleteTopic',
  'queue.join',
  'queue.leave',
  'queue.callNext',
  'queue.markDone',
  'material.add',
  'material.delete',
  'poll.create',
  'poll.vote',
  'poll.toggleClosed',
  'poll.delete',
  'exam.add',
  'exam.update',
  'exam.delete',
  'debt.add',
  'debt.toggleDone',
  'debt.delete',
  'topic.add',
  'topic.claim',
  'topic.release',
  'topic.delete',
  'polytech.syncSchedule',
]);

async function touchGroup(gId) {
  await upsertItem(`g#${gId}#meta`, 'rev', { v: Date.now() });
}

async function loadFullGroupState(user) {
  const gId = user.group_id;
  const [
    groupMeta,
    users,
    bellSlots,
    revItem,
    gradeSheetsMeta,
    semestersMeta,
    activeSemMeta,
    tgLinkMeta,
    subjects,
    schedule,
    announcements,
    grades,
    attSessions,
    attRecords,
    homework,
    hwDone,
    labTopics,
    labQueue,
    materials,
    polls,
    teachers,
    buildings,
    sessionExams,
    examStatuses,
    debts,
    courseTopics,
  ] = await Promise.all([
    getItem('groups', gId),
    listUsersByGroup(gId),
    getItem(`g#${gId}#meta`, 'bellSlots'),
    getItem(`g#${gId}#meta`, 'rev'),
    getItem(`g#${gId}#meta`, 'gradeSheets'),
    getItem(`g#${gId}#meta`, 'semesters'),
    getItem(`g#${gId}#meta`, 'activeSemesterId'),
    getItem(`u#${user.id}`, 'telegram'),
    listItemsByPk(`g#${gId}#subjects`),
    listItemsByPk(`g#${gId}#schedule`),
    listItemsByPk(`g#${gId}#announcements`),
    listItemsByPk(`g#${gId}#grades`),
    listItemsByPk(`g#${gId}#attSessions`),
    listItemsByPk(`g#${gId}#attRecords`),
    listItemsByPk(`g#${gId}#homework`),
    getItem(`u#${user.id}`, 'hwDone'),
    listItemsByPk(`g#${gId}#labTopics`),
    listItemsByPk(`g#${gId}#labQueue`),
    listItemsByPk(`g#${gId}#materials`),
    listItemsByPk(`g#${gId}#polls`),
    listItemsByPk(`g#${gId}#teachers`),
    listItemsByPk(`g#${gId}#buildings`),
    listItemsByPk(`g#${gId}#sessionExams`),
    getItem(`u#${user.id}`, 'examStatuses'),
    listItemsByPk(`g#${gId}#debts`),
    listItemsByPk(`g#${gId}#courseTopics`),
  ]);

  const semesters =
    semestersMeta && Array.isArray(semestersMeta.list) && semestersMeta.list.length > 0
      ? semestersMeta.list
      : DEFAULT_SEMESTERS;
  const activeSemesterId =
    (activeSemMeta && activeSemMeta.id) ||
    (semesters.find((s) => !s.archived) || semesters[semesters.length - 1]).id;

  const attRecordMap = {};
  for (const r of attRecords) {
    attRecordMap[r.sk] = r.data.status;
  }

  const sanitizedPolls = polls
    .map((x) => {
      const p = x.data;
      if (!p.anonymous) return p;
      const myOptionIds = (p.options || [])
        .filter((o) => Array.isArray(o.voterIds) && o.voterIds.includes(user.id))
        .map((o) => o.id);
      return {
        ...p,
        myOptionIds,
        options: (p.options || []).map((o) => ({
          id: o.id,
          text: o.text,
          voterIds: [],
          voteCount: Array.isArray(o.voterIds) ? o.voterIds.length : 0,
        })),
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return {
    rev: Number((revItem && revItem.v) || 0),
    user: {
      ...mapUserPublic(user),
      telegramLinked: Boolean(tgLinkMeta && tgLinkMeta.tgId),
      telegramUsername: (tgLinkMeta && tgLinkMeta.username) || undefined,
    },
    data: {
      groupId: gId,
      semesterLabel: (groupMeta && groupMeta.semesterLabel) || 'VI семестр · Весна 2027',
      semesters,
      activeSemesterId,
      parityReferenceDate: (groupMeta && groupMeta.parityReferenceDate) || '2026-08-31',
      subjects: subjects.map((x) => x.data).sort((a, b) => a.name.localeCompare(b.name, 'ru')),
      students: users
        .map((u) => ({
          id: u.id,
          fullName: u.full_name,
          shortName: makeShortName(u.full_name),
          email: u.email,
          role: u.role,
          subgroup: u.subgroup === 2 ? 2 : 1,
          avatarColor: u.avatar_color || 'bg-indigo-600',
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ru')),
      bellSlots: Array.isArray(bellSlots) ? bellSlots : [],
      schedule: schedule
        .map((x) => x.data)
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.pairNumber - b.pairNumber),
      announcements: announcements
        .map((x) => x.data)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
      grades: grades
        .map((x) => ({ ...x.data, semesterId: x.data.semesterId || '2026-fall' }))
        .sort((a, b) => String(a.date).localeCompare(String(b.date))),
      attendanceSessions: attSessions
        .map((x) => ({ ...x.data, semesterId: x.data.semesterId || '2026-fall' }))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.pairNumber - b.pairNumber),
      attendanceRecords: attRecordMap,
      homework: homework
        .map((x) => x.data)
        .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))),
      homeworkDoneIds: Array.isArray(hwDone) ? hwDone : [],
      labTopics: labTopics.map((x) => x.data),
      labQueue: labQueue
        .map((x) => x.data)
        .sort((a, b) => String(a.joinedAt).localeCompare(String(b.joinedAt))),
      materials: materials
        .map((x) => x.data)
        .sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt))),
      polls: sanitizedPolls,
      sessionExams: sessionExams
        .map((x) => x.data)
        .sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999'))),
      examStatuses: examStatuses && typeof examStatuses === 'object' ? examStatuses : {},
      debts: debts
        .map((x) => x.data)
        .sort((a, b) => Number(Boolean(a.resolved)) - Number(Boolean(b.resolved)) || String(a.label).localeCompare(String(b.label), 'ru')),
      courseTopics: courseTopics
        .map((x) => x.data)
        .sort((a, b) => String(a.category || '').localeCompare(String(b.category || ''), 'ru') || String(a.title).localeCompare(String(b.title), 'ru')),
      teachers: teachers.map((x) => x.data).sort((a, b) => a.name.localeCompare(b.name, 'ru')),
      buildings: buildings
        .map((x) => x.data)
        .sort((a, b) => a.building.localeCompare(b.building, 'ru')),
      telegramConfig: (groupMeta && groupMeta.telegramConfig) || {
        botUsername: '',
        chatId: '',
        notifyReplacements: true,
        notifyHomework: true,
        notifyPolls: false,
        notifyMorningDigest: false,
      },
      telegramConfigured: isTelegramConfigured(),
      polytechConfigured: isPolytechConfigured(),
      pushConfigured: isPushConfigured(),
      vapidPublicKey: getVapidPublicKey(),
      gradeSheetsConfigured: Boolean(
        gradeSheetsMeta && Array.isArray(gradeSheetsMeta.sources) && gradeSheetsMeta.sources.length > 0
      ),
    },
  };
}

async function handleRequest(event, context, meta) {
  const method = (event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, isBase64Encoded: false, body: '' };
  }

  try {
    const qs = event.queryStringParameters || {};
    const body = method === 'POST' ? parseBody(event) : {};
    const action = qs.action || body.action || 'health';

    // Проверка доступности функции без тяжёлой инициализации YDB
    if (action === 'health') {
      return respond(200, {
        ok: true,
        backend: 'yandex-cloud',
        region: 'ru-central1',
        smtpConfigured: isSmtpConfigured(),
        telegramConfigured: isTelegramConfigured(),
        polytechConfigured: isPolytechConfigured(),
        pushConfigured: isPushConfigured(),
      });
    }

    if (action === 'auth.config') {
      return respond(200, {
        emailVerificationRequired: true,
        smtpConfigured: isSmtpConfigured(),
      });
    }

    await ensureInitialized(context);

    // === PUBLIC ROUTES ===

    if (action === 'groups') {
      const items = await listItemsByPk('groups');
      const groups = items
        .map((x) => ({
          id: x.data.id,
          name: x.data.name,
          subtitle: x.data.subtitle || undefined,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
      return respond(200, { groups });
    }

    if (action === 'auth.register') {
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const groupId = String(body.groupId || '').trim();

      if (name.length < 2 || name.length > 80) {
        return respond(400, { error: 'Введите имя и фамилию (от 2 до 80 символов).' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return respond(400, { error: 'Укажите корректную электронную почту.' });
      }
      if (password.length < 6) {
        return respond(400, { error: 'Пароль должен быть минимум 6 символов.' });
      }

      const group = await getItem('groups', groupId);
      if (!group) return respond(400, { error: 'Выбранная группа не найдена.' });

      const existing = await getUserByEmail(email);
      if (existing) {
        return respond(409, { error: 'Аккаунт с такой почтой уже зарегистрирован.' });
      }

      if (!isSmtpConfigured()) {
        return respond(503, {
          error:
            'Отправка кодов подтверждения пока не настроена администратором. Попросите администратора подключить SMTP-почту.',
          smtpMissing: true,
        });
      }

      const prevPending = await getItem('pending_reg', email);
      if (prevPending && Date.now() - Number(prevPending.lastSentAt || 0) < RESEND_COOLDOWN_MS) {
        const leftSec = Math.ceil(
          (RESEND_COOLDOWN_MS - (Date.now() - Number(prevPending.lastSentAt))) / 1000
        );
        return respond(429, {
          error: `Повторная отправка кода доступна через ${leftSec} с.`,
          cooldownSeconds: leftSec,
        });
      }

      const code = generateVerificationCode();
      const now = Date.now();
      const pending = {
        name,
        email,
        groupId,
        passwordHash: hashPassword(password),
        codeHash: hashVerificationCode(email, code),
        expiresAt: now + CODE_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      };
      await upsertItem('pending_reg', email, pending);

      try {
        await sendVerificationCodeEmail(email, name, code);
      } catch (mailErr) {
        const info = classifySmtpError(mailErr);
        console.error('SMTP send failed:', info.code, info.responseCode, mailErr && mailErr.message);
        await deleteItem('pending_reg', email);
        return respond(502, {
          error: info.hint,
          smtpCode: info.code,
          smtpResponseCode: info.responseCode,
        });
      }

      return respond(200, {
        pendingVerification: true,
        email,
        cooldownSeconds: 60,
      });
    }

    if (action === 'auth.resendCode') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email) return respond(400, { error: 'Укажите почту.' });
      if (!isSmtpConfigured()) {
        return respond(503, {
          error: 'Отправка кодов подтверждения пока не настроена администратором.',
          smtpMissing: true,
        });
      }
      const pending = await getItem('pending_reg', email);
      if (!pending) {
        return respond(404, { error: 'Заявка на регистрацию не найдена. Заполните форму заново.' });
      }
      const elapsed = Date.now() - Number(pending.lastSentAt || 0);
      if (elapsed < RESEND_COOLDOWN_MS) {
        const leftSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        return respond(429, {
          error: `Повторная отправка доступна через ${leftSec} с.`,
          cooldownSeconds: leftSec,
        });
      }

      const code = generateVerificationCode();
      const now = Date.now();
      const updated = {
        ...pending,
        codeHash: hashVerificationCode(email, code),
        expiresAt: now + CODE_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      };
      await upsertItem('pending_reg', email, updated);

      try {
        await sendVerificationCodeEmail(email, pending.name, code);
      } catch (mailErr) {
        const info = classifySmtpError(mailErr);
        console.error('SMTP resend failed:', info.code, info.responseCode, mailErr && mailErr.message);
        return respond(502, {
          error: info.hint,
          smtpCode: info.code,
          smtpResponseCode: info.responseCode,
        });
      }

      return respond(200, { ok: true, cooldownSeconds: 60 });
    }

    if (action === 'auth.verifyEmail') {
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').replace(/\D/g, '');
      if (!email || code.length !== 6) {
        return respond(400, { error: 'Введите 6-значный код из письма.' });
      }

      const pending = await getItem('pending_reg', email);
      if (!pending) {
        return respond(400, {
          error: 'Код не найден или устарел. Вернитесь к форме и запросите новый код.',
        });
      }
      if (Date.now() > Number(pending.expiresAt || 0)) {
        await deleteItem('pending_reg', email);
        return respond(400, {
          error: 'Срок действия кода истёк (10 минут). Запросите новый код.',
        });
      }
      if (Number(pending.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
        await deleteItem('pending_reg', email);
        return respond(429, {
          error: 'Превышено число попыток. Заполните регистрацию заново.',
        });
      }

      if (!verifyCodeHash(email, code, pending.codeHash)) {
        const nextAttempts = Number(pending.attempts || 0) + 1;
        if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
          await deleteItem('pending_reg', email);
          return respond(429, {
            error: 'Превышено число неверных попыток. Запросите новый код.',
          });
        }
        await upsertItem('pending_reg', email, { ...pending, attempts: nextAttempts });
        const left = MAX_VERIFY_ATTEMPTS - nextAttempts;
        return respond(400, { error: `Неверный код. Осталось попыток: ${left}.` });
      }

      const existing = await getUserByEmail(email);
      if (existing) {
        await deleteItem('pending_reg', email);
        return respond(409, { error: 'Аккаунт с такой почтой уже зарегистрирован.' });
      }

      const id = uid('usr');
      const newUser = {
        id,
        email,
        full_name: pending.name,
        group_id: pending.groupId,
        role: 'student',
        subgroup: 1,
        avatar_color: AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
        password_hash: pending.passwordHash,
        created_at: new Date().toISOString(),
      };
      await upsertUser(newUser);
      await deleteItem('pending_reg', email);

      const token = signToken({ id, email, groupId: pending.groupId });
      const state = await loadFullGroupState(newUser);
      return respond(201, { token, ...state });
    }

    if (action === 'auth.login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) {
        return respond(401, { error: 'Неверная почта или пароль.' });
      }
      const user = await getUserByEmail(email);
      if (
        !user ||
        !user.email ||
        user.password_hash === 'ROSTER_LOCKED' ||
        !verifyPassword(password, user.password_hash)
      ) {
        return respond(401, { error: 'Неверная почта или пароль.' });
      }
      const token = signToken({ id: user.id, email: user.email, groupId: user.group_id });
      const state = await loadFullGroupState(user);
      return respond(200, { token, ...state });
    }

    if (action === 'auth.telegram') {
      if (!isTelegramConfigured()) {
        return respond(503, { error: 'Telegram-бот не настроен на сервере.' });
      }
      const tgUser = verifyTelegramInitData(body.initData);
      if (!tgUser) {
        return respond(401, { error: 'Не удалось проверить подпись Telegram. Откройте портал заново из бота.' });
      }
      const link = await getItem('tg_links', tgUser.id);
      if (!link || !link.userId) {
        return respond(404, {
          notLinked: true,
          error: 'Этот Telegram ещё не привязан. Войдите по почте и паролю, затем нажмите «Привязать Telegram» в Настройках.',
        });
      }
      const user = await getUserById(link.userId);
      if (!user) {
        await deleteItem('tg_links', tgUser.id);
        return respond(404, { notLinked: true, error: 'Связанный аккаунт не найден.' });
      }
      const token = signToken({ id: user.id, email: user.email, groupId: user.group_id });
      const state = await loadFullGroupState(user);
      return respond(200, { token, ...state });
    }

    if (action === 'auth.requestPasswordReset') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return respond(400, { error: 'Укажите корректную электронную почту.' });
      }
      if (!isSmtpConfigured()) {
        return respond(503, { error: 'Отправка писем не настроена администратором.' });
      }
      const user = await getUserByEmail(email);
      if (!user || !user.email || user.password_hash === 'ROSTER_LOCKED') {
        // Generic response to avoid account enumeration
        return respond(200, { ok: true, cooldownSeconds: 60 });
      }
      const prev = await getItem('pwd_reset', email);
      if (prev && Date.now() - Number(prev.lastSentAt || 0) < RESEND_COOLDOWN_MS) {
        const leftSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - Number(prev.lastSentAt))) / 1000);
        return respond(429, {
          error: `Повторная отправка кода доступна через ${leftSec} с.`,
          cooldownSeconds: leftSec,
        });
      }
      const code = generateVerificationCode();
      const now = Date.now();
      await upsertItem('pwd_reset', email, {
        userId: user.id,
        email,
        codeHash: hashVerificationCode(email, code),
        expiresAt: now + CODE_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      });
      try {
        await sendPasswordResetEmail(email, user.full_name, code);
      } catch (mailErr) {
        const info = classifySmtpError(mailErr);
        console.error('Password reset mail failed:', info.code, info.responseCode);
        await deleteItem('pwd_reset', email);
        return respond(502, { error: info.hint });
      }
      return respond(200, { ok: true, cooldownSeconds: 60 });
    }

    if (action === 'auth.confirmPasswordReset') {
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').replace(/\D/g, '');
      const newPassword = String(body.newPassword || '');
      if (!email || code.length !== 6) {
        return respond(400, { error: 'Введите 6-значный код из письма.' });
      }
      if (newPassword.length < 6) {
        return respond(400, { error: 'Новый пароль должен быть минимум 6 символов.' });
      }
      const reset = await getItem('pwd_reset', email);
      if (!reset) {
        return respond(400, { error: 'Код не найден или устарел. Запросите новый.' });
      }
      if (Date.now() > Number(reset.expiresAt || 0)) {
        await deleteItem('pwd_reset', email);
        return respond(400, { error: 'Срок действия кода истёк. Запросите новый.' });
      }
      if (Number(reset.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
        await deleteItem('pwd_reset', email);
        return respond(429, { error: 'Превышено число попыток. Запросите новый код.' });
      }
      if (!verifyCodeHash(email, code, reset.codeHash)) {
        const nextAttempts = Number(reset.attempts || 0) + 1;
        if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
          await deleteItem('pwd_reset', email);
          return respond(429, { error: 'Превышено число неверных попыток. Запросите новый код.' });
        }
        await upsertItem('pwd_reset', email, { ...reset, attempts: nextAttempts });
        return respond(400, { error: `Неверный код. Осталось попыток: ${MAX_VERIFY_ATTEMPTS - nextAttempts}.` });
      }
      const newHash = hashPassword(newPassword);
      await query(
        `DECLARE $id AS Utf8; DECLARE $h AS Utf8; UPDATE portal_users SET password_hash = $h WHERE id = $id;`,
        { $id: TypedValues.utf8(reset.userId), $h: TypedValues.utf8(newHash) }
      );
      await deleteItem('pwd_reset', email);
      return respond(200, { ok: true });
    }

    // === AUTHENTICATED ROUTES ===
    const token = extractBearer(event.headers);
    const decoded = verifyToken(token);
    if (!decoded) return respond(401, { error: 'Требуется вход в аккаунт.' });

    const user = await getUserById(decoded.sub);
    if (!user) return respond(401, { error: 'Аккаунт не найден.' });

    const gId = user.group_id;
    const isAdmin = user.role === 'admin';
    const isManager = canManage(user.role);
    meta.action = action;
    meta.gId = gId;

    if (action === 'group.rev') {
      const revItem = await getItem(`g#${gId}#meta`, 'rev');
      return respond(200, { v: Number((revItem && revItem.v) || 0), role: user.role });
    }

    if (action === 'group.state') {
      const state = await loadFullGroupState(user);
      return respond(200, state);
    }

    if (action === 'profile.update') {
      const hasName = body.name !== undefined;
      const hasSubgroup = body.subgroup !== undefined;
      if (hasName) {
        const fullName = String(body.name || '').trim();
        if (fullName.length < 2) return respond(400, { error: 'Минимум 2 символа.' });
        await query(
          `DECLARE $id AS Utf8; DECLARE $name AS Utf8; UPDATE portal_users SET full_name = $name WHERE id = $id;`,
          { $id: TypedValues.utf8(user.id), $name: TypedValues.utf8(fullName) }
        );
      }
      if (hasSubgroup) {
        const sg = Number(body.subgroup) === 2 ? 2 : 1;
        await query(
          `DECLARE $id AS Utf8; DECLARE $sg AS Int32; UPDATE portal_users SET subgroup = $sg WHERE id = $id;`,
          { $id: TypedValues.utf8(user.id), $sg: TypedValues.int32(sg) }
        );
      }
      return respond(200, { ok: true });
    }

    if (action === 'telegram.link') {
      if (!isTelegramConfigured()) {
        return respond(503, { error: 'Telegram-бот ещё не настроен на сервере.' });
      }
      const tgUser = verifyTelegramInitData(body.initData);
      if (!tgUser) {
        return respond(401, { error: 'Откройте портал внутри Telegram, чтобы привязать аккаунт.' });
      }
      const prevUserLink = await getItem(`u#${user.id}`, 'telegram');
      if (prevUserLink && prevUserLink.tgId && prevUserLink.tgId !== tgUser.id) {
        await deleteItem('tg_links', prevUserLink.tgId);
      }
      await upsertItem('tg_links', tgUser.id, { userId: user.id, groupId: gId });
      await upsertItem(`u#${user.id}`, 'telegram', {
        tgId: tgUser.id,
        username: tgUser.username || undefined,
        linkedAt: new Date().toISOString(),
      });
      return respond(200, { ok: true, username: tgUser.username || undefined });
    }

    if (action === 'telegram.unlink') {
      const prev = await getItem(`u#${user.id}`, 'telegram');
      if (prev && prev.tgId) {
        await deleteItem('tg_links', prev.tgId);
      }
      await deleteItem(`u#${user.id}`, 'telegram');
      return respond(200, { ok: true });
    }

    // --- ADMIN ONLY ---
    if (action === 'admin.setRole') {
      if (!isAdmin) return respond(403, { error: 'Только администратор может менять роли.' });
      const targetId = String(body.userId || '');
      const nextRole = String(body.role || '');
      if (!['admin', 'starosta', 'deputy', 'student'].includes(nextRole)) {
        return respond(400, { error: 'Недопустимая роль.' });
      }
      const members = await listUsersByGroup(gId);
      const target = members.find((m) => m.id === targetId);
      if (!target) return respond(404, { error: 'Участник не найден.' });

      const adminsCount = members.filter((m) => m.role === 'admin').length;
      if (target.role === 'admin' && nextRole !== 'admin' && adminsCount <= 1) {
        return respond(400, { error: 'Нельзя снять роль у единственного администратора.' });
      }
      await query(
        `DECLARE $id AS Utf8; DECLARE $role AS Utf8; UPDATE portal_users SET role = $role WHERE id = $id;`,
        { $id: TypedValues.utf8(targetId), $role: TypedValues.utf8(nextRole) }
      );
      return respond(200, { ok: true });
    }

    if (action === 'admin.updateName') {
      if (!isAdmin) {
        return respond(403, { error: 'Только администратор может изменять имена участников.' });
      }
      const targetId = String(body.userId || '');
      const fullName = String(body.name || '').trim();
      if (fullName.length < 2 || fullName.length > 80) {
        return respond(400, { error: 'Имя должно содержать от 2 до 80 символов.' });
      }
      const members = await listUsersByGroup(gId);
      const target = members.find((m) => m.id === targetId);
      if (!target) return respond(404, { error: 'Участник не найден.' });

      await query(
        `DECLARE $id AS Utf8; DECLARE $name AS Utf8; UPDATE portal_users SET full_name = $name WHERE id = $id;`,
        { $id: TypedValues.utf8(targetId), $name: TypedValues.utf8(fullName) }
      );

      // Синхронизируем отображаемое имя в живой очереди на лабы
      const queueItems = await listItemsByPk(`g#${gId}#labQueue`);
      for (const q of queueItems) {
        if (q.data.studentId === targetId && q.data.studentName !== fullName) {
          await upsertItem(`g#${gId}#labQueue`, q.sk, { ...q.data, studentName: fullName });
        }
      }

      return respond(200, { ok: true, name: fullName });
    }

    if (action === 'admin.addGroup') {
      if (!isAdmin) return respond(403, { error: 'Только администратор может добавлять группы.' });
      const groupId = String(body.id || '').trim();
      const subtitle = String(body.subtitle || '').trim();
      if (!groupId) return respond(400, { error: 'Введите номер группы.' });
      const exists = await getItem('groups', groupId);
      if (exists) return respond(409, { error: 'Такая группа уже существует.' });
      await seedGroup(groupId, subtitle);
      return respond(201, { ok: true });
    }

    if (action === 'admin.smtpDiag') {
      if (!isAdmin) return respond(403, { error: 'Только администратор может проверять SMTP.' });
      const diag = await verifySmtpConnection();
      return respond(diag.ok ? 200 : 502, diag);
    }

    if (action === 'admin.deleteMember') {
      if (!isAdmin) return respond(403, { error: 'Только администратор может удалять участников.' });
      const targetId = String(body.userId || '');
      if (!targetId) return respond(400, { error: 'Не указан участник.' });
      if (targetId === user.id) return respond(400, { error: 'Нельзя удалить собственный аккаунт.' });
      const members = await listUsersByGroup(gId);
      const target = members.find((m) => m.id === targetId);
      if (!target) return respond(404, { error: 'Участник не найден.' });
      if (target.role === 'admin') {
        const adminsCount = members.filter((m) => m.role === 'admin').length;
        if (adminsCount <= 1) {
          return respond(400, { error: 'Нельзя удалить единственного администратора.' });
        }
      }
      await query(
        `DECLARE $id AS Utf8; DELETE FROM portal_users WHERE id = $id;`,
        { $id: TypedValues.utf8(targetId) }
      );
      return respond(200, { ok: true });
    }

    // --- TELEGRAM ---
    if (action === 'telegram.test') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      if (!isTelegramConfigured()) {
        return respond(503, {
          error:
            'Токен бота ещё не добавлен. Запустите скрипт yandex-cloud\\configure-telegram.ps1.',
        });
      }
      const groupMeta = await getItem('groups', gId);
      const chatId = String(
        body.chatId !== undefined
          ? body.chatId
          : (groupMeta && groupMeta.telegramConfig && groupMeta.telegramConfig.chatId) || ''
      ).trim();
      if (!chatId) {
        return respond(400, { error: 'Укажите Chat ID Telegram.' });
      }
      try {
        await sendTelegramMessage(
          chatId,
          `<b>Портал группы ${escapeHtml(gId)}</b>\nТестовое уведомление доставлено — бот подключён и готов к отправке.`
        );
        return respond(200, { ok: true });
      } catch (err) {
        return respond(502, { error: err && err.message ? err.message : 'Ошибка отправки в Telegram.' });
      }
    }

    if (action === 'telegram.sendDigest') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      if (!isTelegramConfigured()) {
        return respond(503, { error: 'Токен бота ещё не добавлен.' });
      }
      const groupMeta = await getItem('groups', gId);
      const chatId = String(
        body.chatId !== undefined
          ? body.chatId
          : (groupMeta && groupMeta.telegramConfig && groupMeta.telegramConfig.chatId) || ''
      ).trim();
      if (!chatId) return respond(400, { error: 'Укажите Chat ID Telegram.' });
      const [subjects, schedule, homework, bellSlots] = await Promise.all([
        listItemsByPk(`g#${gId}#subjects`),
        listItemsByPk(`g#${gId}#schedule`),
        listItemsByPk(`g#${gId}#homework`),
        getItem(`g#${gId}#meta`, 'bellSlots'),
      ]);
      const html = buildMorningDigestHtml({
        groupId: gId,
        parityReferenceDate: (groupMeta && groupMeta.parityReferenceDate) || '2026-08-31',
        schedule: schedule.map((x) => x.data),
        subjects: subjects.map((x) => x.data),
        homework: homework.map((x) => x.data),
        bellSlots: Array.isArray(bellSlots) ? bellSlots : [],
      });
      try {
        await sendTelegramMessage(chatId, html);
        return respond(200, { ok: true });
      } catch (err) {
        return respond(502, { error: err && err.message ? err.message : 'Ошибка отправки сводки.' });
      }
    }

    // --- SEMESTERS ---
    if (action === 'semester.create') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const label = String(body.label || '').trim();
      if (label.length < 2 || label.length > 60) {
        return respond(400, { error: 'Укажите название семестра (от 2 до 60 символов).' });
      }
      const rawId = String(body.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
      const id = rawId || `sem_${Date.now()}`;
      const existingMeta = await getItem(`g#${gId}#meta`, 'semesters');
      const curList =
        existingMeta && Array.isArray(existingMeta.list) && existingMeta.list.length > 0
          ? existingMeta.list
          : DEFAULT_SEMESTERS;
      if (curList.some((s) => s.id === id)) {
        return respond(409, { error: 'Семестр с таким ID уже существует.' });
      }
      const makeActive = body.setActive !== false;
      const nextList = [
        ...curList.map((s) => (makeActive ? { ...s, archived: true } : s)),
        { id, label, archived: !makeActive },
      ];
      await upsertItem(`g#${gId}#meta`, 'semesters', { list: nextList });
      if (makeActive) {
        await upsertItem(`g#${gId}#meta`, 'activeSemesterId', { id });
        const gm = (await getItem('groups', gId)) || { id: gId, name: gId };
        await upsertItem('groups', gId, { ...gm, semesterLabel: label });
      }
      return respond(200, { semesters: nextList, activeSemesterId: makeActive ? id : undefined });
    }
    if (action === 'semester.setActive') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const id = String(body.id || '').trim();
      const existingMeta = await getItem(`g#${gId}#meta`, 'semesters');
      const curList =
        existingMeta && Array.isArray(existingMeta.list) && existingMeta.list.length > 0
          ? existingMeta.list
          : DEFAULT_SEMESTERS;
      const target = curList.find((s) => s.id === id);
      if (!target) return respond(404, { error: 'Семестр не найден.' });
      const nextList = curList.map((s) => ({ ...s, archived: s.id !== id }));
      await upsertItem(`g#${gId}#meta`, 'semesters', { list: nextList });
      await upsertItem(`g#${gId}#meta`, 'activeSemesterId', { id });
      const gm = (await getItem('groups', gId)) || { id: gId, name: gId };
      await upsertItem('groups', gId, { ...gm, semesterLabel: target.label });
      return respond(200, { semesters: nextList, activeSemesterId: id });
    }

    // --- GROUP META ---
    if (action === 'group.updateMeta') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const current = (await getItem('groups', gId)) || { id: gId, name: gId };
      const updated = {
        ...current,
        ...(body.semesterLabel !== undefined ? { semesterLabel: String(body.semesterLabel).trim() || current.semesterLabel } : {}),
        ...(body.parityReferenceDate !== undefined ? { parityReferenceDate: String(body.parityReferenceDate) } : {}),
        ...(body.telegramConfig !== undefined ? { telegramConfig: body.telegramConfig } : {}),
      };
      await upsertItem('groups', gId, updated);
      return respond(200, { ok: true });
    }

    // --- SUBJECTS ---
    if (action === 'subject.add' || action === 'subject.update') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const raw = body.subject || {};
      const name = String(raw.name || '').trim();
      const shortName = String(raw.shortName || '').trim() || name.slice(0, 12);
      const teacher = String(raw.teacher || '').trim() || 'Преподаватель';
      const color = ['indigo', 'emerald', 'sky', 'violet', 'amber', 'rose', 'teal'].includes(raw.color)
        ? raw.color
        : 'indigo';
      const controlType = ['exam', 'diff_credit', 'credit'].includes(raw.controlType)
        ? raw.controlType
        : 'diff_credit';
      const hoursTotal = Math.max(0, Number(raw.hoursTotal) || 0);

      if (name.length < 2 || name.length > 100) {
        return respond(400, { error: 'Название предмета должно быть от 2 до 100 символов.' });
      }
      if (shortName.length < 1 || shortName.length > 20) {
        return respond(400, { error: 'Краткое название должно быть от 1 до 20 символов.' });
      }

      if (action === 'subject.update') {
        const id = String(raw.id || '').trim();
        if (!id) return respond(400, { error: 'Не указан предмет.' });
        const existing = await getItem(`g#${gId}#subjects`, id);
        if (!existing) return respond(404, { error: 'Предмет не найден.' });
        const saved = { ...existing, id, name, shortName, teacher, color, controlType, hoursTotal };
        await upsertItem(`g#${gId}#subjects`, id, saved);
        return respond(200, { item: saved });
      }

      const id = uid('sub');
      const saved = { id, name, shortName, teacher, color, controlType, hoursTotal };
      await upsertItem(`g#${gId}#subjects`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'subject.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const id = String(body.id || '').trim();
      if (!id) return respond(400, { error: 'Не указан предмет.' });

      const [schedule, attSessions, grades, homework, labTopics, materials] = await Promise.all([
        listItemsByPk(`g#${gId}#schedule`),
        listItemsByPk(`g#${gId}#attSessions`),
        listItemsByPk(`g#${gId}#grades`),
        listItemsByPk(`g#${gId}#homework`),
        listItemsByPk(`g#${gId}#labTopics`),
        listItemsByPk(`g#${gId}#materials`),
      ]);
      const usedIn = [];
      const count = (arr) => arr.filter((x) => x.data && x.data.subjectId === id).length;
      if (count(schedule) > 0) usedIn.push(`расписании (${count(schedule)})`);
      if (count(attSessions) > 0) usedIn.push(`посещаемости (${count(attSessions)})`);
      if (count(grades) > 0) usedIn.push(`оценках (${count(grades)})`);
      if (count(homework) > 0) usedIn.push(`ДЗ (${count(homework)})`);
      if (count(labTopics) > 0) usedIn.push(`очереди (${count(labTopics)})`);
      if (count(materials) > 0) usedIn.push(`материалах (${count(materials)})`);
      if (usedIn.length > 0) {
        return respond(409, {
          error: `Нельзя удалить предмет: он используется в ${usedIn.join(', ')}.`,
        });
      }

      await deleteItem(`g#${gId}#subjects`, id);
      return respond(200, { ok: true });
    }

    // --- POLYTECH-SCHEDULE API SYNC (optional X-Api-Key) ---
    if (action === 'polytech.syncSchedule') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const apiKey = (process.env.POLYTECH_API_KEY || '').trim();
      if (!apiKey) {
        return respond(503, {
          error:
            'Ключ API polytech-schedule.ru ещё не подключён. Запустите yandex-cloud\\configure-polytech-api.ps1 (пока работает встроенный виджет «Онлайн (ИСПО)»).',
        });
      }

      const startDate = getMoscowMondayISO(0);
      const endObj = new Date(`${startDate}T00:00:00Z`);
      endObj.setUTCDate(endObj.getUTCDate() + 13);
      const endDate = endObj.toISOString().slice(0, 10);

      const url = `https://polytech-schedule.ru/api/schedule/range?start_date=${encodeURIComponent(
        startDate
      )}&end_date=${encodeURIComponent(endDate)}&group=${encodeURIComponent(gId)}`;

      let apiJson;
      try {
        const apiRes = await fetch(url, {
          headers: { 'X-Api-Key': apiKey },
          signal: AbortSignal.timeout(9000),
        });
        if (!apiRes.ok) {
          return respond(502, {
            error: `polytech-schedule.ru вернул HTTP ${apiRes.status}. Проверьте ключ POLYTECH_API_KEY.`,
          });
        }
        apiJson = await apiRes.json();
      } catch {
        return respond(502, { error: 'Не удалось получить данные от polytech-schedule.ru.' });
      }

      const daysObj = (apiJson && apiJson.days) || {};
      const existingSubjects = await listItemsByPk(`g#${gId}#subjects`);
      const subjByNorm = new Map();
      for (const s of existingSubjects) {
        subjByNorm.set(String(s.data.name || '').trim().toLowerCase(), s.data);
        if (s.data.shortName) {
          subjByNorm.set(String(s.data.shortName).trim().toLowerCase(), s.data);
        }
      }

      const oldSchedule = await listItemsByPk(`g#${gId}#schedule`);
      for (const row of oldSchedule) {
        await deleteItem(`g#${gId}#schedule`, row.sk);
      }

      const teachersMap = new Map();
      const colorList = ['indigo', 'emerald', 'sky', 'violet', 'amber', 'rose', 'teal'];
      let colorIdx = existingSubjects.length;
      let syncedCount = 0;

      const sortedDates = Object.keys(daysObj).sort();
      for (const dateStr of sortedDates) {
        const day = daysObj[dateStr];
        if (!day || !Array.isArray(day.lessons)) continue;
        const jsDay = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
        const dayOfWeek = jsDay === 0 ? 7 : jsDay;
        if (dayOfWeek > 6) continue;
        const parity = String(day.week_type || '').toLowerCase().includes('знамен')
          ? 'even'
          : 'odd';

        for (const lesson of day.lessons) {
          if (!lesson || lesson.status === 'cancellation') continue;
          const rawSub = String(lesson.subject || '').trim();
          if (!rawSub) continue;
          const normSub = rawSub.toLowerCase();
          let subObj = subjByNorm.get(normSub);
          if (!subObj) {
            for (const [k, v] of subjByNorm.entries()) {
              if (k.length >= 2 && normSub.includes(k)) {
                subObj = v;
                break;
              }
            }
          }
          if (!subObj) {
            const subId = uid('sub');
            subObj = {
              id: subId,
              name: rawSub.slice(0, 100),
              shortName: rawSub.slice(0, 18),
              teacher: String(lesson.teacher || 'Преподаватель').trim(),
              color: colorList[colorIdx++ % colorList.length],
              controlType: detectLessonType(rawSub) === 'exam' ? 'exam' : 'diff_credit',
              hoursTotal: 72,
            };
            await upsertItem(`g#${gId}#subjects`, subId, subObj);
            subjByNorm.set(normSub, subObj);
          }

          const teacherName = String(lesson.teacher || subObj.teacher || 'Преподаватель').trim();
          const room = lesson.auditorium
            ? String(lesson.auditorium).trim()
            : lesson.campus === 'Дистант'
              ? 'Онлайн'
              : '—';
          const building = mapCampusName(lesson.campus);

          if (teacherName && teacherName !== 'Преподаватель') {
            const existingT = teachersMap.get(teacherName) || {
              subjects: new Set(),
              offices: new Set(),
            };
            existingT.subjects.add(subObj.shortName || subObj.name);
            if (room && room !== '—') existingT.offices.add(`${building}, ${room}`);
            teachersMap.set(teacherName, existingT);
          }

          const entryId = uid('sch');
          const savedEntry = {
            id: entryId,
            dayOfWeek,
            pairNumber: Number(lesson.lesson_number) || 1,
            subjectId: subObj.id,
            type: detectLessonType(rawSub),
            room,
            building,
            teacher: teacherName,
            parity,
            subgroup: lesson.subgroup === 1 || lesson.subgroup === 2 ? lesson.subgroup : null,
            note:
              lesson.status === 'replacement'
                ? `Замена (${dateStr})${lesson.note ? ` · ${lesson.note}` : ''}`
                : lesson.note || undefined,
          };
          await upsertItem(`g#${gId}#schedule`, entryId, savedEntry);
          syncedCount += 1;
        }
      }

      if (teachersMap.size > 0) {
        const oldTeachers = await listItemsByPk(`g#${gId}#teachers`);
        for (const t of oldTeachers) {
          await deleteItem(`g#${gId}#teachers`, t.sk);
        }
        let ti = 1;
        for (const [tName, metaT] of teachersMap.entries()) {
          const tid = `t_ispo_${ti++}`;
          await upsertItem(`g#${gId}#teachers`, tid, {
            id: tid,
            name: tName,
            role: 'Преподаватель ИСПО СПбПУ',
            subjects: Array.from(metaT.subjects).slice(0, 6),
            office: Array.from(metaT.offices).slice(0, 3).join('; ') || 'Уточняется',
          });
        }
      }

      return respond(200, { ok: true, syncedLessons: syncedCount, teachers: teachersMap.size });
    }

    // --- SCHEDULE ---
    if (action === 'schedule.add' || action === 'schedule.update') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const entry = body.entry || {};
      const id = action === 'schedule.update' && entry.id ? String(entry.id) : uid('sch');
      const saved = { ...entry, id };
      await upsertItem(`g#${gId}#schedule`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'schedule.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#schedule`, String(body.id || ''));
      return respond(200, { ok: true });
    }

    // --- ANNOUNCEMENTS ---
    if (action === 'announcement.add') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const id = uid('ann');
      const saved = {
        ...(body.announcement || {}),
        id,
        authorName: user.full_name,
        createdAt: new Date().toISOString(),
      };
      await upsertItem(`g#${gId}#announcements`, id, saved);

      try {
        const groupMeta = await getItem('groups', gId);
        const tg = groupMeta && groupMeta.telegramConfig;
        if (tg && tg.notifyReplacements && tg.chatId && isTelegramConfigured()) {
          const kindLabel =
            saved.kind === 'replacement'
              ? 'Замена расписания'
              : saved.kind === 'urgent'
                ? 'Срочно'
                : 'Объявление';
          const text =
            `<b>${escapeHtml(kindLabel)} · ${escapeHtml(gId)}</b>\n` +
            `<b>${escapeHtml(saved.title || '')}</b>` +
            (saved.body ? `\n${escapeHtml(saved.body)}` : '') +
            (saved.dateTag ? `\nДата: ${escapeHtml(saved.dateTag)}` : '') +
            `\n<i>${escapeHtml(user.full_name)}</i>`;
          await sendTelegramMessage(tg.chatId, text);
        }
      } catch (tgErr) {
        console.error('Telegram announcement notify failed:', tgErr && tgErr.message);
      }

      await notifyGroupPush(
        gId,
        {
          title: saved.kind === 'replacement' ? 'Замена расписания' : saved.title || 'Новое объявление',
          body: saved.kind === 'replacement' ? `${saved.title || ''} ${saved.body || ''}`.trim() : saved.body || '',
          url: './#/schedule',
          tag: `ann-${id}`,
        },
        user.id
      );

      return respond(200, { item: saved });
    }
    if (action === 'announcement.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#announcements`, String(body.id || ''));
      return respond(200, { ok: true });
    }

    // --- WEB PUSH ---
    if (action === 'push.subscribe') {
      if (!isPushConfigured()) {
        return respond(503, { error: 'Web Push не настроен на сервере.' });
      }
      const sub = normalizeSubscription(body.subscription);
      if (!sub) return respond(400, { error: 'Некорректные данные подписки.' });
      const sk = pushKey(sub.endpoint);
      await upsertItem(`g#${gId}#pushSubs`, sk, {
        userId: user.id,
        subscription: sub,
        createdAt: new Date().toISOString(),
      });
      return respond(200, { ok: true });
    }
    if (action === 'push.unsubscribe') {
      const endpoint = String(body.endpoint || '').trim();
      if (endpoint) {
        const sk = pushKey(endpoint);
        const existing = await getItem(`g#${gId}#pushSubs`, sk);
        if (existing && existing.userId === user.id) {
          await deleteItem(`g#${gId}#pushSubs`, sk);
        }
      }
      return respond(200, { ok: true });
    }
    if (action === 'push.test') {
      if (!isPushConfigured()) {
        return respond(503, { error: 'Web Push не настроен на сервере.' });
      }
      const subs = await listItemsByPk(`g#${gId}#pushSubs`);
      const mine = subs.filter((x) => x.data && x.data.userId === user.id && x.data.subscription);
      if (mine.length === 0) {
        return respond(404, { error: 'Сначала включите уведомления на этом устройстве.' });
      }
      let sent = 0;
      for (const row of mine) {
        try {
          await sendWebPush(row.data.subscription, {
            title: `Группа ${gId}`,
            body: 'Уведомления работают — сюда придут оценки, пропуски и замены.',
            url: './#/dashboard',
            tag: 'push-test',
          });
          sent += 1;
        } catch (err) {
          if (err && (err.statusCode === 404 || err.statusCode === 410)) {
            await deleteItem(`g#${gId}#pushSubs`, row.sk);
          }
        }
      }
      return respond(sent > 0 ? 200 : 502, { ok: sent > 0, sent });
    }

    // --- GRADES ---
    if (action === 'grade.add' || action === 'grade.update') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const raw = body.grade || {};
      const val = Number(raw.value);
      if (![2, 3, 4, 5].includes(val)) {
        return respond(400, { error: 'Оценка должна быть 2, 3, 4 или 5.' });
      }
      if (!raw.studentId || !raw.subjectId) {
        return respond(400, { error: 'Укажите студента и предмет.' });
      }
      if (action === 'grade.update') {
        const id = String(raw.id || '').trim();
        if (!id) return respond(400, { error: 'Не указана оценка.' });
        const existing = await getItem(`g#${gId}#grades`, id);
        if (!existing) return respond(404, { error: 'Оценка не найдена.' });
        const saved = {
          ...existing,
          id,
          studentId: String(raw.studentId),
          subjectId: String(raw.subjectId),
          value: val,
          label: String(raw.label || 'Оценка').trim() || 'Оценка',
          date: String(raw.date || existing.date),
          weight: Number(raw.weight ?? existing.weight ?? 1) || 1,
          semesterId: String(raw.semesterId || existing.semesterId || '2026-fall'),
        };
        await upsertItem(`g#${gId}#grades`, id, saved);
        return respond(200, { item: saved });
      }
      const activeSemMeta = await getItem(`g#${gId}#meta`, 'activeSemesterId');
      const id = uid('gr');
      const saved = {
        ...raw,
        id,
        value: val,
        label: String(raw.label || 'Оценка').trim() || 'Оценка',
        weight: Number(raw.weight ?? 1) || 1,
        semesterId: String(raw.semesterId || (activeSemMeta && activeSemMeta.id) || '2027-spring'),
      };
      await upsertItem(`g#${gId}#grades`, id, saved);

      if (saved.studentId !== user.id) {
        const sub = await getItem(`g#${gId}#subjects`, saved.subjectId);
        const subName = sub ? sub.shortName || sub.name : 'Предмет';
        await notifyUserDirect(gId, saved.studentId, {
          title: `Новая оценка · ${subName}`,
          body: `Оценка «${saved.value}» (${saved.label}, ${saved.date})`,
          url: './#/grades',
          tag: `grade-${id}`,
          tgHtml: `<b>Новая оценка · ${escapeHtml(subName)}</b>\nВыставлено: <b>${saved.value}</b> (${escapeHtml(saved.label)}, ${escapeHtml(saved.date)})`,
        });
      }

      return respond(200, { item: saved });
    }
    if (action === 'grade.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#grades`, String(body.id || ''));
      return respond(200, { ok: true });
    }
    if (action === 'grades.syncSheets') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const config = await getItem(`g#${gId}#meta`, 'gradeSheets');
      if (!config || !Array.isArray(config.sources) || config.sources.length === 0) {
        return respond(400, { error: 'Google Таблицы для синхронизации оценок не настроены.' });
      }
      const [groupUsers, gradeItems, debtItems] = await Promise.all([
        listUsersByGroup(gId),
        listItemsByPk(`g#${gId}#grades`),
        listItemsByPk(`g#${gId}#debts`),
      ]);
      try {
        const result = await syncGroupGradesFromSheets({
          gId,
          config,
          users: groupUsers,
          existingGrades: gradeItems.map((x) => x.data),
          existingDebts: debtItems.map((x) => x.data),
          upsertItem,
          deleteItem,
        });
        return respond(200, result);
      } catch (syncErr) {
        return respond(502, {
          error: (syncErr && syncErr.message) || 'Не удалось синхронизировать оценки из Google Таблиц.',
        });
      }
    }

    // --- ATTENDANCE ---
    if (action === 'attendance.addSession') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const activeSemMeta = await getItem(`g#${gId}#meta`, 'activeSemesterId');
      const id = uid('att');
      const saved = {
        id,
        date: body.date,
        pairNumber: Number(body.pairNumber),
        subjectId: body.subjectId,
        topic: body.topic || undefined,
        semesterId: String(body.semesterId || (activeSemMeta && activeSemMeta.id) || '2027-spring'),
      };
      await upsertItem(`g#${gId}#attSessions`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'attendance.setStatus') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const key = `${body.sessionId}::${body.studentId}`;
      const status = body.status;
      if (!['P', 'B', 'Z', 'U', 'N', 'O'].includes(status)) {
        return respond(400, { error: 'Неверный статус.' });
      }
      await upsertItem(`g#${gId}#attRecords`, key, { status });
      if (status !== 'P' && body.studentId && body.studentId !== user.id) {
        const ses = await getItem(`g#${gId}#attSessions`, String(body.sessionId || ''));
        const sub = ses && ses.subjectId ? await getItem(`g#${gId}#subjects`, ses.subjectId) : null;
        const subName = sub ? sub.shortName || sub.name : 'Пара';
        const statusText =
          status === 'N'
            ? 'Пропуск без уваж. причины (Н)'
            : status === 'O'
              ? 'Объяснительная (О)'
              : status === 'B'
                ? 'Больничный (Б)'
                : status === 'Z'
                  ? 'Заявление (З)'
                  : 'Пропуск';
        await notifyUserDirect(gId, String(body.studentId), {
          title: `Посещаемость · ${subName}`,
          body: `${statusText}${ses && ses.date ? ` · ${ses.date}` : ''}`,
          url: './#/attendance',
          tag: `att-${key}`,
          tgHtml: `<b>Посещаемость · ${escapeHtml(subName)}</b>\n${escapeHtml(statusText)}${ses && ses.date ? ` (${escapeHtml(ses.date)}, ${ses.pairNumber} п.)` : ''}`,
        });
      }
      return respond(200, { ok: true });
    }
    if (action === 'attendance.deleteSession') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const sessionId = String(body.id || '');
      await deleteItem(`g#${gId}#attSessions`, sessionId);
      const records = await listItemsByPk(`g#${gId}#attRecords`);
      for (const r of records) {
        if (r.sk.startsWith(`${sessionId}::`)) {
          await deleteItem(`g#${gId}#attRecords`, r.sk);
        }
      }
      return respond(200, { ok: true });
    }

    // --- HOMEWORK ---
    if (action === 'homework.add') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const id = uid('hw');
      const saved = {
        ...(body.item || {}),
        id,
        createdBy: user.full_name,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      await upsertItem(`g#${gId}#homework`, id, saved);

      try {
        const groupMeta = await getItem('groups', gId);
        const tg = groupMeta && groupMeta.telegramConfig;
        if (tg && tg.notifyHomework && tg.chatId && isTelegramConfigured()) {
          const subject = saved.subjectId
            ? await getItem(`g#${gId}#subjects`, saved.subjectId)
            : null;
          const subLabel = subject ? subject.shortName || subject.name : '';
          const text =
            `<b>Новое задание${subLabel ? ` · ${escapeHtml(subLabel)}` : ''}</b>\n` +
            `<b>${escapeHtml(saved.title || '')}</b>` +
            (saved.dueDate ? `\nСрок: ${escapeHtml(saved.dueDate)}` : '') +
            (saved.description ? `\n${escapeHtml(saved.description)}` : '') +
            (saved.link ? `\n${escapeHtml(saved.link)}` : '');
          await sendTelegramMessage(tg.chatId, text);
        }
      } catch (tgErr) {
        console.error('Telegram homework notify failed:', tgErr && tgErr.message);
      }

      await notifyGroupPush(
        gId,
        {
          title: 'Новое домашнее задание',
          body: `${saved.title || ''}${saved.dueDate ? ` · до ${saved.dueDate}` : ''}`,
          url: './#/homework',
          tag: `hw-${id}`,
        },
        user.id
      );

      return respond(200, { item: saved });
    }
    if (action === 'homework.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#homework`, String(body.id || ''));
      return respond(200, { ok: true });
    }
    if (action === 'homework.toggleDone') {
      const homeworkId = String(body.homeworkId || '');
      const existing = (await getItem(`u#${user.id}`, 'hwDone')) || [];
      const has = existing.includes(homeworkId);
      const next = has ? existing.filter((x) => x !== homeworkId) : [...existing, homeworkId];
      await upsertItem(`u#${user.id}`, 'hwDone', next);
      return respond(200, { homeworkDoneIds: next });
    }

    // --- LAB QUEUE ---
    if (action === 'queue.addTopic') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const id = uid('topic');
      const saved = {
        id,
        subjectId: body.subjectId,
        title: String(body.title || '').trim(),
        dueNote: body.dueNote || undefined,
      };
      await upsertItem(`g#${gId}#labTopics`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'queue.deleteTopic') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const topicId = String(body.topicId || '').trim();
      if (!topicId) return respond(400, { error: 'Не указана очередь.' });
      await deleteItem(`g#${gId}#labTopics`, topicId);
      const entries = await listItemsByPk(`g#${gId}#labQueue`);
      for (const e of entries) {
        if (e.data && e.data.topicId === topicId) {
          await deleteItem(`g#${gId}#labQueue`, e.sk);
        }
      }
      return respond(200, { ok: true });
    }
    if (action === 'queue.join') {
      const topicId = String(body.topicId || '');
      const all = await listItemsByPk(`g#${gId}#labQueue`);
      const dup = all.find(
        (x) => x.data.topicId === topicId && x.data.studentId === user.id && x.data.status !== 'done'
      );
      if (dup) return respond(409, { error: 'Вы уже стоите в этой очереди.' });
      const id = uid('lq');
      const saved = {
        id,
        topicId,
        studentId: user.id,
        studentName: user.full_name,
        joinedAt: new Date().toISOString(),
        status: 'waiting',
        comment: body.comment ? String(body.comment).trim() : undefined,
      };
      await upsertItem(`g#${gId}#labQueue`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'queue.leave') {
      const entryId = String(body.entryId || '');
      const item = await getItem(`g#${gId}#labQueue`, entryId);
      if (!item) return respond(200, { ok: true });
      if (item.studentId !== user.id && !isManager) {
        return respond(403, { error: 'Недостаточно прав.' });
      }
      await deleteItem(`g#${gId}#labQueue`, entryId);
      return respond(200, { ok: true });
    }
    if (action === 'queue.callNext') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const topicId = String(body.topicId || '');
      const all = (await listItemsByPk(`g#${gId}#labQueue`))
        .map((x) => x.data)
        .filter((e) => e.topicId === topicId)
        .sort((a, b) => String(a.joinedAt).localeCompare(String(b.joinedAt)));
      const current = all.find((e) => e.status === 'current');
      const next = all.find((e) => e.status === 'waiting');
      if (current) {
        await upsertItem(`g#${gId}#labQueue`, current.id, { ...current, status: 'done' });
      }
      if (next) {
        await upsertItem(`g#${gId}#labQueue`, next.id, { ...next, status: 'current' });
      }
      return respond(200, { ok: true });
    }
    if (action === 'queue.markDone') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const entryId = String(body.entryId || '');
      const item = await getItem(`g#${gId}#labQueue`, entryId);
      if (item) {
        await upsertItem(`g#${gId}#labQueue`, entryId, { ...item, status: 'done' });
      }
      return respond(200, { ok: true });
    }

    // --- MATERIALS ---
    if (action === 'material.add') {
      const id = uid('mat');
      const saved = {
        ...(body.item || {}),
        id,
        addedBy: user.full_name,
        addedById: user.id,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      await upsertItem(`g#${gId}#materials`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'material.delete') {
      const id = String(body.id || '');
      const item = await getItem(`g#${gId}#materials`, id);
      if (!item) return respond(200, { ok: true });
      if (item.addedById !== user.id && !isManager) {
        return respond(403, { error: 'Удалить материал может только автор или руководство.' });
      }
      await deleteItem(`g#${gId}#materials`, id);
      return respond(200, { ok: true });
    }

    // --- POLLS ---
    if (action === 'poll.create') {
      const question = String(body.question || '').trim();
      const options = Array.isArray(body.options)
        ? body.options.map((o) => String(o).trim()).filter(Boolean)
        : [];
      if (question.length < 3 || options.length < 2) {
        return respond(400, { error: 'Укажите вопрос и минимум 2 варианта ответа.' });
      }
      const id = uid('poll');
      const saved = {
        id,
        question,
        description: body.description ? String(body.description).trim() : undefined,
        createdAt: new Date().toISOString().slice(0, 10),
        createdBy: user.full_name,
        createdById: user.id,
        closed: false,
        allowMultiple: Boolean(body.allowMultiple),
        anonymous: Boolean(body.anonymous),
        options: options.map((text) => ({ id: uid('opt'), text, voterIds: [] })),
      };
      await upsertItem(`g#${gId}#polls`, id, saved);

      try {
        const groupMeta = await getItem('groups', gId);
        const tg = groupMeta && groupMeta.telegramConfig;
        if (tg && tg.notifyPolls && tg.chatId && isTelegramConfigured()) {
          const optsText = options.map((o, i) => `${i + 1}. ${escapeHtml(o)}`).join('\n');
          const text =
            `<b>Новый опрос · ${escapeHtml(gId)}</b>\n` +
            `<b>${escapeHtml(question)}</b>` +
            (saved.description ? `\n${escapeHtml(saved.description)}` : '') +
            `\n\n${optsText}`;
          await sendTelegramMessage(tg.chatId, text);
        }
      } catch (tgErr) {
        console.error('Telegram poll notify failed:', tgErr && tgErr.message);
      }

      await notifyGroupPush(
        gId,
        {
          title: 'Новый опрос группы',
          body: question,
          url: './#/useful',
          tag: `poll-${id}`,
        },
        user.id
      );

      const clientPoll = saved.anonymous
        ? {
            ...saved,
            myOptionIds: [],
            options: saved.options.map((o) => ({ id: o.id, text: o.text, voterIds: [], voteCount: 0 })),
          }
        : saved;
      return respond(200, { item: clientPoll });
    }
    if (action === 'poll.vote') {
      const pollId = String(body.pollId || '');
      const optionId = String(body.optionId || '');
      const poll = await getItem(`g#${gId}#polls`, pollId);
      if (!poll || poll.closed) return respond(400, { error: 'Опрос закрыт или не найден.' });
      const updated = {
        ...poll,
        options: poll.options.map((opt) => {
          const prevVoters = Array.isArray(opt.voterIds) ? opt.voterIds : [];
          if (poll.allowMultiple) {
            if (opt.id !== optionId) return { ...opt, voterIds: prevVoters };
            const has = prevVoters.includes(user.id);
            return {
              ...opt,
              voterIds: has ? prevVoters.filter((id) => id !== user.id) : [...prevVoters, user.id],
            };
          }
          const filtered = prevVoters.filter((id) => id !== user.id);
          return opt.id === optionId
            ? { ...opt, voterIds: [...filtered, user.id] }
            : { ...opt, voterIds: filtered };
        }),
      };
      await upsertItem(`g#${gId}#polls`, pollId, updated);
      const clientPoll = updated.anonymous
        ? {
            ...updated,
            myOptionIds: updated.options
              .filter((o) => o.voterIds.includes(user.id))
              .map((o) => o.id),
            options: updated.options.map((o) => ({
              id: o.id,
              text: o.text,
              voterIds: [],
              voteCount: o.voterIds.length,
            })),
          }
        : updated;
      return respond(200, { item: clientPoll });
    }
    if (action === 'poll.toggleClosed') {
      const pollId = String(body.pollId || '');
      const poll = await getItem(`g#${gId}#polls`, pollId);
      if (!poll) return respond(404, { error: 'Опрос не найден.' });
      if (poll.createdById !== user.id && !isManager) {
        return respond(403, { error: 'Недостаточно прав.' });
      }
      const updated = { ...poll, closed: !poll.closed };
      await upsertItem(`g#${gId}#polls`, pollId, updated);
      const clientPoll = updated.anonymous
        ? {
            ...updated,
            myOptionIds: updated.options
              .filter((o) => Array.isArray(o.voterIds) && o.voterIds.includes(user.id))
              .map((o) => o.id),
            options: updated.options.map((o) => ({
              id: o.id,
              text: o.text,
              voterIds: [],
              voteCount: Array.isArray(o.voterIds) ? o.voterIds.length : 0,
            })),
          }
        : updated;
      return respond(200, { item: clientPoll });
    }
    if (action === 'poll.delete') {
      const pollId = String(body.pollId || '');
      const poll = await getItem(`g#${gId}#polls`, pollId);
      if (!poll) return respond(200, { ok: true });
      if (poll.createdById !== user.id && !isManager) {
        return respond(403, { error: 'Недостаточно прав.' });
      }
      await deleteItem(`g#${gId}#polls`, pollId);
      return respond(200, { ok: true });
    }

    // --- SESSION EXAMS ---
    if (action === 'exam.add' || action === 'exam.update') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const raw = body.exam || {};
      const subjectId = String(raw.subjectId || '').trim();
      if (!subjectId) return respond(400, { error: 'Выберите предмет.' });
      const id = action === 'exam.update' ? String(raw.id || '').trim() : uid('exm');
      if (!id) return respond(400, { error: 'Не указана запись.' });
      const saved = {
        id,
        subjectId,
        type: ['exam', 'diff_credit', 'credit'].includes(raw.type) ? raw.type : 'exam',
        date: String(raw.date || '').trim(),
        time: String(raw.time || '09:00').trim(),
        room: String(raw.room || '').trim(),
        teacher: String(raw.teacher || '').trim(),
        consultation: String(raw.consultation || '').trim() || undefined,
        ticketsUrl: String(raw.ticketsUrl || '').trim() || undefined,
        note: String(raw.note || '').trim() || undefined,
      };
      await upsertItem(`g#${gId}#sessionExams`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'exam.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#sessionExams`, String(body.id || ''));
      return respond(200, { ok: true });
    }
    if (action === 'exam.setStatus') {
      const examId = String(body.examId || '').trim();
      const status = String(body.status || 'pending');
      if (!examId || !['pending', 'admitted', 'passed', 'retake'].includes(status)) {
        return respond(400, { error: 'Недопустимый статус.' });
      }
      const prev = (await getItem(`u#${user.id}`, 'examStatuses')) || {};
      const updated = { ...prev, [examId]: status };
      await upsertItem(`u#${user.id}`, 'examStatuses', updated);
      return respond(200, { examStatuses: updated });
    }

    // --- DEBTS ---
    if (action === 'debt.add') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const raw = body.debt || {};
      if (!raw.studentId || !raw.subjectId || !String(raw.label || '').trim()) {
        return respond(400, { error: 'Укажите студента, предмет и название долга.' });
      }
      const activeSemMeta = await getItem(`g#${gId}#meta`, 'activeSemesterId');
      const id = uid('debt');
      const saved = {
        id,
        studentId: String(raw.studentId),
        subjectId: String(raw.subjectId),
        label: String(raw.label).trim(),
        note: String(raw.note || '').trim() || undefined,
        semesterId: String(raw.semesterId || (activeSemMeta && activeSemMeta.id) || '2026-fall'),
        resolved: false,
        source: 'manual',
      };
      await upsertItem(`g#${gId}#debts`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'debt.toggleDone') {
      const id = String(body.id || '').trim();
      const item = await getItem(`g#${gId}#debts`, id);
      if (!item) return respond(404, { error: 'Долг не найден.' });
      if (item.studentId !== user.id && !isManager) {
        return respond(403, { error: 'Недостаточно прав.' });
      }
      const updated = { ...item, resolved: !item.resolved };
      await upsertItem(`g#${gId}#debts`, id, updated);
      return respond(200, { item: updated });
    }
    if (action === 'debt.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#debts`, String(body.id || ''));
      return respond(200, { ok: true });
    }

    // --- COURSEWORK / PROJECT TOPICS ---
    if (action === 'topic.add') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      const raw = body.topic || {};
      const title = String(raw.title || '').trim();
      const subjectId = String(raw.subjectId || '').trim();
      if (!subjectId || title.length < 3) {
        return respond(400, { error: 'Укажите предмет и название темы.' });
      }
      const id = uid('top');
      const saved = {
        id,
        subjectId,
        category: String(raw.category || 'Курсовая').trim(),
        title,
        description: String(raw.description || '').trim() || undefined,
        claimedById: null,
        claimedByName: null,
      };
      await upsertItem(`g#${gId}#courseTopics`, id, saved);
      return respond(200, { item: saved });
    }
    if (action === 'topic.claim') {
      const id = String(body.id || '').trim();
      const item = await getItem(`g#${gId}#courseTopics`, id);
      if (!item) return respond(404, { error: 'Тема не найдена.' });
      if (item.claimedById && item.claimedById !== user.id) {
        return respond(409, { error: `Тему уже занял(а): ${item.claimedByName}.` });
      }
      const all = await listItemsByPk(`g#${gId}#courseTopics`);
      const alreadyMine = all.find(
        (x) =>
          x.data.id !== id &&
          x.data.subjectId === item.subjectId &&
          x.data.category === item.category &&
          x.data.claimedById === user.id
      );
      if (alreadyMine && !isManager) {
        return respond(409, {
          error: `Вы уже заняли тему «${alreadyMine.data.title}». Сначала освободите её.`,
        });
      }
      const updated = { ...item, claimedById: user.id, claimedByName: user.full_name };
      await upsertItem(`g#${gId}#courseTopics`, id, updated);
      return respond(200, { item: updated });
    }
    if (action === 'topic.release') {
      const id = String(body.id || '').trim();
      const item = await getItem(`g#${gId}#courseTopics`, id);
      if (!item) return respond(404, { error: 'Тема не найдена.' });
      if (item.claimedById !== user.id && !isManager) {
        return respond(403, { error: 'Недостаточно прав.' });
      }
      const updated = { ...item, claimedById: null, claimedByName: null };
      await upsertItem(`g#${gId}#courseTopics`, id, updated);
      return respond(200, { item: updated });
    }
    if (action === 'topic.delete') {
      if (!isManager) return respond(403, { error: 'Недостаточно прав.' });
      await deleteItem(`g#${gId}#courseTopics`, String(body.id || ''));
      return respond(200, { ok: true });
    }

    return respond(400, { error: `Неизвестное действие: ${action}` });
  } catch (err) {
    console.error('API Error:', err);
    return respond(500, { error: 'Внутренняя ошибка сервера Yandex Cloud.' });
  }
}

async function runScheduledJobs(context) {
  await ensureInitialized(context);
  const groups = await listItemsByPk('groups');
  const results = [];
  for (const g of groups) {
    const gId = g.data && g.data.id;
    if (!gId) continue;
    const summary = { gId };
    try {
      const gradeSheets = await getItem(`g#${gId}#meta`, 'gradeSheets');
      if (gradeSheets && Array.isArray(gradeSheets.sources) && gradeSheets.sources.length > 0) {
        const [users, grades, debts] = await Promise.all([
          listUsersByGroup(gId),
          listItemsByPk(`g#${gId}#grades`),
          listItemsByPk(`g#${gId}#debts`),
        ]);
        const syncRes = await syncGroupGradesFromSheets({
          gId,
          config: gradeSheets,
          users,
          existingGrades: grades.map((x) => x.data),
          existingDebts: debts.map((x) => x.data),
          upsertItem,
          deleteItem,
        });
        summary.sheets = { upserted: syncRes.upserted, debtsSynced: syncRes.debtsSynced };
        if (syncRes.upserted > 0 || syncRes.debtsSynced > 0 || syncRes.removedDuplicates > 0) {
          await touchGroup(gId);
        }
      }
    } catch (err) {
      summary.sheetsError = err && err.message;
    }

    try {
      const tg = g.data.telegramConfig;
      if (tg && tg.notifyMorningDigest && tg.chatId && isTelegramConfigured()) {
        const [subjects, schedule, homework, bellSlots] = await Promise.all([
          listItemsByPk(`g#${gId}#subjects`),
          listItemsByPk(`g#${gId}#schedule`),
          listItemsByPk(`g#${gId}#homework`),
          getItem(`g#${gId}#meta`, 'bellSlots'),
        ]);
        const html = buildMorningDigestHtml({
          groupId: gId,
          parityReferenceDate: g.data.parityReferenceDate || '2026-08-31',
          schedule: schedule.map((x) => x.data),
          subjects: subjects.map((x) => x.data),
          homework: homework.map((x) => x.data),
          bellSlots: Array.isArray(bellSlots) ? bellSlots : [],
        });
        await sendTelegramMessage(tg.chatId, html);
        summary.digestSent = true;
      }
    } catch (err) {
      summary.digestError = err && err.message;
    }
    results.push(summary);
  }
  return results;
}

module.exports.handler = async function (event, context) {
  if (
    event &&
    Array.isArray(event.messages) &&
    event.messages.some(
      (m) =>
        m &&
        m.event_metadata &&
        m.event_metadata.event_type === 'yandex.cloud.events.serverless.triggers.TimerMessage'
    )
  ) {
    try {
      const results = await runScheduledJobs(context);
      return respond(200, { ok: true, trigger: true, results });
    } catch (err) {
      console.error('Scheduled trigger error:', err && err.message);
      return respond(500, { ok: false, error: 'Trigger failed' });
    }
  }

  const meta = { action: '', gId: '' };
  const res = await handleRequest(event, context, meta);
  if (
    res &&
    res.statusCode >= 200 &&
    res.statusCode < 300 &&
    meta.gId &&
    MUTATING_ACTIONS.has(meta.action)
  ) {
    try {
      await touchGroup(meta.gId);
    } catch (err) {
      console.error('touchGroup failed:', err && err.message);
    }
  }
  return res;
};
