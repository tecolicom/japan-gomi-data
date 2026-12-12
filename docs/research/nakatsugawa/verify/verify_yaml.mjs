// 中津川市 course YAML を truth.json (公式 PDF 4 系統照合済み + 公式サイトの年末年始) と全日照合する。
// 使い方: node verify_yaml.mjs <repoRoot> <yamlDir> <truth.json>
// 展開はリポジトリ正典の expandRange を使い (配信と同じ解釈)、期待値は本スクリプトが独自に作る。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [, , ROOT, DIR, TRUTH] = process.argv;
const { expandRange, periodDates } = await import(pathToFileURL(join(ROOT, 'tools/_lib/schedule.mjs')));
const { parse } = await import(pathToFileURL(join(ROOT, 'node_modules/yaml/dist/index.js')));
const truth = JSON.parse(readFileSync(TRUTH, 'utf8')).courses;
const PERIOD = '2026-04--2027-03';
const RES = ['pet_bottle', 'beverage_can', 'glass_bottle', 'metal'];      // 資源ごみ(缶・びん・ペット) + 硬質ごみ
const KIND = {
  NB: ['non_burnable'],
  RES_N: [...RES, 'hazardous'],   // 中津地区「資源・硬質・有害ごみ」
  RES_K: RES,                     // 恵北地区「資源・硬質ごみ」
  HAZ: ['hazardous'],
  NBRES: ['non_burnable', ...RES],// 付知「燃えないごみ、資源・硬質ごみ」
  WH: ['(付知リサイクル倉庫)'],     // 拠点持ち込み。ステーション収集ではない → 別枠で報告
};
const DOW = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
// 公式「年末年始業務のご案内」+ PDF 下欄: 12/28 通常, 12/29 火金地区特別収集 (= 通常の火曜),
// 12/30〜1/3 休業, 1/4 から通常。燃えない・資源は「カレンダーどおり」(PDF 表は 12/29 も休業)。
const CLOSED = new Set(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
function expected(t) {
  const m = new Map(), wh = new Set();
  const add = (k, cats) => { const s = m.get(k) || new Set(); cats.forEach((c) => s.add(c)); m.set(k, s); };
  const days = t.burnable.split(',').map((d) => DOW[d]);
  for (const k of periodDates(PERIOD)) {
    if (CLOSED.has(k)) continue;
    if (days.includes(new Date(k + 'T00:00:00').getDay())) add(k, ['burnable']);   // 祝日も収集 (PDF 明記)
  }
  for (const r of t.rows) {
    const kind = r.kind === 'RES' ? (t.course <= 12 ? 'RES_N' : 'RES_K') : r.kind;
    r.days.forEach((d, i) => {
      if (d == null) return;
      const mo = (i + 3) % 12 + 1, y = mo >= 4 ? 2026 : 2027;
      const k = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (kind === 'WH') wh.add(k); else add(k, KIND[kind]);
    });
  }
  return { m, wh };
}
const files = readdirSync(DIR).filter((f) => /^course-.*\.yaml$/.test(f));
const docs = files.map((f) => ({ f, ...parse(readFileSync(join(DIR, f), 'utf8')) }));
console.log(`YAML ${docs.length} 件 / truth ${truth.length} コース`);
let total = 0;
const byNum = new Map(docs.map((d) => [String(d.metadata.course), d]));
for (const t of truth) {
  const d = byNum.get(String(t.course));
  if (!d) { console.log(`\n[course ${t.course}] ${t.name_ja}: YAML なし`); total++; continue; }
  const md = d.metadata;
  console.log(`\n[course ${t.course}] 公式: ${t.name_ja} / 燃えるごみ ${t.burnable}`);
  console.log(`  YAML ${d.f}: ${md.course_name_ja} / areas: ${(md.areas || []).map((a) => a.name + (a.machiaza_id ? '' : '(ID無)')).join('、')}`);
  console.log(`  source_url: ${md.source?.source_url}  period: ${md.period}`);
  if (md.period !== PERIOD) { console.log('  ! period 不一致'); total++; }
  const wantPdf = t.course <= 12 ? 'R8nakatsutiku.pdf' : 'R8keihokutiku.pdf';
  if (!String(md.source?.source_url || '').endsWith(wantPdf)) { console.log(`  ! source_url が ${wantPdf} でない`); total++; }
  const act = expandRange(md.period, d.rules, d.overrides || [], d.unknown_periods || []);
  const { m: exp, wh } = expected(t);
  const diffs = [];
  for (const k of new Set([...act.keys(), ...exp.keys()])) {
    if ((d.unknown_periods || []).some((u) => String(u.from) <= k && k <= String(u.to))) continue;
    const a = new Set(act.get(k) || []), e = exp.get(k) || new Set();
    const miss = [...e].filter((c) => !a.has(c)), extra = [...a].filter((c) => !e.has(c));
    if (miss.length || extra.length) diffs.push({ k, miss, extra, wh: wh.has(k) });
  }
  diffs.sort((x, y) => x.k.localeCompare(y.k));
  const real = diffs.filter((x) => !x.wh);
  for (const x of real) console.log(`  ✗ ${x.k}  欠落 [${x.miss}]  余分 [${x.extra}]`);
  if (wh.size) console.log(`  (付知リサイクル倉庫 ${wh.size} 日: YAML 側の扱い = ` +
    [...wh].sort().map((k) => `${k.slice(5)}:${(act.get(k) || []).filter((c) => c !== 'burnable').join('+') || '-'}`).join(' ') + ')');
  if ((d.unknown_periods || []).length) console.log(`  unknown_periods: ${JSON.stringify(d.unknown_periods)}`);
  console.log(`  → 不一致 ${real.length} 日 (照合日数 ${exp.size})`);
  total += real.length;
}
for (const d of docs) if (!truth.some((t) => String(t.course) === String(d.metadata.course))) { console.log(`\n余分な YAML: ${d.f}`); total++; }
// 町字の重複・欠落
const seen = new Map();
for (const d of docs) for (const a of d.metadata.areas || []) { const k = a.machiaza_id || a.name; seen.set(k, [...(seen.get(k) || []), d.metadata.course]); }
for (const [k, cs] of seen) if (cs.length > 1) console.log(`町字重複: ${k} → course ${cs}`);
console.log(`\n合計不一致: ${total}`);
process.exitCode = total ? 1 : 0;
