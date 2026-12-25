// 滑川市 (富山県) ごみ収集日程の一次ソース定義。
//
// 一次ソースは市公式「地区別ごみ収集カレンダー」の令和8年度 PDF 9 本 (地区ごとに 1 本)。
// 各 PDF は 1 ページで、見出しの収集区分表・地区名・町内会の一覧・欄外の案内は文字 (テキスト層)、
// 12 か月の暦だけが 1 枚の画像になっている。暦のマスには色付きの札 (可燃=桃・不燃=灰・資源1=水色・資源2=黄)
// があり、休みの日は札の代わりに赤い字で「収集しません」、月の下に赤い字の注記 (※…) がある。
//
// 生成の入力は 3 つ:
//   1. 見出しの収集区分表 (テキスト層): 可燃「毎週 月・木」、不燃・資源1・資源2「毎月 第n X」
//   2. 暦の画像 (calendar.py が色で読む): 日ごとの札と「収集しません」の印
//   3. 月の下の赤い注記 (画像の中の字。目で読んで下の NOTES に書き写した)
// 規則 (1) を実日付に展開したものから、注記 (3) の日を除くと、暦 (2) と全日一致する (build で検査)。
//
// 市のサイトにはクラウドの作業環境から接続できないので、PDF は Kaz さんの手元の Mac から取得して
// municipalities/toyama/namerikawa/research/ に置いた (出典・取得日は research/README.md)。
// build はそこを読む。fetch.mjs は市のサイトに届く環境で、配布中の PDF が research/ と同じかを確かめる。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '../../../municipalities/toyama/namerikawa/research');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '令和８年度 ごみ収集カレンダー';

const BASE = 'https://www.city.namerikawa.toyama.jp';
export const SCHEDULE_URL = `${BASE}/gomi_search/8232.html`; // 地区別ごみ収集カレンダー (2026-02-18 更新)
export const CHIKU_URL = `${BASE}/gomi_search/8230.html`;    // 滑川市の地区について (地区と自治会・町内会の対応表)
export const PDF_URL = (file) => `${BASE}/material/files/group/10/${file}`;

// course はファイル名の地区の部分 (市自身の命名)。name は PDF の地区名 (縦書きの大きい字)。
// sha256 は research/ に置いたときの値。違えば NOTES の書き写しをやり直す。
export const DISTRICTS = [
  { course: 'higashi', name: '滑川東地区', file: '2026_higashi.pdf', sha256: '117a749bd0b7964ef151be662f31a503caf8e6389c14c9ee1dc472b9158ba41d' },
  { course: 'nishi', name: '滑川西地区', file: '2026_nishi.pdf', sha256: '06b803b8c6f2e58b7e4cab1f41445af4c5ab4d5c7980cdaf5105f243be245873' },
  { course: 'hama', name: '浜加積地区', file: '2026_hama.pdf', sha256: 'ff5617315e7fdbbf012cfa0342185fdf207bcc7553431836c64f5dba914676d3' },
  { course: 'hayatsuki', name: '早月加積地区', file: '2026_hayatsuki.pdf', sha256: 'e26ed9768bf6157d8783d5f3dd80667382dd93bbd96a3dff1ec7b24ca2f223af' },
  { course: 'kita', name: '北加積地区', file: '2026_kita.pdf', sha256: '8924743317bed25ba7d03c5c3f1ec472e53ae3a55370baaf07cf21f39fb24e82' },
  { course: 'higashikadumi', name: '東加積地区', file: '2026_higashikadumi.pdf', sha256: '286c81a0122f785771429215e64cebb581bb9a1628d7447ae5ee8549a6706057' },
  { course: 'naka', name: '中加積地区', file: '2026_naka.pdf', sha256: '42ba02ce1519b00dc948f02ff1a70e10c1e0b8345d1c0933a358706b63139be5' },
  { course: 'nishikadumi', name: '西加積地区', file: '2026_nishikadumi.pdf', sha256: 'f470578ef585f4072678eaa78bf69c94a109c50dfdcdcc6259077272b807ec58' },
  { course: 'yama', name: '山加積地区', file: '2026_yama.pdf', sha256: 'cb6528a6858831017f79c4bea4fbbc2566248db1867854f922864f3eb20a0ebb' },
];
export const CHIKU_HTML = { file: '8230.html', sha256: '34a3bbf9829c21b8a0d27ebc21d2d5fcf7090ba9350c854d3d2d6d2bb90169ab' };

// 月の下の赤い注記。画像の中の字なので、2026-12-14 に 200% に拡大した画像を目で読んで書き写した。
// month は注記が付いている月 (4 月 = 4)。文字は見たまま (「資源1」と「資源ごみ1」の違いも印刷のとおり)。
// build は、ここから読んだ休みの日が、暦の「収集しません」の印とすべて一致することを確かめる。
export const NOTES = {
  higashi: [
    { month: 5, text: '※ 5月4日の資源1、5日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の可燃ごみは休みます。' },
  ],
  nishi: [
    { month: 5, text: '※ 5月4日の可燃ごみは休みます。' },
    { month: 12, text: '※ 12月31日の可燃ごみは休みます。' },
  ],
  hama: [
    { month: 5, text: '※ 5月5日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の可燃ごみは休みます。' },
  ],
  hayatsuki: [
    { month: 5, text: '※ 5月5日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の可燃ごみは休みます。' },
  ],
  kita: [
    { month: 5, text: '※ 5月4日の可燃ごみ、5日の資源1は休みます。' },
    { month: 12, text: '※ 12月31日の可燃ごみは休みます。' },
  ],
  higashikadumi: [
    { month: 5, text: '※ 5月4日の可燃ごみは休みます。' },
    { month: 12, text: '※ 12月31日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の資源ごみ1は休みます。' },
  ],
  naka: [
    { month: 5, text: '※ 5月5日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の可燃ごみは休みます。' },
  ],
  nishikadumi: [
    { month: 5, text: '※ 5月4日の可燃ごみは休みます。' },
    { month: 12, text: '※ 12月31日の可燃ごみは休みます。' },
  ],
  yama: [
    { month: 5, text: '※ 5月4日の可燃ごみは休みます。' },
    { month: 12, text: '※ 12月31日の可燃ごみは休みます。' },
    { month: 1, text: '※ 1月1日の資源ごみ1は休みます。' },
  ],
};

// 暦の札 (calendar.py の色の名前) と、見出しの収集区分表の表記
export const KINDS = {
  burnable: { ja: '可燃' },      // 燃やせるごみ (可燃ごみ)
  non_burnable: { ja: '不燃' },  // 燃やせないごみ (不燃ごみ)
  resource1: { ja: '資源1' },    // 資源ごみ (容器包装): 缶、びん、ペットボトル、紙パック、段ボール、紙製容器包装、プラスチック資源
  resource2: { ja: '資源2' },    // 資源ごみ (新聞類): 新聞・チラシ、雑誌・雑がみ、古布
};

// 収集区分 → 正典語彙 (語彙は足さない。taxonomy.yaml と合わせる)
export const VOCAB = {
  burnable: ['burnable'],
  non_burnable: ['non_burnable'],
  resource1: ['beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper'],
  resource2: ['paper_cloth'],
};
export const CAT_ORDER = ['burnable', 'non_burnable', 'beverage_can', 'glass_bottle', 'pet_bottle', 'plastic', 'paper', 'paper_cloth'];

// PDF の町内会の名前が、地区の対応表 (8230.html) と違うもの。build と verify で同じ表を使う。
// 違いはこの 3 つだけで、ほかは一字一句同じ (build で検査)。
export const TOWN_DIFF = {
  // 対応表では滑川東地区の町内会。ごみの収集は西加積地区のカレンダーに「駅前団地（滑川東地区）」として載る
  moved: [{ town: '駅前団地', chiku: '滑川東地区', course: 'nishikadumi', pdfLabel: '駅前団地︵滑川東地区︶' }],
  // 表記の違い (PDF ← 対応表)。area の name は PDF (ごみカレンダー) の表記にする
  spelling: [
    { pdf: 'デイズイン上梅沢', chiku: 'ディズイン上梅沢' },
    { pdf: '泉ヶ丘', chiku: '泉ケ丘' },
  ],
};

// 見本: 暦の画像を目で読んだもの (2026-12-14、各地区 1 か月、200% に拡大して読んだ)。
// verify が、生成した YAML の展開と比べる (calendar.py の色の読み取りと独立)。
// 値は日 → 札の表記。'x' は「収集しません」。札の無い日は書かない。
export const PDF_SAMPLES = [
  { course: 'yama', month: '2026-05', days: { 1: '資源1', 4: 'x', 7: '可燃', 11: '可燃', 13: '不燃', 14: '可燃', 15: '資源1', 18: '可燃', 21: '可燃', 25: '可燃', 27: '資源2', 28: '可燃' } },
  { course: 'hama', month: '2026-06', days: { 2: '可燃', 3: '資源2', 5: '可燃', 9: '可燃', 11: '資源1', 12: '可燃', 16: '可燃', 17: '不燃', 19: '可燃', 23: '可燃', 25: '資源1', 26: '可燃', 30: '可燃' } },
  { course: 'nishi', month: '2026-07', days: { 1: '資源2', 2: '可燃', 6: '可燃', 9: '可燃', 13: '可燃', 14: '資源1', 15: '不燃', 16: '可燃', 20: '可燃', 23: '可燃', 27: '可燃', 28: '資源1', 30: '可燃' } },
  { course: 'higashi', month: '2026-08', days: { 3: '資源1', 4: '可燃', 7: '可燃', 11: '可燃', 12: '不燃', 14: '可燃', 17: '資源1', 18: '可燃', 21: '可燃', 25: '可燃', 26: '資源2', 28: '可燃' } },
  { course: 'naka', month: '2026-10', days: { 2: '可燃', 6: '可燃', 7: '不燃', 9: '可燃', 12: '資源1', 13: '可燃', 16: '可燃', 20: '可燃', 21: '資源2', 23: '可燃', 26: '資源1', 27: '可燃', 30: '可燃' } },
  { course: 'kita', month: '2026-12', days: { 1: '資源1', 3: '可燃', 7: '可燃', 9: '資源2', 10: '可燃', 14: '可燃', 15: '資源1', 17: '可燃', 21: '可燃', 23: '不燃', 24: '可燃', 28: '可燃', 31: 'x' } },
  { course: 'hayatsuki', month: '2027-01', days: { 1: 'x', 5: '可燃', 7: '資源1', 8: '可燃', 12: '可燃', 13: '資源2', 15: '可燃', 19: '可燃', 21: '資源1', 22: '可燃', 26: '可燃', 27: '不燃', 29: '可燃' } },
  { course: 'higashikadumi', month: '2027-02', days: { 1: '可燃', 4: '可燃', 5: '資源1', 8: '可燃', 10: '資源2', 11: '可燃', 15: '可燃', 18: '可燃', 19: '資源1', 22: '可燃', 24: '不燃', 25: '可燃' } },
  { course: 'nishikadumi', month: '2027-03', days: { 1: '可燃', 3: '不燃', 4: '可燃', 8: '可燃', 11: '可燃', 12: '資源1', 15: '可燃', 17: '資源2', 18: '可燃', 22: '可燃', 25: '可燃', 26: '資源1', 29: '可燃' } },
];
