// 魚津市 ごみ収集日程の一次ソース定義。
//
// 日程の本体は市公式「2026年度地区別ごみ・資源物収集カレンダー」(servno=26611) の地区別 PDF 11 本。
// どれも A4 1 ページに 2026年4月〜2027年3月の月別カレンダーがあり、日付のセルに品目名が印刷されている。
// PDF にはテキスト層があるので、extract.py が pdfplumber で文字の位置からセルを組み立てる。
//
// 市のサイト (www.city.uozu.toyama.jp) にはクラウドの作業環境から接続できない (プロキシが拒否する)。
// PDF の現物は市のサイトに届く Mac で取得して municipalities/toyama/uozu/research/ に置いた。
// build はそこ (または fetch で取れた cache/) の PDF を SHA-256 で確かめてから読む。
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '../../../municipalities/toyama/uozu/research');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '2026年度地区別ごみ・資源物収集カレンダー';

const BASE = 'https://www.city.uozu.toyama.jp';
export const INDEX_URL = `${BASE}/guide/svGuideDtl.aspx?servno=26611`;
export const TAISHO = {
  file: '002798.pdf', url: `${BASE}/attach/EDIT/002/002798.pdf`,
  sha256: '0f25bf6c9eb1789c85864f64f5e8be23dc2ba225a3712a0e4e98b2c173c9358e',
};

// 地区別カレンダー。district は掲載ページのリンクテキスト (「地区」を除く)、ku は対照表の「校区」
export const CALENDARS = [
  { file: '078276.pdf', district: '大町・村木', ku: ['大町', '村木'], sha256: '353ba9add0344360720f6f17c54f0b2d91e7da26bb28292a6e59a993bc90288a' },
  { file: '078277.pdf', district: '下中島・上中島', ku: ['下中島', '上中島'], sha256: '599cdbb9c4e158356d6b8f4c339bac5e3d05944cd949c0f8f926ca90d7bfdf9c' },
  { file: '078278.pdf', district: '松倉', ku: ['松倉'], sha256: '600b7255306f67001b6091d1699384f5ea799d6bd78b5d0be0f6cf955de76740' },
  { file: '078314.pdf', district: '松倉（山手4地区）', ku: [], sha256: '5195e1674d50b3681eb530a76c35cf3814f80d62eb147238b9fadcaeab7d8ef6' },
  { file: '078279.pdf', district: '上野方', ku: ['上野方'], sha256: '292a2d0a21d87a9bda7c88468a1d9b35ee73b7433d07e67a93635cf1529d2c74' },
  { file: '078280.pdf', district: '本江', ku: ['本江'], sha256: '84f6e3f4414ca84f8ff0650cac6d2af4b8ec5b769cf8af0d213a0316b99578c8' },
  { file: '078281.pdf', district: '片貝', ku: ['片貝'], sha256: '09ac11edcc257d8f12e5af20dc376bd895acdcf5597871110a027f4e91dc064b' },
  { file: '078282.pdf', district: '加積', ku: ['加積'], sha256: '55f5a6c3d0141c0234b3a10a5c1e1ca6043a9c37ef118b67e35b975b6f57db1a' },
  { file: '078283.pdf', district: '道下', ku: ['道下'], sha256: '823b570df5a02b92a3b84a5f13de398d8b6b04fe2827128866e84da1866b1b9b' },
  { file: '078284.pdf', district: '経田', ku: ['経田'], sha256: 'e0ccd51d3f3ca77c52663cdba7ff241f541ceaf658dc997bf2ccdd0ddccf31d3' },
  { file: '078285.pdf', district: '天神・西布施', ku: ['天神', '西布施'], sha256: '60116c1aa743d36e8f44e9166f0d6d954bc08ea085b44f13a3282f51409d9216' },
].map((c) => ({ ...c, url: `${BASE}/attach/EDIT/078/${c.file}` }));

// 松倉地区のうち山手 4 地区は別のカレンダー (078314)。松倉地区のカレンダーの欄外に
// 「※鉢、虎谷、小菅沼、池谷は週1回（水曜日）収集」、078314 の表題は「松倉地区(山手４地区）」
export const YAMATE = ['鉢', '虎谷', '小菅沼', '池谷'];
export const YAMATE_NOTE = '※鉢、虎谷、小菅沼、池谷は週1回（水曜日）収集';

// 片貝地区のカレンダーの凡例にある大菅沼だけの注記 (もやせるごみの行と、ビニ・プラの行)
export const OSUGANUMA = {
  name: '大菅沼',
  burnable: '※大菅沼は週1回水曜日',
  vinyl: '※大菅沼は毎月第3金曜日のみ',
};

// 大町・村木地区のカレンダーの 6 月の欄外 (町内会の名前で、住所とは対応しない)
export const OMACHI_JUNE4 = [
  '※6/4休止地区', '（大町：', '川原町、東小路、文化町１・2区、真成寺横）', '（村木：', '金屋1区・2区、鴨川、神明１・２区）',
];

// 対照表と ABR で字体が違う町字 (対照表の名前 → ABR の名前)。build は ABR のカナと対照表の読みが同じことを確かめてから結ぶ
export const ABR_VARIANT = { 稗畑: '稗畠' };

// カレンダーの表示 → 正典語彙 (taxonomy.yaml の説明を参照)
export const LABEL2CATS = {
  可燃: ['burnable'],
  'ビニ・プラ': ['non_burnable'],
  '金物・粗大': ['metal', 'oversized', 'spray_can'],
  'びん・缶': ['glass_bottle', 'beverage_can'],
  '容器・資源': ['plastic', 'paper', 'pet_bottle'],
  // 山手 4 地区の凡例の表示名。区分は「プラスチック製容器包装、紙製容器包装、ペットボトル」で容器・資源と同じ
  容器包装: ['plastic', 'paper', 'pet_bottle'],
};
// 日付の印 (品目ではない)
export const MARKS = {
  '注意①': '振替日 (振替日は午後収集になることがあります)',
  収集しません: '収集しません',
  収集しない: '収集しない',
  休: '休',
};
export const CAT_ORDER = [
  'burnable', 'non_burnable', 'metal', 'oversized', 'spray_can',
  'glass_bottle', 'beverage_can', 'plastic', 'paper', 'pet_bottle',
];

// PDF の現物 (cache/ か research/) を SHA-256 で確かめて返す (build と verify が使う)
export function pdfPath({ file, sha256 }) {
  for (const dir of [CACHE, RESEARCH]) {
    const p = join(dir, file);
    if (!existsSync(p)) continue;
    const sha = createHash('sha256').update(readFileSync(p)).digest('hex');
    if (sha === sha256) return p;
    console.warn(`${p}: sha256 ${sha} が sources.mjs と違う`);
  }
  throw new Error(`${file}: SHA-256 の合う PDF が cache/ にも research/ にも無い。版が変わったなら読み直す`);
}
