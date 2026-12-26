// 朝霞市の年末年始 (令和8年度)。市の発表から写したもの。2026-12-26 に確認。
//
// 出典: 「年末年始のごみ収集日程」(更新日 2026-12-21)。
// 「12月31日(木曜日)から1月3日(日曜日)のごみの収集はありません。」12/30 までと 1/4 からは曜日どおり。
import { cancelledOverrides } from '../../_lib/schedule.mjs';

export const YEAREND_URL = 'https://www.city.asaka.lg.jp/soshiki/15/2026garbage.html';
export const YEAREND_CLOSED = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
export const yearendOverrides = (rules) => cancelledOverrides(rules, YEAREND_CLOSED, '年末年始の休み');

// 市のページの、資源の曜日で分けた 5 つの表。verify.mjs の照合だけに使う。
// キーは「燃やすごみ | 資源 | プラスチック資源・燃やせないごみ」の通常の曜日。
// 値は同じ順の [年末最終の収集日 (12 月の日)], [年始最初の収集日 (1 月の日)]
export const YEAREND_BY_WEEKDAY = {
  'TU,FR|MO|WE': [[29, 28, 30], [5, 4, 6]],
  'WE,SA|TU|TH': [[30, 29, 24], [6, 5, 7]],
  'MO,TH|WE|FR': [[28, 30, 25], [4, 6, 8]],
  'TU,FR|TH|MO': [[29, 24, 28], [5, 7, 4]],
  'MO,TH|FR|TU': [[28, 25, 29], [4, 8, 5]],
};
// 市の表に無い曜日の組。自衛隊 (朝霞駐屯地) のコースで、全域の「12/31〜1/3 は収集なし」だけを当てた。
export const YEAREND_NOT_IN_TABLE = ['WE,SA|WE|WE'];
