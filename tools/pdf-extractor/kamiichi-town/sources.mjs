// 上市町 (富山県) ごみ収集日程の一次ソース定義。
//
// 一次ソースは町公式「令和8年度 ごみ収集に関するご案内」(page/7056.html) の PDF 3 本。
//   7746.pdf 収集カレンダー (上半期 4〜9 月)、7747.pdf 同 (下半期 10〜3 月)、7748.pdf ごみの出し方
// カレンダーはどれも文字 (テキスト層) で、暦のマスに「可燃A」「プラC」などの札、休みに「収集なし」、
// 祝日の特別収集に「のみ」が書いてある。下の凡例が、札の記号 (可燃A〜B・不燃A〜C・プラA〜E・資源A〜C) ごとに
// 収集曜日と対象の地区を並べる。凡例の下の欄に、凡例に無い 2 地区 (白萩東部・大岩の浅生と塩谷) の日程がある。
//
// 町のサイトにはクラウドの作業環境から接続できないので、PDF は Kaz さんの手元の Mac から取得して
// municipalities/toyama/kamiichi-town/research/ に置いた (出典・取得日は research/README.md)。
// build はそこを読む。fetch.mjs は町のサイトに届く環境で、配布中の PDF が research/ と同じかを確かめる。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '../../../municipalities/toyama/kamiichi-town/research');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '令和８年度(2026年度）上市町ごみの収集カレンダー';

const BASE = 'https://www.town.kamiichi.toyama.jp';
export const SCHEDULE_URL = `${BASE}/page/7056.html`; // 令和8年度 ごみ収集に関するご案内 (2026-04-08 更新)
export const PDF_URL = (file) => `${BASE}/uploaded/attachment/${file}`;

// sha256 は research/ に置いたときの値。違えば下の書き写し (AREAS・SPECIAL) を読み直す。
export const CALENDARS = [
  { file: '7746.pdf', half: '上半期', months: [4, 5, 6, 7, 8, 9], sha256: 'b069bce1277491ca4d4beee5556dee691db735ff8bd000cc6bf0d81c246eb067' },
  { file: '7747.pdf', half: '下半期', months: [10, 11, 12, 1, 2, 3], sha256: '4081520670a6c346ef978d9fda7eaa5f62f18481d47cbb58c17f6f47446945b3' },
];
export const GUIDE = { file: '7748.pdf', sha256: '6cb86edb9875b9e99bc139b2215366362359aa1a0234cb96fdc720b97ea2a5f1' };

// 札の区分 → 語彙。資源物は 7748.pdf「ごみの出し方」の資源物の品目 (同じ日に出す) を 6 語彙に分けた。
export const KINDS = {
  可燃: { cats: ['burnable'] },
  不燃: { cats: ['non_burnable'] },
  プラ: { cats: ['plastic'] },
  資源: { cats: ['beverage_can', 'spray_can', 'metal', 'glass_bottle', 'pet_bottle', 'paper'] },
};
export const KIND_ORDER = ['可燃', '不燃', 'プラ', '資源'];
export const CAT_ORDER = KIND_ORDER.flatMap((k) => KINDS[k].cats);

// 地区と、その中の町内会・集落など (凡例の書き方のまま)。凡例と凡例の下の欄に出てくるものを全部並べた。
// build は、凡例と欄に出る名前がここに過不足なく収まり、どの area にも可燃・不燃・プラの札が 1 つずつ付くことを確かめる。
//   units が無い地区は、凡例が地区名だけで書く (◇白萩西部 など)。area は「白萩西部地区」1 つ。
//   parts は凡例が班で分けるもの。[班の書き方, 残りの書き方]。
//     凡例は片方を「北島8・9班」、もう片方を「※北島」+「※北島は8・9班を除く」のように書く。
//     北島だけは、残りを「北島1〜7班」とも書く (プラB)。1〜9 班で全部と読んだ (町に未確認、meta.yaml に注記)。
export const DISTRICTS = [
  { name: '上市', units: ['東町', '神明町', '上中町', '錦町', '西中町', '新町', '熊野町', '南町', '森元町', '石浦町', '旭町', '松和町', '幸町', '栄町', '天神町1区', '天神町2区', '天神町3区', '西町', '鍵町', '柳町'] },
  {
    name: '音杉',
    units: ['北島', '湯上野', '上法音寺', '三日市', '横法音寺', '正印', '正印新', '川原田', '四葉台', '法音寺', '大坪', '稗田', '稗田定住促進住宅', '横法音寺定住促進住宅'],
    parts: {
      北島: { part: '8・9班', rest: '8・9班を除く', restAlias: '1〜7班' },
      湯上野: { part: '9班', rest: '9班を除く' },
      横法音寺: { part: '3〜7班', rest: '3〜7班を除く' },
    },
  },
  { name: '南加積', units: ['広野', '野島', '片地', '永代', '田島野', '斉神新', '広市新', '野開発', '広野新', '郷柿沢', '柿沢新', '三杉町', '砂林開', '松原野', '眼目'] },
  { name: '山加積', units: ['黒川'] },
  { name: '白萩西部' },
  { name: '白萩南部' },
  { name: '白萩東部', units: ['中村', '折戸'] },
  { name: '相ノ木' },
  {
    name: '宮川',
    units: ['若杉', '若杉新', '江又', '中小泉', '荒田', '森尻', '石仏', '大永田', '竹鼻', '東江上', '中江上', '江上', '宮川町営住宅', '剱町'],
    parts: { 若杉: { part: '1班', rest: '1班を除く' } },
  },
  { name: '柿沢' },
  { name: '大岩', units: ['大岩', '大松', '大松新', '浅生', '塩谷'] },
  { name: '弓庄' },
];

// 凡例のどの枠にも資源の札が無い area。凡例の資源A〜C の枠に湯上野が出てこない (9 班もそれ以外も)。
// 推測で埋めず、資源物の規則を載せない (コースの注記に書く)。build は、資源の札の無い area がこれだけであることを確かめる。
export const NO_SHIGEN = ['湯上野（9班）', '湯上野（9班を除く）'];

// 凡例の下の欄 (白萩東部・大岩の浅生と塩谷)。全区分を同じ日に収集する。build は欄の文字がこの形であることを確かめる。
export const SPECIAL = [
// text は欄の「収集日程」の字 (空白を除く)。規則は build がこの字から読む。
  { course: 'shirahagi-tobu', district: '白萩東部', units: ['中村', '折戸'], text: '毎月第２・４金曜日' },
  { course: 'oiwa-aso-shioya', district: '大岩', units: ['浅生', '塩谷'], text: '毎週金曜日' },
];
