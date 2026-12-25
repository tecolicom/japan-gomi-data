// 砺波市の一次ソースと、その目視転記。
//
// 市のサイト (www.city.tonami.lg.jp) には作業環境 (クラウド) から直接つながらない (2026-12-14)。
// そこでクラウドのブラウザで画面を読み、ここに転記した。原本はリポジトリ管理者の Mac で取得して
// municipalities/toyama/tonami/research/ に置いた。verify.mjs が原本の SHA-256 と、PDF の表 (文字入り) との一致を確かめる。
// 早分かり表 (画像) は別のエージェントがこの転記を見ずに読み直し (blind-transcript.json)、全セル一致を確かめた。
//
// build.mjs はこのファイルだけを入力にする (ネットワークにも cache にも依存しない)。

export const PERIOD = '2026-04--2027-03';
export const EDITION_JA = 'ごみ収集日早分かり表 (2022-10-06 更新) + 令和８年度ごみ収集日の休止及び変更について + 令和８年度冬期 (1月・2月) 収集表';

const UP = 'https://www.city.tonami.lg.jp/wp-content/uploads/';
// research/ に置いた原本 (2026-12-14 取得) の SHA-256。verify.mjs が照合する。市が差し替えたら転記を見直す
export const RESEARCH = '../../../municipalities/toyama/tonami/research';
export const FILES = {
  hayawakari: { file: 'ごみ収集日早分かり表-1-scaled.jpg', sha256: '02a3b044d79a5dee281f55b9edfd3e8ad8b94ab26dea8eec7009b93a1fc7f227' },
  changes: { file: '令和８年度ごみ収集日の休止及び変更について.pdf', sha256: 'fdd6308a4bef55dc4e1e517c8806b66c8382dec0c7a3bdd010b5a95fab84b8ad' },
  winter: { file: '集計R8冬期間の各地区別ごみ収集予定一覧-2.pdf', sha256: '0bced55006f907c3fd39223cc2f21f75255fd6e1f563c89976305b3dddf80ad4' },
  keikaku: { file: 'R8廃棄物処理計画.pdf', sha256: '53e5a931879a6bb6afa0c3c3aba87427a94811081927ffcfaecd70f9eb27f4cb' },
  poster: { file: '最終校正.pdf', sha256: 'b387b3c96087b21e386240369cb1521c92e755ad01a168a12e5293f5cc48590d' },
};

export const URLS = {
  // 一次ソース: 地区ごとの曜日規則 (画像)
  hayawakari: `${UP}ごみ収集日早分かり表-1-scaled.jpg`,
  hayawakariPage: 'https://www.city.tonami.lg.jp/info/3633p/',
  // 令和8年度の休止・変更 (文字入り PDF) と冬期の表 (文字入り PDF)
  changes: `${UP}令和８年度ごみ収集日の休止及び変更について.pdf`,
  winter: `${UP}集計R8冬期間の各地区別ごみ収集予定一覧-2.pdf`,
  changesPage: 'https://www.city.tonami.lg.jp/info/64935p/',
  // 収集頻度 (照合用) と、品目の分け方 (資源ごみの日に出すもの)
  keikaku: `${UP}R8廃棄物処理計画.pdf`,
  poster: `${UP}最終校正.pdf`,
};

// ── 1. ごみ収集日早分かり表 ──
// 表題「砺波市内各地区ごみ収集日早分かり表」。列は 地区名 / (町名) / 可燃ごみ / 資源ごみ / プラスチックごみ。
// 出町地区と油田地区は町ごとに可燃の曜日が違う (行が分かれる)。資源・プラは地区で 1 つ。
// groups[].towns は印刷どおり (括弧の中も含む)。地区名の「地区」は省いた。
// 早分かり表は栴檀野・栴檀山の 1 字目を「梅」(木偏に毎) で印刷している (拡大して確かめた。別の読み取りも同じ)。
// 休止・変更表、冬期収集表、市の地区名はいずれも「栴檀」なので、ここでは「栴檀」と書く (verify.mjs は梅→栴だけを許して照合する)。
export const HAYAWAKARI = [
  {
    district: '出町',
    groups: [
      { key: '火金', burnable: '火・金', towns: ['一番町', '太郎丸中央（一部）', '鍋島', '花園町', '幸町', 'となみ町'] },
      { key: '日火木', burnable: '日・火・木', towns: ['春日町', '緑が丘', '桜木町', '新町', '川原町', '木舟町', '東町', '中町', '西町', '末広町（水道記念碑横）', '上町'] },
      {
        key: '月水金', burnable: '月・水・金',
        towns: ['南町', '新富町', '三島町', '山王町', '旭町', '末広町（砺波税務署裏）', '豊町', '堀田島（Tビレッジ・東部第2・やすらぎ苑・ヴィラフォンティーヌ）', '太郎丸中央（日本海ビル後・太郎丸1丁目共同住宅）'],
      },
      {
        key: '日水', burnable: '日・水',
        towns: ['新富町（総合病院西側県道沿い）', '末広町（地区労会館入口・出町墓地横・サンロード入口・プレシール・メゾンとなみ野）', '神島', '深江', '中神', '若草町', '鷹栖出', '大辻'],
        footnote: '※中神は、アルミ缶のみ第3回収',
      },
      { key: '月木', burnable: '月・木', towns: ['新富町（吉田ホームセンター）', '堀田島（一部）'] },
    ],
    resource: '第4金', plastic: '第2金',
  },
  { district: '庄下', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第4水', plastic: '第2水' },
  { district: '中野', groups: [{ key: '全', burnable: '日・水', towns: ['全地区'] }], resource: '第3水', plastic: '第1水' },
  { district: '五鹿屋', groups: [{ key: '全', burnable: '月・木', towns: ['全地区'] }], resource: '第1水', plastic: '第3水' },
  { district: '東野尻', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第3水', plastic: '第1水' },
  { district: '鷹栖', groups: [{ key: '全', burnable: '日・水', towns: ['全地区'] }], resource: '第2水', plastic: '第4水' },
  { district: '若林', groups: [{ key: '全', burnable: '日・水', towns: ['全地区'] }], resource: '第2水', plastic: '第4水' },
  { district: '林', groups: [{ key: '全', burnable: '日・水', towns: ['全地区'] }], resource: '第2水', plastic: '第4水' },
  { district: '高波', groups: [{ key: '全', burnable: '日・水', towns: ['全地区'] }], resource: '第2水', plastic: '第4水' },
  {
    district: '油田',
    groups: [
      { key: '他', burnable: '月・木', towns: ['下記以外の地区'] },
      { key: '中村全砺', burnable: '日・火・木', towns: ['中村（全砺運輸横）'] },
    ],
    resource: '第4水', plastic: '第2水',
  },
  { district: '南般若', groups: [{ key: '全', burnable: '月・木', towns: ['全地区'] }], resource: '第4水', plastic: '第2水' },
  { district: '柳瀬', groups: [{ key: '全', burnable: '月・木', towns: ['全地区'] }], resource: '第4水', plastic: '第2水' },
  { district: '太田', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第1水', plastic: '第3金' },
  { district: '般若', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第2金', plastic: '第4金' },
  { district: '東般若', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第2金', plastic: '第4金' },
  { district: '栴檀野', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第2金', plastic: '第4金' },
  { district: '栴檀山', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第2金', plastic: '第4金' },
  { district: '東山見', groups: [{ key: '全', burnable: '月・木', towns: ['全地区'] }], resource: '第1水', plastic: '第1・3土' },
  { district: '青島', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第2水', plastic: '第2・4土' },
  { district: '雄神', groups: [{ key: '全', burnable: '火・金', towns: ['全地区'] }], resource: '第3水', plastic: '第1・3土' },
  { district: '種田', groups: [{ key: '全', burnable: '月・木', towns: ['全地区'] }], resource: '第4水', plastic: '第2・4土' },
];
export const HAYAWAKARI_FOOTNOTES = [
  '※資源ごみ及びプラスチックごみの収集は、冬期間やお住まいの地区によっては収集を行っていない場合があります。',
  'その場合は、お住まいの地区または市民生活課までお問合せください。',
  '※※集合住宅のごみの回収は、お住まいの集合住宅により異なる場合がありますので、一度管理会社へお問合せください。',
];

// ── 2. 令和８年度ごみ収集日の休止及び変更のお知らせ ──
// (1) 燃えるごみ (休止)「※下記の日は燃えるごみを収集しません → 次回の収集日をご利用ください。」
//     「※下記の日以外は通常通り収集いたします。」
export const BURNABLE_OFF = [
  { label: 'ゴールデンウィーク', dates: ['5月3日（日）', '5月4日（月）'] },
  { label: 'お盆', dates: ['8月14日（金）', '8月16日（日）'] },
  { label: '年末年始', dates: ['12月31日（木）', '1月1日（金）', '1月3日（日）'] },
];
// (2) 資源ごみ (変更) / (3) プラスチックごみ (変更): 該当地区名 / 本来の収集日 / 変更後の収集日
export const RESOURCE_MOVES = [
  { districts: ['五鹿屋', '太田', '東山見'], from: '5月6日（水）', to: '5月7日（木）' },
  { districts: ['般若', '東般若', '栴檀野', '栴檀山'], from: '8月14日（金）', to: '8月18日（火）' },
  { districts: ['庄下', '油田', '南般若', '柳瀬', '種田'], from: '9月23日（水）', to: '9月24日（木）' },
];
export const PLASTIC_MOVES = [
  { districts: ['中野', '東野尻'], from: '5月6日（水）', to: '5月7日（木）' },
  { districts: ['出町'], from: '8月14日（金）', to: '8月18日（火）' },
  { districts: ['東山見', '雄神'], from: '8月15日（土）', to: '8月22日（土）', era: '令和8年' },
  { districts: ['東山見', '雄神'], from: '1月2日（土）', to: '1月9日（土）', era: '令和9年' },
  { districts: ['鷹栖', '若林', '林', '高波'], from: '9月23日（水）', to: '9月24日（木）' },
];

// ── 3. 令和８年度資源ごみ・プラスチックごみの冬期(1月・2月)収集表 ──
// 列: 地区（自治会） / 資源ごみ / プラスチックごみ / 備考。セルは印刷どおり。
// plastic: null は斜線 (ヴィレッジハウスのプラの欄に斜線が引かれている)。
export const WINTER = [
  { district: '出町', unit: '神島', resource: '(1月)休止・(2月)通常どおり実施', plastic: '通常どおり実施' },
  { district: '出町', unit: '川原町', resource: '(1月)通常どおり実施・(2月)休止', plastic: '(1月)通常どおり実施・(2月)休止' },
  { district: '出町', unit: 'その他の常会', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '庄下', unit: '全地区', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '中野', unit: '全地区', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '五鹿屋', unit: '１区～５区・となみ野五番街', resource: '休止', plastic: '通常どおり実施' },
  { district: '五鹿屋', unit: '６～８区', resource: '休止', plastic: '休止' },
  {
    district: '東野尻', unit: '表之島・苗加東町・九本杉・道之上・苗加みなみ台・原道島・藤田島・中之島・西島上・西島下',
    resource: '休止', plastic: '通常どおり実施※',
    remark: '(※)苗加東町・九本杉・苗加みなみ台-第１水・第３水に実施 表之島・道之上・原道島・藤田島・中之島・西島上・西島下-第１水に実施',
  },
  { district: '東野尻', unit: 'その他の常会', resource: '休止', plastic: '休止' },
  { district: '鷹栖', unit: 'ふれあい広場', resource: '休止', plastic: '休止' },
  { district: '鷹栖', unit: '市営住宅', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '若林', unit: '全地区', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '林', unit: '新栄町', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '林', unit: '杉木第１', resource: '休止', plastic: '通常どおり実施' },
  { district: '林', unit: '東中', resource: '休止', plastic: '休止' },
  { district: '林', unit: '杉木第２・杉木第３・杉の木台団地', resource: '休止', plastic: '(1月)休止・(2月)通常どおり実施' },
  { district: '林', unit: 'その他の常会', resource: '休止', plastic: '通常どおり実施' },
  { district: '高波', unit: '北高木・荒屋・南高木', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '高波', unit: '東宮森・西宮森・江波・坪北', resource: '通常どおり実施', plastic: '休止※', remark: '(※)江波はプラのみの収集は通年なし' },
  { district: '油田', unit: '千代', resource: '休止', plastic: '休止' },
  { district: '油田', unit: '中村(新又・栄町含む)・堀内・石丸', resource: '休止', plastic: '通常どおり実施' },
  { district: '油田', unit: '木下・宮丸', resource: '(1月)休止・(2月)通常どおり実施※', plastic: '通常どおり実施', remark: '(※)油田自治振興会館前にて実施' },
  { district: '油田', unit: '十年明', resource: '(1月)休止・(2月)通常どおり実施※', plastic: '(1月)休止・(2月)通常どおり実施※', remark: '(※)油田自治振興会館前にて実施' },
  { district: '油田', unit: '新千代団地', resource: '(1月)休止・(2月)通常どおり実施', plastic: '通常どおり実施' },
  { district: '油田', unit: '三郎丸', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '油田', unit: 'ヴィレッジハウス', resource: '通常どおり実施', plastic: null },
  { district: '南般若', unit: '秋南・大窪', resource: '休止', plastic: '第4水に実施※', remark: '(※)秋南-集会場前へ出す/大窪-４班ごみ集積場（つくし野）へ出す' },
  { district: '南般若', unit: 'にれの木台', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '南般若', unit: 'その他の常会', resource: '休止', plastic: '休止' },
  { district: '柳瀬', unit: '千柳・花みず木台', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '柳瀬', unit: 'その他の常会', resource: '(1月)休止・(2月)通常どおり実施', plastic: '通常どおり実施' },
  { district: '太田', unit: '全地区', resource: '通常どおり実施', plastic: '通常どおり実施' },
  { district: '般若', unit: '全地区', resource: '休止', plastic: '通常どおり実施※', remark: '(※)各地区常会の集積場へ出す' },
  { district: '東般若', unit: '全地区', resource: '休止', plastic: '通常どおり実施' },
  { district: '栴檀野', unit: '全地区', resource: '(1月)休止・(2月)通常どおり実施', plastic: '(1月)休止・(2月)通常どおり実施' },
  { district: '栴檀山', unit: '全地区', resource: '休止', plastic: '通常どおり実施' },
  { district: '東山見', unit: '全地区', resource: '休止', plastic: '(1月)1/2(土)→1/9(土)に変更 (2月)通常どおり実施' },
  { district: '青島', unit: '全地区', resource: '休止', plastic: '通常どおり実施' },
  { district: '雄神', unit: '全地区', resource: '休止', plastic: '(1月)1/2(土)→1/9(土)に変更 (2月)通常どおり実施' },
  { district: '種田', unit: '全地区', resource: '休止', plastic: '通常どおり実施' },
];

// ── 4. コース ──
// 早分かり表の可燃の組 (group) と、冬期の表の自治会 (unit) の組み合わせごとに 1 コース。
// 地区をまたいで同じ日程になるコースも畳まない (住民は地区で引くので、地区をコースの単位に残す。富山市と同じ)。
// areas: 地区全体なら「<地区>地区」、自治会・町ならその名前。split は冬期の表の自治会のうちこのコースに入るもの。
export const COURSES = [
  { id: '1', district: '出町', group: '火金', unit: 'その他の常会', areas: ['一番町', '太郎丸中央（一部）', '鍋島', '花園町', '幸町', 'となみ町'] },
  { id: '2', district: '出町', group: '日火木', unit: 'その他の常会', areas: ['春日町', '緑が丘', '桜木町', '新町', '木舟町', '東町', '中町', '西町', '末広町（水道記念碑横）', '上町'] },
  { id: '3', district: '出町', group: '日火木', unit: '川原町', areas: ['川原町'] },
  { id: '4', district: '出町', group: '月水金', unit: 'その他の常会', areas: ['南町', '新富町', '三島町', '山王町', '旭町', '末広町（砺波税務署裏）', '豊町', '堀田島（Tビレッジ・東部第2・やすらぎ苑・ヴィラフォンティーヌ）', '太郎丸中央（日本海ビル後・太郎丸1丁目共同住宅）'] },
  { id: '5', district: '出町', group: '日水', unit: 'その他の常会', areas: ['新富町（総合病院西側県道沿い）', '末広町（地区労会館入口・出町墓地横・サンロード入口・プレシール・メゾンとなみ野）', '深江', '若草町', '鷹栖出', '大辻'] },
  { id: '6', district: '出町', group: '日水', unit: 'その他の常会', areas: ['中神'], note: '中神はアルミ缶のみ第3回収 (早分かり表の注記。曜日の記載が無く、収録していない)' },
  { id: '7', district: '出町', group: '日水', unit: '神島', areas: ['神島'] },
  { id: '8', district: '出町', group: '月木', unit: 'その他の常会', areas: ['新富町（吉田ホームセンター）', '堀田島（一部）'] },
  { id: '9', district: '庄下', group: '全', unit: '全地区', areas: ['庄下地区'] },
  { id: '10', district: '中野', group: '全', unit: '全地区', areas: ['中野地区'] },
  { id: '11', district: '五鹿屋', group: '全', unit: '１区～５区・となみ野五番街', areas: ['五鹿屋 １区～５区', 'となみ野五番街'] },
  { id: '12', district: '五鹿屋', group: '全', unit: '６～８区', areas: ['五鹿屋 ６～８区'] },
  { id: '13', district: '東野尻', group: '全', unit: '表之島・苗加東町・九本杉・道之上・苗加みなみ台・原道島・藤田島・中之島・西島上・西島下', winterPlastic: '1水3水', areas: ['苗加東町', '九本杉', '苗加みなみ台'] },
  { id: '14', district: '東野尻', group: '全', unit: '表之島・苗加東町・九本杉・道之上・苗加みなみ台・原道島・藤田島・中之島・西島上・西島下', winterPlastic: '1水', areas: ['表之島', '道之上', '原道島', '藤田島', '中之島', '西島上', '西島下'] },
  { id: '15', district: '東野尻', group: '全', unit: 'その他の常会', areas: ['東野尻地区（その他の常会）'] },
  { id: '16', district: '鷹栖', group: '全', unit: 'ふれあい広場', areas: ['鷹栖（ふれあい広場）'] },
  { id: '17', district: '鷹栖', group: '全', unit: '市営住宅', areas: ['鷹栖（市営住宅）'] },
  // 冬期収集表の鷹栖地区は「ふれあい広場」「市営住宅」の 2 行だけで「その他の常会」の行が無い。
  // ほかの常会の人が自分のコースを探せるよう足した (Kazumasa Utashiro の判断、2026-12-14)。
  // 冬期 (1・2月) の資源ごみ・プラスチックごみは不明 (build.mjs の書き方は meta.yaml)。id は既存のコースの番号を変えないよう末尾の 49 にした。
  { id: '49', district: '鷹栖', group: '全', unit: 'その他の常会', winterMissing: true, areas: ['鷹栖地区（その他の常会）'] },
  { id: '18', district: '若林', group: '全', unit: '全地区', areas: ['若林地区'] },
  { id: '19', district: '林', group: '全', unit: '新栄町', areas: ['新栄町'] },
  { id: '20', district: '林', group: '全', unit: '杉木第１', areas: ['杉木第１'] },
  { id: '21', district: '林', group: '全', unit: '東中', areas: ['東中'] },
  { id: '22', district: '林', group: '全', unit: '杉木第２・杉木第３・杉の木台団地', areas: ['杉木第２', '杉木第３', '杉の木台団地'] },
  { id: '23', district: '林', group: '全', unit: 'その他の常会', areas: ['林地区（その他の常会）'] },
  { id: '24', district: '高波', group: '全', unit: '北高木・荒屋・南高木', areas: ['北高木', '荒屋', '南高木'] },
  { id: '25', district: '高波', group: '全', unit: '東宮森・西宮森・江波・坪北', areas: ['東宮森', '西宮森', '坪北'] },
  { id: '26', district: '高波', group: '全', unit: '東宮森・西宮森・江波・坪北', noPlastic: true, areas: ['江波'] },
  { id: '27', district: '油田', group: '他', unit: '千代', areas: ['千代'] },
  { id: '28', district: '油田', group: '中村全砺', unit: '中村(新又・栄町含む)・堀内・石丸', areas: ['中村（全砺運輸横）'] },
  { id: '29', district: '油田', group: '他', unit: '中村(新又・栄町含む)・堀内・石丸', areas: ['中村（新又・栄町含む）', '堀内', '石丸'] },
  { id: '30', district: '油田', group: '他', unit: '木下・宮丸', areas: ['木下', '宮丸'] },
  { id: '31', district: '油田', group: '他', unit: '十年明', areas: ['十年明'] },
  { id: '32', district: '油田', group: '他', unit: '新千代団地', areas: ['新千代団地'] },
  { id: '33', district: '油田', group: '他', unit: '三郎丸', areas: ['三郎丸'] },
  { id: '34', district: '油田', group: '他', unit: 'ヴィレッジハウス', areas: ['ヴィレッジハウス'] },
  { id: '35', district: '南般若', group: '全', unit: '秋南・大窪', areas: ['秋南', '大窪'] },
  { id: '36', district: '南般若', group: '全', unit: 'にれの木台', areas: ['にれの木台'] },
  { id: '37', district: '南般若', group: '全', unit: 'その他の常会', areas: ['南般若地区（その他の常会）'] },
  { id: '38', district: '柳瀬', group: '全', unit: '千柳・花みず木台', areas: ['千柳', '花みず木台'] },
  { id: '39', district: '柳瀬', group: '全', unit: 'その他の常会', areas: ['柳瀬地区（その他の常会）'] },
  { id: '40', district: '太田', group: '全', unit: '全地区', areas: ['太田地区'] },
  { id: '41', district: '般若', group: '全', unit: '全地区', areas: ['般若地区'] },
  { id: '42', district: '東般若', group: '全', unit: '全地区', areas: ['東般若地区'] },
  { id: '43', district: '栴檀野', group: '全', unit: '全地区', areas: ['栴檀野地区'] },
  { id: '44', district: '栴檀山', group: '全', unit: '全地区', areas: ['栴檀山地区'] },
  { id: '45', district: '東山見', group: '全', unit: '全地区', areas: ['東山見地区'] },
  { id: '46', district: '青島', group: '全', unit: '全地区', areas: ['青島地区'] },
  { id: '47', district: '雄神', group: '全', unit: '全地区', areas: ['雄神地区'] },
  { id: '48', district: '種田', group: '全', unit: '全地区', areas: ['種田地区'] },
];

// ── 5. 品目 → 語彙 ──
// 資源ごみの日に出すもの (ポスター「令和6年4月からの『家庭ごみ』の分け方と出し方」の「資源ごみの日」の欄)。
// 小型家電類・天ぷら油も資源ごみの日に出すが、語彙に無いので収録しない (上流に相談する事項)。
// プラスチック・白色トレーも同じ欄にある (令和6年4月の変更で赤枠)。
//
// 資源ごみの日にもプラスチックごみを出せる (PLASTIC_ON_RESOURCE_DAY)。
// 市のお知らせ「令和６年４月からプラスチックごみの出し方が変わります！」(2024-03-11、https://www.city.tonami.lg.jp/info/64224p/、2026-12-25 に確認) に
// 「プラスチックごみとして『プラスチックごみ／資源ごみ』の日に出してください」とある。次の 4 つとも合う:
//  1. ポスター (R6.3.1) の「資源ごみの日」の欄の中に、プラスチック・白色トレーの行が赤枠で囲まれ、
//     「令和６年４月から、赤枠のとおりプラスチックごみの分別が変更となります」とある。別に「プラスチックごみの収集日」の欄もある。
//  2. 令和8年度 廃棄物処理計画: プラスチックごみの収集は「月2回」(資源ごみは「月1回」)。早分かり表のプラの列だけでは多くの地区が月1回。
//  3. 冬期収集表: 高波地区の備考「江波はプラのみの収集は通年なし」(プラだけを集める日が無い = プラは資源ごみの日に出す)。
//  4. 冬期収集表: 東野尻地区の一部は資源ごみ休止の冬もプラを「第１水・第３水」(第3水は資源ごみの日) に、
//     南般若地区の秋南・大窪はプラを「第4水」(資源ごみの日) に実施する。
export const PLASTIC_ON_RESOURCE_DAY = true;
// 公開カレンダーで町名を引いたときに出る注記 (areas[].note)
export const PLASTIC_AREA_NOTE =
  'プラスチックごみは資源ごみの日にも出せる (市のお知らせ「令和６年４月からプラスチックごみの出し方が変わります！」による)';
export const RESOURCE_CATS = ['glass_bottle', 'beverage_can', 'pet_bottle', 'paper', 'metal', 'non_burnable', 'hazardous', 'spray_can'];
export const CAT_ORDER = ['burnable', 'plastic', ...RESOURCE_CATS];
