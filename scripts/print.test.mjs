// つなげた 1 年分の割り付け (assets/year-columns.mjs) と印刷用 PDF (assets/print-pdf.mjs) の検査。
// ページのボタンが使うものと同じ部品で PDF を組み、全部の日と品目が 1 回ずつ載ることを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { yearColumns, monthRows, dayGroups, patternText, monthsOf, isoOf } from '../assets/year-columns.mjs';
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

test('buildPdf: どちらの形も A4 1 枚で、日と品目がデータと一致し、マスと月名が重ならない', async () => {
  const env = await loadEnv(), { pdfLib } = env;
  const d = sample();
  const hit = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
  for (const flat of [false, true]) {
    const r = await buildPdf(d, env, flat);
    const doc = await pdfLib.PDFDocument.load(r.bytes);
    assert.equal(doc.getPageCount(), 1);
    assert.deepEqual(doc.getPage(0).getSize(), { width: 841.89, height: 595.28 });
    assert.deepEqual(r.geometry.map((c) => c.iso), datesOf(d.period));
    for (const c of r.geometry) assert.deepEqual([...c.cats].sort(), [...(d.days[c.iso] || [])].sort(), c.iso);
    r.geometry.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.x + a.w <= 841.89 && a.y + a.h <= 595.28, a.iso);
      assert.ok(!r.tags.some((t) => hit(a, t)), `${a.iso} と月名`);
      assert.ok(!r.geometry.slice(i + 1).some((b) => hit(a, b)), a.iso);
    });
    // 横一列の形だけが、1 か月を 1 行に置く
    assert.equal(new Set(r.geometry.map((c) => c.y)).size === 12, flat);
  }
});

test('monthRows: 1 か月が 1 行で、同じ列は同じ曜日になる', () => {
  for (const period of ['2026-04--2027-03', '2026-01--2027-03', '2027-10--2028-03']) {
    const { months, rows } = monthRows(period);
    assert.equal(rows.length, months.length);
    assert.deepEqual(rows.flat().filter(Boolean).map((c) => c.iso), datesOf(period));
    for (const row of rows) {
      assert.ok(row.length <= 37 && row.length === rows[0].length);
      row.forEach((c, k) => c && assert.equal(new Date(c.y, c.m - 1, c.d).getDay(), k % 7));
    }
  }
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

test('buildPdf: 2 種類の日は、どの札も日付の下に縦に並び、読める大きさになる (行が低くなる 15 か月でも)', async () => {
  for (const period of ['2026-04--2027-03', '2026-01--2027-03']) {
    const days = {};
    for (const iso of datesOf(period)) {
      const dow = new Date(iso + 'T00:00:00').getDay();
      if (dow === 2) days[iso] = ['burn', 'non'];
      if (dow === 5) days[iso] = ['burn', 'mix'];
    }
    const labels = Object.fromEntries([['burn', '可燃'], ['non', '燃やさない'], ['mix', 'びん缶ペット']].map(([k, s]) => [k, { label: s, short: s, color: '#5B9BB0' }]));
    const r = await buildPdf({ city: '見本市', course: '1', areas: [], period, days, labels }, await loadEnv());
    for (const c of r.geometry.filter((x) => x.groups.length === 2)) {
      assert.ok(c.chips.every((k) => k.y - c.y > 9 && k.size >= 5.6), `${period} ${c.iso} ${c.chips.map((k) => `${k.text} ${k.size}`)}`);
      assert.ok(c.chips[1].y >= c.chips[0].y + c.chips[0].h);
    }
  }
});

test('ページから読む部品が、全部同じ版の置き場から読まれる', () => {
  // 1 つでも抜けると、公開の直後にブラウザに残った古い部品と混ざる
  for (const page of ['calendar-page.html', 'city-page.html']) {
    const tags = [...readFileSync(new URL(page, import.meta.url), 'utf8').matchAll(/<(?:script|link rel="stylesheet") (?:src|href)="([^"]*)"([^>]*)>/g)];
    assert.equal(tags.length, 2, page);
    for (const [, ref, rest] of tags) {
      assert.ok(ref.startsWith('{{ASSETS}}/'), `${page}: ${ref}`);
      // 前のページが残っていて、前の版の置き場がもう無いときは、assets/ の同じ部品を読む
      assert.ok(rest.includes(` onerror="`) && rest.includes(ref.replace('{{ASSETS}}/', `'assets/`) + `'`), `${page}: ${ref} の読み直し`);
    }
  }
  // 部品どうしは相対パスだけで読む。サイトの根からの assets/ を使ってよいのは、置き場が消えていたときの 1 か所だけ
  for (const f of readdirSync(new URL('../assets/', import.meta.url)).filter((x) => /\.(m?js|css)$/.test(x))) {
    const fixed = asset(f).toString().replace(/^\s*\/\/.*$/gm, '').match(/['"`(]\/?assets\/[^'"`)]*/g) ?? [];
    assert.deepEqual(fixed, f === 'calendar.js' ? ['`assets/${name}'] : [], f);
  }
});
