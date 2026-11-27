export const expense = [
  ['食費', '#388262', 42000], ['外食', '#cc9543', 18000],
  ['日用品', '#8b9c66', 11000], ['住居費', '#235a45', 86000],
  ['水道・光熱費', '#63928b', 16000], ['通信費', '#9c795d', 9000],
  ['交通費', '#b4794e', 12000], ['医療・保険', '#a45951', 18000],
  ['娯楽・レジャー', '#687c55', 15000], ['衣服・美容', '#a28667', 12000],
  ['教育', '#767f9a', 10000], ['その他', '#938d80', 8000],
];
export const income = [['給与', '#327454'], ['副収入', '#aa792e'], ['その他収入', '#71825e']];
export const categories = { expense, income };
export const colors = Object.fromEntries([...expense, ...income]);
export const defaultBudgets = () => Object.fromEntries(expense.map(([name, , limit]) => [name, limit]));

// Each row records a regular bill or a household purchase.
const regular = [
  [1, 3, 86000, 'マンション家賃'], [5, 5, 7280, 'スマホ２台と自宅回線'],
  [10, 7, 12500, '医療保険料'], [12, 4, 7840, '電気代'],
  [18, 4, 4610, 'ガス代'], [20, 10, 8800, '英会話教室'],
  [25, '給与', 318000, '給与振込'], [25, '給与', 92000, 'パート給与'],
];
const october = [
  [2, 0, 6900, '週末のまとめ買い'], [3, 6, 3000, '交通系ＩＣチャージ'],
  [4, 1, 3400, '商店街でランチ'], [6, 2, 2440, '洗剤とティッシュ'],
  [7, 0, 4180, '八百屋と精肉店'], [8, 11, 1680, '宅配便'],
  [10, 8, 6800, '美術館と図録'], [11, 0, 5200, 'スーパー'],
  [13, 7, 2180, '歯科検診'], [14, 1, 2580, '仕事帰りの定食'],
  [15, 9, 6800, '秋物のシャツ'], [17, 0, 7380, '週末のまとめ買い'],
  [18, 8, 4200, '映画と飲み物'], [20, 2, 1800, 'キッチン消耗品'],
  [22, 6, 4600, '実家への電車代'], [24, 0, 5960, 'スーパー'],
  [26, 1, 8420, '家族で夕食'], [28, '副収入', 12000, '原稿料'],
  [29, 0, 6650, 'お米と野菜'],
];
const november = [
  [2, 0, 7840, '週末のまとめ買い'], [3, 8, 9800, '紅葉を見に日帰り旅行'],
  [4, 6, 5000, '交通系ＩＣチャージ'], [6, 2, 3280, 'ドラッグストア'],
  [7, 0, 6320, 'スーパーで食材の買い足し'], [8, 1, 4600, '友人とランチ'],
  [10, 9, 9800, '冬用のコート'], [11, 0, 5740, 'お米と調味料'],
  [13, 1, 3200, '駅前の定食屋'], [14, 7, 2430, '風邪薬とマスク'],
  [15, 0, 8910, '週末のまとめ買い'], [16, 8, 6450, '家族で水族館'],
  [17, 2, 2740, '洗剤とゴミ袋'], [18, 6, 2680, '休日の電車代'],
  [19, 0, 5280, '八百屋と精肉店'], [20, 11, 3600, 'お祝いの送料'],
  [21, 1, 12400, '家族の誕生日ディナー'], [22, 0, 6250, '週末のまとめ買い'],
  [24, 2, 1860, 'キッチン用品の買い替え'], [26, 0, 5720, 'スーパーで食材の買い足し'],
];

export function seed() {
  const transactions = [[10, october], [11, november]].flatMap(([month, rows]) =>
    [...regular, ...rows].map(([day, category, amount, memo], index) => ({
      id: `sample-${month}-${index}`,
      date: `2026-${month}-${String(day).padStart(2, '0')}`,
      type: typeof category === 'number' ? 'expense' : 'income',
      category: expense[category]?.[0] ?? category,
      amount, memo,
    })),
  );
  return { transactions, budgets: defaultBudgets(), sample: true };
}

export const sampleThrough = '2026-11-26';
export const fixedCostCategories = ['住居費', '通信費', '教育'];
export const isInsurance = row => row.category === '医療・保険' && row.memo.includes('保険');

export function monthlyTotals(rows) {
  const months = new Map();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { income: 0, expense: 0, balance: 0 });
    const total = months.get(month);
    total[row.type] += row.amount;
    total.balance = total.income - total.expense;
  }
  return months;
}
