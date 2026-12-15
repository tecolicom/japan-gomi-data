// 五島市「ごみカレンダー」(令和8年度 = 2026年4月〜2027年3月) の一次ソース。
//
// 市の案内ページ (ごみカレンダー) が、町内会の一覧と地区別カレンダー PDF を並べている。
//   h2 = 旧市町 (福江・富江・玉之浦・三井楽・岐宿・奈留)
//   h3 = 地区 (カレンダー 1 本)、p = その地区の町内会 (「、」区切り)、li = PDF へのリンク
// 半泊地区の PDF (03_R8_hantomari.pdf) は福江地区と岐宿地区の両方から張られている (1 本で 2 か所)。
//
// PDF は A3 横 2 ページ。マスごとに品目名の文字と塗り色の両方で品目を示している (extract.py)。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.goto.nagasaki.jp';
export const INDEX_URL = `${BASE}/s038/020/010/010/010/120/20190306131800.html`;
export const PDF_BASE = `${BASE}/s038/020/010/010/010/120/`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度';

// 地区 (PDF) の番号 = ファイル名の先頭 2 桁。course の値にする。
// PDF の 1 行目の地区名と案内ページの h3 が一致することを build で確かめる。
export const PDF_FILES = [
  '01_R8_fukueA', '02_R8_fukueB', '03_R8_hantomari', '04_R8_kabashima', '05_R8_oushimaakashima',
  '06_R8_tomieA', '07_R8_tomieB', '08_R8_tamanouraA', '09_R8_tamanouraB', '10_R8_miirakuA',
  '11_R8_miirakuB', '12_R8_saganoshima', '13_R8_kishikuA', '14_R8_kishikuB', '15_R8_naru',
];

// 塗り色 (CMYK、pdfplumber の non_stroking_color を小数 2 桁に丸めたもの)。
// 凡例の色見本 (ページ下部) と同じ値。2026-12-15 に 15 本の PDF で測った。
const PINK = '0,0.4,0,0';        // 燃やすごみ
const LIGHTBLUE = '0.4,0,0,0';   // 燃やせないごみ
const MAUVE = '0.2,0.3,0.2,0';   // 有害ごみ
const YELLOW = '0,0.15,0.6,0';   // 資源ごみ1 (かん・びん・ペットボトル)
const PURPLE = '0.4,0.4,0,0';    // 資源ごみ2 (発泡スチロール製品)
const GREEN = '0.35,0,0.35,0';   // 資源ごみ3 (古紙類・古布類)
const SALMON = '0,0.5,0.3,0';    // 資源ごみ4 (金属製品・小型家電製品)

export const ALL = ['burnable', 'non_burnable', 'hazardous', 'metal', 'beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper_cloth'];

// マスの品目名 → 語彙と、そのマスに塗られているはずの色。
// 1 つの名前に 2 区分を書いたもの (「燃やせないごみ・有害ごみ」など) は、マスの帯を左右に分けて 2 色で塗っている。
// 「資源ごみ2・3・4」(椛島) と「分別をしたすべてのごみ」(半泊・黄島・赤島) は 1 色だけ (それぞれ資源ごみ3・燃やすごみの色)。
export const LABELS = {
  '燃やすごみ': { cats: ['burnable'], fills: [PINK] },
  '燃やせないごみ': { cats: ['non_burnable'], fills: [LIGHTBLUE] },
  '有害ごみ': { cats: ['hazardous'], fills: [MAUVE] },
  '金属製品': { cats: ['metal'], fills: [SALMON] },
  'かん、びん、ペットボトル': { cats: ['beverage_can', 'glass_bottle', 'pet_bottle'], fills: [YELLOW] },
  '発泡スチロール製品': { cats: ['plastic'], fills: [PURPLE] },
  '古紙類、古布類': { cats: ['paper_cloth'], fills: [GREEN] },
  '燃やせないごみ・有害ごみ': { cats: ['non_burnable', 'hazardous'], fills: [LIGHTBLUE, MAUVE] },
  '有害ごみ・金属製品': { cats: ['hazardous', 'metal'], fills: [MAUVE, SALMON] },
  '資源ごみ2・3・4': { cats: ['plastic', 'paper_cloth', 'metal'], fills: [GREEN] },
  // 「分別をしたすべてのごみ」は粗大ごみ (予約制で rules の対象外) を除く全区分と読んだ。
  // カレンダーに内訳は書かれていない。凡例の 7 区分 (燃やす・燃やせない・有害・資源1〜4) を当てた。
  '分別をしたすべてのごみ': { cats: ALL, fills: [PINK] },
};
