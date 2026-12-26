// 照合の共通部品: 期待日程との比較・確率的信頼度 (rule of three)・サンプリング。
// 方法論は docs/opendata-sources.md「検証の考え方 (確率論的な信頼度)」を参照。
import { expandRange, parsePeriod, isUnknown } from './schedule.mjs';

// 生成 course と「独立ソース由来の期待日程」を収録期間で比較する。
// period: "YYYY-MM--YYYY-MM" / expected: Map<iso, string[]> (カテゴリ集合。順序不問)
// 返り値: 不一致の一覧
export function diffRange(period, rules, overrides, expected, unknownPeriods) {
  const actual = expandRange(period, rules, overrides, unknownPeriods);
  // 比較対象は収録期間内かつ unknown 区間の外だけ。
  // 期間外の expected を「欠落」と数えると、ソースが裏付けない日を照合が要求してしまう。
  const { from, to } = parsePeriod(period);
  const inScope = (k) => k.slice(0, 7) >= from && k.slice(0, 7) <= to && !isUnknown(k, unknownPeriods);
  const keys = new Set([...actual.keys(), ...[...expected.keys()].filter(inScope)]);
  const diffs = [];
  for (const k of [...keys].sort()) {
    const a = new Set(actual.get(k) || []), e = new Set(expected.get(k) || []);
    const miss = [...e].filter((c) => !a.has(c));
    const extra = [...a].filter((c) => !e.has(c));
    if (miss.length || extra.length) diffs.push({ date: k, missing: miss, extra });
  }
  return diffs;
}

// rule of three: N 独立項目ゼロ不一致 → 95% 信頼での片側性誤り率上限。
// N は「1 つの誤りで壊れる最小単位」(パターン=course×種別、表の行など) で数えること。
// 展開後の日枠数を N にすると相関試行の過大評価になる。
export const ruleOfThree = (n) => 3 / n;
export const ruleOfThreePct = (n) => `${(300 / n).toPrecision(2)}%`;

// 目標上限 p* に必要なサンプル数 (照合が高コストな場合の打ち切り用)
export const sampleSizeFor = (pStar) => Math.ceil(3 / pStar);

// 決定的な層化サンプリング (Date.now/Math.random 不使用・再現可能)。
// items から n 件: 先頭・末尾 (表の端) を必ず含め、残りを等間隔に取る。
export function sampleStratified(items, n) {
  if (items.length <= n) return [...items];
  const picked = new Set([0, items.length - 1]);
  const step = (items.length - 1) / (n - 1);
  for (let i = 1; i < n - 1; i++) picked.add(Math.round(i * step));
  return [...picked].sort((a, b) => a - b).map((i) => items[i]);
}

// 自治体が年末に出す「年末最終日・年始開始日」の表と、コースの展開を比べる。
// 表は収録の一次ソース (曜日表・カレンダー) とは別に発表されるので、独立の照合相手になる。
//
// year:     年始側の年。12/1〜12/31 の最後の収集日と、1/1〜1/31 の最初の収集日を見る
// columns:  表の列ごとのカテゴリ [['burnable'], ['paper', 'glass_bottle'], ...]
// rows:     [町名の書き方の配列, [最終日 (12 月の日), ...], [開始日 (1 月の日), ...]]
//           町名は「八丁堀2-4」(丁目の範囲)・「銀座*」(その町の全部。丁目の有無を問わない)・area 名そのもの、の 3 通り
// notInTable: 表に載っていない area (理由を呼び出し側に書く)
// 返り値: { problems, areas, cells }。**両方向で見る** — どの行にも当たらない area も、area に当たらない町名も問題にする
export function checkYearendTable({ year, columns, rows, courses, notInTable = [] }) {
  const problems = [];
  const areas = new Map();
  for (const doc of courses) for (const a of doc.metadata.areas) areas.set(a.name, doc);
  const matches = (spec) => {
    const all = /^(.+)\*$/.exec(spec);
    if (all) return [...areas.keys()].filter((n) => n.startsWith(all[1]) && /^(\d+丁目)?$/.test(n.slice(all[1].length)));
    const range = /^(.+?)(\d+)-(\d+)$/.exec(spec);
    if (!range) return areas.has(spec) ? [spec] : [];
    const names = [];
    for (let i = Number(range[2]); i <= Number(range[3]); i++) names.push(`${range[1]}${i}丁目`);
    return names.every((n) => areas.has(n)) ? names : [];
  };
  const edge = new Map(); // コースごとの [最終日, 開始日] (カテゴリ → 日)
  const edgeOf = (doc) => {
    if (!edge.has(doc)) {
      const last = {}, first = {};
      for (const [key, cats] of expandRange(doc.metadata.period, doc.rules, doc.overrides, doc.unknown_periods)) {
        for (const c of cats) {
          if (key.startsWith(`${year - 1}-12`)) last[c] = Number(key.slice(8));
          if (key.startsWith(`${year}-01`)) first[c] ??= Number(key.slice(8));
        }
      }
      edge.set(doc, [last, first]);
    }
    return edge.get(doc);
  };
  const seen = new Set();
  let cells = 0;
  for (const [specs, last, first] of rows) {
    for (const spec of specs) {
      const names = matches(spec);
      if (!names.length) problems.push(`表の「${spec}」に当たる area が無い`);
      for (const name of names) {
        if (seen.has(name)) problems.push(`${name}: 表の 2 つの行に当たる`);
        seen.add(name);
        const [gotLast, gotFirst] = edgeOf(areas.get(name));
        columns.forEach((cats, i) => {
          for (const c of cats) {
            if (gotLast[c] !== last[i]) problems.push(`${name} ${c}: 年末最終日 表 12/${last[i]} ≠ 展開 12/${gotLast[c]}`);
            if (gotFirst[c] !== first[i]) problems.push(`${name} ${c}: 年始開始日 表 1/${first[i]} ≠ 展開 1/${gotFirst[c]}`);
          }
          cells += 2;
        });
      }
    }
  }
  for (const n of areas.keys()) {
    if (seen.has(n) === notInTable.includes(n)) problems.push(`${n}: ${seen.has(n) ? '表に無いはずが載っている' : '表のどの行にも当たらない'}`);
  }
  return { problems, areas: seen.size, cells };
}
