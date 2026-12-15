// PR の作業ツリーで YAML・ics・コースのページ (ブラウザで描画) を全日展開し、3 つが同じか確かめる。
// 使い方: node expand_all.mjs <PR の作業ツリー> <handle> <出力 dir>
//   事前に作業ツリーで npm run build:ics を済ませる (node_modules は本体のものを symlink)。
// 出力: yaml.json {course: {name, areas, notes, cal:{date:[cats]}, unknown}} / ics.json / page.json / labels.json
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module';
const [repo, handle, outDir] = process.argv.slice(2);
const { parse } = await import(path.join(repo, 'node_modules/yaml/dist/index.js'));
const { expandRange } = await import(path.join(repo, 'tools/_lib/schedule.mjs'));
fs.mkdirSync(outDir, { recursive: true });
const pref = fs.readdirSync(path.join(repo, 'municipalities')).find((p) => fs.existsSync(path.join(repo, 'municipalities', p, handle, 'meta.yaml')));
const mdir = path.join(repo, 'municipalities', pref, handle);
const slugOf = (c) => String(c).toLowerCase().replace('-', '');
const Y = {}; const slugs = {};
for (const per of fs.readdirSync(mdir).filter((d) => /^\d{4}-\d{2}--\d{4}-\d{2}$/.test(d)).sort()) {
  for (const f of fs.readdirSync(path.join(mdir, per)).filter((f) => f.endsWith('.yaml'))) {
    const y = parse(fs.readFileSync(path.join(mdir, per, f), 'utf8'));
    const m = y.metadata;
    const cal = Object.fromEntries([...expandRange(m.period, y.rules, y.overrides, y.unknown_periods)].map(([k, v]) => [k, [...v].sort()]).filter(([, v]) => v.length));
    const key = String(m.course);
    Y[key] ??= { name: m.course_name_ja, areas: m.areas.map((a) => (typeof a === 'string' ? a : a.name)), notes: m.areas.map((a) => a.note).filter(Boolean), cal: {}, unknown: [], periods: [] };
    Object.assign(Y[key].cal, cal); Y[key].unknown.push(...(y.unknown_periods || [])); Y[key].periods.push(m.period);
    slugs[key] = slugOf(m.course);
  }
}
fs.writeFileSync(path.join(outDir, 'yaml.json'), JSON.stringify(Y));
// ics
const I = {}; const labels = {};
for (const [c, slug] of Object.entries(slugs)) {
  const t = fs.readFileSync(path.join(repo, 'ics', handle, slug + '.ics'), 'utf8').replace(/\r\n[ \t]/g, '');
  const cal = {};
  for (const ev of t.split('BEGIN:VEVENT').slice(1)) {
    const d = /DTSTART;VALUE=DATE:(\d{4})(\d\d)(\d\d)/.exec(ev), e = /DTEND;VALUE=DATE:(\d{8})/.exec(ev);
    const s = /SUMMARY:(.*)/.exec(ev)[1].trim().replace(/\\([,;\\])/g, '$1');
    const k = `${d[1]}-${d[2]}-${d[3]}`;
    if (cal[k]) throw new Error(`ics 同日 2 件 ${c} ${k}`);
    cal[k] = { summary: s, end: e[1] };
  }
  I[c] = cal;
  labels[c] = JSON.parse(fs.readFileSync(path.join(repo, 'ics', handle, slug + '.json'), 'utf8')).labels;
}
fs.writeFileSync(path.join(outDir, 'ics.json'), JSON.stringify(I));
fs.writeFileSync(path.join(outDir, 'labels.json'), JSON.stringify(labels));
// ページ: 静的サーバ + Chromium で 1 年分を描画して読む
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = path.join(repo, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(repo) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
}).listen(0);
const port = srv.address().port;
const { chromium } = createRequire(import.meta.url)('playwright');
const br = await chromium.launch(); const pg = await br.newPage();
const P = {}; const pageAreas = {};
for (const [c, slug] of Object.entries(slugs)) {
  await pg.goto(`http://127.0.0.1:${port}/cal/${handle}/${slug}/`);
  await pg.waitForSelector('#toggle', { state: 'visible' });
  await pg.click('#toggle');
  P[c] = await pg.evaluate(() => {
    const o = {};
    for (const div of document.querySelectorAll('#grid.year > div')) {
      const m = /(\d+)年(\d+)月/.exec(div.querySelector('h3').textContent);
      for (const td of div.querySelectorAll('td:not(.empty)')) {
        const k = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(td.querySelector('.dnum').textContent).padStart(2, '0')}`;
        o[k] = { chips: [...td.querySelectorAll('.chip')].map((s) => s.title), unk: td.classList.contains('unk') };
      }
    }
    return o;
  });
  pageAreas[c] = await pg.evaluate(() => document.getElementById('areas').textContent);
}
// 自治体のページ: コース一覧と町名
await pg.goto(`http://127.0.0.1:${port}/cal/${handle}/`);
await pg.waitForTimeout(800);
const cityText = await pg.evaluate(() => document.body.innerText);
const cityLinks = await pg.evaluate(() => [...document.querySelectorAll('a[href*="cal/"]')].map((a) => a.getAttribute('href')));
fs.writeFileSync(path.join(outDir, 'page.json'), JSON.stringify(P));
fs.writeFileSync(path.join(outDir, 'city-page.txt'), cityText);
await br.close(); srv.close();
// 3 つを比べる
let days = 0, bad = 0; const say = (s) => { bad++; if (bad <= 30) console.log('  ✗ ' + s); };
for (const [c, y] of Object.entries(Y)) {
  const lab = labels[c];
  const dates = new Set([...Object.keys(y.cal), ...Object.keys(I[c]), ...Object.keys(P[c]).filter((k) => P[c][k].chips.length)]);
  const unkDay = (k) => y.unknown.some((u) => String(u.from).slice(0, 10) <= k && k <= String(u.to).slice(0, 10));
  for (const k of Object.keys(P[c])) {
    days++;
    const cats = y.cal[k] || [];
    const want = cats.map((x) => lab[x]?.label ?? x);
    const ic = I[c][k];
    if (cats.length) {
      if (!ic) say(`${c} ${k}: ics に無い (YAML ${cats})`);
      else if (ic.summary.replace(/^🗑 /, '').split('、').sort().join('|') !== [...want].sort().join('|')) say(`${c} ${k}: ics「${ic.summary}」≠ YAML ${want}`);
    } else if (ic && !/^⚠️/.test(ic.summary)) say(`${c} ${k}: ics だけにある「${ic.summary}」`);
    if ([...P[c][k].chips].sort().join('|') !== [...want].sort().join('|')) say(`${c} ${k}: ページ ${P[c][k].chips} ≠ YAML ${want}`);
    if (P[c][k].unk !== unkDay(k)) say(`${c} ${k}: ページの不明表示 ${P[c][k].unk} ≠ YAML ${unkDay(k)}`);
  }
  for (const k of dates) if (!(k in P[c])) say(`${c} ${k}: ページの範囲外に収集日`);
  if (pageAreas[c] !== (y.areas.length ? '対象地区: ' + y.areas.join('、') : '')) say(`${c}: ページの対象地区が YAML と違う`);
  if (!cityLinks.some((h) => h.replace(/\/$/, '').endsWith(`cal/${handle}/${slugs[c]}`))) say(`${c}: 自治体のページにリンクが無い`);
}
console.log(`${handle}: ${Object.keys(Y).length} コース × 日 = ${days} 日、YAML・ics・ページの不一致 ${bad}`);
