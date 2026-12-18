// 舟橋村 (富山県) ごみ収集日程の一次ソース定義。
//
// 一次ソースは村公式「ごみ・犬の登録・し尿・衛生施設」(living_guide_new/05.html) にある
// 「令和8年度 家庭ごみ・資源ごみの収集日」(garbage-calendar20260415.pdf)。A3 1 枚で、村全体で 1 つの日程。
// PDF は画像 (JPEG 1 枚) だけで文字の層が無いので、暦は色で読み (calendar.py)、凡例はここに書き写した。
//
// 村のサイトにはクラウドの作業環境から接続できないので、PDF は Kaz さんの手元の Mac から取得して
// municipalities/toyama/funahashi-vill/research/ に置いた (出典・取得日は research/README.md)。
// build はそこを読む。fetch.mjs は村のサイトに届く環境で、配布中の PDF が research/ と同じかを確かめる。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '../../../municipalities/toyama/funahashi-vill/research');

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 家庭ごみ・資源ごみの収集日';

const BASE = 'https://www.vill.funahashi.toyama.jp/living_guide_new';
export const SCHEDULE_URL = `${BASE}/05.html`; // ごみ・犬の登録・し尿・衛生施設 (更新日の記載なし)
export const CALENDAR = {
  file: 'garbage-calendar20260415.pdf',
  url: `${BASE}/file/garbage-calendar20260415.pdf`,
  // research/ に置いたときの値。違えば下の凡例の書き写しを読み直してから更新する
  sha256: '42c56e5e45dae20e6182480eea51f0efda7e230a223f243a4eaf5dea5a7db31c',
};

// 凡例 (暦の下の 2 つの欄) の書き写し。画像なので目で読んだ (2026-12-14)。
//   各地区ごみステーションで収集するもの:
//     燃やせるごみ (可燃) 毎週 月・水・金曜日 / プラスチック資源 (プラ) 毎週 火曜日 / 燃やせないごみ (不燃) 第1・第3 木曜日
//   各地区分別収集集積所で収集するもの:
//     びん・缶 (びん・缶) 第2・第4 木曜日 /
//     ペットボトル・紙製容器包装 (ペットボトルのみ) 第2 木曜日・(ペット・紙容器) 第4 木曜日 /
//     古紙類 (古紙類) 奇数月の第3 木曜日
// kind は暦のマスの札 (calendar.py が色で読む区別)。
export const LEGEND = [
  { kind: 'kanen', label: '燃やせるごみ', cats: ['burnable'], rule: { pattern: 'weekly', days: ['MO', 'WE', 'FR'] } },
  { kind: 'pura', label: 'プラスチック資源', cats: ['plastic'], rule: { pattern: 'weekly', days: ['TU'] } },
  { kind: 'funen', label: '燃やせないごみ', cats: ['non_burnable'], rule: { pattern: 'monthly_nth', days: ['TH'], occurrences: [1, 3] } },
  { kind: 'bin', label: 'びん・缶', cats: ['glass_bottle', 'beverage_can'], rule: { pattern: 'monthly_nth', days: ['TH'], occurrences: [2, 4] } },
  { kind: 'bin', label: 'ペットボトル', cats: ['pet_bottle'], rule: { pattern: 'monthly_nth', days: ['TH'], occurrences: [2, 4] } },
  { kind: 'kami', label: '紙製容器包装', cats: ['paper'], rule: { pattern: 'monthly_nth', days: ['TH'], occurrences: [4] } },
  { kind: 'koshi', label: '古紙類', cats: ['paper'], rule: { pattern: 'odd_month_nth', days: ['TH'], occurrences: [3] } },
];

// 暦のマスの札 → 正典 category。
//   bin  = 青い札「びん・缶 ペット」(第2木) と「びん・缶 ペット紙容器」(第4木) の両方
//   kami = 青い札のうち太い黒枠のもの (第4木。「ペット紙容器」)
//   koshi = 不燃の札の下半分の灰色の札「古紙類」
//   sentei = 可燃の札の下の「剪定枝」(凡例に無い。正典語彙に無いので category にしない)
export const MARK_CATS = {
  kanen: ['burnable'],
  pura: ['plastic'],
  funen: ['non_burnable'],
  bin: ['glass_bottle', 'beverage_can', 'pet_bottle'],
  kami: ['paper'],
  koshi: ['paper'],
  sentei: [],
};

export const CAT_ORDER = ['burnable', 'plastic', 'non_burnable', 'glass_bottle', 'beverage_can', 'pet_bottle', 'paper'];

// 規則の note (下流に表示されるとは限らない。詳細は meta.yaml)
export const RULE_NOTE = {
  burnable: '第2・第4月曜日は剪定枝も出せる (暦の可燃の札に「剪定枝」とある日。凡例には無い)',
  pet_bottle: '第2木曜日はペットボトルのみ、第4木曜日はペットボトルと紙製容器包装 (凡例)',
  paper_kami: '紙製容器包装 (凡例「ペットボトル・紙製容器包装」の第4木曜日)',
  paper_koshi: '古紙類 (凡例「奇数月の第3木曜日」)',
};
