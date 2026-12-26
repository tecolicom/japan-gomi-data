// 倉敷市の年末年始 (令和8年度)。市の発表から写したもの。2026-12-26 に確認。
//
// 出典: 「年末年始の業務(ごみ・し尿収集)」(更新日 2026-11-25。Web版広報くらしき令和8年12月号にも掲載)。
// - 燃やせるごみ: 月・木の地区は 12/28 まで、火・金の地区は 12/29 まで。年始は 1/4 から通常どおり。
// - 資源ごみ・埋立ごみ (真備は燃えないごみ・資源ごみ): 12/28 まで通常どおり。
//   12/29・12/30 は第5火・水曜なので、どのコースにもこれらの収集は無い (verify.mjs で確かめる)。
// - 真備以外で 1/1 が資源ごみ・埋立ごみの日に当たる地区は、**1 月の収集が無く 2 月から**。
// - 真備の岡田・辻田 (金曜の地区) は、**1 月だけ 1 週ずつ後ろへずれる**。
import { categoriesOn, cancelledOverrides } from '../../_lib/schedule.mjs';

export const YEAREND_URL = 'https://www.city.kurashiki.okayama.jp/kurashi/kankyo/1003645/1012545/1018054/1021811.html';
export const YEAREND_CLOSED = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];

// 真備の「(年始) 燃えないごみ・資源ごみ・電池・体温計 収集日程(令和9年1月)」。キーは通常の曜日。
// 列: 燃えないごみ / ペットボトル・白色トレー・古布 / 缶 / 瓶・古紙 (・蛍光管・スプレー缶) / 電池・体温計
export const MABI_COLUMNS = [['non_burnable'], ['pet_bottle', 'plastic', 'cloth'], ['beverage_can'], ['glass_bottle', 'paper'], ['hazardous']];
export const MABI_JANUARY = {
  TU: [12, 5, 26, 19, 19], // 川辺全地区
  FR: [15, 8, 29, 22, 22], // 岡田、辻田全地区 (日程変更あり)
  WE: [13, 6, 27, 20, 20], // 市場、有井、上二万、下二万、箭田 (福原・中学東)
  MO: [11, 4, 25, 18, 18], // 箭田 (福原・中学東・所生・反古・遠田を除く)
  TH: [14, 7, 28, 21, 21], // 尾崎、妹、服部、箭田 (所生・反古・遠田)
};

const NEW_YEAR = '2027-01-01';

// district: 収集地区 (真備だけ書き方が違う)
export function yearendOverrides(district, rules) {
  const out = cancelledOverrides(rules, YEAREND_CLOSED, '年末年始の休み');
  const monthly = categoriesOn(new Date(`${NEW_YEAR}T00:00:00`), rules, []).filter((c) => c !== 'burnable');
  if (!monthly.length) return out;
  const newYear = out.find((o) => o.date === NEW_YEAR);
  if (district !== '真備') {
    const label = monthly.includes('non_burnable') ? '埋立ごみ' : '資源ごみ';
    newYear.note = `年末年始の休み (${label}の次の収集は2月)`;
    return out;
  }
  newYear.note = '年末年始の休み (資源ごみ・燃えないごみは1月だけ1週ずつ後ろへ)';
  MABI_JANUARY.FR.forEach((day, i) => {
    for (const category of MABI_COLUMNS[i]) {
      out.push({ date: `2027-01-${String(day).padStart(2, '0')}`, category, note: '1月だけの日程変更 (年末年始で1週後ろへ)' });
    }
  });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
