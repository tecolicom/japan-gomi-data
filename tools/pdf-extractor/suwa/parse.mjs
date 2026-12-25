// extract.py の表 → 燃やすごみの組・資源物の行。build と verify が共有する。
import { RESOURCE_TOKENS } from './sources.mjs';

const WD = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const Z2H = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const pad = (n) => String(n).padStart(2, '0');
// 4月〜3月の列 → 年・月
export const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map((m) => ({ year: m >= 4 ? 2026 : 2027, month: m }));
const weekdayOf = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
const nthOf = (iso) => Math.floor((Number(iso.slice(8)) - 1) / 7) + 1;

// 2 ページ: [['月\n・\n木', '町内会・町内会…\n…'], …] → [{ days: ['MO','TH'], towns: [...] }]
export function parseBurnable(rows) {
  const out = [];
  for (const r of rows.slice(1)) {
    const [, day, towns] = r;
    const ds = day.replace(/\s/g, '').split('・').map((c) => {
      if (!(c in WD)) throw new Error(`燃やすごみの収集日が読めない: ${day}`);
      return DOW[WD[c]];
    });
    const ts = towns.replace(/\n/g, '・').split('・').map((s) => s.trim());
    if (ts.some((t) => !t)) throw new Error(`町内会の区切りが読めない: ${towns}`);
    out.push({ days: ds, towns: ts });
  }
  return out;
}

// 3 ページ: 行の組 (曜日の行 + 2 回目の行) → [{ label, weekday, towns: [3 ページの語], dates: [{ iso, ordinal, moved }] }]
export function parseResource(rows) {
  const out = [];
  let group = null, cur = null;
  for (const r of rows.slice(1)) {
    if (r[0]) group = r[0].replace(/\s/g, '');
    const ord = Number(Z2H(r[4] ?? ''));
    if (!ord) throw new Error(`第n が読めない: ${JSON.stringify(r)}`);
    if (r[2]) {
      if (!(r[2] in WD)) throw new Error(`曜日が読めない: ${r[2]}`);
      const towns = r[3].replace(/\n/g, '、').split('、').map((s) => s.trim()).filter(Boolean);
      out.push(cur = { group, weekday: r[2], ordinals: [], towns, dates: [] });
    } else if (!cur || r[3]) throw new Error(`行の組が読めない: ${JSON.stringify(r)}`);
    cur.ordinals.push(ord);
    r.slice(5, 17).forEach((cell, col) => {
      const m = /^(\d{1,2})(?:\n（(.)）)?$/.exec((cell ?? '').trim());
      if (!m) throw new Error(`${cur.weekday} 第${ord} ${MONTHS[col].month}月: マスが読めない「${cell}」`);
      const { year, month } = MONTHS[col];
      const day = Number(m[1]);
      if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) throw new Error(`${year}-${month}-${day} は無い日`);
      const iso = `${year}-${pad(month)}-${pad(day)}`;
      const wd = weekdayOf(iso);
      if (m[2]) {
        // 振替収集日: 添えた曜日と実際の曜日が一致すること
        if (WD[m[2]] !== wd) throw new Error(`${iso}: 添えた曜日（${m[2]}）が実際と違う`);
      } else if (wd !== WD[cur.weekday] || nthOf(iso) !== ord) {
        // 振替でない日は、その月の第n ${曜日} そのもの
        throw new Error(`${iso}: ${cur.weekday}曜 第${ord} ではない (振替の印も無い)`);
      }
      cur.dates.push({ iso, ordinal: ord, moved: Boolean(m[2]) });
    });
  }
  return out;
}

// 3 ページの語 → 2 ページの町内会名
export function resourceTowns(tokens) {
  return tokens.flatMap((t) => RESOURCE_TOKENS[t] ?? (/[\d０-９]/.test(t) && !/[丁]/.test(t) && /[・･]/.test(t)
    ? (() => { throw new Error(`番号をまとめた語の開き方が未登録: ${t}`); })()
    : [t]));
}

export { DOW, WD, weekdayOf, nthOf };
