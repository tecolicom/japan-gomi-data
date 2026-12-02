// 越谷市「ごみ収集カレンダー」(令和8年度 = 2026年4月〜2027年3月) の一次ソース。
//
// 市は地区別 (第1〜第10地区) に 1 本ずつ PDF を貼っている。カレンダー部分は文字が
// アウトライン化されていて日番号も品目名も読めないが、品目ごとのセルの塗りがベクタの
// 矩形として残っている。読むのは「どの日のセルにどの色が塗られているか」だけ。
//
// 地区割 (町丁字 → 地区番号) は同じページの HTML 表「収集地区割り表」。
// 照合用に「音声対応版ごみ収集カレンダー」(当月 1 か月分だけを置き換えて公開する HTML) を使う。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.koshigaya.saitama.jp/kurashi_shisei/kurashi/gomi_recycle/gomicalendar';

// 地区別 PDF の一覧と地区割り表を兼ねるページ
export const INDEX_URL = `${BASE}/gomishuushuukarenda.html`;
export const INDEX_FILE = 'index.html';

export const PDF_URL = (d) => `${BASE}/files/R8-${String(d).padStart(2, '0')}.pdf`;
export const PDF_FILE = (d) => `R8-${String(d).padStart(2, '0')}.pdf`;

// 音声対応版 (照合用)。当月分しか置かれていない
export const ONSEI_INDEX_URL = `${BASE}/onsei_calendar/index.html`;
export const ONSEI_URL = (ym, d) => `${BASE}/onsei_calendar/${ym}chiku${String(d).padStart(2, '0')}.html`;
export const ONSEI_FILE = (ym, d) => `onsei-${ym}-chiku${String(d).padStart(2, '0')}.html`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度版';

export const DISTRICTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// PDF のページ番号 (1 起点) → 年月。4〜15 ページが 2026年4月〜2027年3月。
// 3 ページ目にも凡例と並んで 2026年3月のカレンダーがあるが、収録期間外なので読まない。
export const MONTH_PAGES = Array.from({ length: 12 }, (_, i) => {
  const m = ((3 + i) % 12) + 1;
  return { page: 4 + i, year: i < 9 ? 2026 : 2027, month: m };
});
