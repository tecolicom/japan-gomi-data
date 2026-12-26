// 週を途切れさせずに 1 年分をつなげる暦の割り付け。画面 (calendar.js) と印刷用 PDF (print-pdf.mjs)、
// 検査 (scripts/print.test.mjs) が同じ計算を使う。DOM にも PDF にも依存しない。
const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

// 収録期間 "2026-04--2027-03" → [{ y, m }]。期間の外は一次ソースの裏付けが無いので並べない
export function monthsOf(period) {
  const p = /^(\d{4})-(\d{2})--(\d{4})-(\d{2})$/.exec(period || '');
  if (!p) return [];
  const out = [];
  for (let y = +p[1], m = +p[2]; y < +p[3] || (y === +p[3] && m <= +p[4]); m === 12 ? (m = 1, y++) : m++) out.push({ y, m });
  return out;
}

// 列の数の既定。3 か月で 1 列、多くて 4 列。12 か月なら 3 か月ずつ 4 列、半年なら 2 列、13〜15 か月なら 1 列が 4 か月になる
const defaultColumns = (n) => Math.min(4, Math.ceil(n / 3));

// 月を n 列に連続して分け、列ごとに週の行を作る。割り切れないときは左の列から 1 か月ずつ多く持つ。
// 列の中では月末と月初が同じ週に並ぶ。1 マスは必ず 1 日で、列の頭と終わりの足りない所は null。
// 列をまたぐ週は両方の列に出し、それぞれ自分の月の日だけを入れる (同じ日を 2 か所に出さない)。
export function yearColumns(period, n) {
  const months = monthsOf(period);
  n ??= defaultColumns(months.length);
  const cols = [];
  let at = 0;
  for (let i = 0; i < n && at < months.length; i++) {
    const take = Math.ceil((months.length - at) / (n - i));
    const ms = months.slice(at, at + take);
    at += take;
    const cells = Array(new Date(ms[0].y, ms[0].m - 1, 1).getDay()).fill(null);
    ms.forEach(({ y, m }, k) => {
      const last = new Date(y, m, 0).getDate();
      for (let d = 1; d <= last; d++) cells.push({ y, m, d, iso: isoOf(y, m, d), dow: cells.length % 7, mi: at - take + k });
    });
    while (cells.length % 7) cells.push(null);
    const rows = [];
    for (let k = 0; k < cells.length; k += 7) rows.push(cells.slice(k, k + 7));
    cols.push({ months: ms, rows });
  }
  return cols;
}

// 1 か月を横一列にし、曜日を縦にそろえる割り付け。月が何曜日から始まるかで左の空きが決まり、いちばん長くて 37 列になる。
// 形は yearColumns の 1 列分と同じ (rows の 1 行が 1 か月)
export function monthRows(period) {
  const months = monthsOf(period);
  const rows = months.map(({ y, m }, mi) => {
    const lead = new Date(y, m - 1, 1).getDay();
    return [...Array(lead).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) =>
      ({ y, m, d: i + 1, iso: isoOf(y, m, i + 1), dow: (lead + i) % 7, mi }))];
  });
  const width = Math.max(0, ...rows.map((r) => r.length));
  return { months, rows: rows.map((r) => [...r, ...Array(width - r.length).fill(null)]) };
}

// いつも同じ日に出す品目を 1 つにまとめる。1 マスに 10 品目が並ぶ町でも、まとめると 4 つ以内にほぼ収まる。
// 名前は、自治体がその組に付けた括り名 (taxonomy の groups) があればそれを使い、無ければ品目名から作る。
// 並びは収集日の多い順。
export function dayGroups(d) {
  const by = new Map();
  for (const c of Object.keys(d.labels)) {
    const key = Object.keys(d.days).filter((k) => d.days[k].includes(c)).sort().join();
    if (key) by.set(key, [...(by.get(key) || []), c]);
  }
  const groups = [...by].map(([key, cats]) => {
    const names = [];
    const rest = new Set(cats);
    for (const g of [...(d.groups || [])].sort((a, b) => b.members.length - a.members.length)) {
      const name = g.short || g.label; // 括り名が長いと札に入らないので、短いものだけ使う
      if (name.length <= 7 && g.members.every((c) => rest.has(c))) { names.push(name); g.members.forEach((c) => rest.delete(c)); }
    }
    names.push(...[...rest].map((c) => d.labels[c].short));
    return { cats, days: key.split(','), names,
      short: names.length > 2 ? `${names[0]}ほか` : names.join('・'),
      items: cats.map((c) => d.labels[c].label), color: d.labels[cats[0]].color };
  }).sort((a, b) => b.days.length - a.days.length);
  return groups;
}

// 収集日の並びから「毎週 月・木」「第1・3 金」を読み取る。並びの大半を説明できないときは when が null (暦を見てもらう)。
export function patternText(days, period, unknown = []) {
  const set = new Set(days);
  const off = (iso) => unknown.some((u) => u.from <= iso && iso <= u.to);
  const seen = {}, hit = {};
  for (const { y, m } of monthsOf(period)) {
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
      const iso = isoOf(y, m, d);
      if (off(iso)) continue;
      const k = `${new Date(y, m - 1, d).getDay()}-${Math.ceil(d / 7)}`;
      seen[k] = (seen[k] || 0) + 1;
      if (set.has(iso)) hit[k] = (hit[k] || 0) + 1;
    }
  }
  const byOcc = new Map();
  let explained = 0, expected = 0;
  for (let w = 0; w < 7; w++) {
    const occ = [1, 2, 3, 4, 5].filter((n) => (hit[`${w}-${n}`] || 0) >= 0.6 * (seen[`${w}-${n}`] || Infinity));
    if (!occ.length) continue;
    for (const n of occ) { explained += hit[`${w}-${n}`]; expected += seen[`${w}-${n}`]; }
    const key = [1, 2, 3, 4].every((n) => occ.includes(n)) ? '毎週 ' : `第${occ.join('・')}`;
    byOcc.set(key, [...(byOcc.get(key) || []), WEEKDAYS[w]]);
  }
  if (!days.length || explained < 0.85 * days.length || explained < 0.75 * expected) return { when: null, exact: false };
  // exact: 1 日も例外が無い
  return { when: [...byOcc].map(([k, ws]) => `${k}${ws.join('・')}曜`).join('、'), exact: explained === days.length && explained === expected };
}
