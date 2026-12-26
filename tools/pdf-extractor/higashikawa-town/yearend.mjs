// 東川町の年末年始 (令和8年度)。町の発表から写したもの。2026-12-26 に確認。
//
// 出典: 広報ひがしかわ 令和8年12月号 (No.878、2026-12-01 発行) の裏表紙「公共施設等の連絡先」の
//       「【ゴミ収集・持込】【休】12/31-1/5」。区分による違いも、代わりの収集日も書かれていない。
// 12/29・12/30 は休みに入っていないので、収集日一覧どおりとした。同じ号の 11 ページには、
// しらかば清掃センターが「12月30日㈬は収集業者のみ受け入れ」とあり、12/30 の収集と合う。
import { cancelledOverrides } from '../../_lib/schedule.mjs';

export const YEAREND_URL = 'https://higashikawa-town.jp/storage/files/files/panel/066/2026.12/2026.12-16_WORLDDESIGN.pdf';
export const YEAREND_CLOSED = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
export const yearendOverrides = (rules) => cancelledOverrides(rules, YEAREND_CLOSED, '年末年始の休み');
