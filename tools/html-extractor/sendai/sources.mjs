// 仙台市 ごみ収集曜日の一次ソース定義。
//
// 日程の本体は市公式「収集曜日一覧」の区別ページ (HTML の表、5 区)。住所ごとに
//   家庭ごみ (週 2 回) / プラスチック資源 (週 1 回) / 缶・びん・ペットボトル・廃乾電池類 (週 1 回) / 紙類 (月 2 回・第n)
// の曜日が書いてある。同じ内容の区別 PDF「生活ごみ収集曜日一覧」(令和7年7月1日) は別の組版で、verify の照合相手にする。
// 祝休日も収集する (各品目の「出し方」ページ)。年末年始は別のお知らせページで、品目・曜日ごとに
// 年末最後と年始最初の収集日が載る。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

// 収集曜日一覧に期限は無い (PDF は令和7年7月1日版、HTML は 2026-09-25 更新)。
// 年末年始のお知らせ (2026-12〜2027-01) を含む令和8年度として展開する (meta.yaml)。市には確認していない。
// 利用者にもそれが分かるよう、全コースの規則の note に TERM_NOTE を付ける。
export const PERIOD = '2026-04--2027-03';
export const TERM_NOTE = '収録期間は市に未確認 (収集曜日一覧に期限の記載が無く、令和8年度として展開した)';
export const EDITION_JA = '仙台市 収集曜日一覧 (区別ページ、2026-09-25 更新)';

const BASE = 'https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi';
export const INDEX_URL = `${BASE}/yobi/ichiran.html`;
// 区 → [HTML の頁, PDF]
export const WARDS = [
  { ward: '青葉区', html: 'ichiran-a.html', pdf: '01_aoba.pdf' },
  { ward: '宮城野区', html: 'ichiran-m.html', pdf: '02_miyagino.pdf' },
  { ward: '若林区', html: 'ichiran-w.html', pdf: '03_wakabayashi.pdf' },
  { ward: '太白区', html: 'ichiran-t.html', pdf: '04_taihaku.pdf' },
  { ward: '泉区', html: 'ichiran-i.html', pdf: '05_izumi.pdf' },
];
export const wardHtmlUrl = (w) => `${BASE}/yobi/${w.html}`;
export const wardPdfUrl = (w) => `${BASE}/yobi/documents/${w.pdf}`;
export const YEAREND_URL = `${BASE}/oshirase/nenmatu.html`;
export const RULE_PAGES = [
  // 品目ごとの「出し方」。「祝休日も収集します。」の文言を build で確かめる
  { file: 'kategomi.html', url: `${BASE}/wakekata/kategomi.html` },
  { file: 'yoki.html', url: `${BASE}/wakekata/yoki.html` },
  { file: 'dashikata.html', url: `${BASE}/wakekata/dashikata.html` },
  { file: 'kamirui.html', url: 'https://www.city.sendai.jp/shigenkasuishin/kurashi/machi/genryo/gomi/wakekata/kamirui.html' },
];
export const HOLIDAY_LINE = '祝休日も収集します';

// 一覧の列 → 正典語彙
//   家庭ごみ → burnable (割れ物・せともの・小型家電なども同じ袋。燃やせないごみの別収集は無い)
//   プラスチック資源 → plastic
//   缶・びん・ペットボトル・廃乾電池類 → beverage_can / glass_bottle / pet_bottle / metal (金属製品) / hazardous (電池・蛍光管・水銀体温計)
//   紙類 → paper
export const COLUMNS = [
  { head: '家庭', section: '家庭ごみの収集', cats: ['burnable'] },
  { head: 'プラ', section: 'プラスチック資源の収集', cats: ['plastic'] },
  { head: '缶・びん', section: '缶・びん・ペットボトル、廃乾電池類の収集', cats: ['beverage_can', 'glass_bottle', 'pet_bottle', 'metal', 'hazardous'] },
  { head: '紙類', section: '紙類の収集', cats: ['paper'] },
];
export const CAT_ORDER = COLUMNS.flatMap((c) => c.cats);

// 年末年始のお知らせの特記。文言が変わったら build が止まる
export const YEAREND_SPECIAL = {
  text: '「紙類」収集曜日が毎月1・3回目の金曜日地区（※）は、1月1日（金曜日）の代わりに1月29日（金曜日）に収集します。',
  key: 'nth:FR:1,3',
  cancel: '2027-01-01',
  add: '2027-01-29',
};

// 区別 PDF (令和7年7月1日) と HTML (2026-09-25 更新) の食い違いのうち、日程が違うもの。
// HTML を一次ソースにし、PDF との違いを area の note に書く (公開カレンダーにも出る)。verify はこの違いだけを許す。
export const PDF_DIFFS = [
  {
    ward: '太白区', address: '茂庭1～2丁目', pdfAddress: '茂庭1丁目,2丁目', category: 'plastic', html: 'weekly:FR', pdf: 'weekly:TU',
    note: 'プラスチック資源の曜日が、収集曜日一覧の HTML (2026-09-25 更新) では金曜、区別 PDF (令和7年7月1日) では火曜。HTML に従い、収録期間の全体 (2026-04〜) を金曜にした。どちらが正しいか、2026-09-24 以前も金曜だったかは市に確認していない (集積所のステッカーで確かめてください)',
  },
];
