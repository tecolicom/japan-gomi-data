// 入善町: 地区別カレンダー PDF 12 本 (中身は 9 通り) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 規則は見出しの文 (「燃やせるごみ……… 火・木・土曜日」など) から作る。
// 実際の収集日はマスの絵 (calendar.py が図形の塗り色と大きさで読む) で、規則との違いを例外にする。
// 違いはどれも、祝日の名前・マスの「特」「休」・月の下の注記・sources.mjs の METAL_MOVES のどれかで説明がつかなければ止まる。
// 逆に、注記・印・移動がどれも絵に出ていなければ止まる。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { DAY_JA } from '../../_lib/jp.mjs';
import {
  PERIOD, EDITION_JA, DISTRICTS, ICON2CATS, CAT_ORDER, METAL_MOVES, pdfPath,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/nyuzen-town');
const MODEL = 'claude-opus-5-5';


const pad = (n) => String(n).padStart(2, '0');
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DOW_JA = '日月火水木金土';
const dowOf = (iso) => DOW[dateOf(iso).getDay()];
const isoOf = (m, d) => `${m >= 4 ? 2026 : 2027}-${pad(m)}-${pad(d)}`;
const RECYCLE = ICON2CATS.recycle;
const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;

const py = findPython(['pdfplumber']);
const readCalendar = (pdf) => JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), pdf],
  { encoding: 'utf8', maxBuffer: 1 << 26 }));

const dates = periodDates(PERIOD);

// ── 1. 見出しの文 → 規則の材料 ──
export function parseHeader(text, file) {
  const t = text.replace(/[ 　]/g, '');
  const one = (re, what) => {
    const ms = [...t.matchAll(re)];
    if (ms.length !== 1) throw new Error(`${file}: 見出しの ${what} が ${ms.length} 個`);
    return ms[0];
  };
  const burn = one(/燃やせるごみ…+([月火水木金土・]+)曜日/g, '燃やせるごみ')[1].split('・');
  const vinyl = one(/燃やせないごみ…+([月火水木金土])曜日\n（ビニール・プラスチック・ゴム類）/g, 'ビニール・プラスチック・ゴム類')[1];
  const metal = one(/燃やせないごみ…+第(\d)([月火水木金土])曜日/g, '金属・ガラス・粗大ごみ類');
  if (!t.includes('（金属・ガラス・粗大ごみ類）')) throw new Error(`${file}: 見出しに（金属・ガラス・粗大ごみ類）が無い`);
  const rec = one(/第(\d)水曜日の●印はリサイクルの日です。/g, 'リサイクルの日');
  return {
    burnable: burn.map((d) => DAY_JA[d]),
    vinyl: DAY_JA[vinyl],
    metal: { nth: Number(metal[1]), day: DAY_JA[metal[2]] },
    recycleNth: Number(rec[1]),
  };
}

// ── 2. 月の下の注記 → (日付, 種類) ──
const STATEMENTS = [
  ['vinyl', '燃やせないごみ（ビニール・プラスチック・ゴム類）を特別収集します'],
  ['no_burnable', '燃やせるごみの収集は行いません'],
  ['recycle', 'リサイクル品（資源物）を特別収集します'],
];
export function parseNotes(notes, file) {
  const out = []; // { date, kind, text }
  for (const [month, text] of Object.entries(notes)) {
    let prev = null;
    for (const raw of text.split('。').map((s) => s.replace(/\s+/g, '')).filter(Boolean)) {
      // 文頭の日付 (「5月1日（金）と5月7日（木）は」「7日（木）は」)。無ければ前の文の日付
      const head = /^((?:(?:\d{1,2}月)?\d{1,2}日（[日月火水木金土]）と?)+)は?(.*)$/.exec(raw);
      let ds = prev, body = raw;
      if (head) {
        ds = [...head[1].matchAll(/(?:(\d{1,2})月)?(\d{1,2})日（(.)）/g)].map((m) => {
          const iso = isoOf(Number(m[1] ?? month), Number(m[2]));
          if (DOW_JA[dateOf(iso).getDay()] !== m[3]) throw new Error(`${file}: 注記の ${iso} の曜日 ${m[3]} が暦と違う`);
          return iso;
        });
        body = head[2];
      }
      const st = STATEMENTS.find(([, s]) => s === body);
      if (!st || !ds) throw new Error(`${file}: 知らない注記の文「${raw}」`);
      for (const d of ds) out.push({ date: d, kind: st[0], text: `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日（${DOW_JA[dateOf(d).getDay()]}） ${st[1]}。` });
      prev = ds;
    }
  }
  return out;
}

// ── 3. 見出し → 規則 ──
export function rulesOf(h) {
  if (h.metal.day !== h.vinyl) throw new Error('金属・ガラス・粗大ごみ類の曜日がビニール・プラスチック・ゴム類の曜日と違う (想定していない形)');
  const vinylOcc = [1, 2, 3, 4, 5].filter((n) => n !== h.metal.nth);
  return [
    { category: 'burnable', pattern: 'weekly', days: h.burnable },
    {
      category: 'non_burnable', pattern: 'monthly_nth', days: [h.vinyl], occurrences: vinylOcc,
      note: `見出しは毎週${DOW_JA[DOW.indexOf(h.vinyl)]}曜日。第${h.metal.nth}${DOW_JA[DOW.indexOf(h.vinyl)]}曜日は金属・ガラス・粗大ごみ類の日で、カレンダーにビニール・プラスチック・ゴム類の絵が無い`,
    },
    { category: 'metal', pattern: 'monthly_nth', days: [h.metal.day], occurrences: [h.metal.nth] },
    { category: 'oversized', pattern: 'monthly_nth', days: [h.metal.day], occurrences: [h.metal.nth] },
    { category: 'spray_can', pattern: 'monthly_nth', days: [h.metal.day], occurrences: [h.metal.nth] },
    ...RECYCLE.map((category) => ({ category, pattern: 'monthly_nth', days: ['WE'], occurrences: [h.recycleNth] })),
  ];
}

const DAYS_JA_LIST = (ds) => ds.map((d) => DOW_JA[DOW.indexOf(d)]).join('・');

// ── 4. 1 つのカレンダー (PDF 1 本) → rules + overrides ──
export function buildCourse(cal, file) {
  const h = parseHeader(cal.header_text, file);
  let rules = rulesOf(h);
  const notes = parseNotes(cal.notes, file);
  const marks = cal.marks;
  const holidays = cal.holidays;
  const moves = METAL_MOVES.filter((m) => m.files.includes(file));

  // 絵 → 語彙
  const actual = new Map(dates.map((d) => [d, new Set((cal.days[d] ?? []).flatMap((n) => {
    if (!ICON2CATS[n]) throw new Error(`${file} ${d}: 知らない区分 ${n}`);
    return ICON2CATS[n];
  }))]));
  for (const d of Object.keys(cal.days)) if (!actual.has(d)) throw new Error(`${file}: 期間外の日 ${d}`);

  // 祝日はふつう収集しない (絵が無い)。ただし入善地区A・B の 5/6 (振替休日・第1水曜日) にはリサイクルの日の絵がある。
  // 祝日に絵があるのはその日だけであることを確かめる (ほかの祝日に絵が出たら読み方を見直す)
  if (Object.keys(holidays).length !== 19) throw new Error(`${file}: 祝日名が ${Object.keys(holidays).length} 個 (2026年度は 19)`);
  for (const d of Object.keys(holidays)) {
    if (!actual.get(d).size) continue;
    if (!(d === '2026-05-06' && [...actual.get(d)].sort().join() === [...RECYCLE].sort().join() && h.recycleNth === 1)) {
      throw new Error(`${file}: 祝日 ${d} (${holidays[d]}) に絵 ${[...actual.get(d)]} がある`);
    }
  }
  // 「休」のマスには絵が無い。「特」のマスには燃やせないごみ (ビニール…) の特別収集の注記がある
  for (const [d, ms] of Object.entries(marks)) {
    for (const mk of ms) {
      if (mk === '休' && actual.get(d).size) throw new Error(`${file}: 「休」の ${d} に絵がある`);
      if (mk === '特' && !notes.some((n) => n.date === d && n.kind === 'vinyl')) throw new Error(`${file}: 「特」の ${d} に特別収集の注記が無い`);
    }
  }

  // 規則との違いを 1 日ずつ説明する
  const ruleSet = (rs, d) => new Set(categoriesOn(dateOf(d), rs, []));
  const reasons = new Map(); // date -> [note]
  const used = new Set();
  const why = (d, s) => { if (!reasons.has(d)) reasons.set(d, []); if (!reasons.get(d).includes(s)) reasons.get(d).push(s); };
  let burnableAsDates = false;
  for (const d of dates) {
    const want = ruleSet(rules, d), got = actual.get(d);
    const removed = [...want].filter((c) => !got.has(c)), added = [...got].filter((c) => !want.has(c));
    if (!removed.length && !added.length) continue;
    for (const c of removed) {
      if (holidays[d]) { why(d, `祝日 (${holidays[d]})。カレンダーに収集の絵が無い`); continue; }
      const nb = notes.find((n) => n.date === d && n.kind === 'no_burnable');
      const kyu = (marks[d] ?? []).includes('休') && !got.size;
      if (kyu) why(d, 'カレンダーに「休」');
      if (c === 'burnable' && nb) { why(d, `カレンダーの注記「${nb.text}」`); used.add(`note:${d}:no_burnable`); continue; }
      if (kyu) continue;
      const mv = moves.find((m) => m.to === d);
      if (c === 'non_burnable' && mv) continue; // 移動の日。説明は足す側 (金属・ガラス・粗大ごみ類) で書く
      throw new Error(`${file} ${d}: 規則の ${c} がカレンダーに無い。説明がつかない`);
    }
    for (const c of added) {
      const sv = notes.find((n) => n.date === d && n.kind === 'vinyl');
      if (c === 'non_burnable' && sv) { why(d, `カレンダーの注記「${sv.text}」`); used.add(`note:${d}:vinyl`); continue; }
      const sr = notes.find((n) => n.date === d && n.kind === 'recycle');
      if (RECYCLE.includes(c) && sr) { why(d, `カレンダーの注記「${sr.text}」`); used.add(`note:${d}:recycle`); continue; }
      const mv = moves.find((m) => m.to === d);
      if (ICON2CATS.non_burnable_metal.includes(c) && mv) {
        if (!holidays[mv.from]) throw new Error(`${file}: 移動元 ${mv.from} が祝日ではない`);
        if (!ruleSet(rules, mv.from).has('metal')) throw new Error(`${file}: 移動元 ${mv.from} が金属・ガラス・粗大ごみ類の日ではない`);
        if (dowOf(mv.from) !== dowOf(d) || (dateOf(d) - dateOf(mv.from)) / 864e5 !== 7) throw new Error(`${file}: ${mv.from} → ${d} が翌週の同じ曜日ではない`);
        why(d, `${md(mv.from)} (祝日・${holidays[mv.from]}) の金属・ガラス・粗大ごみ類が翌週のこの日に移っている。この日はビニール・プラスチック・ゴム類の絵が無い (カレンダーの絵による。印・注記は無い)`);
        used.add(`move:${d}`);
        continue;
      }
      throw new Error(`${file} ${d}: カレンダーの ${c} が規則に無い。説明がつかない`);
    }
    // 週の規則 (燃やせるごみ) を消して別の区分を足す日は overrides で表せない (override は週の規則に足すだけ)
    if (removed.includes('burnable') && got.size) burnableAsDates = true;
  }
  // 注記・移動はどれもカレンダーの絵に出ていること
  for (const n of notes) if (!used.has(`note:${n.date}:${n.kind}`)) throw new Error(`${file}: 注記「${n.text}」がカレンダーの絵に出ていない`);
  for (const m of moves) if (!used.has(`move:${m.to}`)) throw new Error(`${file}: METAL_MOVES ${m.from}→${m.to} がカレンダーの絵に出ていない`);

  if (burnableAsDates) {
    // 南砺市と同じ扱い: その日だけ燃やせるごみを止めて特別収集を足す日があるので、燃やせるごみを日付の列挙にする
    const ds = dates.filter((d) => actual.get(d).has('burnable'));
    rules = rules.map((r) => (r.category === 'burnable' ? {
      category: 'burnable', pattern: 'monthly_specific', dates: ds,
      note: `見出しは毎週${DAYS_JA_LIST(h.burnable)}曜日。収集しない日 (祝日・注記の日など) があり、その日に別の区分の特別収集もあるので、カレンダーの日付を並べた`,
    } : r));
  }

  // overrides (uozu などと同じ作り方: 収集なし = cancelled、それ以外は週の規則に足す品目)
  const overrides = [];
  for (const d of dates) {
    const got = [...actual.get(d)];
    const pred = categoriesOn(dateOf(d), rules, []);
    if ([...got].sort().join() === [...pred].sort().join()) continue;
    const note = (reasons.get(d) ?? []).join(' / ') || 'カレンダーの日付どおり';
    if (!got.length) { overrides.push({ date: d, cancelled: true, note }); continue; }
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && r.days.includes(dowOf(d))).map((r) => r.category));
    for (const w of weekly) if (!got.includes(w)) throw new Error(`${file} ${d}: 週の規則の ${w} が無い日に別の品目がある`);
    const add = CAT_ORDER.filter((c) => got.includes(c) && !weekly.has(c));
    if (add.length) for (const c of add) overrides.push({ date: d, category: c, note });
    else overrides.push({ date: d, note });
  }
  // 自己検証: 規則 + 例外の再展開がカレンダーの絵と全日一致する
  const re = expandRange(PERIOD, rules, overrides);
  for (const d of dates) {
    const exp = [...actual.get(d)].sort().join(), got = [...(re.get(d) ?? [])].sort().join();
    if (exp !== got) throw new Error(`${file} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }
  return { header: h, rules, overrides, actual, cal };
}

// ── 5. 地区 → コース (同じ中身の PDF は 1 コース) ──
export function groupDistricts() {
  const groups = [];
  for (const d of DISTRICTS) {
    const g = groups.find((x) => x.sha256 === d.sha256);
    if (g) g.districts.push(d); else groups.push({ sha256: d.sha256, districts: [d] });
  }
  return groups;
}

const VERIFIED_BY =
  `${MODEL} (地区別カレンダー PDF のマスの絵を図形の塗り色と大きさで読み、見出しの曜日の規則 + 祝日・「特」「休」・注記で説明のつく例外の再展開が全日一致することを build で確認。` +
  '別の道具 (poppler で画像にして画素の色を数える) で 9 通りのカレンダーの全マスを読み直して収集日・(日付, 区分) の組とも不一致 0。詳細は meta.yaml)';

async function main() {
  const EXTRACTED_AT = process.env.EXTRACTED_AT;
  if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
  const docs = [];
  const groups = groupDistricts();
  if (groups.length !== 9) throw new Error(`カレンダーが ${groups.length} 通り (9 を想定)`);
  groups.forEach((g, i) => {
    const file = g.districts[0].file;
    const cal = readCalendar(pdfPath(g.districts[0]));
    const head = cal.header_text.replace(/[ 　\n]/g, '');
    for (const d of g.districts) if (!head.includes(d.header)) throw new Error(`${file}: 見出しに地区名 ${d.header} が無い`);
    for (const d of DISTRICTS) if (!g.districts.includes(d) && head.includes(d.header)) throw new Error(`${file}: ほかの地区名 ${d.header} がある`);
    const c = buildCourse(cal, file);
    const course = String(i + 1);
    const areas = g.districts.map((d) => (d.note ? { name: d.name, note: d.note } : { name: d.name }));
    docs.push(courseDoc({
      city: 'nyuzen-town',
      course,
      courseNameJa: g.districts.map((d) => d.name).join('・'),
      areas,
      period: PERIOD,
      source: {
        edition_ja: EDITION_JA,
        source_url: g.districts[0].url,
        extracted_at: EXTRACTED_AT,
        extracted_by: MODEL,
        verified_by: VERIFIED_BY,
      },
      rules: c.rules,
      overrides: c.overrides,
    }));
    const days = [...c.actual.values()].filter((s) => s.size).length;
    console.log(`${course} ${g.districts.map((d) => d.name).join('・')}: 収集日 ${days} / overrides ${c.overrides.length} / ` +
      c.rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern === 'monthly_nth' ? `${r.days.join('')}#${r.occurrences.join('')}` : `${r.dates.length}d`}`).join(' '));
  });
  const written = writeCourses(OUTDIR, PERIOD, docs);
  console.log(`generated ${written} courses / ${DISTRICTS.length} areas`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
