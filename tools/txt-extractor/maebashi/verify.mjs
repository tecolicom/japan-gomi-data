// 前橋市の照合。生成 course YAML を次と突き合わせる。
//
//  A. PDF 版カレンダー (r8shimoNN.pdf、pdf_grid.py) — 全 24 コース・収録期間の全日・全品目
//     テキスト版とは別に組まれたマス目で、日の数字と英語・日本語の品目名がテキスト層にある。
//     テキスト版の「可燃ごみは火曜日と金曜日 ※1日は除く」のような文ではなく、マスごとの印から日付が決まる。
//     **生成と共有しているもの**: 区分 → 語彙の対応 (資源ごみ = びん・缶・ペットボトル・危険/有害ごみ、
//     富士見地区のびんの日 = びん + 危険/有害ごみ)。対応の誤りはこの照合では見つからない。
//     テキスト版の 9月 (収録期間の外) も PDF 版の 9月と比べ、読み取りの照合だけに使う。
//  B. 町名の対応表 2 つ (51305.html と 51306.html) — 町名・番号・例外の番号の組
//  C. PDF 版の表紙の町名の欄 — area の町名 (丁目を除いた名前) がそのコースの表紙に書かれているか
//
// 使い方: node verify.mjs [--mutate]   (先に node fetch.mjs と build)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { periodDates } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { zen2han } from '../../_lib/jp.mjs';
import { HERE, CACHE, PERIOD, NUMBERS, PDF, TXT, RESOURCE, KIND2CATS } from './sources.mjs';
import { parseCalendarText, parseTownTable } from './parse.mjs';
import { expandTown } from './areas.mjs';

const DIR = join(HERE, '../../../municipalities/gunma/maebashi', PERIOD);
const pad = (n) => String(n).padStart(2, '0');
const loadDocs = () => new Map(readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => {
  const d = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  return [Number(d.metadata.course), d];
}));
const dates = periodDates(PERIOD);

// PDF のマス → 品目。英語と日本語の両方を見て、食い違えば止まる
function cellCats(no, c) {
  const { en, ja } = c;
  if (!en && !ja) return [];
  const want = {
    Burnable: [['可燃'], ['burnable']],
    'Plastic Packaging': [['プラ容器'], ['plastic']],
    'Non-Burnable': [['不燃'], ['non_burnable']],
    'Paper・Clothes': [['紙･衣類等'], ['paper_cloth']],
    'Recyclable・Paper・Clothes': [['資源･紙･衣類等'], [...RESOURCE, 'paper_cloth']],
    Recyclable: [['資源', 'びん', 'かん', 'ペット'], null],
  }[en];
  if (!want || !want[0].includes(ja)) throw new Error(`No.${no} ${c.month}/${c.day}: PDF のマスの品目名 "${en}" / "${ja}" を知らない`);
  if (want[1]) return want[1];
  return { 資源: RESOURCE, びん: ['glass_bottle', 'hazardous'], かん: ['beverage_can'], ペット: ['pet_bottle'] }[ja];
}

const py = findPython(['pdfplumber']);
const grids = new Map(NUMBERS.map((no) => [no, JSON.parse(execFileSync(py, [join(HERE, 'pdf_grid.py'), join(CACHE, PDF(no).file)], { encoding: 'utf8', maxBuffer: 1 << 24 }))]));

// PDF とテキスト版で食い違うことが分かっている日。テキスト版を生成に使い、食い違う日は unknown_periods にしている (meta.yaml)
export const KNOWN_DIFFS = [];

// ---- A. PDF 版 ----
function checkA(docs, { quiet = false } = {}) {
  let failed = 0, marks = 0;
  for (const no of NUMBERS) {
    const doc = docs.get(no);
    const expected = new Map(dates.map((d) => [d, []]));
    for (const c of grids.get(no).cells) {
      const y = c.month >= 9 ? 2026 : 2027;
      const d = `${y}-${pad(c.month)}-${pad(c.day)}`;
      if (!expected.has(d)) continue; // 9月は B' で見る
      const cats = cellCats(no, c);
      if (cats.length) marks++;
      expected.get(d).push(...cats);
    }
    const unknown = doc.unknown_periods ?? [];
    const diffs = diffRange(PERIOD, doc.rules, doc.overrides ?? [], expected, unknown);
    if (diffs.length) {
      failed++;
      if (!quiet) console.log(`A: No.${no}: ${diffs.length} 件不一致`, JSON.stringify(diffs.slice(0, 4)));
    }
  }
  return { failed, marks };
}

const docs = loadDocs();
if (docs.size !== NUMBERS.length) throw new Error(`course が ${docs.size} 本 (${NUMBERS.length} 本のはず)`);
const a = checkA(docs);
if (a.failed) throw new Error(`A: ${a.failed} コースで不一致`);
console.log(`A: PDF 版と全 ${NUMBERS.length} コース × ${dates.length} 日が一致 (収集の印のあるマス ${a.marks})`);

// A': 収録期間の外の 9月を、テキスト版と PDF 版で比べる (読み取りの照合)
let sepCells = 0;
for (const no of NUMBERS) {
  const cal = parseCalendarText(readFileSync(join(CACHE, TXT(no).file), 'utf8'), no);
  const sep = cal.months.find((m) => m.month === 9);
  const fromTxt = new Map();
  for (let day = 1; day <= 30; day++) {
    const wd = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(Date.UTC(2026, 8, day)).getUTCDay()];
    const cats = sep.burnable.includes(wd) && !sep.except.includes(day) ? ['burnable'] : [];
    for (const r of sep.rows) if (r.days.includes(day)) cats.push(...KIND2CATS[r.kind]);
    fromTxt.set(day, cats.sort().join(','));
  }
  for (const c of grids.get(no).cells.filter((x) => x.month === 9)) {
    const pdf = cellCats(no, c).slice().sort().join(',');
    if (pdf !== fromTxt.get(c.day)) throw new Error(`A': No.${no} 9/${c.day}: テキスト版 [${fromTxt.get(c.day)}] / PDF 版 [${pdf}]`);
    sepCells++;
  }
}
console.log(`A': 収録期間の外の 2026年9月も、テキスト版と PDF 版が ${sepCells} マスすべて一致`);

// ---- B. 町名の対応表 2 つ ----
const t1 = parseTownTable(readFileSync(join(CACHE, '51305.html'), 'utf8'), { withDistrict: true });
const t2 = parseTownTable(readFileSync(join(CACHE, '51306.html'), 'utf8'), { withDistrict: false });
const key = (r) => `${r.town.replace(/\s+/g, '')}|${r.main}|${r.exceptions.map((e) => e.no).join(',')}`;
// 2 つの表で食い違う行 (2026-12-15 取得)。どちらも生成には効かない (理由は meta.yaml)
export const KNOWN_TABLE_DIFFS = {
  only51305: ['大渡町1丁目|25|', '大渡町2丁目|25|', '六供町|9|', '六供町1丁目・4丁目|9|16'],
  only51306: ['大渡町1丁目・2丁目|25|', '六供町|9|16', '六供町1丁目・4丁目|9|'],
};
const k1 = new Set(t1.map(key)), k2 = new Set(t2.map(key));
const only1 = [...k1].filter((x) => !k2.has(x)).sort(), only2 = [...k2].filter((x) => !k1.has(x)).sort();
if (only1.join() !== KNOWN_TABLE_DIFFS.only51305.slice().sort().join() || only2.join() !== KNOWN_TABLE_DIFFS.only51306.slice().sort().join()) {
  throw new Error(`B: 表の食い違いが既知のものと違う\n  51305 のみ ${JSON.stringify(only1)}\n  51306 のみ ${JSON.stringify(only2)}`);
}
console.log(`B: 町名の対応表 ${t1.length} 行 / ${t2.length} 行。食い違いは既知の 2 件 (大渡町の行の分け方・六供町の例外の付け先) だけ`);

// ---- C. PDF 版の表紙の町名の欄 ----
const norm = (s) => zen2han(s).replace(/[\s、・〜～]/g, '');
let cHit = 0;
const cMiss = [];
for (const r of t1) {
  if (r.caption.startsWith('富士見町') || r.caption === '総社町総社の町名一覧') continue; // 表紙は自治会名で書く
  let base;
  try { base = expandTown(r.town)[0].base; } catch { base = r.town; }
  for (const [no, what] of [[r.main, r.town], ...r.exceptions.map((e) => [e.no, `${r.town} (${e.desc})`])]) {
    const h = norm(grids.get(no).towns);
    // 表紙は旧村の町を自治会名で書く (「粕川町一日市」→「一日市」、「上大屋町」→「上大屋」)
    const forms = [base, base.replace(/町$/, ''), base.replace(/^(粕川町|総社町)/, '')].map(norm);
    if (base === 'ぬで島町') forms.push('橳島町');
    if (forms.some((f) => f && h.includes(f))) cHit++;
    else if (what === r.town) throw new Error(`C: No.${no} の表紙に ${r.town} が無い`);
    else cMiss.push(`No.${no} ${what}`);
  }
}
console.log(`C: 町名の表の ${cHit + cMiss.length} 組 (町, 番号) のうち ${cHit} 組が PDF 版の表紙の町名の欄にある。` +
  `無い ${cMiss.length} 組はすべて「一部」の例外 (表紙は例外の地域を書かない):`);
for (const m of cMiss) console.log(`   ${m}`);

const N = NUMBERS.length * 6;
console.log(`確率的信頼度: A の独立項目 = ${NUMBERS.length} コース × 6 区分 = ${N} 行で不一致 0 → 95% で <${ruleOfThreePct(N)}/行`);

// ---- 改竄試験 ----
if (process.argv.includes('--mutate')) {
  const clone = () => new Map([...loadDocs()].map(([k, v]) => [k, structuredClone(v)]));
  const cases = [
    ['No.1 可燃の 2 つ目の曜日 金→木', (m) => { const r = m.get(1).rules.find((x) => x.category === 'burnable'); r.days = ['TU', 'TH']; }],
    ['No.5 プラ容器の日を 1 日消す', (m) => { m.get(5).rules.find((x) => x.category === 'plastic').dates.splice(3, 1); }],
    ['No.11 不燃の日を 1 日足す (2026-10-31)', (m) => { m.get(11).rules.find((x) => x.category === 'non_burnable').dates.push('2026-10-31'); }],
    ['No.2 資源の 1 品目 (hazardous) を消す', (m) => { const d = m.get(2); d.rules = d.rules.filter((x) => x.category !== 'hazardous'); }],
    ['No.23 かんの日を 1 日ずらす', (m) => { const r = m.get(23).rules.find((x) => x.category === 'beverage_can'); r.dates[0] = r.dates[0].replace(/-(\d\d)$/, (_, d) => `-${pad(Number(d) + 1)}`); }],
    ['No.25 紙・衣類等を消す', (m) => { const d = m.get(25); d.rules = d.rules.filter((x) => x.category !== 'paper_cloth'); }],
    ['No.1 元日の休みを消す', (m) => { m.get(1).overrides = []; }],
    ['No.6 平日 (2026-11-05) に休みを足す', (m) => { m.get(6).overrides.push({ date: '2026-11-05', cancelled: true }); }],
    ['No.18 2/11 の休みを消す', (m) => { m.get(18).overrides = m.get(18).overrides.filter((o) => o.date !== '2027-02-11'); }],
  ];
  let detected = 0;
  for (const [name, mut] of cases) {
    const m = clone();
    const before = JSON.stringify([...m.values()]);
    mut(m);
    if (JSON.stringify([...m.values()]) === before) throw new Error(`改竄が空振り: ${name}`);
    const r = checkA(m, { quiet: true });
    console.log(`  改竄 ${name}: ${r.failed ? `A で検出 (${r.failed} コース)` : '検出されない'}`);
    if (r.failed) detected++;
  }
  console.log(`改竄試験: ${cases.length} 通り中 ${detected} 通りを検出`);
  if (detected !== cases.length) throw new Error('改竄試験: 検出できないものがある');
}
