// 南砺市: PDF から組み立てた日程 (日付 → 品目) を、規則 (毎週・第n曜日) と overrides に分ける。
//
// 規則は日程から多数決で決める:
//   - 毎週: その曜日の 3/4 以上の日にある品目
//   - 第n曜日: 曜日ごとに、12 か月のうち 6 か月以上で同じ「月内 n 回目」にある回
//   - どちらにもならない品目は日付の列挙 (monthly_specific)
// 規則の展開と日程が違う日は overrides にする (富山市 tools/csv-extractor/toyama/parse.mjs と同じ考え方):
//   - 日程が空 → cancelled
//   - 毎週の品目がそろっている日 → 毎週の品目以外を category で並べる (無ければ category: null)
//   - 毎週の品目が欠ける日 (空ではない) は overrides で表せない (毎週の品目は残る) ので、
//     その品目を日付の列挙に切り替えてやり直す
import { expandRange } from '../../_lib/schedule.mjs';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((Number(iso.slice(8, 10)) - 1) / 7) + 1;

export function deriveRules(dates, ev, catOrder) {
  const rules = [];
  for (const cat of catOrder) {
    const ds = dates.filter((d) => ev.get(d).includes(cat));
    if (!ds.length) continue;
    const weekly = DOW.filter((w) => {
      const all = dates.filter((d) => dowOf(d) === w).length;
      return ds.filter((d) => dowOf(d) === w).length >= all * 0.75;
    });
    if (weekly.length) {
      rules.push({ category: cat, pattern: 'weekly', days: weekly });
      continue;
    }
    const nth = [];
    for (const w of DOW) {
      const wds = ds.filter((d) => dowOf(d) === w);
      if (wds.length < 6) continue;
      const occ = [1, 2, 3, 4, 5].filter((n) => new Set(wds.filter((d) => nthOf(d) === n).map((d) => d.slice(0, 7))).size >= 6);
      if (occ.length) nth.push({ category: cat, pattern: 'monthly_nth', days: [w], occurrences: occ });
    }
    if (nth.length) rules.push(...nth);
    else rules.push({ category: cat, pattern: 'monthly_specific', dates: ds });
  }
  return rules;
}

export function computeOverrides(period, dates, rulesIn, ev, catOrder) {
  let rules = rulesIn.map((r) => ({ ...r }));
  const fallback = [];
  for (;;) {
    const expected = expandRange(period, rules, [], []);
    const overrides = [];
    let broken = null;
    for (const d of dates) {
      const e = expected.get(d) || [];
      const a = ev.get(d);
      if (e.length === a.length && e.every((c) => a.includes(c))) continue;
      if (a.length === 0) { overrides.push({ date: d, cancelled: true, note: '収集なし' }); continue; }
      const eW = rules.filter((r) => r.pattern === 'weekly' && r.days.includes(dowOf(d))).map((r) => r.category);
      const lack = eW.find((c) => !a.includes(c));
      if (lack) { broken = lack; break; }
      const rest = catOrder.filter((c) => a.includes(c) && !eW.includes(c));
      if (!rest.length) overrides.push({ date: d, category: null, note: 'カレンダー実日付' });
      else for (const c of rest) overrides.push({ date: d, category: c, note: 'カレンダー実日付' });
    }
    if (!broken) return { rules, overrides, fallback };
    fallback.push(broken);
    rules = rules.map((r) => (r.category === broken
      ? { category: broken, pattern: 'monthly_specific', dates: dates.filter((d) => ev.get(d).includes(broken)) }
      : r));
  }
}
