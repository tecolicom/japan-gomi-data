// 滑川市: 地区別カレンダー PDF 9 本 → course YAML (地区ごとに 1 コース)。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 規則は PDF の見出しの収集区分表 (テキスト層) から作る。休みは月の下の赤い注記 (書き写し) から作る。
// 暦の画像 (calendar.py が色で読む) は、規則 + 休みを全日展開したものと一致することを確かめるのに使う。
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
import { parseHeader, parseNote, imageEvents, splitTowns } from './parse.mjs';
import {
  CACHE, RESEARCH, PERIOD, FISCAL_YEAR, EDITION_JA, PDF_URL, DISTRICTS, CHIKU_HTML, NOTES,
  KINDS, VOCAB, CAT_ORDER, TOWN_DIFF,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/namerikawa');
const LG_CODE = '162060';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const kindOfCats = (cats) => Object.keys(VOCAB).filter((k) => VOCAB[k].every((c) => cats.includes(c)));

// ── 1. 資料が書き写したときの版か ──
for (const d of DISTRICTS) {
  const s = sha(readFileSync(join(RESEARCH, d.file)));
  if (s !== d.sha256) throw new Error(`${d.file} が書き写したときと違う (sha256 ${s})。注記と見本を読み直してから SHA を更新する`);
}
const chikuHtml = readFileSync(join(RESEARCH, CHIKU_HTML.file));
if (sha(chikuHtml) !== CHIKU_HTML.sha256) throw new Error(`${CHIKU_HTML.file} が取得したときと違う`);

// ── 2. PDF を読む (テキスト層 + 暦の画像) ──
const py = findPython(['pdfplumber', 'PIL', 'numpy']);
const read = JSON.parse(execFileSync(py, ['-I', join(HERE, 'calendar.py'), ...DISTRICTS.map((d) => join(RESEARCH, d.file))],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));

// ── 3. 地区の対応表 (8230.html) ──
// 町内会の一覧は、PDF とこの表で、TOWN_DIFF の 3 つを除いて一字一句同じこと
const chiku = new Map();
{
  const html = chikuHtml.toString('utf8');
  const re = /<td>\s*([^<]+地区)\s*<\/td>\s*<td>\s*(?:<p>)?([^<]+?)(?:<\/p>)?\s*<\/td>/g;
  for (const m of html.matchAll(re)) chiku.set(m[1].trim(), m[2].trim().split('、'));
  if (chiku.size !== DISTRICTS.length) throw new Error(`8230.html の地区が ${chiku.size} 件`);
  if (!html.includes('※住所ではありませんのでご注意ください。')) throw new Error('8230.html の注記「住所ではありません」が無い');
}
const spellToChiku = new Map(TOWN_DIFF.spelling.map((s) => [s.pdf, s.chiku]));

// ── 4. ABR (読みだけを使う。町内会は住所ではないので machiaza_id は付けない) ──
const { csvPath } = await downloadAbr({ pref: '16', cacheDir: CACHE });
const abr = parseAbrCsv(readFileSync(csvPath, 'utf8'), LG_CODE).filter((t) => t.chome_number === null);
const yomiOf = new Map();
for (const t of abr) {
  if (!t.kana) continue;
  if (yomiOf.has(t.oaza) && yomiOf.get(t.oaza) !== t.kana) throw new Error(`ABR: ${t.oaza} の読みが 2 通り`);
  yomiOf.set(t.oaza, t.kana);
}
if (yomiOf.size < 100) throw new Error(`ABR の滑川市の町字が ${yomiOf.size} 件しか無い`);

// ── 5. 地区ごとに規則・休みを作り、暦と照らす ──
const dates = periodDates(PERIOD);
const docs = [];
let totalAreas = 0, totalYomi = 0;
const seenTowns = new Set();
for (const d of DISTRICTS) {
  const r = read[d.file];
  if (r.title !== d.name) throw new Error(`${d.file}: 地区名 "${r.title}" (想定 ${d.name})`);
  if (!r.text.includes(EDITION_JA)) throw new Error(`${d.file}: 表題「${EDITION_JA}」が無い`);

  // 規則 (見出し)
  const head = parseHeader(r.text);
  const rules = [];
  for (const [kind, rule] of Object.entries(head)) {
    for (const category of VOCAB[kind]) rules.push({ category, ...JSON.parse(JSON.stringify(rule)) });
  }
  rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));

  // 休み (注記)。注記の付いた月と、画像で赤い注記がある月が一致すること
  const notes = NOTES[d.course];
  const offs = notes.flatMap((n) => parseNote(n.text, n.month, FISCAL_YEAR));
  const noteMonths = r.months.map((m, i) => (m.note_red > 0 ? ((i + 3) % 12) + 1 : null)).filter(Boolean);
  if (noteMonths.join() !== notes.map((n) => n.month).sort((a, b) => ((a + 8) % 12) - ((b + 8) % 12)).join()) {
    throw new Error(`${d.name}: 赤い注記のある月 ${noteMonths.join()} と書き写した注記の月 ${notes.map((n) => n.month).join()} が違う`);
  }
  const overrides = [];
  for (const o of offs) {
    const cats = categoriesOn(dateOf(o.date), rules, []);
    const kinds = kindOfCats(cats);
    if (kinds.length !== 1 || kinds[0] !== o.kind) {
      throw new Error(`${d.name} ${o.date}: 注記は ${KINDS[o.kind].ja} の休みだが、規則ではその日は [${kinds.map((k) => KINDS[k].ja)}]`);
    }
    // cancelled はその日の全品目を止める。この日の品目が注記の区分だけであることは上で確かめた
    overrides.push({ date: o.date, cancelled: true, note: `${KINDS[o.kind].ja}は休み (カレンダーの注記「${o.text.replace(/^※\s*/, '')}」)` });
  }
  overrides.sort((a, b) => (a.date < b.date ? -1 : 1));

  // 暦の画像と全日照合: 規則 + 休み の展開 == 画像の札、休みの日 == 画像の「収集しません」
  const img = imageEvents(r.months, FISCAL_YEAR);
  const re = expandRange(PERIOD, rules, overrides, []);
  let diff = 0;
  for (const day of dates) {
    const got = kindOfCats(re.get(day) || []).join();
    const e = img.get(day);
    const want = e ? e.kinds.join() : '';
    if (got !== want) { diff++; if (diff <= 5) console.error(`${d.name} ${day}: 規則+注記 [${got}] / 暦 [${want}]`); }
    const isOff = overrides.some((o) => o.date === day);
    if (isOff !== Boolean(e?.off)) { diff++; if (diff <= 5) console.error(`${d.name} ${day}: 注記の休み ${isOff} / 暦の「収集しません」 ${Boolean(e?.off)}`); }
  }
  if (diff) throw new Error(`${d.name}: 暦の画像と ${diff} 日食い違う`);

  // 自己検証: 規則 + 休止の再展開が、ここで直接組み立てた日程と一致する
  const direct = new Map();
  for (const day of dates) {
    if (overrides.some((o) => o.date === day)) continue;
    const cats = categoriesOn(dateOf(day), rules, []);
    if (cats.length) direct.set(day, cats.slice().sort());
  }
  const a = JSON.stringify([...re].map(([k, c]) => [k, [...c].sort()]));
  if (a !== JSON.stringify([...direct])) throw new Error(`${d.name}: 再展開が一致しない`);

  // 町内会
  const towns = splitTowns(r.towns);
  const want = chiku.get(d.name);
  if (!want) throw new Error(`8230.html に ${d.name} が無い`);
  const areas = [];
  for (const raw of towns) {
    const moved = TOWN_DIFF.moved.find((m) => m.pdfLabel === raw);
    const name = moved ? moved.town : raw;
    if (seenTowns.has(name)) throw new Error(`町内会 ${name} が 2 つの地区に載る`);
    seenTowns.add(name);
    const area = { name };
    // 読みは ABR の同名の町字から。「常盤町1区」のように番号の区が付く町内会は、丁目と同じく
    // ベースの町名 (常盤町) で引き、番号を添える (有定町1丁目 → ありさだちょう1 と同じ形)
    const numbered = /^(.+?)(\d)区$/.exec(name);
    const y = yomiOf.get(name) ?? (numbered && yomiOf.has(numbered[1]) ? `${yomiOf.get(numbered[1])}${numbered[2]}` : null);
    if (y) { area.yomi = y; totalYomi++; }
    if (moved) {
      if (moved.course !== d.course) throw new Error(`${name}: 想定と違う地区 ${d.name} に載る`);
      if (!chiku.get(moved.chiku)?.includes(name)) throw new Error(`8230.html の ${moved.chiku} に ${name} が無い`);
      area.note = `地区は${moved.chiku} (市の地区の対応表)。ごみの収集は${d.name}の日程`;
    } else {
      const inChiku = spellToChiku.get(name) ?? name;
      if (!want.includes(inChiku)) throw new Error(`${d.name}: PDF の町内会 ${name} が 8230.html の同じ地区に無い`);
    }
    areas.push(area);
  }
  // 逆向き: 8230.html の町内会がすべて PDF のどこかに載る (地区をまたいで移るのは TOWN_DIFF.moved だけ)
  for (const t of want) {
    const pdfName = [...spellToChiku].find(([, c]) => c === t)?.[0] ?? t;
    const mv = TOWN_DIFF.moved.find((m) => m.town === t && m.chiku === d.name);
    if (mv) continue;
    if (!towns.includes(pdfName)) throw new Error(`${d.name}: 8230.html の ${t} が PDF に無い`);
  }
  totalAreas += areas.length;
  // 並びは読みの昇順 (コードポイント順)。読みの無いものは PDF の掲載順で後ろに置く
  const withYomi = areas.filter((x) => x.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0));
  const sortedAreas = [...withYomi, ...areas.filter((x) => !x.yomi)];

  docs.push(courseDoc({
    city: 'namerikawa',
    course: d.course,
    courseNameJa: d.name,
    areas: sortedAreas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: PDF_URL(d.file),
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (規則は PDF の見出しの収集区分表、休みは月の下の赤い注記の書き写しから作り、` +
        '暦の画像の札と「収集しません」の印を色で読んだものと 365 日すべて一致することを確かめた。' +
        '各地区 1 か月を目で読んだ見本とも一致。町内会は市の地区の対応表と照合。詳細は meta.yaml)',
    },
    rules,
    overrides,
  }));
  console.log(`course ${d.course} (${d.name}): areas ${areas.length} (yomi ${areas.filter((x) => x.yomi).length}) / overrides ${overrides.length} / 暦と ${dates.length} 日一致`);
}
// 対応表の町内会がすべて、どれかのコースに入る
const allChiku = [...chiku.values()].flat().map((t) => [...spellToChiku].find(([, c]) => c === t)?.[0] ?? t);
for (const t of allChiku) if (!seenTowns.has(t)) throw new Error(`8230.html の ${t} がどのコースにも無い`);
if (allChiku.length !== seenTowns.size) throw new Error(`町内会の数: 対応表 ${allChiku.length} / PDF ${seenTowns.size}`);

console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas (yomi ${totalYomi})`);
