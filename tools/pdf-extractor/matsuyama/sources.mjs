// 松山市 ごみ収集日程の一次ソース定義。
//
// 日程の本体は市公式「地区別ごみカレンダー（令和8年度（2026年度））」の地区別 PDF 43 本
// (清掃課、2026-01 作成。各戸配布の A2 カレンダーと同じもの)。テキスト層があり、
// 1 日 1 マスに品目の文字 (「可燃」「プラ」「休止」など) が書かれている。読み方は extract.py。
//
// 町名 → 地区は「町別地区検索一覧」(HTML 表、あ行〜や・ら・わ行の 8 ページ)。
// 照合用 (生成には使わない): 「ごみ収集曜日一覧表」の英語版 PDF (令和7年版、別組版・テキスト層あり)。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '令和8年度(2026年度) 地区別ごみカレンダー';
export const LG_CODE = '382019';

const BASE = 'https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata';
export const INDEX_URL = `${BASE}/gomicalender/index.html`;
// 地区別 PDF の一覧ページ。PDF の URL はここのリンクから見つける (綴りを組み立てない)
export const CALENDAR_PAGE = `${BASE}/gomicalender/r8gomicaletikubetu.html`;
// 外国語版「ごみ収集曜日一覧表」のページ。英語版 PDF のリンクをここから見つける
export const FOREIGN_PAGE = `${BASE}/gomicalender/garbagecalender.html`;
export const FOREIGN_LINK_TEXT = 'ごみ収集曜日一覧表英語版（English）';
// 町別地区検索一覧 (町名・カナ・ごみカレンダー地区・粗大ごみ申込区分)
export const TOWN_PAGES = ['a', 'ka', 'sa', 'ta', 'na', 'ha', 'ma', 'yarawa']
  .map((k) => ({ url: `${BASE}/chikukensaku-${k}.html`, file: `chikukensaku-${k}.html` }));

export const FILES = {
  calendarPage: 'r8gomicaletikubetu.html',
  foreignPage: 'garbagecalender.html',
  english: 'english.pdf',
};

// コース = 地区別 PDF 1 本。course は「ごみ収集曜日一覧表」(外国語版) の通し番号 (No)。
// 市の資料で地区に番号を振っているのはこの表だけなので、それを下流の識別子に使う (振り直さない)。
// file は PDF のファイル名 (一覧ページのリンクで確かめる)。
// districts は一覧ページのリンクの文字 (「番町地区」の「地区」を除いたもの)。build で一覧ページと突き合わせる。
// en は英語版の Area の欄 (照合で行を引くのに使う)。
// island: 中島地域 (忽那諸島)。可燃ごみ以外は月 2 回の「第n曜ごみ」の日にまとめて出す
export const COURSES = [
  { no: 1, file: '2026bancho.pdf', districts: ['番町'], en: 'Banchō' },
  { no: 2, file: '2026shinonome.pdf', districts: ['東雲'], en: 'Shinonome' },
  { no: 3, file: '2026yasaka.pdf', districts: ['八坂'], en: 'Yasaka' },
  { no: 4, file: '2026soga.pdf', districts: ['素鵞'], en: 'Soga' },
  { no: 5, file: '2026yugun.pdf', districts: ['雄郡'], en: 'Yūgun' },
  { no: 6, file: '2026aratama.pdf', districts: ['新玉'], en: 'Aratama' },
  { no: 7, file: '2026misake.pdf', districts: ['味酒'], en: 'Misake' },
  { no: 8, file: '2026shimizu.pdf', districts: ['清水'], en: 'Shimizu' },
  { no: 9, file: '2026kuwabara.pdf', districts: ['桑原'], en: 'Kuwabara' },
  { no: 10, file: '2026dogo_yuzuki.pdf', districts: ['道後', '湯築'], en: 'Dōgo・Yuzuki' },
  { no: 11, file: '2026mibu.pdf', districts: ['味生'], en: 'Mibu' },
  { no: 12, file: '2026shoseki.pdf', districts: ['生石'], en: 'Shōseki' },
  { no: 13, file: '2026habu.pdf', districts: ['垣生'], en: 'Habu' },
  { no: 14, file: '2026miyamae.pdf', districts: ['宮前'], en: 'Miyamae' },
  { no: 15, file: '2026takahama_mitsuhama.pdf', districts: ['高浜', '三津浜'], en: 'Takahama and Mitsuhama' },
  { no: 16, file: '2026hisaeda.pdf', districts: ['久枝'], en: 'Hisaeda' },
  { no: 17, file: '2026shiomi.pdf', districts: ['潮見'], en: 'Shiomi' },
  { no: 18, file: '2026wake.pdf', districts: ['和気'], en: 'Wake' },
  { no: 19, file: '2026horie.pdf', districts: ['堀江'], en: 'Horie' },
  { no: 20, file: '2026yodo.pdf', districts: ['余土'], en: 'Yodo' },
  { no: 21, file: '2026yura_tomari.pdf', districts: ['由良', '泊'], en: 'Yura・Tomari' },
  { no: 22, file: '2026kume.pdf', districts: ['久米'], en: 'Kume' },
  { no: 23, file: '2026yuyama.pdf', districts: ['湯山'], en: 'Yuyama' },
  { no: 24, file: '2026hiura_gomyo.pdf', districts: ['日浦', '五明'], en: 'Hiura・Gomyō' },
  { no: 25, file: '2026idai.pdf', districts: ['伊台'], en: 'Idai' },
  { no: 26, file: '2026ono.pdf', districts: ['小野'], en: 'Ono' },
  { no: 27, file: '2026ukena.pdf', districts: ['浮穴'], en: 'Ukena' },
  { no: 28, file: '2026ishiihigashi.pdf', districts: ['石井東'], en: 'Ishiihigashi' },
  { no: 29, file: '2026ishiinishi.pdf', districts: ['石井西'], en: 'Ishiinishi' },
  { no: 30, file: '2026kutani.pdf', districts: ['久谷'], en: 'Kutani' },
  { no: 31, file: '2026asanami_namba_masaoka.pdf', districts: ['浅海', '難波', '正岡'], en: 'Asanami・Nanba and Masaoka' },
  { no: 32, file: '2026hojo_tateiwa.pdf', districts: ['北条', '立岩'], en: 'Hōjō・Tateiwa' },
  { no: 33, file: '2026awai_kono.pdf', districts: ['粟井', '河野'], en: 'Awai・Kōno' },
  { no: 34, file: '2026muzuki.pdf', districts: ['睦月'], en: 'Muzuki', island: true },
  { no: 35, file: '2026nogutsuna.pdf', districts: ['野忽那'], en: 'Nogutsuna', island: true },
  { no: 36, file: '2026obama.pdf', districts: ['小浜'], en: 'Obama', island: true },
  { no: 37, file: '2026nakajimaoura.pdf', districts: ['中島大浦'], en: 'Nakajimaōura', island: true },
  { no: 38, file: '2026nagashi_miyano_kounoura.pdf', districts: ['長師', '宮野', '神浦'], en: 'Nagashi・Miyano・Kōnoura', island: true },
  { no: 39, file: '2026uwama_kumata.pdf', districts: ['宇和間', '熊田'], en: 'Uwama・Kumata', island: true },
  { no: 40, file: '2026yoshiki_nyo_hatari_nakajimaawai.pdf', districts: ['吉木', '饒', '畑里', '中島粟井'], en: 'Yoshiki・Nyō・Hatari・Nakajimaawai', island: true },
  { no: 41, file: '2026kaminuwa_motonuwa.pdf', districts: ['上怒和', '元怒和'], en: 'Kaminuwa・Motonuwa', island: true },
  { no: 42, file: '2026tsuwaji.pdf', districts: ['津和地'], en: 'Tsuwaji', island: true },
  { no: 43, file: '2026futagami.pdf', districts: ['二神'], en: 'Futagami', island: true },
];

// PDF の表題 (地区名) が一覧ページの地区名と違う並びのもの。表題は印刷どおり
export const TITLE_ORDER = {
  '2026yura_tomari.pdf': '由良・泊地区',
};

// 松山・北条地域 (本土 33 コース) のマスの文字 → 正典語彙。
// 「金物・ガラス類」(スチール缶・アルミ缶・ガラスびん・割れガラス・刃物・一斗缶など) は 1 区分なので metal 1 語彙
// (表示名「金物・ガラス類」)。「埋立ごみ」(陶磁器・植木鉢・ブロックなど) は non_burnable、
// 「水銀ごみ」(蛍光灯・乾電池・水銀体温計など) は hazardous。
export const MAINLAND_LABELS = {
  可燃: ['burnable'],
  プラ: ['plastic'],
  紙類: ['paper'],
  '金・ガ': ['metal'],
  ペット: ['pet_bottle'],
  埋立: ['non_burnable'],
  水銀: ['hazardous'],
};
// 中島地域の「第n曜ごみ」の凡例の品目名 → 正典語彙 (凡例は PDF から読み、ここに無い語が出たら止める)
export const ISLAND_ITEMS = {
  缶類: 'beverage_can',
  '金物・ガラス類': 'metal',
  埋立: 'non_burnable',
  水銀: 'hazardous',
  粗大ごみ: 'oversized',
  ペットボトル: 'pet_bottle',
  プラスチック製容器包装: 'plastic',
  紙類: 'paper',
  びん類: 'glass_bottle',
};
export const ISLAND_LABELS = { 可燃: ['burnable'] };
// 収集の無い日の印
export const CANCEL_LABEL = '休止';

// course YAML の rules 出力順 (決定的に保つため固定)
export const CAT_ORDER = [
  'burnable', 'plastic', 'pet_bottle', 'paper', 'metal', 'beverage_can', 'glass_bottle',
  'non_burnable', 'hazardous', 'oversized',
];

// 休止の日の注記。カレンダーの書き込み (「10月7日は ごみ収集はありません」など) と英語版の脚注による
export const CANCEL_NOTES = {
  '2026-10-07': '松山地域の秋祭りのため収集なし (カレンダーの書き込み「10月7日は ごみ収集はありません」)',
  '2026-10-12': '北条地域の秋祭りのため収集なし (カレンダーの書き込み「10月12日は ごみ収集はありません」)',
  '2027-01-01': '年始休止',
  '2027-01-02': '年始休止',
  '2027-01-03': '年始休止',
};

// 町別地区検索一覧の町名 → ABR の大字名 (読みと町字 ID を引くためだけ。area の name は市の表記のまま)。
// 表は「勝山1丁目」「高浜1丁目」と書くが、ABR (と表のカナ) では「勝山町」「高浜町」
export const ABR_ALIAS = {
  勝山: '勝山町',
  高浜: '高浜町',
};
