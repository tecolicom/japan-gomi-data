// 高岡市「ごみの収集カレンダー」(2026年4月〜2027年3月) の一次ソース。
//
// 市は 2 本の PDF を貼っている。燃やせるごみの曜日で分けたもので、どちらも A4 縦 1 ページ。
//   2026getsumoku.pdf  燃やせるごみが月曜日・木曜日の地区向け
//   2026kakin.pdf      燃やせるごみが火曜日・金曜日の地区向け
// 上に燃やせるごみの表 (月 × 9 回分の日)、下に燃やせないごみの表 (月 × 10 欄、1 欄に日が 2 つ)。
// 燃やせないごみの表は 2 本で同じ (build.mjs が確かめる)。収集しない回には日の代わりに「−」がある。
// 文字はすべてアウトライン化されている (extract.py が字形で読む)。
//
// 町名 → 地区・曜日の対応は「町名別のごみ出しカレンダー」(HTML、五十音の行ごとと福岡の 11 ページ) にしかない。
// PDF の地区の欄は「全町内」か町名の列挙の要約で、町名単位ではない。
//
// 作業環境 (クラウド) から市のサイトに接続できないため、PDF と HTML は Kaz さんの Mac から取得して
// municipalities/toyama/takaoka/research/ に置いた (取得日 2026-12-14)。
// fetch.mjs は市のサイトから cache/ へ取る。届かなければ --from-research で research/ から写す。
// build.mjs は cache/ のファイルの SHA-256 が下の値と同じかを確かめてから読む。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'takaoka', 'research');

const BASE = 'https://www.city.takaoka.toyama.jp';
export const INDEX_URL = `${BASE}/soshiki/kankyoseisakuka/2/1/4/1/1/4860.html`;
export const PDF = {
  MOTH: { url: `${BASE}/material/files/group/25/2026getsumoku.pdf`, file: '2026getsumoku.pdf',
    sha256: '6078d0bef8bffab62d541c8208f6878be273d6e5a3574ce1f849f34b70e6a886' },
  TUFR: { url: `${BASE}/material/files/group/25/2026kakin.pdf`, file: '2026kakin.pdf',
    sha256: '71f9c07ccbc9013e1eeb2f614466ce45408fe82a94099f1dbbeadb6015d262f6' },
};
// 町名別のごみ出しカレンダー。ページ ID → 見出し
export const TOWN_PAGES = {
  3464: { label: 'あ行', sha256: 'ee4cec5dc44c63242dc92853f138c476a5498559bf78ce5660abd7e6f4fe46bd' },
  2157: { label: 'か行', sha256: 'd9ce4688bcc7ffa6f1fca2ac1107f92dd84e9e6c146de170dcefd23709b9b6be' },
  3465: { label: 'さ行', sha256: '5daf92e0393a6696b274b425b2c4daea1bce4b700fda72a9b0cd552daea57313' },
  3466: { label: 'た行', sha256: '127bb5c989542024762ef7b5e0167df5fb53492dd3fc8022eedab938c254ed49' },
  3467: { label: 'な行', sha256: '45c97e67bc63850f3578cc6160a57b05eba41829205753f3cb3974903849a43a' },
  3468: { label: 'は行', sha256: 'a9e508719a478b38904540359a085f3472eca36afba462b784bf591fe274d6bc' },
  3685: { label: 'ま行', sha256: '8596c4612ce01d4e9db2c00f9f3517a0a119a5c22023893585750d847c1c6181' },
  4440: { label: 'や行', sha256: 'ee9cfa7bea297280faa15b414726626e35c99cceea83aa6140486272237778a7' },
  4263: { label: 'ら行', sha256: '10fb02164ff6634e61fb93adafaef3d18fc2fd6a3ce6b38857f04917d9ce2db8' },
  4264: { label: 'わ行', sha256: '9c9a85bb38de1462ac46dca2f7a19d0e0d87bd4f5e2f5c77cd43c26fd776aa88' },
  4265: { label: '福岡', sha256: '54f7dbf0e0e0754fbe4e87518964a5555c37f9f381c05e99b5d366b0ae9f9f52' },
};
export const townPageUrl = (id) => `${BASE}/soshiki/kankyoseisakuka/2/1/4/1/1/${id}.html`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '2026年4月〜2027年3月';

// 燃やせるごみの曜日 (HTML の「毎週月曜日・木曜日」) → PDF
export const BURN = {
  MOTH: { days: ['MO', 'TH'], html: '毎週月曜日・木曜日', label: '月・木' },
  TUFR: { days: ['TU', 'FR'], html: '毎週火曜日・金曜日', label: '火・金' },
};

// 燃やせないごみの表の 10 欄 (左から)。欄の見出しの地区名は PDF を目で読んで書き写したもの。
// html は HTML の「燃やせないごみ」欄の書き方。第n週は「その月の n 回目のその曜日」(PDF の日付で確かめた)
export const NB_COLUMNS = [
  { occ: [1, 3], day: 'MO', html: '第1・3週月曜日', districts: ['川原'] },
  { occ: [1, 3], day: 'TU', html: '第1・3週火曜日', districts: ['西条'] },
  { occ: [1, 3], day: 'WE', html: '第1・3週水曜日', districts: ['二上', '能町', '野村', '木津', '国吉', '太田', '福岡', '西五位', '赤丸'] },
  { occ: [1, 3], day: 'TH', html: '第1・3週木曜日', districts: ['平米', '福田', '小勢', '中田'] },
  { occ: [1, 3], day: 'FR', html: '第1・3週金曜日', districts: ['守山', '二塚', '牧野'] },
  { occ: [2, 4], day: 'MO', html: '第2・4週月曜日', districts: ['東五位', '立野'] },
  { occ: [2, 4], day: 'TU', html: '第2・4週火曜日', districts: ['横田', '石堤'] },
  { occ: [2, 4], day: 'WE', html: '第2・4週水曜日', districts: ['定塚', '下関', '博労', '戸出全域', '山王', '大滝', '五位山'] },
  { occ: [2, 4], day: 'TH', html: '第2・4週木曜日', districts: ['伏木', '古府'] },
  { occ: [2, 4], day: 'FR', html: '第2・4週金曜日', districts: ['成美', '佐野'] },
];

// 月の行 0..11 → 年月
export const MONTHS = Array.from({ length: 12 }, (_, i) => ({ year: i < 9 ? 2026 : 2027, month: ((3 + i) % 12) + 1 }));

// PDF と町名別 HTML が食い違う町は、2026 年度の PDF に合わせる (Kaz さんの判断、2026-12-14)。
// HTML は 2024 年の更新で PDF より古い。燃やせないごみの欄は PDF の欄の地区 (NB_COLUMNS) から決める。
const NOTE_PDF = '2026年度のカレンダー PDF に合わせた';
// HTML の地区を PDF の地区に置き換える町。燃やせるごみの曜日は HTML と PDF で同じ
export const PDF_CORRECTIONS = [
  {
    name: '江尻新町', htmlDistrict: '能町', district: '成美',
    note: `${NOTE_PDF}。市の町名別ページでは能町地区で、燃やせないごみが第1・3水曜日`,
  },
];
// PDF の燃やせるごみの町名の欄にだけあり、HTML に無い町名。名前は PDF の書き方のまま
export const PDF_ONLY_TOWNS = [
  { name: '志貴野しらとり台', district: '成美', burn: 'MOTH' },
  { name: '曙町', district: '戸出', burn: 'MOTH' },
  { name: '放寺新', district: '戸出', burn: 'TUFR' },
].map((t) => ({ ...t, note: `${NOTE_PDF}。市の町名別ページに無く、PDF の${t.district}地区の欄にだけある町名` }));

// 地区 → 燃やせないごみの欄 (NB_COLUMNS の番号)。PDF の欄の「戸出全域」は戸出
export function nbColumnOf(district) {
  const hits = NB_COLUMNS.map((c, i) => [c, i]).filter(([c]) => c.districts.some((d) => d === district || d === `${district}全域`));
  if (hits.length !== 1) throw new Error(`地区 ${district} の燃やせないごみの欄が ${hits.length} 個`);
  return hits[0][1];
}
