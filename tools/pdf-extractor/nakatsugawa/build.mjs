// 中津川市: 年間表 PDF の数字の読み取り (extract.py) + 地区の対応表 (sources.mjs) → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import {
  HERE, CACHE, PERIOD, EDITION_JA, PDF, COURSES, KIND2CATS, MONTHS, YEAREND_BURNABLE_OFF,
} from './sources.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'gifu', 'nakatsugawa');
const CAT_ORDER = ['burnable', 'non_burnable', 'pet_bottle', 'beverage_can', 'glass_bottle', 'hazardous', 'metal'];
const WD = { 日: 0, 月: 1, 火: 2, 水: 3, 木: 4, 金: 5, 土: 6 };
const pad = (n) => String(n).padStart(2, '0');

const VERIFIED_BY =
  'claude-opus-5-5(中津川市「ごみ収集カレンダー」令和8年度 中津地区・恵北地区の年間表 PDF。' +
  '数字がアウトライン図形のため、字の形を目で数字を付けた見本と比べて読む。' +
  'expandRange 再展開で全365日を自己照合。英語版 PDF (別組版・テキスト層あり) と全コース全日で照合。' +
  '年末年始は「年末年始業務のご案内」ページと照合)';

// 実在する日付か (2/30 のような読み違いを落とす)
function isoOf(col, day) {
  const { year, month } = MONTHS[col];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!(day >= 1 && day <= last)) throw new Error(`${year}年${month}月に ${day} 日は無い`);
  return `${year}-${pad(month)}-${pad(day)}`;
}

const py = findPython(['pdfplumber', 'PIL', 'numpy']);
const tables = {};
for (const which of ['nakatsu', 'keihoku']) {
  const raw = execFileSync(py, [join(HERE, 'extract.py'), join(CACHE, PDF[which].file), which],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  tables[which] = JSON.parse(raw).rows;
  const want = COURSES.filter((c) => c.pdf === which).reduce((n, c) => n + c.rows.length, 0);
  if (tables[which].length !== want) throw new Error(`${which}: 表の行が ${tables[which].length} (地区の対応表では ${want})`);
}

// ABR 町字 (大字) と名前が完全に一致する area にだけ yomi / machiaza_id を付ける
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
function area(a) {
  const { name, note } = typeof a === 'string' ? { name: a } : a;
  const hits = abr.filter((t) => t.oaza === name && t.chome_number == null);
  const out = { name };
  if (hits.length === 1) {
    if (hits[0].kana) out.yomi = hits[0].kana;
    out.machiaza_id = `${hits[0].lg}-${hits[0].id}`;
  } else if (hits.length > 1) throw new Error(`ABR に ${name} が ${hits.length} 件`);
  if (note) out.note = note;
  return out;
}
const byYomi = (a, b) => (a.yomi ?? '￿' + a.name) < (b.yomi ?? '￿' + b.name) ? -1 : 1;

const dates = periodDates(PERIOD);
const cursor = { nakatsu: 0, keihoku: 0 };
const docs = [];
for (const c of COURSES) {
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  // 燃えるごみ: 曜日どおり (祝日も収集)。年末年始の休業日だけ外す
  const off = [];
  for (const d of dates) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay();
    if (!c.burnable.map((w) => WD[w]).includes(wd)) continue;
    if (d >= YEAREND_BURNABLE_OFF.from && d <= YEAREND_BURNABLE_OFF.to) { off.push(d); continue; }
    events[d].push('burnable');
  }
  // 表の行
  for (const kind of c.rows) {
    const row = tables[c.pdf][cursor[c.pdf]++];
    const cats = KIND2CATS[kind];
    if (!cats) throw new Error(`${c.name}: 未知の行の種類 ${kind}`);
    const filled = row.cells.filter((v) => v != null).length;
    // 有害ごみ (恵北) と拠点の有害ごみは 3 か月に 1 回、ほかは毎月
    if (!(filled === 12 || (filled === 4 && (kind === 'HZ' || kind === 'SITE')))) {
      throw new Error(`${c.name} ${kind}: 日の入ったマスが ${filled} (top=${row.top})`);
    }
    row.cells.forEach((day, col) => {
      if (day == null) return;
      const d = isoOf(col, day);
      for (const cat of cats) {
        if (events[d].includes(cat)) throw new Error(`${c.name} ${d}: ${cat} が 2 行に出る`);
        events[d].push(cat);
      }
    });
  }

  const { rules } = classifyRules({ dates, events, catOrder: CAT_ORDER });
  // 同じ行の品目は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  for (const cats of Object.values(KIND2CATS)) {
    const rs = rules.filter((r) => cats.includes(r.category) && r.pattern === 'monthly_specific');
    for (const r of rs.slice(1)) if (r.dates.join() === rs[0].dates.join()) r.dates = rs[0].dates;
  }
  // 規則と実日付の食い違いは、燃えるごみの年末年始休業だけを許す
  const overrides = [];
  for (const d of dates) {
    const predicted = categoriesOn(new Date(d + 'T00:00:00'), rules, []).slice().sort().join(',');
    const actual = [...events[d]].sort().join(',');
    if (predicted === actual) continue;
    if (off.includes(d)) { overrides.push({ date: d, cancelled: true, note: '年末年始休業 (燃えるごみ)' }); continue; }
    throw new Error(`${c.name} ${d}: 規則 [${predicted}] と表 [${actual}] が食い違う`);
  }
  if (overrides.length !== off.length) throw new Error(`${c.name}: 年末年始の休業 ${off.length} 日に対し overrides ${overrides.length}`);
  // 自己検証: rules + overrides の再展開が実日付と全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`${c.name} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }

  docs.push(courseDoc({
    city: 'nakatsugawa',
    course: String(c.id),
    courseNameJa: c.name,
    areas: c.areas.map(area).sort(byYomi),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: PDF[c.pdf].url,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern}`).join(' ');
  console.log(`${c.id} ${c.name.slice(0, 12)}: areas ${c.areas.length} / overrides ${overrides.length} / ${summary}`);
}
for (const w of Object.keys(cursor)) if (cursor[w] !== tables[w].length) throw new Error(`${w}: 使わなかった行がある`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
