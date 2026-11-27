import { categories, seed } from './data.js';

export const storageKey = 'kakebo.v1';
let persistent = true;
export const storageAvailable = () => persistent;
export function save(state) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    persistent = true;
    return true;
  } catch {
    persistent = false;
    return false;
  }
}
export function load(fallback) {
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    persistent = false;
    return fallback ?? seed();
  }
  if (saved === null) {
    if (fallback) return empty();
    const state = seed();
    save(state);
    return state;
  }
  try {
    return sanitizeState(JSON.parse(saved));
  } catch {
    // Preserve a damaged local record until the next explicit save.
    return empty();
  }
}
export const empty = () => ({ transactions: [], budgets: {}, sample: false });
function sanitizeState(raw) {
  const state = empty();
  const ids = new Set();
  if (Array.isArray(raw?.transactions)) {
    for (const row of raw.transactions) {
      if (!validTransaction(row)) continue;
      const { date, type, category, amount, memo } = row;
      let { id } = row;
      if (typeof id !== 'string' || !id || !id.isWellFormed() || ids.has(id)) id = identifier();
      ids.add(id);
      state.transactions.push({ id, date, type, category, amount, memo });
    }
  }
  for (const [category] of categories.expense) {
    const value = raw?.budgets?.[category];
    if (validBudget(value)) state.budgets[category] = value;
  }
  state.sample = raw?.sample === true;
  return state;
}
export function put(state, transaction) {
  const index = state.transactions.findIndex(row => row.id === transaction.id);
  if (index === -1) state.transactions.push(transaction);
  else state.transactions[index] = transaction;
  save(state);
}
export function remove(state, id) {
  state.transactions = state.transactions.filter(row => row.id !== id);
  save(state);
}
export function setBudget(state, category, amount) {
  state.budgets[category] = amount;
  return save(state);
}
export function today() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
}
export const newest = rows => [...rows].sort((a, b) => b.date.localeCompare(a.date));
export const latestMonth = rows => (newest(rows)[0]?.date ?? today()).slice(0, 7);
export const firstMonth = '0001-01';
export const lastMonth = '9999-12';
export function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + offset;
  if (index < 12 || index >= 120000) return month;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
}
export function daysInMonth(month) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, number, 0);
  return date.getUTCDate();
}
export const inMonth = (rows, month) => newest(rows.filter(row => row.date.startsWith(month + '-')));
export function totals(rows) {
  const result = { income: 0, expense: 0, byCategory: {}, byDay: {} };
  for (const row of rows) {
    result[row.type] += row.amount;
    if (row.type === 'expense') {
      result.byCategory[row.category] = (result.byCategory[row.category] ?? 0) + row.amount;
      const day = Number(row.date.slice(-2));
      result.byDay[day] = (result.byDay[day] ?? 0) + row.amount;
    }
  }
  result.balance = result.income - result.expense;
  result.rate = result.income ? result.balance / result.income * 100 : null;
  return result;
}
export const identifier = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function validDate(date) {
  if (typeof date !== 'string' || date.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  return year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(date.slice(0, 7));
}
export const validAmount = amount => Number.isSafeInteger(amount) && amount > 0;
export const validBudget = amount => Number.isSafeInteger(amount) && amount >= 0;

function validTransaction(row) {
  return row && validDate(row.date) && (row.type === 'income' || row.type === 'expense') &&
    categories[row.type].some(([name]) => name === row.category) &&
    validAmount(row.amount) && typeof row.memo === 'string';
}

const fields = ['date', 'type', 'category', 'amount', 'memo'];
export function checkCsvSize(bytes) {
  if (bytes > 1024 * 1024) throw new Error('CSVファイルは1 MiB以下にしてください。');
}
export function buildCsv(rows) {
  const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
  const safeCell = (field, value) => {
    if ((field === 'memo' || field === 'category') && /^[=+@\t\r-]/.test(value)) return "'" + value;
    return value;
  };
  return '\uFEFF' + [fields.join(','), ...newest(rows).map(row =>
    fields.map(field => quote(safeCell(field, row[field]))).join(','))].join('\r\n') + '\r\n';
}
export function parseCsv(source, reportSkipped = () => {}) {
  checkCsvSize(new TextEncoder().encode(source).length);
  const records = [];
  let row = [], cell = '', quoted = false, closed = false;
  let rowStart = 0;
  source = source.replace(/^\uFEFF/, '');
  for (let index = 0; index <= source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') { cell += '"'; index++; }
        else { quoted = false; closed = true; }
      } else if (char === undefined) throw new Error('CSVの引用符が閉じていません。');
      else cell += char;
    } else if (char === ',' || char === '\r' || char === '\n' || char === undefined) {
      row.push(cell);
      cell = '';
      closed = false;
      if (char !== ',') {
        if (char !== undefined || index > rowStart) records.push(row);
        if (records.length > 5001) throw new Error('CSVのデータ行は5,000件以下にしてください。');
        row = [];
        if (char === '\r' && source[index + 1] === '\n') index++;
        rowStart = index + 1;
      }
    } else if (char === '"' && !cell && !closed) quoted = true;
    else if (closed || char === '"') throw new Error('CSVの引用符を確認してください。');
    else cell += char;
  }
  const header = records.shift();
  if (header?.length !== fields.length || !fields.every((field, index) => header[index] === field)) {
    throw new Error('この家計簿から書き出した形式のCSVを選んでください。');
  }
  const added = [];
  let skipped = 0;
  for (const record of records) {
    if (record.length === 1 && record[0] === '') continue;
    const [date, type, category, rawAmount, memo] = record;
    const row = { date, type, category, amount: Number(rawAmount), memo };
    if (record.length !== fields.length || !rawAmount || /\D/.test(rawAmount) || !validTransaction(row)) {
      skipped++;
      continue;
    }
    added.push({ id: identifier(), ...row });
  }
  reportSkipped(skipped);
  return added;
}
