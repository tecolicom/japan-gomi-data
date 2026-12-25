// 黒部市「令和８年度 家庭ごみ・資源物の収集カレンダー」(地区別 PDF 15 本) の一次ソース。
//
// 市は 15 地区それぞれに A3 縦 1 ページの PDF を貼っている (掲載ページの更新 2026-03-02)。
// 1 枚に 2 つの表現がある。右下の「収集日（基準日）」の欄の規則 (毎週◯・◯曜日、毎月第n◯曜日) と、
// 2026年4月〜2027年3月の 12 か月の暦 (日ごとのマスに品目名と塗り色)。
// 生成データは「基準日の規則 + 暦との差分 (overrides)」。暦の日付が正、規則は暦を短く書くための土台。
// 文字はテキスト層にあり、extract.py が読む (品目名と、マスの塗り色の両方)。
//
// 黒部地域 (旧黒部市、10 地区) と宇奈月地域 (旧宇奈月町、5 地区) で区分が違う。
//   黒部地域 4 区分: もやせる / ビニ・プラ / 金属・粗大 / 資源物
//   宇奈月地域 6 区分: もやせる / ビニ・プラ / 金属・粗大 / 紙容器・段ボール / プラ資源 / ビン・缶
//
// 作業環境 (クラウド) から市のサイトに接続できないため、PDF は Kaz さんの Mac から取得して
// municipalities/toyama/kurobe/research/ に置いた (取得日 2026-12-14)。
// fetch.mjs は市のサイトから cache/ へ取る。届かなければ --from-research で research/ から写す。
// build.mjs と verify.mjs は cache/ のファイルの SHA-256 が下の値と同じかを確かめてから読む。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'kurobe', 'research');
export const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'kurobe');

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和８年度 家庭ごみ・資源物の収集カレンダー (地区別、2026-03-02 更新)';

const BASE = 'https://www.city.kurobe.toyama.jp';
export const INDEX_URL = `${BASE}/category/page.aspx?servno=45617`;
const pdfUrl = (file) => `${BASE}/attach/EDIT/050/${file}`;

// region: kurobe = 黒部地域 (4 区分)、unazuki = 宇奈月地域 (6 区分)
// name は掲載ページのリンクテキスト (地区名)。PDF の右下にも同じ地区名がある
export const DISTRICTS = [
  { id: '1', name: '生地', region: 'kurobe', file: '050018.pdf', sha256: 'fed28f2b0cabd0534c0e7d68926ea5845afa9b1c81699a48bc9917d3f4b95359' },
  { id: '2', name: '石田', region: 'kurobe', file: '050019.pdf', sha256: 'ed69a71843cc19bf38f0e8519d3ed6f87785c7e098aba4bd49019a8eee84fff6' },
  { id: '3', name: '田家', region: 'kurobe', file: '050020.pdf', sha256: '21bfb28beb904fa8ed0e4157dc7289f6c1a91b4395cd429559eb8c81dc348c1f' },
  { id: '4', name: '村椿', region: 'kurobe', file: '050021.pdf', sha256: '19501714af72d4d2bc636b42c409b92d7be4ba214291b8a64149d7d0eee4579b' },
  { id: '5', name: '大布施', region: 'kurobe', file: '050022.pdf', sha256: '291af44aed4606725f792aa1f666aad34d81cbb9ae2e548caa57a7d09c77b09b' },
  { id: '6', name: '三日市', region: 'kurobe', file: '050023.pdf', sha256: 'a5e81fcbfc006d5f98064d1ea14d4fdb1e38701b26f85a5a6d737408019d5a15' },
  { id: '7', name: '前沢', region: 'kurobe', file: '050024.pdf', sha256: '9b35e5924d710ce42a014ce1a8e217dbe5a57b37e273b5be709f1f7779b21305' },
  { id: '8', name: '荻生', region: 'kurobe', file: '050025.pdf', sha256: 'ccdbd893e6d4feec93bbc7f35a7b2b1be9cfac9600186895971038e00b8929bf' },
  { id: '9', name: '若栗', region: 'kurobe', file: '050026.pdf', sha256: '04ae1c676fde6210d508cc67e8213acf84e4307e823069eb9a38359810d098ba' },
  { id: '10', name: '東布施', region: 'kurobe', file: '050027.pdf', sha256: 'ee1ecd9f53b422f101e88124cacb27fac79eb6e826e8da39fdbc70a61ad86385' },
  { id: '11', name: '宇奈月温泉', region: 'unazuki', file: '050028.pdf', sha256: '670f7f3fe08c329f7f702ff135535e456fe1d281228bd95ab340c59afdf62dea' },
  { id: '12', name: '内山・音沢', region: 'unazuki', file: '050029.pdf', sha256: '688616ce6765fe2128aad1a4f9a5c6efd4d7e7b490932a6bb0fb7e98dd17b7e6' },
  { id: '13', name: '愛本', region: 'unazuki', file: '050030.pdf', sha256: 'a1c11b99769be5a7f60d32937db322d7a84710c87749dca54c37c89bb4b7ceb4' },
  { id: '14', name: '下立', region: 'unazuki', file: '050031.pdf', sha256: '70034aecb44a18f4cd1204308aa8e34444d26fd1840d30136893b146aef1e713' },
  { id: '15', name: '浦山', region: 'unazuki', file: '050032.pdf', sha256: '4d92f58361a03a09b9166ea8c5f2978d97b9871951c7d0207bd9ed2ecb38f237' },
].map((d) => ({ ...d, url: pdfUrl(d.file) }));

// 「収集日（基準日）」の欄に並ぶ区分 (上から順)。暦のマスの品目名と同じ略称
export const REGION_KINDS = {
  kurobe: ['もやせる', 'ビニ・プラ', '金属・粗大', '資源物'],
  unazuki: ['もやせる', 'ビニ・プラ', '金属・粗大', '紙容器・段ボール', 'プラ資源', 'ビン・缶'],
};

// 区分 → 正典語彙。PDF の「ごみ・資源物を出すときの状態は？」の欄と黒部市ごみガイドブック (R8.3.24 改訂) による
//   もやせる          = もやせるごみ → burnable
//   ビニ・プラ        = もやせないごみ「ビニール・プラスチック・ゴム類」→ non_burnable
//   金属・粗大        = もやせないごみ「金属類・陶器・粗大ごみ類」(ガイドブックでは「金属・ガラス・粗大ごみ」)
//                     → metal / oversized / hazardous / spray_can
//                     ガイドブック: 金属・金物類、家具・自転車などの粗大ごみ (ステーションに出す)、
//                     乾電池・蛍光灯・電球、スプレー缶・ライター (p.11・13・14)、充電式電池 (令和8年4月から、p.15) をこの日に出す。
//                     せともの・ガラス類もこの日だが、non_burnable はビニ・プラに当てたので語彙を立てていない
//   資源物 (黒部地域) = ビン・缶類、ペットボトル、古紙類、プラスチック資源 (容器包装 + 製品)
//                     → glass_bottle / beverage_can / pet_bottle / paper / plastic
//   紙容器・段ボール  = 紙製容器包装・段ボール → paper
//   プラ資源          = プラスチック資源 (容器包装 + 製品) → plastic
//   ビン・缶          = ビン・缶類 → glass_bottle / beverage_can
// 宇奈月地域のペットボトルは浦山リサイクル広場などの回収ボックスに出す (ガイドブック p.18)。暦に日は無い
export const KIND2CATS = {
  'もやせる': ['burnable'],
  'ビニ・プラ': ['non_burnable'],
  '金属・粗大': ['metal', 'oversized', 'hazardous', 'spray_can'],
  '資源物': ['glass_bottle', 'beverage_can', 'pet_bottle', 'paper', 'plastic'],
  '紙容器・段ボール': ['paper'],
  'プラ資源': ['plastic'],
  'ビン・缶': ['glass_bottle', 'beverage_can'],
};
export const CAT_ORDER = ['burnable', 'non_burnable', 'metal', 'oversized', 'hazardous', 'spray_can', 'glass_bottle', 'beverage_can', 'pet_bottle', 'paper', 'plastic'];

// マスの塗り色 (200dpi で描いたときの RGB)。verify.mjs の照合 B が品目名を見ずに色だけで品目を読むのに使う。
// 2 品目のマスは斜めに 2 色 (左上と右下)。プラ資源と資源物は似た緑だが別の色
export const COLORS = {
  'もやせる': [186, 227, 249],
  'ビニ・プラ': [247, 201, 221],
  '金属・粗大': [255, 246, 127],
  '資源物': [191, 222, 174],
  '紙容器・段ボール': [249, 208, 186],
  'プラ資源': [202, 229, 205],
  'ビン・缶': [211, 193, 175],
};
