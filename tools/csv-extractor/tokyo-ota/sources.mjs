// 大田区の収集日程ソース定義。
//
// 一次ソース: 東京都オープンデータカタログ「資源・ごみ収集曜日、清掃事業所管轄一覧」
//   (dataset t131113d0000000024, XLSX, CC BY 4.0)。シート名は「R07全域」で令和7年度版だが、
//   曜日ルールの現行性は令和8年度の照合ソースで裏付ける。
// 照合ソース (verify.mjs):
//   A. 年末年始ページ (区公式、令和8年度) の住所別一覧 HTML 表 2 本。
//      年末最終日・年始開始日を日付レベルで突合する。
//   B. 不燃ごみ収集日一覧 XLS (都 OD、令和8年度、実日付)。
//      「第n曜日」の数え方と一覧自体の誤記 (年の誤記 19 日) を確かめる。
//   C. 令和8年度 事務所別「プラ・資源・ごみ収集曜日一覧」PDF 3 本 (大森/調布/蒲田)。
//      全 87 行の全曜日 (可燃の 2 曜日を含む) を突合する。縦方向に結合した
//      セルは同じ値のトークンが 1 つしか現れないので、連続重複を畳んだ
//      トークン列の一致で判定する。
//   shuushuuyoubi.pdf は fetch で控えを取るだけで機械照合には使わない
//   (表抽出で行の割り当てがずれる行があるため)。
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

// コース番号の固定表 (playbook: metadata.course は下流の識別子で振り直さない)。
// キーは日程シグネチャ (res=資源の日 / bur=可燃 / pla=プラ / fun=不燃の回と曜日)。
// 2026-04--2027-03 の収録時の割り当てを固定したもの。来年度に新しい日程が
// 現れたら、既存の番号を変えずに新しい番号を末尾へ足すこと (build が未登録の
// シグネチャで throw する)。
export const COURSE_IDS = {
  'res=SA;bur=MO.TH;pla=WE;fun=2.4FR': '1',
  'res=WE;bur=MO.TH;pla=SA;fun=1.3TU': '2',
  'res=FR;bur=WE.SA;pla=TU;fun=2.4TH': '3',
  'res=FR;bur=WE.SA;pla=TU;fun=1.3TH': '4',
  'res=TH;bur=TU.FR;pla=MO;fun=2.4WE': '5',
  'res=TH;bur=TU.FR;pla=MO;fun=1.3SA': '6',
  'res=TH;bur=TU.FR;pla=MO;fun=2.4SA': '7',
  'res=TH;bur=TU.FR;pla=MO;fun=1.3WE': '8',
  'res=TU;bur=WE.SA;pla=FR;fun=2.4MO': '9',
  'res=TU;bur=WE.SA;pla=FR;fun=1.3MO': '10',
  'res=SA;bur=MO.TH;pla=WE;fun=1.3FR': '11',
  'res=WE;bur=MO.TH;pla=SA;fun=2.4TU': '12',
  'res=MO;bur=TU.FR;pla=TH;fun=1.3SA': '13',
  'res=MO;bur=TU.FR;pla=TH;fun=2.4SA': '14',
  'res=MO;bur=TU.FR;pla=TH;fun=2.4WE': '15',
  'res=WE;bur=TU.FR;pla=TH;fun=2.4MO': '16',
  'res=TU;bur=WE.SA;pla=FR;fun=2.4TH': '17',
};
