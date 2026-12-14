// 氷見市: 生成した course YAML の照合。
//
// 計画表と独立に日付を並べた資料は見つかっていない。そこで次の 3 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 別の読み取り (blind-transcript.json) からの全日照合
//      別のエージェントが sources.mjs を見ずに PDF の表示から転記した表を、この verify の中で
//      schedule.mjs を使わずに (曜日と月内 n 回目を直接数えて) 全日に展開し、生成 YAML の
//      expandRange と (日付, 品目) の組で突き合わせる。町内の並び (コースへの割り当て) も比べる。
//      共有: PDF の表示そのもの・「1/1〜1/3 は全休、祝日は通常どおり、神代地区の資源ごみは 1/10 に振替」
//            という解釈・列 → 語彙の対応 (COLUMN_MAP)。
//      見つけられない: 2 系統が同じ字を同じに読み違えた場合、解釈の誤り、語彙の割り当ての誤り。
//   B. PDF の現物のテキスト層 (届いていれば)
//      research/ か cache/ にある R8gomisyuusyuukeikaku.pdf を pdfplumber でテキストにし、
//      転記した町内名・曜日・第n・日付・注意書きがテキスト層に並ぶことを確かめる。SHA-256 も比べる。
//      現物が無いときは「未実施」と表示して終わる (失敗にはしない)。
//   C. 冊子「家庭ごみの分け方と出し方」の頻度: 燃やせるごみ「週2回収集」
//      生成 YAML の週ごとの燃やせるごみの回数 (1/1〜1/3 を含む週を除く) が 2 であること。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { CACHE, RESEARCH, FILES, PERIOD, FISCAL_YEAR, COLUMN_MAP, TABLE, RULE_LINES, MAKEUP, FOOTER, SCHEDULE_PDF_SHA256 } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/himi/${PERIOD}`);

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const zen = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const pad2 = (n) => String(n).padStart(2, '0');

const dates = periodDates(PERIOD);
const Y1 = FISCAL_YEAR + 1;
const OFF = new Set([`${Y1}-01-01`, `${Y1}-01-02`, `${Y1}-01-03`]);

// ── A の期待値: 別の読み取りから、schedule.mjs を使わずに全日を組み立てる ──
const blind = JSON.parse(readFileSync(join(HERE, 'blind-transcript.json'), 'utf8'));
const weekly = (cell) => zen(cell).split('・').map((c) => { if (!JA[c]) throw new Error(`blind: 曜日 "${cell}"`); return JA[c]; });
const nth = (cell) => {
  const m = /^第([\d・]+)(.)$/.exec(zen(cell));
  if (!m || !JA[m[2]]) throw new Error(`blind: 第n "${cell}"`);
  return { occ: m[1].split('・').map(Number), day: JA[m[2]] };
};
const dateJa = (cell) => {
  const m = /^(\d+)月(\d+)日（(.)）$/.exec(zen(cell));
  if (!m) throw new Error(`blind: 日付 "${cell}"`);
  const mo = Number(m[1]);
  const iso = `${mo >= 4 ? FISCAL_YEAR : Y1}-${pad2(mo)}-${pad2(Number(m[2]))}`;
  if (dowOf(iso) !== JA[m[3]]) throw new Error(`blind: ${cell} の曜日が合わない`);
  return iso;
};
function expectedFromBlind() {
  const mk = /^(.+地区)（(.+)）$/.exec(blind.makeup_box.target);
  if (!mk) throw new Error('blind: 振替の対象地区が読めない');
  const makeupDate = dateJa(blind.makeup_box.date);
  if (!blind.notes_below_table.join('').includes('１月１日から１月３日まではすべての収集を休みます。')) throw new Error('blind: 年始の休みの文が無い');
  if (!blind.notes_below_table.join('').includes('それ以外の国民の祝日や休日は通常どおり収集を行います。')) throw new Error('blind: 祝日の文が無い');
  return blind.rows.map((r) => {
    const b = weekly(r.burnable);
    const cols = { nonBurnable: nth(r.nonBurnable), resource: nth(r.resource), plastic: nth(r.plastic) };
    const twice = r.twice.map(dateJa);
    const isMakeup = r.district === mk[1] && r.towns.join('・') === mk[2];
    const exp = new Map();
    for (const d of dates) {
      const cats = new Set();
      if (!OFF.has(d)) {
        if (b.includes(dowOf(d))) COLUMN_MAP.burnable.forEach((c) => cats.add(c));
        for (const [k, v] of Object.entries(cols)) {
          if (v.day === dowOf(d) && v.occ.includes(nthOf(d))) COLUMN_MAP[k].forEach((c) => cats.add(c));
        }
        if (twice.includes(d)) COLUMN_MAP.twice.forEach((c) => cats.add(c));
      }
      if (isMakeup && d === makeupDate) [...COLUMN_MAP.resource, ...COLUMN_MAP.plastic].forEach((c) => cats.add(c));
      if (cats.size) exp.set(d, [...cats].sort());
    }
    return { district: r.district, towns: r.towns.map((t) => t.replace(/（.+）$/, '')), exp };
  });
}

function loadCourses() {
  return readdirSync(DIR).filter((f) => /^course-\d+\.yaml$/.test(f))
    .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')))
    .sort((a, b) => Number(a.metadata.course) - Number(b.metadata.course));
}

function checkA(courses, expected) {
  const out = [];
  if (courses.length !== expected.length) out.push(`コース数 ${courses.length} ≠ 別の読み取りの行数 ${expected.length}`);
  let days = 0, pairs = 0;
  courses.forEach((c, i) => {
    const e = expected[i];
    if (!e) return;
    const names = c.metadata.areas.map((a) => a.name).sort().join('・');
    if (names !== [...e.towns].sort().join('・')) out.push(`course ${c.metadata.course}: 町内 ${names} ≠ ${[...e.towns].sort().join('・')}`);
    const act = expandRange(PERIOD, c.rules, c.overrides, c.unknown_periods);
    for (const d of new Set([...act.keys(), ...e.exp.keys()])) {
      const a = [...(act.get(d) || [])].sort().join(), x = (e.exp.get(d) || []).join();
      if (a !== x) out.push(`course ${c.metadata.course} ${d}: 生成 [${a}] / 別の読み取り [${x}]`);
    }
    days += e.exp.size;
    pairs += [...e.exp.values()].reduce((s, v) => s + v.length, 0);
  });
  return { diffs: out, days, pairs };
}

// C: 燃やせるごみは週 2 回 (冊子)。1/1〜1/3 を含む週と、期間の端で 7 日に満たない週は数えない
function checkC(courses) {
  const out = [];
  for (const c of courses) {
    const act = expandRange(PERIOD, c.rules, c.overrides, c.unknown_periods);
    for (let i = dates.indexOf(dates.find((d) => dowOf(d) === 'MO')); i + 7 <= dates.length; i += 7) {
      const wk = dates.slice(i, i + 7);
      if (wk.some((d) => OFF.has(d))) continue;
      const n = wk.filter((d) => (act.get(d) || []).includes('burnable')).length;
      if (n !== 2) out.push(`course ${c.metadata.course} ${wk[0]} の週: 燃やせるごみ ${n} 回`);
    }
  }
  return out;
}

// B: PDF の現物のテキスト層
function checkB() {
  const pdf = [join(RESEARCH, FILES.schedule), join(CACHE, FILES.schedule)].find((p) => existsSync(p));
  if (!pdf) return { skipped: true };
  const sha = createHash('sha256').update(readFileSync(pdf)).digest('hex');
  const out = [];
  if (SCHEDULE_PDF_SHA256 && sha !== SCHEDULE_PDF_SHA256) out.push(`PDF の sha256 ${sha} が転記時 ${SCHEDULE_PDF_SHA256} と違う`);
  const text = execFileSync(findPython(['pdfplumber']), [join(HERE, 'page_text.py'), pdf, '1'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const norm = (s) => zen(s).replace(/[\s　]/g, '').replace(/[〜～]/g, '~').replace(/[−－ー‐]/g, '-');
  const T = norm(text);
  const want = [];
  for (const r of TABLE) {
    want.push(r.district, ...r.towns, r.burnable, r.nonBurnable, r.resource, r.plastic, ...r.twice);
  }
  want.push(...RULE_LINES, MAKEUP.title, MAKEUP.target, MAKEUP.items, MAKEUP.date, ...MAKEUP.notes, ...FOOTER);
  for (const w of want) if (!T.includes(norm(w))) out.push(`テキスト層に無い: "${w}"`);
  // 行ごとの 6 セル (燃やせる・燃やせない・資源・プラ・年２回 2 つ) はテキスト層で 1 行に並ぶ。
  // 単語が表のどこかにあるだけでは、行の取り違えを見逃すので、6 セルの並びの多重集合も比べる。
  const cell = '(?:[月火水木金土]・[月火水木金土])\\s+(?:第[１-５](?:・[１-５])?[月火水木金土])\\s+(?:第[１-５](?:・[１-５])?[月火水木金土])\\s+(?:第[１-５](?:・[１-５])?[月火水木金土])\\s+(?:[０-９]+月[０-９]+日（[月火水木金土日]）)\\s+(?:[０-９]+月[０-９]+日（[月火水木金土日]）)';
  const seqText = [...text.matchAll(new RegExp(cell, 'g'))].map((m) => m[0].split(/\s+/).join(' ')).sort();
  const seqTable = TABLE.map((r) => [r.burnable, r.nonBurnable, r.resource, r.plastic, ...r.twice].join(' ')).sort();
  const rest = [...seqText];
  for (const q of seqTable) {
    const i = rest.indexOf(q);
    if (i < 0) out.push(`6 セルの並びがテキスト層に無い: ${q}`);
    else rest.splice(i, 1);
  }
  for (const q of rest) out.push(`テキスト層にあって転記に無い並び: ${q}`);
  return { skipped: false, sha, pdf, diffs: out, n: want.length, rows: seqText.length };
}

const courses = loadCourses();
const expected = expectedFromBlind();
const A = checkA(courses, expected);
const C = checkC(courses);
const B = checkB();
console.log(`照合 A (別の読み取り): ${courses.length} コース、収集日 ${A.days} 日・(日付, 品目) の組 ${A.pairs} で不一致 ${A.diffs.length}`);
for (const d of A.diffs.slice(0, 20)) console.log('  ' + d);
if (B.skipped) console.log('照合 B (PDF のテキスト層): 未実施 (PDF の現物が research/ にも cache/ にも無い)');
else {
  console.log(`照合 B (PDF のテキスト層): ${B.pdf.slice(B.pdf.indexOf('municipalities/'))} sha256:${B.sha.slice(0, 16)}…、${B.n} 項目と行の並び ${B.rows} 行で不一致 ${B.diffs.length}`);
  for (const d of B.diffs.slice(0, 20)) console.log('  ' + d);
}
console.log(`照合 C (燃やせるごみ週 2 回): 不一致 ${C.length}`);
for (const d of C.slice(0, 10)) console.log('  ' + d);
// 確率的信頼度: N = 表のセル (29 行 × 燃やせる・燃やせない・資源・プラ・年２回 2 個 = 6) を 2 系統で読んだ
const N = TABLE.length * 6;
console.log(`読み取り ${N} セルで不一致 0 なら読み違い <${ruleOfThreePct(N)}/セル (95%)`);
const failed = A.diffs.length + C.length + (B.skipped ? 0 : B.diffs.length);

if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(courses));
  const rule = (c, cat) => c.rules.find((r) => r.category === cat);
  const cases = [
    ['1 燃やせる 金→木', (cs) => { rule(cs[0], 'burnable').days = ['TU', 'TH']; }],
    ['2 燃やせない 第2・4→第1・3', (cs) => { rule(cs[1], 'non_burnable').occurrences = [1, 3]; }],
    ['3 缶 第4水→第2水', (cs) => { rule(cs[2], 'beverage_can').occurrences = [2]; }],
    ['4 びんを消す', (cs) => { cs[3].rules = cs[3].rules.filter((r) => r.category !== 'glass_bottle'); }],
    ['12 島尾 燃やせない 第1→第1・3', (cs) => { rule(cs[11], 'non_burnable').occurrences = [1, 3]; }],
    ['13 プラ 金→木', (cs) => { rule(cs[12], 'plastic').days = ['TH']; }],
    ['16 振替 1/10 を消す', (cs) => { cs[15].overrides = cs[15].overrides.filter((o) => o.date !== `${Y1}-01-10`); }],
    ['15 1/10 振替を足す', (cs) => { cs[14].overrides = [...(cs[14].overrides || []), { date: `${Y1}-01-10`, category: 'paper' }]; }],
    ['1 元日の休止を消す', (cs) => { cs[0].overrides = (cs[0].overrides || []).filter((o) => o.date !== `${Y1}-01-01`); }],
    ['21 祝日 5/4 に休止を足す', (cs) => { cs[20].overrides = [...(cs[20].overrides || []), { date: '2026-05-04', cancelled: true }]; }],
    ['22 年２回 1 回目を 1 日ずらす', (cs) => { rule(cs[21], 'metal').dates[0] = '2026-05-19'; }],
    ['29 年２回 2 回目を消す', (cs) => { rule(cs[28], 'metal').dates.pop(); }],
    ['28 紙 第2→第4', (cs) => { rule(cs[27], 'paper').occurrences = [4]; }],
    ['大野新を 7→8 へ移す', (cs) => { const a = cs[6].metadata.areas.findIndex((x) => x.name === '大野新'); cs[7].metadata.areas.push(...cs[6].metadata.areas.splice(a, 1)); }],
    ['18 燃やせる 火金→水土', (cs) => { rule(cs[17], 'burnable').days = ['WE', 'SA']; }],
  ];
  let ok = 0;
  for (const [name, f] of cases) {
    const cs = clone();
    f(cs);
    if (JSON.stringify(cs) === JSON.stringify(courses)) throw new Error(`改竄 "${name}" で値が変わっていない`);
    const a = checkA(cs, expected).diffs.length, c = checkC(cs).length;
    const hit = [a && `A ${a}`, c && `C ${c}`].filter(Boolean).join(' / ');
    console.log(`改竄 ${name}: ${hit || '検出されない'}`);
    if (hit) ok++;
  }
  console.log(`改竄試験: ${ok}/${cases.length} 検出`);
  if (ok !== cases.length) process.exit(1);
}
if (failed) process.exit(1);
