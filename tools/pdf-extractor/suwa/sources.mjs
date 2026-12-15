// 諏訪市「令和８年度 家庭ごみ収集カレンダー」(広報すわ3月号の折り込み、冊子 16 ページ) の一次ソース。
//
// 市の案内ページ (記事 0080644) に冊子 1 本の PDF (50504.pdf、12.27MB) が張られている。使うのは次の 2 表:
//   2 ページ「燃やすごみ／草類・剪定木」  収集日 (月・木 / 火・金 / 水) × 収集町内会
//   3 ページ「資源物」                   曜日 × 収集町内会 × 第n × 4月〜3月の実日付 (振替収集日に曜日を添える)
// 2 つの表は町内会の書き方が違う (2 ページは「大和１・大和２…」、3 ページは「大和１・２・３・５」)。
// 3 ページの書き方を 2 ページの町内会へ戻す対応を RESOURCE_TOKENS に固定し、build で 1 対 1 を確かめる。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.suwa.lg.jp';
export const INDEX_URL = `${BASE}/soshiki/10/80644.html`;
export const PDF_URL = `${BASE}/uploaded/attachment/50504.pdf`;
export const PDF_FILE = 'r8-calendar.pdf';
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和８年度';

// 表の上の注意書き。文言が変わったら build が止まる (休みの日を読み直す)
export const BURNABLE_NOTES = ['※祝日・振替休日も収集します。', '■休み：８月15 日、', '12 月30 日〜１月３日'];
export const BURNABLE_OFF = ['2026-08-15', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
export const RESOURCE_NOTES = [
  '■休み：祝日・振替休日８月12日〜15日、12月30日〜１月３日',
  '■蛍光管、電球の収集は、月の第1回目の収集日のみ。乾電池は、月の第2回目の収集日のみ。',
];

// 3 ページの「、」区切りの語のうち、2 ページの町内会名とそのまま一致しないもの。
// 数字を「・」でつないだものは 2 ページでは別々の町内会 (例「島崎１・島崎２」) なので開く。
// 「弁天１・３」だけは 2 ページでも 1 つの町内会「弁天１･３」(半角の中点)。
// 「北小路 1・2」は 2 ページでは「北小路」の 1 つだけ (番号の付いた北小路は無い)。
export const RESOURCE_TOKENS = {
  '弁天１・３': ['弁天１･３'],
  '大和１・２・３・５': ['大和１', '大和２', '大和３', '大和５'],
  '清水１・２・３・４': ['清水１', '清水２', '清水３', '清水４'],
  '浜町１・２': ['浜町１', '浜町２'],
  '湯の脇１・２・3': ['湯の脇１', '湯の脇２', '湯の脇３'],
  '島崎１・２': ['島崎１', '島崎２'],
  '北小路 1・2': ['北小路'],
  '末広 1・2': ['末広１', '末広２'],
  '本町 1・2': ['本町１', '本町２'],
};

// 資源物の日に出す品目 (冊子 7〜10 ページ)。すべて同じ日に、それぞれのコンテナ・網カゴへ出す。
//   紙類 (新聞紙・雑誌・ダンボール・その他の紙・紙パック) → paper
//   古着 → cloth
//   プラスチック類 (その他のプラスチック・発泡スチロール) → plastic
//   ペットボトル → pet_bottle / カン類 (スプレー缶・カセットボンベを含む) → beverage_can / ビン類 → glass_bottle
//   金属類 → metal / ガラスくず・陶磁器くず → non_burnable
//   蛍光管・電球 (月の第1回目の収集日のみ)・乾電池 (月の第2回目の収集日のみ) → hazardous
export const RESOURCE_CATS = ['paper', 'cloth', 'plastic', 'pet_bottle', 'beverage_can', 'glass_bottle', 'metal', 'non_burnable', 'hazardous'];
export const CAT_ORDER = ['burnable', ...RESOURCE_CATS];
