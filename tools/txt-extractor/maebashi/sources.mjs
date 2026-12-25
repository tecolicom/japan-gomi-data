// 前橋市「家庭用 資源・ごみ収集カレンダー」令和8年度下半期 (2026年10月〜2027年3月) の一次ソース。
//
// 市はカレンダーを 24 種 (No.1〜9・11・13〜26。10 と 12 は無い) 作り、町名 → 番号の対応表を
// 2 つのページに載せている。
//   PDF 版のページ (51305.html) … 町名 → 番号 → 地区名 の表 + 番号ごとの PDF (r8shimoNN.pdf、A3 2 ページ)
//   テキスト版のページ (51306.html) … 町名 → 番号 の表 + 番号ごとのテキスト (tekisutoshimohannkiNN.txt)
// 生成の入力はテキスト版 (月ごとに「可燃ごみは火曜日と金曜日 ※1日は除く」「プラ容器は 7日 14日 28日」の形)。
// 照合には PDF 版 (月ごとのマス目。日の数字と英語の品目名がテキスト層にある) を使う。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.maebashi.gunma.jp';
export const PDF_PAGE_URL = `${BASE}/kurashi_tetsuzuki/1/3/2/51305.html`;
export const TXT_PAGE_URL = `${BASE}/kurashi_tetsuzuki/1/3/2/51306.html`;
export const RULES_URL = `${BASE}/kurashi_tetsuzuki/1/3/3/10371.html`; // 集積場所に出せるごみ (区分の中身)

// 収録期間: カレンダーの表題「2026年(令和8年)10月〜2027年(令和9年)3月」。
// テキスト版・PDF 版とも 9月 (2026年9月) の欄も持つが、表題の範囲外で上半期の版と重なるので収録しない (meta.yaml)。
export const PERIOD = '2026-10--2027-03';
export const EDITION_JA = '令和8年度下半期';
export const MONTHS = [
  { month: 9, year: 2026, inPeriod: false },
  { month: 10, year: 2026, inPeriod: true },
  { month: 11, year: 2026, inPeriod: true },
  { month: 12, year: 2026, inPeriod: true },
  { month: 1, year: 2027, inPeriod: true },
  { month: 2, year: 2027, inPeriod: true },
  { month: 3, year: 2027, inPeriod: true },
];

export const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26];
const nn = (n) => String(n).padStart(2, '0');
export const TXT = (n) => ({ url: `${BASE}/material/files/group/47/tekisutoshimohannki${nn(n)}.txt`, file: `tekisutoshimohannki${nn(n)}.txt` });
export const PDF = (n) => ({ url: `${BASE}/material/files/group/47/r8shimo${nn(n)}.pdf`, file: `r8shimo${nn(n)}.pdf` });

// テキスト版の行の見出し → 正典語彙。
// 「資源ごみ」は市の区分で ガラスびん・空き缶・ペットボトル・危険ごみ・有害ごみ を同じ日に出す (10371.html)。
// 富士見地区のカレンダー (No.23・24) は びん・かん・ペットボトル を別の日に分け、危険・有害ごみは
// 「びんの日」に出す (PDF 2 ページ目の「富士見地区はびんの日」)。
// No.25・26 は「資源ごみと紙・衣類等は」の 1 行で同じ日に出す。
export const RESOURCE = ['glass_bottle', 'beverage_can', 'pet_bottle', 'hazardous'];
export const KIND2CATS = {
  'プラ容器': ['plastic'],
  '不燃ごみ': ['non_burnable'],
  '資源ごみ': RESOURCE,
  '紙・衣類等': ['paper_cloth'],
  '資源ごみと紙・衣類等': [...RESOURCE, 'paper_cloth'],
  'びん': ['glass_bottle', 'hazardous'],
  'かん': ['beverage_can'],
  'ペットボトル': ['pet_bottle'],
};
export const CAT_ORDER = ['burnable', 'plastic', 'non_burnable', 'glass_bottle', 'beverage_can', 'pet_bottle', 'hazardous', 'paper_cloth'];

// PDF の英語の品目名 → テキスト版の行の見出し (照合用)。verify.mjs が使う
export const EN2KIND = {
  Burnable: '可燃ごみ',
  'Plastic Packaging': 'プラ容器',
  'Non-Burnable': '不燃ごみ',
  Recyclable: '資源ごみ',
  'Paper・Clothes': '紙・衣類等',
};

// 町名の表の表記が ABR (と PDF 版の表紙) と違うもの。area の name は ABR の表記にし、note に表の表記を残す。
//   「橳」は JIS 第 2 水準に無い字で、表は「ぬで島町」と仮名で書いている。PDF 版 No.16 の表紙は「橳島町」
export const NAME_ALIAS = {
  'ぬで島町': { name: '橳島町', note: '市の町名の表の表記は「ぬで島町」' },
};

// 町名の表に無いが、PDF 版の表紙の町名の欄にある丁目。表は「六供町1丁目・4丁目」(No.9) としか書かないが、
// PDF 版 No.9 の表紙は「六供町１〜５丁目」と書く。ABR には六供町 1〜5 丁目がある。
// 表紙の文字列を build が確かめてから足す (表紙が変わったら止まる)。
export const PDF_SUPPLEMENT = [
  { no: 9, header: '六供町１〜５丁目', base: '六供町', chomes: [2, 3, 5],
    note: '市の町名の表には無く、PDF 版 No.9 の表紙の「六供町１〜５丁目」による' },
];

// テキスト版と PDF 版で食い違う日。どちらが正しいか資料からは決められないので unknown_periods にする。
// No.23 (富士見地区・月木) のテキスト版は「※11日は除く」を 2月ではなく 3月の可燃ごみの行に書いている。
// PDF 版は 2/11 (木・建国記念の日) を㊡、3/11 (木) を可燃としていて、ほかの月木のコースのテキスト版も 2月に「※11日は除く」と書く。
// テキスト版の 2月と 3月は日付の並びが同じ (2027年は 2月 1 日と 3月 1 日が同じ月曜) なので、写し間違いと思われるが、資料で確かめられない。
export const UNKNOWN = {
  23: [
    { from: '2027-02-11', to: '2027-02-11', reason: 'テキスト版は可燃ごみの収集日、PDF 版は㊡ (収集なし) と食い違う。市の告知で確認してください', source_url: TXT(23).url },
    { from: '2027-03-11', to: '2027-03-11', reason: 'テキスト版は「※11日は除く」(収集なし)、PDF 版は可燃ごみの収集日と食い違う。市の告知で確認してください', source_url: TXT(23).url },
  ],
};
