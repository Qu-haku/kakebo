import { seed } from './data.js';
import {
  buildCsv, checkCsvSize, empty, identifier, inMonth, latestMonth, load, parseCsv,
  put, remove, save, setBudget, shiftMonth, storageAvailable, storageKey, validAmount, validBudget, validDate,
} from './store.js';
import {
  budget, categoryOptions, dashboard, editor, list, listRows, navMarkup, report, settings,
} from './views.js';

const app = document.querySelector('#app');
const desktopNav = document.querySelector('.desktop-nav');
const mobileNav = document.querySelector('.mobile-nav');
desktopNav.innerHTML = navMarkup();
mobileNav.innerHTML = navMarkup();
const routes = { home: dashboard, list, add: editor, edit: editor, report, budget, settings };
let state = load();
let month = latestMonth(state.transactions);
let filters = { type: 'all', category: '', keyword: '' };
let notice = '';
let excludeFixed = true;
let current;
let generation = 0;

function paint(update) {
  window.__shotReady = false;
  const frame = ++generation;
  update();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (frame === generation) window.__shotReady = true;
  }));
}
function route() {
  const [, name, id] = location.hash.split('/');
  if (name === 'edit' && id) {
    try { return { name, id: decodeURIComponent(id) }; }
    catch { return { name, id }; }
  }
  return { name: Object.hasOwn(routes, name) && name !== 'edit' ? name : 'home' };
}
function render() {
  current = route();
  paint(() => {
    app.innerHTML = routes[current.name]({
      state, month, filters, notice, excludeFixed, id: current.id, persistent: storageAvailable(),
    });
    const active = ['add', 'edit'].includes(current.name) ? 'list' : current.name;
    document.querySelectorAll('[data-route]').forEach(link => {
      if (link.dataset.route === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.title = `${app.querySelector('h1').textContent}｜かけぼ`;
  });
}
function refreshList() {
  paint(() => {
    document.querySelector('#list-results').innerHTML = listRows(inMonth(state.transactions, month), filters);
  });
}
function message(form, content, error = true) {
  const element = form.querySelector('[data-form-message]');
  element.textContent = content;
  element.hidden = false;
  element.classList.toggle('negative', error);
}
window.addEventListener('hashchange', () => {
  notice = '';
  render();
  window.scrollTo(0, 0);
  app.focus({ preventScroll: true });
});
window.addEventListener('storage', event => {
  if (event.key !== storageKey) return;
  state = load(state);
  notice = '';
  render();
});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  app.focus();
});
app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.step && !button.disabled) {
    month = shiftMonth(month, Number(button.dataset.step));
    render();
    const picker = app.querySelector(`[data-step="${button.dataset.step}"]`);
    (picker.disabled ? app.querySelector('[data-step]:enabled') : picker).focus({ preventScroll: true });
  }
  if (button.dataset.delete && confirm('この記録を削除しますか？')) {
    remove(state, button.dataset.delete);
    refreshList();
    app.querySelector('#list-results').setAttribute('tabindex', '-1');
    app.querySelector('#list-results').focus({ preventScroll: true });
  }
  const action = button.dataset.action;
  if (action === 'export' || action === 'export-month') {
    const monthly = action === 'export-month';
    const rows = monthly ? inMonth(state.transactions, month) : state.transactions;
    const url = URL.createObjectURL(new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = monthly ? `kakebo-${month}.csv` : 'kakebo.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (action === 'restore' && confirm('現在の記録と予算を消去し、サンプルデータを復元しますか？')) {
    state = seed();
    save(state);
    month = latestMonth(state.transactions);
    notice = 'サンプルデータを復元しました。';
    render();
  }
  if (action === 'clear' && confirm('すべての記録と予算設定を削除しますか？')) {
    state = empty();
    save(state);
    month = latestMonth(state.transactions);
    notice = 'すべての記録と予算設定を削除しました。';
    render();
  }
});
app.addEventListener('input', event => {
  if (event.target.matches('#filters [name="keyword"]')) {
    filters.keyword = event.target.value;
    refreshList();
  }
});
app.addEventListener('change', async event => {
  const field = event.target;
  if (field.id === 'exclude-fixed') {
    excludeFixed = field.checked;
    render();
    app.querySelector('#exclude-fixed').focus({ preventScroll: true });
  }
  const form = field.form;
  if (form?.id === 'filters' && ['type', 'category'].includes(field.name)) {
    filters[field.name] = field.value;
    if (field.name === 'type') {
      filters.category = '';
      form.elements.category.innerHTML = categoryOptions(filters.type, '', true);
    }
    refreshList();
  }
  if (form?.id === 'entry-form' && field.name === 'type') {
    form.elements.category.innerHTML = categoryOptions(field.value);
  }
  if (field.id === 'csv-input' && field.files[0]) {
    const targetState = state;
    try {
      const file = field.files[0];
      checkCsvSize(file.size);
      const source = await file.text().catch(() => {
        throw new Error('CSVファイルを読み込めませんでした。');
      });
      if (state !== targetState) return;
      let skipped = 0;
      const added = parseCsv(source, count => { skipped = count; });
      const next = { ...state, transactions: state.transactions.concat(added) };
      if (added.length && !save(next)) {
        notice = 'CSVを保存できず、記録は追加されませんでした。';
      } else {
        state.transactions = next.transactions;
        notice = added.length ? `${added.length.toLocaleString('ja-JP')}件を追加しました。` : '追加できる記録はありませんでした。';
        if (skipped) notice += ` 形式が正しくない${skipped.toLocaleString('ja-JP')}件を除外しました。`;
      }
    } catch (error) {
      if (state !== targetState) return;
      notice = error instanceof Error ? error.message : 'CSVを読み込めませんでした。';
    }
    if (route().name === 'settings') render();
  }
});
app.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const values = new FormData(form);
  if (form.id === 'entry-form') {
    const date = values.get('date');
    const amount = Number(values.get('amount'));
    if (!validDate(date)) {
      message(form, '日付を正しく入力してください。');
      form.elements.date.focus();
      return;
    }
    if (!validAmount(amount)) {
      message(form, '金額は1円以上の整数で入力してください。');
      form.elements.amount.focus();
      return;
    }
    put(state, {
      id: current.id ?? identifier(), date, amount,
      type: values.get('type'), category: values.get('category'), memo: values.get('memo').trim(),
    });
    month = date.slice(0, 7);
    filters = { type: 'all', category: '', keyword: '' };
    location.hash = '#/list';
  }
  if (form.dataset.budget) {
    const input = values.get('amount');
    const amount = Number(input);
    if (input === '' || !validBudget(amount)) {
      message(form, '予算は0円以上の整数で入力してください。');
      form.elements.amount.focus();
      return;
    }
    const category = form.dataset.budget;
    const pending = [...app.querySelectorAll('[data-budget]')]
      .filter(row => row !== form).map(row => [row.dataset.budget, row.elements.amount.value]);
    const persisted = setBudget(state, category, amount);
    render();
    const updated = app.querySelector(`[data-budget="${category}"]`);
    for (const [name, value] of pending) app.querySelector(`[data-budget="${name}"]`).elements.amount.value = value;
    message(updated, persisted ? '予算を保存しました。' : '予算を反映しました。ブラウザーには保存できませんでした。', !persisted);
    updated.querySelector('button').focus({ preventScroll: true });
  }
});
render();
