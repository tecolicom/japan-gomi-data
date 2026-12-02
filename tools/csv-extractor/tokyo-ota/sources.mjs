// 大田区の収集日程ソース定義。
//
// 一次ソース: 東京都オープンデータカタログ「資源・ごみ収集曜日、清掃事業所管轄一覧」
//   (dataset t131113d0000000024, XLSX, CC BY 4.0)。シート名は「R07全域」で令和7年度版だが、
//   曜日ルールの現行性は令和8年度の事務所別カレンダー PDF と不燃ごみ実日付一覧で裏付ける。
// 照合ソース:
//   - 大田区公式 PDF「資源・ごみ収集曜日、清掃事務所管轄地区一覧」(shuushuuyoubi.pdf、
//     令和7年1月作成)。一次ソースと同じ表を別組版で持つ → 全行突合に使う。
//   - 令和8年度 事務所別カレンダー PDF 3 本 (大森/調布/蒲田)。曜日ルール + 不燃の月別実日付。
//   - 不燃ごみ収集日一覧 XLS (令和8年度、実日付)。年の誤記が 13 件ある (meta.yaml に記録)。
//     区サイトの収集曜日ページ HTML にも同じ一覧が誤記なしで載る。
//   - 年末年始ページ (令和8年度): 12/31〜1/3 全収集休止を明記。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const HANDLE = 'tokyo-ota';
export const PREF = 'tokyo';
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度';
export const LG_CODE = '131113';

export const XLSX_URL =
  'https://www.opendata.metro.tokyo.lg.jp/ootaku/131113_shigengomiyoubi.xlsx';
export const FUNEN_XLS_URL =
  'https://www.opendata.metro.tokyo.lg.jp/ota/131113_funensyuusyuubi.xls';
export const INDEX_URL =
  'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/gomishigen.html';
export const PDF_URL =
  'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/gomishigen.files/shuushuuyoubi.pdf';
export const FUNEN_PAGE_URL =
  'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/funen.html';
export const NENMATSU_URL =
  'https://www.city.ota.tokyo.jp/oshirase/mokutekibetsu/gomi/nennmatunennsi.html';
export const SHIGEN_URL =
  'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/shigen.html';

// 令和8年度 事務所別カレンダー PDF (不燃ごみのページからリンクされる)
export const OFFICE_PDFS = [
  { office: '大森', file: 'office-omori.pdf', url: 'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/funen.files/08funennoomori.pdf' },
  { office: '調布', file: 'office-chofu.pdf', url: 'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/funen.files/08funenncyofu.pdf' },
  { office: '蒲田', file: 'office-kamata.pdf', url: 'https://www.city.ota.tokyo.jp/seikatsu/gomi/shigentogomi/funen.files/08fuhennkamata.pdf' },
];

// 年末年始休止 (令和8年度年末年始ページ: 「12月31日(木曜日)から1月3日(日曜日)まで、
// すべての収集を休みます」)。12/29・12/30 は通常収集。
export const CANCELLED = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
export const CANCELLED_NOTE = '年末年始休止';

// rules の並び順 (台東の先例に倣う)
export const CAT_ORDER = [
  'burnable', 'non_burnable', 'paper', 'glass_bottle', 'beverage_can',
  'pet_bottle', 'spray_can', 'plastic',
];
