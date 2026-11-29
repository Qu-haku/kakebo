'use strict';

const app = document.querySelector('main');
const editor = document.querySelector('#editor');
const storageKey = 'kakebo-r4';
const formatter = new Intl.NumberFormat('ja-JP');
const yen = value => (value < 0 ? '−' : '') + '¥' + formatter.format(Math.abs(value));
const percent = value => value === null ? '—' : value.toFixed(1) + '%';
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const monthLabel = value => value.slice(0, 4) + '年' + Number(value.slice(5)) + '月';
const dateLabel = value => Number(value.slice(5, 7)) + '月' + Number(value.slice(8)) + '日';
const today = () => new Date().toLocaleDateString('sv-SE');
const routes = [
  ['/', 'ダッシュボード', 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z'],
  ['/list', '明細', 'M6 3h12v18H6zm3 5h6m-6 4h6m-6 4h4'],
  ['/report', 'レポート', 'M4 3v17h17M8 16v-5m5 5V6m5 10V9'],
  ['/budget', '予算', 'M3 6h18v13H3zm18 4h-7v5h7'],
  ['/settings', '設定', 'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6'],
];
const icon = path => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const names = type => type === 'income' ? incomeCategories : expenseCategories.map(([name]) => name);
const categoryColor = name => expenseCategories.find(([category]) => category === name)?.[1] ?? '#34765b';
const dot = color => `<i class="dot" style="--dot:${color}" aria-hidden="true"></i>`;

let saved = true;
let ledger = sampleLedger();
try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(stored?.transactions) && stored.budgets) ledger = stored;
} catch {
  saved = false;
}
const recordedMonths = () => [...new Set(ledger.transactions.map(row => row.date.slice(0, 7)))].sort();
let month = recordedMonths().at(-1) ?? today().slice(0, 7);
const filters = { type: '', category: '', keyword: '' };
let hideFixed = true;
const sortRows = rows => [...rows].sort((a, b) => b.date.localeCompare(a.date));
const rowsFor = value => ledger.transactions.filter(row => row.date.startsWith(value + '-'));
const route = () => routes.some(([path]) => '#' + path === location.hash) ? location.hash.slice(1) : '/';

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ledger));
    saved = true;
  } catch {
    saved = false;
  }
}

let statusTimer;
function announce(message) {
  const status = document.querySelector('#status');
  status.textContent = saved ? message : message + '（このブラウザーには保存できません）';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ''; }, 4500);
}

function coverage() {
  const months = recordedMonths();
  return months.length
    ? `${months[0]} to ${months.at(-1)}, ${months.length} months, all ${formatter.format(ledger.transactions.length)} records`
    : '記録はまだありません';
}

function heading(title, subtitle, showMonth = true) {
  const months = recordedMonths();
  const previous = months.filter(value => value < month).at(-1);
  const next = months.find(value => value > month);
  return `<header class="page-heading">
    <div><h1>${title}</h1><p>${subtitle}</p></div>
    ${showMonth ? `<div class="month-picker" aria-label="表示月">
      <button data-month="${previous ?? ''}" aria-label="前の記録月" ${previous ? '' : 'disabled'}>‹</button>
      <strong>${monthLabel(month)}</strong>
      <button data-month="${next ?? ''}" aria-label="次の記録月" ${next ? '' : 'disabled'}>›</button>
    </div>` : ''}
  </header>`;
}

function panel(title, body, aside = '', extraClass = '') {
  return `<section class="panel ${extraClass}"><header class="panel-head"><h2>${title}</h2>${aside}</header>${body}</section>`;
}

function sankey(data) {
  if (!data.income && !data.expense) return '<p class="empty">この月の収入と支出を追加すると、お金の流れが表示されます。</p>';
  const groups = [
    { name: '固定費', amount: data.fixed, color: '#2b6950' },
    { name: '変動費', amount: data.variable, color: '#a26921' },
    { name: 'その他', amount: data.other, color: '#746e62' },
    { name: data.balance < 0 ? '純貯蓄（赤字）' : '純貯蓄', amount: data.balance,
      color: data.balance < 0 ? '#a1473e' : '#397658' },
  ];
  const amountScale = Math.min(184 / Math.max(data.income, data.expense),
    58 / Math.max(...groups.map(group => group.amount)));
  const ribbon = (start, end, height, color, opacity) =>
    `<path fill="${color}" fill-opacity="${opacity}" d="M7 ${start} C112 ${start} 127 ${end} 233 ${end}
      v${height} C127 ${end + height} 112 ${start + height} 7 ${start + height} Z"/>`;
  const incomeHeight = data.income * amountScale;
  const deficit = Math.max(0, -data.balance);
  const sourceTop = (248 - Math.max(data.income, data.expense) * amountScale - (deficit ? 8 : 0)) / 2;
  let allocated = 0;
  const paths = groups.map(({ amount, color }, index) => {
    const height = Math.max(0, amount) * amountScale;
    if (!height) return '';
    const target = 31 + index * 62 - height / 2;
    const funded = deficit ? Math.max(0, Math.min(incomeHeight - allocated, height)) : height;
    const shortfall = height - funded;
    const start = sourceTop + allocated;
    allocated += height;
    return (funded ? ribbon(start, target, funded, color, '.29') : '')
      + (shortfall ? ribbon(start + funded + 8, target + funded, shortfall, '#a1473e', '.25') : '')
      + `<rect x="233" width="7" y="${target}" height="${height}" fill="${color}"/>`;
  }).join('');
  return `<div class="flow">
    <div class="flow-source"><span>収入</span><strong>${yen(data.income)}</strong>
      ${deficit ? `<small class="negative">不足分 ${yen(deficit)}</small>` : '<small>100.0%</small>'}</div>
    <svg viewBox="0 0 240 248" preserveAspectRatio="none" aria-hidden="true">
      ${paths}<rect width="7" y="${sourceTop}" height="${incomeHeight}" fill="#174731"/>
      ${deficit ? `<rect width="7" y="${sourceTop + incomeHeight + 8}" height="${deficit * amountScale}" fill="#a1473e"/>` : ''}
    </svg>
    <dl class="flow-destinations">${groups.map(({ name, amount, color }) => `<div>
      <dt style="color:${color}">${name}</dt>
      <dd><strong>${yen(amount)}</strong><small>${percent(data.income ? amount / data.income * 100 : null)}</small></dd>
    </div>`).join('')}</dl>
  </div>`;
}

function summary(data) {
  const before = recordedMonths().filter(value => value < month).at(-1);
  const previous = before ? ledgerTotals(rowsFor(before)) : null;
  const metrics = [
    ['balance', '収支（差額）', yen(data.balance)],
    ['income', '収入', yen(data.income)],
    ['expense', '支出', yen(data.expense)],
    ['rate', '貯蓄率', percent(data.rate)],
  ];
  const delta = key => {
    if (!previous || data[key] === null || previous[key] === null) return '';
    const change = data[key] - previous[key];
    const formatted = key === 'rate' ? change.toFixed(1) + 'pt' : yen(change);
    const direction = change === 0 ? '' : (key === 'expense' ? -change : change) > 0 ? 'positive' : 'negative';
    return `<small class="${direction}">前月比 ${change > 0 ? '+' : ''}${formatted}</small>`;
  };
  return `<dl class="summary">${metrics.map(([key, label, value]) =>
    `<div class="${key}"><dt>${label}</dt><dd>${value}</dd>${delta(key)}</div>`).join('')}</dl>`;
}

function breakdown(data) {
  const ordered = Object.entries(data.spending).sort((a, b) => b[1] - a[1]);
  if (!ordered.length) return '<p class="empty">この月の支出はありません。</p>';
  let used = 0;
  const arcs = ordered.map(([name, amount]) => {
    const share = 100 * amount / data.expense;
    const markup = `<circle cx="50" cy="50" r="42" pathLength="100" stroke="${categoryColor(name)}"
      stroke-dasharray="${share} ${100 - share}" stroke-dashoffset="${-used}"/>`;
    used += share;
    return markup;
  }).join('');
  return `<div class="breakdown"><div class="donut">
    <svg viewBox="0 0 100 100" aria-hidden="true">${arcs}</svg>
    <div><small>支出合計</small><strong>${yen(data.expense)}</strong></div></div>
    <ol class="category-list">${ordered.map(([name, amount]) => `<li>
      <span>${dot(categoryColor(name))}${name}</span>
      <small>${percent(amount / data.expense * 100)}</small><b>${yen(amount)}</b></li>`).join('')}</ol></div>`;
}

function daily(rows) {
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const values = Array(days).fill(0);
  for (const row of rows) {
    if (row.type === 'expense' && (!hideFixed || !isFixedCost(row))) {
      values[Number(row.date.slice(8)) - 1] += row.amount;
    }
  }
  const peak = Math.max(...values);
  if (!peak) return '<p class="empty">表示条件に該当する支出はありません。</p>';
  return `<div class="daily-chart" aria-label="日別支出">${values.map((amount, index) =>
    `<span class="${amount === peak ? 'peak' : ''}" style="--size:${amount / peak * 100}%"
      title="${index + 1}日 ${yen(amount)}"></span>`).join('')}</div>
    <div class="daily-axis"><span>1日</span><span>10日</span><span>20日</span><span>${days}日</span></div>
    <p class="panel-note">${dot('#a26921')}最多の日 ${values.indexOf(peak) + 1}日 · ${yen(peak)}</p>`;
}

function dashboard() {
  const rows = rowsFor(month);
  const data = ledgerTotals(rows);
  return heading('今月の家計簿', coverage())
    + panel('お金の流れ', sankey(data), '<span class="panel-note">収入に占める割合</span>', 'flow-panel')
    + summary(data)
    + `<div class="two-up">
      ${panel('日ごとの支出', `<div id="daily-plot">${daily(rows)}</div>`,
        `<label class="check"><input type="checkbox" id="hide-fixed" ${hideFixed ? 'checked' : ''}>固定費を除く</label>`)}
      ${panel('支出の内訳', breakdown(data), '<span class="panel-note">カテゴリ別</span>')}
      ${panel('最近の記録', recordTable(sortRows(rows).slice(0, 4)), '<a class="text-link" href="#/list">明細を見る</a>')}
      ${panel('予算の進み具合', budgetRows(data, 4), '<a class="text-link" href="#/budget">予算を見る</a>')}
    </div>`;
}

function trend() {
  const months = recordedMonths().filter(value => value <= month).slice(-6);
  if (!months.length) return '<p class="empty">この期間の記録はありません。</p>';
  const series = months.map(value => ledgerTotals(rowsFor(value)));
  const max = Math.max(1, ...series.flatMap(value => [value.income, value.expense]));
  const step = Math.ceil(max / 400000) * 100000;
  const plotMax = step * 4;
  return `<div class="trend-layout">
    <div class="trend-axis">${[4, 3, 2, 1, 0].map(tick => `<span>${formatter.format(step * tick / 10000)}万</span>`).join('')}</div>
    <div class="trend-chart" role="list">${series.map((data, index) => `<div class="trend-month" role="listitem">
      <div class="trend-bars">${['income', 'expense'].map((key, bar) =>
        `<span class="${key}" style="height:${data[key] / plotMax * 100}%" title="${monthLabel(months[index])} ${bar ? '支出' : '収入'} ${yen(data[key])}"></span>`).join('')}</div>
      <b>${Number(months[index].slice(5))}月</b></div>`).join('')}</div>
    </div><div class="chart-key">${dot('#34765b')}収入 ${dot('#af772d')}支出</div>
    <details><summary>月別の金額を見る</summary><dl class="numbers">${series.map((data, index) => `<div>
      <dt>${monthLabel(months[index])}</dt><dd>収入 ${yen(data.income)} ／ 支出 ${yen(data.expense)} ／ 収支 ${yen(data.balance)}</dd>
    </div>`).join('')}</dl></details>`;
}

function report() {
  const data = ledgerTotals(rowsFor(month));
  const count = Math.min(6, recordedMonths().filter(value => value <= month).length);
  return heading('月次レポート', '収支の推移とカテゴリ別の支出を振り返る')
    + summary(data)
    + `<div class="report-grid">
      ${panel(count ? `${count}ヶ月の収支推移` : '月ごとの収支推移', trend(), '<span class="panel-note">単位：円</span>')}
      ${panel('支出の内訳', breakdown(data), '<span class="panel-note">カテゴリ別</span>')}
    </div>`;
}

function recordTable(rows) {
  if (!rows.length) return '<p class="empty">表示条件に一致する記録はありません。</p>';
  return `<table><thead><tr><th scope="col">日付</th><th scope="col">摘要</th><th scope="col">金額</th></tr></thead>
    <tbody>${rows.map(row => `<tr><td><time datetime="${row.date}">${dateLabel(row.date)}</time></td>
      <td><button class="record-link" data-edit="${escape(row.id)}" aria-label="${escape(row.memo || row.category)}を編集">
        <b>${escape(row.memo || row.category)}</b><small>${dot(categoryColor(row.category))}${escape(row.category)}</small></button></td>
      <td class="${row.type === 'income' ? 'positive' : 'negative'}">${row.type === 'income' ? '+' : '−'}${yen(row.amount)}</td>
    </tr>`).join('')}</tbody></table>`;
}

const options = (values, selected) => values.map(value =>
  `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(value)}</option>`).join('');

function filteredRecords() {
  const keyword = filters.keyword.trim().toLocaleLowerCase('ja-JP');
  const rows = sortRows(rowsFor(month)).filter(row =>
    (!filters.type || row.type === filters.type) && (!filters.category || row.category === filters.category)
    && (!keyword || (row.memo + ' ' + row.category).toLocaleLowerCase('ja-JP').includes(keyword)));
  return panel('取引の記録', recordTable(rows), `<span class="panel-note">${rows.length}件</span>`);
}

function records() {
  const categories = filters.type ? names(filters.type) : [...names('expense'), ...names('income')];
  return heading('明細', '日付ごとの収入と支出を確認・編集')
    + `<div class="filters panel">
      <label>区分<select name="type"><option value="">すべて</option>
      <option value="expense" ${filters.type === 'expense' ? 'selected' : ''}>支出</option>
      <option value="income" ${filters.type === 'income' ? 'selected' : ''}>収入</option></select></label>
      <label>カテゴリ<select name="category"><option value="">すべて</option>${options(categories, filters.category)}</select></label>
      <label>検索<input type="search" name="keyword" value="${escape(filters.keyword)}" placeholder="摘要・カテゴリ"></label>
    </div><div id="results">${filteredRecords()}</div>`;
}

function budgetRows(data, limit = expenseCategories.length) {
  const ordered = [...expenseCategories].sort((a, b) => (data.spending[b[0]] ?? 0) - (data.spending[a[0]] ?? 0));
  return `<ul class="budget-list">${ordered.slice(0, limit).map(([name, color]) => {
    const actual = data.spending[name] ?? 0;
    const target = ledger.budgets[name] ?? 0;
    const used = target ? Math.min(actual / target, 1) : Number(actual > 0);
    return `<li><div><b>${dot(color)}${name}</b><span>${yen(actual)} <small>／ ${yen(target)}</small></span></div>
      <div class="meter"><span class="${actual > target ? 'over' : ''}" style="width:${used * 100}%"></span></div>
      <small class="${actual > target ? 'negative' : ''}">${actual > target ? '超過' : '残り'} ${yen(Math.abs(target - actual))}</small></li>`;
  }).join('')}</ul>`;
}

function budget() {
  const inputs = expenseCategories.map(([name]) => `<label>${name}
    <input name="${name}" value="${ledger.budgets[name] ?? 0}" type="number" min="0" max="999999999" required></label>`).join('');
  return heading('予算', '毎月の予算と支出実績')
    + `<div class="two-up">${panel('カテゴリ別の実績', budgetRows(ledgerTotals(rowsFor(month))))}
      ${panel('月間予算を編集', `<form id="budget-form"><div class="budget-fields">${inputs}</div>
      <button class="primary" type="submit">予算を保存</button></form>`)}</div>`;
}

function settings() {
  const rows = sortRows(ledger.transactions);
  const dates = rows.length ? rows.at(-1).date + ' 〜 ' + rows[0].date : '記録なし';
  return heading('設定・データ', coverage(), false)
    + `<div class="two-up">
      ${panel('保存されているデータ', `<dl class="numbers"><div><dt>件数</dt><dd>${rows.length}件</dd></div>
      <div><dt>期間</dt><dd>${dates}</dd></div></dl>
      <p class="panel-note">${saved ? '記録と予算はこのブラウザーに保存されます。' : 'このブラウザーには保存できません。'}</p>`)}
      ${panel('CSVで入出力', '<p>記録をCSVで保存できます。読み込んだ記録は現在の家計簿に追加されます。</p><div class="actions"><button class="primary" data-export>CSV出力</button><label>CSV読み込み<input type="file" id="csv-file" accept=".csv,text/csv"></label></div>')}
      ${panel('データの初期化', '<p>復元すると現在の家計簿がサンプルに置き換わります。削除すると記録と予算が空になります。</p><div class="actions"><button data-reset="restore">サンプルデータを復元</button><button class="negative" data-reset="clear">すべてのデータを削除</button></div>')}
    </div>`;
}

function render() {
  const current = route();
  const pages = { '/': dashboard, '/list': records, '/report': report, '/budget': budget, '/settings': settings };
  document.querySelector('nav').innerHTML = routes.map(([path, label, drawing]) =>
    `<a href="#${path}" ${path === current ? 'aria-current="page"' : ''}>${icon(drawing)}${label}</a>`).join('');
  app.innerHTML = pages[current]();
}

function openEditor(row) {
  const type = row?.type ?? 'expense';
  const date = row?.date ?? (today().startsWith(month) ? today() : month + '-01');
  editor.innerHTML = `<form id="record-form" data-id="${escape(row?.id ?? '')}">
    <header class="panel-head"><h2 id="editor-title">${row ? '記録を編集' : '記録を追加'}</h2>
      <button type="button" data-close aria-label="閉じる">×</button></header>
    <label>日付<input name="date" type="date" min="1900-01-01" max="9999-12-31" value="${date}" required></label>
    <label>区分<select name="type"><option value="expense">支出</option>
      <option value="income" ${type === 'income' ? 'selected' : ''}>収入</option></select></label>
    <label>カテゴリ<select name="category">${options(names(type), row?.category)}</select></label>
    <label>金額（円）<input name="amount" type="number" min="1" max="999999999" value="${row?.amount ?? ''}" required></label>
    <label>摘要<input name="memo" maxlength="250" value="${escape(row?.memo ?? '')}"></label>
    <div class="actions"><button type="submit" class="primary">保存</button>
      ${row ? '<button type="button" data-delete class="negative">削除</button>' : ''}</div>
  </form>`;
  editor.showModal();
}

function csvCell(value) {
  const string = String(value);
  const protectedValue = /^[\s]*[=+\-@]|^['\t\r\n]/.test(string) ? "'" + string : string;
  return '"' + protectedValue.replaceAll('"', '""') + '"';
}

function exportCsv() {
  const fields = ['date', 'type', 'category', 'amount', 'memo'];
  const csv = fields.join(',') + '\r\n' + ledger.transactions.map(row =>
    fields.map(field => csvCell(row[field])).join(',')).join('\r\n');
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.href = url;
  link.download = 'kakebo.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseCsv(csv) {
  const input = csv.replace(/^\uFEFF/, '');
  const rows = [];
  let columns = [];
  let value = '';
  let quoted = false;
  let closed = false;
  for (let index = 0; index <= input.length; index++) {
    const char = input[index];
    if (quoted && char === '"' && input[index + 1] === '"') {
      value += '"';
      index++;
    } else if (quoted && char === '"') {
      quoted = false;
      closed = true;
    } else if (quoted && char !== undefined) {
      value += char;
    } else if (quoted) {
      throw new Error('引用符が閉じられていません。');
    } else if (char === '"' && !value && !closed) {
      quoted = true;
    } else if (char === ',' || char === '\n' || char === '\r' || char === undefined) {
      columns.push(value);
      value = '';
      closed = false;
      if (char === ',') continue;
      if (columns.length > 1 || columns[0]) rows.push(columns);
      columns = [];
      if (char === '\r' && input[index + 1] === '\n') index++;
    } else if (closed || char === '"') {
      throw new Error('引用符の使い方を確認してください。');
    } else {
      value += char;
    }
  }
  if (rows.shift()?.join(',') !== 'date,type,category,amount,memo') throw new Error('CSVの見出しが一致しません。');
  const imported = rows.map(([date, type, category, amount, memo, ...remaining], index) => {
    const parsed = new Date(date);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '1900-01-01'
      && Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date;
    if (!validDate || !['income', 'expense'].includes(type) || !names(type).includes(category)
      || !/^\d{1,9}$/.test(amount) || Number(amount) < 1 || memo === undefined || remaining.length) {
      throw new Error(`行 ${index + 2} の日付・区分・カテゴリ・金額を確認してください。`);
    }
    return { id: crypto.randomUUID(), date, type, category, amount: Number(amount),
      memo: memo.replace(/^'(?=[\s]*[=+\-@]|['\t\r\n])/, '') };
  });
  return imported;
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { add, edit, close, month: selectedMonth, reset } = button.dataset;
  if (selectedMonth) {
    month = selectedMonth;
    render();
    app.querySelector('[data-month]:not(:disabled)')?.focus();
  }
  if (add !== undefined) openEditor();
  if (edit !== undefined) {
    const row = ledger.transactions.find(record => record.id === edit);
    if (row) openEditor(row);
  }
  if (close !== undefined) editor.close();
  if ('delete' in button.dataset && confirm('この記録を削除しますか？')) {
    const id = button.form.dataset.id;
    ledger.transactions = ledger.transactions.filter(row => row.id !== id);
    editor.close();
    save();
    render();
    announce('記録を削除しました');
  }
  if ('export' in button.dataset) exportCsv();
  if (reset && confirm(reset === 'restore' ? '家計簿をサンプルデータで置き換えますか？' : 'すべての記録と予算を削除しますか？')) {
    ledger = reset === 'restore' ? sampleLedger() : { transactions: [], budgets: {} };
    month = recordedMonths().at(-1) ?? today().slice(0, 7);
    save();
    render();
    announce(reset === 'restore' ? 'サンプルデータを復元しました' : 'データを削除しました');
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  if (form.id === 'record-form') {
    const id = form.dataset.id || crypto.randomUUID();
    const row = { ...values, id, amount: Number(values.amount) };
    ledger.transactions = [...ledger.transactions.filter(record => record.id !== id), row];
    month = row.date.slice(0, 7);
    editor.close();
  } else if (form.id === 'budget-form') {
    ledger.budgets = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, Number(value)]));
  }
  save();
  render();
  announce(form.id === 'record-form' ? '記録を保存しました' : '予算を保存しました');
});

document.addEventListener('change', async event => {
  const input = event.target;
  if (input.id === 'hide-fixed') {
    hideFixed = input.checked;
    app.querySelector('#daily-plot').innerHTML = daily(rowsFor(month));
  }
  if (input.matches('#record-form select[name="type"]')) {
    input.form.elements.category.innerHTML = options(names(input.value));
  }
  if (input.matches('.filters select')) {
    filters[input.name] = input.value;
    if (input.name === 'type') {
      filters.category = '';
      const categories = input.value ? names(input.value) : [...names('expense'), ...names('income')];
      app.querySelector('[name="category"]').innerHTML = '<option value="">すべて</option>' + options(categories);
    }
    app.querySelector('#results').innerHTML = filteredRecords();
  }
  if (input.id === 'csv-file' && input.files.length) {
    try {
      const rows = parseCsv(await input.files[0].text());
      ledger.transactions.push(...rows);
      month = recordedMonths().at(-1) ?? month;
      save();
      render();
      announce(`${rows.length}件の記録を読み込みました`);
    } catch (error) {
      input.value = '';
      announce(error.message);
    }
  }
});

document.addEventListener('input', event => {
  if (event.target.matches('.filters input')) {
    filters.keyword = event.target.value;
    app.querySelector('#results').innerHTML = filteredRecords();
  }
});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  app.focus();
  app.scrollIntoView();
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
  app.focus({ preventScroll: true });
});
render();
