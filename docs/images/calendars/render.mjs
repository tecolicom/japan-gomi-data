// 公開中の ics/<handle>/<course>.json から、月表示のカレンダー HTML を作る。
// usage: node render.mjs <handle> <course> <YYYY-MM> <out.html>
import { writeFileSync } from 'node:fs';

const [handle, course, ym, out] = process.argv.slice(2);
const base = 'https://tecolicom.github.io/japan-gomi-data/ics';
const j = await (await fetch(`${base}/${handle}/${encodeURIComponent(course)}.json`)).json();
const days = new Map(Array.isArray(j.days) ? j.days : Object.entries(j.days));
const [y, m] = ym.split('-').map(Number);

const first = new Date(Date.UTC(y, m - 1, 1));
const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
const lead = first.getUTCDay(); // 0 = 日
const cells = [];
for (let i = 0; i < lead; i++) cells.push(null);
for (let d = 1; d <= nDays; d++) cells.push(d);
while (cells.length % 7) cells.push(null);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const used = new Set();
const cellHtml = cells.map((d, i) => {
  if (d === null) return '<td class="empty"></td>';
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const cats = days.get(iso) || [];
  cats.forEach((c) => used.add(c));
  const chips = cats.map((c) => {
    const l = j.labels[c] || { label: c, color: '#888' };
    return `<div class="chip" style="background:${l.color}">${esc(l.label)}</div>`;
  }).join('');
  const dow = i % 7;
  return `<td class="${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}"><div class="d">${d}</div>${chips}</td>`;
});
const rows = [];
for (let i = 0; i < cellHtml.length; i += 7) rows.push(`<tr>${cellHtml.slice(i, i + 7).join('')}</tr>`);

const legend = [...used].map((c) => {
  const l = j.labels[c];
  return `<span class="lg"><i style="background:${l.color}"></i>${esc(l.label)}</span>`;
}).join('');

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
body{margin:0;background:#fff;font-family:"Hiragino Sans","Noto Sans JP",sans-serif;color:#1b1d20}
.wrap{width:1000px;padding:28px 32px 22px;box-sizing:border-box}
h1{font-size:26px;margin:0 0 2px}
.sub{color:#5a626c;font-size:15px;margin-bottom:14px}
table{border-collapse:collapse;width:100%;table-layout:fixed}
th{font-size:14px;color:#5a626c;font-weight:600;padding:6px 0;border-bottom:2px solid #d8dee6}
th:first-child{color:#c0392b}th:last-child{color:#2a6fc4}
td{height:104px;vertical-align:top;border:1px solid #e3e8ee;padding:5px 6px}
td.empty{background:#f7f9fb}
.d{font-size:15px;font-weight:600;margin-bottom:4px}
td.sun .d{color:#c0392b}td.sat .d{color:#2a6fc4}
.chip{color:#fff;font-size:13px;line-height:1.3;border-radius:5px;padding:3px 6px;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.foot{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-top:12px;font-size:13px;color:#5a626c}
.foot>div:last-child{white-space:nowrap}
.lg{margin-right:14px;white-space:nowrap}.lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}
</style></head><body><div class="wrap">
<h1>${esc(j.city)} ${esc(j.course_name_ja || 'コース ' + j.course)}　${y}年${m}月</h1>
<div class="sub">${esc(j.areas.slice(0, 4).join('、'))}${j.areas.length > 4 ? ` ほか (${j.areas.length} 区域)` : ''}</div>
<table><tr><th>日</th><th>月</th><th>火</th><th>水</th><th>木</th><th>金</th><th>土</th></tr>${rows.join('')}</table>
<div class="foot"><div>${legend}</div><div>データ: japan-gomi-data (CC BY 4.0)</div></div>
</div></body></html>`;
writeFileSync(out, html);
console.log(out, `${j.city} ${j.course_name_ja}`, `${used.size} categories`);
