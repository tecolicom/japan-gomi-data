// 片品村 ごみ収集日程の一次ソース定義。
//
// 日程の本体は村公式「令和8年度 ゴミ・資源 収集日程表」(r8gominittei.pdf)。
// **複合機でスキャンした画像 PDF** (Creator: RICOH IM C3000 JPN、フォント無し・文字 0)。
// ただし中身は 8 地区 × 3 品目の曜日規則表と、資源収集の日付 12 個だけなので、
// 画像を目視で転記した文字列 (下の STATION_TABLE ほか) を生成の入力にする。
// 転記は 2 回、別々に行った (README「読み取りの 2 系統」)。
//
// 曜日規則を実日付に落とすには、ほかに 2 つの資料が要る。
//
//   1. 祝日   — 内閣府「国民の祝日について」の CSV。日程表の
//               「可燃ゴミの収集日が祝日の場合は収集しませんが、ただし月曜日が祝日の場合は収集します」
//   2. 年末年始 — 日程表は「年末年始の業務については回覧・広報でお知らせします」とだけ書く。
//               広報かたしな 令和8年12月号 (8 ページ)「年末年始のごみの収集日程について」の別表１。
//               こちらはテキスト層のある PDF (pdfplumber で読む。pdftotext は CMap が無いと読めない)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '令和8年度 ゴミ・資源 収集日程表';

export const INDEX_URL = 'https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/index.html';
export const SCHEDULE_PDF = 'https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/files/r8gominittei.pdf';
export const KOHO_INDEX_URL = 'https://www.vill.katashina.gunma.jp/kouhou/index.html';
export const YEAREND_PDF = 'https://www.vill.katashina.gunma.jp/kouhou/files/121212WEBPDF.pdf';
export const YEAREND_PAGE = 8;
export const HOLIDAY_CSV = 'https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv';
// 照合用 (生成には使わない): 令和8年度片品村一般廃棄物処理実施計画。品目ごとの収集頻度の表がある
export const JISSHI_PDF = 'https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/files/r8ippanhaikibutusyorizissikeikaku.pdf';

export const FILES = {
  schedule: 'r8gominittei.pdf',
  yearend: 'koho-2026-12.pdf',
  holiday: 'syukujitsu.csv',
  jisshi: 'jisshi-keikaku-r8.pdf',
};

// 転記した PDF の SHA-256。村が PDF を差し替えたら build を止める
// (画像なので差分を機械で読めない。転記をやり直すまで生成させない)。
export const SCHEDULE_PDF_SHA256 = '24562fb4e5931cdaa7e50000a0afd019f151021e0702ff23b3ab061287a22dc7';

// ── 以下、画像からの転記 (印刷どおり。正規化しない) ──

// 表の上の注意書きのうち、日程に効く行
export const RULE_LINES = [
  '☆可燃ゴミの収集日が祝日の場合は収集しませんが、ただし月曜日が祝日の場合は収集します。',
  '☆カン・その他・ビンの指定日が祝日の場合は収集します。',
];
export const YEAREND_BANNER = '年末年始の業務については回覧・広報でお知らせします。';

// 「ゴミステーション収集日程表」。行政区は印刷の順。
// 印刷の字形: 「摺渕」は ABR と同じ。「栃久保」の栃は印刷では異体字に見えるが、ABR の表記に合わせた。
export const STATION_TABLE = [
  { district: '1区', towns: ['須賀川', '御座入', '菅沼', '築地', '下平'], burnable: '火・金', can: '第1・第3水曜', bin: '第2水曜' },
  { district: '2区', towns: ['摺渕', '幡谷'], burnable: '火・金', can: '第1・第3水曜', bin: '第2水曜' },
  { district: '3区', towns: ['鍛冶屋', '栃久保', '登戸', '山崎', '栗生', '針山'], burnable: '月・火・金', can: '第1・第3水曜', bin: '第2水曜' },
  { district: '4区', towns: ['下小川', '中井', '穴沢', '上小川'], burnable: '月・火・金', can: '第1・第3水曜', bin: '第2水曜' },
  { district: '5区', towns: ['太田', '細工屋', '阿村', '上而', '中里'], burnable: '月・木・金', can: '第2・第4水曜', bin: '第3水曜' },
  { district: '6区', towns: ['新井', '古仲', '伊閑町', '閑野'], burnable: '月・木・※金', can: '第2・第4水曜', bin: '第3水曜' },
  { district: '7区', towns: ['戸倉'], burnable: '月・木・※金', can: '第2・第4水曜', bin: '第3水曜' },
  { district: '8区', towns: ['鎌田'], burnable: '月・木', can: '第2・第4水曜', bin: '第3水曜' },
];
export const STATION_FOOTNOTES = ['※6区、7区の金曜日は7・8・9月のみの収集となります。'];

// 「資源収集日程表」。見出しの規則と、印刷された日付の列の両方を持つ (build で突き合わせる)。
export const RESOURCE_HEADING = '毎月第4土曜日';
export const RESOURCE_DATES = '4/25・5/23・6/27・7/25・8/22・9/26・10/24・11/28・12/26・1/23・2/27・3/27';
// 収集場所 (地区ごと)。日程には使わない。資源は集会所などの拠点に出す (ゴミステーションではない)
export const RESOURCE_PLACES = {
  '1区': ['誠道公民館', '御座入集会所', '菅沼集落センター', '築地集会所', '下平集会所'],
  '2区': ['上摺渕集会所', '下摺渕集会所', '上幡谷住民センター', '幡谷住民センター'],
  '3区': ['鍛冶屋集会所', '栃久保収集棚前', '登戸集会所', '山崎住民センター', '栗生収集棚前', '針山集会所'],
  '4区': ['下小川集会所', '中井集会所', '穴沢集会所', '上小川公民館', '丸沼第一ﾍﾟﾝｼｮﾝ収集棚前'],
  '5区': ['太田集会所', '細工屋集会所', '阿村集会所', '上而集会所', '中里消防ポンプ小屋前'],
  '6区': ['新井消防小屋前', '古仲多目的集会場', '伊閑町集会場', '閑野集会所'],
  '7区': ['戸倉サブセンター'],
  '8区': ['鎌田住民センター前', '給食センター駐車場', '尾瀬大橋収集棚前'],
};

// 表の列 → 正典語彙。
// 「カン・その他」は 1 つの列 (同じ日) だが、日程表は「カンとその他は別々の袋で出してください」、
// 一般廃棄物処理実施計画はカン=資源ごみ・その他=不燃ごみと分けているので、2 語彙にする。
// 資源収集 (第4土曜) は分別表の「資源収集に出せるもの」= ペットボトル・古紙類・紙パック。
export const COLUMN_MAP = {
  burnable: ['burnable'],
  can: ['beverage_can', 'non_burnable'],
  bin: ['glass_bottle'],
  resource: ['pet_bottle', 'paper'],
};

// course YAML の rules 出力順 (決定的に保つため固定)
export const CAT_ORDER = ['burnable', 'non_burnable', 'beverage_can', 'glass_bottle', 'pet_bottle', 'paper'];

// 地区 → course。地区番号をそのまま course にする (下流の識別子。振り直さない)
export const courseOf = (district) => {
  const m = /^([1-8])区$/.exec(district);
  if (!m) throw new Error(`地区名が想定外: "${district}"`);
  return m[1];
};

// 行政区 → ABR 町字。行政区名は ABR の大字 (oaza) か、大字の下の小字 (koaza) と同名。
// 対応は ABR の行を名前で引いて確かめる (build.mjs)。ここでは「どの大字の小字か」だけを持つ。
// 3区〜6区の行政区は、それぞれ大字花咲・東小川・越本・土出の小字と一対一に対応する。
export const KOAZA_PARENT = {
  鍛冶屋: '花咲', 栃久保: '花咲', 登戸: '花咲', 山崎: '花咲', 栗生: '花咲',
  下小川: '東小川', 中井: '東小川', 穴沢: '東小川', 上小川: '東小川',
  太田: '越本', 細工屋: '越本', 阿村: '越本', 上而: '越本', 中里: '越本',
  新井: '土出', 古仲: '土出', 伊閑町: '土出', 閑野: '土出',
};

// 小字の読みの差し替え。群馬県版 ABR の小字のカナは小書き仮名を大きく書く
// (1,939 件中 1 件しか小書きが無い) ので、登戸「ノボツト」・栗生「クリユウ」を直す。
// 根拠: 公式の資料 (村サイト・広報・防災マップ・県の資料) には読みが見つからなかった。
// ABR の表記の傾向からの推定を、リポジトリ管理者 (Kazumasa Utashiro) が 2026-12-12 に
// 「その読みで直す」と判断した。build は ABR の読みと小書き仮名の大小だけが違うことを確かめる。
export const YOMI_FIX = {
  登戸: 'のぼっと',
  栗生: 'くりゅう',
};
