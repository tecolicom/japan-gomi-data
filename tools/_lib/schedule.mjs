// course YAML の rules/overrides → 実収集日への展開 (正典実装)。
// city.tecoli の src/lib/gomi-schedule.ts categoriesOn() と等価 (ただし overrides.categories /
// unknown_periods.categories / rules.site は 2026-12 にこちらで足したもので、下流は未対応)。
// build-ics と各 extractor の verify がこれを共有する (照合と配信で同じ解釈を保証)。

import { DAY_TO_INDEX } from './jp.mjs';

export const pad2 = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
// その月 n 回目の該当曜日 (第n週ではない)
export const nthOfMonth = (d) => Math.floor((d.getDate() - 1) / 7) + 1;

// その日に収集されるカテゴリ一覧。
export function categoriesOn(date, rules, overrides) {
  return dayDetail(date, rules, overrides).categories;
}

// その日の収集の内訳。categories は categoriesOn() の返り値そのもの。
//   station: ステーション (集積所) で収集する category
//   sites:   拠点で収集する {category, site, notes} (rule.site を持つ規則から)
//   notes:   ステーション収集に効いた rule.note と、その日の override.note (重複を除いた出現順)
//            拠点の規則の note は sites[].notes に入る (override.note は両方に入る)
// 1 つの category が同じ日にステーションと拠点の両方に現れることもある。
//
// overrides の解釈:
//   - cancelled: true (categories なし)  その日を丸ごと休止
//   - cancelled: true + categories       その品目だけ休止 (他の品目は通常どおり)
//   - それ以外 (category / note)         その日は weekly + override の category
//                                        (monthly は落ちる。既存の解釈のまま)
// 品目だけの休止しか無い日は「override の無い日」と同じに扱う
// (monthly を落とさない。落とすと休止していない品目まで消える)。
export function dayDetail(date, rules, overrides) {
  const key = isoDate(date), dow = date.getDay(), occ = nthOfMonth(date);
  const weekly = new Map(), monthly = new Map(); // category -> 効いた rule[]
  const put = (m, r) => m.set(r.category, [...(m.get(r.category) || []), r]);
  for (const r of rules) {
    const matchedDay = r.days?.some((d) => DAY_TO_INDEX[d] === dow);
    if (r.pattern === 'weekly' && matchedDay) put(weekly, r);
    else if (r.pattern === 'monthly_nth' && matchedDay && r.occurrences?.includes(occ)) put(monthly, r);
    else if (r.pattern === 'monthly_specific' && (r.dates || []).map(iso).includes(key)) put(monthly, r);
  }
  const empty = { categories: [], station: [], sites: [], notes: [] };
  const ovs = (overrides || []).filter((o) => iso(o.date) === key);
  if (ovs.some((o) => o.cancelled && !o.categories?.length)) return empty;
  const adds = ovs.filter((o) => !o.cancelled);
  const dropped = new Set(ovs.filter((o) => o.cancelled).flatMap((o) => o.categories));
  let categories, sources;
  if (adds.length === 0) {
    categories = [...weekly.keys(), ...monthly.keys()];
    sources = (c) => [...(weekly.get(c) || []), ...(monthly.get(c) || [])];
  } else {
    const final = new Set(weekly.keys());
    for (const o of adds) if (o.category) final.add(o.category);
    categories = [...final];
    sources = (c) => weekly.get(c) || [];
  }
  if (dropped.size) categories = categories.filter((c) => !dropped.has(c));
  const ovNotes = ovs.map((o) => o.note);
  if (!categories.length) return { ...empty, notes: uniq(ovNotes) };

  const station = [], sites = [], ruleNotes = [];
  for (const c of new Set(categories)) {
    const rs = sources(c);
    // override が足した category は規則を持たない = ステーション収集
    if (!rs.length || rs.some((r) => !r.site)) station.push(c);
    for (const r of rs) {
      if (!r.site) { ruleNotes.push(r.note); continue; }
      let e = sites.find((x) => x.category === c && x.site.name === r.site.name);
      if (!e) sites.push(e = { category: c, site: r.site, notes: [] });
      e.notes.push(r.note);
    }
  }
  for (const e of sites) e.notes = uniq([...e.notes, ...ovNotes]);
  return { categories, station, sites, notes: uniq([...ruleNotes, ...ovNotes]) };
}

const uniq = (xs) => [...new Set(xs.filter((x) => x))];

// 収録期間の表記 "YYYY-MM--YYYY-MM" (月単位の閉区間)。
// ディレクトリ名と course の metadata.period に同じ文字列を使う。
// 会計年度を仮定しない: 4月起点も10月起点も暦年も半期もそのまま表せる。
export const PERIOD_RE = /^(\d{4})-(\d{2})--(\d{4})-(\d{2})$/;

// "2026-04--2027-03" → { from: '2026-04', to: '2027-03' } / 不正なら null
export function parsePeriod(name) {
  const m = PERIOD_RE.exec(String(name));
  return m ? { from: `${m[1]}-${m[2]}`, to: `${m[3]}-${m[4]}` } : null;
}

// 期間の両端を Date に (end は「to の翌月 1 日」= 排他)
function periodBounds(period) {
  const p = typeof period === 'string' ? parsePeriod(period) : period;
  if (!p) throw new Error(`不正な期間表記: ${period}`);
  const [fy, fm] = p.from.split('-').map(Number);
  const [ty, tm] = p.to.split('-').map(Number);
  if (!(fy && fm && ty && tm) || `${p.to}` < `${p.from}`) throw new Error(`不正な期間: ${p.from}--${p.to}`);
  return { start: new Date(fy, fm - 1, 1), end: new Date(ty, tm, 1) };
}

// その日が丸ごと unknown_periods (収集の有無が不明な区間) に入るか。
// 「休止」ではなく「一次ソースが裏付けない」の意。展開結果に載せない。
// categories を持つ (品目だけが不明な) 区間は対象外 — unknownCategoriesOn() を使う。
export function isUnknown(isoKey, unknownPeriods) {
  return (unknownPeriods || []).some((u) => !u.categories?.length && iso(u.from) <= isoKey && isoKey <= iso(u.to));
}

// その日に「収集の有無が不明」な品目 (unknown_periods の categories 指定から)。
// 丸ごと不明な日は isUnknown() が真になり、この関数は使わない。
export function unknownCategoriesOn(isoKey, unknownPeriods) {
  return new Set((unknownPeriods || [])
    .filter((u) => u.categories?.length && iso(u.from) <= isoKey && isoKey <= iso(u.to))
    .flatMap((u) => u.categories));
}

// 収録期間の全日付を iso 文字列で返す (収集の有無によらず 1 日ずつ)。
// 「カレンダーが期間を欠けなく覆っているか」の検査に使う。
export function periodDates(period) {
  const { start, end } = periodBounds(period);
  const out = [];
  for (let d = new Date(start); d < end; d = new Date(d.getTime() + 86400000)) out.push(isoDate(d));
  return out;
}

// 収録期間を日毎に展開: Map<iso, string[]>
// (収集なしの日と unknown_periods 内の日は載せない。品目だけ不明な区間はその品目を除く)
export function expandRange(period, rules, overrides, unknownPeriods) {
  const out = new Map();
  for (const [key, detail] of expandDetail(period, rules, overrides, unknownPeriods)) out.set(key, detail.categories);
  return out;
}

// expandRange の内訳つき版: Map<iso, dayDetail()>。build-ics が備考と拠点収集を出すのに使う。
// 不明な品目は categories / station / sites のすべてから除く。
export function expandDetail(period, rules, overrides, unknownPeriods) {
  const { start, end } = periodBounds(period);
  const out = new Map();
  for (let d = new Date(start); d < end; d = new Date(d.getTime() + 86400000)) {
    const key = isoDate(d);
    if (isUnknown(key, unknownPeriods)) continue;
    let detail = dayDetail(d, rules, overrides);
    const unk = unknownCategoriesOn(key, unknownPeriods);
    if (unk.size) {
      detail = {
        ...detail,
        categories: detail.categories.filter((c) => !unk.has(c)),
        station: detail.station.filter((c) => !unk.has(c)),
        sites: detail.sites.filter((s) => !unk.has(s.category)),
      };
    }
    if (detail.categories.length) out.set(key, detail);
  }
  return out;
}

// rules の同一性キー (同一日程の町を 1 コースへ畳むのに使う)
// 拠点収集 (rule.site) は場所が違えば別日程として扱う。site の無い規則のキーは従来どおり。
export const signatureKey = (rules) =>
  rules.map((r) => `${r.category}:${(r.days || []).join('')}:${(r.occurrences || []).join('')}:${(r.dates || []).map(iso).join('')}` +
    (r.site ? `@${r.site.name}` : '')).join('|');

// 指定日のうち「その rules で収集が発生する日」だけ cancelled override を作る (年末年始休止用)
export function cancelledOverrides(rules, isoDates, note) {
  const out = [];
  for (const key of isoDates) {
    const d = new Date(key + 'T00:00:00');
    if (categoriesOn(d, rules, []).length) out.push({ date: key, cancelled: true, note });
  }
  return out;
}
