// 上市町: 収集カレンダー PDF (上半期・下半期) + ごみの出し方 PDF → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 規則は凡例の枠 (札の記号ごとの収集曜日と対象の地区) から作る。area ごとに可燃・不燃・プラ・資源の札を 1 つずつ集め、
// 札の組み合わせが同じ area を 1 コースにまとめる。凡例の下の欄の 2 地区 (白萩東部・大岩の浅生と塩谷) は欄の日程で 1 コースずつ。
// 休みは暦のマスの「収集なし」、祝日の特別収集は「のみ」(ごみの出し方の特別収集日と一致すること) から作る。
// 最後に、規則 + 休みを 365 日に展開したものが、暦のマスの札とすべての日で一致することを確かめる。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import { downloadAbr, parseAbrCsv } from '../../_lib/abr.mjs';
import { parseHead, parseBox, areasOf, ALL_AREAS, cellsByDate, specialBurnableDays, squash } from './parse.mjs';
import {
  CACHE, RESEARCH, PERIOD, FISCAL_YEAR, EDITION_JA, SCHEDULE_URL, CALENDARS, GUIDE, DISTRICTS,
  KINDS, KIND_ORDER, CAT_ORDER, NO_SHIGEN, SPECIAL,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/kamiichi-town');
const LG_CODE = '163228';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const kindOf = (code) => code.slice(0, 2);
const sortRules = (rules) => rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));
const rulesFor = (kind, rule) => KINDS[kind].cats.map((category) => ({ category, ...structuredClone(rule) }));

// ── 1. 資料が書き写したときの版か ──
for (const f of [...CALENDARS, GUIDE]) {
  const s = sha(readFileSync(join(RESEARCH, f.file)));
  if (s !== f.sha256) throw new Error(`${f.file} が書き写したときと違う (sha256 ${s})。sources.mjs の地区の一覧を読み直してから SHA を更新する`);
}

// ── 2. PDF を読む (テキスト層) ──
const py = findPython(['pdfplumber']);
const run = (args) => JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const read = run(CALENDARS.map((c) => join(RESEARCH, c.file)));
const guide = run(['--lines', join(RESEARCH, GUIDE.file)])[GUIDE.file];

for (const c of CALENDARS) {
  const r = read[c.file];
  if (!r.title.startsWith(EDITION_JA) || !r.title.includes(`（${c.half}）`)) throw new Error(`${c.file}: 表題 "${r.title}"`);
  if (r.months.map((m) => m.month).join() !== c.months.join()) throw new Error(`${c.file}: 月 ${r.months.map((m) => m.month)}`);
}
// 凡例と欄は上半期・下半期で同じであること (違えば半期ごとに規則を分ける必要がある)
const [r1, r2] = CALENDARS.map((c) => read[c.file]);
if (JSON.stringify(r1.boxes) !== JSON.stringify(r2.boxes)) throw new Error('凡例が上半期と下半期で違う');
if (JSON.stringify(r1.bottom) !== JSON.stringify(r2.bottom)) throw new Error('凡例の下の欄が上半期と下半期で違う');

// ── 3. 凡例 → 札ごとの規則と、area ごとの札 ──
const codeRule = new Map();
const areaCodes = new Map(ALL_AREAS.map((a) => [a.name, {}]));
for (const b of r1.boxes) {
  if (codeRule.has(b.code)) throw new Error(`凡例の枠 ${b.code} が 2 つ`);
  codeRule.set(b.code, parseHead(b.head));
  for (const name of parseBox(b.text)) {
    const k = kindOf(b.code), slot = areaCodes.get(name);
    if (slot[k]) throw new Error(`${name} に ${k} の札が 2 つ (${slot[k]}・${b.code})`);
    slot[k] = b.code;
  }
}
const wantCodes = ['可燃A', '可燃B', '不燃A', '不燃B', '不燃C', 'プラA', 'プラB', 'プラC', 'プラD', 'プラE', '資源A', '資源B', '資源C'];
if ([...codeRule.keys()].sort().join() !== wantCodes.sort().join()) throw new Error(`凡例の札 ${[...codeRule.keys()]}`);

// 凡例の下の欄
{
  const [l0, l1, l2] = r1.bottom.map(squash);
  const want0 = '収集地区' + SPECIAL.map((s) => `◇${s.district}（${s.units.join('、')}）`).join('');
  if (r1.bottom.length !== 3 || l0 !== want0 || l1 !== '可燃・不燃・プラスチック・資源物すべて収集します。' || l2 !== '収集日程' + SPECIAL.map((s) => s.text).join('')) {
    throw new Error(`凡例の下の欄が想定と違う: ${JSON.stringify(r1.bottom)}`);
  }
}
const specialNames = new Set(SPECIAL.flatMap((s) => s.units));
for (const [name, slot] of areaCodes) {
  const n = Object.keys(slot).length;
  if (specialNames.has(name)) { if (n) throw new Error(`${name} は欄の地区なのに凡例に札がある`); continue; }
  for (const k of ['可燃', '不燃', 'プラ']) if (!slot[k]) throw new Error(`${name} に ${k} の札が無い`);
  if (!slot.資源 !== NO_SHIGEN.includes(name)) throw new Error(`${name}: 資源の札 ${slot.資源 ?? 'なし'} (資源の札が無いと想定したのは ${NO_SHIGEN})`);
}

// ── 4. 暦のマス、休み、特別収集日 ──
const dates = periodDates(PERIOD);
const cells = cellsByDate([...r1.months, ...r2.months], FISCAL_YEAR);
if (cells.size !== dates.length || dates.some((d) => !cells.has(d))) throw new Error(`暦のマスが ${cells.size} 日分 (期間は ${dates.length} 日)`);
const special = specialBurnableDays(guide, FISCAL_YEAR);
const nomiDays = dates.filter((d) => cells.get(d).nomi);
if (nomiDays.join() !== special.join()) throw new Error(`暦の「のみ」${nomiDays} と、ごみの出し方の特別収集日 ${special} が違う`);
const nashiDays = dates.filter((d) => cells.get(d).nashi);
for (const d of dates) {
  const c = cells.get(d), dow = dateOf(d).getDay();
  if (c.nashi && c.nomi) throw new Error(`${d}: 「収集なし」と「のみ」の両方`);
  if (c.nashi && c.codes.length) throw new Error(`${d}: 「収集なし」に札 ${c.codes}`);
  if (c.nomi && !c.codes.every((x) => kindOf(x) === '可燃')) throw new Error(`${d}: 「のみ」に可燃以外の札 ${c.codes}`);
  // 平日の赤い日 (祝日・振替休日) は「収集なし」か「のみ」のどちらか
  if (c.red && dow >= 1 && dow <= 5 && !c.nashi && !c.nomi) throw new Error(`${d}: 平日の赤い日に印が無い`);
  if ((dow === 0 || dow === 6) && (c.codes.length || c.nashi || c.nomi)) throw new Error(`${d}: 土日に札か印がある`);
  if (c.nashi && !c.red && !/-12-3[01]$/.test(d)) throw new Error(`${d}: 赤くない「収集なし」(想定は 12/30・12/31 だけ)`);
}

// 札の水準で、暦のマスと凡例の曜日が全日一致すること (「収集なし」は札 0、「のみ」は可燃の札だけ)
{
  let diff = 0;
  for (const d of dates) {
    const c = cells.get(d);
    let want = wantCodes.filter((code) => categoriesOn(dateOf(d), [{ category: code, ...codeRule.get(code) }], []).length);
    if (c.nashi) want = [];
    if (c.nomi) want = want.filter((x) => kindOf(x) === '可燃');
    if (want.join() !== [...c.codes].sort().join()) { diff++; if (diff <= 5) console.error(`${d}: 凡例の曜日 [${want}] / 暦 [${c.codes}]`); }
  }
  if (diff) throw new Error(`暦のマスと凡例の曜日が ${diff} 日食い違う`);
}

// ── 5. ABR (読みだけを使う。地区の名前が町字の範囲と同じだという資料は無いので machiaza_id は付けない) ──
const { csvPath } = await downloadAbr({ pref: '16', cacheDir: CACHE });
const yomiOf = new Map();
for (const t of parseAbrCsv(readFileSync(csvPath, 'utf8'), LG_CODE)) {
  if (t.chome_number !== null || !t.kana) continue;
  if (yomiOf.has(t.oaza) && yomiOf.get(t.oaza) !== t.kana) throw new Error(`ABR: ${t.oaza} の読みが 2 通り`);
  yomiOf.set(t.oaza, t.kana);
}
if (yomiOf.size < 100) throw new Error(`ABR の上市町の町字が ${yomiOf.size} 件しか無い`);
function areaDoc(a) {
  const out = { name: a.name };
  if (a.unit) {
    // 「天神町1区」はベースの町名 (天神町) の読みに番号を添える (滑川市の「常盤町1区」と同じ)。班で分けた所はベースの読み
    const numbered = /^(.+?)(\d)区$/.exec(a.unit);
    const y = yomiOf.get(a.unit) ?? (numbered && yomiOf.has(numbered[1]) ? `${yomiOf.get(numbered[1])}${numbered[2]}` : null);
    if (y) out.yomi = y;
  }
  const notes = [];
  if (a.name === '北島（8・9班を除く）') notes.push('凡例のプラBは「北島1〜7班」と書く。北島は 1〜9 班と読んだ (町に未確認)');
  if (!a.unit) notes.push('カレンダーの凡例は地区名だけで書く (地区に入る集落・町内会の一覧は無い)');
  if (NO_SHIGEN.includes(a.name)) notes.push('資源物の収集日はカレンダーの凡例に無い (町に未確認)');
  if (notes.length) out.note = notes.join('。');
  return out;
}
const sortAreas = (areas) => {
  const y = areas.filter((x) => x.yomi).sort((p, q) => (p.yomi < q.yomi ? -1 : p.yomi > q.yomi ? 1 : 0));
  return [...y, ...areas.filter((x) => !x.yomi)];
};

// ── 6. コース ──
const courses = new Map();
for (const a of ALL_AREAS) {
  if (specialNames.has(a.name)) continue;
  const slot = areaCodes.get(a.name);
  const codes = KIND_ORDER.map((k) => slot[k]).filter(Boolean);
  const id = codes.map((c) => ({ 可燃: 'k', 不燃: 'f', プラ: 'p', 資源: 's' }[kindOf(c)] + c.slice(2).toLowerCase())).join('-');
  if (!courses.has(id)) {
    courses.set(id, {
      id, nameJa: codes.join('・'), codes,
      rules: sortRules(codes.flatMap((c) => rulesFor(kindOf(c), codeRule.get(c)))),
      areas: [],
    });
  }
  courses.get(id).areas.push(a);
}
for (const s of SPECIAL) {
  const d = DISTRICTS.find((x) => x.name === s.district);
  const areas = areasOf(d).filter((a) => s.units.includes(a.unit));
  courses.set(s.course, {
    id: s.course, nameJa: `${s.district}（${s.units.join('、')}）`, codes: null,
    rules: sortRules(KIND_ORDER.flatMap((k) => rulesFor(k, parseHead(s.text)))),
    areas,
  });
}

const NOTE_NASHI = '収集なし (カレンダーの印。土曜日・日曜日・収集なしの祝休日はすべてのごみ収集がありません)';
const NOTE_NOMI_OFF = '燃やせるごみの特別収集日 (カレンダーの「可燃のみ」。対象地区の燃やせるごみだけを収集し、ほかの収集はない)';
const NOTE_NOMI = '燃やせるごみの特別収集日 (カレンダーの「可燃のみ」。燃やせるごみだけを収集する)';
const docs = [];
let totalAreas = 0, totalYomi = 0;
for (const c of courses.values()) {
  const overrides = [];
  for (const d of dates) {
    const cell = cells.get(d);
    const cats = categoriesOn(dateOf(d), c.rules, []);
    if (!cats.length) continue;
    if (cell.nashi) overrides.push({ date: d, cancelled: true, note: NOTE_NASHI });
    else if (cell.nomi) {
      const burn = c.codes && cell.codes.includes(c.codes[0]);
      if (!burn) overrides.push({ date: d, cancelled: true, note: NOTE_NOMI_OFF });
      else if (cats.length > 1) overrides.push({ date: d, category: 'burnable', note: NOTE_NOMI });
    }
  }
  // 全日照合: 規則 + 休み の展開 == 暦のマスの、このコースの札 (欄の 2 コースは欄の日程から「収集なし」の日を除いたもの)
  const re = expandRange(PERIOD, c.rules, overrides, []);
  let diff = 0;
  for (const d of dates) {
    const got = [...(re.get(d) || [])].sort().join();
    let want;
    if (c.codes) {
      want = cells.get(d).codes.filter((x) => c.codes.includes(x)).flatMap((x) => KINDS[kindOf(x)].cats).sort().join();
    } else {
      want = cells.get(d).nashi || cells.get(d).nomi ? '' : categoriesOn(dateOf(d), c.rules, []).sort().join();
    }
    if (got !== want) { diff++; if (diff <= 5) console.error(`${c.id} ${d}: 規則+休み [${got}] / 暦 [${want}]`); }
  }
  if (diff) throw new Error(`${c.id}: 暦と ${diff} 日食い違う`);

  const areas = sortAreas(c.areas.map(areaDoc));
  totalAreas += areas.length;
  totalYomi += areas.filter((x) => x.yomi).length;
  docs.push(courseDoc({
    city: 'kamiichi-town',
    course: c.id,
    courseNameJa: c.nameJa,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: SCHEDULE_URL,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (規則はカレンダーの凡例の枠 (札の記号ごとの曜日と地区) ${c.codes ? '' : 'の下の欄 '}から作り、` +
        '休みは暦のマスの「収集なし」と「可燃のみ」から作った。規則 + 休みを 365 日に展開したものが暦のマスの札とすべての日で一致することを確かめた。' +
        '「可燃のみ」の日はごみの出し方の特別収集日と一致。詳細は meta.yaml)',
    },
    rules: c.rules,
    overrides,
  }));
  console.log(`course ${c.id} (${c.nameJa}): areas ${areas.length} (yomi ${areas.filter((x) => x.yomi).length}) / overrides ${overrides.length} / 暦と ${dates.length} 日一致`);
}
if (totalAreas !== ALL_AREAS.length) throw new Error(`area ${totalAreas} / 一覧 ${ALL_AREAS.length}`);
console.log(`収集なし ${nashiDays.length} 日 / 可燃のみ ${nomiDays.length} 日`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas (yomi ${totalYomi})`);
