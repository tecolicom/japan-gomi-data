// 小矢部市: 一次資料 (市公式「令和8年度 ごみ収集カレンダー」PDF 2 本) と、資料から書き起こしたもの。
//
// 収集日そのものは PDF から機械で読む (extract.py)。ここに手で書くのは次だけ。
//   - PDF の sha256 と掲載 URL
//   - 右上の「◯・◯曜日に収集する地区」の枠と、下の土曜日の表の「第N土曜日の地区」の地区名
//     (build で PDF の文字と突き合わせる)
//   - 品目の対応 (分別ガイドブックの「家庭ごみの出し方ルール」の表から)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..', '..');
export const RESEARCH = join(ROOT, 'municipalities', 'toyama', 'oyabe', 'research');
export const OUTDIR = join(ROOT, 'municipalities', 'toyama', 'oyabe');
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 ごみ収集カレンダー';
export const PAGE_URL = 'https://www.city.oyabe.toyama.jp/kurashi/1002145/1002146/1002153/1002155.html';
export const CORRECTION_URL = 'https://www.city.oyabe.toyama.jp/kurashi/1002145/1002146/1002153/1008093.html';
export const LG_CODE = '162094';
const BASE = 'https://www.city.oyabe.toyama.jp/_res/projects/default_project/_page_/001/';

// カレンダー PDF。sha256 は 2026-12-14 に取得したもの (違えば build が止まる)
export const PDFS = {
  moth: {
    file: 'getumoku.pdf', url: `${BASE}002/155/getumoku.pdf`,
    sha256: '8b2669621417cc73aee2107844a836bebf4230931a74dd721a834c781369a5b6',
    days: ['MO', 'TH'], dayJa: '月・木',
    // 右上の枠「月・木曜日に収集する地区」(2 列 × 5 行。行ごとに左から読む)
    districts: ['石動西部', '南谷', '石動中部', '子撫', '石動東部', '宮島', '石動北部', '水島', '石動南部', '薮波'],
  },
  tufr: {
    file: 'kakin.pdf', url: `${BASE}002/155/kakin.pdf`,
    sha256: '0cbaf0d725c7c587ffc44d96da8373fd068ccc8d5906f1ee8c30df37410c2bd9',
    days: ['TU', 'FR'], dayJa: '火・金',
    // 右上の枠「火・金曜日に収集する地区」(2 列 × 4 行。行ごとに左から読む)
    districts: ['埴生', '正得', '荒川', '若林', '松沢', '北蟹谷', '津沢', '東蟹谷'],
  },
};
// 「【お詫びと訂正】12/31可燃ごみの回収について」(2026-12-14 更新) の添付。月・木の PDF と同じものかを build で確かめる
export const CORRECTION_PDF = {
  file: 'getumoku-1008093.pdf', url: `${BASE}008/093/getumoku.pdf`,
  sha256: '2d0dbd902b8c80ede3c34ecbd066b25ad31f72f7a968059a3e811f2b3af439d2',
};

// 下の表「不燃・資源・有害ごみの収集日」の列。2 本の PDF で同じ表が刷ってある
export const SAT_GROUPS = [
  { n: 1, districts: ['石動西部', '石動中部', '石動東部', '石動北部', '石動南部'] },
  { n: 2, districts: ['埴生', '松沢', '若林', '薮波'] },
  { n: 3, districts: ['正得', '荒川', '子撫', '宮島', '水島'] },
  { n: 4, districts: ['南谷', '北蟹谷', '津沢', '東蟹谷'] },
];

// 可燃ごみ = burnable。土曜日の表の日に出すもの (分別ガイドブック 2 ページ「家庭ごみの出し方ルール」):
//   不燃ごみ 金属 = metal / ガラス・その他 = non_burnable
//   資源ごみ プラスチック資源 = plastic / 紙製容器包装・紙パック = paper / 缶 (飲料缶) = beverage_can /
//            びん類 = glass_bottle / ペットボトル = pet_bottle
//   有害ごみ (体温計・スプレー缶・カセットボンベ・蛍光灯・鏡・電池など) = hazardous
export const SAT_CATS = ['metal', 'non_burnable', 'plastic', 'paper', 'beverage_can', 'glass_bottle', 'pet_bottle', 'hazardous'];
export const CAT_ORDER = ['burnable', ...SAT_CATS];

// 同梱の ABR 町字マスター (富山県)。yomi は地区名が町字名とちょうど一致するときだけ付ける
export const ABR_ZIP = join(ROOT, 'data', 'abr', 'mt_town_fullset_pref16.csv.zip');
