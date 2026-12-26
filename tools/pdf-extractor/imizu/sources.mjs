// 射水市: 一次資料 (射水市オープンデータカタログ「射水市ごみ収集カレンダー」令和8年度の地区別 PDF 14 本) と、
// 資料から画面で読んで書き起こした「どの行がどの地区のものか」「燃えるごみの曜日」。
//
// 収集日・品目・振替の注記は PDF から機械で読む (extract.py)。ここに手で書くのは:
//   - 表の行 → コース (地区の組) の対応。収集区域の欄は縦書き・結合セルで、機械では区切りが崩れる
//   - 燃えるごみの曜日 (表の左の囲み「燃えるごみ 月・木曜 / 火・金曜 収集地区 ●…」)
//   - 放生津地区② の表の中身。この PDF だけ字がすべて図形 (アウトライン) になっていて文字として読めない。
//     画面で読んだ数字を、build が図形の形と突き合わせる (同じ形 = 同じ数字)
// build はここに書いた地区名が PDF の文字に現れることを確かめる (放生津地区② は除く)。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const RESEARCH = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'imizu', 'research');
export const OUTDIR = join(HERE, '..', '..', '..', 'municipalities', 'toyama', 'imizu');
export const ABR_ZIP = join(HERE, '..', '..', '..', 'data', 'abr', 'mt_town_fullset_pref16.csv.zip');
export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = '令和8年度 射水市ごみ収集カレンダー (地区別)';
export const DATASET_URL = 'https://opendata.city.imizu.toyama.jp/dataset/household_waste_collection_calendar';
const BASE = 'https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/';
const P = '162116_household_waste_collection_calendar_';

// 地区別 PDF。sha256 は 2026-12-14 に取得したもの (違えば build が止まる)。url は配布元 (research/README.md)
export const PDFS = {
  shinminato: { ja: '新湊地区', file: `${P}shinminato_r8.pdf`, sha256: 'e5e38f5d65ceca5d13ec182edb2251e0bc235678ff7b23160b331e6adec38a18', url: `${BASE}89409f56-1e81-4054-93c2-2f787df8a6e5/download/${P}shinminato_r8.pdf` },
  hojyozu: { ja: '放生津地区①', file: `${P}hojyozu_r8.pdf`, sha256: '0e353d5efb7666d4a27806266788a9f39030ee060227fa6092bd80b52fe00643', url: `${BASE}c456ddd5-bcb5-492a-8fa7-cb043b5e4192/download/${P}hojyozu_r8.pdf` },
  hojyozu2: { ja: '放生津地区②', file: `${P}hojyozu2_r8.pdf`, sha256: '495f1439c7a64cb6c7575860fe8a9a9eebd281a4521d92a1abe40b6944e36be4', url: `${BASE}99cd3ec8-7351-4e4f-b49b-8eb1ae12911a/download/.pdf`, outlined: true },
  tsukurimichi: { ja: '作道・片口・堀岡・七美地区', file: `${P}tsukurimichi_kataguchi_horioka_shichimi_r8.pdf`, sha256: 'dbcfb0987a99fe4f91449642a070c68a975b7866d0fec4f452e7552979dfae5e', url: `${BASE}17f40af0-3d20-4024-b0a3-0f4017f492a5/download/${P}tsukurimichi_kataguchi_horioka_shichimi_r8.pdf` },
  nakahushiki: { ja: '中伏木・海老江・本江・塚原地区', file: `${P}nakahushiki_ebie_hongo_tsukahara_r8.pdf`, sha256: '53fc3608cc5a016aa2e1b85fe555c82bb91b7d3ec25e233d393f0354617aabee', url: `${BASE}770a8a6b-eac5-4fe8-83aa-bd7a6316ba7e/download/${P}nakahushiki_ebie_hongo_tsukahara_r8.pdf` },
  sanga: { ja: '三ケ・橋下条・金山地区', file: `${P}sanga_hashigejyo_kanayama_r8.pdf`, sha256: '68ec869f46933f9ffb6d2bbd61546d2dbad44bfa64522e2d4f7319e6354a79aa', url: `${BASE}c028656e-a841-4feb-b9e2-6c255c358d73/download/${P}sanga_hashigejyo_kanayama_r8.pdf` },
  hibari: { ja: '戸破地区', file: `${P}hibari_r8.pdf`, sha256: '22170870bc4d0f60981dca30cd5d1217249d5b1f00220987a211bc394e3ae124', url: `${BASE}4a3af4ef-c201-4260-8e4b-0f65064f27cb/download/${P}hibari_r8.pdf` },
  kurokawa: { ja: '黒河・池多・大江地区', file: `${P}kurokawa_ikeda_ogo_r8.pdf`, sha256: '5462a25ab3800f80ccc96ceaecbd7983ffd2ffdb704b30b453c7dea8da3e6287', url: `${BASE}c667aaac-31ae-485e-b93d-c2dd27e041aa/download/${P}kurokawa_ikeda_ogo_r8.pdf` },
  taikoyama: { ja: '太閤山・中太閤山・南太閤山地区', file: `${P}taikoyama_nakataikoyama_minamitaikoyama_r8.pdf`, sha256: '636191629506ec80e622e111f5dcde370f479b5a595113811d6eca49bae31a82', url: `${BASE}20302e04-8a44-490d-93dd-5c7946cabaae/download/${P}taikoyama_nakataikoyama_minamitaikoyama_r8.pdf` },
  daimonN: { ja: '大門地区（北部）', file: `${P}daimon_north_r8.pdf`, sha256: '5cc2c39a1460dabb243dac20759b0cffd4cb0fd32d104b26bd8f79752ca9f172', url: `${BASE}5bc18986-f900-44b5-a03f-40dc78ac6baa/download/${P}daimon_north_r8.pdf` },
  daimonS: { ja: '大門地区（南部）', file: `${P}daimon_south_r8.pdf`, sha256: '20579c8ed57cd04119523ecedac18359f757a252eb0aa6a0d09850f1a1f78b3f', url: `${BASE}01168a2c-9d1b-461c-9f79-a76a9ac47cff/download/${P}daimon_south_r8.pdf` },
  oshima1: { ja: '大島地区①', file: `${P}oshima1_r8.pdf`, sha256: '90c81e0c4740f1e675340428154e548535e5efbafe5a5f92446bfa33b89d01c2', url: `${BASE}97e71876-ba65-4937-b96f-150208c47b62/download/${P}oshima_r8.pdf` },
  oshima2: { ja: '大島地区②', file: `${P}oshima2_r8.pdf`, sha256: '874e69f585c91f809f562a084a955ea396a6e8bac33ffc3d8be8358cbde5ba4f', url: `${BASE}7a29fb93-4032-41a8-90e2-5a277174e80f/download/${P}oshima_r8.pdf` },
  shimo: { ja: '下地区', file: `${P}shimo_r8.pdf`, sha256: 'e5cfca834dfe2c0c4311c3ff8221722f7507f6b5596753484a140262575ae416', url: `${BASE}0c6c041d-146c-4258-9188-63e5eb2e909b/download/${P}shimo_r8.pdf` },
};

export const CAT_ORDER = ['burnable', 'non_burnable', 'plastic', 'pet_bottle', 'glass_bottle', 'beverage_can', 'paper'];

// 燃えるごみ。表の左の囲みの「月・木曜」「火・金曜」。祝日・休日も収集、年末年始 (12月30日〜1月3日) は収集しない。
// 年末は 月・木 が 12月28日(月) まで・年始は 1月4日(月) から、火・金 が 12月29日(火) まで・1月5日(火) から
// (下側の囲みの年末年始の文字には前の版 (曜日から 2023年度と見られる) の「12月28日（木）」「1月4日（木）」が約 1pt 下に重なり (白い枠の下で見えない)、
//  作道・中伏木・下地区では絵の下に隠れている。座標で読むと混ざるので、
//  囲みは画面で読んだ。verify の照合 B が画像の書き起こし pdf-samples.json と突き合わせる)
export const BURN = { moth: ['MO', 'TH'], tufr: ['TU', 'FR'] };
export const BURN_JA = { moth: '月・木', tufr: '火・金' };
export const NEW_YEAR_OFF = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
// 年末年始の囲みにある文字 (放生津地区② を除く全 PDF に現れることを確かめる)
export const BURN_TEXT = ['祝日・休日も収集します', '1月3日)は除きます'];

// 大島地区の表の最後の行「資源回収 第1日曜日 上記全域」。品目の記号は無く、すぐ上の横断見出しの行に
// 「缶・びん・ペットボトル・紙製容器包装・ダンボール・牛乳パック・新聞紙・雑誌」とある。
// 語彙の 4 種に置く (ダンボール・牛乳パック・新聞紙・雑誌は paper に含める。利用者向けの説明は meta.yaml の notices)
export const OSHIMA_RESOURCE = {
  cats: ['beverage_can', 'glass_bottle', 'pet_bottle', 'paper'],
  span: '缶・びん・ペットボトル・紙製容器包装・ダンボール・牛乳パック・新聞紙・雑誌',
  label: '資源回収',
};

// 中伏木 (表の行が無い PDF の見出しの地区)、放生津② の行の外の地区 などの扱いは meta.yaml。
//
// コース。rows = その PDF の表の行番号 (extract.py の出力順、0 起点)。burn = 燃えるごみの曜日 (null = 資料に無い)。
// areas = [名前, 注記, 注記の理由]。名前は PDF の表記どおり (全角数字はそのまま)。
// missing = その地区が表か囲みのどちらかにしか無いときの注記 (area の note の後ろに足す)
const NO_TABLE = '燃えないごみ・資源・プラスチックの日は、このカレンダーの表に名前が無く分からない。市 (環境課) に確かめてください';
// 囲み (燃えるごみ) は町名、表 (燃えないごみ・資源) は自治会名で書かれていて、名前がそのままでは合わない所。
// 同じ所とみなして 1 つのコースにする。名前は「町名（自治会名）」とし、どちらでも探せるようにする。判断と根拠は meta.yaml。
// 囲みの町名は BURN_BOX、表の自治会名は NAME_IN_PDF で、PDF の文字にあることを build が確かめる。
const matched = (cho, jichikai, judged, why) => [`${cho}（${jichikai}）`,
  `資料では、燃えるごみは「${cho}」、燃えないごみ・資源は「${jichikai}」と名前が違います。${judged}とみなしました。市 (環境課) に確かめてください`, why];
const HOJOZU_WHY = '燃えるごみの欄にこの自治会の名前は無く、燃えないごみ・リサイクル物の表に「放生津町」は無い。放生津町は山王町・中町・奈呉町の 3 つの旧町からなる (ウィキペディア「放生津」) ので、放生津町の 火・金 を当てた';
const CHOTOKUJI_WHY = '燃えるごみの欄に南長徳寺自治会1区の名前は無い。燃えないごみ・リサイクル物の表では本町一丁目と同じ行にあり、南長徳寺公民館の住所も本町1丁目なので、本町一丁目の 火・金 を当てた。月・木 の欄にある「西新湊（南長徳寺自治会の一部）」は、表でも別の行に書かれている';
const NINOMARU_WHY = '燃えるごみの欄にも燃えないごみ・リサイクル物の表にも、二の丸の付く名前は 1 つしかない。令和6年度のカレンダーでは、表のほうも「二の丸町」だった';
export const COURSES = [
  // 新湊地区: 表は 2 行ずつ (第2・第4 の同じ曜日)。燃えるごみは囲み
  { id: 'shinminato-1-tufr', pdf: 'shinminato', rows: [0, 1], burn: 'tufr', areas: [['中央町', '放生津地区②のカレンダーにも中央町の表があり、プラスチックの日が違う (②は毎週月曜)。市に確かめてください'], ['桜町']] },
  { id: 'shinminato-1-moth', pdf: 'shinminato', rows: [0, 1], burn: 'moth', areas: [['緑町']] },
  { id: 'shinminato-2-tufr', pdf: 'shinminato', rows: [2, 3], burn: 'tufr', areas: [['本町二丁目'], ['本町三丁目']] },
  { id: 'shinminato-2-moth', pdf: 'shinminato', rows: [2, 3], burn: 'moth', areas: [['善光寺自治会']] },
  { id: 'shinminato-3-tufr', pdf: 'shinminato', rows: [4, 5], burn: 'tufr', areas: [['本町一丁目']] },
  // ID の「-x」は、燃えるごみの曜日を不明としていたときのまま (購読 URL を変えないため。shinminato-4-x・hojyozu-2-x・hojyozu-3-x も同じ)
  { id: 'shinminato-3-x', pdf: 'shinminato', rows: [4, 5], burn: 'tufr', areas: [matched('本町一丁目', '南長徳寺自治会1区', '南長徳寺自治会1区は本町一丁目の中', CHOTOKUJI_WHY)] },
  { id: 'shinminato-4-x', pdf: 'shinminato', rows: [6, 7], burn: 'tufr', areas: [matched('放生津町', '奈呉町自治会', '奈呉町自治会は放生津町の中', HOJOZU_WHY)] },
  { id: 'shinminato-5-tufr', pdf: 'shinminato', rows: [8, 9], burn: 'tufr', areas: [['港町']] },
  { id: 'shinminato-6-tufr', pdf: 'shinminato', rows: [10, 11], burn: 'tufr', areas: [['庄川本町']] },
  { id: 'shinminato-6-moth', pdf: 'shinminato', rows: [10, 11], burn: 'moth', areas: [['西新湊（南長徳寺自治会の一部）']] },
  // 放生津地区①
  { id: 'hojyozu-1-moth', pdf: 'hojyozu', rows: [0, 1, 2, 3], burn: 'moth', areas: [['海王町'], ['越の潟町'], ['八幡町二丁目'], ['八幡町三丁目']] },
  { id: 'hojyozu-1-tufr', pdf: 'hojyozu', rows: [0, 1, 2, 3], burn: 'tufr', areas: [['八幡町一丁目']] },
  { id: 'hojyozu-2-x', pdf: 'hojyozu', rows: [4, 5, 6, 7], burn: 'tufr', areas: [matched('放生津町', '中町自治会', '中町自治会は放生津町の中', HOJOZU_WHY)] },
  { id: 'hojyozu-3-x', pdf: 'hojyozu', rows: [8, 9, 10, 11], burn: 'tufr', areas: [matched('放生津町', '山王町自治会', '山王町自治会は放生津町の中', HOJOZU_WHY)] },
  // ID は、二の丸町が燃えるごみだけのコースだったときのまま (購読 URL を変えないため)
  { id: 'hojyozu-burn-moth', pdf: 'hojyozu', rows: [4, 5, 6, 7], burn: 'moth', areas: [matched('二の丸町', '二の丸自治会', '同じ所', NINOMARU_WHY)] },
  { id: 'hojyozu-burn-tufr', pdf: 'hojyozu', rows: [], burn: 'tufr', areas: [['荒屋本町自治会']], missing: NO_TABLE },
  // 放生津地区② (アウトライン化した PDF。行の中身は H2 に書き起こし)
  { id: 'hojyozu2-tatemachi', pdf: 'hojyozu2', rows: [0, 1, 2, 3], burn: 'moth', areas: [['立町']] },
  { id: 'hojyozu2-chuomachi', pdf: 'hojyozu2', rows: [4, 5, 6, 7], burn: 'tufr', areas: [['中央町', '新湊地区のカレンダーにも中央町の表があり、プラスチックの日が違う (新湊は第2・第4月曜だけ)。市に確かめてください']] },
  { id: 'hojyozu2-nakashinminato', pdf: 'hojyozu2', rows: [8, 9, 10, 11], burn: 'moth', areas: [['中新湊']] },
  { id: 'hojyozu2-burn-moth', pdf: 'hojyozu2', rows: [], burn: 'moth', areas: [['獅子絵田自治会']], missing: NO_TABLE },
  // 作道・片口・堀岡・七美地区 (燃えるごみの囲みに地区名が無く、全体が 月・木)
  { id: 'tsukurimichi', pdf: 'tsukurimichi', rows: [0, 1, 2, 3], burn: 'moth', areas: [['作道']] },
  { id: 'kataguchi', pdf: 'tsukurimichi', rows: [4, 5, 6, 7], burn: 'moth', areas: [['片口']] },
  { id: 'horioka', pdf: 'tsukurimichi', rows: [8, 9, 10, 11], burn: 'moth', areas: [['堀岡']] },
  { id: 'shichimi', pdf: 'tsukurimichi', rows: [12, 13, 14, 15], burn: 'moth', areas: [['七美']] },
  // 中伏木・海老江・本江・塚原地区 (囲みに地区名が無く、全体が 火・金)
  { id: 'ebie', pdf: 'nakahushiki', rows: [0, 1, 2, 3], burn: 'tufr', areas: [['海老江']] },
  { id: 'shoseimachi-hongo', pdf: 'nakahushiki', rows: [4, 5, 6, 7], burn: 'tufr', areas: [['庄西町一丁目'], ['庄西町二丁目'], ['本江']] },
  { id: 'tsukahara', pdf: 'nakahushiki', rows: [8, 9, 10, 11], burn: 'tufr', areas: [['塚原']] },
  // 下地区
  { id: 'shimo', pdf: 'shimo', rows: [0, 1, 2, 3], burn: 'tufr', areas: [['下地区']] },
  // 三ケ・橋下条・金山地区。夢美野は三ケ地区の中の町 (表の「三ケ地区（夢美野を除く）」から)
  { id: 'sanga', pdf: 'sanga', rows: [0, 1, 6, 7, 8, 9], burn: 'tufr', areas: [['三ケ地区（夢美野を除く）']] },
  { id: 'yumemino', pdf: 'sanga', rows: [4, 5, 10, 11, 12, 13], burn: 'tufr', areas: [['夢美野', '三ケ地区']] },
  { id: 'hashigejyo-kanayama', pdf: 'sanga', rows: [2, 3, 6, 7, 8, 9], burn: 'moth', areas: [['橋下条地区'], ['金山地区']] },
  // 戸破地区
  { id: 'hibari', pdf: 'hibari', rows: [0, 1, 8, 9, 10, 11], burn: 'moth', areas: [['戸破地区', 'さくら町・元町・中央通り１丁目（線路以南）・若葉町・南通り・栄町・宝町・新栄町を除く']] },
  { id: 'hibari-sakuramachi', pdf: 'hibari', rows: [2, 3, 8, 9, 10, 11], burn: 'tufr', areas: [['さくら町', '戸破地区']] },
  { id: 'hibari-motomachi', pdf: 'hibari', rows: [4, 5, 8, 9, 10, 11], burn: 'tufr', areas: [['元町', '戸破地区'], ['中央通り１丁目（線路以南）', '戸破地区']] },
  { id: 'hibari-wakabamachi', pdf: 'hibari', rows: [6, 7, 8, 9, 10, 11], burn: 'moth', areas: [['若葉町', '戸破地区'], ['南通り', '戸破地区'], ['栄町', '戸破地区'], ['宝町', '戸破地区'], ['新栄町', '戸破地区']] },
  // 黒河・池多・大江地区
  { id: 'kurokawa-ikeda', pdf: 'kurokawa', rows: [0, 1, 4, 5, 6, 7], burn: 'moth', areas: [['黒河地区'], ['池多地区']] },
  { id: 'ogo', pdf: 'kurokawa', rows: [2, 3, 8, 9, 10, 11], burn: 'tufr', areas: [['大江地区']] },
  // 太閤山・中太閤山・南太閤山地区
  { id: 'taikoyama', pdf: 'taikoyama', rows: [0, 1, 4, 5, 6, 7], burn: 'tufr', areas: [['太閤山地区'], ['中太閤山１～６丁目']] },
  { id: 'nakataikoyama-7', pdf: 'taikoyama', rows: [2, 3, 4, 5, 6, 7], burn: 'moth', areas: [['中太閤山７～１７丁目']] },
  { id: 'minamitaikoyama', pdf: 'taikoyama', rows: [2, 3, 8, 9, 10, 11], burn: 'moth', areas: [['南太閤山地区']] },
  // 大門地区（北部）: 表は全体で 1 組、燃えるごみは全体が 月・木
  { id: 'daimon-north', pdf: 'daimonN', rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], burn: 'moth', areas: [
    ...['西町', '中町', '田町', '文京町', '雄神町', '倉町', '枇杷首', '錦町', '栄町', '旭町', '庄和町', '幸町', '緑ヶ丘', '雇用促進住宅'].map((n) => [n, '大門地区']),
    ...['二口', '二口南', '中村', '柳町', '大門本江', '棚田', '安吉', '本田', '下若', 'あおば台'].map((n) => [n, '二口地区']),
    ['土合（北部）', '浅井地区。資料は「土合北部のみ」。北部の範囲は資料に無い。北部以外は大門地区（南部）のカレンダー'],
  ] },
  // 大門地区（南部）: 表は全体で 1 組、燃えるごみは全体が 火・金
  { id: 'daimon-south', pdf: 'daimonS', rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], burn: 'tufr', areas: [
    ...['西広上', '広上', '上条', '島', '上条団地', '堀内', '下条', 'ほたる野'].map((n) => [n, '浅井地区']),
    ['土合', '浅井地区。北部は大門地区（北部）のカレンダー (資料は「土合北部のみ」)。北部の範囲は資料に無い'],
    ...['牧田', '西村', '本村', '松原', '宮新田', '山ノ谷', '新田', '大久保', '竹原', '梅木', '荒町', '円池', '布目沢', '小泉'].map((n) => [n, '櫛田地区']),
    ...['水戸田', '生源寺', '市井', '若林', '竹鼻', '開口', '藤巻'].map((n) => [n, '水戸田地区']),
  ] },
  // 大島地区①: 行 13 は「資源回収 第1日曜日 上記全域」
  { id: 'oshima1-a', pdf: 'oshima1', rows: [0, 1, 2, 3, 4, 5, 13], burn: 'moth', areas: [['小林'], ['小島１区（１１班を除く）'], ['中野社宅'], ['さくら台']] },
  { id: 'oshima1-b', pdf: 'oshima1', rows: [6, 7, 8, 9, 10, 11, 13], burn: 'tufr', areas: [['常磐町'], ['西園'], ['新町'], ['三島野'], ['新富町'], ['小島１区（１１班）']] },
  { id: 'oshima1-c', pdf: 'oshima1', rows: [6, 7, 8, 9, 10, 11, 13], burn: 'moth', areas: [['小島２～４区']] },
  // 大島地区②
  { id: 'oshima2-a-tufr', pdf: 'oshima2', rows: [0, 1, 2, 3, 4, 5, 13], burn: 'tufr', areas: [['赤井'], ['鳥取'], ['南高木'], ['北高木'], ['八塚'], ['市営住宅（赤井）']] },
  { id: 'oshima2-a-moth', pdf: 'oshima2', rows: [0, 1, 2, 3, 4, 5, 13], burn: 'moth', areas: [['土田'], ['中野（1～15班）'], ['神田']] },
  { id: 'oshima2-b-tufr', pdf: 'oshima2', rows: [6, 7, 8, 9, 10, 11, 13], burn: 'tufr', areas: [['今開発'], ['本開発'], ['新開発']] },
  { id: 'oshima2-b-moth', pdf: 'oshima2', rows: [6, 7, 8, 9, 10, 11, 13], burn: 'moth', areas: [['若杉'], ['大島北野'], ['中野（１６～２６班）']] },
];

// 地区名の確かめ方。build は「名前 (空白を除き NFKC)」が PDF の文字に現れることを確かめる。
// 表記を整えた名前は、PDF での表記をここに書く (その文字列が現れることを確かめる)
export const NAME_IN_PDF = {
  '小島１区（１１班を除く）': '小島１区（１１班）は除く',
  '土合（北部）': '土合北部のみ',
  '中太閤山１～６丁目': '中太閤山１～６丁目',
  '市営住宅（赤井）': '市営住宅(赤井)',
  '二の丸町（二の丸自治会）': '二の丸自治会',
  '放生津町（中町自治会）': '中町自治会',
  '放生津町（山王町自治会）': '山王町自治会',
  '放生津町（奈呉町自治会）': '奈呉町自治会',
  '本町一丁目（南長徳寺自治会1区）': '南長徳寺自治会1区',
};

// 囲み (燃えるごみ) にも名前があることを確かめる組。囲みは表の左の領域 (x < 表の左端) の文字。
// 名前が囲みに無い PDF (作道…・中伏木…・大門北/南 の全域指定) は WHOLE に書く
export const BURN_BOX = {
  shinminato: { moth: ['緑町', '善光寺自治会', '西新湊', '南長徳寺自治会の一部'], tufr: ['本町一丁目', '本町二丁目', '本町三丁目', '中央町', '桜町', '放生津町', '庄川本町', '港町'] },
  hojyozu: { moth: ['海王町', '越の潟町', '八幡町二丁目・八幡町三丁目', '二の丸町'], tufr: ['八幡町一丁目', '荒屋本町自治会', '放生津町'] },
  sanga: { moth: ['橋下条地区', '金山地区'], tufr: ['三ケ地区'] },
  hibari: { moth: ['戸破地区', 'さくら町を除く', '元町を除く', '中央通り1丁目(線路以南)を除く'], tufr: ['さくら町', '元町', '中央通り1丁目(線路以南)'] },
  kurokawa: { moth: ['黒河地区', '池多地区'], tufr: ['大江地区'] },
  taikoyama: { moth: ['中太閤山7~17丁目', '南太閤山地区'], tufr: ['太閤山地区', '中太閤山1~6丁目'] },
  oshima1: { moth: ['小林', '小島1区(11班は除く)', '小島2~4区', '中野社宅', 'さくら台'], tufr: ['常磐町', '西園', '新町', '三島野', '新富町', '小島1区11班'] },
  oshima2: { moth: ['土田', '中野', '若杉', '大島北野', '神田'], tufr: ['赤井', '鳥取', '南高木', '北高木', '八塚', '市営住宅(赤井)', '今開発', '本開発', '新開発'] },
  daimonN: { moth: ['大門地区', '二口地区', '浅井地区', '土合北部のみ'] },
  daimonS: { tufr: ['浅井地区', '櫛田地区', '水戸田地区'] },
  shimo: { tufr: ['下地区'] },
  tsukurimichi: { moth: [] },
  nakahushiki: { tufr: [] },
};
// 囲みの曜日の見出し (その PDF の囲みにある曜日だけ)。WHOLE の PDF は 1 つだけ
export const BURN_BOX_WHOLE = ['tsukurimichi', 'nakahushiki', 'daimonN', 'daimonS', 'shimo'];

// 隠れた文字: 中伏木… の 1 月の欄の上端に「12/26」がある (下のマスの塗りに覆われて見えない。描くと点)。
// 前の版の名残と見て読まない。これ以外の隠れた文字が出たら止まる
export const HIDDEN_OK = [
  ['nakahushiki', 3, 1, '12/26'],
  ['nakahushiki', 5, 1, '12/26'],
];

// 注記の誤記。資料は直さず、読み方だけここに書く (meta.yaml にも記録)。
// 下地区 第2木曜日の注記は「２月は ２月は4日」(画面でもそう見える)。日付の欄は 4 (桃色)、第1木曜日の注記は「２月は ２月11日」
// で、2 月の第1・第2木曜日を入れ替えたもの。「2月は2月4日」と読む
export const NOTE_TYPO = [['shimo', 1, '2月は2月は4日', '2月は2月4日']];

// 放生津地区② の表 (画面で読んだもの)。dates は 4 月 … 3 月。「4/30」は 5 月の欄に 4 月 30 日。
// notes は曜日の欄の赤字 (振替の注記)。PDF の文字の層にも注記の文字は残っていて (一部の数字が抜けている)、
// build がそれとも突き合わせる
export const H2 = [
  { label: '第1水曜日', dates: '1 8 3 1 5 2 7 4 2 6 3 3', cats: ['non_burnable', 'plastic', 'beverage_can', 'paper'], notes: ['5月は5月8日'] },
  { label: '第2水曜日', dates: '8 13 10 8 12 9 14 11 9 13 10 10', cats: ['plastic'], notes: [] },
  { label: '第3水曜日', dates: '15 20 17 15 19 16 21 18 16 20 17 17', cats: ['non_burnable', 'plastic', 'glass_bottle', 'pet_bottle'], notes: [] },
  // 注記の 5pt 下に、画面には出ない赤字の文字「月は月日」が文字の層にだけある (描いても見えない)。読まない
  { label: '第4水曜日', dates: '22 27 24 22 26 30 28 25 23 27 24 24', cats: ['plastic'], notes: ['9月は9月30日'], residue: ['月は月日'] },
  { label: '第1月曜日', dates: '6 4/30 1 6 3 7 5 2 7 4 1 1', cats: ['plastic'], notes: ['5月は4月30日'] },
  { label: '第2月曜日', dates: '13 11 8 13 10 14 13 9 14 12 8 8', cats: ['non_burnable', 'plastic', 'beverage_can', 'paper'], notes: ['10月は10月13日', '1月は1月12日'] },
  { label: '第3月曜日', dates: '20 18 15 21 17 24 19 16 21 18 15 15', cats: ['plastic'], notes: ['7月は7月21日', '9月は9月24日'] },
  { label: '第4月曜日', dates: '27 25 22 27 24 28 26 24 28 25 22 23', cats: ['non_burnable', 'plastic', 'glass_bottle', 'pet_bottle'], notes: ['11月は11月24日', '3月は3月23日'] },
  { label: '第1金曜日', dates: '3 1 5 3 7 4 2 6 4 4 5 5', cats: ['non_burnable', 'plastic', 'beverage_can', 'paper'], notes: ['1月は1月4日'] },
  { label: '第2金曜日', dates: '10 8 12 10 14 11 9 13 11 8 12 12', cats: ['plastic'], notes: [] },
  { label: '第3金曜日', dates: '17 15 19 17 21 18 16 20 18 15 19 19', cats: ['non_burnable', 'plastic', 'glass_bottle', 'pet_bottle'], notes: [] },
  { label: '第4金曜日', dates: '24 22 26 24 28 25 23 27 25 22 26 26', cats: ['plastic'], notes: [] },
];

// ABR (町字マスター) で読みと町字 ID を付けない名前。表の名前が町字 (大字) と同じ字でも、地区 (学校区や
// 自治会の集まり) を指していて町字より広い/狭いと読めるもの。町字 ID を付けると範囲を言い過ぎる
export const NO_ABR = new Set(['作道', '片口', '堀岡', '七美', '海老江', '本江', '塚原', '中野社宅']);
// ABR の郵便番号の先頭 (同じ名前の町字が市内の別の所にあっても取り違えないように)
export const POST_PREFIX = {
  shinminato: ['934'], hojyozu: ['934'], hojyozu2: ['934'], tsukurimichi: ['933', '934'], nakahushiki: ['933', '934'], shimo: ['933'],
  sanga: ['93903'], hibari: ['93903'], kurokawa: ['93903'], taikoyama: ['93903'],
  daimonN: ['93902'], daimonS: ['93902', '93904'], oshima1: ['93902'], oshima2: ['93902'],
};
