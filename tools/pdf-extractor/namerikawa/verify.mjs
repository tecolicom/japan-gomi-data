// 滑川市: 生成した course YAML の照合。
//
// 暦を日付で並べた資料は、この PDF のほかに市から出ていない (町内会別の収集日検索 2957.html は
// 2026-12-14 時点で結果が空)。そこで PDF の中の 3 つの表現と、別のページの地区の対応表で確かめる。
// それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書いておく。
//
//   A. 暦の画像 (365 日 × 9 地区)
//      calendar.py で色を読み直し、この verify の中で (parse.mjs を使わずに) マスを日付に当て、
//      生成 YAML の expandRange と (日付, 区分) で突き合わせる。「収集しません」の日に収集が無いことも見る。
//      共有: calendar.py (色の読み取り)・区分 → 語彙の対応 (VOCAB)。build もこの画像と全日一致を確かめている。
//      見つけられない: 色の読み取りそのものの誤り (C で補う)、語彙の割り当ての誤り。
//   B. 見出しの収集区分表 (テキスト層) と月の下の注記
//      見出しの「毎週 月・木」「毎月 第n X」を、この verify の正規表現で読み直し、schedule.mjs を使わずに
//      (曜日と月内 n 回目を直接数えて) 全日に展開する。生成 YAML の展開との差が、注記に書かれた日
//      (この verify で日付だけ読み直す) にちょうど一致することを見る。
//      共有: pdfplumber のテキスト (calendar.py が出す)・注記の書き写し (sources.mjs の NOTES)・VOCAB。
//      見つけられない: 注記の書き写しの誤り (A の「収集しません」の印で補う)。
//   C. 見本 (各地区 1 か月、目で読んだ 9 か月分、sources.mjs の PDF_SAMPLES)
//      画像を拡大して目で読んだ札を、生成 YAML の展開と比べる。色の読み取りと独立。
//      見つけられない: 見本に入っていない月の誤り (A・B で補う)。
//   D. 町内会: 市の別のページ「滑川市の地区について」(8230.html) の対応表と、生成 YAML の areas を比べる。
//      違ってよいのは sources.mjs の TOWN_DIFF (駅前団地の移動と表記 2 つ) だけ。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { RESEARCH, PERIOD, FISCAL_YEAR, DISTRICTS, CHIKU_HTML, NOTES, VOCAB, KINDS, TOWN_DIFF, PDF_SAMPLES } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/namerikawa/${PERIOD}`);

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const han = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const isoOf = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const yearOf = (mo) => (mo >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1);
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const LABEL = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v.ja, k]));

for (const d of DISTRICTS) {
  if (sha(readFileSync(join(RESEARCH, d.file))) !== d.sha256) throw new Error(`${d.file} が書き写したときと違う`);
}

const dates = periodDates(PERIOD);
const read = JSON.parse(execFileSync(findPython(['pdfplumber', 'PIL', 'numpy']),
  ['-I', join(HERE, 'calendar.py'), ...DISTRICTS.map((d) => join(RESEARCH, d.file))],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));

// 生成 YAML の展開 → Map<iso, kind[]> (区分の語彙がすべてそろう区分だけを数える。欠けた語彙は不一致になる)
function kindsOf(cats) {
  const ks = Object.keys(VOCAB).filter((k) => VOCAB[k].some((c) => cats.includes(c)));
  const partial = ks.filter((k) => !VOCAB[k].every((c) => cats.includes(c)));
  return partial.length ? [...ks.filter((k) => !partial.includes(k)), ...partial.map((k) => `${k}(欠け)`)] : ks;
}
const extra = (cats) => cats.filter((c) => !Object.values(VOCAB).flat().includes(c));

// ── A の期待値: 画像のマス → 日付 (parse.mjs を使わずに組み立てる) ──
function expectedFromImage(r) {
  const out = new Map(), off = new Set();
  r.months.forEach((m, i) => {
    const mo = ((i + 3) % 12) + 1, y = yearOf(mo);
    const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    for (let d = 1; d <= n; d++) {
      const slot = first + d - 1;
      const row = Math.min(Math.floor(slot / 7), m.rows - 1), col = slot % 7;
      const c = m.cells.find((x) => x.row === row && x.col === col);
      if (!c) throw new Error(`A: ${mo}月${d}日のマスが無い`);
      const shared = Math.floor(slot / 7) >= m.rows - 1 && m.rows * 7 < first + n && col < (first + n) - m.rows * 7;
      if (shared) { if (c.boxes.length || c.red === 'text') throw new Error(`A: ${mo}月${d}日は 2 日分のマスなのに札がある`); continue; }
      if (c.boxes.length) out.set(isoOf(y, mo, d), c.boxes.slice().sort());
      if (c.red === 'text') off.add(isoOf(y, mo, d));
    }
  });
  return { out, off };
}

// ── B の期待値: 見出しの規則を直接数える + 注記の日付 ──
function expectedFromHeader(text) {
  const w = /毎週\s*([日月火水木金土])・([日月火水木金土])/.exec(text);
  const ms = [...text.matchAll(/毎月\s*第\s*([0-9０-９])\s*(?:・\s*([0-9０-９]))?\s*([日月火水木金土])/g)];
  if (!w || ms.length !== 3) throw new Error('B: 見出しが読めない');
  const spec = [
    ['burnable', (iso) => [JA[w[1]], JA[w[2]]].includes(dowOf(iso))],
    ...['non_burnable', 'resource1', 'resource2'].map((k, i) => {
      const day = JA[ms[i][3]], occ = [ms[i][1], ms[i][2]].filter(Boolean).map((x) => Number(han(x)));
      return [k, (iso) => dowOf(iso) === day && occ.includes(nthOf(iso))];
    }),
  ];
  const out = new Map();
  for (const iso of dates) {
    const ks = spec.filter(([, f]) => f(iso)).map(([k]) => k).sort();
    if (ks.length) out.set(iso, ks);
  }
  return out;
}
function noteDates(course) {
  const out = new Set();
  for (const n of NOTES[course]) {
    let mo = null;
    for (const m of n.text.matchAll(/(?:(\d+)月)?(\d+)日の/g)) {
      if (m[1]) mo = Number(m[1]);
      out.add(isoOf(yearOf(mo), mo, Number(m[2])));
    }
  }
  return out;
}

// ── D: 対応表 ──
const chiku = new Map();
{
  const html = readFileSync(join(RESEARCH, CHIKU_HTML.file), 'utf8');
  const body = html.slice(html.indexOf('該当自治会・町内会'));
  for (const name of DISTRICTS.map((d) => d.name)) {
    const i = body.indexOf(`<td>${name}</td>`);
    if (i < 0) throw new Error(`D: 8230.html に ${name} が無い`);
    const cell = body.slice(i).split('<td>')[2].split('</td>')[0].replace(/<\/?p>/g, '').trim();
    chiku.set(name, cell.split('、'));
  }
}
function expectedTowns(d) {
  const list = chiku.get(d.name).filter((t) => !TOWN_DIFF.moved.some((m) => m.town === t && m.chiku === d.name))
    .map((t) => TOWN_DIFF.spelling.find((s) => s.chiku === t)?.pdf ?? t);
  for (const m of TOWN_DIFF.moved) if (m.course === d.course) list.push(m.town);
  return list.sort();
}

const expected = new Map(DISTRICTS.map((d) => {
  const r = read[d.file];
  return [d.course, { image: expectedFromImage(r), header: expectedFromHeader(r.text), notes: noteDates(d.course), towns: expectedTowns(d) }];
}));

function loadDocs() {
  return readdirSync(DIR).filter((f) => /^course-.*\.yaml$/.test(f)).sort()
    .map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
}

function check(docs, { quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const res = { A: 0, B: 0, C: 0, D: 0, days: 0 };
  if (docs.length !== DISTRICTS.length) { res.A++; log(`コース数 ${docs.length} / 地区 ${DISTRICTS.length}`); }
  for (const doc of docs) {
    const { metadata, rules, overrides = [], unknown_periods: unknown = [] } = doc;
    const e = expected.get(metadata.course);
    if (!e) { res.A++; log(`course ${metadata.course} が地区に無い`); continue; }
    const got = expandRange(metadata.period, rules, overrides, unknown);
    for (const iso of dates) {
      const cats = (got.get(iso) || []).map(String);
      const g = [...kindsOf(cats), ...extra(cats)].sort().join();
      // A
      const a = (e.image.out.get(iso) || []).join();
      if (g !== a) { res.A++; if (res.A <= 5) log(`A: ${metadata.course} ${iso}: 生成 [${g}] / 暦 [${a}]`); }
      if (e.image.off.has(iso) && cats.length) { res.A++; log(`A: ${metadata.course} ${iso}: 暦は「収集しません」だが [${g}]`); }
      // B: 見出しの規則から、注記の日だけを除いたもの
      const b = e.notes.has(iso) ? '' : (e.header.get(iso) || []).join();
      if (g !== b) { res.B++; if (res.B <= 5) log(`B: ${metadata.course} ${iso}: 生成 [${g}] / 見出し${e.notes.has(iso) ? '(注記で休み)' : ''} [${b}]`); }
      if (e.notes.has(iso) && !(e.header.get(iso) || []).length) { res.B++; log(`B: ${metadata.course} ${iso}: 注記の休みの日に、見出しの規則では収集が無い`); }
    }
    res.days += [...got.keys()].length;
    // C
    for (const s of PDF_SAMPLES.filter((x) => x.course === metadata.course)) {
      const [y, mo] = s.month.split('-').map(Number);
      const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      for (let d = 1; d <= n; d++) {
        const iso = isoOf(y, mo, d), cats = (got.get(iso) || []).map(String);
        const g = [...kindsOf(cats), ...extra(cats)].join();
        const v = s.days[d];
        const want = !v || v === 'x' ? '' : LABEL[v];
        if (v && v !== 'x' && !want) throw new Error(`C: 見本の表記 "${v}" が KINDS に無い`);
        if (g !== want) { res.C++; if (res.C <= 5) log(`C: ${metadata.course} ${iso}: 生成 [${g}] / 見本 [${v ?? ''}]`); }
      }
    }
    // D
    const names = metadata.areas.map((a) => a.name).sort().join();
    if (names !== e.towns.join()) { res.D++; log(`D: ${metadata.course} の町内会 [${names}] / 対応表 [${e.towns.join()}]`); }
  }
  return res;
}

const docs = loadDocs();
const r = check(docs);
const sampleDays = PDF_SAMPLES.reduce((n, s) => n + Object.keys(s.days).length, 0);
console.log(`A 暦の画像: ${docs.length} コース × ${dates.length} 日で不一致 ${r.A} (収集日 ${r.days} 日)`);
console.log(`B 見出しの規則と注記: ${docs.length} コース × ${dates.length} 日で不一致 ${r.B}`);
console.log(`C 目で読んだ見本: ${PDF_SAMPLES.length} か月 (札・休み ${sampleDays} 日) で不一致 ${r.C}`);
console.log(`D 町内会と対応表 (8230.html): 不一致 ${r.D}`);
if (r.A || r.B || r.C || r.D) throw new Error('照合で不一致');
console.log(`OK: 目で読んだ見本の札 ${sampleDays} 日ゼロ不一致 → 95% 信頼で色の読み違い <${ruleOfThreePct(sampleDays)}/日`);

// ── 改竄試験: 欄ごとに 1 つずつ書き換え、どの照合で落ちるかを見る ──
if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(docs));
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat) => doc.rules.find((x) => x.category === cat);
  const mutations = [
    ['滑川東 可燃の曜日 金→木', (ds) => { rule(by(ds, 'higashi'), 'burnable').days[1] = 'TH'; }],
    ['山加積 可燃の曜日 月→火', (ds) => { rule(by(ds, 'yama'), 'burnable').days[0] = 'TU'; }],
    ['滑川西 不燃の第n 3→4', (ds) => { rule(by(ds, 'nishi'), 'non_burnable').occurrences = [4]; }],
    ['浜加積 不燃の曜日 水→木', (ds) => { rule(by(ds, 'hama'), 'non_burnable').days = ['TH']; }],
    ['北加積 資源1 (缶) の第n 1・3→1・4', (ds) => { rule(by(ds, 'kita'), 'beverage_can').occurrences = [1, 4]; }],
    ['東加積 資源1 のプラを消す', (ds) => { const d = by(ds, 'higashikadumi'); d.rules = d.rules.filter((x) => x.category !== 'plastic'); }],
    ['中加積 資源1 (紙) の曜日 月→火', (ds) => { rule(by(ds, 'naka'), 'paper').days = ['TU']; }],
    ['西加積 資源2 の第n 3→1', (ds) => { rule(by(ds, 'nishikadumi'), 'paper_cloth').occurrences = [1]; }],
    ['早月加積 資源2 を消す', (ds) => { const d = by(ds, 'hayatsuki'); d.rules = d.rules.filter((x) => x.category !== 'paper_cloth'); }],
    ['滑川東 5/4 (資源1) の休みを消す', (ds) => { const d = by(ds, 'higashi'); d.overrides = d.overrides.filter((o) => o.date !== '2026-05-04'); }],
    ['北加積 12/31 の休みを消す', (ds) => { const d = by(ds, 'kita'); d.overrides = d.overrides.filter((o) => o.date !== '2026-12-31'); }],
    ['山加積 1/1 (資源1) の休みを消す', (ds) => { const d = by(ds, 'yama'); d.overrides = d.overrides.filter((o) => o.date !== '2027-01-01'); }],
    ['中加積 平日 (2026-06-02 火) に休みを足す', (ds) => { by(ds, 'naka').overrides.push({ date: '2026-06-02', cancelled: true }); }],
    ['滑川西 12/29 (火、規則で収集なし) に可燃を足す', (ds) => { by(ds, 'nishi').overrides.push({ date: '2026-12-29', category: 'burnable' }); }],
    ['町内会「駅前団地」を西加積から滑川東へ移す', (ds) => {
      const a = by(ds, 'nishikadumi').metadata.areas, i = a.findIndex((x) => x.name === '駅前団地');
      by(ds, 'higashi').metadata.areas.push(...a.splice(i, 1));
    }],
    ['町内会「東福寺野」を消す', (ds) => { const a = by(ds, 'yama').metadata.areas; a.splice(a.findIndex((x) => x.name === '東福寺野'), 1); }],
    ['山加積の期間を 2026-04--2027-02 にする', (ds) => { by(ds, 'yama').metadata.period = '2026-04--2027-02'; }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    if (JSON.stringify(ds) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    const m = check(ds, { quiet: true });
    const hit = ['A', 'B', 'C', 'D'].filter((k) => m[k]).map((k) => `${k}:${m[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
