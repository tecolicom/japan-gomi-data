// 射水市: 生成した course YAML の照合。
//
// 市は PDF と別に日付を並べた資料を公開していない。そこで PDF を画像にして目で読んだ書き起こし
// (pdf-samples.json) と、次の 3 つで突き合わせる。build は PDF の文字・図形を座標で読んでいて、
// 画像は見ていない。
//
//   A. 曜日の見出し (全 49 コース)
//      表の全行の「第n ○曜日」と分類の絵文字、燃えるごみの囲みの曜日を目で読み、生成 YAML の rules
//      (品目 × 曜日 × 月内 n 回目、燃えるごみは毎週) と突き合わせる。build は rules を実日付から導く。
//      共有: 行 → コースの対応 (sources.mjs)。見つけられない: 規則どおりでない日 (overrides) の誤り。
//   B. 燃えるごみの囲み (燃えるごみの曜日が分かる 45 コース)
//      囲みの「祝日・休日も収集します」「年末は 12月28日(月) まで」「年始は 1月4日(月) から」(火・金 は 29日・5日) から
//      1 年分の燃えるごみの日を作り、生成 YAML の展開と全日で突き合わせる。
//      共有: コース → 囲みの側 (月・木 / 火・金) の対応。見つけられない: 燃えるごみ以外の誤り。
//   C. 目視の見本 (PDF ごとに 1 か月、14 か月)
//      見本の月の全行の日付 (桃色の振替日を含む) と絵文字を、生成 YAML の燃えるごみ以外の展開と日ごとに突き合わせる。
//      共有: 行 → コースの対応。見つけられない: 見本にしていない月の読み違い。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, OUTDIR, PERIOD, COURSES } from './sources.mjs';

const DIR = join(OUTDIR, PERIOD);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DOW_JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const SIDE = { moth: ['MO', 'TH'], tufr: ['TU', 'FR'] }; // 囲みの見出し「月・木曜」「火・金曜」
const ICON = { 燃: 'non_burnable', プラ: 'plastic', 缶: 'beverage_can', びん: 'glass_bottle', ペット: 'pet_bottle', 紙: 'paper' };
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const dates = periodDates(PERIOD);

const docs = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort()
  .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
const samples = JSON.parse(readFileSync(join(HERE, 'pdf-samples.json'), 'utf8'));

const courseOf = (id) => {
  const c = COURSES.find((x) => x.id === id);
  if (!c) throw new Error(`知らないコース ${id}`);
  return c;
};
// 見本の行 (行番号 → [曜日, n, 品目[], 日付])
const rowsOf = (pdf) => {
  const t = samples.tables[pdf];
  if (!t) throw new Error(`pdf-samples: ${pdf} の表が無い`);
  const out = new Map();
  for (const [i, label, icons, date] of t.rows) {
    const m = /^第(\d)([日月火水木金土])$/.exec(label);
    if (!m) throw new Error(`pdf-samples: 見出し ${label}`);
    const cats = icons.split(/\s+/).map((x) => {
      if (!ICON[x]) throw new Error(`pdf-samples: 絵文字 ${x}`);
      return ICON[x];
    });
    out.set(i, { dow: DOW_JA[m[2]], n: Number(m[1]), cats, date });
  }
  return out;
};

// ── A. 曜日の見出し ──
function checkA(ds) {
  let bad = 0;
  for (const doc of ds) {
    const c = courseOf(doc.metadata.course);
    const want = new Set();
    if (c.burn) {
      if (!samples.boxes[c.pdf]?.[c.burn]) throw new Error(`pdf-samples: ${c.pdf} に ${c.burn} の囲みが無い`);
      for (const d of SIDE[c.burn]) want.add(`burnable ${d} w`);
    }
    const rows = rowsOf(c.pdf);
    for (const i of c.rows) {
      const r = rows.get(i);
      if (!r) throw new Error(`pdf-samples: ${c.pdf} の行 ${i} が無い`);
      for (const x of r.cats) want.add(`${x} ${r.dow} ${r.n}`);
    }
    const got = new Set();
    for (const r of doc.rules) {
      if (r.pattern === 'weekly') for (const d of r.days) got.add(`${r.category} ${d} w`);
      else if (r.pattern === 'monthly_nth') for (const d of r.days) for (const n of r.occurrences) got.add(`${r.category} ${d} ${n}`);
      else got.add(`${r.category} ${r.pattern}`);
    }
    const a = [...want].sort().join('|'), b = [...got].sort().join('|');
    if (a !== b) {
      bad++;
      if (!ds.quiet) console.log(`  A ${doc.metadata.course}: 見出し [${a}] / YAML [${b}]`);
    }
  }
  return bad;
}

// ── B. 燃えるごみの囲み ──
function checkB(ds) {
  let bad = 0, n = 0;
  for (const doc of ds) {
    const c = courseOf(doc.metadata.course);
    if (!c.burn) continue;
    n++;
    const [last, first] = samples.boxes[c.pdf][c.burn];
    const exp = expandRange(PERIOD, doc.rules, doc.overrides || [], []);
    for (const d of dates) {
      const want = SIDE[c.burn].includes(dowOf(d)) && !(d > last && d < first);
      const got = (exp.get(d) || []).includes('burnable');
      if (want !== got) {
        bad++;
        if (!ds.quiet) console.log(`  B ${doc.metadata.course} ${d}: 囲み ${want ? 'あり' : 'なし'} / YAML ${got ? 'あり' : 'なし'}`);
      }
    }
  }
  return { bad, n };
}

// ── C. 目視の見本 ──
function checkC(ds) {
  let bad = 0, cells = 0;
  for (const doc of ds) {
    const c = courseOf(doc.metadata.course);
    if (!c.rows.length) continue;
    const { month } = samples.tables[c.pdf];
    const rows = rowsOf(c.pdf);
    const exp = expandRange(PERIOD, doc.rules, doc.overrides || [], []);
    const want = new Map(); // 日付 → 品目
    for (const i of c.rows) {
      const r = rows.get(i);
      if (!want.has(r.date)) want.set(r.date, new Set());
      for (const x of r.cats) want.get(r.date).add(x);
    }
    // 見本の月の全日と、月の外に移った日 (その日は見本の行の品目だけを見る)
    const days = dates.filter((d) => d.startsWith(month));
    for (const d of want.keys()) if (!d.startsWith(month)) days.push(d);
    for (const d of days) {
      const keep = d.startsWith(month) ? () => true : (x) => want.get(d).has(x);
      const w = [...(want.get(d) || [])].sort().join();
      const g = (exp.get(d) || []).filter((x) => x !== 'burnable' && keep(x)).sort().join();
      cells++;
      if (w !== g) {
        bad++;
        if (!ds.quiet) console.log(`  C ${doc.metadata.course} ${d}: 目視 [${w}] / YAML [${g}]`);
      }
    }
  }
  return { bad, cells };
}

function check(ds) {
  const a = checkA(ds), b = checkB(ds), c = checkC(ds);
  return { A: a, B: b.bad, C: c.bad, nB: b.n, cells: c.cells };
}

if (docs.length !== COURSES.length) throw new Error(`YAML ${docs.length} 本 / COURSES ${COURSES.length}`);
const r = check(docs);
const months = Object.keys(samples.tables).length;
console.log(`A 曜日の見出し: ${docs.length} コース中 不一致 ${r.A}`);
console.log(`B 燃えるごみの囲み: ${r.nB} コース × ${dates.length} 日中 不一致 ${r.B}`);
console.log(`C 目視の見本: ${months} か月・${r.cells} 日 (コース × 日) 中 不一致 ${r.C}`);
if (r.A || r.B || r.C) process.exit(1);
console.log(`OK: 目視の見本 ${months} か月 (14 本すべて) ゼロ不一致 → 95% 信頼で月ごとの読み違い <${ruleOfThreePct(months)}`);

// ── 改竄試験 ──
if (process.argv.includes('--mutate')) {
  const clone = () => { const c = JSON.parse(JSON.stringify(docs)); c.quiet = true; return c; };
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat) => doc.rules.find((x) => x.category === cat);
  const dropOv = (doc, date, cat) => { doc.overrides = doc.overrides.filter((o) => !(o.date === date && (cat === undefined || o.category === cat))); };
  const mutations = [
    ['新湊 1 (月・木) 燃えるごみの木→水', (ds) => { rule(by(ds, 'shinminato-1-moth'), 'burnable').days[1] = 'WE'; }],
    ['大門 南部 燃えるごみの元日の休みを消す', (ds) => { dropOv(by(ds, 'daimon-south'), '2027-01-01'); }],
    ['下地区 燃えるごみの金曜を消す', (ds) => { rule(by(ds, 'shimo'), 'burnable').days.pop(); }],
    ['新湊 2 (火・金) 9/22→9/25 の振替を消す', (ds) => { dropOv(by(ds, 'shinminato-2-tufr'), '2026-09-25'); dropOv(by(ds, 'shinminato-2-tufr'), '2026-09-22'); }],
    ['放生津① 中町・二の丸自治会 プラ 5/6→5/8 の振替を消す', (ds) => { dropOv(by(ds, 'hojyozu-2-x'), '2026-05-08'); dropOv(by(ds, 'hojyozu-2-x'), '2026-05-06'); }],
    ['片口 燃えないごみの第n 2・4→2', (ds) => { rule(by(ds, 'kataguchi'), 'non_burnable').occurrences = [2]; }],
    ['三ケ 燃えないごみの曜日 月→火', (ds) => { rule(by(ds, 'sanga'), 'non_burnable').days = ['TU']; }],
    ['大門 北部 紙を消す', (ds) => { const d = by(ds, 'daimon-north'); d.rules = d.rules.filter((x) => x.category !== 'paper'); }],
    ['太閤山 ペットボトルとびんを入れ替える', (ds) => { const d = by(ds, 'taikoyama'); rule(d, 'pet_bottle').category = 'glass_bottle_x'; rule(d, 'glass_bottle').category = 'pet_bottle'; rule(d, 'glass_bottle_x').category = 'glass_bottle'; }],
    ['大島② 資源回収 1/10 (振替) を消す', (ds) => { for (const id of ['oshima2-a-moth', 'oshima2-a-tufr', 'oshima2-b-moth', 'oshima2-b-tufr']) { dropOv(by(ds, id), '2027-01-10'); dropOv(by(ds, id), '2027-01-03'); } }],
    ['放生津② 中央町 プラの第n 1〜4→1・3', (ds) => { rule(by(ds, 'hojyozu2-chuomachi'), 'plastic').occurrences = [1, 3]; }],
    ['戸破 若葉町など 燃えないごみの 1/8 に休みを足す', (ds) => { by(ds, 'hibari-wakabamachi').overrides.push({ date: '2027-01-08', cancelled: true }); }],
    ['庄西町・本江 2/12 のプラを 2/11 に戻す', (ds) => { const d = by(ds, 'shoseimachi-hongo'); for (const o of d.overrides) if (o.date === '2027-02-12') o.date = '2027-02-11'; d.overrides = d.overrides.filter((o) => !(o.date === '2027-02-11' && o.category === null)); }],
    ['黒河・池多 第4水 9/30 (振替) の缶を消す', (ds) => { dropOv(by(ds, 'kurokawa-ikeda'), '2026-09-30', 'beverage_can'); }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    const plain = JSON.parse(JSON.stringify(ds));
    if (JSON.stringify(plain) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    const m = check(ds);
    const hit = ['A', 'B', 'C'].filter((k) => m[k]).map((k) => `${k}:${m[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
