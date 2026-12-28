'use strict';

const RU_MONTHS = {
  янв: 1,
  фев: 2,
  мар: 3,
  апр: 4,
  май: 5,
  мая: 5,
  июн: 6,
  июл: 7,
  авг: 8,
  сен: 9,
  сент: 9,
  окт: 10,
  ноя: 11,
  нояб: 11,
  дек: 12,
};

function norm(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      // ignore CR
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parseRuShortDate(raw, academicStartYear = 2026) {
  const s = norm(raw).replace(/\./g, '').trim();
  const m = s.match(/^(\d{1,2})\s*[-–\s]\s*([а-я]+)$/);
  if (!m) return null;
  const day = Number(m[1]);
  const monKey = Object.keys(RU_MONTHS).find((k) => m[2].startsWith(k));
  const mon = monKey ? RU_MONTHS[monKey] : 0;
  if (!day || day < 1 || day > 31 || !mon) return null;
  const year = mon >= 8 ? academicStartYear : academicStartYear + 1;
  return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseGradeVal(raw) {
  const s = String(raw || '').trim();
  if (!/^[2345]$/.test(s)) return null;
  return Number(s);
}

function scoreToKrGrade(raw) {
  const s = String(raw || '').trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const score = Number(s);
  if (score >= 25) return { value: 5, score };
  if (score >= 15) return { value: 4, score };
  if (score >= 5) return { value: 3, score };
  if (score < 0) return { value: 2, score };
  return null;
}

function matchUserByName(users, fullNameRaw) {
  const tokens = norm(fullNameRaw).split(' ').filter(Boolean);
  if (tokens.length === 0) return null;
  const surname = tokens[0];
  const first = tokens[1] || '';

  const candidates = users.filter((u) => norm(u.full_name).split(' ').includes(surname));
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1 && first) {
    const exactFirst = candidates.filter((u) => norm(u.full_name).split(' ').includes(first));
    if (exactFirst.length === 1) return exactFirst[0];
  }
  return null;
}

async function fetchSheetCsv(spreadsheetId, gid) {
  const safeId = String(spreadsheetId || '').trim();
  const safeGid = String(gid ?? '').trim();
  if (!/^[A-Za-z0-9_-]{15,80}$/.test(safeId) || !/^\d+$/.test(safeGid)) {
    throw new Error('Некорректный идентификатор таблицы Google.');
  }
  const url = `https://docs.google.com/spreadsheets/d/${safeId}/export?format=csv&gid=${safeGid}`;
  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`Google Таблица вернула HTTP ${res.status}. Проверьте доступ «по ссылке».`);
  }
  const finalHost = res.url ? new URL(res.url).hostname : 'docs.google.com';
  if (!finalHost.endsWith('google.com') && !finalHost.endsWith('googleusercontent.com')) {
    throw new Error('Неожиданный редирект при загрузке таблицы.');
  }
  const text = await res.text();
  return parseCsv(text);
}

function extract1cGrades(rows, source, users) {
  const subjectId = source.subjectId;
  const academicStartYear = Number(source.academicStartYear || 2026);
  const dateRow = rows[1] || [];
  const labelRow = rows[2] || [];

  const columns = [];
  let lastDate = `${academicStartYear}-09-09`;
  for (let c = 2; c < Math.max(dateRow.length, labelRow.length); c++) {
    const dParsed = parseRuShortDate(dateRow[c], academicStartYear);
    if (dParsed) lastDate = dParsed;

    const lbl = norm(labelRow[c]);
    if (/^\d+$/.test(lbl)) {
      columns.push({
        col: c,
        slot: `lr${lbl}`,
        label: `ЛР ${lbl}`,
        date: dParsed || lastDate,
        isFinal: false,
      });
    } else if (lbl === 'итог' || lbl.startsWith('итог ')) {
      columns.push({
        col: c,
        slot: 'final',
        label: source.finalLabel || 'Итог V сем.',
        date: source.finalDate || lastDate,
        isFinal: true,
      });
    }
  }

  const upserts = [];
  const debts = [];
  const clearedDebtIds = new Set();
  const syncedDates = new Set(columns.map((x) => x.date));
  const matchedUserIds = new Set();
  const semesterId = source.semesterId || '2026-fall';

  for (let r = 3; r < rows.length; r++) {
    const row = rows[r] || [];
    const numStr = String(row[0] || '').trim();
    const rowNum = Number(numStr);
    const nameRaw = String(row[1] || '').trim();
    if (!/^\d+$/.test(numStr) || !nameRaw) continue;

    const user = matchUserByName(users, nameRaw);
    if (!user) continue;
    matchedUserIds.add(user.id);

    for (const col of columns) {
      const rawCell = String(row[col.col] || '').trim();
      const value = parseGradeVal(rawCell);
      const debtId = `debt_1c_${rowNum}_${col.slot}`;
      if (value !== null) {
        upserts.push({
          id: `gr_gs1c_${rowNum}_${col.slot}`,
          studentId: user.id,
          subjectId,
          value,
          label: col.label,
          date: col.date,
          weight: 1,
          semesterId,
        });
        clearedDebtIds.add(debtId);
      } else if (!col.isFinal && (rawCell === '-' || rawCell.toLowerCase() === 'н/с')) {
        debts.push({
          id: debtId,
          studentId: user.id,
          subjectId,
          label: col.label,
          note: 'Отмечено «-» в таблице 1С',
          semesterId,
          resolved: false,
          source: 'sheet',
        });
      }
    }
  }

  return {
    upserts,
    debts,
    clearedDebtIds,
    matchedUserIds,
    syncedDates,
    idPrefix: 'gr_gs1c_',
    debtPrefix: 'debt_1c_',
    replaceMatchingDates: true,
  };
}

function extractTrizbdGrades(rows, source, users) {
  const subjectId = source.subjectId;
  const header = rows[0] || [];
  const labDates = source.labDates || {};
  const fallbackDate = source.fallbackDate || new Date().toISOString().slice(0, 10);

  const columns = [];
  let finalCol = -1;
  let fixedCol = -1;

  for (let c = 2; c < header.length; c++) {
    const h = norm(header[c]).replace(/\s+/g, '');
    if (h === 'лаб') {
      columns.push({
        col: c,
        kind: 'grade',
        slot: 'lab0',
        label: 'ЛАБ (ввод.)',
        date: labDates.lab0 || '2026-09-18',
      });
    } else if (/^лаб\d+$/.test(h)) {
      const num = h.replace('лаб', '');
      columns.push({
        col: c,
        kind: 'grade',
        slot: `lab${num}`,
        label: `ЛР ${num}`,
        date: labDates[`lab${num}`] || fallbackDate,
      });
    } else if (h === 'кр') {
      columns.push({
        col: c,
        kind: 'kr',
        slot: 'kr',
        date: source.krDate || '2026-12-14',
      });
    } else if (h === 'итог') {
      finalCol = c;
    } else if (h === 'исправл') {
      fixedCol = c;
    }
  }

  const upserts = [];
  const debts = [];
  const clearedDebtIds = new Set();
  const matchedUserIds = new Set();
  const finalUpdatedUserIds = new Set();
  const semesterId = source.semesterId || '2026-fall';

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const numStr = String(row[0] || '').trim();
    const rowNum = Number(numStr);
    const nameRaw = String(row[1] || '').trim();
    if (!/^\d+$/.test(numStr) || !nameRaw) continue;

    const user = matchUserByName(users, nameRaw);
    if (!user) continue;
    matchedUserIds.add(user.id);

    for (const col of columns) {
      const rawCell = String(row[col.col] || '').trim();
      if (col.kind === 'grade') {
        const value = parseGradeVal(rawCell);
        const debtId = `debt_triz_${rowNum}_${col.slot}`;
        if (value !== null) {
          upserts.push({
            id: `gr_gstriz_${rowNum}_${col.slot}`,
            studentId: user.id,
            subjectId,
            value,
            label: col.label,
            date: col.date,
            weight: 1,
            semesterId,
          });
          clearedDebtIds.add(debtId);
        } else if (rawCell === '-2' || rawCell.toLowerCase() === 'долг') {
          debts.push({
            id: debtId,
            studentId: user.id,
            subjectId,
            label: col.label,
            note: 'Отмечено «-2» в таблице ТРиЗБД',
            semesterId,
            resolved: false,
            source: 'sheet',
          });
        }
      } else if (col.kind === 'kr') {
        const kr = scoreToKrGrade(rawCell);
        if (!kr) continue;
        upserts.push({
          id: `gr_gstriz_${rowNum}_kr`,
          studentId: user.id,
          subjectId,
          value: kr.value,
          label: `КР (${kr.score} б.)`,
          date: col.date,
          weight: 1,
          semesterId,
        });
      }
    }

    const fixedVal = fixedCol >= 0 ? parseGradeVal(row[fixedCol]) : null;
    const finalVal = finalCol >= 0 ? parseGradeVal(row[finalCol]) : null;
    const chosenFinal = fixedVal !== null ? fixedVal : finalVal;
    if (chosenFinal !== null) {
      finalUpdatedUserIds.add(user.id);
      upserts.push({
        id: `gr_gstriz_${rowNum}_final`,
        studentId: user.id,
        subjectId,
        value: chosenFinal,
        label: 'Итог',
        date: source.finalDate || '2026-12-16',
        weight: 1,
        semesterId,
      });
    }
  }

  return {
    upserts,
    debts,
    clearedDebtIds,
    matchedUserIds,
    finalUpdatedUserIds,
    syncedDates: new Set(),
    idPrefix: 'gr_gstriz_',
    debtPrefix: 'debt_triz_',
    replaceMatchingDates: false,
  };
}

async function syncGroupGradesFromSheets({
  gId,
  config,
  users,
  existingGrades,
  existingDebts = [],
  upsertItem,
  deleteItem,
}) {
  const sources = Array.isArray(config && config.sources) ? config.sources : [];
  if (sources.length === 0) {
    throw new Error('Источники Google Таблиц для этой группы не настроены.');
  }

  const existingById = new Map(existingGrades.map((g) => [g.id, g]));
  const existingDebtById = new Map(existingDebts.map((d) => [d.id, d]));
  let upserted = 0;
  let removedDuplicates = 0;
  let debtsSynced = 0;
  const details = [];

  for (const source of sources) {
    if (!source || !source.spreadsheetId || source.gid === undefined || !source.subjectId) continue;
    const rows = await fetchSheetCsv(source.spreadsheetId, source.gid);
    const extracted =
      source.parser === '1c_labs'
        ? extract1cGrades(rows, source, users)
        : source.parser === 'trizbd_points'
          ? extractTrizbdGrades(rows, source, users)
          : null;
    if (!extracted) continue;

    // Clean up older duplicate manual / paper-journal entries safely
    const toDelete = [];
    for (const g of existingGrades) {
      if (g.subjectId !== source.subjectId) continue;
      if (g.id.startsWith(extracted.idPrefix)) continue;
      if (!extracted.matchedUserIds.has(g.studentId)) continue;

      if (extracted.replaceMatchingDates) {
        if (extracted.syncedDates.has(g.date) || g.id.startsWith('gr_j5_')) {
          toDelete.push(g.id);
        }
      } else if (
        extracted.finalUpdatedUserIds &&
        extracted.finalUpdatedUserIds.has(g.studentId) &&
        g.id.startsWith('gr_j5_') &&
        String(g.label || '').toLowerCase().includes('итог')
      ) {
        toDelete.push(g.id);
      }
    }

    for (const id of toDelete) {
      await deleteItem(`g#${gId}#grades`, id);
      removedDuplicates += 1;
    }

    let sourceChanged = 0;
    for (const item of extracted.upserts) {
      const prev = existingById.get(item.id);
      if (
        prev &&
        prev.studentId === item.studentId &&
        prev.subjectId === item.subjectId &&
        prev.value === item.value &&
        prev.label === item.label &&
        prev.date === item.date &&
        (prev.semesterId || '2026-fall') === (item.semesterId || '2026-fall')
      ) {
        continue;
      }
      await upsertItem(`g#${gId}#grades`, item.id, item);
      upserted += 1;
      sourceChanged += 1;
    }

    // Sync lab debts from '-' / '-2' markers and clear closed ones automatically
    let sourceDebts = 0;
    for (const d of extracted.debts || []) {
      const prev = existingDebtById.get(d.id);
      if (prev && prev.resolved) continue;
      if (prev && prev.label === d.label && prev.note === d.note && !prev.resolved) continue;
      await upsertItem(`g#${gId}#debts`, d.id, d);
      debtsSynced += 1;
      sourceDebts += 1;
    }
    for (const clearedId of extracted.clearedDebtIds || []) {
      if (existingDebtById.has(clearedId)) {
        await deleteItem(`g#${gId}#debts`, clearedId);
      }
    }

    details.push({
      subjectId: source.subjectId,
      matchedStudents: extracted.matchedUserIds.size,
      totalParsed: extracted.upserts.length,
      updated: sourceChanged,
      removedDuplicates: toDelete.length,
      debtsUpdated: sourceDebts,
    });
  }

  return { ok: true, upserted, removedDuplicates, debtsSynced, details };
}

module.exports = {
  parseCsv,
  fetchSheetCsv,
  syncGroupGradesFromSheets,
};
