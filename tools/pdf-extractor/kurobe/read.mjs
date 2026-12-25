// cache/ の地区別 PDF を extract.py で読む (build.mjs と verify.mjs が共有する)。
// 読む前に SHA-256 を sources.mjs の値と比べる (市が差し替えたら止まる)。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findPython } from '../../_lib/python.mjs';
import { HERE, CACHE } from './sources.mjs';

let py;
export function readDistrict(d) {
  const path = join(CACHE, d.file);
  const got = createHash('sha256').update(readFileSync(path)).digest('hex');
  if (got !== d.sha256) throw new Error(`${d.file} (${d.name}) の SHA-256 が sources.mjs と違う (${got})。市が差し替えた? 読み取りを見直す`);
  py ??= findPython(['pdfplumber', 'PIL']);
  return JSON.parse(execFileSync(py, ['-I', join(HERE, 'extract.py'), path], { encoding: 'utf8', maxBuffer: 1 << 26 }));
}

// 「収集日（基準日）」の欄の文 → [{ days: ['TU'], occurrences: null | [1,3] }]
//   毎週火・土曜日 / 毎月第1・3・4・5金曜日 / 毎月第２火曜日及び第４土曜日 / 毎月第１・３火曜日
const WD = { 日: 'SU', 月: 'MO', 火: 'TU', 水: 'WE', 木: 'TH', 金: 'FR', 土: 'SA' };
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
export function parseRuleText(text) {
  const t = z2h(text);
  let m = t.match(/^毎週(.)・(.)曜日$/);
  if (m && WD[m[1]] && WD[m[2]]) return [{ days: [WD[m[1]], WD[m[2]]], occurrences: null }];
  return t.split('及び').map((part, i) => {
    m = part.match(i === 0 ? /^毎月第([1-5](?:・[1-5])*)(.)曜日$/ : /^第([1-5](?:・[1-5])*)(.)曜日$/);
    if (!m || !WD[m[2]]) throw new Error(`基準日の文 "${text}" が読めない`);
    return { days: [WD[m[2]]], occurrences: m[1].split('・').map(Number) };
  });
}
