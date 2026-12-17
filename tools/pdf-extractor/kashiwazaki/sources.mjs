// 柏崎市「令和8(2026)年度 資源物・ごみ収集カレンダー」の一次ソース。
//
// 案内ページに収集地区の一覧 (対象町内会・地区 → 地区) があり、地区ごとに日本語版と英語版の
// PDF が 1 本ずつ貼ってある。どちらも A4 縦 1 ページで、月 (行) × 区分 (列) のマスに
// 収集日の「日」が書いてある。燃やすごみだけは表の上の文で曜日 (火・木・土) と
// 年末年始に回収しない日が書いてある。テキスト層があり、pdfplumber の find_tables で表が取れる。
//
// 英語版は日本語版と別に組まれた表で (表題・注記・地区名がすべて英語)、照合 (verify.mjs) に使う。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.kashiwazaki.lg.jp';
export const INDEX_URL = `${BASE}/kurashi_tetsuzuki/gomi_recycle/gomi_shigembutsunowakekata_dashikata/29843.html`;
export const GUIDEBOOK_URL = `${BASE}/kurashi_tetsuzuki/gomi_recycle/gomi_shigembutsunowakekata_dashikata/10386.html`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8(2026)年度 資源物・ごみ収集カレンダー';

// 地区。案内ページの表の並び順。id がそのまま metadata.course になる (下流の識別子なので変えない)。
export const DISTRICTS = ['1', '2A', '2B', '3A', '3B', '4A', '4B', '5A', '5B', '6', '7', '8A', '8B', '9A', '9B', '10', '11'];

// 表の列 (find_tables の列番号) → 正典語彙。
//   1-2   燃やさないごみ                         non_burnable
//   3-4   空き缶・スプレー缶・空きびん・廃蛍光管 (同じ日)  beverage_can / spray_can / glass_bottle / hazardous
//   5-8   プラスチック製容器包装・ペットボトル (同じ日)    plastic / pet_bottle
//   9-10  紙類                                    paper
//   11-12 庭の草・せんてい枝    正典語彙に無いので収録しない (meta.yaml notes)
//   13    粗大ごみ (戸別収集・電話申込制)   申込制なので収録しない
//   14    粗大ごみの電話申込期限
// 列の見出しの文字で、列の並びが想定どおりかを確かめる (LABELS)。
export const COLUMNS = [
  { cols: [1, 2], cats: ['non_burnable'], ja: ['燃やさないごみ'], en: ['Non-burnablegarbage'] },
  { cols: [3, 4], cats: ['beverage_can', 'spray_can', 'glass_bottle', 'hazardous'],
    ja: ['空き缶', 'スプレー缶', '空きびん', '廃蛍光管'], en: ['Cans', 'Spraycans', 'Bottles', 'Lightbulbs'] },
  { cols: [5, 6, 7, 8], cats: ['plastic', 'pet_bottle'],
    ja: ['プラスチック製容器包装', 'ペットボトル'], en: ['Plasticcontainers/packaging', 'Plasticbottles'] },
  { cols: [9, 10], cats: ['paper'], ja: ['紙類'], en: ['Paper'] },
  { cols: [11, 12], cats: [], skip: 'yard', ja: ['庭', '枝'], en: ['sgiwT'] },
  { cols: [13], cats: [], skip: 'oversized', ja: ['粗大ごみ'], en: ['Oversized'] },
];

export const pdfFile = (lang, id) => (lang === 'ja' ? `ja-${id}.pdf` : `en-${id}.pdf`);
