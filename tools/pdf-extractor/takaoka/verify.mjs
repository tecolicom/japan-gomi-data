// 高岡市の照合。生成 course YAML を次の 3 つと突き合わせる。
//
//  A. 町名別のごみ出しカレンダー (HTML) — 全町名 (637 行) の燃やせるごみの曜日・燃やせないごみの第n週曜日
//     HTML の文 (「毎週月曜日・木曜日」「第1・3週水曜日」) をここで読み直し、その町名の area がいるコースの
//     rules と比べる。町名 1 行 ↔ area 1 つの対応が過不足なく取れることも確かめる。
//     **生成と共有しているもの**: HTML の表の読み取り (towns.mjs)。コースの rules は PDF の日付から
//     classifyRules で決めたもので、build.mjs が HTML の曜日と同じかを確かめてから書いている。
//     つまり規則の欄ではこの照合は build の確認の繰り返しで、効くのは「町名 → コース」の割り当てと
//     生成物の書き換えの検出。日付 (overrides の「−」) は見ない (HTML に日付が無い)。
//  B. PDF の燃やせるごみの「収集地区」の欄 (目で読んで下の PDF_DISTRICTS に書き写した) — 町名ごとの曜日
//     HTML とは別の資料で、地区ごとに「全町内」か町名の列挙。町名単位の HTML の割り当てを確かめる。
//     PDF は町名を全部は書いていない。書いていない町と、HTML に見当たらない PDF の町名は一覧にして
//     KNOWN_* と同じかを見る (増えたら止まる)。
//  C. PDF_SAMPLES — PDF を画像にして目で読んだ表の行・マス (2026-12-14)。字形の見本を使わない道で
//     日付と「−」(収集しない回) を確かめる。
//
// 使い方: node verify.mjs   (先に node fetch.mjs --from-research と build)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { expandRange } from '../../_lib/schedule.mjs';
import { HERE, PERIOD, MONTHS, BURN, NB_COLUMNS, PDF_CORRECTIONS, PDF_ONLY_TOWNS, nbColumnOf } from './sources.mjs';
import { readTowns } from './towns.mjs';

const DIR = join(HERE, '../../../municipalities/toyama/takaoka', PERIOD);
const pad = (n) => String(n).padStart(2, '0');
const docs = readdirSync(DIR).filter((f) => f.startsWith('course-')).map((f) => yamlParse(readFileSync(join(DIR, f), 'utf8')));
if (docs.length !== 15) throw new Error(`course が ${docs.length} 本 (15 本のはず)`);
const towns = readTowns();

// ---- A. HTML の町名ごとの曜日 ----
const WD = { 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA', 日: 'SU' };
function htmlRules(t) {
  const b = t.burnText.match(/^毎週(.)曜日・(.)曜日$/);
  const n = t.nbText.match(/^第(\d)・(\d)週(.)曜日$/);
  if (!b || !n) throw new Error(`A: ${t.name} の曜日が読めない (${t.burnText} / ${t.nbText})`);
  return `burnable:weekly:${WD[b[1]]}${WD[b[2]]}|non_burnable:monthly_nth:${WD[n[3]]}:${n[1]}${n[2]}`;
}
function docRules(d) {
  return d.rules.map((r) => (r.pattern === 'weekly'
    ? `${r.category}:weekly:${r.days.join('')}`
    : `${r.category}:${r.pattern}:${(r.days || []).join('')}:${(r.occurrences || []).join('')}`)).join('|');
}
// PDF に合わせた町 (sources.mjs の PDF_CORRECTIONS・PDF_ONLY_TOWNS) は、PDF の地区の燃やせないごみの欄で期待値を作る。
// この表は生成と共有している。PDF の側の確かさは検証 B (地区の欄の転記) に拠る
const pdfRules = (burn, district) => {
  const col = NB_COLUMNS[nbColumnOf(district)];
  return `burnable:weekly:${BURN[burn].days.join('')}|non_burnable:monthly_nth:${col.day}:${col.occ.join('')}`;
};
const areas = docs.flatMap((d) => d.metadata.areas.map((a) => ({ a, d, used: 0 })));
let aFail = 0;
for (const t of towns) {
  // 同じ地区の中で燃やせるごみの曜日が割れる町は「町名（月・木）」のように、HTML のその行の曜日が名前に付いていること
  const split = towns.some((x) => x.name === t.name && x.district === t.district && x.burnText !== t.burnText);
  const wd = t.burnText.match(/^毎週(.)曜日・(.)曜日$/);
  const names = split ? [`${t.name}（${wd[1]}・${wd[2]}）`] : [t.name, `${t.name}（${t.district}地区）`];
  const cands = areas.filter((x) => names.includes(x.a.name));
  const corr = PDF_CORRECTIONS.find((c) => c.name === t.name);
  if (corr && t.district !== corr.htmlDistrict) throw new Error(`A: ${t.name} の HTML の地区が ${t.district} (${corr.htmlDistrict} のはず)`);
  const want = corr ? pdfRules(t.burn, corr.district) : htmlRules(t);
  const hit = cands.filter((x) => docRules(x.d) === want);
  if (hit.length !== 1) {
    aFail++;
    console.log(`A: ${t.name} (${t.district}) ${t.burnText}・${t.nbText}: 合う area が ${hit.length} (同名 ${cands.length})`);
    continue;
  }
  hit[0].used++;
}
for (const p of PDF_ONLY_TOWNS) {
  if (towns.some((t) => t.name === p.name)) throw new Error(`A: PDF にだけあるはずの ${p.name} が HTML にある`);
  const hit = areas.filter((x) => x.a.name === p.name && docRules(x.d) === pdfRules(p.burn, p.district));
  if (hit.length !== 1) { aFail++; console.log(`A: PDF にだけある ${p.name} の area が ${hit.length}`); continue; }
  hit[0].used++;
}
const unused = areas.filter((x) => x.used !== 1);
for (const x of unused) console.log(`A: area ${x.a.name} (course-${x.d.metadata.course}) が HTML の行と ${x.used} 回対応`);
if (aFail || unused.length) throw new Error(`A: 不一致 ${aFail} 行 / 対応しない area ${unused.length}`);
console.log(`A: HTML の町名 ${towns.length} 行と PDF にだけある ${PDF_ONLY_TOWNS.length} 町が area ${areas.length} と 1 対 1 で対応し、曜日が全部一致 (PDF に合わせた ${PDF_CORRECTIONS.length} 町を含む)。` +
  `独立項目 ${towns.length} 行 ゼロ不一致 → 割り当ての誤り 95% 信頼で <${ruleOfThreePct(towns.length)}/行`);

// ---- B. PDF の「収集地区」の欄 ----
// 燃やせるごみの表の左の欄を目で読んで書き写したもの (2026-12-14)。
// all = 「全町内」の地区。named = 町名の列挙 (「の一部」は両方の曜日にあるはずの町)。
// except = 「〇〇以外の町内」。
export const PDF_DISTRICTS = {
  MOTH: {
    all: ['定塚', '野村', '能町', '牧野', '伏木', '古府', '中田', '福岡', '西五位', '赤丸'],
    named: {
      下関: { except: ['上関町', '上関'] },
      二塚: ['上伏間江', '下伏間江'],
      平米: ['片原中島町', '片原町', '高片原町', '丸の内', '本町', '本丸町', 'あわら町', '広小路', '坂下町', '小馬出町',
        '源平町', '平米町', '三番町の一部', '木舟町の一部', '片原横町の一部', '堀上町の一部'],
      成美: ['向野町', '向野本町', '江尻', '宝町', '鶴寄町', '大坪町', '春日丘', '江尻新町', '明野町', '熊野町の一部',
        '志貴野しらとり台'],
      博労: ['大工中町', '大鋸屋町', '白金町', '南幸町の一部', '関町の一部', '鴨島町一区の一部'],
      戸出: ['狼', '曙町', '伊勢領', '市野瀬', '戸出町の一部'],
    },
  },
  TUFR: {
    all: ['横田', '西条', '川原', '東五位', '福田', '小勢', '佐野', '木津', '立野', '太田', '守山', '二上', '国吉',
      '石堤', '山王', '大滝', '五位山'],
    named: {
      下関: ['上関町', '上関'],
      二塚: { except: ['上伏間江', '下伏間江'] },
      平米: ['御馬出町', '一番町', '守山町', '千木屋町', '三番町の一部', '木舟町の一部', '片原横町の一部', '堀上町の一部'],
      成美: ['京町', '木町', '五福町', '新成町', '開発本町', '大町', '袋町', '熊野町の一部'],
      博労: ['蓮美町', '利屋町', '永楽町', '泉町', '鐘紡町', '清水町', '風呂屋町', '博労本町', '博労町', '旅籠町', '二番町',
        '中島町', '鴨島町', '通町', '南幸町の一部', '関町の一部', '鴨島町一区の一部'],
      戸出: ['醍醐', '西部金屋', '石代', '吉住', '吉住新', '大清水', '春日', '竹', '光明寺', '六十歩', '放寺', '放寺新',
        '行兼', '岡御所', '徳市', '戸出町六丁目', '戸出町七丁目', '戸出町の一部'],
    },
  },
};
// PDF の戸出の欄は、HTML で地区が北般若・是戸・醍醐になっている町も含む (戸出全域)
const DISTRICT_GROUP = { 戸出: ['戸出', '北般若', '是戸', '醍醐'] };
// PDF の町名と HTML の町名の書き方の違い。照合のために対応させたもの (データには使っていない)
const ALIASES = {
  上関: ['上関', '上関二区', '上関ニュータウン'], // HTML は上関の区・団地を別の行にしている
  醍醐: ['醍醐', '醍醐油屋', '醍醐今庄', '醍醐後正寺', '醍醐須田', '醍醐夏住', '醍醐横越上', '醍醐横越下'],
  旅籠町: ['旅篭町'], // 異体字
};
const KANJI_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function htmlNamesFor(p, district) {
  if (ALIASES[p]) return ALIASES[p];
  const q = p.replace(/([一二三四五六七八九])丁目$/, (_, k) => `${KANJI_NUM[k]}丁目`);
  const out = [q, `${q}（${district}地区）`];
  if (district === '戸出' && !q.startsWith('戸出')) out.push(`戸出${q}`);
  return out;
}
const inDistrict = (t, d) => t.district.split('・').some((x) => (DISTRICT_GROUP[d] || [d]).includes(x));
const covered = new Set();
const bFail = [];
const pdfOnly = [];
const otherDistrict = [];
let bChecked = 0;
for (const [kind, spec] of Object.entries(PDF_DISTRICTS)) {
  const other = kind === 'MOTH' ? 'TUFR' : 'MOTH';
  for (const d of spec.all) {
    for (const t of towns.filter((x) => inDistrict(x, d))) {
      covered.add(t);
      bChecked++;
      if (t.burn !== kind) bFail.push(`${d} は全町内 ${kind} だが HTML の ${t.name} は ${t.burn}`);
    }
  }
  for (const [d, list] of Object.entries(spec.named)) {
    const rows = towns.filter((x) => inDistrict(x, d));
    if (list.except) {
      const ex = new Set(list.except.flatMap((p) => htmlNamesFor(p, d)));
      for (const t of rows.filter((x) => !ex.has(x.name))) {
        covered.add(t); bChecked++;
        if (t.burn !== kind) bFail.push(`${d} の「${list.except.join('・')}以外」は ${kind} だが HTML の ${t.name} は ${t.burn}`);
      }
      for (const t of rows.filter((x) => ex.has(x.name))) {
        covered.add(t); bChecked++;
        if (t.burn !== other) bFail.push(`${d} の ${t.name} は ${kind} の除外だが HTML は ${t.burn}`);
      }
      continue;
    }
    for (const raw of list) {
      const part = raw.endsWith('の一部');
      const p = raw.replace(/の一部$/, '');
      const names = new Set(htmlNamesFor(p, d));
      // 「清水町」は HTML の「清水町1丁目」〜 も含む
      const isSplit = (x) => new Set(towns.filter((y) => y.name === x.name).map((y) => y.burn)).size === 2;
      // 「清水町」は HTML の「清水町1丁目」〜 も含む。「戸出町の一部」は丁目のうち曜日が分かれているものだけ
      // (戸出町六丁目・七丁目は別に名前があり、一丁目は PDF に名前が無い)
      let chome = rows.filter((x) => x.name.startsWith(p) && /^\d+丁目$/.test(x.name.slice(p.length)));
      if (part) chome = chome.filter(isSplit);
      let hit = [...rows.filter((x) => names.has(x.name)), ...chome];
      if (!hit.length) {
        // 地区の欄が HTML の地区と違う町 (江尻新町は PDF では成美、HTML では能町)
        hit = towns.filter((x) => names.has(x.name));
        if (hit.length) otherDistrict.push(`${kind} ${d}: ${raw} → HTML では ${[...new Set(hit.map((x) => x.district))].join('・')}`);
      }
      if (!hit.length) { pdfOnly.push(`${kind} ${d}: ${raw}`); continue; }
      for (const t of hit) {
        covered.add(t); bChecked++;
        const kinds = new Set(towns.filter((x) => x.name === t.name && x.district === t.district).map((x) => x.burn));
        if (part ? kinds.size !== 2 : !kinds.has(kind)) {
          bFail.push(`${d} の ${raw} (${kind}) と HTML の ${t.name} (${[...kinds].join('/')}) が合わない`);
        }
      }
    }
  }
}
const unlisted = towns.filter((t) => !covered.has(t)).map((t) => `${t.district} ${t.name} ${t.burn}`);
// PDF の地区の欄に名前の無い HTML の町 (2026-12-14 の版)。PDF が町名を全部は書いていないためで、誤りとは限らない
export const KNOWN_UNLISTED = [
  '成美 開発町 TUFR',
  '博労 鴨島 TUFR',
  '成美 江尻白山町 MOTH',
  '平米 大手町 MOTH',
  '成美 志貴野町 TUFR',
  '成美 地子木町 TUFR',
  '博労 白銀町 TUFR',
  '成美 成美町 TUFR',
  '博労 大工町 MOTH',
  '戸出 戸出 TUFR',
  '戸出 戸出葵町 TUFR',
  '戸出 戸出青園町 TUFR',
  '戸出 戸出池田町 MOTH',
  '戸出 戸出市野瀬新 MOTH',
  '是戸 戸出西三ケ TUFR',
  '戸出 戸出町1丁目 TUFR',
  '博労 南町 MOTH',
  '博労 南町 TUFR',
  '成美 向野二区 MOTH',
  '平米 元町 MOTH',
];
// HTML に見当たらない PDF の町名
export const KNOWN_PDF_ONLY = [
  'MOTH 成美: 志貴野しらとり台',
  'MOTH 戸出: 曙町',
  'TUFR 戸出: 放寺新',
];
// HTML と地区の違う PDF の町名
export const KNOWN_OTHER_DISTRICT = ['MOTH 成美: 江尻新町 → HTML では 能町'];
for (const f of bFail) console.log(`B: ${f}`);
console.log(`B: PDF に名前の無い HTML の町 ${unlisted.length}: ${unlisted.join(' / ')}`);
console.log(`B: HTML に見当たらない PDF の町名 ${pdfOnly.length}: ${pdfOnly.join(' / ')}`);
console.log(`B: HTML と地区が違う PDF の町名 ${otherDistrict.length}: ${otherDistrict.join(' / ')}`);
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
if (bFail.length) throw new Error(`B: PDF の地区の欄と HTML の曜日が ${bFail.length} 件合わない`);
if (!same(unlisted, KNOWN_UNLISTED)) throw new Error('B: PDF に名前の無い町が KNOWN_UNLISTED と違う');
if (!same(pdfOnly, KNOWN_PDF_ONLY)) throw new Error('B: HTML に無い PDF の町名が KNOWN_PDF_ONLY と違う');
if (!same(otherDistrict, KNOWN_OTHER_DISTRICT)) throw new Error('B: 地区が違う PDF の町名が KNOWN_OTHER_DISTRICT と違う');
console.log(`B: PDF の地区の欄で曜日が決まる HTML の町 ${covered.size} 行 (延べ ${bChecked} 件) がすべて一致`);

// ---- C. PDF を目で読んだ値 ----
// 燃やせるごみ: [PDF, 月の行 (0=4月 … 11=3月), 9 回分 ('-' は収集しない回)]
// 燃やせないごみ: [月の行, 10 欄 (第1・3 月火水木金, 第2・4 月火水木金) の 2 つの日]
export const PDF_SAMPLES = {
  burnable: [
    ['MOTH', 0, '2 6 9 13 16 20 23 27 30'],
    ['MOTH', 1, '- 7 11 14 18 21 25 28'],
    ['MOTH', 3, '2 6 9 13 16 20 23 27 30'],
    ['MOTH', 8, '3 7 10 14 17 21 24 28 -'],
    ['MOTH', 9, '4 7 - 14 18 21 25 28'],
    ['MOTH', 10, '1 4 8 - 15 18 22 25'],
    ['TUFR', 5, '1 4 8 11 15 18 22 25 29'],
    ['TUFR', 7, '3 6 10 13 17 20 24 27'],
    ['TUFR', 8, '1 4 8 11 15 18 22 25 29'],
    ['TUFR', 9, '- 5 8 12 15 19 22 26 29'],
    ['TUFR', 10, '2 5 9 12 16 19 - 26'],
    ['TUFR', 11, '2 5 9 12 16 19 23 26 30'],
  ],
  non_burnable: [
    [1, '- 18|- 19|6 20|7 21|1 15|11 25|12 26|13 27|14 28|8 22'],
    [5, '7 21|1 15|2 16|3 17|4 18|14 28|8 22|9 23|10 24|11 25'],
    [9, '4 18|5 19|6 20|7 21|- 15|- 25|12 26|13 27|14 28|8 22'],
    [10, '1 15|2 16|3 17|4 18|5 19|8 22|9 -|10 24|- 25|12 26'],
  ],
};
const NB_KEYS = ['MO:13', 'TU:13', 'WE:13', 'TH:13', 'FR:13', 'MO:24', 'TU:24', 'WE:24', 'TH:24', 'FR:24'];
const KIND_DAYS = { MOTH: 'MOTH', TUFR: 'TUFR' };
const monthDates = (exp, r, cat) => {
  const { year, month } = MONTHS[r];
  return [...exp.entries()].filter(([d, cs]) => d.startsWith(`${year}-${pad(month)}-`) && cs.includes(cat))
    .map(([d]) => Number(d.slice(8))).sort((a, b) => a - b);
};
let cCells = 0, cFail = 0;
for (const d of docs) {
  const exp = expandRange(PERIOD, d.rules, d.overrides ?? [], []);
  const burnDays = d.rules.find((r) => r.category === 'burnable').days.join('');
  const nbr = d.rules.find((r) => r.category === 'non_burnable');
  const nbKey = `${(nbr.days || []).join('')}:${(nbr.occurrences || []).join('')}`;
  const kind = burnDays === 'MOTH' ? 'MOTH' : burnDays === 'TUFR' ? 'TUFR' : null;
  for (const [k, r, s] of PDF_SAMPLES.burnable) {
    if (KIND_DAYS[k] !== kind) continue;
    const want = s.split(' ').filter((x) => x !== '-').map(Number);
    const got = monthDates(exp, r, 'burnable');
    cCells += s.split(' ').length;
    if (got.join() !== want.join()) { cFail++; console.log(`C: course-${d.metadata.course} 燃やせるごみ ${MONTHS[r].month}月 生成 [${got}] 目視 [${want}]`); }
  }
  const col = NB_KEYS.indexOf(nbKey);
  if (col < 0) throw new Error(`C: course-${d.metadata.course} の燃やせないごみの規則 ${nbKey} が表の欄に無い`);
  for (const [r, s] of PDF_SAMPLES.non_burnable) {
    const want = s.split('|')[col].split(' ').filter((x) => x !== '-').map(Number);
    const got = monthDates(exp, r, 'non_burnable');
    cCells += 2;
    if (got.join() !== want.join()) { cFail++; console.log(`C: course-${d.metadata.course} 燃やせないごみ ${MONTHS[r].month}月 生成 [${got}] 目視 [${want}]`); }
  }
}
if (cFail) throw new Error(`C: ${cFail} か所で目視と違う`);
console.log(`C: PDF を目で読んだ燃やせるごみ ${PDF_SAMPLES.burnable.length} 行・燃やせないごみ ${PDF_SAMPLES.non_burnable.length} 行 (延べ ${cCells} 回分、全コース) が生成データと一致`);
