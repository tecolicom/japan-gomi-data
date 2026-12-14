// 立山町: 生成した course YAML の照合。
//
// 暦を日付で並べた資料は、この PDF のほかに町から出ていない。そこで PDF の中の 3 つの表現と、
// 別の PDF (毎月収集の集落一覧) で確かめる。それぞれ「生成と共有している入力・処理」と「見つけられない誤り」を書く。
//
//   A. 暦のマス (365 日 × 19 コース)
//      calendar.py のマスの文字を、この verify の中で (parse.mjs を使わずに) 字の並びで読み直し、
//      コースの代表の名前の区分 (UNITS) に当てて、生成 YAML の expandRange と (日付, 区分) で突き合わせる。
//      共有: calendar.py (マスの切り出し)・UNITS (名前の当てはめ)・区分 → 語彙 (VOCAB)。
//      見つけられない: マスの切り出しの誤り (C で補う)、UNITS の当てはめの誤り (B・D で一部補う)。
//   B. 見出しの規則 (テキスト層)
//      「月曜日と木曜日」「火曜日と金曜日」・プラの曜日の列・「第1と第3水曜のいずれか」「第2と第4水曜のいずれか」
//      「第４水曜」を、この verify の正規表現で読み、schedule.mjs を使わずに (曜日と月内 n 回目を直接数えて) 確かめる。
//      可燃とプラは、見出しの曜日を全日に展開したものとの差が、暦で「収集休」と書かれた日だけであること
//      (マス全体の「収集休」は全区分、「プラ・紙容器 収集休」はプラだけ)。
//      リサイクルは毎月 1 回 (第1か第3水曜、月ごとに同じ)、不燃物は毎月の集落なら毎月第4水曜、
//      それ以外は 2 か月に 1 回 (第2か第4水曜、1 か月おき) であること。
//      共有: calendar.py のテキスト・UNITS。見つけられない: 規則に合ったまま日がずれる誤り (A・C で補う)。
//   C. 見本 (7 コース × 1 か月、画像を目で読んだもの、sources.mjs の PDF_SAMPLES)
//      共有: 区分 → 語彙 (VOCAB) だけ。見つけられない: 見本に無い月の誤り (A・B で補う)。
//   D. 町の名前: 生成 YAML の areas が、見出しの区域表 (A・B) と集落一覧の名前とちょうど一致する (重複も漏れもない)。
//      共有: calendar.py。見つけられない: 両方の資料に共通の誤り。
//
// 使い方: node verify.mjs            照合のみ
//         node verify.mjs --mutate   照合に加えて、欄ごとの改竄が検出されることを確かめる
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { RESEARCH, PERIOD, FISCAL_YEAR, CALENDAR, VILLAGE_LIST, VOCAB, UNITS, COURSES, PDF_SAMPLES } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, `../../../municipalities/toyama/tateyama-town/${PERIOD}`);
const JA = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const ymd = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = ymd(iso); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const nthOf = (iso) => Math.floor((ymd(iso)[2] - 1) / 7) + 1;
const isoOf = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const han = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const dates = periodDates(PERIOD);
const read = JSON.parse(execFileSync(findPython(['pdfplumber']),
  ['-I', join(HERE, 'calendar.py'), join(RESEARCH, CALENDAR.file), join(RESEARCH, VILLAGE_LIST.file)],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));

// 生成 YAML の展開の語彙 → 区分 (語彙がすべてそろう区分だけを数える。欠けた語彙は不一致になる)
function kindsOf(cats) {
  const ks = Object.keys(VOCAB).filter((k) => VOCAB[k].some((c) => cats.includes(c)));
  const out = ks.map((k) => (VOCAB[k].every((c) => cats.includes(c)) ? k : `${k}(欠け)`));
  for (const c of cats) if (!Object.values(VOCAB).flat().includes(c)) out.push(`余分:${c}`);
  return out.sort();
}

// ── A の期待値: マスの文字を字の並びで読む ──
const cellText = new Map();
for (const p of read.pages) {
  for (const c of p.cells) {
    const mo = c.page === 0 ? 4 + c.panel : (c.panel < 3 ? 10 + c.panel : c.panel - 2);
    cellText.set(isoOf(mo >= 4 ? FISCAL_YEAR : FISCAL_YEAR + 1, mo, c.day), c.text.replace(/\s+/g, ' '));
  }
}
const PLASTIC_IN_CELL = { '五百石(Ａ区域)': '五百石A', '五百石(Ｂ区域)': '五百石B', '（女川新）': '高野 立山', '（上女川新）': '高野 立山' };
function expectedFromCells(u) {
  const out = new Map();
  for (const iso of dates) {
    const t = cellText.get(iso);
    if (t === undefined) throw new Error(`A: ${iso} のマスが無い`);
    const seg = (kw) => {
      const i = t.indexOf(kw);
      if (i < 0) return null;
      const rest = t.slice(i + kw.length);
      const j = rest.search(/可燃|プラ・紙容器|リサイクル|不燃物/);
      return (j < 0 ? rest : rest.slice(0, j)).trim();
    };
    const ks = [];
    if (u.burn && t.includes(u.burn === 'A' ? '可燃Ａ' : '可燃Ｂ')) ks.push('burnable');
    const pl = seg('プラ・紙容器');
    if (u.plastic && pl !== null && !pl.startsWith('収')) {
      const want = PLASTIC_IN_CELL[u.plastic] ?? u.plastic;
      if (pl.replace(/・/g, ' ').split(' ').includes(want) || pl.replace(/・/g, ' ') === want) ks.push('plastic_paper');
    }
    const rc = seg('リサイクル');
    if (u.chiku && rc && rc.split(/[・･ ]/).includes(u.chiku)) ks.push('recycle');
    const nb = seg('不燃物・小型家電');
    if (u.chiku && nb && nb.split(/[・･ ]/).includes(u.monthly ? '毎月収集地区' : u.chiku)) ks.push('non_burnable');
    if (ks.length) out.set(iso, ks.sort());
  }
  return out;
}
// 「収集休」: マス全体 (全区分) か、プラ・紙容器の札の下だけか
const fullOff = new Set(dates.filter((iso) => /^収 ?集 ?休$/.test(cellText.get(iso).trim())));
const plasticOff = new Set(dates.filter((iso) => /プラ・紙容器 収 ?集 ?休/.test(cellText.get(iso))));
const offOf = { burnable: fullOff, plastic_paper: new Set([...fullOff, ...plasticOff]) };

// ── B: 見出し ──
const head = read.pages[0].header;
const days2 = (s) => { const m = /^([月火水木金])曜日と([月火水木金])曜日$/.exec(s); if (!m) throw new Error(`B: 「${s}」`); return [JA[m[1]], JA[m[2]]]; };
const burnDays = { A: days2(head.burn_days_A), B: days2(head.burn_days_B) };
const plasticDay = new Map();
for (const [wd, lines] of Object.entries(head.plastic)) {
  for (let i = 0; i < lines.length; i++) {
    const n = /^\([ＡＢ]区域\)$/.test(lines[i + 1] || '') ? lines[i] + lines[i + 1] : lines[i];
    if (/^\([ＡＢ]区域\)$/.test(lines[i])) continue;
    plasticDay.set(n, JA[wd]);
  }
}
const right = head.right.join('');
const rNth = /リサイクル全地区月１回（第(\d)と第(\d)水曜）のいずれか/.exec(han(right).replace(/１/g, '1'));
const nNth = /不燃物・小型家電２か月に１回の地区（第(\d)と第(\d)水曜）のいずれか毎月の地区第４水曜/.exec(right);
if (!/リサイクル全地区月１回（第1と第3水曜）のいずれか/.test(right) || !nNth) throw new Error(`B: 見出しの右端が読めない: ${right}`);
void rNth;

function checkHeader(u, got, log) {
  let bad = 0;
  const fail = (m) => { bad++; if (bad <= 3) log(`B: ${u.course} ${m}`); };
  const has = (iso, k) => (got.get(iso) || []).includes(k);
  // 可燃・プラ: 見出しの曜日の全日 − 収集休の日
  for (const [k, wds] of [['burnable', u.burn ? burnDays[u.burn] : []], ['plastic_paper', u.plastic ? [plasticDay.get(u.plastic)] : []]]) {
    for (const iso of dates) {
      const want = wds.includes(dowOf(iso)) && !offOf[k].has(iso);
      if (has(iso, k) !== want) fail(`${iso} ${k}: 生成 ${has(iso, k)} / 見出し ${want}`);
    }
  }
  // 休みの日に何もない
  for (const iso of fullOff) if ((got.get(iso) || []).length) fail(`${iso}: 全部休みの日に収集`);
  const byMonth = (k) => {
    const m = new Map();
    for (const iso of dates) if (has(iso, k)) { const key = iso.slice(0, 7); m.set(key, [...(m.get(key) || []), iso]); }
    return m;
  };
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  // リサイクル: 毎月 1 回、水曜の第1か第3、通年で同じ n
  if (u.chiku) {
    const m = byMonth('recycle');
    const ns = new Set();
    for (const mo of months) {
      const ds = m.get(mo) || [];
      if (ds.length !== 1 || dowOf(ds[0]) !== 3 || ![1, 3].includes(nthOf(ds[0]))) fail(`${mo} リサイクル [${ds}]`);
      else ns.add(nthOf(ds[0]));
    }
    if (ns.size > 1) fail(`リサイクルの第n が月で変わる [${[...ns]}]`);
    // 不燃物
    const n = byMonth('non_burnable');
    if (u.monthly) {
      for (const mo of months) { const ds = n.get(mo) || []; if (ds.length !== 1 || dowOf(ds[0]) !== 3 || nthOf(ds[0]) !== 4) fail(`${mo} 不燃(毎月) [${ds}]`); }
    } else {
      const on = months.map((mo) => (n.get(mo) || []).length);
      const parity = on[0] ? 0 : 1;
      months.forEach((mo, i) => {
        const ds = n.get(mo) || [];
        if (ds.length !== (i % 2 === parity ? 1 : 0)) fail(`${mo} 不燃(隔月) [${ds}]`);
        for (const d of ds) if (dowOf(d) !== 3 || ![2, 4].includes(nthOf(d))) fail(`${d} 不燃は第2・第4水曜でない`);
      });
    }
  } else {
    for (const k of ['recycle', 'non_burnable']) if ([...got.values()].some((ks) => ks.includes(k))) fail(`地区の分からない名前に ${k} がある`);
  }
  return bad;
}

// ── D: 名前 ──
const listNames = (s) => {
  const parts = []; let depth = 0, buf = '';
  for (const ch of s) { if (ch === '（') depth++; if (ch === '）') depth--; if (ch === ',' && !depth) { parts.push(buf); buf = ''; } else buf += ch; }
  parts.push(buf);
  return parts.map((p) => han(p.trim())).filter(Boolean).map((p) => (/^\d+区/.test(p) ? `五百石${p}` : p));
};
const expectedNames = [...listNames(head.area_A), ...listNames(head.area_B),
  ...read.villages.groups.flatMap(([, ns]) => ns.map(han))];
// 前沢中央町・野沢は区域表と集落一覧の両方に載る (1 つの名前として数える)
const expectedSet = [...new Set(expectedNames)].sort();

function loadDocs() {
  return readdirSync(DIR).filter((f) => /^course-.*\.yaml$/.test(f)).sort().map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
}

function check(docs, { quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const res = { A: 0, B: 0, C: 0, D: 0, days: 0 };
  if (docs.length !== Object.keys(COURSES).length) { res.A++; log(`コース数 ${docs.length}`); }
  const names = [];
  for (const doc of docs) {
    const { metadata, rules, overrides = [], unknown_periods: unknown = [] } = doc;
    const id = metadata.course;
    // YAML に載る名前ごとに、その名前の区分 (UNITS) でマスを読む。名前を別のコースへ移すとここで食い違う
    const units = metadata.areas.map((a) => UNITS.find((u) => u.name === a.name) ?? { name: a.name, missing: true });
    for (const u of units.filter((x) => x.missing)) { res.A++; log(`A: ${id} の名前 ${u.name} が UNITS に無い`); }
    if (!units.length) { res.A++; log(`A: course ${id} に名前が無い`); continue; }
    if (metadata.period !== PERIOD) { res.A++; log(`A: ${id} の期間 ${metadata.period}`); }
    const gotRaw = expandRange(PERIOD, rules, overrides, unknown);
    const got = new Map([...gotRaw].map(([iso, cats]) => [iso, kindsOf(cats.map(String))]));
    res.days += got.size;
    // A: コースのどの名前で読んでも同じ
    for (const u of units.filter((x) => !x.missing)) {
      const e = expectedFromCells(u);
      for (const iso of dates) {
        const g = (got.get(iso) || []).join(), w = (e.get(iso) || []).join();
        if (g !== w) { res.A++; if (res.A <= 5) log(`A: ${id} (${u.name}) ${iso}: 生成 [${g}] / マス [${w}]`); }
      }
      res.B += checkHeader({ ...u, course: id }, got, log);
    }
    // C
    for (const s of PDF_SAMPLES.filter((x) => x.course === id)) {
      const [y, mo] = s.month.split('-').map(Number);
      const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      for (let d = 1; d <= n; d++) {
        const iso = isoOf(y, mo, d);
        const want = Object.entries(s.kinds).filter(([, ds]) => ds.includes(d)).map(([k]) => k).sort().join();
        const g = (got.get(iso) || []).join();
        if (g !== want) { res.C++; if (res.C <= 5) log(`C: ${id} ${iso}: 生成 [${g}] / 見本 [${want}]`); }
      }
    }
    names.push(...metadata.areas.map((a) => a.name));
  }
  // D
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  if (dup.length) { res.D++; log(`D: 2 つのコースに載る名前 [${dup}]`); }
  const gotSet = [...new Set(names)].sort();
  if (gotSet.join() !== expectedSet.join()) {
    res.D++;
    log(`D: 資料にあって YAML に無い [${expectedSet.filter((n) => !gotSet.includes(n))}] / YAML にあって資料に無い [${gotSet.filter((n) => !expectedSet.includes(n))}]`);
  }
  return res;
}

const docs = loadDocs();
const r = check(docs);
const sampleDays = PDF_SAMPLES.reduce((n, s) => n + new Date(Date.UTC(...s.month.split('-').map(Number), 0)).getUTCDate(), 0);
console.log(`A 暦のマス: ${docs.length} コース × ${dates.length} 日 (コースの全名前で読む) で不一致 ${r.A} (収集日 ${r.days} 日)`);
console.log(`B 見出しの規則: 不一致 ${r.B}`);
console.log(`C 目で読んだ見本: ${PDF_SAMPLES.length} コース・月 (${sampleDays} 日) で不一致 ${r.C}`);
console.log(`D 名前と区域表・集落一覧 (${expectedSet.length} 件): 不一致 ${r.D}`);
if (r.A || r.B || r.C || r.D) throw new Error('照合で不一致');
console.log(`OK: 目で読んだ見本 ${sampleDays} 日ゼロ不一致 → 95% 信頼でマスの読み違い <${ruleOfThreePct(sampleDays)}/日`);

// ── 改竄試験: 欄ごとに 1 つずつ書き換え、どの照合で落ちるかを見る ──
if (process.argv.includes('--mutate')) {
  const clone = () => JSON.parse(JSON.stringify(docs));
  const by = (ds, c) => ds.find((d) => d.metadata.course === c);
  const rule = (doc, cat) => doc.rules.find((x) => x.category === cat);
  const mutations = [
    ['五百石A 可燃の曜日 木→金', (ds) => { rule(by(ds, '01'), 'burnable').days[1] = 'FR'; }],
    ['高野 可燃の曜日 火→月', (ds) => { rule(by(ds, '13'), 'burnable').days[0] = 'MO'; }],
    ['大森 プラの曜日 火→水', (ds) => { rule(by(ds, '05'), 'plastic').days = ['WE']; }],
    ['利田 紙容器 (paper) を消す', (ds) => { const d = by(ds, '07'); d.rules = d.rules.filter((x) => x.category !== 'paper'); }],
    ['新川 リサイクル (缶) の第n 3→1', (ds) => { rule(by(ds, '12'), 'beverage_can').occurrences = [1]; }],
    ['立山 リサイクル (スプレー缶) を消す', (ds) => { const d = by(ds, '17'); d.rules = d.rules.filter((x) => x.category !== 'spray_can'); }],
    ['下段・釜ヶ渕 不燃の日を 1 つずらす (2026-04-08→04-15)', (ds) => { const r = rule(by(ds, '15'), 'non_burnable'); r.dates[0] = '2026-04-15'; }],
    ['上段・東谷 不燃の日を 1 つ消す', (ds) => { rule(by(ds, '09'), 'non_burnable').dates.shift(); }],
    ['毎月収集の集落 (利田・新川) 不燃 第4→第2', (ds) => { rule(by(ds, '08'), 'non_burnable').occurrences = [2]; }],
    ['五百石B 5/5 の休みを消す', (ds) => { const d = by(ds, '02'); d.overrides = d.overrides.filter((o) => o.date !== '2026-05-05'); }],
    ['高野 12/28 (プラ休み) の休みを消す', (ds) => { const d = by(ds, '13'); d.overrides = d.overrides.filter((o) => o.date !== '2026-12-28'); }],
    ['大森 平日 (2026-06-02 火) に休みを足す', (ds) => { by(ds, '05').overrides.push({ date: '2026-06-02', cancelled: true }); }],
    ['ビレッジハウス立山 にプラを足す', (ds) => { by(ds, '19').rules.push({ category: 'plastic', pattern: 'weekly', days: ['MO'] }, { category: 'paper', pattern: 'weekly', days: ['MO'] }); }],
    ['名前「女川新」を高野・女川新コースから新川コースへ移す', (ds) => {
      const a = by(ds, '13').metadata.areas, i = a.findIndex((x) => x.name === '女川新');
      by(ds, '12').metadata.areas.push(...a.splice(i, 1));
    }],
    ['名前「天林」を消す', (ds) => { const a = by(ds, '18').metadata.areas; a.splice(a.findIndex((x) => x.name === '天林'), 1); }],
    ['利田の期間を 2026-04--2027-02 にする', (ds) => { by(ds, '07').metadata.period = '2026-04--2027-02'; }],
  ];
  let missed = 0;
  console.log('\n改竄試験:');
  for (const [label, fn] of mutations) {
    const ds = clone();
    fn(ds);
    if (JSON.stringify(ds) === JSON.stringify(docs)) throw new Error(`改竄が空振り: ${label}`);
    let m;
    try { m = check(ds, { quiet: true }); } catch (e) { m = { A: 1, B: 0, C: 0, D: 0, err: e.message }; }
    const hit = ['A', 'B', 'C', 'D'].filter((k) => m[k]).map((k) => `${k}:${m[k]}`);
    if (!hit.length) missed++;
    console.log(`  ${hit.length ? '検出' : '未検出'}  ${label}  ${hit.join(' ')}`);
  }
  if (missed) throw new Error(`改竄 ${missed} 件が検出されない`);
  console.log(`改竄 ${mutations.length} 通りすべて検出`);
}
