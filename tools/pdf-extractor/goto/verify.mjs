// 五島市の照合。日付レベルの独立照合ソース (別組版のカレンダー・テキスト版・CSV) は公開されていない。
// 生成 course YAML を次と突き合わせる。
//
//  A. PDF_SAMPLES — 地区別 PDF を画像にして目で読んだ値 (2026-12-15)。5 コース × 1 か月の全日 155 日。
//     テキスト層の座標 (extract.py) を通らない道で、マスの割り付け (月・行・列) と品目名の読み取りを確かめる。
//     **生成と共有しているもの**: 一次ソースの PDF そのもの・品目名 → 語彙の対応 (目で読んだ名前を CODE で語彙にする。
//     対応の考え方は sources.mjs の LABELS と同じ)。
//  B. extract.py の出力 (品目名) と生成 YAML の全日照合 — 15 コース × 365 日。
//     **生成と共有しているもの**: extract.py と LABELS の全部。build の後に YAML が書き換わっていないこと、
//     規則化 (classifyRules) と overrides の組み立てが表を失っていないことだけを確かめる。読み取りの誤りは見つけられない。
//  C. 改竄試験 — 生成 YAML の欄ごと・一次ソースの読み取り結果を書き換え、A / B / build の検査が落ちることを確かめる。
//
// 使い方: node verify.mjs   (先に node fetch.mjs と build)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { periodDates } from '../../_lib/schedule.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, PDF_FILES } from './sources.mjs';
import { cellCats } from './parse.mjs';

const DIR = join(HERE, '../../../municipalities/nagasaki/goto', PERIOD);
const pad = (n) => String(n).padStart(2, '0');
const load = () => new Map(readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => {
  const d = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  return [Number(d.metadata.course), d];
}));
const docs = load();
if (docs.size !== PDF_FILES.length) throw new Error(`course が ${docs.size} 本 (${PDF_FILES.length} 本のはず)`);
const dates = periodDates(PERIOD);

// ---- A. 目で読んだ値 ----
// 目で読んだ品目名の略号。B=燃やすごみ N=燃やせないごみ H=有害ごみ M=金属製品 R1=かん、びん、ペットボトル
// P=発泡スチロール製品 G=古紙類、古布類 NH=燃やせないごみ・有害ごみ HM=有害ごみ・金属製品
// R234=資源ごみ2・3・4 ALL=分別をしたすべてのごみ
const CODE = {
  B: ['burnable'], N: ['non_burnable'], H: ['hazardous'], M: ['metal'],
  R1: ['beverage_can', 'glass_bottle', 'pet_bottle'], P: ['plastic'], G: ['paper_cloth'],
  NH: ['non_burnable', 'hazardous'], HM: ['hazardous', 'metal'], R234: ['plastic', 'paper_cloth', 'metal'],
  ALL: ['burnable', 'non_burnable', 'hazardous', 'metal', 'beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper_cloth'],
};
// [course, 'YYYY-MM', {日: '略号 略号'}]。書いていない日は「印が無い」(目で確かめた)。
// 選び方: 年末年始 (12月・1月)・2 日を 1 マスに入れた月 (1月の 24/31、8月の 1/8)・
// 1 区分の帯を左右に分けたマス (椛島・嵯峨島)・「分別をしたすべてのごみ」の地区・月 5 回目の曜日がある月。
export const PDF_SAMPLES = [
  [4, '2026-12', { 3: 'B', 4: 'R234', 7: 'B', 9: 'NH R1', 10: 'B', 14: 'B', 17: 'B', 18: 'R234', 21: 'B', 23: 'NH R1', 24: 'B', 28: 'B' }],
  [12, '2027-01', { 4: 'B N', 6: 'P G', 7: 'B N', 11: 'B N', 13: 'R1 M', 14: 'B N', 18: 'B N', 20: 'P G', 21: 'B N', 25: 'B N', 27: 'R1 HM', 28: 'B N' }],
  [15, '2026-08', { 3: 'B', 4: 'H M', 5: 'R1', 6: 'B', 10: 'B', 11: 'N', 12: 'P G', 13: 'B', 17: 'B', 19: 'R1', 20: 'B', 24: 'B', 26: 'P G', 27: 'B', 31: 'B' }],
  [5, '2026-12', { 7: 'ALL', 14: 'ALL', 21: 'ALL', 28: 'ALL' }],
  [1, '2027-01', { 4: 'B', 6: 'H M', 7: 'B', 8: 'P', 11: 'B', 13: 'R1', 14: 'B', 15: 'G', 18: 'B', 20: 'H M', 21: 'B', 22: 'N', 25: 'B', 27: 'R1', 28: 'B' }],
];
function checkA(ds) {
  let days = 0;
  const bad = [];
  for (const [cid, ym, marks] of PDF_SAMPLES) {
    const expected = new Map();
    for (const d of dates.filter((x) => x.startsWith(ym))) {
      days++;
      const m = marks[Number(d.slice(8))];
      if (m) expected.set(d, m.split(' ').flatMap((c) => { if (!CODE[c]) throw new Error(`略号 ${c}`); return CODE[c]; }));
    }
    for (const k of Object.keys(marks)) if (!dates.includes(`${ym}-${pad(k)}`)) throw new Error(`${ym}-${k} は無い日`);
    const doc = ds.get(cid);
    const diffs = diffRange(`${ym}--${ym}`, doc.rules, doc.overrides ?? [], expected, []);
    if (diffs.length) bad.push(`course-${cid} ${ym}: ${JSON.stringify(diffs.slice(0, 3))}`);
  }
  return { days, bad };
}

// ---- B. 抽出と生成 YAML の全日照合 ----
const py = findPython(['pdfplumber']);
const extracted = new Map(PDF_FILES.map((f) => [Number(f.slice(0, 2)),
  JSON.parse(execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, `${f}.pdf`)], { encoding: 'utf8', maxBuffer: 1 << 26 })).days]));
function checkB(ds) {
  const bad = [];
  for (const [cid, days] of extracted) {
    const expected = new Map();
    for (const d of dates) { const c = cellCats(d, days[d]); if (c.length) expected.set(d, c); }
    const doc = ds.get(cid);
    const diffs = diffRange(PERIOD, doc.rules, doc.overrides ?? [], expected, []);
    if (diffs.length) bad.push(`course-${cid}: ${diffs.length} 日 ${JSON.stringify(diffs.slice(0, 2))}`);
  }
  return bad;
}

const a = checkA(docs);
if (a.bad.length) throw new Error(`A 不一致:\n${a.bad.join('\n')}`);
const rows = PDF_SAMPLES.length;
console.log(`A: 目で読んだ ${rows} コース月 ${a.days} 日が生成データと一致`);
const b = checkB(docs);
if (b.length) throw new Error(`B 不一致:\n${b.join('\n')}`);
console.log(`B: 抽出 (品目名) と生成 YAML が ${extracted.size} コース × ${dates.length} 日で一致`);

// ---- C. 改竄試験 ----
const rule = (doc, cat, pat) => {
  const r = doc.rules.find((x) => x.category === cat && (!pat || x.pattern === pat));
  if (!r) throw new Error(`改竄の対象 ${cat} が無い`);
  return r;
};
const MUTATIONS = [
  ['1 燃やすごみの 2 つ目の曜日 木→金', (ds) => { const r = rule(ds.get(1), 'burnable'); r.days = r.days.map((x) => (x === 'TH' ? 'FR' : x)); }],
  ['12 燃やせないごみを消す', (ds) => { const d = ds.get(12); d.rules = d.rules.filter((r) => r.category !== 'non_burnable'); }],
  ['4 金属製品 (資源ごみ2・3・4 の 1 品目) 第1・3→第2・4', (ds) => { rule(ds.get(4), 'metal').occurrences = [2, 4]; }],
  ['15 有害ごみ 第1→第2', (ds) => { rule(ds.get(15), 'hazardous').occurrences = [2]; }],
  ['5 びん (分別をしたすべての 1 品目) から 12/14 を消す', (ds) => { const r = rule(ds.get(5), 'glass_bottle'); r.dates = r.dates.filter((x) => String(x).slice(0, 10) !== '2026-12-14'); }],
  ['1 元日の休止 (cancelled) を消す', (ds) => { const d = ds.get(1); d.overrides = d.overrides.filter((o) => String(o.date).slice(0, 10) !== '2027-01-01'); }],
  ['4 平日 12/9 に休止を足す', (ds) => { ds.get(4).overrides.push({ date: '2026-12-09', cancelled: true }); }],
  ['12 火曜 1/12 に発泡スチロールを足す', (ds) => { const d = ds.get(12); d.overrides = [...(d.overrides ?? []), { date: '2027-01-12', category: 'plastic' }]; }],
  ['9 かん (資源ごみ1 の 1 品目) 第1・3→第1', (ds) => { rule(ds.get(9), 'beverage_can').occurrences = [1]; }],
];
let detected = 0;
for (const [name, fn] of MUTATIONS) {
  const ds = load();
  const before = JSON.stringify([...ds]);
  fn(ds);
  if (JSON.stringify([...ds]) === before) throw new Error(`改竄が空振り: ${name}`);
  const hitA = checkA(ds).bad.length > 0, hitB = checkB(ds).length > 0;
  console.log(`  改竄 ${name}: A ${hitA ? '検出' : '-'} / B ${hitB ? '検出' : '-'}`);
  if (hitA || hitB) detected++;
}
// 一次ソースの読み取り結果を書き換えると build の品目名×塗り色の突き合わせが止めること
const SRC = [
  ['品目名を別の区分に (1 の 4/6 燃やすごみ→燃やせないごみ)', (x) => { x[1]['2026-04-06'].labels = ['燃やせないごみ']; }],
  ['塗りを 1 枚消す (12 の 1/4)', (x) => { x[12]['2027-01-04'].fills.pop(); }],
  ['品目名を消す (15 の 8/11)', (x) => { x[15]['2026-08-11'].labels = []; }],
  ['未知の品目名 (4 の 12/4)', (x) => { x[4]['2026-12-04'].labels = ['資源ごみ2・3']; }],
];
for (const [name, fn] of SRC) {
  const x = Object.fromEntries([...extracted].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
  const before = JSON.stringify(x);
  fn(x);
  if (JSON.stringify(x) === before) throw new Error(`改竄が空振り: ${name}`);
  let threw = false;
  for (const [, days] of Object.entries(x)) for (const d of dates) { try { cellCats(d, days[d]); } catch { threw = true; } }
  console.log(`  一次ソース側 ${name}: ${threw ? 'build が止まる' : '-'}`);
  if (threw) detected++;
}
const total = MUTATIONS.length + SRC.length;
if (detected !== total) throw new Error(`改竄 ${total} 通りのうち ${total - detected} 通りが検出されない`);
console.log(`C: 改竄 ${total} 通りすべて検出`);
// N は日数ではなく「コース × 区分 (目で読んだ品目名)」の数で数える (同じ規則の日どうしは相関する)
const patterns = new Set(PDF_SAMPLES.flatMap(([cid, , marks]) => Object.values(marks).flatMap((m) => m.split(' ').map((c) => `${cid}:${c}`)))).size;
console.log(`確率的信頼度 (A): 目で読んだ ${a.days} 日・コース×区分 ${patterns} 組でゼロ不一致 → 95% 信頼で <${ruleOfThreePct(patterns)}/組`);
