// つなげた 1 年分の割り付け (assets/year-columns.mjs) と印刷用 PDF (assets/print-pdf.mjs) の検査。
// ページのボタンが使うものと同じ部品で PDF を組み、全部の日と品目が 1 回ずつ載ることを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { yearColumns, dayGroups, patternText, monthsOf, isoOf } from '../assets/year-columns.mjs';
import { buildPdf } from '../assets/print-pdf.mjs';

const asset = (p) => readFileSync(new URL(`../assets/${p}`, import.meta.url));
const datesOf = (period) => monthsOf(period).flatMap(({ y, m }) =>
  Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => isoOf(y, m, i + 1)));

for (const [period, ncol] of [['2026-04--2027-03', 4], ['2026-01--2026-12', 4], ['2025-12--2026-12', 4],
  ['2026-01--2027-03', 4], ['2026-10--2027-03', 2], ['2026-04--2026-05', 1]]) {
  test(`yearColumns ${period}: 全部の日が 1 回ずつ、正しい曜日の列に並ぶ`, () => {
    const cols = yearColumns(period);
    assert.equal(cols.length, ncol);
    assert.deepEqual(cols.flatMap((c) => c.rows.flat()).filter(Boolean).map((c) => c.iso), datesOf(period));
    for (const c of cols) for (const row of c.rows) row.forEach((x, k) => {
      if (x) assert.equal(new Date(x.y, x.m - 1, x.d).getDay(), k);
    });
  });
}

// 1 日に 3 種類が重なる日、休み、不明区間のある 1 コース
function sample() {
  const period = '2026-04--2027-03', days = {};
  for (const iso of datesOf(period)) {
    const d = new Date(iso + 'T00:00:00'), nth = Math.ceil(d.getDate() / 7), cats = [];
    if (iso >= '2027-01-01' && iso <= '2027-01-05') continue;
    if (d.getDay() === 1 || d.getDay() === 4) cats.push('burnable');
    if (d.getDay() === 1 && nth === 2) cats.push('glass_bottle', 'beverage_can', 'paper');
    if (d.getDay() === 1 && nth !== 4) cats.push('plastic');
    if (cats.length) days[iso] = cats;
  }
  const label = (s) => ({ label: `${s}ごみ`, short: s, color: '#5B9BB0' });
  return { city: '見本市', course: '1', course_name_ja: '東地区', areas: ['東一丁目', '𠮷野'], period, days,
    labels: { burnable: label('燃やす'), plastic: label('プラ'), glass_bottle: label('びん'), beverage_can: label('缶'), paper: label('古紙') },
    groups: [{ label: '資源物', members: ['glass_bottle', 'beverage_can', 'paper'] }],
    closed: ['2027-01-01'], unknown: [{ from: '2027-01-04', to: '2027-01-05', reason: '' }], source_url: 'https://example.jp/a.pdf' };
}

test('dayGroups: 同じ日に出す品目をまとめ、自治体の括り名を使う', () => {
  assert.deepEqual(dayGroups(sample()).map((g) => g.short), ['燃やす', 'プラ', '資源物']);
});

test('patternText: 規則を読み取り、例外の有無を分ける', () => {
  const d = sample(), by = Object.fromEntries(dayGroups(d).map((g) => [g.short, patternText(g.days, d.period, d.unknown)]));
  assert.equal(by['燃やす'].when, '毎週 月・木曜');
  assert.equal(by['プラ'].when, '第1・2・3・5月曜');
  assert.deepEqual(by['資源物'], { when: '第2月曜', exact: true });
  assert.equal(patternText(['2026-04-01', '2026-06-13', '2026-09-22'], d.period).when, null);
});

async function loadEnv() {
  const env = {}; // fontkit は UMD なので、読み込み先を渡して取り出す
  new Function('self', 'module', 'exports', 'define', asset('vendor/fontkit.umd.min.js').toString()).call(env, env);
  return { pdfLib: await import('../assets/vendor/pdf-lib.esm.min.js'), fontkit: env.fontkit,
    fontBytes: asset('fonts/BIZUDPGothic-Regular-subset.ttf'), pageUrl: 'https://example.jp/cal/', today: '2026-12-26' };
}

test('buildPdf: A4 1 枚で、日と品目がデータと一致し、マスと月名が重ならない', async () => {
  const env = await loadEnv(), { pdfLib } = env;
  const d = sample();
  const r = await buildPdf(d, env);
  const doc = await pdfLib.PDFDocument.load(r.bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.deepEqual(doc.getPage(0).getSize(), { width: 841.89, height: 595.28 });
  assert.deepEqual(r.geometry.map((c) => c.iso), datesOf(d.period));
  for (const c of r.geometry) assert.deepEqual([...c.cats].sort(), [...(d.days[c.iso] || [])].sort(), c.iso);
  const hit = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
  r.geometry.forEach((a, i) => {
    assert.ok(a.x >= 0 && a.x + a.w <= 841.89 && a.y + a.h <= 595.28, a.iso);
    assert.ok(!r.tags.some((t) => hit(a, t)), `${a.iso} と月名`);
    assert.ok(!r.geometry.slice(i + 1).some((b) => hit(a, b)), a.iso);
  });
});

test('buildPdf: 1 日に 5 種類が重なっても、札が読める大きさで重ならず、縮めた名前が別の組と紛れない', async () => {
  const period = '2026-04--2027-03', days = {};
  for (const iso of datesOf(period)) {
    const dt = new Date(iso + 'T00:00:00'), nth = Math.ceil(dt.getDate() / 7);
    if (dt.getDay() === 5) days[iso] = ['burn', 'pet', 'haz', ...[['plastic', 'paper', 'can'], ['plastic', 'paper', 'glass'],
      ['paper', 'can', 'non'], ['plastic', 'glass', 'cloth'], ['plastic', 'can']][nth - 1]];
  }
  const names = { burn: '燃やす', pet: 'ペット', haz: '有害', plastic: '容プラ', paper: '古紙', can: '缶', glass: 'びん', non: '燃やさない', cloth: '古布' };
  const labels = Object.fromEntries(Object.entries(names).map(([k, s]) => [k, { label: s, short: s, color: '#5B9BB0' }]));
  const r = await buildPdf({ city: '見本市', course: '1', areas: [], period, days, labels }, await loadEnv());
  assert.ok(r.minSize >= 5, `最小の字 ${r.minSize}`);
  const owner = new Map();
  for (const c of r.geometry) {
    assert.equal(c.chips.length, c.groups.length, c.iso);
    c.chips.forEach((k, i) => {
      assert.ok(k.x >= c.x && k.y >= c.y && k.x + k.w <= c.x + c.w + 0.01 && k.y + k.h <= c.y + c.h + 0.01, `${c.iso} 札がマスの外`);
      assert.ok(!c.chips.slice(i + 1).some((o) => k.x < o.x + o.w && o.x < k.x + k.w && k.y < o.y + o.h && o.y < k.y + k.h), `${c.iso} 札どうし`);
      assert.equal(owner.get(k.text) ?? k.group, k.group, k.text);
      owner.set(k.text, k.group);
    });
  }
});

test('ページから読む部品が、全部同じ版 (?v=) で読まれる', async () => {
  // 1 つでも抜けると、公開の直後にブラウザに残った古い部品と混ざる
  for (const page of ['calendar-page.html', 'city-page.html']) {
    const refs = readFileSync(new URL(page, import.meta.url), 'utf8').match(/(?:src|href)="assets\/[^"]*"/g);
    assert.ok(refs.length >= 2 && refs.every((r) => r.endsWith('?v={{V}}"')), `${page}: ${refs}`);
  }
  const own = readdirSync(new URL('../assets/', import.meta.url)).filter((f) => /\.m?js$/.test(f));
  for (const f of own) {
    const src = asset(f).toString().replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, /(?:\bfrom|\bimport)\s*\(?\s*['"`]\.{0,2}\//, `${f}: 版を付けずに部品を読んでいる`);
    assert.doesNotMatch(src, /['"`](?:\.\/)?assets\//, `${f}: 版を付けずに assets/ を指している`);
  }
  // 版を付けて読んだ部品が、その先の部品にも同じ版を渡す
  const seen = [], { registerHooks } = await import('node:module');
  if (!registerHooks) return; // Node 22.15 より前には無い
  const hooks = registerHooks({ resolve: (s, c, next) => { const r = next(s, c); if (r.url.includes('/assets/')) seen.push(r.url.split('/').pop()); return r; } });
  try { await import('../assets/print-pdf.mjs?v=test'); } finally { hooks.deregister(); }
  assert.deepEqual(seen, ['print-pdf.mjs?v=test', 'year-columns.mjs?v=test']);
});
