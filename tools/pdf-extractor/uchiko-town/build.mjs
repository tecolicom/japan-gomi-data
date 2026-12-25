// 内子町: 「令和８年 ごみ収集日程表」管内ごとの PDF 5 本 (extract.py) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { WEEKDAYS_JA, readCenter, resourceTables, weeklyRows, parseDays, parseSkip, expectedDates } from './read.mjs';
import { CACHE, PERIOD, YEAR, EDITION_JA, SCHEDULE_URL, FILES, CENTERS, COURSES, DATE_ITEMS, WEEKLY_SECTIONS, CAT_ORDER, CENTER_NOTES } from './sources.mjs';
import { parseCalendarLinks } from './parse.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/ehime/uchiko-town');
const MODEL = 'claude-opus-5-5';
const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const VERIFIED_BY =
  `${MODEL} (内子町「令和８年 ごみ収集日程表」の管内ごとの PDF 5 本のテキスト層から表を読み、` +
  '資源ごみ・燃えないごみの表の全日付 (5 管内 15 表 × 4 行 × 12 か月 = 720 個) が見出しの「第n○曜日」と ※ の注記どおりであること、' +
  '週の表の「収集しない日」がその行の曜日であることを確かめた。規則の再展開が読み取りの全 365 日と一致することを自己照合。' +
  '日程表と独立に日付を並べた公開資料は無い (独立照合なし)。地区の割り当ては表の書き方を読んで手で対応させた。詳細は meta.yaml)';

const pyExec = promisify(execFile);
const dates = periodDates(PERIOD);
if (dates[0] !== `${YEAR}-01-01` || dates.at(-1) !== `${YEAR}-12-31`) throw new Error(`PERIOD ${PERIOD} が ${YEAR} 年と合わない`);

// ── 1. ページのリンク: 管内 → PDF ──
const links = parseCalendarLinks(readFileSync(join(CACHE, FILES.page), 'utf8'));
if (links.length !== CENTERS.length) throw new Error(`ページの PDF のリンクが ${links.length} 本`);
const pdfUrl = new Map(CENTERS.map((c) => {
  const l = links.filter((x) => x.name === c.link);
  if (l.length !== 1) throw new Error(`「${c.link}」のリンクが ${l.length} 本`);
  return [c.key, new URL(l[0].href, SCHEDULE_URL).href];
}));

// ── 2. PDF を読む ──
const py = await findPython(['pdfplumber']);
mkdirSync(join(CACHE, 'extracted'), { recursive: true });
const centers = new Map();
for (const c of CENTERS) {
  const { stdout } = await pyExec(py, ['-I', join(HERE, 'extract.py'), join(CACHE, c.file)], { maxBuffer: 1 << 26 });
  writeFileSync(join(CACHE, 'extracted', `${c.key}.json`), stdout);
  centers.set(c.key, readCenter(c, JSON.parse(stdout)));
}

// ── 3. 表 → 日付。コースが指す行・表を引き、使われない行・表が無いことを確かめる ──
const used = new Set();
function weeklyRow(course, section) {
  const key = course[section];
  if (!key) return null;
  const rows = weeklyRows(centers.get(course.center), section).filter((r) => r.districts === key);
  if (rows.length !== 1) throw new Error(`${course.id}: ${section} の行「${key}」が ${rows.length} 件`);
  used.add(rows[0]);
  return rows[0];
}
function resourceTable(course) {
  const tables = resourceTables(centers.get(course.center)).filter((t) => t.key === course.resource);
  if (tables.length !== 1) throw new Error(`${course.id}: 資源の表「${course.resource}」が ${tables.length} 件`);
  used.add(tables[0]);
  return tables[0];
}

const docs = [];
const summary = [];
const areaNames = new Set();
let totalAreas = 0;
let checkedCells = 0;
for (const course of COURSES) {
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  const skipNote = {};
  // 週の表 (生ごみ・燃えるごみ)
  for (const [heading, cat] of Object.entries(WEEKLY_SECTIONS)) {
    const section = cat === 'kitchen' ? 'kitchen' : 'burnable';
    const row = weeklyRow(course, section);
    if (!row) continue;
    const days = parseDays(row.days);
    const skip = parseSkip(row.skip, YEAR);
    for (const s of skip) {
      const wd = new Date(`${s}T00:00:00Z`).getUTCDay();
      if (!days.includes(wd)) throw new Error(`${course.id}: ${heading} の収集しない日 ${s} が ${row.days} でない`);
      skipNote[s] = `日程表の「収集しない日」(${heading.slice(1)})`;
    }
    for (const d of dates) {
      if (days.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !skip.includes(d)) events[d].push(cat);
    }
  }
  // 資源ごみ・燃えないごみの表
  const table = resourceTable(course);
  const shifted = new Set();
  for (const row of table.rows) {
    const cats = DATE_ITEMS[row.item];
    if (!cats) throw new Error(`${course.id}: 資源の表の品目「${row.item}」を知らない`);
    const exp = expectedDates(row, course.shifts ?? [], table, YEAR);
    row.cells.forEach((cell, i) => {
      const got = `${YEAR}-${String(i + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
      if (got !== exp[i].date) throw new Error(`${course.id}: ${row.item} ${i + 1}月 表 ${got} / 「${row.rule}」と注記から ${exp[i].date}`);
      if (cell.mark !== exp[i].shifted) throw new Error(`${course.id}: ${row.item} ${got} の ※ の有無 (${cell.mark}) が注記と合わない`);
      if (exp[i].shifted) {
        shifted.add(got);
        skipNote[exp[i].from] ??= `日程表の※ (この日の${row.item.replace(/白色トレイ.*$/, '…')}は ${got} にずらした)`;
      }
      for (const c of cats) events[got].push(c);
      checkedCells++;
    });
  }

  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER, foldMonthlyNth: true });
  const overrides = [];
  for (const d of dates) {
    const exp = categoriesOn(new Date(`${d}T00:00:00`), rules, []).sort();
    const got = [...events[d]].sort();
    if (exp.join() === got.join()) continue;
    if (!got.length) {
      if (!skipNote[d]) throw new Error(`${course.id}: ${d} が規則では収集日だが、収集しない理由が表に無い`);
      overrides.push({ date: d, cancelled: true, note: skipNote[d] });
      continue;
    }
    const weekly = new Set(rules.filter((r) => r.pattern === 'weekly' && categoriesOn(new Date(`${d}T00:00:00`), [r], []).length)
      .map((r) => r.category));
    if ([...weekly].some((w) => !got.includes(w))) throw new Error(`${course.id}: ${d} は毎週の品目が休みで、ほかの品目がある。overrides で表せない`);
    if (!shifted.has(d) && got.some((g) => !weekly.has(g))) {
      // 第n の規則から外れる日は ※ の振替日だけのはず
      throw new Error(`${course.id}: ${d} が規則と違うが ※ の振替日でない`);
    }
    for (const cat of got.filter((g) => !weekly.has(g))) overrides.push({ date: d, category: cat, note: '日程表の※ (休みの日を避けて 1 週ずらした・別の日にした収集日)' });
  }
  const re = expandRange(PERIOD, rules, overrides);
  for (const d of dates) {
    const a = [...(re.get(d) ?? [])].sort().join(), b = [...events[d]].sort().join();
    if (a !== b) throw new Error(`${course.id}: ${d} の再展開 [${a}] が読み取り [${b}] と違う`);
  }

  const areas = course.areas.map((a) => (typeof a === 'string' ? { name: a } : { ...a }));
  for (const a of areas) {
    if (areaNames.has(a.name)) throw new Error(`area「${a.name}」が 2 つのコースにある`);
    areaNames.add(a.name);
  }
  totalAreas += areas.length;
  docs.push(courseDoc({
    city: 'uchiko-town',
    course: course.id,
    courseNameJa: course.name,
    areas,
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: SCHEDULE_URL,
      pdf_url: pdfUrl.get(course.center),
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  summary.push(`${course.id} ${course.name}: areas ${areas.length} / ${rules.map((r) => `${r.category}:${r.pattern}`).join(' ')} / overrides ${overrides.length}`);
}

for (const [key, x] of centers) {
  for (const section of ['kitchen', 'burnable']) {
    for (const r of weeklyRows(x, section)) if (!used.has(r)) throw new Error(`${key}: ${section} の行「${r.districts}」をどのコースも使っていない`);
  }
  for (const t of resourceTables(x)) {
    if (!used.has(t)) throw new Error(`${key}: 資源の表「${t.key}」をどのコースも使っていない`);
    for (const n of t.notes) if (!t.usedNotes.has(n)) throw new Error(`${key}: 資源の表「${t.key}」の注記「${n}」をどのコースの shifts も使っていない`);
  }
  const want = CENTER_NOTES[key] ?? [];
  if (x.notes.join('\n') !== want.join('\n')) throw new Error(`${key}: 表の外の（注）が sources.mjs の CENTER_NOTES と違う: ${x.notes.join(' / ')}`);
}
console.log(summary.join('\n'));
console.log(`資源の表の日付 ${checkedCells} 個 (コースごと) が「第n○曜日」と ※ の注記どおり。曜日: ${WEEKDAYS_JA.join('')}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas`);
