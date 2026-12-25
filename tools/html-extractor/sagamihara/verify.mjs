// 相模原: 生成 course YAML を、research/ の写しを build とは別のコードで読み直した期待日程と比べる。
//
// build と共有するもの: 入力の写し (research/1008307〜1008310 の .txt)、収録期間、休止日の 4 日。
// 共有しないもの: 行の読み方 (ここでは正規表現 1 本で区切る。parse.mjs は使わない)、
//   区分→カテゴリの対応 (ここに別に書く)、日付の展開 (ここでは UTC の日付で回す。build は schedule.mjs)。
// したがってこの照合は「写しから YAML への変換」の誤りを見つけるが、写しそのものの誤りは見つけない。
// 写しの読み取りは冊子 p38-39 との目視照合 (research/nittei_202610-p38-39.txt) で別に確かめた。
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MUNI = join(HERE, '../../../municipalities/kanagawa/sagamihara');
const PERIOD = '2026-10--2027-03';
const DIR = join(MUNI, PERIOD);
const OFF = new Set(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']); // 令和8年度 年末年始 (1026380)
const WEEK = '日月火水木金土';
// 列 → カテゴリ (taxonomy.yaml の説明と同じ対応を、build とは別にここで書く)
const COLS = [
  ['glass_bottle', 'beverage_can', 'metal', 'cloth', 'paper'], // 資源
  ['plastic'], // プラスチック
  ['pet_bottle', 'hazardous'], // ペットボトル・有害ごみ
  ['burnable'], // 燃やすしかないごみ
];
const FILES = { midori: '1008307-midori.txt', chuo: '1008308-chuo.txt', minami: '1008309-minami.txt' };

// 写しの行 → { names:[area名], cols:[Set<曜日番号>] }
const ROW = /^(.+?) \| (.)曜日 \| (.)曜日 \| (.)曜日 \| (.)曜日・(.)曜日 \| (?:橋本台環境事業所|麻溝台環境事業所|津久井クリーンセンター)$/;
function readRows(file) {
  const out = [];
  for (const l of readFileSync(join(MUNI, 'research', file), 'utf8').split('\n')) {
    if (!l.includes(' | ') || l.startsWith('#')) continue;
    const m = l.match(ROW);
    if (!m) throw new Error(`${file}: 読めない行 "${l}"`);
    const town = m[1].replace(/\s*【注\d】/, '');
    const ch = town.match(/^(.+?)(\d+)(?:～(\d+)|・(\d+))?丁目$/);
    let names = [town];
    if (ch) {
      const nums = ch[3] ? Array.from({ length: +ch[3] - +ch[2] + 1 }, (_, i) => +ch[2] + i) : ch[4] ? [+ch[2], +ch[4]] : [+ch[2]];
      names = nums.map((n) => `${ch[1]}${n}丁目`);
    }
    const d = (c) => WEEK.indexOf(c);
    out.push({ names, cols: [new Set([d(m[2])]), new Set([d(m[3])]), new Set([d(m[4])]), new Set([d(m[5]), d(m[6])])] });
  }
  return out;
}

// 期待日程: 2026-10-01〜2027-03-31 を UTC で 1 日ずつ。
function expectedFor(cols) {
  const exp = new Map();
  for (let t = Date.UTC(2026, 9, 1); t <= Date.UTC(2027, 2, 31); t += 86400000) {
    const d = new Date(t);
    const key = d.toISOString().slice(0, 10);
    if (OFF.has(key)) continue;
    const cats = [];
    cols.forEach((days, i) => { if (days.has(d.getUTCDay())) cats.push(...COLS[i]); });
    if (cats.length) exp.set(key, cats);
  }
  return exp;
}

// 生成物: area 名 → course (区ごと)
const courses = new Map(); // ward -> Map<name, doc>
for (const f of readdirSync(DIR).filter((x) => x.startsWith('course-') && x.endsWith('.yaml'))) {
  const doc = yamlParse(readFileSync(join(DIR, f), 'utf8'));
  const ward = doc.metadata.course.split('-')[0];
  if (!courses.has(ward)) courses.set(ward, new Map());
  for (const a of doc.metadata.areas) {
    if (courses.get(ward).has(a.name)) throw new Error(`${ward}: area ${a.name} が 2 コースにある`);
    courses.get(ward).set(a.name, doc);
  }
}

let rows = 0, areas = 0, failed = 0;
const seen = new Map([...courses.keys()].map((w) => [w, new Set()]));
for (const [ward, file] of Object.entries(FILES)) {
  for (const r of readRows(file)) {
    rows++;
    const exp = expectedFor(r.cols);
    for (const name of r.names) {
      areas++;
      const doc = courses.get(ward)?.get(name);
      if (!doc) { console.log(`  [YAML に無い] ${ward} ${name}`); failed++; continue; }
      seen.get(ward).add(name);
      const diffs = diffRange(PERIOD, doc.rules, doc.overrides || [], exp, doc.unknown_periods || []);
      if (diffs.length) { console.log(`  [不一致] ${ward} ${name}: ${diffs.length} 日`, JSON.stringify(diffs.slice(0, 3))); failed++; }
    }
  }
}
for (const [ward, m] of courses) for (const name of m.keys())
  if (!seen.get(ward).has(name)) { console.log(`  [写しに無い] ${ward} ${name}`); failed++; }

if (failed) { console.log(`NG: ${failed} 件`); process.exit(1); }
console.log(`OK: 写し ${rows} 行 (area ${areas}) の 4 区分×曜日と年末年始が、生成 ${[...courses.values()].reduce((s, m) => s + m.size, 0)} area の収集日と全日一致`);
console.log(`確率的信頼度 (変換の誤り): 行 ${rows} 件ゼロ不一致 → 95% 信頼で行あたり <${ruleOfThreePct(rows)}`);
