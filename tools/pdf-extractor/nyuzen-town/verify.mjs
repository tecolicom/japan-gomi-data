// 入善町: 生成した course YAML の照合。
//
// 地区別カレンダーと独立に日付を並べた資料は見つかっていない。そこで次の 3 つで確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 見出しの文の規則 (「燃やせるごみ……… 火・木・土曜日」など) を verify の中で全日に展開し、
//      生成 YAML との違いが「祝日・「休」・月の下の注記・METAL_MOVES・5/6 のリサイクルの日」だけであること。
//      共有: calendar.py の文字の読み取り (見出し・注記・祝日名・印)。
//      見つけられない: 絵の読み違い (B・C で見る)。
//   B. 別の道具での読み直し (render_check.py)
//      poppler (pdftotext -bbox と pdftoppm) でページを画像にし、マスの画素の色を数えて絵を読む。
//      calendar.py (pdfplumber・図形の命令の塗り色と大きさ) とは道具も読み方も別。9 通りの全マスを生成 YAML と突き合わせる。
//      共有: PDF の現物・絵 → 語彙の対応 (ICON2CATS)。
//      見つけられない: 2 系統が同じに読み違えた場合、語彙の割り当ての誤り。
//   C. 目で読んだ表 (visual-samples.json、3 地区 × 1 か月)
//      共有: PDF の現物・語彙の対応。見つけられない: 見本に入っていない月の誤り (B で見る)。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、改竄が検出されることを確かめる
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { PERIOD, DISTRICTS, ICON2CATS, METAL_MOVES, pdfPath } from './sources.mjs';
import { groupDistricts, parseHeader, parseNotes } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/nyuzen-town/${PERIOD}`);
const MUTATE = process.argv.includes('--mutate');

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const dates = periodDates(PERIOD);
const RECYCLE = ICON2CATS.recycle;

const groups = groupDistricts();
const loadCourses = () => groups.map((_, i) => yamlParse(readFileSync(join(DIR, `course-${i + 1}.yaml`), 'utf8')));
const py = findPython(['pdfplumber', 'PIL']);
const pdfs = groups.map((g) => pdfPath(g.districts[0]));

// ── 期待値 ──
// A: 見出しの規則を自前で展開 (schedule.mjs は使わない)
const cals = pdfs.map((p) => JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), p], { encoding: 'utf8', maxBuffer: 1 << 26 })));
const expectA = cals.map((cal, i) => {
  const file = groups[i].districts[0].file;
  const h = parseHeader(cal.header_text, file);
  const notes = parseNotes(cal.notes, file);
  const out = new Map();
  for (const d of dates) {
    const s = new Set();
    const w = dowOf(d), n = nthOf(d);
    if (h.burnable.includes(w)) s.add('burnable');
    if (w === h.metal.day && n === h.metal.nth) ICON2CATS.non_burnable_metal.forEach((c) => s.add(c)); else if (w === h.vinyl) s.add('non_burnable');
    if (w === 'WE' && n === h.recycleNth) RECYCLE.forEach((c) => s.add(c));
    // 祝日は収集しない。ただし 5/6 (振替休日) のリサイクルの日は入善地区A・B のカレンダーに絵がある (説明済みの例外)
    if (cal.holidays[d]) for (const c of [...s]) if (!(d === '2026-05-06' && RECYCLE.includes(c))) s.delete(c);
    if ((cal.marks[d] ?? []).includes('休')) s.clear();
    for (const x of notes.filter((y) => y.date === d)) {
      if (x.kind === 'vinyl') s.add('non_burnable');
      if (x.kind === 'no_burnable') s.delete('burnable');
      if (x.kind === 'recycle') RECYCLE.forEach((c) => s.add(c));
    }
    for (const m of METAL_MOVES.filter((y) => y.files.includes(file))) {
      if (m.to === d) { s.delete('non_burnable'); ICON2CATS.non_burnable_metal.forEach((c) => s.add(c)); }
    }
    if (s.size) out.set(d, s);
  }
  return out;
});
// B: poppler で読み直し
const rc = JSON.parse(execFileSync(py, ['-I', join(HERE, 'render_check.py'), ...pdfs], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const toCats = (names) => new Set(names.flatMap((n) => ICON2CATS[n] ?? (() => { throw new Error(`知らない区分 ${n}`); })()));
const expectB = groups.map((g) => new Map(Object.entries(rc[g.districts[0].file]).map(([d, ns]) => [d, toCats(ns)])));
// C: 目で読んだ表
const vs = JSON.parse(readFileSync(join(HERE, 'visual-samples.json'), 'utf8')).samples;
const LETTER = { B: 'burnable', V: 'non_burnable_vinyl', M: 'non_burnable_metal', R: 'recycle' };

function compare(courses, report) {
  let bad = 0;
  const log = (s) => { bad++; if (report && bad <= 20) console.log('  ' + s); };
  const stat = { A: [0, 0], B: [0, 0], C: [0, 0] }; // [日数, (日付, 品目) の組]
  courses.forEach((doc, i) => {
    const got = expandRange(PERIOD, doc.rules, doc.overrides ?? [], doc.unknown_periods);
    const name = doc.metadata.course_name_ja;
    for (const [k, exp] of [['A', expectA[i]], ['B', expectB[i]]]) {
      for (const d of dates) {
        const e = [...(exp.get(d) ?? [])].sort().join(), g = [...(got.get(d) ?? [])].sort().join();
        if (e !== g) log(`${k} ${name} ${d}: 期待 [${e}] / YAML [${g}]`);
        if (e) { stat[k][0]++; stat[k][1] += exp.get(d).size; }
      }
    }
    for (const s of vs.filter((x) => groups[i].districts.some((d) => d.file === x.file))) {
      const [y, m] = s.month.split('-');
      const [a, b] = s.days.split('-').map(Number);
      for (let day = a; day <= b; day++) {
        const d = `${y}-${m}-${String(day).padStart(2, '0')}`;
        const e = [...toCats([...(s.read[day] ?? '')].map((c) => LETTER[c]))].sort().join();
        const g = [...(got.get(d) ?? [])].sort().join();
        if (e !== g) log(`C ${name} ${d}: 目で読んだ [${e}] / YAML [${g}]`);
        if (e) { stat.C[0]++; stat.C[1] += e.split(',').length; }
      }
    }
  });
  // 地区: 12 地区がちょうど 1 回ずつ
  const names = courses.flatMap((c) => c.metadata.areas.map((a) => a.name));
  if (names.length !== DISTRICTS.length || DISTRICTS.some((d) => names.filter((n) => n === d.name).length !== 1)) log(`地区の割り当てが違う: ${names.join(' ')}`);
  return { bad, stat };
}

const base = loadCourses();
const { bad, stat } = compare(base, true);
console.log(`照合 A (見出しの規則 + 祝日・印・注記・移動): 収集日 ${stat.A[0]} / (日付, 品目) ${stat.A[1]}`);
console.log(`照合 B (poppler の画像で読み直し 9 通り全マス): 収集日 ${stat.B[0]} / (日付, 品目) ${stat.B[1]}`);
console.log(`照合 C (目で読んだ 3 か月): 収集日 ${stat.C[0]} / (日付, 品目) ${stat.C[1]}`);
console.log(`不一致 ${bad}`);
// rule of three: B で照合したマス (9 通り × 365 日)
const cellsB = groups.length * dates.length;
console.log(`確率的信頼度: マス ${cellsB} を 2 系統で読んで不一致 ${bad} → 読み違い < ${ruleOfThreePct(cellsB)} (95%)`);
if (bad) process.exit(1);

if (MUTATE) {
  const clone = () => JSON.parse(JSON.stringify(base));
  const rule = (doc, cat) => doc.rules.find((r) => r.category === cat);
  const M = [
    ['燃やせるごみの曜日 (週)', (c) => { rule(c[1], 'burnable').days = ['MO', 'TH', 'SA']; }],
    ['燃やせるごみの日付の列挙から 1 日消す', (c) => { rule(c[0], 'burnable').dates.splice(10, 1); }],
    ['ビニールの第n', (c) => { rule(c[2], 'non_burnable').occurrences = [1, 2, 3, 4, 5]; }],
    ['金属の第n', (c) => { rule(c[3], 'metal').occurrences = [3]; }],
    ['粗大の曜日', (c) => { rule(c[4], 'oversized').days = ['TU']; }],
    ['リサイクルの第n', (c) => { for (const x of ['glass_bottle', 'paper']) rule(c[5], x).occurrences = [3]; }],
    ['祝日の休みを消す', (c) => { c[3].overrides = c[3].overrides.filter((o) => o.date !== '2026-08-11'); }],
    ['特別収集を消す', (c) => { c[2].overrides = c[2].overrides.filter((o) => o.date !== '2026-12-29'); }],
    ['金属の移動を消す', (c) => { c[3].overrides = c[3].overrides.filter((o) => o.date !== '2026-08-18'); }],
    ['金属の移動をずらす', (c) => { for (const o of c[5].overrides) if (o.date === '2026-10-19') o.date = '2026-10-26'; }],
    ['「休」を消す', (c) => { c[1].overrides = c[1].overrides.filter((o) => o.date !== '2027-01-02'); }],
    ['ない休みを足す', (c) => { c[6].overrides.push({ date: '2026-06-02', cancelled: true }); }],
    ['9/30 の特別収集を消す', (c) => { c[8].overrides = c[8].overrides.filter((o) => o.date !== '2026-09-30'); }],
    ['地区を入れ替える', (c) => { [c[0].metadata.areas, c[1].metadata.areas] = [c[1].metadata.areas, c[0].metadata.areas]; c[0].metadata.areas.push({ name: '入善地区A' }); }],
  ];
  let ok = 0;
  for (const [name, f] of M) {
    const c = clone();
    f(c);
    if (JSON.stringify(c) === JSON.stringify(base)) throw new Error(`改竄 ${name}: 値が変わっていない`);
    const r = compare(c, false);
    if (r.bad === 0) { console.log(`改竄 ${name}: 検出されない ✗`); continue; }
    ok++;
    console.log(`改竄 ${name}: 検出 (${r.bad} 件)`);
  }
  console.log(`改竄試験 ${ok}/${M.length} 検出`);
  if (ok !== M.length) process.exit(1);
}
