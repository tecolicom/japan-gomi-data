// 独立照合: 音声対応版ごみ収集カレンダー (HTML) と生成 course YAML を全地区全日で突き合わせる。
//
// 音声対応版は PDF とは別に組まれた「日にち | 曜日 | 収集品目」のテキスト表で、品目を
// 1 つずつ名前で書いている (PDF は色 = 品目の組しか分からない)。したがってこの照合は
// 日付だけでなく、色 → 品目の組の分解 (build.mjs の GROUP2CATS) も検査する。
//
// 市は当月 1 か月分しか公開しない。fetch.mjs が取得した月を cache に溜めていくので、
// cache にある月すべてを照合する (収録時点では 2026-11 のみ)。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse as yamlParse } from 'yaml';
import { parse } from 'node-html-parser';
import { expandRange } from '../../_lib/schedule.mjs';
import { ruleOfThreePct } from '../../_lib/verify.mjs';
import { HERE, CACHE, PERIOD } from './sources.mjs';

const DIR = join(HERE, '../../../municipalities/saitama/koshigaya', PERIOD);

// 音声対応版の品目名 → 正典 category
const ITEM2CAT = {
  燃えるごみ: 'burnable',
  燃えないごみ: 'non_burnable',
  こしるい: 'paper',
  ふるぎるい: 'cloth',
  びん: 'glass_bottle',
  白色トレイ: 'plastic',
  危険ごみ: 'hazardous',
  缶: 'beverage_can',
  ペットボトル: 'pet_bottle',
};

// 音声対応版 1 ページ → Map<iso, category[]>
function readOnsei(file, ym) {
  const year = Number(ym.slice(0, 4)), month = Number(ym.slice(4));
  const table = parse(readFileSync(join(CACHE, file), 'utf8')).querySelector('table');
  if (!table) throw new Error(`${file}: 表が無い`);
  const out = new Map();
  for (const tr of table.querySelectorAll('tr').slice(1)) {
    const [dayCell, , itemCell] = tr.querySelectorAll('td').map((c) => c.text.trim());
    const m = dayCell.match(/^(\d+)月(\d+)日$/);
    if (!m || Number(m[1]) !== month) throw new Error(`${file}: 日付が読めない "${dayCell}"`);
    const iso = `${year}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    const names = itemCell.split(/[\s　]+/).filter(Boolean);
    const cats = names[0] === 'なし' && names.length === 1 ? [] : names.map((n) => {
      if (!ITEM2CAT[n]) throw new Error(`${file} ${iso}: 未知の品目 "${n}"`);
      return ITEM2CAT[n];
    });
    out.set(iso, cats);
  }
  const days = new Date(year, month, 0).getDate();
  if (out.size !== days) throw new Error(`${file}: ${out.size} 日分しか無い (${days} 日のはず)`);
  return out;
}

const pages = readdirSync(CACHE).map((f) => f.match(/^onsei-(\d{6})-chiku(\d{2})\.html$/)).filter(Boolean);
if (pages.length === 0) throw new Error('cache に音声対応版が無い (先に node fetch.mjs)');

let patterns = 0, days = 0, failed = 0;
const months = new Set();
for (const [file, ym, dd] of pages) {
  const district = Number(dd);
  const { rules, overrides = [], unknown_periods: unknown = [] } =
    yamlParse(readFileSync(join(DIR, `course-${district}.yaml`), 'utf8'));
  const actual = expandRange(PERIOD, rules, overrides, unknown);
  const expected = readOnsei(file, ym);
  months.add(ym);
  const diffs = [];
  for (const [iso, exp] of expected) {
    const got = [...(actual.get(iso) || [])].sort().join(',');
    if (got !== [...exp].sort().join(',')) diffs.push({ iso, got, exp: exp.join(',') });
    days++;
  }
  // 独立誤り単位: その月に現れた (地区 × 品目) の組
  patterns += new Set([...expected.values()].flat()).size;
  if (diffs.length) { failed++; console.log(`第${district}地区 ${ym}: ${diffs.length} 件不一致`, diffs.slice(0, 5)); }
  else console.log(`第${district}地区 ${ym}: OK`);
}
if (failed) throw new Error(`${failed} ページで不一致`);
console.log(`OK: ${[...months].join(', ')} の ${pages.length} ページ ${days} 日枠が全一致。` +
  `独立項目 ${patterns} パターン (地区×月×品目) ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(patterns)}/パターン`);
