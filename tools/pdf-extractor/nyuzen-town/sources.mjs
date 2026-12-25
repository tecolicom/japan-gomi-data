// 入善町 ごみ収集日程の一次ソース定義。
//
// 日程の本体は町公式「令和8年度 ごみ、リサイクルカレンダー」(6667.html、更新日 2026-03-01) の地区別 PDF 12 本。
// どれも A3 1 ページに 2026年4月〜2027年3月の月別カレンダーがあり、収集日のマスに区分の絵 (袋・丸) が描かれている。
// 絵はベクタの図形なので、calendar.py が pdfplumber で図形の塗り色と大きさからマスごとの区分を読む。
//
// 町のサイト (www.town.nyuzen.toyama.jp) にはクラウドの作業環境から接続できない (プロキシが拒否する)。
// PDF の現物は町のサイトに届く Mac で取得して municipalities/toyama/nyuzen-town/research/ に置いた。
// build はそこ (または fetch で取れた cache/) の PDF を SHA-256 で確かめてから読む。
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
export const RESEARCH = join(HERE, '../../../municipalities/toyama/nyuzen-town/research');

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和８年度（2026年度）ごみ・リサイクルカレンダー';

const BASE = 'https://www.town.nyuzen.toyama.jp';
export const INDEX_URL = `${BASE}/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6667.html`;
const PDF_BASE = `${BASE}/material/files/group/4`;

// 地区別カレンダー。掲載ページのリンクの順。name はリンクテキストの括弧の前、note は括弧の中。
// header はカレンダーの見出しにある地区名 (空白を除く)。同じ中身の PDF (SHA-256 一致) は 1 つのコースにまとめる
export const DISTRICTS = [
  { file: '2026nyuzen--a.pdf', name: '入善地区A', note: 'あいの風とやま鉄道線から国道8号線までの間', header: '入善地区A', sha256: '69f27430e2b265e92a8abe01376fe1f66061699e97481c2dba401364f65e325d' },
  { file: '2026nyuzenB.pdf', name: '入善地区B', note: 'あいの風とやま鉄道線より海側・国道8号線より山側', header: '入善地区B', sha256: '4a6153871eaddedb9bd973e2d54828923a6648c0970f089dca352e73aa71a517' },
  { file: '2026uehara.pdf', name: '上原地区', header: '上原地区', sha256: 'da373e2f8149095c6faf05a51446136ea8bb74fd3b1af495be724d883de16156' },
  { file: '2026aoki.pdf', name: '青木地区', header: '青木地区', sha256: 'c26e43cb77172c3b308bd5b126ae2af8a039a9079c90cc1f288fe397207ef5a5' },
  { file: '2026iino.pdf', name: '飯野地区', header: '飯野地区', sha256: 'c26e43cb77172c3b308bd5b126ae2af8a039a9079c90cc1f288fe397207ef5a5' },
  { file: '2026kosurido.pdf', name: '小摺戸地区', header: '小摺戸地区', sha256: '4bdd28e054985ac3a14435c52be45e172fb58c7c974c4f92605e26498c4b6718' },
  { file: '2026araya.pdf', name: '新屋地区', header: '新屋地区', sha256: 'f60ef76fa320f385d683b9d59a319d9ca7b9b5c3a0b274aec339c5e3d1c23b2b' },
  { file: '2026kunugiyamaa.pdf', name: '椚山地区A', header: '椚山地区A', sha256: '4bdd28e054985ac3a14435c52be45e172fb58c7c974c4f92605e26498c4b6718' },
  { file: '2026kunugiyamab.pdf', name: '椚山地区B', note: '椚山4区のあいの風とやま鉄道線から国道8号線までの間', header: '椚山地区B', sha256: 'ef444aa64ce5a88682b0a19c44b2a9f3973d5e2a0c494d07b8622357673e6a72' },
  { file: '2026yokoyama.pdf', name: '横山地区', header: '横山地区', sha256: 'e00c5d0e04313bb8006232a3cf78e40913580d19941dfe68835d82000214af8f' },
  { file: '2026hunami.pdf', name: '舟見地区', header: '舟見地区', sha256: '67112be38f3a0f493488a75c7626c6a2ff5112dfbbd77dc30da7f5a1f753acf9' },
  { file: '2026nojyu.pdf', name: '野中地区', header: '野中地区', sha256: '67112be38f3a0f493488a75c7626c6a2ff5112dfbbd77dc30da7f5a1f753acf9' },
].map((d) => ({ ...d, url: `${PDF_BASE}/${d.file}` }));

// カレンダーの区分 (calendar.py の名前) → 正典語彙 (taxonomy.yaml の説明を参照)
export const ICON2CATS = {
  burnable: ['burnable'],
  non_burnable_vinyl: ['non_burnable'],
  // スプレー缶・カセットボンベ・ライターは一覧表 (2024年版) でこの区分 (別のレジ袋に「スプレー缶」等と書く)
  non_burnable_metal: ['metal', 'oversized', 'spray_can'],
  // リサイクルの日 (●)。地区の資源ステーションの収集日。集める品目はステーションで違う (2024年版の一覧表)
  // 新聞・雑誌は資源ステーションでは収集しない (一覧表・便利帳) ので paper に含めない
  recycle: ['glass_bottle', 'beverage_can', 'pet_bottle', 'plastic', 'paper'],
};
export const CAT_ORDER = [
  'burnable', 'non_burnable', 'metal', 'oversized', 'spray_can',
  'glass_bottle', 'beverage_can', 'pet_bottle', 'plastic', 'paper',
];

// 見出しの区分名 (カレンダーの印刷どおり)
export const HEADER_LABELS = {
  burnable: '燃やせるごみ',
  vinyl: '燃やせないごみ（ビニール・プラスチック・ゴム類）',
  metal: '燃やせないごみ（金属・ガラス・粗大ごみ類）',
};

// 月の下の注記の決まった文の形。build は注記をこの形に分け、知らない文があれば止まる
export const NOTE_PATTERNS = [
  // 「5月7日（木） 燃やせないごみ（ビニール・プラスチック・ゴム類）を特別収集します。」
  { kind: 'special_vinyl', re: /^(\d{1,2})月(\d{1,2})日（(.)）\s*燃やせないごみ（ビニール・プラスチック・ゴム類）を特別収集します。$/ },
  // 「5月1日（金）と5月7日（木） 燃やせないごみ（…）を特別収集します。」
  { kind: 'special_vinyl2', re: /^(\d{1,2})月(\d{1,2})日（(.)）と(\d{1,2})月(\d{1,2})日（(.)）\s*燃やせないごみ（ビニール・プラスチック・ゴム類）を特別収集します。$/ },
  // 「燃やせるごみの収集は行いません。」(直前の文の日付について)
  { kind: 'no_burnable', re: /^燃やせるごみの収集は行いません。$/ },
  // 「9月30日（水） リサイクル品（資源物）を特別収集します。」
  { kind: 'special_recycle', re: /^(\d{1,2})月(\d{1,2})日（(.)）\s*リサイクル品（資源物）を特別収集します。$/ },
];

// 祝日に当たった「金属・ガラス・粗大ごみ類」の日が翌週の同じ曜日に移っている日。
// カレンダーに印も注記も無く、マスの絵 (マゼンタの袋) だけが示している。build は、ここに無い移動があれば止まる
export const METAL_MOVES = [
  { files: ['2026aoki.pdf', '2026iino.pdf'], from: '2026-08-11', to: '2026-08-18' },
  { files: ['2026araya.pdf', '2026kosurido.pdf', '2026kunugiyamaa.pdf'], from: '2026-10-12', to: '2026-10-19' },
  { files: ['2026araya.pdf', '2026kosurido.pdf', '2026kunugiyamaa.pdf'], from: '2027-01-11', to: '2027-01-18' },
  { files: ['2026uehara.pdf', '2026hunami.pdf', '2026nojyu.pdf'], from: '2027-02-11', to: '2027-02-18' },
];

// PDF の現物 (cache/ か research/) を SHA-256 で確かめて返す (build と verify が使う)
export function pdfPath({ file, sha256 }) {
  for (const dir of [CACHE, RESEARCH]) {
    const p = join(dir, file);
    if (!existsSync(p)) continue;
    const sha = createHash('sha256').update(readFileSync(p)).digest('hex');
    if (sha === sha256) return p;
    console.warn(`${p}: sha256 ${sha} が sources.mjs と違う`);
  }
  throw new Error(`${file}: SHA-256 の合う PDF が cache/ にも research/ にも無い。版が変わったなら読み直す`);
}
