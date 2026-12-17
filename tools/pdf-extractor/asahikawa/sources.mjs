// 旭川市「家庭ごみ分別収集カレンダー」(令和8年度 = 2026年4月〜2027年3月) の一次ソース。
//
// 市公式「家庭ごみ分別収集カレンダー」のページ (p005710) に、地域名 → カレンダーの「パターン」の表 (HTML) と、
// パターンごとの A2 判カレンダー PDF (表 = 4〜9月、裏 = 10〜3月) が貼られている。パターンは 11:
//   燃やせるごみが週 2 回の地区: 1-A 1-B 2-A 2-B 3-A 3-B 4-A 4-B 5
//   燃やせるごみが週 1 回の地区: 6 7
// PDF の文字はすべてアウトライン (chars 0)。日付のマスの塗り色が品目を表すので、色で読む (extract.py)。
//
// 照合用: 「令和8年度月別収集カレンダー」(p005911) の A4 月別 PDF。市街地区の 8 パターン (1-A〜4-B) × 12 か月。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

const BASE = 'https://www.city.asahikawa.hokkaido.jp/kurashi/271/272/273';
export const INDEX_URL = `${BASE}/p005710.html`;
export const MONTHLY_URL = `${BASE}/p005911.html`;
export const A2_URL = (pat, side) => `${BASE}/p005710_d/fil/${pat}_${side}.pdf`;
export const MONTHLY_PDF_URL = (pat, m) => `${BASE}/p005911_d/fil/${pat.replace('-', '').toLowerCase()}_${m}.pdf`;

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 家庭ごみ分別収集カレンダー';
export const PATTERNS = ['1-A', '1-B', '2-A', '2-B', '3-A', '3-B', '4-A', '4-B', '5', '6', '7'];
// 月別 PDF があるパターン (市街地区)
export const MONTHLY_PATTERNS = ['1-A', '1-B', '2-A', '2-B', '3-A', '3-B', '4-A', '4-B'];
// A2 の表と裏に載る月 (月の表は上の段の左から)
export const SIDES = {
  t: ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'],
  b: ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'],
};
export const MONTHS = [...SIDES.t, ...SIDES.b];
export const a2File = (pat, side) => `${pat}_${side}.pdf`;
export const monthlyFile = (pat, m) => `${pat.replace('-', '').toLowerCase()}_${m}.pdf`;

// マスの塗り色 (extract.py の記号) → 正典語彙。
// 色と品目の対応は凡例 (A2 の表の左上「区分 / 収集曜日」) とマスの中の文字 (アウトライン) を目で見て決めた。
//   Y 黄      燃やせるごみ                                  → burnable
//   B 水色    缶・びん・家庭金物・紙パック                    → beverage_can / glass_bottle / metal (紙パックは語彙に入れない)
//   P 桃      プラ製容器包装・ペットボトル                    → plastic / pet_bottle
//   T 茶      紙製容器包装・段ボール (マスの上下 2 枚で塗る)   → paper
//   G 緑      燃やせないごみ (マスの上半分)                   → non_burnable
//   K 灰      乾電池・蛍光管・ガス缶・ライター (マスの下半分)  → hazardous / spray_can
// 記号の後ろの U / L はマスの上半分・下半分だけの塗り。T は上下 2 枚がそろって 1 回、G と K は上下で対になる
// (検査は build の cellCats)。5〜7 のパターンは 1 つのマスに複数の色が並ぶ (同じ日に出す)
export const SYMBOLS = {
  'Y': ['burnable'],
  'B': ['beverage_can', 'glass_bottle', 'metal'],
  'P': ['plastic', 'pet_bottle'],
  'TU+TL': ['paper'],
  'GU+KL': ['non_burnable', 'hazardous', 'spray_can'],
};
export const CAT_ORDER = ['burnable', 'non_burnable', 'hazardous', 'spray_can', 'plastic', 'pet_bottle',
  'beverage_can', 'glass_bottle', 'metal', 'paper'];

// 年末年始: 1-A では 12/30〜1/4 のマスが白い (「休」の印)。休止はマスが白いことから読む (extract は空で返す)。
// 規則と食い違う日を cancelled にしてよいのは、この区間 (前後に 1 日の余裕) の中だけ。外で食い違えば止まる
export const YEAREND = { from: '2026-12-28', to: '2027-01-05' };

// 地域の表 (HTML) のうち、1 つのマスに複数の地域を改行で並べた行 (燃やせるごみが週 1 回の 6・7)。
// マスの文字 (空白をつめたもの) が text と同じであることを build が確かめ、areas に分ける
export const MULTI_ROWS = {
  '6': {
    text: '東鷹栖東各条の一部東鷹栖各条の一部東鷹栖東1線東鷹栖各線（2線11号の一部、3線20号の一部を除く）東山永山町（2丁目から12丁目の一部を除く）東旭川町（忠別、旭正、豊田、桜岡、東桜岡、倉沼、米原、瑞穂）東旭川町（下兵村、上兵村、日ノ出、共栄）の一部永山北の一部',
    areas: [
      '東鷹栖東各条の一部', '東鷹栖各条の一部', '東鷹栖東1線', '東鷹栖各線（2線11号の一部、3線20号の一部を除く）', '東山',
      '永山町（2丁目から12丁目の一部を除く）',
      '東旭川町忠別', '東旭川町旭正', '東旭川町豊田', '東旭川町桜岡', '東旭川町東桜岡', '東旭川町倉沼', '東旭川町米原', '東旭川町瑞穂',
      '東旭川町下兵村の一部', '東旭川町上兵村の一部', '東旭川町日ノ出の一部', '東旭川町共栄の一部',
      '永山北の一部',
    ],
  },
  '7': {
    text: '神居町（上雨紛、雨紛、神華、共栄、豊里、西丘、春志内、神居古潭）江丹別町（春日）神居町富沢の一部西神楽各線（西神楽1線5号・6号の一部、西神楽3線6号の一部、西神楽1線18号の一部、西神楽2線15号から18号の一部、西神楽3線15号の1部を除く）西神楽南',
    areas: [
      '神居町上雨紛', '神居町雨紛', '神居町神華', '神居町共栄', '神居町豊里', '神居町西丘', '神居町春志内', '神居町神居古潭',
      '江丹別町春日', '神居町富沢の一部',
      '西神楽各線（西神楽1線5号・6号の一部、西神楽3線6号の一部、西神楽1線18号の一部、西神楽2線15号から18号の一部、西神楽3線15号の1部を除く）',
      '西神楽南',
    ],
  },
};

// 地域の表 (p005710) に無いが、そのパターンの A2 PDF の上端の「該当地域」欄と、月別カレンダーのページ (p005911) の
// そのパターンの見出しの両方に載っている地域 (2026-12-15 の検証で見つかった収録漏れ)。build が表の行に足す。
// 表のそのパターンに同じ名前が載ったら (市が表を直したら) build が止まるので、ここから消す。
//   春光町の一部: 表では 3-B にだけある。A2 の 2-A と p005911 の 2-A にもある (3-B と境は書かれていない)
//   西神楽3線6号の一部: 表の 2-B に無い。表の 7 の行は「西神楽各線（…西神楽3線6号の一部…を除く）」と 7 から除いている
export const EXTRA_AREAS = [
  {
    name: '春光町の一部', pattern: '2-A',
    note: '市のカレンダーのページの地域の表には無く、パターン2-A の A2 カレンダー PDF の「該当地域」欄と月別カレンダーのページ (p005911) にある',
  },
  {
    name: '西神楽3線6号の一部', pattern: '2-B',
    note: '市のカレンダーのページの地域の表には無く (表のパターン7 は西神楽各線からこの地域を除いている)、パターン2-B の A2 カレンダー PDF の「該当地域」欄と月別カレンダーのページ (p005911) にある',
  },
];

// 読み方を決めたとき (2026-12-15 取得) の A2 PDF の SHA-256。市が差し替えたら build が止まる (色や組版が変わっていないかを見てから更新する)
export const A2_SHA256 = {
  '1-A_t.pdf': '610e5bdb9a682b5f172f3d6aef53b84bd95887f75c3bd66cee747ce223a4a290',
  '1-A_b.pdf': 'a622c72fdf78372c5db3f5825ea21c8309a3514f29c314a1e03bb35cbc2184fd',
  '1-B_t.pdf': 'd0b93888d4c6852f7d403a4b14bb73daad6a43ef92ac93cd537942515b94a271',
  '1-B_b.pdf': '4fb0196459441d81857c228e7bfa323a28fcfde55dacdce5c9a4c62931a80229',
  '2-A_t.pdf': '627a39f4bbacaa030d42aa0d959bca27ee71cae5b26ebcfaab71bdd7fa9e406c',
  '2-A_b.pdf': '36c5bfcee774c5ab64888d0cbef8ef9ec0bb66d2c905ab6383f43c59012317dc',
  '2-B_t.pdf': '4c85d7eda41188f01f29d1544042b9e73bc912c0156e65f356ee6e626c4597b8',
  '2-B_b.pdf': '995d8a0628396a9acac78b68380ebb1d69fddd5a123c201993bc6999cd8dfb5d',
  '3-A_t.pdf': '55f3b2851d1d32302ed51166d4fd4fa905c925b796917079e18b4248565ef8f1',
  '3-A_b.pdf': '7886ce5bb61a3305419197fc607ff8a3588cdd5c0db93141fd5eaf55be397ec5',
  '3-B_t.pdf': '1d26092d0b9b2d3d300b200e1f9e397e7a12997e77e7d7267bdf420be98335e4',
  '3-B_b.pdf': 'f77c746b9e623e324e6b7ba5c24717dbc23588d6165d3004d6a25b9a924850db',
  '4-A_t.pdf': '94bbb987ce588716ff951b1a7291cab325df0b8e16662e5cdf389c0db20e299b',
  '4-A_b.pdf': '22b38ffcf4b5f8a9b498226e28e7fd04bbf3a4587942ec15ac09ac01eab9d09c',
  '4-B_t.pdf': '7be5ea911816a57e1e59d73844aeefc2e35f15fa2f27d0419a785f04ee71b67a',
  '4-B_b.pdf': '04f785247bf030171b6a244a734894dd40914f8c664f3b2c4c6e9ee91638e56a',
  '5_t.pdf': '372a4eb288811df59f92601f7407e5b4ee9ab1938587b8c161c6e87274284f35',
  '5_b.pdf': '0f5b767c5105a4f9e26fe050f5bdde9068bd4ee9ae1c761b688e31dfd3ee9320',
  '6_t.pdf': 'd7d1ac570d5c888f69af80a8ffe4fd9fd42b686176d26a1bfaf0f8cb7555838a',
  '6_b.pdf': 'fcd7dc59eb5d7b8f31a398ac1b8f9064da20fb4fe555d036f79dad4c98aa2fd3',
  '7_t.pdf': '961e9f2c413c882b2754480c76c4480c5964dd6686a84629e0db442d6143741f',
  '7_b.pdf': '57f4aa0451b1ebe36c0b388828d66c7cd7696104a43d43922b7795974d68fcf1',
};
