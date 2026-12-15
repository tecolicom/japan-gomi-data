// 内子町: 生成した course YAML を、build と別の道で読んだ日程表と照合する。使い方: node verify.mjs [--mutate]
//
// 日程表と独立に日付を並べた公開資料は無い。ここでの照合はどれも「同じ PDF を別の道で読む」もので、独立照合ではない。
//  A: 資源ごみ・燃えないごみの表の日付を pdftotext (poppler、build の pdfplumber と別のエンジン) で読み直し、
//     生成 YAML を展開した日付と全数で比べる。
//  B: 生ごみ・燃えるごみの表 (曜日と収集しない日) を PDF を描画した画像から目で読み (PDF_SAMPLES)、
//     生成 YAML を展開した全 365 日と比べる。
//  --mutate: 生成 YAML を 1 か所ずつ書き換え、A か B が必ず落ちることを確かめる。
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { CACHE, PERIOD, YEAR, CENTERS, COURSES, DATE_ITEMS } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/ehime/uchiko-town/${PERIOD}`);
const run = promisify(execFile);
const dates = periodDates(PERIOD);
const RESOURCE = new Set(Object.values(DATE_ITEMS).flat());

// ── B の材料: 2026-12-15 に PDF を 70dpi で描画した画像から目で読んだ週の表 ──
// コースごとに [曜日, 収集しない日 (月/日)]。生ごみの無いコースは kitchen を書かない。
const D = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const PDF_SAMPLES = {
  'uchiko-1': { kitchen: ['火金', '1/2 5/5'], burnable: ['月', ''] },
  'uchiko-2': { kitchen: ['火金', '1/2 5/5'], burnable: ['木', '1/1 12/31'] }, // 表の（注）: 生ごみは区分A、燃えるごみは区分B
  'uchiko-3': { kitchen: ['水土', '1/3 8/15'], burnable: ['木', '1/1 12/31'] },
  'uchiko-4': { kitchen: ['水土', '1/3 8/15'], burnable: ['木', '1/1 12/31'] },
  'uchiko-5': { burnable: ['火', '5/5'] },
  'uchikohigashi-1': { kitchen: ['水土', '1/3 8/15'], burnable: ['木', '1/1 12/31'] },
  'uchikohigashi-2': { burnable: ['水土', '1/3 8/15'] },
  'uchikohigashi-3': { burnable: ['水土', '1/3 8/15'] },
  'uchikohigashi-4': { burnable: ['火', '5/5'] },
  'uchikohigashi-5': { burnable: ['水', ''] }, // 収集しない日の欄は斜線
  'uchikohigashi-6': { burnable: ['火金', '1/2 5/5'] },
  'oze-1': { burnable: ['火金', '1/2 5/5'] },
  'oze-2': { burnable: ['火金', '1/2 5/5'] },
  'oze-3': { burnable: ['木', '1/1 12/31'] },
  'oze-4': { burnable: ['金', '1/2'] },
  'oze-5': { burnable: ['水', ''] }, // 斜線
  'oze-6': { burnable: ['水', ''] }, // 斜線
  'oze-7': { burnable: ['土', '1/3 8/15'] },
  'ikazaki-1': { burnable: ['月木', '1/1 12/31'] },
  'ikazaki-2': { burnable: ['月', ''] }, // 山間部。斜線。表の（注）: 神南自治会（神南）は燃えるごみを山間部
  'ikazaki-3': { burnable: ['火金', '1/2 5/5'] },
  'ikazaki-4': { burnable: ['月', ''] }, // 斜線
  'oda-1': { burnable: ['月木', '1/1 12/31'] },
  'oda-2': { burnable: ['月木', '1/1 12/31'] },
  'oda-3': { burnable: ['火金', '1/2 5/5'] },
  'oda-4': { burnable: ['火金', '1/2 5/5'] },
};

function expectWeekly([days, skip]) {
  const wds = [...days].map((c) => D[c]);
  const skips = new Set(skip.split(' ').filter(Boolean).map((s) => {
    const [m, d] = s.split('/');
    return `${YEAR}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }));
  return new Set(dates.filter((d) => wds.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !skips.has(d)));
}

// ── A の材料: pdftotext -layout で資源の表の日付の行を読む ──
// 行から「第 n ○曜日」と ※ を除き、数字がちょうど 12 個ある行を日付の行とする (PDF の上から順)。
async function poppler(file) {
  const { stdout } = await run('pdftotext', ['-layout', join(CACHE, file), '-'], { maxBuffer: 1 << 24 });
  const rows = [];
  for (const line of stdout.normalize('NFKC').split('\n')) {
    const s = line.replace(/第\s*\d\s*.曜日/g, ' ').replace(/※/g, ' ');
    const nums = s.match(/\d+/g) ?? [];
    // 「1 月 2 月 …」の見出し行は「月」を含むので除く
    if (nums.length === 12 && !/月/.test(s)) rows.push(nums.map(Number));
  }
  return rows;
}

// コース → その管内で何番目の資源の表か (build の extract を使わず、sources の鍵の出現順で決める)
function tableIndex() {
  const idx = new Map();
  for (const c of CENTERS) {
    const keys = [];
    for (const co of COURSES.filter((x) => x.center === c.key)) if (!keys.includes(co.resource)) keys.push(co.resource);
    idx.set(c.key, keys);
  }
  return idx;
}

function loadDocs() {
  const docs = new Map();
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.yaml'))) {
    const y = YAML.parse(readFileSync(join(DIR, f), 'utf8'));
    docs.set(y.metadata.course, y);
  }
  return docs;
}

const ROWS = Object.entries(DATE_ITEMS); // 表の 4 行 (古紙・空き缶・びん等・燃えないごみ) の順

async function check(docs, quiet = false) {
  const res = { a: 0, aBad: [], b: 0, bBad: [] };
  const keys = tableIndex();
  const pop = new Map();
  for (const c of CENTERS) pop.set(c.key, await poppler(c.file));
  for (const co of COURSES) {
    const y = docs.get(co.id);
    if (!y) throw new Error(`${co.id} の YAML が無い`);
    const ex = expandRange(PERIOD, y.rules, y.overrides ?? [], y.unknown_periods ?? []);
    const got = (cat) => new Set(dates.filter((d) => (ex.get(d) ?? []).includes(cat)));
    // A
    const rows = pop.get(co.center);
    const ti = keys.get(co.center).indexOf(co.resource);
    // 表の順は PDF 上の順。sources の鍵の初出順が PDF の順と同じであることは表の数で確かめる
    if (rows.length !== keys.get(co.center).length * 4) throw new Error(`${co.center}: pdftotext の日付の行が ${rows.length} (表 ${keys.get(co.center).length} × 4 のはず)`);
    ROWS.forEach(([, cats], r) => {
      const want = new Set(rows[ti * 4 + r].map((day, m) => `${YEAR}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`));
      for (const cat of cats) {
        const g = got(cat);
        for (const d of new Set([...want, ...g])) {
          res.a++;
          if (want.has(d) !== g.has(d)) res.aBad.push(`${co.id} ${cat} ${d} 表 ${want.has(d)} / YAML ${g.has(d)}`);
        }
      }
    });
    // B
    const s = PDF_SAMPLES[co.id];
    if (!s) throw new Error(`${co.id} が PDF_SAMPLES に無い`);
    for (const cat of ['kitchen', 'burnable']) {
      const want = s[cat] ? expectWeekly(s[cat]) : new Set();
      const g = got(cat);
      for (const d of dates) {
        res.b++;
        if (want.has(d) !== g.has(d)) res.bBad.push(`${co.id} ${cat} ${d} 表 ${want.has(d)} / YAML ${g.has(d)}`);
      }
    }
    // 資源と週の品目以外が出ていないこと
    for (const d of dates) for (const c of ex.get(d) ?? []) {
      if (!RESOURCE.has(c) && c !== 'kitchen' && c !== 'burnable') res.aBad.push(`${co.id} ${d} 知らない品目 ${c}`);
    }
  }
  if (!quiet) {
    console.log(`A 資源の表 (pdftotext で読み直し): (日付, 品目) ${res.a} 枠で不一致 ${res.aBad.length}`);
    console.log(`B 週の表 (画像から目で読んだ PDF_SAMPLES): ${COURSES.length} コース × 2 品目 × ${dates.length} 日 = ${res.b} 枠で不一致 ${res.bBad.length}`);
    for (const x of [...res.aBad, ...res.bBad].slice(0, 20)) console.log('  ', x);
  }
  return res;
}

const docs = loadDocs();
const base = await check(docs);
if (base.aBad.length || base.bBad.length) process.exit(1);

if (process.argv.includes('--mutate')) {
  const clone = () => new Map([...docs].map(([k, v]) => [k, structuredClone(v)]));
  const rule = (y, cat) => y.rules.find((r) => r.category === cat);
  const MUTATIONS = [
    ['uchiko-1 生ごみ 金→木', (m) => { rule(m.get('uchiko-1'), 'kitchen').days = ['TU', 'TH']; }],
    ['uchiko-2 燃えるごみを区分A (月) にする', (m) => { rule(m.get('uchiko-2'), 'burnable').days = ['MO']; }],
    ['uchiko-5 に生ごみを足す', (m) => { m.get('uchiko-5').rules.push({ category: 'kitchen', pattern: 'weekly', days: ['TU', 'FR'] }); }],
    ['uchikohigashi-5 燃えるごみ 水→木', (m) => { rule(m.get('uchikohigashi-5'), 'burnable').days = ['TH']; }],
    ['oze-4 収集しない日 1/2 を外す', (m) => { const y = m.get('oze-4'); y.overrides = y.overrides.filter((o) => o.date !== '2026-01-02'); }],
    ['oze-7 8/15 の収集しない日を外す', (m) => { const y = m.get('oze-7'); y.overrides = y.overrides.filter((o) => !(o.date === '2026-08-15' && o.cancelled)); }],
    ['ikazaki-1 古紙 5/9 の振替を消す', (m) => { const y = m.get('ikazaki-1'); const r = rule(y, 'paper'); r.dates = r.dates.filter((d) => d !== '2026-05-09'); }],
    ['oda-4 古紙 第1木→第2木', (m) => { rule(m.get('oda-4'), 'paper').occurrences = [2]; }],
    ['oze-6 燃えないごみを消す', (m) => { const y = m.get('oze-6'); y.rules = y.rules.filter((r) => r.category !== 'non_burnable'); }],
    ['uchiko-3 びん等の日から布・古着 (cloth) を外す', (m) => { const y = m.get('uchiko-3'); y.rules = y.rules.filter((r) => r.category !== 'cloth'); y.overrides = y.overrides.filter((o) => o.category !== 'cloth'); }],
    ['uchikohigashi-4 1 月の振替を消す (第1木 1/8 の古紙)', (m) => { const y = m.get('uchikohigashi-4'); y.overrides = y.overrides.filter((o) => !(o.date === '2026-01-08' && o.category === 'paper')); }],
    ['oda-2 資源の日 (2026-06-17、第3水) に休止を足す', (m) => { m.get('oda-2').overrides.push({ date: '2026-06-17', cancelled: true }); }],
  ];
  console.log('改竄試験:');
  let missed = 0;
  for (const [name, f] of MUTATIONS) {
    const m = clone();
    const before = JSON.stringify([...m]);
    f(m);
    if (JSON.stringify([...m]) === before) throw new Error(`改竄が空振り: ${name}`);
    const r = await check(m, true);
    const hit = r.aBad.length + r.bBad.length;
    console.log(`   ${hit ? '検出' : '見逃し'}: ${name} (A ${r.aBad.length} / B ${r.bBad.length})`);
    if (!hit) missed++;
  }
  if (missed) process.exit(1);
}
