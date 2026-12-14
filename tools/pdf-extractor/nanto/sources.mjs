// 南砺市: 一次資料 (市公式「令和8年度 家庭ごみ収集カレンダー」地域別 PDF 7 本と、福野地域の地区名一覧) と、
// 資料の表から書き起こした「地区 → 燃えるごみの曜日 × 不燃・資源の組」の対応。
//
// 収集日そのものは PDF から機械で読む (extract.py)。ここに手で書くのは、カレンダーの上の
// 「地区名」の表の中身だけ。表の文字が縦書き・重なりで機械では順序が崩れるため、
// 画面で読んで書き起こし、build で各名前が PDF の文字に現れることを確かめる。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const RESEARCH = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'nanto', 'research');
export const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'nanto');
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 家庭ごみ収集カレンダー';
export const INDEX_URL = 'https://www.city.nanto.toyama.jp/soshiki/shiminkyodo/2/5/6906.html';
const BASE = 'https://www.city.nanto.toyama.jp/material/files/group/12/';

// 地域別 PDF。sha256 は 2026-12-14 に取得したもの (違えば build が止まる)
export const PDFS = {
  johana: { file: 'jyouhana2026.pdf', sha256: '10cba8ca2d72607f1066d600419882c44fcce65e1076f2328561148d6337be73' },
  taira: { file: 'tairakamitaira2026.pdf', sha256: 'e6805e4541957df355146b3e80e0dbf79f50187914f616344cce3ad8d9a0978d' },
  toga: { file: 'toga2026.pdf', sha256: '6eb2b1a3e3cd7c7bf5b24e0bc0db7ed05a3d4bc42621b0869f7848157a7f8179' },
  inami: { file: 'inami2026.pdf', sha256: '162c4c1fa858295b517eaf2ec0d2b49ac7d5f0408bf53f3ab9335034cfa2e0b2' },
  inokuchi: { file: 'inokuti2026.pdf', sha256: '3ced9a52c3de6732e6e54ca653b3ca4889b290594250a0fe72e629647f7ffaa1' },
  fukuno: { file: 'fukuno2026.pdf', sha256: '4db3134fe626277a6924e095ad805b18f9cfd8808e307bc06a6bacb1ae0827a1' },
  fukumitsu: { file: 'fukumitu2026.pdf', sha256: '18280a8e5f9c95704d9b4b9450ce9fdc74f77d2a1ded589e4153cb6aea10734d' },
};
export const FUKUNO_LIST = { file: 'fukunotikubetu.pdf', sha256: 'a0516316bc59a11f98ae6ae04d22c463e76da197232e58cfb57e875763a16d3c' };
export const urlOf = (file) => BASE + file;

// 地域名 (area の note に入れる。同じ名前の町内会が地域をまたいである: 栄町・末広町・西町・新町・東町 など)
export const REGION_JA = {
  johana: '城端地域', taira: '平・上平地域', toga: '利賀地域', inami: '井波地域',
  inokuchi: '井口地域', fukuno: '福野地域', fukumitsu: '福光地域',
};

export const CAT_ORDER = ['burnable', 'non_burnable', 'plastic', 'pet_bottle', 'glass_bottle', 'beverage_can', 'paper'];

// 「資源ごみ」の中身。井口地域のカレンダーは「燃えないごみ・資源ごみ（紙・プラ含む）」、
// 平・上平地域は「資源（ビン・缶）」「資源（プラ、紙製容器、ペットボトル）」と書き分け、
// どの地域も持ち込みの注意に「ビン、カン、ペットボトル、紙製容器包装・プラ」を並べる。
// これを合わせて、資源ごみ = びん・缶・ペットボトル・紙製容器包装・プラ とした。
const RES = ['plastic', 'pet_bottle', 'glass_bottle', 'beverage_can', 'paper'];

// カレンダーのセルの記号 → [組, 品目]。組は下の COURSES の group と対応する。
// 「A/Cプラ」「平不/上平プラ」「A・Bプラ」のような 2 つ入りは build が / と ・ で割る。
export const LABELS = {
  johana: {
    '不1': ['1', ['non_burnable']], '資1': ['1', RES],
    '不2': ['2', ['non_burnable']], '資2': ['2', RES],
    A: ['a', ['non_burnable', ...RES]], Aプラ: ['a', ['plastic']],
    B: ['b', ['non_burnable', ...RES]], Bプラ: ['b', ['plastic']],
    C: ['c', ['non_burnable', ...RES]], Cプラ: ['c', ['plastic']],
    D: ['d', ['non_burnable', ...RES]], Dプラ: ['d', ['plastic']],
  },
  taira: {
    // 平地域 (上梨・田向を除く) と上平地域 (上梨・田向を含む)
    平不: ['taira', ['non_burnable', 'glass_bottle', 'beverage_can']],
    平資: ['taira', ['plastic', 'paper', 'pet_bottle']],
    平プラ: ['taira', ['plastic']],
    上平不: ['kamitaira', ['non_burnable', 'glass_bottle', 'beverage_can']],
    上平資: ['kamitaira', ['plastic', 'paper', 'pet_bottle']],
    上平プラ: ['kamitaira', ['plastic']],
    // 5/6 に「平燃えるごみ」(★7日の平地域可燃は6日に収集します)。燃えるごみはセルの色で読むので記号は確かめるだけ
    平燃えるごみ: ['taira', ['burnable']],
  },
  toga: {
    // 表の「プラ収集日」は A が第1・第3水、B が第2・第4水で、不燃 (第1/第2) と資源 (第3/第4) の日と同じ。
    // セルにはプラの記号が無いので、不燃の日にプラを足す (資源の日は資源ごみにプラが入る)
    不A: ['a', ['non_burnable', 'plastic']], 資A: ['a', RES],
    不B: ['b', ['non_burnable', 'plastic']], 資B: ['b', RES],
  },
  inami: {
    A: ['a', ['non_burnable', ...RES]], Aプラ: ['a', ['plastic']],
    B: ['b', ['non_burnable', ...RES]], Bプラ: ['b', ['plastic']],
  },
  fukuno: {
    A: ['a', ['non_burnable', ...RES]], Aプラ: ['a', ['plastic']],
    B: ['b', ['non_burnable', ...RES]], Bプラ: ['b', ['plastic']],
  },
};

// セルにあっても日程ではない語 (祝日名・センターの案内など)
export const IGNORE_WORDS = new Set([
  'センター営業', 'センター予約制', '収集休み', '元旦', '振替休日', '国民の休日',
  '昭和の日', '憲法記念日', 'みどりの日', 'こどもの日', '海の日', '山の日', '敬老の日', '秋分の日',
  'スポーツの日', '文化の日', '勤労感謝の日', '成人の日', '建国記念の日', '天皇誕生日', '春分の日',
]);

// セルの色 (pdfplumber の塗りつぶし色、RGB)。燃えるごみの曜日の組と、井口の品目
export const COLORS = {
  johana: { '0.828,0.929,0.985': 'ao', '0.981,0.864,0.916': 'aka' }, // 青コース 月・木 / 赤コース 火・金
  taira: { '0.981,0.864,0.916': 'taira', '0.828,0.929,0.985': 'kamitaira' }, // 平 月・木 / 上平 火・金
  toga: { '0.828,0.929,0.985': 'a', '0.981,0.864,0.916': 'b' }, // 月・木 / 火・金
  fukumitsu: { '0.828,0.929,0.985': 'moth', '0.981,0.864,0.916': 'tufr' },
  inokuchi: {
    '0.971,0.723,0.426': ['burnable'], // 燃えるごみ (橙)
    '0.731,0.890,0.976': ['plastic'], // プラスチックごみのみ (青)
    '0.758,0.859,0.506': ['non_burnable', ...RES], // 燃えないごみ・資源ごみ (紙・プラ含む) (緑)
  },
  // 第3日曜「センター営業」の黄色 (収集ではない)
  ignore: new Set(['1.000,0.944,0.000']),
};
// 井波・福野は燃えるごみの曜日が地区ごとに違い、セルに色が無い (収集休みの日だけ桃色)
export const HOLIDAY_COLOR = '0.981,0.864,0.916';

// 凡例どおりの規則 (第n曜日)。build はこれを展開し、カレンダーの実日付との差を overrides にする。
// [category, days, occurrences]。occurrences を省けば毎週
export const RES_RULES = (day, nths, cats) => cats.map((c) => [c, [day], nths]);

// ---------------------------------------------------------------------------
// コース。id は下流の識別子なので、一度決めたら振り直さない。
// burn: 燃えるごみの組 (色または曜日)、group: 不燃・資源の組、legend: 凡例の規則
// areas: [name, note?]
// ---------------------------------------------------------------------------
const NOTE_AC = '資料の「収集日が同じ地区」の表で A (第1水) と C (第3水) の両方に載っている。どちらかは資料から決められない';
const J = (areas) => areas.map((a) => (typeof a === 'string' ? [a] : a));

export const COURSES = [
  // ---- 城端地域 ----
  { id: 'johana-ao-1', region: 'johana', name: '城端 青コース・不1/資1', burn: 'ao', group: '1',
    areas: J(['西上（本通り・北）', '西下（本通り）', '大工町（本通り）', '新町（本通り）', '出丸', '東下', '東上', '東新田', '南町', '川島', '大宮野', '泉沢団地']) },
  { id: 'johana-ao-2', region: 'johana', name: '城端 青コース・不2/資2', burn: 'ao', group: '2',
    areas: J(['西上（本通り・南）']) },
  { id: 'johana-ao-a', region: 'johana', name: '城端 青コース・A', burn: 'ao', group: 'a',
    areas: J([['理休', NOTE_AC]]) },
  { id: 'johana-ao-b', region: 'johana', name: '城端 青コース・B', burn: 'ao', group: 'b',
    areas: J(['塔尾', '上見', '上原', '南原', '瀬戸', '盛新', '中尾', '大谷島', '大鋸屋']) },
  { id: 'johana-ao-c', region: 'johana', name: '城端 青コース・C', burn: 'ao', group: 'c',
    areas: J(['打尾', '林道', ['理休', NOTE_AC], '蓑谷']) },
  { id: 'johana-ao-d', region: 'johana', name: '城端 青コース・D', burn: 'ao', group: 'd',
    areas: J(['細野', '西明', '東西原', '次郎丸', '吉松', '長楽寺']) },
  { id: 'johana-aka-1', region: 'johana', name: '城端 赤コース・不1/資1', burn: 'aka', group: '1',
    areas: J(['西上（本通り除く・北）', '西下（本通り除く）', '末広町', '北陸病院官舎']) },
  { id: 'johana-aka-2', region: 'johana', name: '城端 赤コース・不2/資2', burn: 'aka', group: '2',
    areas: J(['野下', '西上（本通り除く・南）', '西新田', '栄町', '金戸（団地除く）']) },
  { id: 'johana-aka-a', region: 'johana', name: '城端 赤コース・A', burn: 'aka', group: 'a',
    areas: J(['金戸団地', '国広', ['細木', NOTE_AC], '信末', '是安', '大窪', '京塚', '千福', '野口', '西原']) },
  { id: 'johana-aka-b', region: 'johana', name: '城端 赤コース・B', burn: 'aka', group: 'b',
    areas: J(['野田']) },
  { id: 'johana-aka-c', region: 'johana', name: '城端 赤コース・C', burn: 'aka', group: 'c',
    areas: J([['細木', NOTE_AC], '泉沢（泉沢団地除く）']) },
  { id: 'johana-aka-d', region: 'johana', name: '城端 赤コース・D', burn: 'aka', group: 'd',
    areas: J(['北野']) },
  { id: 'johana-aka-x', region: 'johana', name: '城端 赤コース (不燃・資源の表に無い地区)', burn: 'aka', group: null,
    areas: J(['今町', 'なんと城信前通り', '西横町']),
    missing: '燃えるごみの表 (赤コース) にはあるが、燃えないごみ・資源ごみの表に名前が無い。不燃・資源・プラの日は資料から決められない' },

  // ---- 平・上平地域 ----
  { id: 'taira', region: 'taira', name: '平地域 (上梨・田向を除く)', burn: 'taira', group: 'taira',
    areas: J(['平地域（上梨・田向を除く）']) },
  { id: 'kamitaira', region: 'taira', name: '上平地域 (上梨・田向を含む)', burn: 'kamitaira', group: 'kamitaira',
    areas: J(['上平地域', ['上梨', '平地域の地名だが、ごみは上平地域の日程'], ['田向', '平地域の地名だが、ごみは上平地域の日程']]) },

  // ---- 利賀地域 ----
  { id: 'toga-a', region: 'toga', name: '利賀 月・木/A', burn: 'a', group: 'a',
    areas: J([['大豆谷', '中央'], ['北豆谷', '中央'], ['高沼', '口山'], ['北原', '口山'], ['長崎', '口山'], ['下原', '口山'],
      ['谷内', '百瀬'], ['入谷', '百瀬'], ['島地', '百瀬'], ['中村', '百瀬'], ['上百瀬', '百瀬']]) },
  { id: 'toga-b', region: 'toga', name: '利賀 火・金/B', burn: 'b', group: 'b',
    areas: J([['大勘場', '上利賀'], ['千束', '上利賀'], ['中口', '上利賀'], ['阿別当', '上利賀'], ['坂上', '上利賀'], ['上畠', '上利賀'], ['細島', '上利賀'],
      ['利賀上村', '中央'], ['利賀下村', '中央'], ['岩渕', '中央'], ['北島', '中央']]) },

  // ---- 井波地域 (燃えるごみは曜日、資源は A=井波地区 / B=南山見・山野・高瀬地区) ----
  { id: 'inami-moth-a', region: 'inami', name: '井波 月・木/A', burn: ['MO', 'TH'], group: 'a',
    areas: J(['八日町', '上新町', '中新町', '下新町１区', '下新町２区', '下新町３区', '藤橋', '三日町', '畑方', '山見町並']) },
  { id: 'inami-moth-b', region: 'inami', name: '井波 月・木/B', burn: ['MO', 'TH'], group: 'b',
    areas: J([['清玄寺', '南山見地区'], ['連代寺', '南山見地区'], ['志観寺', '南山見地区'],
      ['坪野', '山野地区'], ['山斐', '山野地区'], ['岩屋', '山野地区'], ['飛騨屋', '山野地区'], ['井波軸屋', '山野地区'],
      ['安室', '山野地区'], ['清水明', '山野地区'], ['高屋', '山野地区'], ['専勝寺', '山野地区']]) },
  { id: 'inami-tufr-a', region: 'inami', name: '井波 火・金/A', burn: ['TU', 'FR'], group: 'a',
    areas: J(['今町１区', '今町２区', '今町３区', '今町４区', '末広町', '木崎野町', '北新町', '北川', '六日町']) },
  { id: 'inami-tufr-b', region: 'inami', name: '井波 火・金/B', burn: ['TU', 'FR'], group: 'b',
    areas: J([['ビレッジハウス高瀬', '高瀬地区']]) },
  { id: 'inami-wesa-a', region: 'inami', name: '井波 水・土/A', burn: ['WE', 'SA'], group: 'a',
    areas: J(['山下', '栄町', '栄町住宅', 'ビレッジハウス井波', '東町', '松島', '五領島', '上山見', '山見住宅', '下山見', '京願町']) },
  { id: 'inami-wesa-b', region: 'inami', name: '井波 水・土/B', burn: ['WE', 'SA'], group: 'b',
    areas: J([['院瀬見', '南山見地区'], ['東城寺', '南山見地区'], ['谷', '南山見地区'], ['南山見新', '南山見地区'], ['戸板', '南山見地区'],
      ['里領', '南山見地区'], ['川原崎', '南山見地区'], ['沖', '南山見地区'], ['野能原', '山野地区'],
      ['神子畑', '高瀬地区'], ['勧学院', '高瀬地区'], ['大宮司', '高瀬地区'], ['愛農', '高瀬地区'], ['信農', '高瀬地区'], ['三清東', '高瀬地区']]) },

  // ---- 井口地域 (1 コース。地区の表は無い) ----
  { id: 'inokuchi', region: 'inokuchi', name: '井口地域', burn: 'color', group: 'color',
    areas: J(['井口地域']) },
];

// ---- 福野地域: 地区名一覧 (fukunotikubetu.pdf) の書き起こし ----
// [地区名, 行政区名, 燃えるごみの曜日 (複数はステーションによって違う)]
// 資源・不燃・プラは地区名で決まる: 中部・東部・高瀬 = A、北部・南部・西部・安居 = B。
// ただし北部の「二日町」は備考「不燃・資源は福野二日町と合同。第１金曜日「資源・不燃・プラ」、第３金曜日「プラ」」で A。
export const FUKUNO_GROUP = { 福野中部: 'a', 福野東部: 'a', 福野高瀬: 'a', 福野北部: 'b', 福野南部: 'b', 福野西部: 'b', 安居: 'b' };
export const FUKUNO_GROUP_EXCEPT = { 二日町: 'a' };
export const FUKUNO_ROWS = [
  ['福野中部', '御蔵町', ['月水金', '日火木']], ['福野中部', 'もみじの団地', ['月水金']],
  ['福野中部', '上浦町', ['月水金']], ['福野中部', '下浦町', ['月水金']], ['福野中部', '四区町', ['月水金']],
  ['福野中部', '松原団地', ['月水金']], ['福野中部', '松原本町', ['月水金']], ['福野中部', '辰巳町', ['月水金']],
  ['福野中部', '東横町', ['月水金']], ['福野中部', '中横町', ['月水金']], ['福野中部', '西横町', ['月水金', '日火木']],
  ['福野中部', '福野二日町', ['月木']], ['福野中部', '上町', ['日火木']], ['福野中部', '七ツ屋', ['日火木', '月水金', '火金']],
  ['福野中部', '福野南町', ['日火木', '日水']], ['福野中部', '駅前通り', ['日火木']], ['福野中部', '駅前住宅', ['日火木']],
  ['福野中部', '西新町', ['日火木']], ['福野中部', '福野東新町', ['日火木']],
  ['福野北部', '野尻古村', ['火金', '日水']], ['福野北部', '野尻川原', ['火金', '日水']], ['福野北部', '本江', ['日水']],
  ['福野北部', '若竹町', ['日水']], ['福野北部', '上津', ['日水']], ['福野北部', '柴田屋', ['日火', '月木', '水金']],
  ['福野北部', 'ビレッジハウスしばたや', ['日水']], ['福野北部', '柴田屋団地', ['日水']], ['福野北部', '旅川団地', ['日水']],
  ['福野北部', '二日町', ['火金', '日水']], ['福野北部', '高儀', ['火金', '月水金']], ['福野北部', '長源寺', ['火金']],
  ['福野北部', '川除新', ['火金']], ['福野北部', '岩武新', ['火金', '日水']],
  ['福野東部', '高堀', ['火金']], ['福野東部', '上野', ['火金']], ['福野東部', '野尻野', ['火金']], ['福野東部', '松原', ['火金']],
  ['福野東部', '年代', ['日水']], ['福野東部', '百町', ['日水']], ['福野東部', '苗島', ['日水']], ['福野東部', '焼野', ['日水']],
  ['福野東部', '福野軸屋', ['日水']], ['福野東部', '野新', ['日水']],
  ['福野高瀬', '三清西', ['火金']], ['福野高瀬', '森清', ['火金']], ['福野高瀬', '安清', ['火金']], ['福野高瀬', '江田', ['火金']],
  ['福野高瀬', '雨潜', ['火金']], ['福野高瀬', '野原', ['火金']],
  ['福野南部', '広安', ['火金']], ['福野南部', '田屋', ['火金']], ['福野南部', '石田', ['火金']], ['福野南部', '八塚', ['日水']],
  ['福野南部', '寺家', ['火金']], ['福野南部', '院林', ['月木', '火金', '日水']], ['福野南部', 'ビレッジハウス福野', ['火金']],
  ['福野西部', '布袋', ['火金']], ['福野西部', '森', ['火金']], ['福野西部', '三ツ屋', ['火金']], ['福野西部', '桐木', ['火金']],
  ['福野西部', '前田', ['月木']], ['福野西部', '晩田', ['月木']], ['福野西部', '梅ヶ島', ['月木']], ['福野西部', '梅ヶ島団地', ['月木']],
  ['福野西部', '下吉江', ['火金']], ['福野西部', '田尻', ['火金']], ['福野西部', '新邸', ['火金']],
  ['安居', '上川崎', ['月木']], ['安居', '安居', ['月木']],
];

// ---- 福光地域 ----
// 燃えるごみ: 月・木 (moth) / 火・金 (tufr)。不燃・資源は 2 つの表:
//   「収集日が違う地区」(d-XX): 資源、紙容器、プラ = 第2・第4 X曜、燃えないごみ = 第3 X曜
//   「収集日が同じ地区」(sN-XX): 不燃・資源・紙容器・プラ = 第N X曜、プラのみ = 第N+2 X曜
// 表は月ごとの実日付を載せる (赤文字は振替)。build は表の日付を正とする。
export const FUKUMITSU_TABLE_ORDER_DIFF = ['MO', 'TU', 'WE', 'TH', 'FR'];
export const FUKUMITSU = [
  // [course id, burn, group, areas]
  ['fukumitsu-moth-d-mo', 'moth', 'd-MO', J(['観音町', ['西町住宅', '燃えるごみの表には名前が無い。西町 (月・木) の中として扱った']])],
  ['fukumitsu-moth-d-tu', 'moth', 'd-TU', J(['東町', '川原町', '東新町', '新町', '味噌屋町'])],
  ['fukumitsu-moth-d-we', 'moth', 'd-WE', J(['中央通り', '寺町', '旭町', ['西町', '「西町の一部」(第2・第4木曜の組) を除く'], '神田町'])],
  ['fukumitsu-moth-d-th', 'moth', 'd-TH', J([['西町（一部）', '資料の「西町の一部」。どの部分かは資料に無い']])],
  ['fukumitsu-moth-d-fr', 'moth', 'd-FR', J(['本町', ['ビレッジハウス福光', '広瀬地区'], ['幸町', '広瀬地区']])],
  ['fukumitsu-moth-s1-mo', 'moth', 's1-MO', J(['南蟹谷地区'])],
  ['fukumitsu-moth-s1-we', 'moth', 's1-WE', J(['石黒地区'])],
  ['fukumitsu-moth-s1-th', 'moth', 's1-TH', J(['太美山地区'])],
  ['fukumitsu-moth-s1-fr', 'moth', 's1-FR', J(['西太美地区'])],
  ['fukumitsu-moth-s2-tu', 'moth', 's2-TU', J([['広瀬地区', 'ビレッジハウス福光・幸町を除く']])],
  ['fukumitsu-moth-s2-th', 'moth', 's2-TH', J(['広瀬舘地区'])],
  ['fukumitsu-tufr-d-mo', 'tufr', 'd-MO', J([['栄町（桑木団地）', '資料の「栄町の桑木団地」'], '宮脇町', ['荒木町', '吉江地区']])],
  ['fukumitsu-tufr-d-tu', 'tufr', 'd-TU', J([['高宮', '吉江地区'], ['白鷺団地', '北山田地区'], ['旭ヶ丘', '山田地区']])],
  ['fukumitsu-tufr-d-th', 'tufr', 'd-TH', J(['荒町', ['栄町', '桑木団地を除く'], '中荒町', '五宝町',
    ['荒木', '吉江地区'], ['角田町', '吉江地区'], ['角田', '吉江地区'], ['遊部住宅', '吉江地区']])],
  ['fukumitsu-tufr-d-fr', 'tufr', 'd-FR', J(['天神町'])],
  ['fukumitsu-tufr-s1-tu', 'tufr', 's1-TU', J([['吉江地区', '高宮・荒木・荒木町・角田町・角田・遊部住宅を除く']])],
  ['fukumitsu-tufr-s2-mo', 'tufr', 's2-MO', J(['東太美地区'])],
  ['fukumitsu-tufr-s2-we', 'tufr', 's2-WE', J([['北山田地区', '白鷺団地を除く']])],
  ['fukumitsu-tufr-s2-fr', 'tufr', 's2-FR', J([['山田地区', '旭ヶ丘を除く']])],
];
// 「収集日が同じ地区」の表の行 (表の地区名 → 組)。表の順に並ぶ
export const FUKUMITSU_SAME = [
  ['南蟹谷', 's1-MO'], ['吉江', 's1-TU'], ['石黒', 's1-WE'], ['太美山', 's1-TH'], ['西太美', 's1-FR'],
  ['東太美', 's2-MO'], ['広瀬', 's2-TU'], ['北山田', 's2-WE'], ['広瀬舘', 's2-TH'], ['山田', 's2-FR'],
];
export const FUKUMITSU_RES_DIFF = RES; // 「資源、紙容器、プラ」
export const FUKUMITSU_RES_SAME = ['non_burnable', ...RES]; // 「不燃・資源・紙容器・プラ」

// 燃えるごみの組の曜日 (色で読む地域)。build は色の日とこの曜日を突き合わせる
export const BURN_DAYS = {
  johana: { ao: ['MO', 'TH'], aka: ['TU', 'FR'] },
  taira: { taira: ['MO', 'TH'], kamitaira: ['TU', 'FR'] },
  toga: { a: ['MO', 'TH'], b: ['TU', 'FR'] },
  fukumitsu: { moth: ['MO', 'TH'], tufr: ['TU', 'FR'] },
};
// 色が曜日からずれる日のうち、「収集休み」ではなく資料の★注記で説明される日
export const BURN_SHIFTS = {
  // 平・上平「★7日の平地域可燃は6日に収集します」
  taira: { taira: { add: ['2026-05-06'], drop: ['2026-05-07'] } },
};

// ABR の大字と照らすときの郵便番号の頭 (同じ名前の大字が別の地域にあるので、地域の郵便番号で絞る)
export const POST_PREFIX = {
  johana: ['93918'], taira: ['93919'], toga: ['93925', '93203'], inami: ['93202'],
  inokuchi: ['93918'], fukuno: ['93915'], fukumitsu: ['93916', '93917'],
};
// PDF の文字に名前がそのままは現れない area (地域全体を表す名前)
export const NAME_IN_PDF_EXEMPT = {
  '平地域（上梨・田向を除く）': '地域全体',
  上平地域: '地域全体',
  井口地域: '地域全体',
};
// 縦書き・重なりで文字の順が崩れ、名前が続けて取り出せない area。画面で読んで確かめた。
// build は名前の文字がすべてその地域の PDF にあることだけ確かめる
const TATE = '縦書きで文字の順が崩れる (画面で確認)';
export const NAME_IN_PDF_CHARS = Object.fromEntries([
  ['johana', '金戸団地'],
  ...['大豆谷', '北豆谷', '高沼', '北原', '長崎', '大勘場', '千束', '坂上', '上畠', '細島'].map((n) => ['toga', n]),
].map(([r, n]) => [`${r}:${n}`, TATE]));
export const ABR_ZIP = join(HERE, '..', '..', '..', 'data', 'abr', 'mt_town_fullset_pref16.csv.zip');

// overrides に足す注記。[地域, 組, 日付, 品目 (null は休みの行)] → 注記。build は当たる行が無ければ止まる。
// 利賀 B の 9/23 (秋分の日、第4水曜) は「資B」の日であり、凡例の B プラ (第2・第4水) の日でもある。
// ★注記は「★23日の資Bは30日に収集します」だけで、プラについては書いていない。
// セルに 9/30「資B」があるので、プラも資源ごみの一部として 9/30 に移したと読んだ (推測)。
// 第4水曜のプラ日は毎月「資B」と重なり、城端 (★11日のDプラは10日) や平 (★6日の上平プラは7日) でもプラが資源と一緒に動く。
// 2026-12-14 の技術検証で、この 1 日だけ読み方が分かれた (方針により 9/30 で確定)
const TOGA_PLA = '★注記は資Bを9/30に移すとだけ書く。プラも資源ごみの一部として9/30に移したと読んだ (推測。9/23は第4水曜のプラの日でもある)';
export const OVERRIDE_NOTES = [
  ['toga', 'b', '2026-09-23', null, TOGA_PLA],
  ['toga', 'b', '2026-09-30', 'plastic', TOGA_PLA],
];
