// 東川町: 収集日一覧 PDF (テキスト層) + 単位の対応表 (sources.mjs) + 内閣府の祝日 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: node fetch.mjs && EXTRACTED_AT=YYYY-MM-DD node build.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { periodDates, expandRange, signatureKey } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { findPython } from '../../_lib/python.mjs';
import {
  HERE, CACHE, FILES, PERIOD, EDITION_JA, SCHEDULE_PDF, SCHEDULE_PDF_SHA256, HOLIDAY_REASON,
  CAT_ORDER, RESOURCE_CATS, UNITS,
} from './sources.mjs';
import { YEAREND_CLOSED, yearendOverrides } from './yearend.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'hokkaido', 'higashikawa-town');
const MODEL = 'claude-opus-5-5';
const VERIFIED_BY =
  `${MODEL} (東川町「ごみ収集日のご案内」PDF のテキスト層を読み、目で読んだ表 (verify.mjs) と全マス照合。` +
  '一覧は曜日の規則だけで日付が無く、日付を並べた資料も公開されていないので、日付レベルの独立照合は無い。' +
  '年末年始の休みは広報ひがしかわ 2026年12月号による。祝日の扱いは一次ソースに無いため不明 (unknown_periods)。詳細は meta.yaml)';

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const NTH_JA = ['', '第1', '第2', '第3', '第4', '第5'];
const DAY_JA = { MO: '月', TU: '火', WE: '水', TH: '木', FR: '金', SA: '土' };

// ── 1. 一次ソースが読み方を決めたときの版か ──
const pdfPath = join(CACHE, FILES.schedule);
const sha = createHash('sha256').update(readFileSync(pdfPath)).digest('hex');
if (sha !== SCHEDULE_PDF_SHA256) {
  throw new Error(`収集日一覧 PDF が読み方を決めたときと違う (sha256 ${sha})。表を読み直して sources.mjs の UNITS と SHA を更新する`);
}

// ── 2. 表を読む ──
const table = JSON.parse(execFileSync(findPython(['pdfplumber']), [join(HERE, 'extract.py'), pdfPath],
  { encoding: 'utf8', maxBuffer: 1 << 24 }));
const burnCell = (d) => [...table.burnable[d].kobetsu, ...table.burnable[d].station];
const nbCell = (n, d) => table.non_burnable[`${n}-${d}`];
const resCell = (k) => table.resource[k];
const has = (cell, text, where) => { if (!cell?.includes(text)) throw new Error(`${where}: 「${text}」がマスに無い (${JSON.stringify(cell)})`); };

// 単位の参照がすべて実在し、表の語がすべてどれかの単位に使われること
const used = new Set();
const mark = (kind, key, text) => used.add(`${kind}|${key}|${text}`);
for (const u of UNITS) {
  const w = u.names.join('・');
  if (u.b) { has(burnCell(u.b[0]), u.b[1], `${w} 燃やせる`); mark('b', u.b[0], u.b[1]); }
  else if (u.bWhy?.kind !== 'missing') throw new Error(`${w}: 燃やせるごみが null なのに理由が無い`);
  if (u.nb) { has(nbCell(u.nb[0], u.nb[1]), u.nb[2], `${w} 燃やせない`); mark('nb', `${u.nb[0]}-${u.nb[1]}`, u.nb[2]); }
  else if (!u.nbWhy) throw new Error(`${w}: 燃やせないゴミが null なのに理由が無い`);
  for (const [n, d, t] of u.nbWhy?.cells ?? []) { has(nbCell(n, d), t, `${w} 燃やせない (食い違い)`); mark('nb', `${n}-${d}`, t); }
  if (u.nbWhy?.kind === 'conflict' && (u.nbWhy.cells?.length ?? 0) < 2) throw new Error(`${w}: 食い違いのマスが 2 つ無い`);
  if (u.specific?.b) { has(burnCell(u.specific.b[0]), u.specific.b[1], `${w} 燃やせる (一般)`); }
  if (u.specific?.nb) { has(nbCell(u.specific.nb[0], u.specific.nb[1]), u.specific.nb[2], `${w} 燃やせない (一般)`); }
  has(resCell(u.r[0]), u.r[1], `${w} 資源`); mark('r', u.r[0], u.r[1]);
}
for (const d of Object.keys(table.burnable)) for (const t of burnCell(d)) {
  if (!used.has(`b|${d}|${t}`)) throw new Error(`燃やせるごみ ${d} の「${t}」をどの単位も使っていない`);
}
for (const [k, cell] of Object.entries(table.non_burnable)) for (const t of cell) {
  if (!used.has(`nb|${k}|${t}`)) throw new Error(`燃やせないゴミ ${k} の「${t}」をどの単位も使っていない`);
}
for (const [k, cell] of Object.entries(table.resource)) for (const t of cell) {
  if (!used.has(`r|${k}|${t}`)) throw new Error(`資源ごみ ${k} の「${t}」をどの単位も使っていない`);
}
// 同じ名前の単位が 2 つ無いこと
const allNames = UNITS.flatMap((u) => u.names);
if (new Set(allNames).size !== allNames.length) throw new Error('UNITS に同じ名前がある');

// ── 3. 単位 → 規則 ──
function rulesOf(u) {
  const rules = [];
  if (u.b) rules.push({ category: 'burnable', pattern: 'weekly', days: [u.b[0]] });
  if (u.nb) rules.push({ category: 'non_burnable', pattern: 'monthly_nth', days: [u.nb[1]], occurrences: [u.nb[0]] });
  const occ = u.r[0].split(',').map(Number);
  const days = ['SA'];
  for (const c of RESOURCE_CATS) rules.push({ category: c, pattern: 'monthly_nth', days, occurrences: occ });
  return rules.sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));
}

// ── 4. area (ABR 町字) ──
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
function abrHits(oaza, chome) {
  return abr.filter((t) => z2h(t.oaza) === oaza && (chome == null ? t.chome_number == null : t.chome_number === chome));
}
function areaOf(name, u) {
  const out = { name };
  let m;
  if ((m = /^(東町|西町|南町|北町|キトウシ西|キトウシ南)(\d+)丁目(（.+）)?$/.exec(name))) {
    const hits = abrHits(m[1], Number(m[2]));
    if (hits.length !== 1) throw new Error(`ABR: ${m[1]}${m[2]}丁目 が ${hits.length} 件`);
    out.yomi = hits[0].kana; out.machiaza_id = `${hits[0].lg}-${hits[0].id}`;
  } else if ((m = /^東8号北1丁目$/.exec(name))) {
    const hits = abrHits('東8号北', 1);
    if (hits.length !== 1) throw new Error(`ABR: 東8号北1丁目 が ${hits.length} 件`);
    out.yomi = hits[0].kana; out.machiaza_id = `${hits[0].lg}-${hits[0].id}`;
  } else if ((m = /^(西\d+号|1号)$/.exec(name))) {
    // 一覧の「西２号」は ABR の「西２号北」「西２号南」の両方を含む (一覧は南北を分けない)
    const hits = abr.filter((t) => t.chome_number == null && (z2h(t.oaza) === `${m[1]}北` || z2h(t.oaza) === `${m[1]}南`));
    if (hits.length === 0) throw new Error(`ABR: ${m[1]}北・南 が無い`);
    out.machiaza_id = hits.map((t) => `${t.lg}-${t.id}`).sort();
    if (out.machiaza_id.length === 1) out.machiaza_id = out.machiaza_id[0];
  }
  // 東N号 (南〜北N線 で分かれる)・北N線・新栄団地は ABR の町字と範囲が一致しないので付けない
  const unknown = [];
  if (!u.b) unknown.push(['燃やせるごみ', u.bWhy.text]);
  if (!u.nb) unknown.push(['燃やせないゴミ', u.nbWhy.text]);
  if (unknown.length) {
    out.note = `${unknown.map(([kind]) => kind).join('と')}の日は、町の表では分かりません。町に確認してください。`;
    out.note_detail = `${unknown.map(([, why]) => why).join('。')}。`;
  }
  return out;
}
// 読みの順 (読みの無い町は後ろ)。名前の中の数字は大きさで比べる (東2号の次が東3号で、東10号は東9号の次)
const sortName = ({ yomi, name }) => `${yomi ?? '\uffff'}\u0000${name.replace(/\d+/g, (n) => n.padStart(4, '0'))}`;
const byYomi = (a, b) => {
  const ka = sortName(a), kb = sortName(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
};

// ── 5. 祝日 → unknown_periods (元日は年末年始の休みに入るので除く) ──
const holidays = (() => {
  const text = new TextDecoder('shift_jis').decode(readFileSync(join(CACHE, FILES.holiday)));
  const out = new Map();
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}),(.+)$/.exec(line.trim());
    if (!m) throw new Error(`祝日 CSV の行が想定外: "${line}"`);
    out.set(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, m[4]);
  }
  if (out.size < 100) throw new Error(`祝日 CSV から ${out.size} 件しか読めない`);
  return out;
})();
const dates = periodDates(PERIOD);
const dowOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
function unknownOf(rules) {
  const ex = expandRange(PERIOD, rules, [], []);
  const out = [];
  for (const d of dates) {
    if (YEAREND_CLOSED.includes(d)) continue;
    if (holidays.has(d) && ex.has(d)) {
      out.push({ from: d, to: d, reason: HOLIDAY_REASON(holidays.get(d)), source_url: SCHEDULE_PDF });
    }
  }
  return out;
}

// ── 6. コースに畳む ──
// コース番号は「燃やせるごみの曜日 → 燃やせないゴミの回・曜日 → 資源ごみの列」の順に振る (一覧に番号は無い)
const bySig = new Map();
for (const u of UNITS) {
  const rules = rulesOf(u);
  const sig = signatureKey(rules);
  if (!bySig.has(sig)) bySig.set(sig, { rules, units: [] });
  bySig.get(sig).units.push(u);
}
const sortKey = ({ units: [u] }) => [
  u.b ? DOW.indexOf(u.b[0]) : 9, u.nb ? u.nb[0] : 9, u.nb ? DOW.indexOf(u.nb[1]) : 9, u.r[0],
].join('|');
const groups = [...bySig.values()].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));

function courseName(rules) {
  const b = rules.find((r) => r.category === 'burnable');
  const nb = rules.find((r) => r.category === 'non_burnable');
  const r = rules.find((x) => x.category === 'pet_bottle');
  return [
    `燃やせる${b ? DAY_JA[b.days[0]] : '不明'}`,
    `燃やせない${nb ? NTH_JA[nb.occurrences[0]] + DAY_JA[nb.days[0]] : '不明'}`,
    `資源${r.occurrences.join('・')}回目土`,
  ].join(' / ');
}

const docs = [];
groups.forEach(({ rules, units }, i) => {
  const unknown = unknownOf(rules);
  const overrides = yearendOverrides(rules);
  // 自己検証: 展開が単位の規則どおりであること (不明区間を除く全日)
  const ex = expandRange(PERIOD, rules, overrides, unknown);
  for (const d of dates) {
    if (unknown.some((x) => x.from <= d && d <= x.to)) { if (ex.has(d)) throw new Error(`不明の日 ${d} が展開に出る`); continue; }
    if (YEAREND_CLOSED.includes(d)) { if (ex.has(d)) throw new Error(`年末年始の休み ${d} が展開に出る`); continue; }
    const want = new Set();
    const u = units[0];
    const w = dowOf(d), n = Math.floor((Number(d.slice(8)) - 1) / 7) + 1;
    if (u.b && u.b[0] === w) want.add('burnable');
    if (u.nb && u.nb[1] === w && u.nb[0] === n) want.add('non_burnable');
    if (w === 'SA' && u.r[0].split(',').map(Number).includes(n)) RESOURCE_CATS.forEach((c) => want.add(c));
    const got = new Set(ex.get(d) ?? []);
    if ([...want].sort().join() !== [...got].sort().join()) throw new Error(`自己照合NG ${d}: ${[...got]} / ${[...want]}`);
  }
  const areas = units.flatMap((u) => u.names.map((nm) => areaOf(nm, u))).sort(byYomi);
  docs.push(courseDoc({
    city: 'higashikawa-town',
    course: String(i + 1),
    courseNameJa: courseName(rules),
    // 表から決められない区分。町のページでは、こういうコースを「曜日が決められない地区」にまとめる
    undetermined: ['burnable', 'non_burnable'].filter((c) => !rules.some((r) => r.category === c)),
    areas,
    period: PERIOD,
    source: { edition_ja: EDITION_JA, source_url: SCHEDULE_PDF, extracted_at: EXTRACTED_AT, extracted_by: MODEL, verified_by: VERIFIED_BY },
    rules,
    overrides,
    unknownPeriods: unknown,
  }));
  console.log(`${i + 1} ${courseName(rules)}: areas ${areas.length} / unknown ${unknown.length}`);
});
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses / areas ${docs.reduce((n, d) => n + d.metadata.areas.length, 0)}`);

// 分からないことを YAML の冒頭のコメントにも書く (データの中では unknown_periods の reason と、area の note・note_detail に入っている)
for (const doc of docs) {
  const file = join(OUTDIR, PERIOD, `course-${doc.metadata.course}.yaml`);
  const lines = [
    `# 東川町 コース ${doc.metadata.course}。tools/pdf-extractor/higashikawa-town/build.mjs が生成する (手で編集しない)。`,
    '# 分からないこと (推測で埋めていない):',
    '# - 祝日に収集するか。町の収集日一覧に書かれていない。収集のある曜日の祝日を unknown_periods にした',
    '# - 収録期間。一覧は 2017-03 作成で期間が書かれていない。2026-12 時点で町のページに載っている一覧を令和8年度に当てはめた',
    '# - 資源ごみの品目 (ペットボトル・プラ・缶・びん・紙・布) は同じ土曜日とした。日程の一覧は「資源ごみ (リサイクル資源)」としか書かず、品目は分別一覧の「資源：○○」による',
  ];
  for (const a of doc.metadata.areas) if (a.note) lines.push(`# - ${a.name}: ${a.note}${a.note_detail}`);
  writeFileSync(file, lines.join('\n') + '\n' + readFileSync(file, 'utf8'));
}
