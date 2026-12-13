// メタルール語彙の被覆率を、収録済みデータの「展開後の実日付」から機械判定する。
// 使い方: node coverage.mjs <repo-root> [<repo-root> ...] [--only handle,...] [--json out.json]
// 判定単位 = (コース, 品目, 曜日)。実日付の集合を各語彙で生成した集合と比べ、
// 差 0 = 規則のみ、差 1〜3 = 規則 + 明示 override、それ以上 = 列挙残。
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

const args = process.argv.slice(2);
const roots = [];
let only = null, jsonOut = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--only') only = new Set(args[++i].split(','));
  else if (args[i] === '--json') jsonOut = args[++i];
  else roots.push(args[i]);
}
const sched = await import(path.resolve(roots[0], 'tools/_lib/schedule.mjs'));
const { expandRange, periodDates, isUnknown, iso } = sched;

const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dObj = (k) => new Date(k + 'T00:00:00');
const TOL = 3;

function* courseFiles(root) {
  const base = path.join(root, 'municipalities');
  for (const pref of fs.readdirSync(base)) {
    const pdir = path.join(base, pref);
    if (!fs.statSync(pdir).isDirectory()) continue;
    for (const h of fs.readdirSync(pdir)) {
      const hdir = path.join(pdir, h);
      if (!fs.statSync(hdir).isDirectory()) continue;
      for (const per of fs.readdirSync(hdir)) {
        if (!/^\d{4}-\d{2}--\d{4}-\d{2}$/.test(per)) continue;
        for (const f of fs.readdirSync(path.join(hdir, per)))
          if (/^course-.*\.yaml$/.test(f)) yield { handle: h, period: per, file: path.join(hdir, per, f) };
      }
    }
  }
}

// 収録データを読み込み (同じ handle が複数 root にあれば後の root を優先)
const byKey = new Map();
for (const root of roots) for (const c of courseFiles(root)) byKey.set(`${c.handle}|${c.period}|${path.basename(c.file)}`, c);
const courses = [...byKey.values()].filter((c) => !only || only.has(c.handle));

// 自治体ごとに読み込んで、全日休止日の和集合 (= 自治体の休業日の推定) を作る
const muni = new Map();
for (const c of courses) {
  const y = YAML.parse(fs.readFileSync(c.file, 'utf8'));
  const key = `${c.handle}|${c.period}`;
  if (!muni.has(key)) muni.set(key, { handle: c.handle, period: c.period, courses: [], closedUnion: new Set() });
  const m = muni.get(key);
  const closed = new Set((y.overrides || []).filter((o) => o.cancelled && !o.categories && !o.category).map((o) => iso(o.date)));
  closed.forEach((d) => m.closedUnion.add(d));
  m.courses.push({ name: path.basename(c.file), y, closed });
}

// 曜日 w の候補日 (期間内・不明区間外)
function slotsFor(period, w, unknown) {
  return periodDates(period).filter((k) => dObj(k).getDay() === w && !isUnknown(k, unknown));
}
const ym = (k) => k.slice(0, 7);
const calNth = (k) => Math.floor((Number(k.slice(8, 10)) - 1) / 7) + 1;
const weekNo = (k, start) => { // その月の第 n カレンダー週 (start=0 日曜起点 / 1 月曜起点)
  const d = dObj(k); const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const off = (first.getDay() - start + 7) % 7;
  return Math.floor((d.getDate() - 1 + off) / 7) + 1;
};
const symdiff = (a, b) => { let n = 0; for (const x of a) if (!b.has(x)) n++; for (const x of b) if (!a.has(x)) n++; return n; };

// index 関数で各日を数値に写し、「その値を持つ日の半数以上が実収集」の値集合を occ とする
function fitIndexed(slots, actual, indexFn, monthsFilter) {
  const byIdx = new Map();
  for (const k of slots) {
    if (monthsFilter && !monthsFilter.has(Number(k.slice(5, 7)))) continue;
    const i = indexFn(k); if (i == null) continue;
    const e = byIdx.get(i) || { n: 0, hit: 0 }; e.n++; if (actual.has(k)) e.hit++; byIdx.set(i, e);
  }
  const occ = new Set([...byIdx].filter(([, e]) => e.hit * 2 > e.n).map(([i]) => i));
  const gen = new Set(slots.filter((k) => (!monthsFilter || monthsFilter.has(Number(k.slice(5, 7)))) && occ.has(indexFn(k))));
  return { occ: [...occ].sort(), err: symdiff(gen, actual) };
}

// 周期 (interval): 列 seq の i 番目に index を振り、i mod p == phase を生成
function fitInterval(seq, actual) {
  // 周期 p (2..6) の列で、剰余ごとに過半数が実収集なら採る (位相の集合 = 「ペット→缶→ペット…」型も含む)
  let best = null;
  for (let p = 2; p <= 6; p++) {
    const hit = Array(p).fill(0), n = Array(p).fill(0);
    seq.forEach((k, i) => { n[i % p]++; if (actual.has(k)) hit[i % p]++; });
    const ph = [...Array(p).keys()].filter((r) => hit[r] * 2 > n[r]);
    if (ph.length === 0 || ph.length === p) continue;
    const gen = new Set(seq.filter((_, i) => ph.includes(i % p)));
    const err = symdiff(gen, actual);
    if (!best || err < best.err) best = { p, ph, err };
  }
  return best || { p: 0, ph: [], err: Infinity };
}

// 月集合が「規則的」か: 連続区間 (季節) / その補集合が 3 か月以内の連続区間 / 等間隔 (隔月・3か月毎…)
function regularMonths(months, allMonths) {
  const all = [...allMonths].sort((a, b) => a - b); const M = new Set(months);
  if (M.size === 0 || M.size === all.length) return true;
  const isRun = (set) => { const L = all.length; const flags = all.map((m) => set.has(m)); let runs = 0; for (let i = 0; i < L; i++) if (flags[i] && !flags[(i - 1 + L) % L]) runs++; return runs === 1; };
  if (isRun(M)) return true;
  const comp = new Set(all.filter((m) => !M.has(m)));
  if (comp.size <= 3 && isRun(comp)) return true;
  for (const step of [2, 3, 4, 6]) { const arr = [...M].sort((a, b) => a - b); const ok = arr.every((m, i) => i === 0 || m - arr[i - 1] === step) && (arr.length * step === 12 || arr.length * step === all.length); if (ok) return true; }
  return false;
}

function explain(period, w, actual, closed, unknown) {
  const slots = slotsFor(period, w, unknown);
  const open = slots.filter((k) => !closed.has(k));
  const cands = [];
  // weekly
  cands.push({ kind: 'weekly', err: symdiff(new Set(open), actual) });
  // monthly_nth (暦基準。休業日は cancelled で落ちる)
  const mn = fitIndexed(slots, actual, calNth); mn.err = symdiff(new Set([...openOf(slots, closed)].filter((k) => mn.occ.includes(calNth(k)))), actual);
  cands.push({ kind: 'monthly_nth', ...mn });
  // eligible_nth (非休業日だけで数える)
  const eIdx = new Map(); { const cnt = new Map(); for (const k of open) { const c = (cnt.get(ym(k)) || 0) + 1; cnt.set(ym(k), c); eIdx.set(k, c); } }
  const en = fitIndexed(open, actual, (k) => eIdx.get(k));
  cands.push({ kind: 'eligible_nth', ...en });
  // weekno_nth (日曜起点 / 月曜起点)
  for (const st of [0, 1]) {
    const wn = fitIndexed(slots, actual, (k) => weekNo(k, st));
    wn.err = symdiff(new Set(open.filter((k) => wn.occ.includes(weekNo(k, st)))), actual);
    cands.push({ kind: st ? 'weekno_nth(月起点)' : 'weekno_nth(日起点)', ...wn });
  }
  // 月フィルタ付き (対象月 = 実収集のある月が 12 未満のとき)
  const months = new Set([...actual].map((k) => Number(k.slice(5, 7))));
  const nMonths = new Set(slots.map((k) => k.slice(5, 7))).size;
  if (months.size < nMonths) {
    const allMonths = new Set(slots.map((k) => Number(k.slice(5, 7))));
    const tag = regularMonths(months, allMonths) ? '' : '(不規則な月集合)';
    const f1 = fitIndexed(slots, actual, calNth, months);
    f1.err = symdiff(new Set(open.filter((k) => months.has(Number(k.slice(5, 7))) && f1.occ.includes(calNth(k)))), actual);
    cands.push({ kind: 'monthly_nth+months' + tag, ...f1 });
    const f2 = fitIndexed(open, actual, (k) => eIdx.get(k), months);
    cands.push({ kind: 'eligible_nth+months' + tag, ...f2 });
    const wk = new Set(open.filter((k) => months.has(Number(k.slice(5, 7)))));
    cands.push({ kind: 'weekly+months' + tag, err: symdiff(wk, actual) });
  }
  // 暦の隔週・n週毎 (休業日はスロットを消費する) / 非休業日の周期 (休業日はスロットを消費しない = cycle)
  const ci = fitInterval(slots, actual); ci.err = symdiff(new Set(slots.filter((k, i) => ci.ph.includes(i % ci.p) && !closed.has(k))), actual);
  cands.push({ kind: `interval(暦・休業で消費)`, ...ci });
  const ei = fitInterval(open, actual);
  cands.push({ kind: `cycle(非休業日で数える)`, ...ei });
  // 期間分割 (年の途中で規則が変わる): 月境界で 2 分割し、各半分を基本語彙で説明
  const monthsList = [...new Set(slots.map(ym))].sort();
  let bestSplit = null;
  for (let i = 1; i < monthsList.length; i++) {
    const cut = monthsList[i];
    const part = (pred) => {
      const s2 = slots.filter(pred), o2 = open.filter(pred), a2 = new Set([...actual].filter(pred));
      const e = [symdiff(new Set(o2), a2)];
      const m2 = fitIndexed(s2, a2, calNth); e.push(symdiff(new Set(o2.filter((k) => m2.occ.includes(calNth(k)))), a2));
      const c2 = fitInterval(o2, a2); e.push(c2.err);
      return Math.min(...e);
    };
    const err = part((k) => ym(k) < cut) + part((k) => ym(k) >= cut);
    if (!bestSplit || err < bestSplit.err) bestSplit = { kind: 'periods(年明けで切替)', cut, err };
  }
  if (bestSplit) { const mm = Number(bestSplit.cut.slice(5, 7)); if (mm === 1 || mm === 2) bestSplit.kind = 'periods(年明けで切替)'; else bestSplit.kind = `periods(${mm}月で切替)`; cands.push(bestSplit); }
  cands.sort((a, b) => a.err - b.err);
  return cands;
}
function* openOf(slots, closed) { for (const k of slots) if (!closed.has(k)) yield k; }

const ORDER = ['weekly', 'monthly_nth', 'eligible_nth', 'weekno_nth(日起点)', 'weekno_nth(月起点)', 'weekly+months', 'monthly_nth+months', 'eligible_nth+months', 'interval(暦・休業で消費)', 'cycle(非休業日で数える)', 'periods(年明けで切替)', 'weekly+months(不規則な月集合)', 'monthly_nth+months(不規則な月集合)', 'eligible_nth+months(不規則な月集合)'];
const results = [];
for (const m of [...muni.values()].sort((a, b) => a.handle.localeCompare(b.handle))) {
  const stat = { handle: m.handle, period: m.period, units: 0, exact: 0, small: 0, residual: 0, kinds: {}, kindsSmall: {}, residualSamples: [], closedUnion: [...m.closedUnion].sort() };
  for (const c of m.courses) {
    const y = c.y, unknown = y.unknown_periods || [];
    const exp = expandRange(m.period, y.rules || [], y.overrides || [], unknown);
    const byCatDow = new Map();
    for (const [k, cats] of exp) for (const cat of cats) {
      if (unknownCatOn(y, k, cat)) continue;
      const key = `${cat}|${dObj(k).getDay()}`; if (!byCatDow.has(key)) byCatDow.set(key, new Set()); byCatDow.get(key).add(k);
    }
    // 休業日: そのコースの全日 cancelled。monthly_specific で休業情報が落ちたコースのため自治体の和集合も試す
    for (const [key, actual] of byCatDow) {
      const [cat, w] = key.split('|');
      const a = explain(m.period, Number(w), actual, c.closed, unknown);
      const b = explain(m.period, Number(w), actual, m.closedUnion, unknown);
      const pick = (cands) => { const min = cands[0].err; const rank = (k) => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.indexOf('periods(年明けで切替)') + 0.5 : i; }; return cands.filter((x) => x.err === min).sort((x, y) => rank(x.kind) - rank(y.kind))[0]; };
      let best = pick(a); const bu = pick(b);
      let usedUnion = false;
      if (bu.err < best.err) { best = bu; usedUnion = true; }
      stat.units++;
      if (best.err === 0) { stat.exact++; stat.kinds[best.kind] = (stat.kinds[best.kind] || 0) + 1; }
      else if (best.err <= TOL) { stat.small++; stat.kindsSmall[best.kind] = (stat.kindsSmall[best.kind] || 0) + 1; }
      else { stat.residual++; if (stat.residualSamples.length < 6) stat.residualSamples.push({ course: c.name, cat, w: DOW[w], n: actual.size, best: best.kind, err: best.err }); }
      if (usedUnion) stat.usedUnion = (stat.usedUnion || 0) + 1;
    }
  }
  results.push(stat);
}
function unknownCatOn(y, k, cat) {
  return (y.unknown_periods || []).some((u) => u.categories && u.categories.includes(cat) && iso(u.from) <= k && k <= iso(u.to));
}

const tot = { units: 0, exact: 0, small: 0, residual: 0, kinds: {}, kindsSmall: {} };
for (const s of results) {
  for (const f of ['units', 'exact', 'small', 'residual']) tot[f] += s[f];
  for (const [k, v] of Object.entries(s.kinds)) tot.kinds[k] = (tot.kinds[k] || 0) + v;
  for (const [k, v] of Object.entries(s.kindsSmall)) tot.kindsSmall[k] = (tot.kindsSmall[k] || 0) + v;
  const pct = (100 * s.exact / s.units).toFixed(1);
  console.log(`${s.handle.padEnd(22)} ${s.period} units=${String(s.units).padStart(4)} exact=${String(s.exact).padStart(4)} (${pct}%) small=${s.small} residual=${s.residual}${s.usedUnion ? ` union=${s.usedUnion}` : ''} ${JSON.stringify(s.kinds)}`);
  for (const r of s.residualSamples) console.log(`    残: ${r.course} ${r.cat} ${r.w} n=${r.n} best=${r.best} err=${r.err}`);
}
console.log('TOTAL', JSON.stringify(tot));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ results, tot }, null, 1));
