// 氷見市: 転記した「令和8年度ごみ収集計画表」→ course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodDates, categoriesOn, expandRange } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { kata2hira } from '../../_lib/abr.mjs';
import { parseWeekly, parseNth, parseDateJa, parseTown, parseMakeupTarget } from './parse.mjs';
import {
  CACHE, PERIOD, FISCAL_YEAR, EDITION_JA, SCHEDULE_PDF, TABLE, RULE_LINES, MAKEUP,
  COLUMN_MAP, MAKEUP_ITEMS_OF, CAT_ORDER,
} from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/toyama/himi');
const LG_CODE = '162051';
const MODEL = 'claude-opus-5-5';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const dateOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

// ── 1. 日程に効く注意書きが、想定した文のままか ──
// 文が変わったら、年末年始・祝日の扱いを読み直す必要がある
const EXPECT_RULES = [
  '１月１日から１月３日まではすべての収集を休みます。なお、資源ごみに限り下記の日程で振替収集を行います。',
  'それ以外の国民の祝日や休日は通常どおり収集を行います。',
];
if (RULE_LINES.join('\n') !== EXPECT_RULES.join('\n')) throw new Error('年末年始・祝日の注意書きが想定と違う。扱いを読み直す');
if (MAKEUP.title !== '１月１日〜１月３日「資源ごみ」収集休みの振替収集について') throw new Error('振替の枠の見出しが想定と違う');
const OFF_DATES = [`${FISCAL_YEAR + 1}-01-01`, `${FISCAL_YEAR + 1}-01-02`, `${FISCAL_YEAR + 1}-01-03`];

// ── 2. 振替の枠 ──
const makeupTarget = parseMakeupTarget(MAKEUP.target);
const makeupDate = parseDateJa(MAKEUP.date, FISCAL_YEAR);
const makeupCols = (() => {
  // 「収集対象物」は、資源ごみの 2 列 (缶・びん・… / プラスチック製容器包装) をこの順に並べたもの
  const expect = [MAKEUP_ITEMS_OF.resource, MAKEUP_ITEMS_OF.plastic].join('・');
  if (MAKEUP.items !== expect) throw new Error(`振替の収集対象物 "${MAKEUP.items}" が資源ごみの 2 列と違う`);
  return ['resource', 'plastic'];
})();
const makeupRows = TABLE.filter((r) => r.district === makeupTarget.district);
if (makeupRows.length !== 1) throw new Error(`振替の対象 ${makeupTarget.district} が表に ${makeupRows.length} 行`);
if (makeupRows[0].towns.join('・') !== makeupTarget.towns.join('・')) {
  throw new Error(`振替の対象の町内 "${makeupTarget.towns.join('・')}" が表の ${makeupTarget.district} と違う`);
}

// ── 3. ABR 町字 (大字) ──
const abrOaza = (() => {
  const lines = readFileSync(join(CACHE, 'mt_town_fullset_pref16.csv'), 'utf8').trim().split('\n');
  const h = lines[0].split(',');
  const col = (n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`ABR に列 ${n} が無い`); return i; };
  const ix = Object.fromEntries(['lg_code', 'machiaza_id', 'machiaza_type', 'oaza_cho', 'oaza_cho_kana', 'status_flg'].map((n) => [n, col(n)]));
  const byId = new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    if (c[ix.lg_code] !== LG_CODE || c[ix.status_flg] === '0' || c[ix.machiaza_type] !== '1') continue;
    byId.set(c[ix.machiaza_id], { id: c[ix.machiaza_id], oaza: c[ix.oaza_cho], kana: c[ix.oaza_cho_kana] });
  }
  return [...byId.values()];
})();
if (abrOaza.length === 0) throw new Error('ABR に氷見市の大字が無い');

// 同じ名前が表の 2 行以上に出る町内 (大窪: 仏生寺地区と宇波地区)。別の集落なので、どちらにも ABR を当てない
const nameRows = new Map();
TABLE.forEach((r, i) => r.towns.map(parseTown).forEach((t) => {
  if (!nameRows.has(t.name)) nameRows.set(t.name, new Set());
  nameRows.get(t.name).add(i);
}));
const DUPLICATED = new Set([...nameRows].filter(([, s]) => s.size > 1).map(([n]) => n));
if ([...DUPLICATED].join() !== '大窪') throw new Error(`2 行以上に出る町内が想定外: ${[...DUPLICATED].join('・')}`);

const abrHits = new Set();
function areaOf(tok, district) {
  const t = parseTown(tok);
  if (DUPLICATED.has(t.name)) {
    // 同名の別地名: name は原文のまま、地区名で区別する。読みも町字も当てない
    return { name: t.name, note: district };
  }
  const hit = abrOaza.filter((o) => o.oaza === t.name);
  if (hit.length > 1) throw new Error(`ABR: 大字 ${t.name} が ${hit.length} 件`);
  if (hit.length === 0) return { name: t.name, ...(t.note ? { note: t.note } : {}) };
  abrHits.add(hit[0].id);
  if (!hit[0].kana) throw new Error(`ABR: 大字 ${t.name} に読みが無い`);
  const area = { name: t.name, yomi: kata2hira(hit[0].kana) };
  // 括弧書きのある町内 (北八代（見田窪）) は大字の一部かもしれないので町字 ID を付けない
  if (t.note) area.note = t.note;
  else area.machiaza_id = `${LG_CODE}-${hit[0].id}`;
  return area;
}

// ── 4. 行ごとに規則・休止・振替を作る ──
const dates = periodDates(PERIOD);
const districtRows = (d) => TABLE.filter((r) => r.district === d).length;
const docs = [];
let totalAreas = 0;
TABLE.forEach((row, i) => {
  const course = String(i + 1);
  const rules = [];
  const burn = parseWeekly(row.burnable);
  for (const c of COLUMN_MAP.burnable) rules.push({ category: c, pattern: 'weekly', days: burn });
  for (const col of ['nonBurnable', 'resource', 'plastic']) {
    const n = parseNth(row[col]);
    for (const c of COLUMN_MAP[col]) rules.push({ category: c, pattern: 'monthly_nth', days: n.days, occurrences: n.occurrences });
  }
  if (row.twice.length !== 2) throw new Error(`${row.district} ${course}: 年２回の日付が ${row.twice.length} 個`);
  const twice = row.twice.map((t) => parseDateJa(t, FISCAL_YEAR));
  if (!(twice[0] < twice[1])) throw new Error(`${row.district} ${course}: 年２回の 1 回目 ${twice[0]} が 2 回目 ${twice[1]} より後`);
  for (const d of twice) if (!dates.includes(d)) throw new Error(`${row.district} ${course}: 年２回の ${d} が収録期間の外`);
  for (const c of COLUMN_MAP.twice) rules.push({ category: c, pattern: 'monthly_specific', dates: twice });
  rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));

  // 年末年始: 1/1〜1/3 はすべて休み。祝日・休日は通常どおり (何もしない)
  const overrides = [];
  for (const d of OFF_DATES) {
    if (categoriesOn(dateOf(d), rules, []).length) {
      overrides.push({ date: d, cancelled: true, note: '1月1日から1月3日まではすべての収集を休み (令和8年度ごみ収集計画表)' });
    }
  }
  // 振替: 神代地区だけ、資源ごみ (缶・びん・紙類 / プラスチック製容器包装) を 1/10 (日) に
  if (row === makeupRows[0]) {
    if (categoriesOn(dateOf(makeupDate), rules, []).length) throw new Error(`振替日 ${makeupDate} に通常の収集がある。扱いを決めていない`);
    const cats = makeupCols.flatMap((c) => COLUMN_MAP[c]);
    // 振替の理由 (1/1〜1/3 に資源ごみの日がある) が規則と合うこと
    const offCats = OFF_DATES.flatMap((d) => categoriesOn(dateOf(d), rules, []));
    for (const c of cats) if (!offCats.includes(c)) throw new Error(`振替の ${c} が 1/1〜1/3 の休みと対応しない`);
    for (const c of cats) {
      overrides.push({ date: makeupDate, category: c, note: '1月1日〜1月3日「資源ごみ」収集休みの振替収集 (令和8年度ごみ収集計画表)' });
    }
  }

  // 自己検証: 規則 + 休止 + 振替の再展開が、ここで直接組み立てた日程と一致する
  const direct = new Map();
  for (const d of dates) {
    let cats = OFF_DATES.includes(d) ? [] : categoriesOn(dateOf(d), rules, []);
    if (row === makeupRows[0] && d === makeupDate) cats = makeupCols.flatMap((c) => COLUMN_MAP[c]);
    if (cats.length) direct.set(d, [...cats].sort());
  }
  const re = expandRange(PERIOD, rules, overrides);
  const a = JSON.stringify([...re].map(([d, c]) => [d, [...c].sort()]));
  if (a !== JSON.stringify([...direct])) throw new Error(`${row.district} ${course}: 再展開が一致しない`);

  const areas = row.towns.map((t) => areaOf(t, row.district));
  const withYomi = areas.filter((x) => x.yomi).sort((x, y) => (x.yomi < y.yomi ? -1 : x.yomi > y.yomi ? 1 : 0));
  const noYomi = areas.filter((x) => !x.yomi);
  totalAreas += areas.length;

  const courseNameJa = districtRows(row.district) === 1
    ? row.district
    : `${row.district}（${row.towns.map((t) => parseTown(t).name).join('・')}）`;
  docs.push(courseDoc({
    city: 'himi',
    course,
    courseNameJa,
    areas: [...withYomi, ...noYomi],
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: SCHEDULE_PDF,
      extracted_at: EXTRACTED_AT,
      extracted_by: MODEL,
      verified_by:
        `${MODEL} (計画表 PDF の表示を目視で転記し、別のエージェントが転記を見ずに読んだ表と全日照合して` +
        '収集日 3,700 日・(日付, 品目) の組 5,483 で不一致 0。年２回の日付 58 個は印刷の曜日と暦が一致。' +
        '冊子の燃やせるごみ週 2 回とも不一致 0。PDF のテキスト層とも 372 項目・29 行の並びで不一致 0。計画表と独立に日付を並べた資料は見つかっていない。詳細は meta.yaml)',
    },
    rules,
    overrides,
  }));
  console.log(`course ${course} (${courseNameJa}): areas ${areas.length} / rules ${rules.length} / overrides ${overrides.length}`);
});

const missing = abrOaza.filter((o) => !abrHits.has(o.id)).map((o) => o.oaza);
console.log(`ABR: 大字 ${abrOaza.length} 件のうち ${abrHits.size} 件が町内名と一致。一致しない ${missing.length} 件: ${missing.join(' ')}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / ${totalAreas} areas`);
