// 朝日町 (富山県): 一次資料 (町公式「令和８年度 家庭ごみ・資源物 収集カレンダー」地区別 PDF 14 本) と、資料から書き起こしたもの。
//
// 収集日そのものは PDF から機械で読む (extract.py)。ここに手で書くのは次だけ。
//   - PDF の sha256 と掲載 URL
//   - 左上の地区名 (build で PDF の文字と突き合わせる) と、コースの分け方・area の名前
//   - 品目の対応 (カレンダーの上の枠の説明と、町の「家庭ごみの出し方」ページから)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..', '..');
export const RESEARCH = join(ROOT, 'municipalities', 'toyama', 'toyama-asahi-town', 'research');
export const OUTDIR = join(ROOT, 'municipalities', 'toyama', 'toyama-asahi-town');
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和８年度 家庭ごみ・資源物 収集カレンダー';
export const PAGE_URL = 'https://www.town.asahi.toyama.jp/soshiki/jumin_kodomo/kankyo/gomikankei/3200.html';
export const LG_CODE = '163431';
const BASE = 'https://www.town.asahi.toyama.jp/material/files/group/6/';

// 地区別カレンダー PDF (掲載ページの並び順)。sha256 は 2026-12-14 に取得したもの (違えば build が止まる)。
//   title: PDF 左上の地区名 (空白を除いた文字)。link: 掲載ページのリンクテキスト
//   courses: この PDF から作るコース。areas はカレンダーの地区名を「・」で分けたもの
//   (五箇庄（桜町・旭ヶ丘）だけは 2 コースに分ける。資源物の欄が「資源物（旭ヶ丘）」で、桜町の資源物の日が書かれていないため)
export const PDFS = [
  { no: 1, file: 'sakaimiyazakiR8karenda.pdf', sha256: '503ce4da1a67273f2ef732343aede28ea537924a5757b25f3d3f83b80accb1ad',
    title: '境・宮崎', link: '境・宮崎', courses: [{ id: '1', name: '境・宮崎', areas: ['境', '宮崎'] }] },
  { no: 2, file: 'dairaR8karenda.pdf', sha256: 'db5aeedaead5e1bca0b2a02bd95c074df6ad897e6596b06445ff6c4c9cb7919d',
    title: '大平', link: '大平', courses: [{ id: '2', name: '大平', areas: ['大平'] }] },
  { no: 3, file: 'sasagawaR8karenda.pdf', sha256: '73a2ff63ca75b64c32109d812c276e1f511bf3ddea1049e26408042b39445d18',
    title: '笹川', link: '笹川', courses: [{ id: '3', name: '笹川', areas: ['笹川'] }] },
  { no: 4, file: '4tomari1ku2kuR8gomikarenda-.pdf', sha256: 'de7c312877270b7397b03b42f366097c73f86c7e56f4405b505e3195de53edf5',
    title: '泊一区・泊二区（中町）', link: '泊一区・泊二区（中町）',
    courses: [{ id: '4', name: '泊一区・泊二区（中町）', areas: ['泊一区', '泊二区（中町）'] }] },
  { no: 5, file: '5tomari2kunozokuR8gomikarenda-.pdf', sha256: '4bdeab5df4813d46f67570b702159761927522c310ca13cca2fe338615589c36',
    title: '泊二区（中町・本町・幸町を除く）', link: '泊二区（中町・本町・幸町を除く）',
    courses: [{ id: '5', name: '泊二区（中町・本町・幸町を除く）', areas: ['泊二区（中町・本町・幸町を除く）'] }] },
  { no: 6, file: '6tomari2kuhontyousaiwaityouR8gomikarenda-.pdf', sha256: '8afdfa8a0460090afa1f1748bd2cc483c49e31db744e5bc5aea4391404ca3836',
    title: '泊二区（本町・幸町）', link: '泊二区（本町・幸町）',
    courses: [{ id: '6', name: '泊二区（本町・幸町）', areas: ['泊二区（本町）', '泊二区（幸町）'] }] },
  { no: 7, file: '7tomari3kuR8gomikarenda-.pdf', sha256: '951264e36e395cf034ff5c9383c32ce9ecf92355d547087d9ed5da36132c1fad',
    title: '泊三区', link: '泊三区', courses: [{ id: '7', name: '泊三区', areas: ['泊三区'] }] },
  { no: 8, file: '8gokasyousakuramatiasahigaokaR8gomikarenda-.pdf', sha256: '429398016607d31b6cd8d3ccfd9856da8be494716136441bcdd502c4754ca8d7',
    title: '五箇庄（桜町・旭ヶ丘）', link: '五箇庄（桜町・旭ヶ丘）', resourceOnly: '旭ヶ丘',
    courses: [
      { id: '8', name: '五箇庄（旭ヶ丘）', areas: ['旭ヶ丘'] },
      { id: '15', name: '五箇庄（桜町）', areas: ['桜町'], noResource: true },
    ] },
  { no: 9, file: '9gokasyoutukiyamakusanoakagawaR8gomikarenda-.pdf', sha256: '773db2474dbde0b9181bc069084bd9e8832cbaeb7dcacd6f51cf4aedf700479b',
    title: '五箇庄（月山・草野・赤川）', link: '五箇庄（月山・草野・赤川）',
    courses: [{ id: '9', name: '五箇庄（月山・草野・赤川）', areas: ['月山', '草野', '赤川'] }] },
  { no: 10, file: '10nanbomatinanbohokaR8gomikarenda-.pdf', sha256: 'bcde58d712bc2079f064ba643b746ca9de98afedd5da19d22b03d71af778a2b1',
    title: '南保（町南保・池谷町・明野・陽光台）', link: '南保（町南保・池谷町・明野・陽光台）',
    courses: [{ id: '10', name: '南保（町南保・池谷町・明野・陽光台）', areas: ['町南保', '池谷町', '明野', '陽光台'] }] },
  { no: 11, file: '11nanbonozokuR8gomikarenda-.pdf', sha256: 'cd46cfea7086bde7d556dbcc951dfb877ccbaaa57350089da6dded17eb023ab1',
    title: '南保（町南保・池谷町・明野・陽光台を除く）', link: '南保（町南保・池谷町・明野・陽光台を除く）',
    courses: [{ id: '11', name: '南保（町南保・池谷町・明野・陽光台を除く）', areas: ['南保（町南保・池谷町・明野・陽光台を除く）'] }] },
  // 掲載ページのリンクは「山崎（殿町）」、PDF の地区名は「殿町」
  { no: 12, file: '12tonomatiR8gomikarenda-.pdf', sha256: '54339eaae690981d9326db27ac7009e07bc08630d3e596955056c42ad3ad3122',
    title: '殿町', link: '山崎（殿町）', courses: [{ id: '12', name: '山崎（殿町）', areas: ['殿町'] }] },
  { no: 13, file: '13yamazakinozokuR8gomikarenda-.pdf', sha256: 'e68f57043cd9a7500c1af358c55be467cdb8cc1a7cd4526995ccdb49b51632f9',
    title: '山崎（殿町を除く）', link: '山崎（殿町を除く）', courses: [{ id: '13', name: '山崎（殿町を除く）', areas: ['山崎（殿町を除く）'] }] },
  { no: 14, file: '14ooienosyouR8gomikarenda-.pdf', sha256: 'dbcfa290f86554651207feeeac6915c9e912b9d94676fb511d228bf5bd1824ac',
    title: '大家庄', link: '大家庄', courses: [{ id: '14', name: '大家庄', areas: ['大家庄'] }] },
].map((p) => ({ ...p, url: BASE + p.file }));

// カレンダーのマスの品目ラベル → 正典語彙。上の枠の説明 (build で PDF の文字と突き合わせる):
//   燃やせるごみ = burnable
//   ビニ・プラ「ビニール・プラスチック／ゴム・ポリ製品」= non_burnable
//     (町の「家庭ごみの出し方」では「燃やせないごみ（ビニール・プラスチック類）」: ふとん類・ビニール類・プラスチック類・ポリ製品・ゴム製品など)
//   金属・粗大「金属・ガラス・粗大ごみ類」= metal + oversized
//     (同ページの「燃やせないごみ（金属、ガラス類、粗大ごみ）」: 金属・陶器・ガラス類・粗大ごみなど)
//   資源物「びん類・スチール缶／プラスチック資源・紙製容器包装」= glass_bottle + beverage_can + plastic + paper
export const LABELS = {
  '燃やせるごみ': ['burnable'],
  'ビニ・プラ': ['non_burnable'],
  '金属・粗大': ['metal', 'oversized'],
  '資源物': ['glass_bottle', 'beverage_can', 'plastic', 'paper'],
};
// 上の 4 つの枠 (左から): 見出し・品目の説明
export const BOXES = [
  { title: '燃やせるごみ', sub: [] },
  { title: 'ビニ・プラ', sub: ['ビニール・プラスチック', 'ゴム・ポリ製品'] },
  { title: '金属・粗大', sub: ['金属・ガラス・粗大ごみ類'] },
  { title: '資源物', sub: ['びん類・スチール缶', 'プラスチック資源・紙製容器包装'] },
];
export const CAT_ORDER = ['burnable', 'non_burnable', 'metal', 'oversized', 'glass_bottle', 'beverage_can', 'plastic', 'paper'];
export const RESOURCE_CATS = LABELS['資源物'];

// 同梱の ABR 町字マスター (富山県)。yomi は area の名前が大字名とちょうど一致するときだけ付ける
export const ABR_ZIP = join(ROOT, 'data', 'abr', 'mt_town_fullset_pref16.csv.zip');
