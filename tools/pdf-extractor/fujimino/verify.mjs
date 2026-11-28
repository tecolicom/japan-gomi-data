// 独立照合: 英語版カレンダー PDF (市公式・別組版) を日付数字 + セル背景色だけで
// 独立抽出 (extract_fujimino.py の en モード。日本語ラベル文字列は読まない) し、
// 生成した course YAML の展開と全日 diff する。組版・版面が異なる表現同士の照合なので、
// 日本語版 PDF のレイアウト由来の系統誤りがあればここで出る。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { findPython } from '../../_lib/python.mjs';
import { diffRange, ruleOfThreePct } from '../../_lib/verify.mjs';
import { COURSES, CACHE, PERIOD, enPdfFile } from './sources.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const HANDLE = 'fujimino';
const PREF = 'saitama';
const DIR = join(HERE, `../../../municipalities/${PREF}/${HANDLE}/${PERIOD}`);
const SCRIPT = join(HERE, 'extract_fujimino.py');
const PY = findPython(['pdfplumber']);

let patterns = 0, failed = 0;
for (const c of COURSES) {
  const f = `course-${c.id}.yaml`;
  const { metadata, rules, overrides = [], unknown_periods: unknown = [] } =
    yamlParse(readFileSync(join(DIR, f), 'utf8'));
  const raw = execFileSync(PY, [SCRIPT, join(CACHE, enPdfFile(c)), 'en'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const byCat = JSON.parse(raw);
  const expected = new Map();
  for (const [cat, ds] of Object.entries(byCat)) {
    for (const d of ds) {
      if (!expected.has(d)) expected.set(d, []);
      expected.get(d).push(cat);
    }
  }
  const diffs = diffRange(metadata.period, rules, overrides, expected, unknown);
  patterns += rules.length;
  if (diffs.length) { failed++; console.log(`${f}: ${diffs.length} 件不一致`, diffs.slice(0, 5)); }
  else console.log(`${f}: OK (英語版 ${[...expected.values()].reduce((a, v) => a + v.length, 0)} 収集セル)`);
}
if (failed) throw new Error(`${failed} コースで不一致`);
console.log(`OK: 全コース一致。独立項目 ${patterns} パターン ゼロ不一致 → 片側性誤り 95% 信頼で <${ruleOfThreePct(patterns)}/パターン`);
