// 富山市の収集日程ソース定義。
//
// 一次ソース: 富山市公式サイトの地区別「ごみ・資源物収集カレンダー」令和8年度版
// (2026-04〜2027-03)。市内 60 地区ごとに Excel (8eNN.xlsx) と PDF (2026_NN.pdf) が
// 公開され、Excel を一次ソースとする。PDF は画像 PDF でテキスト層が無いため
// 機械照合には使わず、目視確認用に fetch で控えを取る。
// 地区ページのファイルパスは地区ごとに異なり構成できない (堀川は 001/005/436、
// 呉羽は 001/011/996) ため、fetch.mjs が地区ページ HTML から href を解決する。
// 地区ページ・町名索引ページの URL は 2026-12-05 の調査時点の一覧ページ
// (ページ番号 1010232) からの実測で固定した。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const HANDLE = 'toyama';
export const PREF = 'toyama';
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度';
export const LG_CODE = '16201';

export const MASTER_URL = 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/index.html';

// 地区ページ (番号順)。fetch.mjs がここから令和8年度の Excel / PDF を辿る。
export const DISTRICT_PAGES = [
  { num: 1, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005414.html' },
  { num: 2, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005420.html' },
  { num: 3, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005415.html' },
  { num: 4, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005416.html' },
  { num: 5, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005417.html' },
  { num: 6, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005418.html' },
  { num: 7, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005419.html' },
  { num: 8, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005421.html' },
  { num: 9, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005422.html' },
  { num: 10, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005423.html' },
  { num: 11, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005424.html' },
  { num: 12, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005425.html' },
  { num: 13, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005426.html' },
  { num: 14, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005427.html' },
  { num: 15, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005428.html' },
  { num: 16, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005429.html' },
  { num: 17, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005430.html' },
  { num: 18, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005431.html' },
  { num: 19, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005432.html' },
  { num: 20, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005433.html' },
  { num: 21, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005434.html' },
  { num: 22, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005435.html' },
  { num: 23, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005436.html' },
  { num: 24, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005437.html' },
  { num: 25, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005438.html' },
  { num: 26, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005439.html' },
  { num: 27, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005440.html' },
  { num: 28, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005441.html' },
  { num: 29, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005442.html' },
  { num: 30, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005443.html' },
  { num: 31, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005444.html' },
  { num: 32, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005445.html' },
  { num: 33, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005446.html' },
  { num: 34, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010235/1005447.html' },
  { num: 35, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010236/1005448.html' },
  { num: 36, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010236/1005449.html' },
  { num: 37, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005450.html' },
  { num: 38, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005451.html' },
  { num: 39, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005452.html' },
  { num: 40, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005453.html' },
  { num: 41, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005454.html' },
  { num: 42, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005455.html' },
  { num: 43, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005456.html' },
  { num: 44, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010237/1005457.html' },
  { num: 45, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010238/1005458.html' },
  { num: 46, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010238/1005459.html' },
  { num: 47, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010238/1005460.html' },
  { num: 48, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010238/1005461.html' },
  { num: 49, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010239/1005462.html' },
  { num: 50, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010240/1005463.html' },
  { num: 51, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005464.html' },
  { num: 52, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005465.html' },
  { num: 53, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005466.html' },
  { num: 54, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1018345.html' },
  { num: 55, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005468.html' },
  { num: 56, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1018348.html' },
  { num: 57, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005470.html' },
  { num: 58, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1005471.html' },
  { num: 59, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1011996.html' },
  { num: 60, url: 'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010234/1018346.html' },
];

// 町名索引「町名からさがす」(50音別 40 ページ)。町名 → 地区番号の対応はここが正典。
export const TOWN_INDEX_PAGES = [
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005472.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005473.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005474.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005475.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005476.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005477.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005478.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005479.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005480.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005481.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005482.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005483.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005484.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005485.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005486.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005487.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005488.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005489.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005490.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005491.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005492.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005493.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005494.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005495.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005496.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005497.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005498.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005499.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005500.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005501.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005502.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005503.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005504.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005505.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005506.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005507.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005508.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005509.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005510.html',
  'https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/1010233/1005511.html',
];
