// ふじみ野市 地域別収集カレンダーの一次ソース定義。
//
// 市内は 4 地域 (A〜D)。地域ごとに A3判 1 ページの通年カレンダー PDF があり、
// 地区割は町名 (丁目・番地で割れる町もある) を各 PDF 冒頭と入口ページが列挙する。
//
// areas の name は入口ページ / PDF 冒頭の表記そのまま (判別子は name に含める)。
// base は ABR 町字マスターと突き合わせる大字・町名 (yomi / machiaza_id の引き当て用)。
// yomi は収録時に ABR から確定した値を build が付ける (ここには書かない)。

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 地域収集カレンダー';
export const INDEX_URL =
  'https://www.city.fujimino.saitama.jp/soshikiichiran/kankyoka/haikibutsutaisakugakari/kateigomi/wakekatadasikta/2415.html';
export const PDF_BASE = 'https://www.city.fujimino.saitama.jp/material/files/group/19';

export const COURSES = [
  {
    id: 'A',
    nameJa: 'A地域',
    pdf: '2026A',
    enPdf: '2026Aarea',
    areas: [
      { name: '池上', base: '池上' },
      { name: '上ノ原1〜3丁目', base: '上ノ原' },
      { name: '亀久保1601番地以降', base: '亀久保' },
      { name: '駒林', base: '駒林' },
      { name: '駒林元町1・2丁目', base: '駒林元町' },
      { name: '新駒林1〜4丁目', base: '新駒林' },
      { name: '滝1〜3丁目', base: '滝' },
      { name: '築地1〜3丁目', base: '築地' },
      { name: '鶴ケ岡1〜5丁目', base: '鶴ケ岡' },
      { name: '中ノ島1丁目', base: '中ノ島' },
      { name: '中福岡', base: '中福岡' },
      { name: '中丸1・2丁目', base: '中丸' },
      { name: '仲1〜3丁目', base: '仲' },
      { name: '長宮1・2丁目', base: '長宮' },
      { name: '西鶴ケ岡', base: '西鶴ケ岡' },
      { name: '西鶴ケ岡1・2丁目', base: '西鶴ケ岡' },
      { name: '西原1・2丁目', base: '西原' },
      { name: '花ノ木1・2丁目', base: '花ノ木' },
      { name: '福岡', base: '福岡' },
      { name: '福岡1丁目4・5番', base: '福岡' },
      { name: '福岡新田', base: '福岡新田' },
      { name: '本新田', base: '本新田' },
      { name: '松山1・2丁目', base: '松山' },
      { name: '水宮', base: '水宮' },
      { name: '緑ケ丘1・2丁目', base: '緑ケ丘' },
      { name: '谷田1・2丁目', base: '谷田' },
    ],
  },
  {
    id: 'B',
    nameJa: 'B地域',
    pdf: '2026B',
    enPdf: '2026Barea',
    areas: [
      { name: '旭1丁目', base: '旭' },
      { name: '市沢1〜3丁目', base: '市沢' },
      { name: 'うれし野1・2丁目', base: 'うれし野' },
      { name: '大井', base: '大井' },
      { name: '大井1・2丁目', base: '大井' },
      { name: '大原1・2丁目', base: '大原' },
      { name: '上福岡1丁目', base: '上福岡' },
      { name: '川崎', base: '川崎' },
      { name: '川崎1・2丁目', base: '川崎' },
      { name: '北野1・2丁目', base: '北野' },
      { name: '清見1〜4丁目', base: '清見' },
      { name: '苗間1丁目', base: '苗間' },
      { name: '苗間226番地以降', base: '苗間' },
      { name: '苗間字街道西の一部地域（市道より南側）', base: '苗間' },
      { name: '福岡1丁目（福岡1丁目3〜5番を除く）', base: '福岡' },
      { name: '福岡2・3丁目', base: '福岡' },
      { name: '元福岡1〜3丁目', base: '元福岡' },
    ],
  },
  {
    id: 'C',
    nameJa: 'C地域',
    pdf: '2026C',
    enPdf: '2026Carea',
    areas: [
      { name: '上野台1〜3丁目', base: '上野台' },
      { name: '大井中央1〜4丁目（大井中央1丁目3〜10番を除く）', base: '大井中央' },
      { name: '大井武蔵野', base: '大井武蔵野' },
      { name: '上福岡2・3丁目', base: '上福岡' },
      { name: '亀久保1130〜1257番地', base: '亀久保' },
      { name: '亀久保2・3丁目', base: '亀久保' },
      { name: '亀久保4丁目2〜4番', base: '亀久保' },
      { name: '駒西1〜3丁目', base: '駒西' },
      { name: '駒林元町3・4丁目', base: '駒林元町' },
      { name: '桜ケ丘1〜3丁目', base: '桜ケ丘' },
      { name: '新田1・2丁目', base: '新田' },
      { name: '富士見台', base: '富士見台' },
      { name: '福岡1丁目3番（公務員宿舎）', base: '福岡' },
      { name: '福岡中央1・2丁目', base: '福岡中央' },
      { name: '南台1丁目', base: '南台' },
    ],
  },
  {
    id: 'D',
    nameJa: 'D地域',
    pdf: '2026D',
    enPdf: '2026Darea',
    areas: [
      { name: '大井中央1丁目3〜10番', base: '大井中央' },
      { name: '上福岡4〜6丁目', base: '上福岡' },
      { name: '霞ケ丘1〜3丁目', base: '霞ケ丘' },
      { name: '亀久保1・4丁目（亀久保4丁目2〜4番を除く）', base: '亀久保' },
      { name: '亀久保643〜678番地', base: '亀久保' },
      { name: '鶴ケ舞1〜3丁目', base: '鶴ケ舞' },
      { name: '東久保1丁目', base: '東久保' },
      { name: '苗間字街道西の一部地域（市道より北側）', base: '苗間' },
      { name: '西1・2丁目', base: '西' },
      { name: '福岡武蔵野', base: '福岡武蔵野' },
      { name: 'ふじみ野1〜4丁目', base: 'ふじみ野' },
      { name: '丸山', base: '丸山' },
      { name: '南台2丁目', base: '南台' },
    ],
  },
];

export const pdfUrl = (c) => `${PDF_BASE}/${c.pdf}.pdf`;
export const enPdfUrl = (c) => `${PDF_BASE}/${c.enPdf}.pdf`;
export const pdfFile = (c) => `${c.pdf}.pdf`;
export const enPdfFile = (c) => `${c.enPdf}.pdf`;
