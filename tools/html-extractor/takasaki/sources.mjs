// 高崎市の一次ソースと、地域ごとの品目の組み合わせ。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 (ごみかわら版・年間収集カレンダー 2026)';

const BASE = 'https://www.city.takasaki.gunma.jp';
// 一次ソース: 町内会別ごみ収集表 (全地域の町内会 → 燃やせるごみの曜日・燃やせないごみ (資源物) の第n曜日)
export const TABLE_URL = `${BASE}/page/5492.html`;
// 新町地域の収集日 (第1収集区・第2収集区と品目の組)
export const SHINMACHI_URL = `${BASE}/page/1518.html`;
// 年末年始の収集 (令和8年12月30日〜令和9年1月3日は収集しない)
export const YEAREND_URL = `${BASE}/page/5815.html`;
// 祝日・振替休日も収集する
export const HOLIDAY_URL = `${BASE}/page/4287.html`;
// ごみかわら版・年間収集カレンダーの一覧
export const KAWARABAN_PAGE_URL = `${BASE}/page/2171.html`;

const att = (id) => ({ url: `${BASE}/uploaded/attachment/${id}.pdf`, file: `${id}.pdf` });
// 地域 → ごみかわら版 (品目の組の根拠) と年間収集カレンダー (照合用。新町地域には無い)
export const REGIONS = {
  高崎: { kawaraban: att(44735), calendar: att(37135) },
  倉渕: { kawaraban: att(44736), calendar: att(37137) },
  箕郷: { kawaraban: att(44737), calendar: att(37139) },
  群馬: { kawaraban: att(44738), calendar: att(37141) },
  新町: { kawaraban: att(44739), calendar: null },
  榛名: { kawaraban: att(44740), calendar: att(37144) },
  吉井: { kawaraban: att(44741), calendar: att(37146) },
};

// 品目の組 (ごみかわら版 2026 の 1 ページ目「家庭ごみと資源物の分け方・出し方」による)
//  資源物 = 古紙 (新聞・ダンボール・紙パック・雑誌・雑がみ・シュレッダー)・ペットボトル・飲料缶・びん類
//  危険物 = スプレー缶・カセットボンベ・使い捨てライター (spray_can) と 蛍光灯・電池類 (hazardous)
const KIKEN = ['spray_can', 'hazardous'];
export const GROUPS = {
  // 高崎・箕郷・群馬・榛名: 燃やせないごみと資源物・危険物が同じ日
  std: { burnable: ['burnable'], nb: ['non_burnable', 'paper', 'pet_bottle', 'beverage_can', 'glass_bottle', ...KIKEN] },
  // 新町: 古紙は燃やせるごみの日、白色トレイは燃やせないごみの日 (plastic、表示名「白色トレイ」)
  shinmachi: { burnable: ['burnable', 'paper'], nb: ['non_burnable', 'pet_bottle', 'beverage_can', 'glass_bottle', 'plastic', ...KIKEN] },
  // 倉渕: 燃やせないごみは月 1 回 (区ごとの第n水曜)、資源物・危険物は全区共通の日曜 (第4日曜、12月だけ第3日曜)
  kurabuchi: { burnable: ['burnable'], nb: ['non_burnable'], res: ['paper', 'pet_bottle', 'beverage_can', 'glass_bottle', ...KIKEN] },
  // 吉井: 資源物 (紙類・ペットボトル) は燃やせるごみの集積所、飲料缶・びん類・危険物は燃やせないごみの日
  yoshii: { burnable: ['burnable'], nb: ['non_burnable', 'beverage_can', 'glass_bottle', ...KIKEN], res: ['paper', 'pet_bottle'] },
};
export const REGION_GROUP = { 高崎: 'std', 箕郷: 'std', 群馬: 'std', 榛名: 'std', 新町: 'shinmachi', 倉渕: 'kurabuchi', 吉井: 'yoshii' };
export const CAT_ORDER = ['burnable', 'non_burnable', 'paper', 'pet_bottle', 'beverage_can', 'glass_bottle', 'plastic', 'spray_can', 'hazardous'];

// 年末年始の休み (5815.html と各地域の年間収集カレンダー「令和8年12月30日〜令和9年1月3日の収集はお休みです」)
export const CANCELLED = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];

// 町内会別ごみ収集表に無く、年間収集カレンダーにだけある町内会 (build がカレンダーの欄を確かめてから足す)
export const SUPPLEMENT = [
  {
    region: '高崎', names: '下和田町五丁目', burnable: ['MO', 'TH'], nb: { occurrences: [1, 3], day: 'WE' },
    calendar: { file: '37135.pdf', burnable: ['月', '木'], label: '1・3水曜', key: '下和田町五丁目' },
    note: '町内会別ごみ収集表 (5492.html) には無く、年間収集カレンダー (高崎地域) の「燃やせるごみ 月・木」「1・3 水曜」の欄の「下和田町(五丁目)」による',
  },
];

// 町内会別ごみ収集表と年間収集カレンダーが食い違う area。表に従い、area の note に食い違いを書く
export const TABLE_CALENDAR_CONFLICTS = {
  佐野窪町: '年間収集カレンダー (高崎地域) に佐野窪町が見当たらない (町内会別ごみ収集表だけによる)',
  '東貝沢町二丁目（貝沢2）': '年間収集カレンダー (高崎地域) は東貝沢町を一丁目しか書かない (町内会別ごみ収集表だけによる)',
  '東貝沢町二丁目（貝沢3）': '年間収集カレンダー (高崎地域) は東貝沢町を一丁目しか書かない (町内会別ごみ収集表だけによる)',
  東貝沢町三丁目: '年間収集カレンダー (高崎地域) は東貝沢町を一丁目しか書かない (町内会別ごみ収集表だけによる)',
  東貝沢町四丁目: '年間収集カレンダー (高崎地域) は東貝沢町を一丁目しか書かない (町内会別ごみ収集表だけによる)',
};

// 燃やせないごみ (資源物) の日が資料で食い違い、決められない町内会。燃やせるごみだけ収録し、
// 候補の日 (表の日とカレンダーの日の両方) を unknown_periods にする
export const UNKNOWN_NB = {
  '栄町（主要地方道　前橋高崎線より西側）': {
    alt: { occurrences: [1, 3], day: 'MO' },
    reason: '燃やせないごみ・資源物の日が資料で食い違う。町内会別ごみ収集表は第1・3水曜、年間収集カレンダー (令和8年度、高崎地域) は栄町を第1・3月曜の欄にだけ書く。市に確認してください',
  },
};
