// 南砺市: 地域別「令和8年度 家庭ごみ収集カレンダー」PDF 7 本 + 福野地域の地区名一覧 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 収集日は PDF から機械で読む (extract.py):
//   - 品目の記号 (「不１」「資２」「A/Cプラ」「平不/上平プラ」「A・Bプラ」など) はセルの文字
//   - 燃えるごみの曜日の組 (城端・平上平・利賀・福光) と井口地域の品目はセルの塗りつぶしの色
//   - 井波・福野は燃えるごみの曜日が地区ごとに違い、セルに色が無い。曜日 − 「収集休み」の日
//   - 福光の不燃・資源は、カレンダーの下の 2 つの表 (月ごとの実日付)
// 地区 → 組の対応は sources.mjs に書き起こしてある。
//
// build に内蔵する検査:
//   1. PDF の sha256 が取得したときのものと同じ
//   2. セルの語が、知っている記号・祝日名・案内のどれか (知らない語が 1 つでもあれば止まる)
//   3. 燃えるごみの色が、その組の曜日と一致する。ずれる日は「収集休み」か、資料の★注記で説明できる日だけ
//   4. 地区名がその地域の PDF の文字に現れる。福野は地区名一覧の曜日の数も書き起こしと一致する
//   5. 規則 + overrides の再展開が、PDF から組み立てた日程と全日で一致する
//
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs
//   (PDF は municipalities/toyama/nanto/research/ に置いてある。取り直すときは fetch.mjs)
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { periodDates, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import { deriveRules, computeOverrides } from './rules.mjs';
import {
  OVERRIDE_NOTES,
  HERE, RESEARCH, OUTDIR, PERIOD, EDITION_JA, PDFS, FUKUNO_LIST, urlOf, REGION_JA, CAT_ORDER, LABELS,
  IGNORE_WORDS, COLORS, HOLIDAY_COLOR, COURSES, FUKUNO_GROUP, FUKUNO_GROUP_EXCEPT, FUKUNO_ROWS,
  FUKUMITSU, FUKUMITSU_SAME, FUKUMITSU_RES_DIFF, FUKUMITSU_RES_SAME, BURN_DAYS, BURN_SHIFTS, POST_PREFIX,
  NAME_IN_PDF_EXEMPT, NAME_IN_PDF_CHARS, ABR_ZIP,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const MODEL = 'claude-opus-5-5';
const LG_CODE = '162108';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const JA = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const nfkc = (s) => s.normalize('NFKC');
const dates = periodDates(PERIOD);

// ── 1. PDF が取得したときのものか ──
for (const p of [...Object.values(PDFS), FUKUNO_LIST]) {
  const sha = createHash('sha256').update(readFileSync(join(RESEARCH, p.file))).digest('hex');
  if (sha !== p.sha256) throw new Error(`${p.file} の sha256 が違う (${sha})。版が変わったら読み直す`);
}

// ── 2. PDF を読む ──
const py = findPython(['pdfplumber']);
const runPy = (args) => JSON.parse(execFileSync(py, ['-I', join(HERE, 'extract.py'), ...args],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
const pathOf = (f) => join(RESEARCH, f);
const gridRaw = runPy(Object.values(PDFS).map((p) => pathOf(p.file)));
const grid = Object.fromEntries(Object.entries(PDFS).map(([r, p]) => [r, gridRaw[pathOf(p.file)]]));
const textRaw = runPy(['--text', ...[...Object.values(PDFS), FUKUNO_LIST].map((p) => pathOf(p.file))]);
const text = Object.fromEntries(Object.entries(PDFS).map(([r, p]) => [r, textRaw[pathOf(p.file)]]));
text.fukunoList = textRaw[pathOf(FUKUNO_LIST.file)];
const fmTables = runPy(['--fukumitsu-tables', pathOf(PDFS.fukumitsu.file)]);

for (const [r, g] of Object.entries(grid)) {
  for (const d of dates) if (!g.days[d]) throw new Error(`${r}: ${d} のセルが無い`);
}

// セルの語 → 記号の組。「収集休み」は燃えるごみの休み (井波・福野) を読むのに使う
function cellOf(region, iso) {
  const labels = [];
  let off = false;
  for (const w of grid[region].days[iso]) {
    const t = nfkc(w);
    if (t === '収集休み') { off = true; continue; }
    if (IGNORE_WORDS.has(t)) continue;
    for (const part of t.split(/[/・]/)) {
      const l = LABELS[region]?.[part];
      if (!l) throw new Error(`${region} ${iso}: 知らない記号 "${part}" (セル "${t}")`);
      labels.push(l);
    }
  }
  return { labels, off };
}
const offDays = Object.fromEntries(Object.keys(PDFS).map((r) => [r, new Set(dates.filter((d) => cellOf(r, d).off))]));
console.log('[2] セルの語はすべて既知 (7 地域 × 365 日)。収集休み:',
  Object.entries(offDays).map(([r, s]) => `${REGION_JA[r]} ${s.size}`).join(' / '));

// ── 3. 燃えるごみ ──
// 色の地域: 色 → 組。知らない色は止める
function colorGroup(region, iso) {
  const c = grid[region].colors[iso];
  if (c === null || COLORS.ignore.has(c)) return null;
  const g = COLORS[region]?.[c];
  if (!g) throw new Error(`${region} ${iso}: 知らない色 ${c}`);
  return g;
}
for (const [region, groups] of Object.entries(BURN_DAYS)) {
  for (const [g, days] of Object.entries(groups)) {
    const colored = new Set(dates.filter((d) => colorGroup(region, d) === g));
    const expected = dates.filter((d) => days.includes(dowOf(d)));
    const shifts = BURN_SHIFTS[region]?.[g] || { add: [], drop: [] };
    const drop = expected.filter((d) => !colored.has(d));
    const add = [...colored].filter((d) => !days.includes(dowOf(d)));
    for (const d of drop) {
      if (!offDays[region].has(d) && !shifts.drop.includes(d)) {
        throw new Error(`${region} ${g}: ${d} (${dowOf(d)}) は燃えるごみの曜日だが色が無く、収集休みでも既知の振替でもない`);
      }
    }
    for (const d of [...offDays[region]]) {
      if (colored.has(d)) throw new Error(`${region}: ${d} は収集休みなのに燃えるごみの色がある`);
    }
    if (add.join() !== shifts.add.join()) throw new Error(`${region} ${g}: 曜日以外の色の日 ${add} が既知の振替 ${shifts.add} と違う`);
    for (const d of shifts.drop) if (!drop.includes(d)) throw new Error(`${region} ${g}: 既知の振替 ${d} に色がある`);
    console.log(`[3] ${REGION_JA[region]} ${g} (${days.join('')}): 色 ${colored.size} 日、休み ${drop.length} 日 (${drop.join(' ')})${add.length ? `、曜日外 ${add.join(' ')}` : ''}`);
  }
}
// 井波・福野: 桃色は「収集休み」のセルにだけ付く
for (const region of ['inami', 'fukuno']) {
  for (const d of dates) {
    if (grid[region].colors[d] === null) continue;
    if (grid[region].colors[d] !== HOLIDAY_COLOR || !offDays[region].has(d)) {
      throw new Error(`${region} ${d}: 色 ${grid[region].colors[d]} は収集休みのセルではない`);
    }
  }
}

// ── 4. コース (地区の組) ごとの日程を組み立てる ──
// 福光の表: 組 → 日付 → 品目
const fmByGroup = new Map();
const addFm = (g, d, cats) => {
  if (!fmByGroup.has(g)) fmByGroup.set(g, new Map());
  const m = fmByGroup.get(g);
  m.set(d, [...new Set([...(m.get(d) || []), ...cats])]);
};
for (const [wd, v] of Object.entries(fmTables.diff)) {
  for (const x of v.res) addFm(`d-${wd}`, x.date, FUKUMITSU_RES_DIFF);
  for (const x of v.nb) addFm(`d-${wd}`, x.date, ['non_burnable']);
}
for (const [g, v] of Object.entries(fmTables.same)) {
  for (const x of v.main.dates) addFm(g, x.date, FUKUMITSU_RES_SAME);
  for (const x of v.pla.dates) addFm(g, x.date, ['plastic']);
}
if (fmTables.same_order.join() !== FUKUMITSU_SAME.map(([, g]) => g).join()) {
  throw new Error(`福光「収集日が同じ地区」の表の順が書き起こしと違う: ${fmTables.same_order}`);
}
const fmRed = [...Object.values(fmTables.diff).flatMap((v) => [...v.res, ...v.nb]),
  ...Object.values(fmTables.same).flatMap((v) => [...v.main.dates, ...v.pla.dates])].filter((x) => x.red);

function eventsOf(course) {
  const ev = new Map();
  for (const d of dates) {
    const cats = new Set();
    const { region } = course;
    // 燃えるごみ
    if (region === 'inokuchi') {
      const c = grid.inokuchi.colors[d];
      if (c !== null && !COLORS.ignore.has(c)) {
        const cs = COLORS.inokuchi[c];
        if (!cs) throw new Error(`inokuchi ${d}: 知らない色 ${c}`);
        cs.forEach((x) => cats.add(x));
      }
    } else if (Array.isArray(course.burn)) {
      if (course.burn.includes(dowOf(d)) && !offDays[region].has(d)) cats.add('burnable');
    } else if (colorGroup(region, d) === course.burn) {
      cats.add('burnable');
    }
    // 不燃・資源・プラ
    if (region === 'fukumitsu') {
      (fmByGroup.get(course.group)?.get(d) || []).forEach((x) => cats.add(x));
    } else if (region !== 'inokuchi' && course.group) {
      for (const [g, cs] of cellOf(region, d).labels) if (g === course.group) cs.forEach((x) => cats.add(x));
    }
    ev.set(d, CAT_ORDER.filter((x) => cats.has(x)));
  }
  return ev;
}

// 福野: 地区名一覧の行 → コース (燃えるごみの曜日 × 不燃・資源の組)
const FUKUNO_COURSES = new Map();
for (const [district, town, daySets] of FUKUNO_ROWS) {
  const group = FUKUNO_GROUP_EXCEPT[town] || FUKUNO_GROUP[district];
  if (!group) throw new Error(`福野: ${district} の組が無い`);
  for (const ds of daySets) {
    const burn = [...ds].map((c) => JA[c]);
    const id = `fukuno-${burn.map((x) => x.toLowerCase()).join('')}-${group}`;
    if (!FUKUNO_COURSES.has(id)) {
      FUKUNO_COURSES.set(id, { id, region: 'fukuno', name: `福野 ${[...ds].join('・')}/${group.toUpperCase()}`, burn, group, areas: [] });
    }
    const split = daySets.length > 1;
    const notes = [`${district}地区`];
    if (split) notes.push(`ステーションの場所によって燃えるごみの曜日が違う (${daySets.map((s) => [...s].join('・')).join(' / ')})`);
    if (FUKUNO_GROUP_EXCEPT[town]) notes.push('不燃・資源は福野二日町と合同 (資料の備考)');
    FUKUNO_COURSES.get(id).areas.push([split ? `${town}（${[...ds].join('・')}）` : town, notes.join('。'), town]);
  }
}

const ALL = [
  ...COURSES,
  ...FUKUNO_COURSES.values(),
  ...FUKUMITSU.map(([id, burn, group, areas]) => ({
    id, region: 'fukumitsu', burn, group, areas,
    name: `福光 ${burn === 'moth' ? '月・木' : '火・金'}/${group.startsWith('d-') ? '収集日が違う地区' : '収集日が同じ地区'} ${group}`,
  })),
];

// ── 5. 地区名の確認 ──
const squash = (s) => nfkc(s).replace(/\s+/g, '');
const baseOf = (name) => name.replace(/（.*）$/, '');
{
  const missing = [];
  const usedChars = new Set();
  for (const c of ALL) {
    const t = squash(c.region === 'fukuno' ? text.fukunoList : text[c.region]);
    for (const [name, , raw] of c.areas) {
      const n = raw || baseOf(name).replace(/地区$/, '');
      if (NAME_IN_PDF_EXEMPT[name]) continue;
      if (NAME_IN_PDF_CHARS[`${c.region}:${n}`]) {
        usedChars.add(`${c.region}:${n}`);
        if ([...squash(n)].some((ch) => !t.includes(ch))) missing.push(`${REGION_JA[c.region]}:${n} (文字)`);
        continue;
      }
      if (t.includes(squash(n)) === false) missing.push(`${REGION_JA[c.region]}:${n}`);
    }
  }
  for (const k of Object.keys(NAME_IN_PDF_CHARS)) if (!usedChars.has(k)) missing.push(`(NAME_IN_PDF_CHARS の ${k} は使われていない)`);
  if (missing.length) throw new Error(`PDF の文字に現れない地区名: ${missing.join(' ')}`);
  // 福野: 地区名一覧の曜日の数が書き起こしと一致する
  const want = {};
  for (const [, , ds] of FUKUNO_ROWS) for (const s of ds) { const k = [...s].join('・'); want[k] = (want[k] || 0) + 1; }
  const got = {};
  for (const m of text.fukunoList.matchAll(/(?<![・日月火水木金土])([日月火水木金土](?:・[日月火水木金土])+)(?![・日月火水木金土])/g)) got[m[1]] = (got[m[1]] || 0) + 1;
  if (JSON.stringify(Object.entries(want).sort()) !== JSON.stringify(Object.entries(got).sort())) {
    throw new Error(`福野の地区名一覧: 曜日の数が書き起こしと違う (書き起こし ${JSON.stringify(want)} / PDF ${JSON.stringify(got)})`);
  }
  console.log('[5] 地区名はすべて PDF の文字にある。福野の曜日の数:', JSON.stringify(got));
}

// ── 6. ABR (読み・町字ID) ──
const abr = (() => {
  const csv = execFileSync('unzip', ['-p', ABR_ZIP], { encoding: 'utf8', maxBuffer: 256 << 20 });
  const lines = csv.trim().split('\n');
  const h = lines[0].split(',');
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'machiaza_type', 'oaza_cho', 'oaza_cho_kana', 'post_code', 'status_flg']
    .map((n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return [n, i]; }));
  const byId = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0' || c[ix.machiaza_type] !== '1') continue;
    byId.set(c[ix.machiaza_id], { id: c[ix.machiaza_id], oaza: c[ix.oaza_cho], kana: c[ix.oaza_cho_kana], post: c[ix.post_code] });
  }
  return [...byId.values()];
})();
if (abr.length < 200) throw new Error(`ABR の南砺市の大字が少なすぎる (${abr.length})`);
const abrStat = { hit: 0, miss: 0 };
function areaOf(region, [name, note, raw]) {
  const base = raw || baseOf(name);
  const key = region === 'toga' ? `利賀村${base}` : base;
  const hits = abr.filter((r) => r.oaza === key && POST_PREFIX[region].some((p) => r.post.startsWith(p)));
  const notes = [REGION_JA[region], note].filter(Boolean).join('。');
  if (hits.length > 1) throw new Error(`ABR: ${key} が ${hits.length} 件`);
  if (hits.length === 0) { abrStat.miss++; return { name, note: notes }; }
  let kana = hits[0].kana;
  if (region === 'toga') {
    if (!kana.startsWith('トガムラ')) throw new Error(`ABR: ${key} の読み ${kana} が「トガムラ」で始まらない`);
    kana = kana.slice(4);
  }
  if (!/^[ァ-ヶー]+$/.test(kana)) throw new Error(`ABR: ${key} の読み "${kana}" が想定外`);
  abrStat.hit++;
  return { name, yomi: kata2hira(kana), machiaza_id: `${LG_CODE}-${hits[0].id}`, note: notes };
}
const sortAreas = (areas) => [
  ...areas.filter((a) => a.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0)),
  ...areas.filter((a) => !a.yomi),
];

// ── 7. コースごとに規則と overrides を作り、再展開を確かめる ──
const docs = [];
let totalAreas = 0, totalOverrides = 0;
const fallbacks = [];
for (const c of ALL) {
  const ev = eventsOf(c);
  const rules = deriveRules(dates, ev, CAT_ORDER);
  const { overrides, rules: finalRules, fallback } = computeOverrides(PERIOD, dates, rules, ev, CAT_ORDER);
  if (fallback.length) fallbacks.push(`${c.id}: ${fallback.join(',')}`);
  for (const n of OVERRIDE_NOTES) {
    const [region, group, date, cat, note] = n;
    if (c.region !== region || c.group !== group) continue;
    const hit = overrides.filter((o) => o.date === date && (cat === null ? o.cancelled : o.category === cat));
    if (hit.length !== 1) throw new Error(`${c.id} ${date} ${cat}: 注記を足す overrides の行が ${hit.length} 件`);
    hit[0].note = note;
    n.used = (n.used || 0) + 1;
  }
  const re = expandRange(PERIOD, finalRules, overrides, []);
  for (const d of dates) {
    const a = (re.get(d) || []).slice().sort().join();
    const b = ev.get(d).slice().sort().join();
    if (a !== b) throw new Error(`${c.id} ${d}: 再展開 [${a}] が PDF [${b}] と違う`);
  }
  const areas = sortAreas(c.areas.map((a) => areaOf(c.region, a)));
  const names = areas.map((a) => a.name);
  if (new Set(names).size !== names.length) throw new Error(`${c.id}: area 名が重複`);
  totalAreas += areas.length;
  totalOverrides += overrides.length;
  const src = c.region === 'fukuno' ? [PDFS.fukuno.file, FUKUNO_LIST.file] : [PDFS[c.region].file];
  docs.push(courseDoc({
    city: 'nanto',
    course: c.id,
    courseNameJa: c.name,
    areas: c.missing ? areas.map((a) => ({ ...a, note: `${a.note}。${c.missing}` })) : areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: urlOf(src[0]),
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: `${MODEL} (PDF の文字と塗りつぶしの色を座標で読み、規則と overrides の再展開が全 365 日で一致することを build で確かめた。` +
        `燃えるごみの色と曜日の食い違いは収集休みと★注記で全件説明がつく。PDF の目視との照合は meta.yaml)`,
    },
    rules: finalRules,
    overrides,
  }));
  console.log(`course ${c.id}: areas ${areas.length} / rules ${finalRules.length} / overrides ${overrides.length}`);
}
if (fallbacks.length) console.log(`[7] 週ごとの規則で表せず日付の列挙にした品目: ${fallbacks.join(' / ')}`);
console.log(`[6] ABR: 読み・町字ID あり ${abrStat.hit} / なし ${abrStat.miss}`);
console.log(`[8] 福光の表の赤文字 (振替) ${fmRed.length} 件: ${fmRed.map((x) => x.date).join(' ')}`);
for (const n of OVERRIDE_NOTES) if (!n.used) throw new Error(`注記 ${n.slice(0, 4).join(' ')} を足すコースが無い`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas / overrides ${totalOverrides}`);
