// 柏崎市: 地区ごとの日本語版カレンダー PDF の表 (extract.py) + 案内ページの収集地区の一覧 → course YAML。
//
// meta.yaml / taxonomy.yaml は生成しない (手書きが正典)。ここが書くのは course-*.yaml だけ。
// 使い方: EXTRACTED_AT=YYYY-MM-DD node build.mjs   (先に node fetch.mjs)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expandRange, periodDates, categoriesOn } from '../../_lib/schedule.mjs';
import { courseDoc, writeCourses } from '../../_lib/emit.mjs';
import { classifyRules } from '../../_lib/classify.mjs';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE, PERIOD, EDITION_JA, COLUMNS, pdfFile } from './sources.mjs';
import { parseIndex, parseAreas, eventsOf } from './parse.mjs';
import { readTable } from './read.mjs';

const EXTRACTED_AT = process.env.EXTRACTED_AT;
if (!EXTRACTED_AT) throw new Error('EXTRACTED_AT を環境変数で渡す (Date.now は使わない)');

const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'niigata', 'kashiwazaki');
const CAT_ORDER = ['burnable', 'non_burnable', 'beverage_can', 'spray_can', 'glass_bottle', 'hazardous', 'plastic', 'pet_bottle', 'paper'];

const VERIFIED_BY =
  'claude-opus-5-5 (柏崎市「令和8(2026)年度 資源物・ごみ収集カレンダー」の地区別 PDF (日本語版・テキスト層あり) の表を読み、' +
  'expandRange の再展開が表の実日付と全 365 日一致することを確かめた。' +
  '照合: 別に組まれた英語版 PDF と 17 地区 × 365 日を全日で照合して不一致 0、目で読んだ PDF の行と照合して不一致 0。詳細は meta.yaml)';

// ABR 町字との対応。柏崎市の ABR は農村部の町字を「大字鯨波」のように「大字」付きで持ち、
// 同じ名前の丁目 (鯨波一〜三丁目) を別に持つことがある。
//   - 「大字」を除いた名前が area の name と完全に一致する町字を集める
//   - 1 件だけなら yomi と machiaza_id を付ける
//   - 複数 (大字と丁目の両方) なら、町内会がそのどこまでを含むか資料に無いので machiaza_id は付けず、
//     読みがすべて同じときだけ yomi を付ける
//   - 一致しなければ何も付けない (推測で読みを付けない)
const abr = JSON.parse(readFileSync(join(CACHE, 'abr-town.json'), 'utf8')).towns;
const stripOaza = (s) => s.replace(/^大字/, '');
function withAbr(a) {
  const hits = abr.filter((t) => stripOaza(t.oaza) === a.name);
  const out = { name: a.name };
  const kanas = [...new Set(hits.map((t) => t.kana && t.kana.replace(/^おおあざ/, '')))];
  if (hits.length && kanas.length === 1 && kanas[0]) out.yomi = kanas[0];
  if (hits.length === 1) out.machiaza_id = `${hits[0].lg}-${hits[0].id}`;
  if (a.note) out.note = a.note;
  return out;
}
// 読みのある area を読みの順 (コードポイント順) に、読みの無い area はその後に名前の順で並べる
const sortKey = (a) => (a.yomi ? '0' + a.yomi : '1' + a.name);
const byKey = (a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

// 日本語版と英語版で日付が食い違う欄。日本語版を採り、規則の note に残す (下流で表示されるとは限らない)
const RULE_NOTES = {
  '4A': {
    cats: ['beverage_can', 'spray_can', 'glass_bottle', 'hazardous'],
    note: '2026年9月は日本語版のカレンダーが 11日・25日 (金)、英語版が 11日・15日 (15日は火曜) で食い違う。ほかの月はすべて金曜なので日本語版の 25日を採った',
  },
};

// 地区全体にかかる分からないこと (area の note に書く)
const AREA_CAVEATS = {
  '2B': 'この地区のカレンダーは差し替え版 (2026-04-22 作成)。何が変わったかは資料に無く、2026年2月に配られた紙のカレンダーと違う日があるかもしれない',
  '4A': '2026年9月の空き缶・スプレー缶・空きびん・廃蛍光管は、日本語版のカレンダーが 25日、英語版が 15日で食い違う。日本語版を採った',
};
// PDF の「収集対象町内会」の欄で表記が違う area (どちらが正しいかは確かめていない。area は案内ページの表記)。
// PDF の欄は行末に読点を置かずに改行することがある (2B「小町\n田町」、5B「長浜町\n新田畑」、9B「下軽井川\n御山町」)。
// その改行は区切りとして読む (つなぐと「小町田町」のような PDF に無い名前になる)。
// 下の表は build が PDF と案内ページを 1 件ずつ比べた違いと完全に一致しなければ throw する。
const AREA_NAME_DIFFS = {
  '2B': { '新橋': 'カレンダー PDF では「新橋１・２」' },
  '4A': { '田中(宝町)': 'カレンダー PDF では「田中・宝町」' },
  '5B': { '松美町': 'カレンダー PDF では「松美」' },
  '8A': { '劔': 'カレンダー PDF では「剱」' },
  '8B': { '北条地区': 'カレンダー PDF では「北条全域」' },
};

const py = findPython(['pdfplumber']);
const dates = periodDates(PERIOD);
const index = parseIndex(readFileSync(join(CACHE, 'index.html'), 'utf8'));
const docs = [];
const pdfAreaDiffs = [];
for (const dist of index) {
  const where = `${dist.id}地区`;
  const tab = readTable(py, join(CACHE, pdfFile('ja', dist.id)), 'ja', where);
  const { events, skipped } = eventsOf(tab, COLUMNS, dates, where);

  // 規則化。燃やすごみは表の上の文の曜日 (weekly)。表の品目は classifyRules で、休止を挟まず
  // 全週そろうときだけ weekly、それ以外は実日付の列挙 (monthly_specific)。
  // stopTolerance 0: 「プラは月 4 回」の地区で月曜が 5 回ある月の 1 日を「休止」と書かないため
  // (表に日付が無いだけで、休みと告知された日ではない)
  const tableEvents = Object.fromEntries(dates.map((d) => [d, events[d].filter((c) => c !== 'burnable')]));
  const { rules: tableRules } = classifyRules({ dates, events: tableEvents, catOrder: CAT_ORDER.slice(1), stopTolerance: 0 });
  const rules = [{ category: 'burnable', pattern: 'weekly', days: tab.burnable.days }, ...tableRules];
  // 同じ列の品目は同じ日付列を共有させる (YAML anchor になり同日収集が明示される)
  for (const col of COLUMNS) {
    const rs = rules.filter((r) => col.cats.includes(r.category) && r.pattern === 'monthly_specific');
    for (const r of rs.slice(1)) if (r.dates.join() === rs[0].dates.join()) r.dates = rs[0].dates;
  }
  // 英語版と食い違う欄の注記 (verify.mjs の KNOWN_DIFFS と同じもの)。生成は日本語版のとおり
  for (const r of rules) {
    const k = RULE_NOTES[dist.id];
    if (k && k.cats.includes(r.category)) r.note = k.note;
  }
  // 規則と実日付の食い違いは「燃やすごみの年末年始の休み」だけを許す
  const overrides = [];
  for (const d of dates) {
    const predicted = categoriesOn(new Date(d + 'T00:00:00'), rules, []).slice().sort().join(',');
    const actual = [...events[d]].sort().join(',');
    if (predicted === actual) continue;
    if (tab.burnable.off.includes(d) && actual === '' && predicted === 'burnable') {
      overrides.push({ date: d, cancelled: true, note: '年末年始 (12/30・12/31・1/1) は燃やすごみを回収しない' });
      continue;
    }
    throw new Error(`${where} ${d}: 規則 [${predicted}] と表 [${actual}] が食い違う`);
  }
  // 自己検証: rules + overrides の再展開が実日付と全日一致するか
  const expanded = expandRange(PERIOD, rules, overrides, []);
  for (const d of dates) {
    const exp = [...events[d]].sort().join(',');
    const got = [...(expanded.get(d) || [])].sort().join(',');
    if (got !== exp) throw new Error(`${where} 自己照合NG ${d}: got[${got}] exp[${exp}]`);
  }

  // area は案内ページの一覧から作る。PDF の「収集対象町内会」の欄との違いは記録だけする (meta.yaml)
  const areas = parseAreas(dist.areasText);
  // PDF の欄の改行は区切り (行末の読点の有無にかかわらず)
  const pdfAreas = parseAreas(tab.areasText.replace(/、?\n/g, '、'));
  if (pdfAreas.length !== areas.length) {
    throw new Error(`${where}: 町内会の数が案内ページ ${areas.length} / PDF ${pdfAreas.length} で違う`);
  }
  const fmt = (a) => a.name + (a.note ? `(${a.note})` : '');
  const found = {};
  areas.forEach((a, i) => {
    if (fmt(a) === fmt(pdfAreas[i])) return;
    found[a.name] = pdfAreas[i].name;
    pdfAreaDiffs.push(`${where}: 案内ページ「${fmt(a)}」/ PDF「${fmt(pdfAreas[i])}」`);
  });

  // 資料で分からないことを、公開カレンダーに出る area の note に書く (規則の note は表示されないため)
  const caveat = AREA_CAVEATS[dist.id];
  const nameDiff = AREA_NAME_DIFFS[dist.id] || {};
  // AREA_NAME_DIFFS は上で見つけた違いと過不足なく一致すること (PDF 側の名前は parseAreas と同じく数字を半角にして比べる)
  const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const listed = Object.fromEntries(Object.entries(nameDiff).map(([k, v]) => [k, z2h(v.match(/「(.+)」/)[1])]));
  if (JSON.stringify(Object.entries(listed).sort()) !== JSON.stringify(Object.entries(found).sort())) {
    throw new Error(`${where}: AREA_NAME_DIFFS ${JSON.stringify(listed)} が PDF との違い ${JSON.stringify(found)} と合わない`);
  }
  for (const a of areas) {
    const extra = [nameDiff[a.name], caveat].filter(Boolean);
    if (extra.length) a.note = [a.note, ...extra].filter(Boolean).join('。');
  }

  docs.push(courseDoc({
    city: 'kashiwazaki',
    course: dist.id,
    courseNameJa: `${dist.id}地区`,
    areas: areas.map(withAbr).sort(byKey),
    period: PERIOD,
    source: {
      edition_ja: EDITION_JA,
      source_url: dist.ja,
      extracted_at: EXTRACTED_AT,
      extracted_by: 'claude-opus-5-5',
      verified_by: VERIFIED_BY,
    },
    rules,
    overrides,
  }));
  const summary = rules.map((r) => `${r.category}:${r.pattern === 'weekly' ? r.days.join('') : r.pattern}`).join(' ');
  console.log(`${dist.id}: areas ${areas.length} / overrides ${overrides.length} / 庭の草 ${skipped.yard?.length ?? 0} 日・粗大 ${skipped.oversized?.length ?? 0} 日 (収録しない) / ${summary}`);
}
for (const s of pdfAreaDiffs) console.log('area の表記差:', s);
console.log(`generated ${writeCourses(OUTDIR, PERIOD, docs)} courses`);
