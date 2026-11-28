import { categories, expense, fixedCostCategories, isInsurance, monthlyTotals, sampleThrough } from './data.js';
import { daysInMonth, firstMonth, inMonth, lastMonth, newest, shiftMonth, today, totals } from './store.js';

export const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const number = value => value.toLocaleString('ja-JP');
const yen = value => `${value < 0 ? '−' : ''}¥${number(Math.abs(value))}`;
const percent = value => value === null ? '—' : `${value.toLocaleString('ja-JP', {
  maximumFractionDigits: 1, minimumFractionDigits: 1,
})}%`;
const sum = values => values.reduce((total, value) => total + value, 0);
const labelMonth = month => `${Number(month.slice(0, 4))}年${Number(month.slice(5))}月`;
const shortDate = date => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;
const monthExport = '<button class="button" type="button" data-action="export-month">CSV出力</button>';
const blank = message => `<p class="empty">${message}</p>`;
const panel = (title, detail, body, extra = '') => `<section class="panel ${extra}">
  <div class="panel-head"><h2>${title}</h2>${detail}</div>${body}</section>`;
const options = (type, picked, all = false) => {
  const list = type === 'all' ? [...expense, ...categories.income] : categories[type];
  return (all ? '<option value="">すべてのカテゴリ</option>' : '') +
    list.map(([name]) => `<option${picked === name ? ' selected' : ''}>${name}</option>`).join('');
};
export const categoryOptions = options;

const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  report: '<path d="M4 4v16h16M8 16v-4m5 4V7m5 9V4"/>',
  budget: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 8V6l13-3v3m5 5h-6v4h6"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  prev: '<path d="m14 6-6 6 6 6"/>',
  next: '<path d="m10 6 6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
export const navigation = [
  ['home', '#/', 'ダッシュボード'],
  ['list', '#/list', '明細'],
  ['report', '#/report', 'レポート'],
  ['budget', '#/budget', '予算'],
  ['settings', '#/settings', '設定'],
];
export function navMarkup() {
  return navigation.map(([name, url, title]) =>
    `<a href="${url}" data-route="${name}">${icon(name)}<span>${title}</span></a>`).join('');
}
function monthPicker(month) {
  return `<div class="month-picker" aria-label="表示月">
    <button type="button" data-step="-1" aria-label="前月"${month <= firstMonth ? ' disabled' : ''}>${icon('prev')}</button>
    <strong aria-live="polite">${labelMonth(month)}</strong>
    <button type="button" data-step="1" aria-label="翌月"${month >= lastMonth ? ' disabled' : ''}>${icon('next')}</button>
  </div>`;
}
function heading(title, description, month, aside = '') {
  return `<div class="page-heading"><div><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>
    <div class="heading-actions">${month ? monthPicker(month) : ''}${aside}</div></div>`;
}
function monthChange(value, before, key) {
  if (value == null || before == null) return '<small class="month-change">前月比 —</small>';
  const delta = value - before;
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  const change = key === 'rate' ? `${percent(Math.abs(delta)).slice(0, -1)}pt` : yen(Math.abs(delta));
  const relative = key !== 'rate' && before > 0
    ? ` (${sign}${percent(Math.abs(delta / before) * 100)})` : '';
  const favorable = key === 'expense' ? delta < 0 : delta > 0;
  const style = delta ? favorable ? 'change-good' : 'change-bad' : '';
  return `<small class="month-change ${style}">前月比 ${sign}${change}${relative}</small>`;
}
function summary(data, previous) {
  const rows = [
    ['収支（差額）', 'balance'], ['収入', 'income'], ['支出', 'expense'], ['貯蓄率', 'rate'],
  ];
  return `<dl class="summary with-rate">${rows.map(([label, key]) =>
    `<div class="${key}${data[key] < 0 ? ' negative' : ''}"><dt>${label}</dt>
      <dd>${key === 'rate' ? percent(data[key]) : yen(data[key])}</dd>
      ${previous === undefined ? '' : monthChange(data[key], previous?.[key], key)}</div>`).join('')}</dl>`;
}
// Category colors are shared by the chart, legend, table and transaction labels.
const categoryColors = {
  '食費': '#376cce', '外食': '#639ae5', '日用品': '#8ca7ce',
  '住居費': '#164ed1', '水道・光熱費': '#4b86c4', '通信費': '#94b8ef',
  '交通費': '#31588a', '医療・保険': '#233e73', '娯楽・レジャー': '#6e85af',
  '衣服・美容': '#5069a0', '教育': '#547eac', 'その他': '#697d9a',
  '給与': '#164ed1', '副収入': '#639ae5', 'その他収入': '#5069a0',
};
const dot = name => `<i class="dot" style="--category:${categoryColors[name] ?? '#697d9a'}" aria-hidden="true"></i>`;
const chip = name => `<span class="chip">${dot(name)}${escape(name)}</span>`;
const signed = row => `<span class="transaction-amount ${row.type === 'income' ? 'positive' : 'negative'}">
  ${row.type === 'income' ? '+' : '−'}${yen(row.amount)}</span>`;
const bySpend = data => expense.map(([name]) => [name, data.byCategory[name] ?? 0])
  .sort((a, b) => b[1] - a[1]);

function donut(data) {
  if (!data.expense) return blank('支出を記録すると、カテゴリごとの内訳が表示されます。');
  const spending = bySpend(data).filter(([, value]) => value);
  const major = spending.slice(0, 8);
  let rest = sum(spending.slice(8).map(([, value]) => value));
  while (rest >= data.expense * .1) {
    const next = spending[major.length];
    major.push(next);
    rest -= next[1];
  }
  const segments = [...major.map(([name, value]) => [name, value, categoryColors[name]])];
  if (rest) segments.push(['ほかのカテゴリ', rest, '#b8c9e1']);
  let offset = 0;
  const arcs = segments.map(([name, amount, color]) => {
    const length = amount / data.expense * 100;
    const arc = `<circle cx="82" cy="82" r="66" pathLength="100" fill="none" stroke="${color}"
      stroke-width="14" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-offset}"
      transform="rotate(-90 82 82)"><title>${name} ${yen(amount)}</title></circle>`;
    offset += length;
    return arc;
  }).join('');
  return `<div class="donut-layout"><div class="donut-wrap">
    <svg viewBox="0 0 164 164" role="img" aria-label="カテゴリ別の支出割合">${arcs}</svg>
    <div class="donut-center"><span>支出合計</span><strong>${yen(data.expense)}</strong></div>
    </div><ul class="donut-legend">${segments.map(([name, amount, color]) =>
      `<li><span><i class="dot" style="--category:${color}" aria-hidden="true"></i>${name}</span><span class="legend-share">${percent(amount / data.expense * 100)}</span><b>${yen(amount)}</b></li>`).join('')}</ul></div>`;
}
function axis(peak, trough = 0) {
  const range = peak - trough;
  if (!Number.isFinite(range) || range < 0) return [0, 1];
  const interval = range / 4 || 1;
  const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(interval)));
  const step = ([1, 2, 5, 10].find(factor => factor * magnitude >= interval) ?? 10) * magnitude;
  const top = Math.max(step, Math.ceil(peak / step) * step);
  const bottom = Math.floor(trough / step) * step;
  const count = Math.round((top - bottom) / step) + 1;
  if (!Number.isFinite(count) || count < 2) return [0, 1];
  return Array.from({ length: count }, (_, index) => bottom + index * step);
}
function gridLines(ticks, left, width, y) {
  return ticks.map(value => `<path d="M${left} ${y(value)}h${width}" class="svg-grid${value === 0 ? ' svg-baseline' : ''}"/>
    <text x="${left - 6}" y="${y(value) + 4}" text-anchor="end">${number(value)}</text>`).join('');
}
function bars(rows, state, month, excludeFixed) {
  const monthDays = daysInMonth(month);
  const cutoff = state.sample && month === sampleThrough.slice(0, 7)
    ? sampleThrough : today();
  const elapsed = month === cutoff.slice(0, 7) ? Number(cutoff.slice(-2)) : month < cutoff ? monthDays : 1;
  const days = Math.max(elapsed, Number(rows[0]?.date.slice(-2) ?? 0));
  const variableBudget = sum(expense.filter(([name]) => !fixedCostCategories.includes(name))
    .map(([name]) => name === '医療・保険'
      ? Math.max(0, (state.budgets[name] ?? 0) - sum(rows.filter(isInsurance).map(row => row.amount)))
      : state.budgets[name] ?? 0));
  const target = Number.isFinite(variableBudget) ? variableBudget / monthDays : 0;
  const data = totals(excludeFixed
    ? rows.filter(row => !fixedCostCategories.includes(row.category) && !isInsurance(row)) : rows);
  if (!data.expense && !target) return blank(`この月の${excludeFixed ? '変動費' : '支出'}はまだありません。`);
  const peak = Math.max(0, ...Object.values(data.byDay));
  const ticks = axis(Math.max(peak, target));
  return [false, true].map(compact => barPlot(data, days, peak, target, ticks, compact)).join('') + `
    <div class="chart-note"><span><i class="dot" style="--category:var(--chart-bar)"></i>${excludeFixed ? '日別の変動費' : '日別の全支出'}</span>
    ${peak ? `<span><i class="dot" style="--category:var(--chart-peak)"></i>最多の日</span>` : ''}
    ${target ? `<span><i class="line-key budget-key"></i>変動費予算の目安 ${yen(Math.round(target))}／日</span>` : ''}</div>
    ${days < monthDays ? `<p class="chart-range panel-note">${days}日まで表示</p>` : ''}`;
}
function barPlot(data, days, peak, target, ticks, compact) {
  const width = compact ? 350 : 608;
  const left = Math.max(compact ? 47 : 56, number(ticks.at(-1)).length * 8 + 12);
  const plot = width - left - 17;
  const space = plot / days;
  const bottom = 154;
  const y = amount => bottom - amount / ticks.at(-1) * 130;
  const columns = Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const amount = data.byDay[day] ?? 0;
    const height = amount ? Math.max(bottom - y(amount), 1) : 0;
    const barWidth = Math.min(24, space * .65);
    return `<rect x="${left + (index + .5) * space - barWidth / 2}" width="${barWidth}" y="${bottom - height}"
      height="${height}" rx="1.5" class="${amount && amount === peak ? 'bar-peak' : 'bar-normal'}"><title>${day}日 ${yen(amount)}</title></rect>`;
  }).join('');
  const interval = compact ? 10 : 5;
  const tickDays = Array.from({ length: Math.floor(days / interval) }, (_, index) => (index + 1) * interval)
    .filter(day => day <= days - (compact ? 4 : 3));
  const labels = [...new Set([1, ...tickDays, days])].map(day =>
    `<text x="${left + (day - .5) * space}" y="175" text-anchor="middle">${day}日</text>`).join('');
  return `<svg class="daily-chart ${compact ? 'compact-chart' : 'wide-chart'}" viewBox="0 0 ${width} 184"
    role="img" aria-label="日別支出の棒グラフ、単位は円">
    <text class="axis-unit" x="${left - 6}" y="13" text-anchor="end">円</text>${gridLines(ticks, left, plot, y)}${columns}
    ${target ? `<path d="M${left} ${y(target)}h${plot}" class="budget-guide"/>` : ''}${labels}</svg>`;
}
function progress(actual, limit) {
  const ratio = limit ? actual / limit * 100 : actual ? 100 : 0;
  return `<div class="progress ${actual > limit ? 'over' : ''}" role="img"
    aria-label="${limit ? `予算の${Math.round(ratio)}%` : '予算なし'}"><span style="width:${Math.min(100, ratio)}%"></span></div>`;
}
function budgetStatus(actual, limit) {
  return actual > limit
    ? `<span class="negative">超過 ${yen(actual - limit)}</span>`
    : `<span>残り ${yen(limit - actual)}</span>`;
}
function budgetPreview(state, data) {
  return `<div class="budget-preview">${bySpend(data).slice(0, 4).map(([name, actual]) => {
    const limit = state.budgets[name] ?? 0;
    return `<div><div class="budget-line"><b>${dot(name)}${name}</b><span>${yen(actual)} <small>／ ${yen(limit)}</small></span></div>
      ${progress(actual, limit)}<div class="budget-status">${budgetStatus(actual, limit)}</div></div>`;
  }).join('')}</div>`;
}
export function dashboard({ state, month, excludeFixed = true }) {
  const rows = inMonth(state.transactions, month);
  const data = totals(rows);
  const previousRows = month > firstMonth ? inMonth(state.transactions, shiftMonth(month, -1)) : [];
  const previous = previousRows.length ? totals(previousRows) : null;
  const dailyFilter = `<label class="daily-filter" title="住居費・通信費・教育費と、メモに「保険」を含む医療・保険の記録を除きます">
    <input type="checkbox" id="exclude-fixed"${excludeFixed ? ' checked' : ''}>固定費を除く</label>`;
  const recent = rows.length ? `<ul class="recent">${rows.slice(0, 5).map(row =>
    `<li><time datetime="${escape(row.date)}">${shortDate(row.date)}</time><div><b>${escape(row.memo || row.category)}</b>
      <small>${escape(row.category)}</small></div>${signed(row)}</li>`).join('')}</ul>` :
    blank('まだ記録がありません。収入や支出を追加しましょう。');
  return heading('今月の家計簿', '', month) + summary(data, previous) +
    `<div class="dashboard-grid">
      ${panel('日ごとの支出', dailyFilter, bars(rows, state, month, excludeFixed), 'daily')}
      ${panel('最近の記録', '<a class="text-link" href="#/list">明細を見る</a>', recent, 'recent-panel')}
      ${panel('支出の内訳', '<span class="panel-note">カテゴリ別</span>', donut(data), 'breakdown')}
      ${panel('予算の進み具合', '<a class="text-link" href="#/budget">予算を見る</a>', budgetPreview(state, data))}
    </div>`;
}
export function listRows(rows, filters) {
  const keyword = filters.keyword.trim().toLocaleLowerCase('ja-JP');
  const filtered = rows.filter(row => (filters.type === 'all' || filters.type === row.type) &&
    (!filters.category || filters.category === row.category) &&
    (!keyword || row.memo.toLocaleLowerCase('ja-JP').includes(keyword)));
  const groups = new Map();
  for (const row of filtered) {
    if (!groups.has(row.date)) groups.set(row.date, []);
    groups.get(row.date).push(row);
  }
  const data = totals(filtered);
  const content = [...groups].map(([date, entries]) => {
    const weekday = new Intl.DateTimeFormat('ja-JP', { weekday: 'short', timeZone: 'UTC' }).format(new Date(date));
    return `<section class="date-group"><h2><time datetime="${escape(date)}">${shortDate(date)}</time> <span>${weekday}曜日</span></h2>
      <ul>${entries.map(row => `<li>${chip(row.category)}<span class="memo">${escape(row.memo || 'メモなし')}</span>${signed(row)}
        <div class="row-actions"><a href="#/edit/${escape(encodeURIComponent(row.id))}">編集</a>
        <button type="button" data-delete="${escape(row.id)}">削除</button></div></li>`).join('')}</ul></section>`;
  }).join('');
  return `<div class="list-count">表示中 <b>${number(filtered.length)}件</b> <span>／ 全${number(rows.length)}件</span></div>
    ${content || blank(rows.length ? '条件に合う記録がありません。絞り込み条件を変えてください。' : 'この月の記録はまだありません。「記録を追加」から入力できます。')}
    <dl class="list-totals"><div><dt>表示分の収入</dt><dd>${yen(data.income)}</dd></div>
      <div><dt>表示分の支出</dt><dd>${yen(data.expense)}</dd></div>
      <div><dt>差額</dt><dd class="${data.balance < 0 ? 'negative' : 'positive'}">${yen(data.balance)}</dd></div></dl>`;
}
export function list({ state, month, filters }) {
  return heading('明細', '記録を日付ごとに確認・編集できます。', month, monthExport) +
    `<section class="panel ledger"><form id="filters" class="filters" aria-label="明細の絞り込み">
      <label>種別<select name="type">${[['all', 'すべて'], ['income', '収入'], ['expense', '支出']].map(([value, title]) =>
        `<option value="${value}"${filters.type === value ? ' selected' : ''}>${title}</option>`).join('')}</select></label>
      <label>カテゴリ<select name="category">${options(filters.type, filters.category, true)}</select></label>
      <label>キーワード<span class="search">${icon('search')}<input type="search" name="keyword" placeholder="メモで検索" value="${escape(filters.keyword)}"></span></label>
    </form><div id="list-results">${listRows(inMonth(state.transactions, month), filters)}</div></section>`;
}
export function editor({ state, id }) {
  const row = id ? state.transactions.find(entry => entry.id === id) : null;
  if (id && !row) return heading('記録が見つかりません', '明細から編集する記録を選んでください。') +
    '<a class="button" href="#/list">明細へ戻る</a>';
  const title = row ? '記録の編集' : '記録の追加';
  const type = row?.type ?? 'expense';
  return heading(title, '日付と金額を入力して、日々の収支をつづります。') +
    `<form class="panel editor" id="entry-form" novalidate>
      <label>日付<input type="date" name="date" required value="${escape(row?.date ?? today())}" min="0001-01-01" max="9999-12-31"></label>
      <fieldset><legend>種別</legend><div class="toggle">
        <label><input type="radio" name="type" value="expense"${type === 'expense' ? ' checked' : ''}><span>支出</span></label>
        <label><input type="radio" name="type" value="income"${type === 'income' ? ' checked' : ''}><span>収入</span></label>
      </div></fieldset>
      <label>カテゴリ<select name="category">${options(type, row?.category)}</select></label>
      <label>金額（円）<input type="number" name="amount" min="1" step="1" inputmode="numeric" required value="${escape(row?.amount ?? '')}"></label>
      <label>メモ <small>任意</small><input type="text" name="memo" value="${escape(row?.memo ?? '')}"></label>
      <p class="form-message negative" data-form-message role="alert" hidden></p>
      <div class="form-actions"><button class="button primary">保存</button><a class="button" href="#/list">キャンセル</a></div>
    </form>`;
}
function comparison(actual, before) {
  if (before === 0) return actual ? '前月なし' : '—';
  const change = (actual - before) / before * 100;
  if (!change) return '±0.0%';
  return `<span class="${change > 0 ? 'negative' : 'positive'}">${change > 0 ? '▲' : '▼'} ${percent(Math.abs(change))}</span>`;
}
function monthlyTrend(transactions, month) {
  const totalsByMonth = monthlyTotals(transactions);
  const months = [];
  let cursor = month;
  while (months.length < 6) {
    months.unshift([cursor, totalsByMonth.get(cursor)]);
    if (cursor === firstMonth) break;
    cursor = shiftMonth(cursor, -1);
  }
  if (!months.some(([, data]) => data)) return blank('表示期間に収支の記録がありません。');
  const recorded = months.flatMap(([, data]) => data ? [data] : []);
  const ticks = axis(Math.max(0, ...recorded.flatMap(data => [data.income, data.expense])),
    Math.min(0, ...recorded.map(data => data.balance)));
  return [false, true].map(compact => trendPlot(months, ticks, compact)).join('') + `
    <div class="chart-note"><span><i class="dot trend-income"></i>収入</span>
    <span><i class="dot trend-expense"></i>支出</span><span><i class="line-key savings-key"></i>貯蓄額（収支）</span></div>`;
}
function trendPlot(months, ticks, compact) {
  const width = compact ? 350 : 1000;
  const labelSize = Math.max(...ticks.map(value => number(value).length));
  const left = Math.max(compact ? 53 : 73, labelSize * 8 + 12);
  const plot = width - left - 12;
  const space = plot / months.length;
  const first = ticks[0];
  const range = ticks.at(-1) - first;
  const y = amount => 168 - (amount - first) / range * 143;
  const x = index => left + (index + .5) * space;
  const barWidth = Math.min(space * .27, 36);
  const zero = y(0);
  const columns = months.map(([month, data], index) => {
    const center = x(index);
    const label = `${Number(month.slice(5))}月`;
    const bars = data ? ['income', 'expense'].map((key, side) =>
      `<rect x="${center + (side ? 2 : -barWidth - 2)}" y="${y(data[key])}" width="${barWidth}"
        height="${zero - y(data[key])}" rx="2" class="trend-${key}"><title>${labelMonth(month)} ${side ? '支出' : '収入'} ${yen(data[key])}</title></rect>`).join('')
      : `<text x="${center}" y="151" text-anchor="middle" class="trend-missing">記録なし</text>`;
    return bars + `<text x="${center}" y="191" text-anchor="middle">${label}</text>`;
  }).join('');
  const line = months.map(([, data], index) => data
    ? `${months[index - 1]?.[1] ? 'L' : 'M'}${x(index)} ${y(data.balance)}` : '').join(' ');
  const points = months.map(([month, data], index) => data
    ? `<circle cx="${x(index)}" cy="${y(data.balance)}" r="4" class="savings-point">
      <title>${labelMonth(month)} 貯蓄額 ${yen(data.balance)}</title></circle>` : '').join('');
  return `<svg class="trend-chart ${compact ? 'compact-chart' : 'wide-chart'}" viewBox="0 0 ${width} 200"
    role="img" aria-label="月別の収入と支出の棒グラフ、貯蓄額の折れ線、単位は円">
    <text class="axis-unit" x="${left - 6}" y="13" text-anchor="end">円</text>${gridLines(ticks, left, plot, y)}
    ${columns}<path d="${line}" class="savings-line"/>${points}</svg>`;
}
export function report({ state, month }) {
  const rows = inMonth(state.transactions, month);
  const data = totals(rows);
  const previousMonth = month === firstMonth ? null : shiftMonth(month, -1);
  const previous = previousMonth ? totals(inMonth(state.transactions, previousMonth)) : null;
  const ranked = bySpend(data);
  const table = `<table class="report-table">
    <thead><tr><th scope="col">カテゴリ</th><th scope="col">支出</th><th scope="col">構成比</th><th scope="col">前月比</th></tr></thead>
    <tbody>${ranked.map(([name, actual]) => {
      const share = data.expense ? actual / data.expense * 100 : 0;
      return `<tr><th scope="row">${dot(name)}${name}</th><td>${yen(actual)}</td>
        <td><div class="share"><span>${percent(share)}</span><div class="share-track" aria-hidden="true"><i style="width:${share}%;background:${categoryColors[name]}"></i></div></div></td>
        <td>${previous ? comparison(actual, previous.byCategory[name] ?? 0) : '—'}</td></tr>`;
    }).join('')}</tbody></table>`;
  const top = rows.filter(row => row.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 3);
  return heading('月次レポート', '支出の構成と、前月からの変化を振り返ります。', month) + summary(data) +
    panel('6ヶ月の収支推移', `<span class="panel-note">${labelMonth(month)}まで</span>`,
      monthlyTrend(state.transactions, month), 'monthly-trend') +
    `<div class="report-grid">
      ${panel('カテゴリ別支出', `<span class="panel-note">${previousMonth ? `${labelMonth(previousMonth)}と比較` : '比較できる前月がありません'}</span>`, table, 'report-ledger')}
      <aside class="report-side">
        ${panel('1日あたり平均支出', '', `<strong class="feature-number">${yen(Math.round(data.expense / daysInMonth(month)))}</strong>
          <p class="panel-note">月の支出合計 ÷ ${daysInMonth(month)}日</p>`)}
        ${panel('今月の大きな支出', '', top.length ? `<ol class="top-spend">${top.map(row =>
          `<li><div><b>${escape(row.memo || row.category)}</b><small>${shortDate(row.date)} ・ ${escape(row.category)}</small></div>
          <strong>${yen(row.amount)}</strong></li>`).join('')}</ol>` : blank('支出の記録がありません。'))}
      </aside>
    </div>`;
}
export function budget({ state, month }) {
  const data = totals(inMonth(state.transactions, month));
  const totalBudget = sum(expense.map(([name]) => state.budgets[name] ?? 0));
  return heading('予算', 'カテゴリごとに、毎月の支出の上限を設定できます。', month) +
    `<dl class="summary"><div><dt>予算合計</dt><dd>${yen(totalBudget)}</dd></div><div><dt>支出合計</dt><dd>${yen(data.expense)}</dd></div>
      <div class="balance"><dt>予算の残り</dt><dd>${budgetStatus(data.expense, totalBudget)}</dd></div></dl>
    ${panel('カテゴリ別予算', '<span class="panel-note">設定額は全月共通</span>', `<div class="budget-rows">
      ${expense.map(([name]) => {
        const actual = data.byCategory[name] ?? 0;
        const limit = state.budgets[name] ?? 0;
        return `<form class="budget-row" data-budget="${name}" novalidate>
          <strong>${dot(name)}${name}</strong>
          <label class="budget-input"><span class="sr-only">${name}の月予算（円）</span><input type="number" name="amount" min="0" step="1" inputmode="numeric" value="${escape(limit)}"></label>
          <button class="button">保存</button>
          <div class="budget-actual"><div class="budget-line"><span>支出 ${yen(actual)}</span>${budgetStatus(actual, limit)}</div>
          ${progress(actual, limit)}</div><p class="form-message" data-form-message role="status" hidden></p>
        </form>`;
      }).join('')}</div>`)}`;
}
export function settings({ state, notice, persistent = true }) {
  const rows = newest(state.transactions);
  const period = rows.length ? `${rows.at(-1).date} ～ ${rows[0].date}` : '記録なし';
  return heading('設定・データ', '記録の書き出しや、データの管理ができます。') +
    `<div class="settings-grid">
      ${panel('保存されているデータ', '', `<dl class="data-details"><div><dt>件数</dt><dd>${number(rows.length)}件</dd></div>
        <div><dt>期間</dt><dd>${escape(period)}</dd></div></dl>
        ${persistent ? '' : '<p class="sample-note" role="status">ブラウザーに保存できません。変更はページを閉じると失われます。</p>'}
        ${state.sample ? '<p class="sample-note">サンプルデータが入っています。「すべてのデータを削除」から消去できます。</p>' : ''}`)}
      ${panel('CSVで入出力', '', `<p>記録をCSVで保存できます。読み込んだ行は現在の記録に追加されます。</p>
        <div class="form-actions"><button type="button" class="button primary" data-action="export">CSV出力</button></div>
        <label class="file-label">CSV読み込み<input type="file" id="csv-input" accept=".csv,text/csv"></label>
        <p class="form-message" role="status"${notice ? '' : ' hidden'}>${escape(notice || '')}</p>`)}
      ${panel('使い方', '', '<ol class="instructions"><li>「記録を追加」で、日付・カテゴリ・金額を入力します。</li><li>明細で記録を見直し、レポートで前月と比較できます。</li><li>予算の設定は全月に適用されます。月を切り替えて実績を確認できます。</li></ol>')}
      ${panel('データの初期化', '', '<p>復元ではサンプルに置き換わります。削除すると、記録と予算設定が空になります。</p><div class="form-actions"><button class="button" type="button" data-action="restore">サンプルデータを復元</button><button class="button danger" type="button" data-action="clear">すべてのデータを削除</button></div>')}
    </div>`;
}
