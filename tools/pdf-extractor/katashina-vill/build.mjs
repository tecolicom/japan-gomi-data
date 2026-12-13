// 片品村: 転記した日程表 + 内閣府の祝日 + 広報 12 月号の年末年始表 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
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
import { kata2hira } from '../../_lib/abr.mjs';
import { parseFootnotes, parseBurnable, parseNth, parseResource, parseHolidays, parseYearend } from './parse.mjs';
import {
  CACHE, FILES, PERIOD, FISCAL_YEAR, EDITION_JA, SCHEDULE_PDF, SCHEDULE_PDF_SHA256, YEAREND_PAGE,
  RULE_LINES, YEAREND_BANNER, STATION_TABLE, STATION_FOOTNOTES, RESOURCE_HEADING, RESOURCE_DATES,
  COLUMN_MAP, CAT_ORDER, courseOf, KOAZA_PARENT, YOMI_FIX,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/gunma/katashina-vill');
const LG_CODE = '104434';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

// ── 1. 一次ソースが転記したときの版か ──
const pdf = readFileSync(join(CACHE, FILES.schedule));
const sha = createHash('sha256').update(pdf).digest('hex');
if (sha !== SCHEDULE_PDF_SHA256) {
  throw new Error(`日程表 PDF が転記時と違う (sha256 ${sha})。画像 PDF なので転記 (sources.mjs) をやり直してから SHA を更新する`);
}

// ── 2. 日程に効く注意書きが、想定した文のままか ──
// 文が変わったら、下の祝日・年末年始の扱いを読み直す必要がある
const EXPECT_RULES = [
  '☆可燃ゴミの収集日が祝日の場合は収集しませんが、ただし月曜日が祝日の場合は収集します。',
  '☆カン・その他・ビンの指定日が祝日の場合は収集します。',
];
if (RULE_LINES.join('\n') !== EXPECT_RULES.join('\n')) throw new Error('祝日の注意書きが想定と違う。扱いを読み直す');
if (YEAREND_BANNER !== '年末年始の業務については回覧・広報でお知らせします。') throw new Error('年末年始の案内文が想定と違う');

// ── 3. 表・資源・祝日・年末年始を読む ──
const footnotes = parseFootnotes(STATION_FOOTNOTES);
const dates = periodDates(PERIOD);
const resource = parseResource(RESOURCE_HEADING, RESOURCE_DATES, FISCAL_YEAR);
{
  // 見出しの規則 (毎月第4土曜日) と、印刷された日付の列が一致すること
  const rules = [{ category: 'x', pattern: 'monthly_nth', ...resource.rule }];
  const fromRule = [...expandRange(PERIOD, rules, []).keys()];
  if (fromRule.join() !== resource.dates.join()) {
    throw new Error(`資源収集: 見出しの規則 ${fromRule.join()} と日付の列 ${resource.dates.join()} が違う`);
  }
}
const holidays = parseHolidays(readFileSync(join(CACHE, FILES.holiday)));
const kohoText = execFileSync(findPython(['pdfplumber']),
  [join(HERE, 'page_text.py'), join(CACHE, FILES.yearend), String(YEAREND_PAGE)],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const yearend = parseYearend(kohoText, FISCAL_YEAR);

// ── 4. ABR 町字 (大字 + 小字) ──
const abrRows = (() => {
  const lines = readFileSync(join(CACHE, 'mt_town_fullset_pref10.csv'), 'utf8').trim().split('\n');
  const h = lines[0].split(',');
  const col = (n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return i; };
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'machiaza_type', 'oaza_cho', 'oaza_cho_kana', 'koaza', 'koaza_kana', 'status_flg']
    .map((n) => [n, col(n)]));
  const byId = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0') continue;
    byId.set(c[ix.machiaza_id], {
      id: c[ix.machiaza_id], type: c[ix.machiaza_type],
      oaza: c[ix.oaza_cho], oazaKana: c[ix.oaza_cho_kana], koaza: c[ix.koaza], koazaKana: c[ix.koaza_kana],
    });
  }
  return [...byId.values()];
})();
const oazaRows = abrRows.filter((r) => r.type === '1');
if (oazaRows.length === 0) throw new Error('ABR に片品村の大字が無い');
const stripPrefix = (s, p) => (s.startsWith(p) ? s.slice(p.length) : null);
const foldSmallKana = (s) => s.replace(/[ぁぃぅぇぉゃゅょっゎ]/g,
  (c) => 'あいうえおやゆよつわ'['ぁぃぅぇぉゃゅょっゎ'.indexOf(c)]);
// YOMI_FIX のどれもが、日程表の行政区として実際に使われること
for (const t of Object.keys(YOMI_FIX)) {
  if (!STATION_TABLE.some((r) => r.towns.includes(t))) throw new Error(`YOMI_FIX: ${t} が日程表に無い`);
}

function areaOf(town) {
  const parent = KOAZA_PARENT[town];
  if (parent) {
    const hit = abrRows.filter((r) => r.type === '3' && r.oaza === `大字${parent}` && r.koaza === `字${town}`);
    if (hit.length !== 1) throw new Error(`ABR: 大字${parent} 字${town} が ${hit.length} 件`);
    // 群馬県版 ABR の小字のカナは小書き仮名を大きく書く (1,939 件中 1 件しか小書きが無い)。
    // 小書きの大小だけが違う読みは YOMI_FIX で差し替える (根拠は sources.mjs と meta.yaml)。
    const kana = stripPrefix(hit[0].koazaKana, 'アザ');
    if (hit[0].koazaKana && !kana) throw new Error(`ABR: 字${town} の読み "${hit[0].koazaKana}" が「アザ」で始まらない`);
    let yomi = kana ? kata2hira(kana) : null;
    if (YOMI_FIX[town]) {
      if (!yomi || foldSmallKana(YOMI_FIX[town]) !== yomi) {
        throw new Error(`YOMI_FIX: ${town} の "${YOMI_FIX[town]}" は ABR の "${yomi}" と小書き仮名の大小以外も違う`);
      }
      yomi = YOMI_FIX[town];
    }
    return { name: town, ...(yomi ? { yomi } : {}), machiaza_id: `${LG_CODE}-${hit[0].id}`, note: `大字${parent}` };
  }
  const hit = oazaRows.filter((r) => r.oaza === `大字${town}`);
  if (hit.length !== 1) throw new Error(`ABR: 大字${town} が ${hit.length} 件`);
  const kana = stripPrefix(hit[0].oazaKana, 'オオアザ');
  if (!kana) throw new Error(`ABR: 大字${town} の読み "${hit[0].oazaKana}" が想定外`);
  return { name: town, yomi: kata2hira(kana), machiaza_id: `${LG_CODE}-${hit[0].id}` };
}

// 村全体を覆っているか: ABR の大字はすべて、行政区として載るか、小字が行政区として載る。
// 小字が載る大字は、その小字 (「特に字等で区別していない」を除く) がすべて載る。
{
  const towns = new Set(STATION_TABLE.flatMap((r) => r.towns));
  for (const o of oazaRows) {
    const name = o.oaza.replace(/^大字/, '');
    const kids = abrRows.filter((r) => r.type === '3' && r.oaza === o.oaza && r.koaza.startsWith('字'))
      .map((r) => r.koaza.replace(/^字/, ''));
    const listedKids = kids.filter((k) => towns.has(k));
    if (towns.has(name)) {
      if (listedKids.length) throw new Error(`大字${name} が行政区にも、その小字 ${listedKids.join('・')} も載っている`);
    } else if (listedKids.length) {
      const missing = kids.filter((k) => !towns.has(k));
      if (missing.length) throw new Error(`大字${name} の小字 ${missing.join('・')} が日程表に無い`);
    } else {
      throw new Error(`ABR の大字${name} が日程表のどの地区にも無い`);
    }
  }
  console.log(`ABR: 大字 ${oazaRows.length} 件すべてが 8 地区のどれかに入る`);
}

// ── 5. 地区ごとに規則・休止・不明区間を作る ──
const docs = [];
let totalAreas = 0;
for (const row of STATION_TABLE) {
  const course = courseOf(row.district);
  const burn = parseBurnable(row.burnable, row.district, footnotes);
  const can = parseNth(row.can);
  const bin = parseNth(row.bin);

  const rules = [];
  if (burn.days.length) rules.push({ category: 'burnable', pattern: 'weekly', days: burn.days });
  for (const l of burn.limited) {
    // 「金曜日は7・8・9月のみ」: 月が限られる曜日は実日付で列挙する
    const ds = dates.filter((d) => dowOf(d) === l.day && l.months.includes(Number(d.slice(5, 7))));
    for (const d of ds) {
      if (holidays.has(d) || yearend.rows.some((r) => r.date === d)) throw new Error(`${row.district}: 限定曜日 ${d} が祝日か年末年始。扱いを決めていない`);
    }
    rules.push({ category: 'burnable', pattern: 'monthly_specific', dates: ds });
  }
  for (const c of COLUMN_MAP.can) rules.push({ category: c, pattern: 'monthly_nth', days: can.days, occurrences: can.occurrences });
  for (const c of COLUMN_MAP.bin) rules.push({ category: c, pattern: 'monthly_nth', days: bin.days, occurrences: bin.occurrences });
  for (const c of COLUMN_MAP.resource) {
    rules.push({ category: c, pattern: 'monthly_nth', days: resource.rule.days, occurrences: resource.rule.occurrences });
  }
  rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));

  const overrides = [], unknown = [];
  const yeByDate = new Map(yearend.rows.map((r) => [r.date, r]));
  for (const d of dates) {
    const cats = categoriesOn(dateOf(d), rules, []);
    const ye = yeByDate.get(d);
    if (ye) {
      if (ye.status === 'off') {
        if (cats.length) overrides.push({ date: d, cancelled: true, note: '年末年始休止 (広報かたしな令和8年12月号)' });
      } else if (ye.status === 'blank') {
        // 12/30 (水) は第5水曜。広報の注記「第５水曜日になるため収集はありません」と規則が合うこと
        if (!yearend.note30) throw new Error('広報: 12/30 の収集欄が空だが、注記が見つからない');
        if (cats.length) throw new Error(`${row.district}: 広報は 12/30 収集なしだが、規則では ${cats.join(',')}`);
      } else if (holidays.has(d)) {
        throw new Error(`${d} は祝日だが広報は「通常の曜日どおり」。扱いを決めていない`);
      }
      continue;
    }
    if (!holidays.has(d) || !cats.includes('burnable')) continue; // カン・その他・ビン・資源は祝日も収集
    if (cats.length > 1) throw new Error(`${row.district} ${d}: 祝日に可燃と他品目が重なる。cancelled は全休止なので表せない`);
    if (dowOf(d) === 'MO') continue; // 月曜の祝日は収集する
    const name = holidays.get(d);
    if (name === '休日') {
      // 振替休日・国民の休日。日程表は「祝日」としか書かないので、どちらとも決めない
      unknown.push({
        from: d, to: d,
        reason: `${d} は内閣府の一覧で「休日」(国民の休日・振替休日)。日程表は「可燃ゴミの収集日が祝日の場合は収集しません」とだけ書き、休日を含むかが一次ソースから確定できない`,
      });
    } else {
      overrides.push({ date: d, cancelled: true, note: `祝日 (${name}) のため可燃ゴミは収集しない` });
    }
  }

  // 自己検証: 規則 + 休止 + 不明区間の再展開が、ここで直接組み立てた日程と一致する
  const direct = new Map();
  const off = new Set(overrides.map((o) => o.date)), unk = new Set(unknown.map((u) => u.from));
  for (const d of dates) {
    if (off.has(d) || unk.has(d)) continue;
    const cats = categoriesOn(dateOf(d), rules, []);
    if (cats.length) direct.set(d, cats.sort());
  }
  const re = expandRange(PERIOD, rules, overrides, unknown);
  const a = JSON.stringify([...re].map(([d, c]) => [d, [...c].sort()]));
  const b = JSON.stringify([...direct]);
  if (a !== b) throw new Error(`${row.district}: 再展開が一致しない`);

  const areas = row.towns.map(areaOf);
  const withYomi = areas.filter((x) => x.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0));
  const noYomi = areas.filter((x) => !x.yomi);
  totalAreas += areas.length;

  docs.push(courseDoc({
    city: 'katashina-vill',
    course,
    courseNameJa: row.district,
    areas: [...withYomi, ...noYomi],
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: SCHEDULE_PDF,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (画像 PDF の表を 2 系統で目視転記し、全セル一致を確かめた。` +
        '規則を内閣府の祝日一覧と広報かたしな令和8年12月号の年末年始表で実日付に落とした。' +
        '照合: 広報の年末年始表 6 日 × 8 地区で不一致 0、一般廃棄物処理実施計画の収集頻度と月ごとの回数で不一致 0、' +
        '資源収集の見出しの規則と日付 12 個が一致。日程表と独立に日付を並べた資料は公開されていない。詳細は meta.yaml)',
    },
    rules,
    overrides,
    unknownPeriods: unknown,
  }));
  console.log(`course ${course} (${row.district}): areas ${areas.length} / rules ${rules.length} / overrides ${overrides.length} / unknown ${unknown.length}`);
}

console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas`);
