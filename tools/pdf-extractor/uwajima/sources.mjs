// 宇和島市「ごみ出しカレンダー」令和8年度 の取得先と読み方の定数。
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

// カレンダーは令和8年度 (2026年4月〜2027年3月) の 12 か月
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 ごみ出しカレンダー';
export const LG_CODE = '382035';

export const BASE = 'https://www.city.uwajima.ehime.jp';
// 市公式「家庭ごみの分類と出し方」。4 地区の収集日一覧のページへのリンクがある
export const INDEX_URL = `${BASE}/soshiki/15/gomi-sutekata.html`;
// 地区 (旧市町) ごとの「収集日（ごみ出しカレンダー）一覧」。表に地区名・収集曜日と、カレンダー PDF へのリンク
export const DISTRICTS = [
  { key: 'u', name: '宇和島', url: `${BASE}/soshiki/15/gomi-u-shushubi2026.html`, file: 'gomi-u-shushubi2026.html' },
  { key: 'y', name: '吉田', url: `${BASE}/soshiki/15/gomi-y2026.html`, file: 'gomi-y2026.html' },
  { key: 'm', name: '三間', url: `${BASE}/soshiki/15/gomi-m2026.html`, file: 'gomi-m2026.html' },
  { key: 't', name: '津島', url: `${BASE}/soshiki/15/gomi-t2026.html`, file: 'gomi-t2026.html' },
];

// アイコンの塗り色 (CMYK) → 品目。カレンダーの左の凡例と同じ色
export const ICONS = [
  { cmyk: [0, 0.55, 1, 0], label: '燃', name: '燃えるごみ', cats: ['burnable'] },
  { cmyk: [1, 0.6, 0, 0], label: '不', name: '燃えないごみ', cats: ['non_burnable'] },
  { cmyk: [0.4, 0.9, 0.8, 0.1], label: 'びん・缶', name: 'びん・缶', cats: ['glass_bottle', 'beverage_can'] },
  { cmyk: [0.7, 0.1, 1, 0], label: 'ペット', name: 'ペットボトル', cats: ['pet_bottle'] },
  { cmyk: [0.4, 0.6, 0, 0], label: '紙', name: '古紙類', cats: ['paper'] },
];
export const CAT_ORDER = ['burnable', 'non_burnable', 'glass_bottle', 'beverage_can', 'pet_bottle', 'paper'];

// HTML の表の見出し → 品目 (照合用)
export const HTML_COLUMNS = {
  可燃: ['burnable'], 燃えるごみ: ['burnable'],
  不燃: ['non_burnable'], 燃えないごみ: ['non_burnable'],
  'びん・缶': ['glass_bottle', 'beverage_can'],
  ペットボトル: ['pet_bottle'],
  '燃えないごみ、びん・缶': ['non_burnable', 'glass_bottle', 'beverage_can'],
  古紙類: ['paper'],
};

// 一次ソースどうしが食い違う日。カレンダーのとおりにも HTML のとおりにも決められないので unknown_periods にする。
export const CONFLICTS = [
  {
    pdf: '65710.pdf', // ※伊吹町北通の一部（サントノーレ伊吹弐番館あたりの川沿い）
    from: '2026-09-30', to: '2026-09-30',
    source_url: 'https://www.city.uwajima.ehime.jp/uploaded/attachment/65710.pdf',
    reason: 'カレンダー PDF では 9月30日 (水) に燃えるごみの印が無いが、市の収集日一覧では水曜・土曜が燃えるごみの日。' +
      '同じ日程の他の地区のカレンダー (北宇和島町・長堀など 8 本) は差し替えられて 9月30日に燃えるごみの印が貼られている。' +
      'このカレンダーの対象自治会の欄はその 8 本と同じ 8 自治会 (伊吹町北通の一部の名は無い) で、日程の違いは 9月30日だけ。' +
      '差し替え前の版がリンクに残ったものとみられるが、市に確かめていないのでどちらが正しいか分からない',
  },
];

// 市の収集日一覧 (HTML) がカレンダー PDF と食い違う行。カレンダー (日付入りの正典) のとおり収録し、照合ではこの差を説明つきで数える。
export const KNOWN_HTML_DIFF = [
  {
    area: '三浦西（豊浦・大内・安米）', cats: ['glass_bottle', 'beverage_can'], sameAs: '神田川原',
    reason: '一覧ではびん・缶が「第1・3水曜日」(不燃と同じ日) だが、カレンダー (神田川原・本町追手・宮下と同じ日程) は第2・4・5水曜日。' +
      'カレンダーの対象自治会の欄にも三浦西地区 (豊浦、大内、安米) がある。一覧の書き誤りと見られるが確かめていない',
  },
  {
    area: '三浦西（尾崎）', cats: ['burnable', 'non_burnable', 'glass_bottle', 'beverage_can', 'pet_bottle'],
    dates: ['2026-05-29', '2026-07-31', '2026-10-30', '2027-01-29'],
    reason: '一覧は全品目「第1・3金曜日」だが、カレンダー (65839.pdf) は第5金曜日 (5/29・7/31・10/30・1/29) にも全品目のアイコンがある。' +
      'カレンダーどおりに収録した。どちらが正しいか確かめていない',
  },
];

// 市の収集日一覧 (HTML) に行が無く、カレンダー PDF の「対象自治会」の欄にだけある自治会。その PDF のコースの area に足す。
// 2026-12-15 の独立検証 (PR #48 の検証コメント) が 65720.pdf の欄を画像で読んで見つけた
// (欄: 戎山・栄町港・大福浦・本坂下津・坂下津・笹町・新町・天神町・野川・保田)。PDF の写しは research/ に無い。
export const EXTRA_AREAS = [
  {
    pdf: '65720.pdf', name: '本坂下津',
    note: '市の収集日一覧に行が無く、カレンダー (65720.pdf) の対象自治会の欄にだけある自治会。一覧に無い理由は市に確かめていない',
  },
];

// 一覧の町名と住所 (ABR の町字) で表記の違うもの。読みと町字 ID は ABR の表記で引き、note に書く。
export const ABR_ALIAS = {
  栄町湊: { abr: '栄町港', note: '住所 (ABR) とカレンダーの対象自治会の欄の表記は「栄町港」' },
};
