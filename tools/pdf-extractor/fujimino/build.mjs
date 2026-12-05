// ふじみ野市: 地域別カレンダー PDF から course YAML を生成する。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
//
// 使い方: node fetch.mjs && node fetch-yomi.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
//
// 抽出は extract_fujimino.py (pdfplumber) が担う。**pdfplumber を持つ python が要る** —
// 既定の python3 が持っていない環境があるので _lib/python.mjs の findPython() で探す。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPython } from '../../_lib/python.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { expandRange, periodDates, cancelledOverrides } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { COURSES, CACHE, PERIOD, EDITION_JA, INDEX_URL, pdfUrl, pdfFile } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTDIR = join(HERE, '../../../municipalities/saitama/fujimino');
const SCRIPT = join(HERE, 'extract_fujimino.py');

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const VERIFIED_BY =
  'Muse Spark (日本語版 PDF を pdfplumber で抽出。品目ラベル文字列とセル背景色が全セル一致し、' +
  '生成規則の再展開が抽出実日付と完全一致。さらに英語版 PDF (別組版) を日付+背景色で独立抽出し全日照合 — verify.mjs。' +
  '改竄テスト (1 日消去・1 日追加) でも差分を検出することを確認)';

// areas は読み仮名のコードポイント順 (playbook §2。localeCompare / Collator は濁点の扱いが環境で変わる)
const byCodepoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// 品目の並び。course YAML の rules 順を決める (出力を決定的に保つため固定)
const CAT_ORDER = [
  'burnable', 'plastic', 'pet_bottle', 'beverage_can', 'glass_bottle',
  'paper', 'cloth', 'non_burnable', 'hazardous', 'oversized',
];

// --- ABR 町字マスター (fetch-yomi.mjs) ---
let ABR;
try {
  ABR = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
} catch {
  throw new Error('cache/abr-town.json がありません。node fetch-yomi.mjs を先に実行');
}
const abrByOaza = new Map();
for (const t of ABR) {
  if (!abrByOaza.has(t.oaza)) abrByOaza.set(t.oaza, []);
  abrByOaza.get(t.oaza).push(t);
}

// area name から丁目の集合を取る ('1〜3丁目' / '1・2丁目' / '1丁目')。
// 番地の指定 (〜番) は丁目ではないので拾わない。
function chomesOf(name) {
  const head = name.split('（')[0];
  const range = /(\d+)〜(\d+)丁目/.exec(head);
  if (range) {
    const out = [];
    for (let n = Number(range[1]); n <= Number(range[2]); n++) out.push(n);
    return out;
  }
  const list = /((?:\d+・)+\d+)丁目/.exec(head);
  if (list) return list[1].split('・').map(Number);
  const single = /(\d+)丁目/.exec(head);
  if (single) return [Number(single[1])];
  return [];
}

const stat = { total: 0, yomi: 0, id: 0, noYomi: [], noId: [] };
function resolveArea({ name, base }) {
  const rows = abrByOaza.get(base) ?? abrByOaza.get(base.replace(/ケ/g, 'ヶ')) ?? abrByOaza.get(base.replace(/ヶ/g, 'ケ')) ?? [];
  const area = { name };
  const kanas = new Set(rows.map((r) => r.kana).filter(Boolean));
  if (kanas.size === 1) {
    area.yomi = [...kanas][0];
    stat.yomi++;
  } else stat.noYomi.push(name);
  const chomes = chomesOf(name);
  let ids = [];
  if (chomes.length) {
    ids = rows.filter((r) => chomes.includes(r.chome_number)).map((r) => `${r.lg}-${r.id}`);
  } else {
    ids = rows.filter((r) => r.chome_number == null).map((r) => `${r.lg}-${r.id}`);
  }
  if (ids.length) {
    area.machiaza_id = ids;
    stat.id++;
  } else stat.noId.push(name);
  stat.total++;
  return area;
}

const PY = findPython(['pdfplumber']);
const dates = periodDates(PERIOD);
const docs = [];

for (const c of COURSES) {
  // extract_fujimino.py は {category: [日付...]} を stdout へ出す
  const raw = execFileSync(PY, [SCRIPT, join(CACHE, pdfFile(c)), 'ja'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
  const byCat = JSON.parse(raw);

  // 収集なしの日も空配列で渡す (classifyRules の要求)
  const events = Object.fromEntries(dates.map((d) => [d, []]));
  for (const [cat, ds] of Object.entries(byCat)) {
    if (!CAT_ORDER.includes(cat)) throw new Error(`${c.id}: CAT_ORDER に無い品目 "${cat}"`);
    for (const d of ds) {
      if (events[d] === undefined) throw new Error(`${c.id}: 収録期間 ${PERIOD} の外の日付 ${d} (${cat})`);
      events[d].push(cat);
    }
  }

  const { rules, stopDays } = classifyRules({ dates, events, catOrder: CAT_ORDER });
  const overrides = cancelledOverrides(rules, stopDays, '収集なし');

  // 自己検証: 生成した規則を再展開した結果が、抽出した実日付と完全一致すること。
  // 合わなければ書き出さない (AGENTS.md の不変条件)。
  const back = expandRange(PERIOD, rules, overrides);
  const diffs = [];
  for (const d of dates) {
    const got = new Set(back.get(d) ?? []), want = new Set(events[d]);
    const oy = [...got].filter((x) => !want.has(x));
    const op = [...want].filter((x) => !got.has(x));
    if (oy.length || op.length) diffs.push(`${d} 規則のみ=[${oy}] 抽出のみ=[${op}]`);
  }
  if (diffs.length) {
    throw new Error(`${c.id}: 自己検証で ${diffs.length} 件の不一致\n  ` + diffs.slice(0, 5).join('\n  '));
  }

  docs.push(courseDoc({
    city: 'fujimino',
    course: c.id,
    courseNameJa: c.nameJa,
    areas: c.areas.map(resolveArea)
      .sort((a, b) => byCodepoint(a.yomi ?? a.name, b.yomi ?? b.name)),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: INDEX_URL,
      pdf_url: pdfUrl(c),
      extracted_at: EXTRACTED_AT,
      extracted_by: 'Muse Spark',
      confidence: 0.95,
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const stops = stopDays.filter((d) => {
    const w = new Date(d + 'T00:00:00').getDay();
    return w >= 1 && w <= 5;
  });
  console.log(`${c.id} ${c.nameJa}: areas ${c.areas.length} / rules ${rules.length} / overrides ${overrides.length} 自己検証OK / 平日の収集なし ${stops.length} 日 [${stops.join(', ')}]`);
}

console.log(`areas: ${stat.total} 件 / yomi ${stat.yomi} / machiaza_id ${stat.id}`);
if (stat.noYomi.length) console.log(`  yomi 無し: ${stat.noYomi.join('、')}`);
if (stat.noId.length) console.log(`  machiaza_id 無し: ${stat.noId.join('、')}`);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
