// 氷見市 ごみ収集日程の一次ソース定義。
//
// 日程の本体は市公式「令和8年度ごみ収集計画表」(R8gomisyuusyuukeikaku.pdf、1 ページ)。
// 収集地区 29 行 × (燃やせるごみ・燃やせないごみ・資源ごみ 2 列) の曜日規則と、
// 「年2回収集するごみ」の日付 2 個 × 29 行が載る。
//
// 市のサイト (www.city.himi.toyama.jp) にはこの作業環境から接続できない (プロキシが拒否する)。
// そこで、ブラウザで表示した PDF を 200% に拡大して目視で転記し、印刷どおりの文字列で下に持つ。
// PDF にはテキスト層があるので、PDF の現物が届いたら verify.mjs がテキスト層と転記を突き合わせ、
// SHA-256 を記録する (README「読み取りの 2 系統」)。
//
// 祝日は「国民の祝日や休日は通常どおり収集」なので祝日の資料は要らない。
// 年末年始 (1/1〜1/3 休み、神代地区の資源ごみだけ 1/10 に振替) は計画表の下の注意書きと枠にある。
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, 'cache');
// 市の PDF の現物を置く場所 (市のサイトに届く環境で取得して push したもの)
export const RESEARCH = join(HERE, '../../../municipalities/toyama/himi/research');

export const PERIOD = '2026-04--2027-03';
export const FISCAL_YEAR = 2026;
export const EDITION_JA = '令和8年度ごみ収集計画表';

export const INDEX_URL = 'https://www.city.himi.toyama.jp/gyosei/kurashi/gomi_kankyo/1/3098.html';
export const SCHEDULE_PDF = 'https://www.city.himi.toyama.jp/material/files/group/18/R8gomisyuusyuukeikaku.pdf';
// 品目の資料 (生成には使わない):「家庭ごみの分け方と出し方」(平成30年3月、52 ページの画像 PDF)
export const BOOKLET_PDF = 'https://www.city.himi.toyama.jp/material/files/group/18/65294864.pdf';

export const FILES = { schedule: 'R8gomisyuusyuukeikaku.pdf' };

// PDF の現物を確かめたら SHA-256 をここに書く (verify.mjs が照合する)。まだ現物が無いので null
export const SCHEDULE_PDF_SHA256 = '92678e29931ccbc09811f13da68bbcac09d8feed870e25d160a0278d32b6dd48';

// ── 以下、画像からの転記 (印刷どおり。正規化しない) ──

export const TITLE = '令和8年度ごみ収集計画表';

// 表の見出し (列の順)
export const HEADER = [
  '収集地区名',
  '燃やせるごみ（毎週）',
  '燃やせないごみ（毎月）',
  '資源ごみ（毎月）／缶・びん・紙製容器包装・段ボール・新聞紙・雑誌類',
  '資源ごみ（毎月）／プラスチック製容器包装',
  '年２回収集するごみ収集日／１回目',
  '年２回収集するごみ収集日／２回目',
];

// 収集地区。行は印刷の順。towns は「収集地区名」の欄を「・」で切ったもの (2 段の行は続けて並べる)。
// 年2回の日付は印刷どおり (曜日つき)。赤字の日付 (9月23日・11月3日・5月4日) は祝日。
export const TABLE = [
  { district: '旧町地区', towns: ['岩上', '村上', '上伊勢', '下伊勢', '南上', '南中', '南下', '仕切', '川原', '朝日南部'], burnable: '火・金', nonBurnable: '第２・４月', resource: '第２月', plastic: '第２・４月', twice: ['４月２７日（月）', '９月２８日（月）'] },
  { district: '旧町地区', towns: ['中伊勢', '地蔵町', '朝日北部', '湊', '中町', '浜町', '本川', '入船'], burnable: '月・木', nonBurnable: '第２・４水', resource: '第２水', plastic: '第２・４水', twice: ['４月２２日（水）', '９月２３日（水）'] },
  { district: '旧町地区', towns: ['鞍川裏出', '鞍川表出', '高砂', '御座町', '田町', '七軒町'], burnable: '火・金', nonBurnable: '第２・４水', resource: '第４水', plastic: '第２・４水', twice: ['４月８日（水）', '９月９日（水）'] },
  { district: '旧町地区', towns: ['新町', '今町', '向島', '加納町', '宗源寺', '有磯地区'], burnable: '水・土', nonBurnable: '第２・４火', resource: '第２火', plastic: '第２・４火', twice: ['５月２６日（火）', '１０月２７日（火）'] },
  { district: '旧町地区', towns: ['池田町', '北加納（栄町住宅を含む）', '新道', '間島'], burnable: '月・木', nonBurnable: '第２・４火', resource: '第４火', plastic: '第２・４火', twice: ['５月１２日（火）', '１０月１３日（火）'] },
  { district: '旧町地区', towns: ['諏訪野'], burnable: '水・土', nonBurnable: '第１・３木', resource: '第１木', plastic: '第１・３木', twice: ['５月２１日（木）', '１０月１５日（木）'] },
  { district: '旧町地区', towns: ['大野新', '沖布', '加納'], burnable: '火・金', nonBurnable: '第１・３水', resource: '第３水', plastic: '第１・３水', twice: ['６月３日（水）', '１１月４日（水）'] },
  { district: '旧町地区', towns: ['上稲積', '下稲積'], burnable: '水・土', nonBurnable: '第１・３木', resource: '第３木', plastic: '第１・３木', twice: ['６月４日（木）', '１１月５日（木）'] },
  { district: '窪地区', towns: ['窪', '松田江'], burnable: '水・土', nonBurnable: '第１・３火', resource: '第１火', plastic: '第１・３火', twice: ['４月２１日（火）', '９月１５日（火）'] },
  { district: '窪地区', towns: ['柳田'], burnable: '水・土', nonBurnable: '第１・３火', resource: '第３火', plastic: '第１・３火', twice: ['６月２日（火）', '１１月３日（火）'] },
  { district: '窪地区', towns: ['園'], burnable: '水・土', nonBurnable: '第２・４月', resource: '第４月', plastic: '第２・４月', twice: ['４月１３日（月）', '９月１４日（月）'] },
  { district: '宮田地区', towns: ['島尾'], burnable: '月・木', nonBurnable: '第１金', resource: '第３金', plastic: '第１・３金', twice: ['４月３日（金）', '９月４日（金）'] },
  { district: '宮田地区', towns: ['宮田', '上泉', '下田子', '上田子', '小竹', '泉の杜'], burnable: '月・木', nonBurnable: '第１・３金', resource: '第３金', plastic: '第１・３金', twice: ['４月３日（金）', '９月４日（金）'] },
  { district: '十二町地区', towns: ['上十二町', '下十二町', '万尾', '川尻', '海津', '下久津呂', '上久津呂', '粟原', '中谷内', '西朴木'], burnable: '月・木', nonBurnable: '第２・４金', resource: '第４金', plastic: '第２・４金', twice: ['５月８日（金）', '１０月９日（金）'] },
  { district: '布勢地区', towns: ['布施', '深原', '城飯久保', '寺飯久保', '飯久保新町', '上矢田部', '下矢田部', '三田窪'], burnable: '月・木', nonBurnable: '第２・４金', resource: '第２金', plastic: '第２・４金', twice: ['４月２４日（金）', '９月２５日（金）'] },
  { district: '神代地区', towns: ['大浦', '大浦新町', '堀田', '神代', '蒲田', '矢方'], burnable: '月・木', nonBurnable: '第１・３金', resource: '第１金', plastic: '第１・３金', twice: ['４月１７日（金）', '９月１８日（金）'] },
  { district: '仏生寺地区', towns: ['惣領', '鞍骨', '鉾根', '寺中', '大窪', '脇之谷内', '大覚口', '上中', '吉池', '上原', '細越'], burnable: '月・木', nonBurnable: '第２・４金', resource: '第２金', plastic: '第２・４金', twice: ['５月２２日（金）', '１０月２３日（金）'] },
  { district: '上庄地区', towns: ['大野', '泉', '中尾', '柿谷', '七分一'], burnable: '火・金', nonBurnable: '第１・３木', resource: '第３木', plastic: '第１・３木', twice: ['６月４日（木）', '１１月５日（木）'] },
  { district: '上庄地区', towns: ['上田', '中村'], burnable: '火・金', nonBurnable: '第１・３月', resource: '第３月', plastic: '第１・３月', twice: ['６月１日（月）', '１１月２日（月）'] },
  { district: '熊無地区', towns: ['谷屋', '新保', '論田', '熊無'], burnable: '水・土', nonBurnable: '第１・３月', resource: '第３月', plastic: '第１・３月', twice: ['６月１日（月）', '１１月２日（月）'] },
  { district: '速川地区', towns: ['小窪', '田江', '早借', '小久米', '日詰', '日名田', '三尾', '床鍋', '葛葉'], burnable: '水・土', nonBurnable: '第１・３月', resource: '第３月', plastic: '第１・３月', twice: ['５月４日（月）', '１０月５日（月）'] },
  { district: '久目地区', towns: ['久目', '触坂', '桑院', '赤毛', '土倉', '坪池', '棚懸', '一の島', '上岩瀬', '下岩瀬', '老谷', '見内'], burnable: '水・土', nonBurnable: '第１・３月', resource: '第１月', plastic: '第１・３月', twice: ['５月１８日（月）', '１０月１９日（月）'] },
  { district: '余川地区', towns: ['余川'], burnable: '水・土', nonBurnable: '第１・３木', resource: '第１木', plastic: '第１・３木', twice: ['５月２１日（木）', '１０月１５日（木）'] },
  { district: '碁石地区', towns: ['上余川', '寺尾', '懸札', '吉懸', '一刎', '味川'], burnable: '水・土', nonBurnable: '第１・３木', resource: '第１木', plastic: '第１・３木', twice: ['５月２１日（木）', '１０月１５日（木）'] },
  { district: '八代地区', towns: ['吉滝', '磯辺', '針木', '城戸', '中田浦', '村木', '小滝', '国見', '胡桃'], burnable: '火・金', nonBurnable: '第１・３水', resource: '第３水', plastic: '第１・３水', twice: ['４月１日（水）', '９月２日（水）'] },
  { district: '阿尾地区', towns: ['阿尾', '指崎', '森寺', '北八代（見田窪）'], burnable: '火・金', nonBurnable: '第１・３水', resource: '第１水', plastic: '第１・３水', twice: ['４月１５日（水）', '９月１６日（水）'] },
  { district: '薮田地区', towns: ['薮田', '小杉', '泊'], burnable: '火・金', nonBurnable: '第１・３水', resource: '第１水', plastic: '第１・３水', twice: ['５月２０日（水）', '１０月２１日（水）'] },
  { district: '宇波地区', towns: ['宇波', '脇方', '小境', '大境', '白川', '下戸津宮', '上戸津宮', '大窪'], burnable: '火・金', nonBurnable: '第２・４木', resource: '第２木', plastic: '第２・４木', twice: ['５月２８日（木）', '１０月２２日（木）'] },
  { district: '女良地区', towns: ['姿', '中田', '中波', '脇', '平の山', '長坂', '平沢', '吉岡', '平'], burnable: '火・金', nonBurnable: '第２・４木', resource: '第４木', plastic: '第２・４木', twice: ['４月９日（木）', '９月１０日（木）'] },
];

// 表の下の注意書き (日程に効く文)
export const RULE_LINES = [
  '１月１日から１月３日まではすべての収集を休みます。なお、資源ごみに限り下記の日程で振替収集を行います。',
  'それ以外の国民の祝日や休日は通常どおり収集を行います。',
];

// 枠「１月１日〜１月３日「資源ごみ」収集休みの振替収集について」
export const MAKEUP = {
  title: '１月１日〜１月３日「資源ごみ」収集休みの振替収集について',
  target: '神代地区（大浦・大浦新町・堀田・神代・蒲田・矢方）',
  items: '缶・びん・紙製容器包装・段ボール・新聞紙・雑誌類・プラスチック製容器包装',
  date: '１月１０日（日）',
  notes: [
    '※いつもどおり決められた時間までに出してください。（臨時対応のため回収時間が普段より前後する場合がありますのでご協力をお願いたします。）',
    '※「燃やせないごみ」は出せませんので特にご注意ください。',
    '※１月１０日（日）は処理施設（リサイクルプラザ 氷見市新保２５番地１ 電話７６−８０２０）に直接持込むこともできます。（市内全地区の方が対象）',
  ],
};

export const FOOTER = [
  'ご不明な点は、環境保全課（７４−８０８２）にお問い合わせください。',
  '※社宅・集合住宅等にお住いの方は、収集日・分別方法などが異なる場合があります。ご不明な場合は大家さんなどにご確認ください。',
];

// 列 → 正典語彙。
// 資源ごみの「缶・びん・紙製容器包装・段ボール・新聞紙・雑誌類」は 1 つの列 (同じ日) なので、
// 缶 = beverage_can、びん = glass_bottle、紙製容器包装・段ボール・新聞紙・雑誌類 = paper に分ける
// (表示名は taxonomy.yaml で市の品目名にする。括り名「資源ごみ」は groups)。
// 「年２回収集するごみ」(小型家電・金属・水銀ごみ・大型プラスチック製品) は metal に当て、表示名を市の区分名にする。
export const COLUMN_MAP = {
  burnable: ['burnable'],
  nonBurnable: ['non_burnable'],
  resource: ['beverage_can', 'glass_bottle', 'paper'],
  plastic: ['plastic'],
  twice: ['metal'],
};
// 振替の枠の「収集対象物」が、列の品目と一致すること (build で確かめる)
export const MAKEUP_ITEMS_OF = { resource: '缶・びん・紙製容器包装・段ボール・新聞紙・雑誌類', plastic: 'プラスチック製容器包装' };

// course YAML の rules 出力順 (決定的に保つため固定)
export const CAT_ORDER = ['burnable', 'non_burnable', 'beverage_can', 'glass_bottle', 'paper', 'plastic', 'metal'];
