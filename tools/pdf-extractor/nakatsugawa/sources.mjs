// 中津川市「ごみ収集カレンダー」(令和8年度 = 2026年4月〜2027年3月) の一次ソース。
//
// 市は 2 本の PDF を貼っている。どちらも A4 横 1 ページの年間表で、地区の行 × 月のマスに
// 燃えないごみ・資源ごみ等の収集日の「日」だけが書いてある。燃えるごみは表の右の欄に
// 曜日 (月・木 / 火・金) で書いてある。文字はすべてアウトライン化されている。
//
//   中津地区 (中津・苗木・坂本・落合・阿木・神坂)          R8nakatsutiku.pdf
//   恵北地区 (山口・神坂(馬籠)・坂下・川上・加子母・付知・福岡・蛭川)  R8keihokutiku.pdf
//
// 照合には英語版 (804eigoban.pdf) を使う。日本語版とは別に組まれた 1 枚で、全地区の同じ表が
// テキストとして入っている。年末年始の燃えるごみは「年末年始業務のご案内」のページ (HTML)。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.nakatsugawa.lg.jp';
export const INDEX_URL = `${BASE}/life/garbage/1/7763.html`;
export const YEAREND_URL = `${BASE}/life/garbage/1/25200.html`;
export const PDF = {
  nakatsu: { url: `${BASE}/material/files/group/56/R8nakatsutiku.pdf`, file: 'R8nakatsutiku.pdf' },
  keihoku: { url: `${BASE}/material/files/group/56/R8keihokutiku.pdf`, file: 'R8keihokutiku.pdf' },
  english: { url: `${BASE}/material/files/group/56/804eigoban.pdf`, file: '804eigoban.pdf' },
};

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度';

// 表の 1 行が何の収集日か。
//   NB   燃えないごみ
//   RHH  資源・硬質・有害ごみ (中津地区。3 区分を同じ日に出す)
//   RH   資源・硬質ごみ (恵北地区)
//   HZ   有害ごみ (恵北地区。ステーション収集)
//   NBRH 燃えないごみ、資源・硬質ごみ (付知町。同じ日)
//   SITE 収集場所が決まっている拠点の日 (加子母・蛭川の有害ごみ、付知町のリサイクル倉庫)。
//        ステーションの収集日ではないので収録しない (meta.yaml notes)
export const KIND2CATS = {
  NB: ['non_burnable'],
  RHH: ['pet_bottle', 'beverage_can', 'glass_bottle', 'hazardous', 'metal'],
  RH: ['pet_bottle', 'beverage_can', 'glass_bottle', 'metal'],
  HZ: ['hazardous'],
  NBRH: ['non_burnable', 'pet_bottle', 'beverage_can', 'glass_bottle', 'metal'],
  SITE: [],
};

// コース = 表の地区の欄 1 つ。番号は表の上からの出現順 (中津地区 1〜12、恵北地区 13〜19)。
// 地区名・area 名は PDF (アウトライン文字) を目で読んで書き写したもの。
// burnable は表の右の欄。欄の境目は罫線で確かめた (中津: 落合と 1区の間 / 恵北: 加子母と付知の間)。
export const COURSES = [
  // 中津地区 (R8nakatsutiku.pdf)
  { id: 1, pdf: 'nakatsu', name: '10区・11区・12区・新町区・一色区', burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['10区', '11区', '12区', '新町区', '一色区'] },
  { id: 2, pdf: 'nakatsu', name: '中央区・14区・16区', burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['中央区', '14区', '16区'] },
  { id: 3, pdf: 'nakatsu', name: '東7区・西7区・8区・9区・昭和区', burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['東7区', '西7区', '8区', '9区', '昭和区'] },
  { id: 4, pdf: 'nakatsu', name: '17区・18区・東18区・24区・銭亀区・丸山警察官舎・丸山団地区・ビレッジハウス中津川第三・子野区・松田区',
    burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['17区', '18区', '東18区', '24区', '銭亀区', '丸山警察官舎', '丸山団地区', 'ビレッジハウス中津川第三', '子野区', '松田区'] },
  { id: 5, pdf: 'nakatsu', name: '19区・川上21区・実戸区・中村区・ビレッジハウス中津川第二・尾鳩区',
    burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['19区', '川上21区', '実戸区', '中村区', 'ビレッジハウス中津川第二', '尾鳩区'] },
  { id: 6, pdf: 'nakatsu', name: '苗木地区', burnable: ['月', '木'], rows: ['NB', 'RHH'], areas: ['苗木'] },
  { id: 7, pdf: 'nakatsu', name: '落合地区・神坂地域', burnable: ['月', '木'], rows: ['NB', 'RHH'],
    areas: ['落合', { name: '神坂', note: '馬籠は山口地区・馬籠地域のコース' }] },
  { id: 8, pdf: 'nakatsu', name: '1区・2区・3区・4区・5区・6区・手賀野上区・会所ヶ丘区・ビレッジハウス中津川',
    burnable: ['火', '金'], rows: ['NB', 'RHH'],
    areas: ['1区', '2区', '3区', '4区', '5区', '6区', '手賀野上区', '会所ヶ丘区', 'ビレッジハウス中津川'] },
  { id: 9, pdf: 'nakatsu', name: '23区・桃山区・西ヶ丘区・大平区・山手区・後田区・大峡区・共栄区・松源寺区',
    burnable: ['火', '金'], rows: ['NB', 'RHH'],
    areas: ['23区', '桃山区', '西ヶ丘区', '大平区', '山手区', '後田区', '大峡区', '共栄区', '松源寺区'] },
  { id: 10, pdf: 'nakatsu', name: '千旦林地区', burnable: ['火', '金'], rows: ['NB', 'RHH'], areas: ['千旦林'] },
  { id: 11, pdf: 'nakatsu', name: '茄子川地区', burnable: ['火', '金'], rows: ['NB', 'RHH'], areas: ['茄子川'] },
  { id: 12, pdf: 'nakatsu', name: '阿木地区', burnable: ['火', '金'], rows: ['NB', 'RHH'], areas: ['阿木'] },
  // 恵北地区 (R8keihokutiku.pdf)
  { id: 13, pdf: 'keihoku', name: '山口地区・馬籠地域', burnable: ['月', '木'], rows: ['NB', 'RH', 'HZ'],
    areas: ['山口', '馬籠'] },
  { id: 14, pdf: 'keihoku', name: '坂下地区', burnable: ['月', '木'], rows: ['NB', 'RH', 'HZ'], areas: ['坂下', '上野'] },
  { id: 15, pdf: 'keihoku', name: '川上地区', burnable: ['月', '木'], rows: ['NB', 'RH', 'HZ'], areas: ['川上'] },
  { id: 16, pdf: 'keihoku', name: '加子母地区', burnable: ['月', '木'], rows: ['NB', 'RH', 'SITE'], areas: ['加子母'] },
  { id: 17, pdf: 'keihoku', name: '付知町地区', burnable: ['火', '金'], rows: ['NBRH', 'SITE', 'SITE'], areas: ['付知町'] },
  { id: 18, pdf: 'keihoku', name: '福岡地区', burnable: ['火', '金'], rows: ['NB', 'RH', 'HZ'],
    areas: ['田瀬', '下野', '福岡', '高山'] },
  { id: 19, pdf: 'keihoku', name: '蛭川地区', burnable: ['火', '金'], rows: ['NB', 'RH', 'SITE'], areas: ['蛭川'] },
];

// 年末年始 (燃えるごみ)。「年末年始業務のご案内」と PDF の「年末年始の営業日」の表:
// 12/28 (月) 通常 / 12/29 (火) 火・金地区を特別収集 / 12/30 (水)〜1/3 (日) 休業 / 1/4 (月) から通常。
// 燃えないごみ・資源ごみは「収集カレンダーどおり」(表の日付がそのまま最終形)。
export const YEAREND_BURNABLE_OFF = { from: '2026-12-30', to: '2027-01-03' };

// 月の列 0..11 → 年月
export const MONTHS = Array.from({ length: 12 }, (_, i) => ({ year: i < 9 ? 2026 : 2027, month: ((3 + i) % 12) + 1 }));
