// 魚津市: 生成した course YAML の照合。
//
// 地区別カレンダーと独立に日付を並べた資料は見つかっていない。そこで次の 3 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 別の読み取り (blind-transcript.json) との全日照合 (経田地区・松倉地区（山手4地区）)
//      別のエージェントが、テキスト層も生成側の結果も見ずに、PDF を画像にして目で転記した表
//      (日付 → カレンダーの表示) を語彙に直し、生成 YAML の expandRange と (日付, 品目) で突き合わせる。
//      共有: PDF の現物・カレンダーの表示 → 語彙の対応 (LABEL2CATS)。
//      見つけられない: 2 系統が同じに読み違えた場合、語彙の割り当ての誤り、ほかの 9 地区の誤り (B で見る)。
//   B. セルの塗り色 (10 地区、大菅沼を除く)
//      地区別カレンダーの品目のセルは凡例の色で塗られている (可燃 = ピンク、ビニ・プラ = だいだい、…)。
//      塗りは文字とは別の描画命令なので、extract.py が日付のセルに入る塗りの色を集め、凡例の色 → 表示名 → 語彙に直して
//      全日を突き合わせる。
//      共有: 日付の数字の位置から組んだセルの枠 (extract.py)・語彙の対応。
//      見つけられない: 日付の数字の読み違い (A と暦の曜日の検査で見る)、色と文字が両方とも同じに誤っている印刷。
//   C. 山手 4 地区の凡例の規則 (可燃 毎週水曜日・ビニ・プラ 毎月第３火曜日・金物・粗大 毎月第２火曜日、
//      祝日の扱い「5/3～5 12/31～1/3を除き、収集します」「振替えて収集します」「翌週に収集します」)
//      を verify の中で全日に展開し、生成 YAML との違いが下の EXPLAINED と一致することを確かめる。
//      共有: なし (凡例の文は印刷どおりにここへ書いた)。
//      見つけられない: 山手 4 地区以外の誤り。
//   D. 大菅沼: 片貝地区のコースと、もやせるごみ (水曜日だけ)・ビニ・プラ (第3金曜日だけ) 以外が一致すること。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、改竄が検出されることを確かめる
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { PERIOD, FISCAL_YEAR, CALENDARS, LABEL2CATS, pdfPath } from './sources.mjs';


const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/uozu/${PERIOD}`);
const MUTATE = process.argv.includes('--mutate');

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const pad2 = (n) => String(n).padStart(2, '0');
const dates = periodDates(PERIOD);

const course = (n) => yamlParse(readFileSync(join(DIR, `course-${n}.yaml`), 'utf8'));
const courses = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), course(i + 1)]));
const catsOf = (labels) => {
  const s = new Set();
  for (const l of labels) if (LABEL2CATS[l]) LABEL2CATS[l].forEach((c) => s.add(c));
  return s;
};

// ── 期待値を作る ──
// A
const blind = JSON.parse(readFileSync(join(HERE, 'blind-transcript.json'), 'utf8'));
const KNOWN_BLIND = new Set([...Object.keys(LABEL2CATS), '注意①', '収集しません', '収集しない', '休']);
const expectA = {};
for (const [file, days] of Object.entries(blind)) {
  const m = new Map();
  for (const [iso, labels] of Object.entries(days)) {
    for (const l of labels) if (!KNOWN_BLIND.has(l)) throw new Error(`blind ${file} ${iso}: 表示 ${l}`);
    const s = catsOf(labels);
    if (s.size) m.set(iso, [...s]);
  }
  expectA[file] = m;
}
// B
const py = findPython(['pdfplumber']);
const files = CALENDARS.filter((c) => c.file !== '078314.pdf');
const ex = JSON.parse(execFileSync(py, ['-I', join(HERE, 'extract.py'), ...files.map(pdfPath)], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const expectB = {};
for (const e of ex) {
  const m = new Map();
  for (const c of e.cells) {
    const iso = `${c.month >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1}-${pad2(c.month)}-${pad2(c.day)}`;
    const s = catsOf(c.fills);
    if (s.size) m.set(iso, [...s]);
  }
  expectB[e.file] = m;
}
// C: 山手 4 地区の凡例 (印刷どおり)
// 凡例 (印刷どおり):
//   可燃 毎週水曜日 / 祝日の欄「5/3～5 12/31～1/3を除き、収集します。」
//   ビニ・プラ 毎月第３火曜日 / 「振替えて収集します。」
//   金物・粗大 毎月第２火曜日 / 「翌週に収集します。」
// 祝日の振替・翌週の日付は凡例に書かれていないので、ここでは展開しない (違いは EXPLAINED で説明する)
function expectC() {
  const off = new Set(['2026-05-03', '2026-05-04', '2026-05-05', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  const m = new Map();
  const add = (d, cs) => m.set(d, [...(m.get(d) ?? []), ...cs]);
  for (const d of dates) {
    if (dowOf(d) === 'WE' && !off.has(d)) add(d, ['burnable']);
    if (dowOf(d) === 'TU' && nthOf(d) === 3) add(d, ['non_burnable']);
    if (dowOf(d) === 'TU' && nthOf(d) === 2) add(d, ['metal', 'oversized', 'spray_can']);
  }
  return m;
}
// 凡例の規則とカレンダーの日付の違いとして説明がつくもの (カレンダーが優先。凡例に「詳しくはカレンダーをご覧下さい」)
//  5/6 (水・振替休日): カレンダーは「収集しない」。凡例の除外は 5/3～5 だけ
//  8/11 (火・山の日、第2火): 金物・粗大は翌週 8/18 へ。8/18 (第3火) のビニ・プラは振替で 8/25 へ
//  12/30 (水): カレンダーの 12/30 のセルは空 (品目名も塗りも無い。別の読み取りも空)。凡例の除外は 12/31～1/3 だけ
const EXPLAINED = [
  '2026-05-06 -burnable',
  '2026-12-30 -burnable',
  '2026-08-11 -metal -oversized -spray_can',
  '2026-08-18 +metal +oversized +spray_can -non_burnable',
  '2026-08-25 +non_burnable',
].sort();

// ── 照合 ──
const fmt = (ds) => ds.map((d) => `${d.date} ${[...d.extra.map((c) => `+${c}`), ...d.missing.map((c) => `-${c}`)].sort().join(' ')}`);
const norm = (line) => { const [d, ...t] = line.split(' '); return `${d} ${t.sort().join(' ')}`; };
function run(cs) {
  const get = (file) => { const x = Object.values(cs).filter((c) => c.metadata.source.source_url.endsWith(file) && !c.metadata.course_name_ja.includes('大菅沼')); return x[0]; };
  const res = { A: [], B: [], C: [], D: [] };
  for (const [file, exp] of Object.entries(expectA)) {
    const c = get(file);
    res.A.push(...diffRange(PERIOD, c.rules, c.overrides ?? [], exp).map((d) => ({ file, ...d })));
  }
  for (const [file, exp] of Object.entries(expectB)) {
    const c = get(file);
    res.B.push(...diffRange(PERIOD, c.rules, c.overrides ?? [], exp).map((d) => ({ file, ...d })));
  }
  {
    const c = get('078314.pdf');
    const got = fmt(diffRange(PERIOD, c.rules, c.overrides ?? [], expectC()));
    const want = EXPLAINED.map(norm);
    res.C.push(...got.filter((g) => !want.includes(g)), ...want.filter((e) => !got.includes(e)).map((e) => `(説明の違いが出ない) ${e}`));
  }
  {
    const k = get('078281.pdf');
    const o = Object.values(cs).find((c) => c.metadata.course_name_ja.includes('大菅沼'));
    const ek = expandRange(PERIOD, k.rules, k.overrides ?? []), eo = expandRange(PERIOD, o.rules, o.overrides ?? []);
    for (const d of dates) {
      const want = new Set(ek.get(d) ?? []);
      if (dowOf(d) !== 'WE') want.delete('burnable');
      if (!(dowOf(d) === 'FR' && nthOf(d) === 3)) want.delete('non_burnable');
      const a = [...want].sort().join(), b = [...(eo.get(d) ?? [])].sort().join();
      if (a !== b) res.D.push(`${d}: 片貝から [${a}] / 大菅沼 [${b}]`);
    }
  }
  return res;
}

const res = run(courses);
const pairs = (m) => [...m.values()].reduce((n, v) => n + v.length, 0);
const nA = Object.values(expectA).reduce((n, m) => n + m.size, 0);
const nB = Object.values(expectB).reduce((n, m) => n + m.size, 0);
console.log(`A 別の読み取り (経田・山手4地区): 収集日 ${nA} 日・(日付, 品目) ${Object.values(expectA).reduce((n, m) => n + pairs(m), 0)} 組 → 不一致 ${res.A.length}`);
console.log(`B セルの塗り色 (10 地区): 収集日 ${nB} 日・(日付, 品目) ${Object.values(expectB).reduce((n, m) => n + pairs(m), 0)} 組 → 不一致 ${res.B.length}`);
console.log(`C 山手4地区の凡例の規則: 説明済みの違い ${EXPLAINED.length} 日、それ以外の不一致 ${res.C.length}`);
console.log(`D 大菅沼と片貝: 不一致 ${res.D.length}`);
for (const k of ['A', 'B', 'C', 'D']) for (const d of res[k].slice(0, 10)) console.log(`  ${k}: ${typeof d === 'string' ? d : `${d.file} ${d.date} -${d.missing.join(',')} +${d.extra.join(',')}`}`);
const fail = Object.values(res).some((r) => r.length);
// rule of three の N: 地区 × 月 × 品目の表示 (1 つの読み違いで壊れる最小単位を、品目のセルの並び 1 か月分とみなす)
console.log(`確率的信頼度: B の独立項目 N = 10 地区 × 12 か月 × 5 表示 = 600 → 不一致 0 なら誤り率 < ${ruleOfThreePct(600)} (95%)`);

if (MUTATE) {
  const clone = () => JSON.parse(JSON.stringify(courses));
  const muts = [
    ['大町・村木の可燃を月木 → 火金', (c) => { c['1'].rules.find((r) => r.category === 'burnable').days = ['TU', 'FR']; }],
    ['下中島・上中島のビニ・プラから第5 を落とす', (c) => { c['2'].rules.find((r) => r.category === 'non_burnable').occurrences = [1, 3, 4]; }],
    ['松倉の金物を第2 → 第4', (c) => { c['3'].rules.find((r) => r.category === 'metal').occurrences = [4]; }],
    ['山手4地区の 5/6 の休止を消す', (c) => { c['4'].overrides = c['4'].overrides.filter((o) => String(o.date).slice(0, 10) !== '2026-05-06'); }],
    ['上野方のびんを消す', (c) => { c['5'].rules = c['5'].rules.filter((r) => r.category !== 'glass_bottle'); }],
    ['本江の容器・資源 (土) を第2 → 第1', (c) => { c['6'].rules.filter((r) => r.category === 'plastic' && r.days[0] === 'SA').forEach((r) => { r.occurrences = [1]; }); }],
    ['片貝の振替を消す', (c) => { c['7'].overrides = c['7'].overrides.filter((o) => !o.category); }],
    ['大菅沼のビニ・プラを第1・3 金に', (c) => { c['8'].rules.find((r) => r.category === 'non_burnable').occurrences = [1, 3]; }],
    ['加積の年末 12/31 の休止を消す', (c) => { c['9'].overrides = c['9'].overrides.filter((o) => String(o.date).slice(0, 10) !== '2026-12-31'); }],
    ['道下の祝日に休止を足す', (c) => { c['10'].overrides.push({ date: '2026-11-03', cancelled: true }); }],
    ['経田の振替日を 1 日ずらす', (c) => { const o = c['11'].overrides.find((x) => x.category && Number(String(x.date).slice(8, 10)) < 28); const s = String(o.date); o.date = `${s.slice(0, 8)}${pad2(Number(s.slice(8, 10)) + 1)}`; }],
    ['天神・西布施の紙製容器包装の週をずらす', (c) => { c['12'].rules.filter((r) => r.category === 'paper').forEach((r) => { r.occurrences = r.occurrences.map((o) => (o % 5) + 1); }); }],
  ];
  let ok = 0;
  for (const [name, f] of muts) {
    const c = clone(); f(c);
    if (JSON.stringify(c) === JSON.stringify(courses)) throw new Error(`改竄 ${name}: 値が変わっていない`);
    const r = run(c);
    const hit = Object.entries(r).filter(([, v]) => v.length).map(([k, v]) => `${k}:${v.length}`);
    console.log(`  改竄 ${name} → ${hit.length ? hit.join(' ') : '検出されない'}`);
    if (hit.length) ok++;
  }
  console.log(`改竄試験: ${ok}/${muts.length} 検出`);
  if (ok !== muts.length) process.exitCode = 1;
}
if (fail) { console.error('照合に不一致がある'); process.exitCode = 1; }
