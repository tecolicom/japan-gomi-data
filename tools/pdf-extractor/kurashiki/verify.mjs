// 倉敷市 自己照合: records.json → rules(build と同じ写像) を categoriesOn で
// FY2026 通年展開し、各コースが元レコードの weekly/第n パターンを忠実に再現するか確認。
// あわせて、年末年始 (12/28〜1/31) の展開を市の発表と比べる。
// (パース忠実性の担保。ソース独立照合は verify_csv.py が data eye CSV と行う。)
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as yamlParse } from 'yaml';
import { expandRange, nthOfMonth, iso as isoOf } from '../../_lib/schedule.mjs';
import { YEAREND_CLOSED, MABI_COLUMNS, MABI_JANUARY } from './yearend.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PERIOD = '2026-04--2027-03'; // 一次ソースが裏付ける範囲 (会計年度とは限らない)
const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'okayama', 'kurashiki', PERIOD);
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// コース YAML → {category: {weeklyDays:Set, nth:Set("occ|DAY")}} を通年展開から復元
function realized(doc) {
  const cal = expandRange(PERIOD, doc.rules, doc.overrides || []);
  const out = {};
  const changed = new Set((doc.overrides || []).map((o) => isoOf(o.date)));
  for (const [iso, cats] of cal) {
    if (changed.has(iso)) continue; // 年末年始の日程変更の日は、下の checkYearend が見る
    const d = new Date(iso + 'T00:00:00');
    const dow = DOW[d.getDay()], occ = nthOfMonth(d);
    for (const c of cats) {
      (out[c] ||= { days: new Set(), nth: new Set() });
      out[c].days.add(dow);
      out[c].nth.add(`${occ}|${dow}`);
    }
  }
  return out;
}

// ルール宣言そのものから期待パターンを作る
function declared(rules) {
  const out = {};
  for (const r of rules) {
    (out[r.category] ||= { weekly: null, nth: new Set() });
    if (r.pattern === 'weekly') out[r.category].weekly = new Set(r.days);
    else if (r.pattern === 'monthly_nth')
      for (const o of r.occurrences) for (const dd of r.days) out[r.category].nth.add(`${o}|${dd}`);
  }
  return out;
}

// 年末年始: 市の発表を、yearendOverrides を使わずに書き直したもの。返り値は食い違いの説明。
function checkYearend(doc) {
  const problems = [];
  const cal = expandRange(PERIOD, doc.rules, doc.overrides || [], doc.unknown_periods);
  const at = (iso) => cal.get(iso) ?? [];
  for (const iso of YEAREND_CLOSED) if (at(iso).length) problems.push(`${iso} は収集なしのはず: ${at(iso)}`);
  // 12/29 は火・金の地区の燃やせるごみだけ
  if (at('2026-12-29').some((c) => c !== 'burnable')) problems.push(`12/29 に燃やせるごみ以外がある: ${at('2026-12-29')}`);
  const days = Object.fromEntries(doc.rules.map((r) => [r.category, r]));
  const january = (cat) => [...cal].filter(([k, c]) => k.startsWith('2027-01') && c.includes(cat)).map(([k]) => Number(k.slice(8)));
  if (doc.metadata.course.startsWith('mabi')) {
    // 真備は 1 月の表が曜日ごとにある
    const want = MABI_JANUARY[days.non_burnable.days[0]];
    MABI_COLUMNS.forEach((cats, i) => {
      for (const c of cats) if (january(c).join() !== String(want[i])) problems.push(`1月の ${c}: 展開 ${january(c)} / 市の表 ${want[i]}`);
    });
  } else {
    // 真備以外: 1/1 に当たる品目は 1 月の収集が無く、それ以外は 1 回ある
    for (const r of doc.rules.filter((x) => x.pattern === 'monthly_nth')) {
      const onNewYear = r.days.includes('FR') && r.occurrences.includes(1);
      if (january(r.category).length !== r.occurrences.length * r.days.length - (onNewYear ? 1 : 0)) {
        problems.push(`1月の ${r.category}: ${january(r.category)}`);
      }
    }
  }
  return problems;
}

let courses = 0, mismatch = 0;
for (const f of readdirSync(OUTDIR).filter((x) => x.endsWith('.yaml'))) {
  const doc = yamlParse(readFileSync(join(OUTDIR, f), 'utf8'));
  courses++;
  for (const p of checkYearend(doc)) { console.error(`✗ ${f}: ${p}`); mismatch++; }
  const rz = realized(doc);
  const dc = declared(doc.rules);
  for (const [cat, d] of Object.entries(dc)) {
    const r = rz[cat];
    if (!r) { console.error(`✗ ${f}: ${cat} が通年展開に現れない`); mismatch++; continue; }
    if (d.weekly) {
      // weekly: 展開された曜日集合が宣言と一致
      const got = [...r.days].sort().join(',');
      const exp = [...d.weekly].sort().join(',');
      // weekly は nth を持たないので days で比較
      if (got !== exp) { console.error(`✗ ${f}: ${cat} weekly 曜日 ${got} != ${exp}`); mismatch++; }
    } else {
      const got = [...r.nth].sort().join(';');
      const exp = [...d.nth].sort().join(';');
      if (got !== exp) { console.error(`✗ ${f}: ${cat} nth ${got} != ${exp}`); mismatch++; }
    }
  }
}
console.log(`自己照合: ${courses} コース展開 (年末年始の発表との比較を含む), 不一致 ${mismatch}`);
if (mismatch) process.exit(1);
