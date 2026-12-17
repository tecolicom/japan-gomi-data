// 名護市: ハンドブックの転記 (sources.mjs) + 年末年始のお知らせ + 祝日 CSV → course YAML。
// コース = 地区 (A〜E)。meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import {
  HERE, CACHE, FILES, PERIOD, EDITION_JA, HANDBOOK_URL, HANDBOOK_SHA256, YEAREND_LINES, YEAREND_OFF, IREI_NO_HI,
  CAT_ORDER, DISTRICT_PAGES,
} from './sources.mjs';
import { parseAreaTable, districtRulesFromTable, districtRulesFromPages, toRule } from './parse.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT ?? '';
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'okinawa', 'nago');
const MODEL = 'claude-opus-5-5';
const VERIFIED_BY =
  `${MODEL}(名護市ごみの分け方・衛生情報ハンドブック (画像 PDF) の「地区別ごみ収集一覧」を目視で転記し、` +
  '同じ冊子の地区別の曜日表 (別の組版) と全地区・全区分で突き合わせて一致。一覧の同じ地区の行がすべて同じ曜日であることを検査。' +
  '年末年始は市のお知らせ (HTML) の文言を検査して 1/1〜1/3 を休止。祝日はハンドブックに記載が無く unknown_periods。' +
  'expandRange 再展開で全日を自己照合。日付レベルの独立照合ソースは無い)';

const pad = (n) => String(n).padStart(2, '0');
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function parseHolidays(buf) {
  const text = new TextDecoder('shift_jis').decode(buf);
  const out = new Map();
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}),(.+)$/.exec(line.trim());
    if (!m) throw new Error(`祝日 CSV の行が想定外: "${line}"`);
    out.set(`${m[1]}-${pad(m[2])}-${pad(m[3])}`, m[4]);
  }
  if (out.size < 100) throw new Error(`祝日 CSV から ${out.size} 件しか読めない`);
  return out;
}

export function loadInputs() {
  const pdf = readFileSync(join(CACHE, FILES.handbook));
  const sha = createHash('sha256').update(pdf).digest('hex');
  if (sha !== HANDBOOK_SHA256) throw new Error(`ハンドブック PDF が差し替わった (sha256 ${sha})。転記をやり直すまで生成しない`);
  const yearendHtml = readFileSync(join(CACHE, FILES.yearend), 'utf8');
  const holidays = parseHolidays(readFileSync(join(CACHE, FILES.holiday)));
  return { yearendHtml, holidays };
}

// 規則の鍵からその日に収集があるか (expandRange とは別に、素直に数える)
function hits(key, iso) {
  const [kind, day, occ] = key.split(':');
  const wd = DOW[new Date(iso + 'T00:00:00Z').getUTCDay()];
  if (!day.split(',').includes(wd)) return false;
  if (kind === 'weekly') return true;
  return occ.split(',').map(Number).includes(Math.floor((Number(iso.slice(8)) - 1) / 7) + 1);
}

// E 地区は一覧 (34 ページ) と地区ページ (42 ページ) では全区分が「水曜日」だけだが、同じ冊子の
// 「ごみ種別一覧」(5 ページ) などは燃えないごみ・金属類・有害危険ごみを地区の別なく「月2回」としている。
// どの水曜かは資料から決まらないので、規則は一覧どおり毎週水曜のまま、利用者に見える area の note と
// 該当 3 品目の rule の note に「毎週とは限らない・市に確認」を書く (推測で第n を決めない)。
const ONCE_A_WEEK_NOTE =
  'オーシッタイは一覧と地区ページで全区分が「水曜日」とだけ書かれている (第n の指定が無い) ので、毎週水曜として載せた。' +
  'ただし同じ冊子の「ごみ種別一覧」(5 ページ) などは、燃えないごみ・金属類・有害危険ごみを「月2回」としている。' +
  'この 3 品目は毎週水曜とは限らず、どの水曜に出せるかは資料から決まらない。出す前に市 (環境対策課) に確認を';
const E_TWICE_A_MONTH = new Set(['non_burnable', 'metal', 'hazardous']);
const E_RULE_NOTE =
  '一覧と地区ページは「水曜日」だけで、毎週として載せた。冊子の別のページ (5 ページなど) では月2回。' +
  'どの水曜かは資料から決まらず、毎週とは限らない (市に確認が要る)';

export function buildCourses({ yearendHtml, holidays }, { rows = parseAreaTable(), pages = DISTRICT_PAGES } = {}) {
  const text = yearendHtml.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  for (const l of YEAREND_LINES) if (!text.includes(l)) throw new Error(`年末年始のお知らせの文言が変わった: ${l}`);

  const fromTable = districtRulesFromTable(rows);
  const fromPages = districtRulesFromPages(pages);
  for (const d of new Set([...Object.keys(fromTable), ...Object.keys(fromPages)])) {
    for (const cat of CAT_ORDER) {
      if (fromTable[d]?.[cat] !== fromPages[d]?.[cat]) {
        throw new Error(`${d}地区 ${cat}: 一覧 ${fromTable[d]?.[cat]} / 地区のページ ${fromPages[d]?.[cat]}`);
      }
    }
  }

  const dates = periodDates(PERIOD);
  const docs = [];
  for (const d of Object.keys(fromTable).sort()) {
    const map = fromTable[d];
    const rules = CAT_ORDER.map((c) => toRule(c, map[c]));
    if (d === 'E') for (const r of rules) if (E_TWICE_A_MONTH.has(r.category)) r.note = E_RULE_NOTE;
    // 同じ規則の品目どうしで days / occurrences を共有させる (YAML anchor)
    for (let i = 1; i < rules.length; i++) {
      for (let j = 0; j < i; j++) {
        if (map[CAT_ORDER[i]] !== map[CAT_ORDER[j]]) continue;
        rules[i].days = rules[j].days;
        if (rules[j].occurrences) rules[i].occurrences = rules[j].occurrences;
        break;
      }
    }
    const raw = new Map(dates.map((iso) => [iso, CAT_ORDER.filter((c) => hits(map[c], iso))]));
    const overrides = YEAREND_OFF.filter((iso) => raw.get(iso).length)
      .map((date) => ({ date, cancelled: true, note: '年末年始の休止 (1/1〜1/3、市のお知らせ)' }));
    const unknownPeriods = [];
    for (const iso of dates) {
      if (!raw.get(iso).length || YEAREND_OFF.includes(iso)) continue;
      if (holidays.has(iso)) {
        unknownPeriods.push({ from: iso, to: iso, reason: `${holidays.get(iso)}。ハンドブックに祝日の収集についての記載が無く、収集があるか不明` });
      } else if (iso === IREI_NO_HI) {
        unknownPeriods.push({ from: iso, to: iso, reason: '慰霊の日 (沖縄県の休日。市役所は閉庁)。ハンドブックに記載が無く、収集があるか不明' });
      }
    }
    // 自己照合: 展開 = 素直に数えた日 − 休止 − 不明
    const exp = expandRange(PERIOD, rules, overrides, unknownPeriods);
    const unknown = new Set(unknownPeriods.map((u) => u.from));
    for (const iso of dates) {
      const want = YEAREND_OFF.includes(iso) || unknown.has(iso) ? [] : raw.get(iso);
      const got = exp.get(iso) || [];
      if ([...got].sort().join() !== [...want].sort().join()) throw new Error(`${d} 自己照合NG ${iso}: got[${got}] want[${want}]`);
    }
    const areas = rows.filter((r) => r.district === d).map((r) => {
      const a = { name: r.name };
      const notes = [];
      if (r.detail !== `${r.name}区全域` && r.detail !== `${r.name}全域`) notes.push(r.detail);
      if (d === 'E') notes.push(ONCE_A_WEEK_NOTE);
      if (notes.length) a.note = notes.join('。');
      return a;
    });
    docs.push(courseDoc({
      city: 'nago',
      course: d,
      courseNameJa: `${d}地区`,
      areas,
      period: PERIOD,
      source: { edition_ja: EDITION_JA, source_url: HANDBOOK_URL, extracted_at: EXTRACTED_AT, extracted_by: MODEL, verified_by: VERIFIED_BY },
      rules,
      overrides,
      unknownPeriods,
    }));
  }
  return docs;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
  const docs = buildCourses(loadInputs());
  for (const doc of docs) {
    console.log(`${doc.metadata.course}: areas ${doc.metadata.areas.length} / overrides ${doc.overrides?.length ?? 0} / unknown ${doc.unknown_periods?.length ?? 0}`);
  }
  console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
}
