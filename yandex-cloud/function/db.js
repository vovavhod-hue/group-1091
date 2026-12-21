'use strict';

const crypto = require('crypto');
const {
  Driver,
  TokenAuthService,
  TypedValues,
  TableDescription,
  Column,
  Types,
} = require('ydb-sdk');
const { hashPassword } = require('./auth');

const DEFAULT_GROUP_ID = '24290907/1091';
const AVATAR_PALETTE = [
  'bg-indigo-600',
  'bg-violet-600',
  'bg-sky-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-teal-600',
];

let driverPromise = null;
let initDone = false;
let latestAccessToken = null;
let latestTokenExpiresAt = 0;

async function fetchMetadataToken() {
  const res = await fetch(
    'http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' } }
  );
  if (!res.ok) throw new Error(`Metadata token HTTP ${res.status}`);
  const json = await res.json();
  if (!json || !json.access_token) throw new Error('Metadata token missing access_token');
  latestAccessToken = json.access_token;
  latestTokenExpiresAt = Date.now() + Math.max(60, Number(json.expires_in || 3600) - 120) * 1000;
  return latestAccessToken;
}

function setInvocationToken(context) {
  if (context && context.token && context.token.access_token) {
    latestAccessToken = context.token.access_token;
    const ttlSec = Math.max(60, Number(context.token.expires_in || 3600) - 120);
    latestTokenExpiresAt = Date.now() + ttlSec * 1000;
  }
}

const dynamicAuthService = {
  async getAuthMetadata() {
    if (!latestAccessToken || Date.now() >= latestTokenExpiresAt) {
      await fetchMetadataToken();
    }
    return new TokenAuthService(latestAccessToken).getAuthMetadata();
  },
};

function uid(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function getDriver() {
  if (!driverPromise) {
    driverPromise = (async () => {
      const rawEndpoint = (process.env.YDB_ENDPOINT || '').trim();
      const endpoint = rawEndpoint.replace(/^grpcs?:\/\//, '').replace(/\/+$/, '');
      const rawDb = (process.env.YDB_DATABASE || '').trim();
      const database = rawDb.startsWith('/') ? rawDb : `/${rawDb}`;
      if (!endpoint || !database || database === '/') {
        throw new Error('Не заданы YDB_ENDPOINT и YDB_DATABASE');
      }
      const driver = new Driver({
        endpoint: `grpcs://${endpoint}`,
        database,
        authService: dynamicAuthService,
      });
      const ready = await driver.ready(10000);
      if (!ready) {
        driverPromise = null;
        throw new Error('Таймаут подключения к YDB Serverless');
      }
      return driver;
    })();
  }
  return driverPromise;
}

/** Преобразует ResultSet YDB в массив обычных JS-объектов (без декораторов и проблем версий SDK). */
function rowsToObjects(resultSet) {
  if (!resultSet || !resultSet.rows || !resultSet.columns) return [];
  const cols = resultSet.columns.map((c) => c.name);
  return resultSet.rows.map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      const item = row.items[i];
      if (!item || item.nullFlagValue !== undefined && item.nullFlagValue !== null) {
        obj[cols[i]] = null;
      } else if (item.textValue !== undefined && item.textValue !== null) {
        obj[cols[i]] = item.textValue;
      } else if (item.boolValue !== undefined && item.boolValue !== null) {
        obj[cols[i]] = item.boolValue;
      } else if (item.uint64Value !== undefined && item.uint64Value !== null) {
        obj[cols[i]] = Number(item.uint64Value);
      } else if (item.int64Value !== undefined && item.int64Value !== null) {
        obj[cols[i]] = Number(item.int64Value);
      } else if (item.int32Value !== undefined && item.int32Value !== null) {
        obj[cols[i]] = Number(item.int32Value);
      } else {
        obj[cols[i]] = null;
      }
    }
    return obj;
  });
}

async function query(yql, params = {}) {
  const driver = await getDriver();
  return driver.tableClient.withSessionRetry(async (session) => {
    return session.executeQuery(yql, params);
  });
}

async function upsertItem(pk, sk, payloadObj) {
  const now = new Date().toISOString();
  await query(
    `
      DECLARE $pk AS Utf8;
      DECLARE $sk AS Utf8;
      DECLARE $payload AS Utf8;
      DECLARE $updatedAt AS Utf8;
      UPSERT INTO portal_items (pk, sk, payload, updated_at)
      VALUES ($pk, $sk, $payload, $updatedAt);
    `,
    {
      $pk: TypedValues.utf8(pk),
      $sk: TypedValues.utf8(sk),
      $payload: TypedValues.utf8(JSON.stringify(payloadObj)),
      $updatedAt: TypedValues.utf8(now),
    }
  );
}

async function deleteItem(pk, sk) {
  await query(
    `
      DECLARE $pk AS Utf8;
      DECLARE $sk AS Utf8;
      DELETE FROM portal_items WHERE pk = $pk AND sk = $sk;
    `,
    {
      $pk: TypedValues.utf8(pk),
      $sk: TypedValues.utf8(sk),
    }
  );
}

async function listItemsByPk(pk) {
  const res = await query(
    `
      DECLARE $pk AS Utf8;
      SELECT sk, payload, updated_at FROM portal_items WHERE pk = $pk;
    `,
    { $pk: TypedValues.utf8(pk) }
  );
  return rowsToObjects(res.resultSets[0]).map((row) => ({
    sk: row.sk,
    data: JSON.parse(row.payload),
    updatedAt: row.updated_at,
  }));
}

async function getItem(pk, sk) {
  const res = await query(
    `
      DECLARE $pk AS Utf8;
      DECLARE $sk AS Utf8;
      SELECT payload FROM portal_items WHERE pk = $pk AND sk = $sk LIMIT 1;
    `,
    {
      $pk: TypedValues.utf8(pk),
      $sk: TypedValues.utf8(sk),
    }
  );
  const rows = rowsToObjects(res.resultSets[0]);
  return rows.length > 0 && rows[0].payload ? JSON.parse(rows[0].payload) : null;
}

async function getUserByEmail(email) {
  const res = await query(
    `
      DECLARE $email AS Utf8;
      SELECT id, email, full_name, group_id, role, subgroup, avatar_color, password_hash, created_at
      FROM portal_users
      WHERE email = $email
      LIMIT 1;
    `,
    { $email: TypedValues.utf8(email.toLowerCase()) }
  );
  const rows = rowsToObjects(res.resultSets[0]);
  return rows[0] || null;
}

async function getUserById(id) {
  const res = await query(
    `
      DECLARE $id AS Utf8;
      SELECT id, email, full_name, group_id, role, subgroup, avatar_color, created_at
      FROM portal_users
      WHERE id = $id
      LIMIT 1;
    `,
    { $id: TypedValues.utf8(id) }
  );
  const rows = rowsToObjects(res.resultSets[0]);
  return rows[0] || null;
}

async function listUsersByGroup(groupId) {
  const res = await query(
    `
      DECLARE $groupId AS Utf8;
      SELECT id, email, full_name, group_id, role, subgroup, avatar_color, created_at
      FROM portal_users
      WHERE group_id = $groupId;
    `,
    { $groupId: TypedValues.utf8(groupId) }
  );
  return rowsToObjects(res.resultSets[0]);
}

async function upsertUser(user) {
  await query(
    `
      DECLARE $id AS Utf8;
      DECLARE $email AS Utf8;
      DECLARE $fullName AS Utf8;
      DECLARE $groupId AS Utf8;
      DECLARE $role AS Utf8;
      DECLARE $subgroup AS Int32;
      DECLARE $avatarColor AS Utf8;
      DECLARE $passwordHash AS Utf8;
      DECLARE $createdAt AS Utf8;
      UPSERT INTO portal_users (
        id, email, full_name, group_id, role, subgroup, avatar_color, password_hash, created_at
      ) VALUES (
        $id, $email, $fullName, $groupId, $role, $subgroup, $avatarColor, $passwordHash, $createdAt
      );
    `,
    {
      $id: TypedValues.utf8(user.id),
      $email: TypedValues.utf8(user.email.toLowerCase()),
      $fullName: TypedValues.utf8(user.full_name),
      $groupId: TypedValues.utf8(user.group_id),
      $role: TypedValues.utf8(user.role),
      $subgroup: TypedValues.int32(user.subgroup || 1),
      $avatarColor: TypedValues.utf8(user.avatar_color || 'bg-indigo-600'),
      $passwordHash: TypedValues.utf8(user.password_hash),
      $createdAt: TypedValues.utf8(user.created_at),
    }
  );
}

async function ensureInitialized(context) {
  setInvocationToken(context);
  if (initDone) return;
  const driver = await getDriver();

  await driver.tableClient.withSession(async (session) => {
    try {
      await session.describeTable('portal_users');
    } catch {
      const usersDesc = new TableDescription()
        .withColumn(new Column('id', Types.optional(Types.UTF8)))
        .withColumn(new Column('email', Types.optional(Types.UTF8)))
        .withColumn(new Column('full_name', Types.optional(Types.UTF8)))
        .withColumn(new Column('group_id', Types.optional(Types.UTF8)))
        .withColumn(new Column('role', Types.optional(Types.UTF8)))
        .withColumn(new Column('subgroup', Types.optional(Types.INT32)))
        .withColumn(new Column('avatar_color', Types.optional(Types.UTF8)))
        .withColumn(new Column('password_hash', Types.optional(Types.UTF8)))
        .withColumn(new Column('created_at', Types.optional(Types.UTF8)))
        .withPrimaryKey('id');
      await session.createTable('portal_users', usersDesc);
    }

    let needsCreateItems = false;
    try {
      const desc = await session.describeTable('portal_items');
      // Самовосстановление, если таблица была создана со старым одиночным ключом ['pk']
      if (!desc.primaryKey || desc.primaryKey.length < 2) {
        await session.dropTable('portal_items');
        needsCreateItems = true;
      }
    } catch {
      needsCreateItems = true;
    }

    if (needsCreateItems) {
      const itemsDesc = new TableDescription()
        .withColumn(new Column('pk', Types.optional(Types.UTF8)))
        .withColumn(new Column('sk', Types.optional(Types.UTF8)))
        .withColumn(new Column('payload', Types.optional(Types.UTF8)))
        .withColumn(new Column('updated_at', Types.optional(Types.UTF8)))
        .withPrimaryKeys('pk', 'sk');
      await session.createTable('portal_items', itemsDesc);
    }
  });

  // Автозаполнение стартовой группы 24290907/1091 (один раз)
  const existingGroup = await getItem('groups', DEFAULT_GROUP_ID);
  if (!existingGroup) {
    await seedGroup(DEFAULT_GROUP_ID, 'Основная учебная группа');
  }

  // Автосоздание администратора из переменных окружения (пароль НЕ хранится в коде!)
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const adminName = (process.env.ADMIN_NAME || 'Администратор').trim();
  if (adminEmail && adminPassword) {
    const existingAdmin = await getUserByEmail(adminEmail);
    if (!existingAdmin) {
      await upsertUser({
        id: uid('usr'),
        email: adminEmail,
        full_name: adminName,
        group_id: DEFAULT_GROUP_ID,
        role: 'admin',
        subgroup: 1,
        avatar_color: AVATAR_PALETTE[0],
        password_hash: hashPassword(adminPassword),
        created_at: new Date().toISOString(),
      });
    } else if (existingAdmin.role !== 'admin') {
      await query(
        `
          DECLARE $id AS Utf8;
          UPDATE portal_users SET role = 'admin' WHERE id = $id;
        `,
        { $id: TypedValues.utf8(existingAdmin.id) }
      );
    }
  }

  initDone = true;
}

async function seedGroup(groupId, subtitle) {
  await upsertItem('groups', groupId, {
    id: groupId,
    name: groupId,
    subtitle: subtitle || null,
    semesterLabel: 'Осень 2026 · 2 курс',
    parityReferenceDate: '2026-09-07',
    telegramConfig: {
      botUsername: '',
      chatId: '',
      notifyReplacements: true,
      notifyHomework: true,
      notifyPolls: false,
    },
  });

  const bellSlots = [
    { number: 1, start: '08:30', end: '10:00', breakAfterMin: 15 },
    { number: 2, start: '10:15', end: '11:45', breakAfterMin: 30 },
    { number: 3, start: '12:15', end: '13:45', breakAfterMin: 15 },
    { number: 4, start: '14:00', end: '15:30', breakAfterMin: 15 },
    { number: 5, start: '15:45', end: '17:15', breakAfterMin: 10 },
    { number: 6, start: '17:25', end: '18:55', breakAfterMin: 0 },
  ];
  await upsertItem(`g#${groupId}#meta`, 'bellSlots', bellSlots);

  const subjects = [
    { id: 'sub_web', name: 'Веб-разработка', shortName: 'Веб', teacher: 'Преподаватель', color: 'indigo', controlType: 'exam', hoursTotal: 108 },
    { id: 'sub_db', name: 'Базы данных', shortName: 'БД', teacher: 'Преподаватель', color: 'emerald', controlType: 'exam', hoursTotal: 90 },
    { id: 'sub_math', name: 'Высшая математика', shortName: 'Вышмат', teacher: 'Преподаватель', color: 'sky', controlType: 'diff_credit', hoursTotal: 72 },
    { id: 'sub_os', name: 'Операционные системы', shortName: 'ОС', teacher: 'Преподаватель', color: 'violet', controlType: 'diff_credit', hoursTotal: 72 },
    { id: 'sub_eng', name: 'Иностранный язык', shortName: 'Англ. яз.', teacher: 'Преподаватель', color: 'amber', controlType: 'credit', hoursTotal: 54 },
    { id: 'sub_phys', name: 'Физика', shortName: 'Физика', teacher: 'Преподаватель', color: 'rose', controlType: 'exam', hoursTotal: 64 },
    { id: 'sub_pe', name: 'Физическая культура', shortName: 'Физ-ра', teacher: 'Преподаватель', color: 'teal', controlType: 'credit', hoursTotal: 48 },
  ];
  for (const s of subjects) {
    await upsertItem(`g#${groupId}#subjects`, s.id, s);
  }

  const schedule = [
    { id: 'sch_1', dayOfWeek: 1, pairNumber: 1, subjectId: 'sub_math', type: 'lecture', room: '204', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_2', dayOfWeek: 1, pairNumber: 2, subjectId: 'sub_web', type: 'lab', room: '312', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_3', dayOfWeek: 1, pairNumber: 3, subjectId: 'sub_eng', type: 'practice', room: '108', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'odd' },
    { id: 'sch_4', dayOfWeek: 1, pairNumber: 3, subjectId: 'sub_pe', type: 'practice', room: 'Зал №1', building: 'Спорткорпус', teacher: 'Укажите преподавателя', parity: 'even' },
    { id: 'sch_5', dayOfWeek: 2, pairNumber: 1, subjectId: 'sub_db', type: 'lecture', room: '210', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_6', dayOfWeek: 2, pairNumber: 2, subjectId: 'sub_db', type: 'lab', room: '315', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_7', dayOfWeek: 3, pairNumber: 1, subjectId: 'sub_os', type: 'lecture', room: '301', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_8', dayOfWeek: 3, pairNumber: 2, subjectId: 'sub_math', type: 'practice', room: '206', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_9', dayOfWeek: 4, pairNumber: 1, subjectId: 'sub_web', type: 'lecture', room: '101', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_10', dayOfWeek: 4, pairNumber: 2, subjectId: 'sub_phys', type: 'lab', room: '409', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'odd' },
    { id: 'sch_11', dayOfWeek: 4, pairNumber: 2, subjectId: 'sub_eng', type: 'practice', room: '108', building: 'Главный', teacher: 'Укажите преподавателя', parity: 'even' },
    { id: 'sch_12', dayOfWeek: 5, pairNumber: 1, subjectId: 'sub_db', type: 'practice', room: '315', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
    { id: 'sch_13', dayOfWeek: 5, pairNumber: 2, subjectId: 'sub_os', type: 'practice', room: '310', building: 'ИТ-корпус', teacher: 'Укажите преподавателя', parity: 'both' },
  ];
  for (const e of schedule) {
    await upsertItem(`g#${groupId}#schedule`, e.id, e);
  }

  await upsertItem(`g#${groupId}#announcements`, 'ann_welcome', {
    id: 'ann_welcome',
    title: 'Портал работает на Yandex Cloud',
    body: `База данных YDB Serverless и серверless API развёрнуты в РФ (ru-central1) — сайт открывается быстро в Яндекс Браузере и без VPN.`,
    kind: 'info',
    pinned: true,
    authorName: 'Администратор',
    createdAt: new Date().toISOString(),
  });

  await upsertItem(`g#${groupId}#labTopics`, 'topic_web_1', {
    id: 'topic_web_1',
    subjectId: 'sub_web',
    title: 'ЛР №1 — Стартовая очередь',
    dueNote: 'Отредактируйте или добавьте актуальные работы',
  });

  const buildings = [
    { id: 'b_1', building: 'Главный корпус', address: 'Укажите адрес корпуса', rooms: '108, 204–210, 405, 409', note: 'Столовая и библиотека.' },
    { id: 'b_2', building: 'ИТ-корпус', address: 'Укажите адрес корпуса', rooms: '101, 310, 312, 315', note: 'Вход по пропуску.' },
    { id: 'b_3', building: 'Спорткорпус', address: 'Укажите адрес корпуса', rooms: 'Зал №1', note: 'Нужна сменная обувь.' },
  ];
  for (const b of buildings) {
    await upsertItem(`g#${groupId}#buildings`, b.id, b);
  }

  await upsertItem(`g#${groupId}#teachers`, 't_1', {
    id: 't_1',
    name: 'Добавьте преподавателя',
    role: 'Укажите должность и контакты',
    subjects: ['Веб-разработка'],
    office: 'Укажите кабинет',
  });
}

module.exports = {
  DEFAULT_GROUP_ID,
  AVATAR_PALETTE,
  uid,
  query,
  rowsToObjects,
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
};
