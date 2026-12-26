// 江東区の年末年始 (令和8年度)。区の発表から写したもの。2026-12-26 に確認。
//
// 出典: 「年末年始資源回収・ごみ収集のお知らせ」(更新日 2026-10-09) と、その地区別カレンダー PDF 2 本。
//       こうとう区報 2026-12-11 号 (テキスト版 12 面) の一覧とも突き合わせた。
// - 収集は 12/30 まで、1/4 から。12/31〜1/3 は全地区で休み。
// - **燃やさないごみは、年末年始に当たって隔週の間が空く地区 (2〜6地区) に臨時の収集がある。**
//   配布シートに印字の無い日 (12/29・12/30) と、もともと無い週の日 (12/24・25・26、1/7・8・9) の両方がある。
import { cancelledOverrides } from '../../_lib/schedule.mjs';

export const YEAREND_URL = 'https://www.city.koto.lg.jp/388010/kurashi/gomi/kaishu/nenmatunenshi2019.html';
export const YEAREND_KUHO_URL = 'https://www.city.koto.lg.jp/011501/kuse/koho/kuho/r08/text/121112.html';
export const YEAREND_CLOSED = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
export const YEAREND_EXTRA = {
  2: ['2026-12-29'],
  3: ['2026-12-30'],
  4: ['2026-12-24', '2027-01-07'],
  5: ['2026-12-25', '2027-01-08'],
  6: ['2026-12-26', '2027-01-09'],
};

export function yearendOverrides(district, rules) {
  const extra = (YEAREND_EXTRA[district] ?? [])
    .map((date) => ({ date, category: 'non_burnable', note: '燃やさないごみの臨時収集 (年末年始)' }));
  return [...extra, ...cancelledOverrides(rules, YEAREND_CLOSED, '年末年始の休み')]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// 区報の一覧 (12月最終日 / 1月開始日)。verify.mjs の照合だけに使う。
// 列: 資源 / プラスチック / 燃やすごみ / 燃やさないごみ。行は 1〜12 地区。
export const YEAREND_COLUMNS = [
  ['paper', 'glass_bottle', 'beverage_can', 'pet_bottle'], ['plastic'], ['burnable'], ['non_burnable'],
];
export const YEAREND_BY_DISTRICT = [
  [[26, 24, 29, 28], [9, 7, 5, 11]],
  [[28, 25, 30, 29], [4, 8, 6, 12]],
  [[29, 26, 28, 30], [5, 9, 4, 13]],
  [[30, 28, 29, 24], [6, 4, 5, 7]],
  [[24, 29, 30, 25], [7, 5, 6, 8]],
  [[25, 30, 28, 26], [8, 6, 4, 9]],
  [[26, 24, 29, 21], [9, 7, 5, 4]],
  [[28, 25, 30, 22], [4, 8, 6, 5]],
  [[29, 26, 28, 23], [5, 9, 4, 6]],
  [[30, 28, 29, 24], [6, 4, 5, 7]],
  [[24, 29, 30, 25], [7, 5, 6, 8]],
  [[25, 30, 28, 26], [8, 6, 4, 9]],
];
