// 佐渡市「令和8年度ごみ収集カレンダー」の一次ソース。
//
// 案内ページに地区の表 (旧市町村 → 地区 → 地区の範囲) があり、地区ごとに PDF が 1 本ずつ貼ってある。
// PDF は A3 縦 1 ページで、上に凡例 (品目ごとの収集曜日)、下に 12 か月のカレンダー (日のマスに品目名) がある。
// テキスト層があり、pdfplumber で語の位置が取れる (extract.py)。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const BASE = 'https://www.city.sado.niigata.jp';
export const INDEX_URL = `${BASE}/soshiki/2013/79776.html`;
// ごみの分け方・出し方 (品目の説明。収録の判断に使った。build は読まない)
export const GUIDE_URL = `${BASE}/soshiki/2013/4071.html`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度ごみ収集カレンダー';

// 案内ページの地区名 → course id。id は下流の識別子なので変えない。
// 旧市町村の読み (両津 = ryotsu …) + 地区の記号。記号の無い地区は案内ページの並び順の番号。
export const DISTRICTS = {
  '両津Ａ地区': 'ryotsu-a',
  '両津Ｂ地区': 'ryotsu-b',
  '両津Ｃ地区': 'ryotsu-c',
  '両津Ｄ地区': 'ryotsu-d',
  '両津Ｅ地区': 'ryotsu-e',
  '両津Ｆ地区': 'ryotsu-f',
  '両津Ｇ地区': 'ryotsu-g',
  '両津Ｈ地区': 'ryotsu-h',
  '相川A地区': 'aikawa-a',
  '相川Ｂ地区': 'aikawa-b',
  '相川C地区': 'aikawa-c',
  '相川Ｄ地区': 'aikawa-d',
  '相川Ｅ地区': 'aikawa-e',
  '相川Ｆ地区': 'aikawa-f',
  '相川Ｇ地区': 'aikawa-g',
  '佐和田地区（本町～八幡）': 'sawata-1',
  '佐和田地区（諏訪町～質場）': 'sawata-2',
  '佐和田地区（二宮村部～長木地区の一部）': 'sawata-3',
  '金井東地区': 'kanai-higashi',
  '金井西地区': 'kanai-nishi',
  '新穂地区（上大野～長畝）': 'niibo-1',
  '新穂地区（皆川～三協）': 'niibo-2',
  '畑野地区（畑野～目黒町）': 'hatano-1',
  '畑野地区（長谷～猿八）': 'hatano-2',
  '真野地区（四日町～真野新町）': 'mano-1',
  '真野地区（金丸～合沢）': 'mano-2',
  '真野地区（豊田～笹川）': 'mano-3',
  '真野地区（西大須～横浜町）': 'mano-4',
  '小木地区': 'ogi',
  '羽茂地区（滝平～三瀬）': 'hamochi-1',
  '羽茂地区（上山田～小泊）': 'hamochi-2',
  '赤泊地区': 'akadomari',
};

export const pdfFile = (pdfId) => `${pdfId}.pdf`;

// 凡例の品目名 → 正典語彙。カレンダーのマスの品目名 (略称) も併記する。
//   燃やすごみ        燃やす      burnable
//   燃やさないごみ    燃やさない  non_burnable
//   発火性危険ごみ    発火        spray_can (スプレー缶・カセットボンベ・ガスライター。市の分け方のページ)
//   粗大ごみ          粗大        oversized (集積所に処理券を貼って出す。申込制ではない)
//   空缶・空びん      空缶空びん / 缶びん   beverage_can + glass_bottle (同じ日)
//   ペットボトル      ペットボトル pet_bottle
//   廃プラスチック    廃プラ      plastic
//   古紙回収          古紙        paper (古紙回収指定場所。地区によっては登録した所のみ)
// 廃乾電池・蛍光管・水銀入体温計・使用済小型家電は日程が無い (取扱店・市役所などの拠点回収)
export const LEGEND = {
  '燃やすごみ': ['burnable'],
  '燃やさないごみ': ['non_burnable'],
  '発火性危険ごみ': ['spray_can'],
  '粗大ごみ': ['oversized'],
  '空缶': ['beverage_can', 'glass_bottle'],
  'ペットボトル': ['pet_bottle'],
  '廃プラスチック': ['plastic'],
  '古紙回収': ['paper'],
};
export const NO_SCHEDULE = ['廃乾電池', '使用済'];

// マスの品目名 (長いものから順に当てる)
export const CELL_TOKENS = [
  ['燃やさない', ['non_burnable']],
  ['燃やす', ['burnable']],
  ['粗大発火', ['oversized', 'spray_can']],
  ['空缶空びん', ['beverage_can', 'glass_bottle']],
  ['缶びん', ['beverage_can', 'glass_bottle']],
  ['ペットボトル', ['pet_bottle']],
  ['廃プラ', ['plastic']],
  ['古紙', ['paper']],
];

export const CAT_ORDER = ['burnable', 'non_burnable', 'spray_can', 'oversized', 'beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper'];

// 年末年始の帯の文言。12/31〜1/3 は全品目を収集しない
export const YEAREND_TEXT = '12/３１〜１/３の間、ごみ収集・クリーンセンターお休み';
export const YEAREND = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
