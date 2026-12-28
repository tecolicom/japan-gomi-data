# 次の版の公開状況

収録済み自治体の一次ソースを機械的に見に行き、現行 `period` の次の版へのリンクが
出ているかを判定したもの。**自動収録はしない** — 人が見に行く候補の一覧。
判定は「次の年 (西暦 / 令和) を含み、かつカレンダーらしい語か PDF であるリンク」の有無。
誤検出はありうるので、リンクを開いて確認すること。

生成: `node scripts/check-new-editions.mjs`。いつ状態が変わったかは、このファイルの
git 履歴が記録になる (公開時期の実測値がここに貯まる)。

## 公開を検出 — 収録の候補

次の版らしいリンクが一次ソースに出ている。 (3 自治体)

- **fujimino** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 地域収集カレンダー
  - 2026~2027Recyclables&Garbage Separation Calendar(A-zone) (PD → https://www.city.fujimino.saitama.jp/material/files/group/19/2026Aarea.pdf
  - 2026~2027Recyclables&Garbage Separation Calendar(B-zone) (PD → https://www.city.fujimino.saitama.jp/material/files/group/19/2026Barea.pdf
  - 2026~2027Recyclables&Garbage Separation Calendar(C-zone) (PD → https://www.city.fujimino.saitama.jp/material/files/group/19/2026Carea.pdf
  - 2026~2027Recyclables&Garbage Separation Calendar(D-zone) (PD → https://www.city.fujimino.saitama.jp/material/files/group/19/2026Darea.pdf
- **setagaya** (tokyo) — 収録 `2025-12--2026-12` (2026-12 末) / 現行 令和8年版
  - 令和9年(2027年)版資源とごみの収集カレンダー（PDF） → https://www.city.setagaya.lg.jp/02241/27859.html
- **shinagawa** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 令和9年版ごみ・リサイクルカレンダー → https://www.city.shinagawa.tokyo.jp/PC/kurashi/gomi/1009407/1003963/1003949.html

## 確認できず — 要点検

ページが取れない。移転・削除の可能性があるので**未公開と混同しない**。 (1 自治体)

- **yokoze-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - HTTP 403 — https://www.town.yokoze.saitama.jp/kurashi/gomi-recycle/1042

## 監視先がページでない — 要設定

監視先が CSV / PDF / テキスト等でリンクを持たないため、次の版が出ても検出できない。survey.yaml の `schedule_url` を、そのファイルが置かれている**案内ページ**に直すこと。 (2 自治体)

- **tokyo-ota** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - リンク無し — https://www.opendata.metro.tokyo.lg.jp/ootaku/131113_shigengomiyoubi.xlsx
- **tsurugashima** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - リンク無し — https://www.city.tsurugashima.lg.jp/kurashi-tetsuduki/gomi-recycle/bunbetsu-calendar/

## 未検出

次の版はまだ見当たらない。 (69 自治体)

- **arakawa** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.arakawa.tokyo.jp/portal/gomi/index.html
- **asahikawa** (hokkaido) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 家庭ごみ分別収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.asahikawa.hokkaido.jp/kurashi/271/272/273/p005710.html
- **asaka** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.asaka.lg.jp/soshiki/15/dust-syuusyuu.html
- **chichibu** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.chichibu.lg.jp/9098.html
- **chofu** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.chofu.lg.jp/kurashi/gomirecycle/index.html
- **chuo** (tokyo) — 収録 `2026-01--2027-03` (2027-03 末) / 現行 「ごみと資源の分け方・出し方」(令和8年1月発行) / 区公式「あなたの町のごみ・資源収集曜日」
  - 探した年: 2027 / 令和9 — https://www.city.chuo.lg.jp/a0039/kurashi/gomi/calendar/syuusyuuyoubi.html
- **funahashi-vill** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 家庭ごみ・資源ごみの収集日
  - 探した年: 2027 / 令和9 — https://www.vill.funahashi.toyama.jp/living_guide_new/05.html
- **goto** (nagasaki) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/20190306131800.html
- **hanno** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.hanno.lg.jp/soshikikarasagasu/kankyokeizaibu/cleancenter/4/893.html
- **hatoyama-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.hatoyama.saitama.jp/kurashi/gomi_seikatsukankyo/gomi_recycle/
- **hidaka** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.hidaka.lg.jp/soshiki/shiminseikatsu/kankyo/haikibutsutaisaku/gomi/syusyu_hannyu/27861.html
- **higashichichibu-vill** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.vill.higashichichibu.saitama.jp/soshiki/05/gominodashikata.html
- **higashikawa-town** (hokkaido) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 ごみ収集日のご案内 (可燃・不燃・リサイクルゴミ収集日一覧)
  - 探した年: 2027 / 令和9 — https://higashikawa-town.jp/portal/kurashi/panel/97
- **himi** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度ごみ収集計画表
  - 探した年: 2027 / 令和9 — https://www.city.himi.toyama.jp/gyosei/kurashi/gomi_kankyo/1/3098.html
- **imizu** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 射水市ごみ収集カレンダー (地区別) 大門地区（北部）
  - 探した年: 2027 / 令和9 — https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f
- **iruma** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.iruma.saitama.jp/gomi_search/chikubetsu/index.html
- **itabashi** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 地域別 資源回収・ごみ収集曜日カレンダー(令和8年度版)
  - 探した年: 2027 / 令和9 — https://www.city.itabashi.tokyo.jp/tetsuduki/gomi/kaishu/1038152.html
- **kadoma** (osaka) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8(2026)年度版
  - 探した年: 2027 / 令和9 — https://www.city.kadoma.osaka.jp/kurashi/gomi/9/35805.html
- **kamifurano-town** (hokkaido) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.kamifurano.hokkaido.jp/index.php?id=333
- **kamiichi-town** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度(2026年度）上市町ごみの収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.town.kamiichi.toyama.jp/page/7056.html
- **kashiwazaki** (niigata) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8(2026)年度 資源物・ごみ収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.kashiwazaki.lg.jp/kurashi_tetsuzuki/gomi_recycle/gomi_shigembutsunowakekata_dashikata/29843.html
- **katashina-vill** (gunma) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 ゴミ・資源 収集日程表
  - 探した年: 2027 / 令和9 — https://www.vill.katashina.gunma.jp/gaiyou/kakuka/nourin/index.html
- **kawaguchi** (saitama) — 収録 `2027-01--2027-12` (2027-12 末)
  - 探した年: 2028 / 令和10 — https://www.city.kawaguchi.lg.jp/soshiki/01100/040/4/2/3488.html
- **kawasaki** (kanagawa) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.kawasaki.jp/kurashi/category/261-0-0-0-0-0-0-0-0-0.html
- **koshigaya** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度版
  - 探した年: 2027 / 令和9 — https://www.city.koshigaya.saitama.jp/kurashi_shisei/kurashi/gomi_recycle/gomicalendar/gomishuushuukarenda.html
- **koto** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度版 地区別 資源回収・ごみ収集日一覧
  - 探した年: 2027 / 令和9 — https://www.city.koto.lg.jp/388010/kurashi/gomi/kate/43735.html
- **kurashiki** (okayama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.kurashiki.okayama.jp/kurashi/kankyo/1003645/1013690/1003647/1003660.html
- **kurobe** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度 家庭ごみ・資源物の収集カレンダー (地区別、2026-03-02 更新)
  - 探した年: 2027 / 令和9 — https://www.city.kurobe.toyama.jp/category/page.aspx?servno=45617
- **maebashi** (gunma) — 収録 `2026-10--2027-03` (2027-03 末) / 現行 令和8年度下半期
  - 探した年: 2027 / 令和9 — https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/2/51306.html
- **matsuyama** (ehime) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度(2026年度) 地区別ごみカレンダー
  - 探した年: 2027 / 令和9 — https://www.city.matsuyama.ehime.jp/kurashi/gomi/dashikata/gomicalender/r8gomicaletikubetu.html
- **minakami-town** (gunma) — 収録 `2026-10--2027-03` (2027-03 末) / 現行 令和8年度後期
  - 探した年: 2027 / 令和9 — https://www.town.minakami.gunma.jp/life/09sumai/gomi/2017-0117-1345-71.html
- **minano-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.minano.saitama.jp/section/seikatu/265/
- **mitaka** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.mitaka.lg.jp/c_categories/index01004001001.html
- **moroyama-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.moroyama.saitama.jp/soshikikarasagasu/seikatsukankyoka/kankyoukakari/gominowakekatadasikata/3203.html
- **musashino** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度(2026年度)版
  - 探した年: 2027 / 令和9 — https://www.city.musashino.lg.jp/gomi_kankyo/gomi/gomi_shushubi/1053782.html
- **nagatoro-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.nagatoro.saitama.jp/life/%E3%81%94%E3%81%BF%E3%82%AB%E3%83%AC%E3%83%B3%E3%83%80%E3%83%BC/
- **nago** (okinawa) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 名護市ごみの分け方・衛生情報ハンドブック (令和7年4月7日より適用)
  - 探した年: 2027 / 令和8 — https://www.city.nago.okinawa.jp/kurashi/2018071900929/
- **nakatsugawa** (gifu) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.nakatsugawa.lg.jp/life/garbage/1/7763.html
- **namerikawa** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度 ごみ収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.namerikawa.toyama.jp/gomi_search/8232.html
- **nanto** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 家庭ごみ収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.nanto.toyama.jp/soshiki/shiminkyodo/2/5/6906.html
- **nerima** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.nerima.tokyo.jp/kurashi/gomi/wakekata/ichiran/index.html
- **nishitokyo** (tokyo) — 収録 `2026-10--2027-09` (2027-09 末) / 現行 令和8年10月〜令和9年9月版
  - 探した年: 2027 / 令和10 — https://www.city.nishitokyo.lg.jp/kurasi/gomi_recycle/gomi-calebder/gomicalender_exel/index.html
- **nyuzen-town** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度（2026年度）ごみ・リサイクルカレンダー
  - 探した年: 2027 / 令和9 — https://www.town.nyuzen.toyama.jp/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/6667.html
- **ogano-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.ogano.lg.jp/kurashi-tetsuzuki/kankyou-gomi-suidou/gomicalendar/
- **ogose-town** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.town.ogose.saitama.jp/kurashi/kankyou/gomi/index.html
- **okayama** (okayama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.okayama.jp/kurashi/category/1-12-7-10-3-0-0-0-0-0.html
- **ome** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度版
  - 探した年: 2027 / 令和9 — https://www.city.ome.tokyo.jp/soshiki/23/1182.html
- **oyabe** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 ごみ収集カレンダー (月・木曜日収集地区)
  - 探した年: 2027 / 令和9 — https://www.city.oyabe.toyama.jp/kurashi/1002145/1002146/1002153/1002155.html
- **sabae** (fukui) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.sabae.fukui.jp/kurashi_tetsuduki/gomi_risaikuru/kateigomi/index.html
- **sado** (niigata) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度ごみ収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.sado.niigata.jp/soshiki/2013/79776.html
- **sagamihara** (kanagawa) — 収録 `2026-10--2027-03` (2027-03 末) / 現行 令和8年10月1日からの収集曜日
  - 探した年: 2027 / 令和9 — https://www.city.sagamihara.kanagawa.jp/kurashi/1026489/recycle/1026493/katei/1008306.html
- **sakata** (yamagata) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度ごみカレンダー
  - 探した年: 2027 / 令和9 — https://www.city.sakata.lg.jp/kurashi/gomi/gomical/kensaku/index.html
- **sendai** (miyagi) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 仙台市 収集曜日一覧 (区別ページ、2026-09-25 更新)
  - 探した年: 2027 / 令和9 — https://www.city.sendai.jp/haiki-shido/kurashi/machi/genryo/gomi/yobi/ichiran.html
- **suginami** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.suginami.tokyo.jp/kurashi/gomi/seisougomi/index.html
- **suwa** (nagano) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度
  - 探した年: 2027 / 令和9 — https://www.city.suwa.lg.jp/soshiki/10/80644.html
- **taito** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.taito.lg.jp/kurashi/gomi/wakekata/index.html
- **takaoka** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 2026年4月〜2027年3月
  - 探した年: 2027 / 令和9 — https://www.city.takaoka.toyama.jp/soshiki/kankyoseisakuka/2/1/4/1/1/4860.html
- **takasaki** (gunma) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 (ごみかわら版・年間収集カレンダー 2026)
  - 探した年: 2027 / 令和9 — https://www.city.takasaki.gunma.jp/page/5492.html
- **tateyama-town** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度ごみ・資源物収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.town.tateyama.toyama.jp/benrinaservice/gomi_recycle/11956.html
- **tokorozawa** (saitama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.tokorozawa.saitama.jp/kurashi/gomi/nittei/index.html
- **tokyo-nakano** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.tokyo-nakano.lg.jp/kurashi/gomi/index.html
- **tonami** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 ごみ収集日早分かり表 (2022-10-06 更新) + 令和８年度ごみ収集日の休止及び変更について + 令和８年度冬期 (1月・2月) 収集表
  - 探した年: 2027 / 令和9 — https://www.city.tonami.lg.jp/info/3633p/
- **toshima** (tokyo) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 「資源回収・ごみ収集のお知らせ」と「曜日一覧」(2026年7月16日掲載)
  - 探した年: 2027 / 令和9 — https://www.city.toshima.lg.jp/150/kurashi/gomi/shigen/2303021832.html
- **toyama** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010232/index.html
- **toyama-asahi-town** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和８年度 家庭ごみ・資源物 収集カレンダー (境・宮崎)
  - 探した年: 2027 / 令和9 — https://www.town.asahi.toyama.jp/soshiki/jumin_kodomo/kankyo/gomikankei/3200.html
- **uchiko-town** (ehime) — 収録 `2026-01--2026-12` (2026-12 末) / 現行 令和８年 ごみ収集日程表
  - 探した年: 2027 / 令和9 — https://www.town.uchiko.ehime.jp/soshiki/10/145277.html
- **uozu** (toyama) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 2026年度地区別ごみ・資源物収集カレンダー
  - 探した年: 2027 / 令和9 — https://www.city.uozu.toyama.jp/guide/svGuideDtl.aspx?servno=26611
- **uwajima** (ehime) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度 ごみ出しカレンダー
  - 探した年: 2027 / 令和9 — https://www.city.uwajima.ehime.jp/soshiki/15/gomi-u-shushubi2026.html
- **yokohama** (kanagawa) — 収録 `2026-04--2027-03` (2027-03 末) / 現行 令和8年度
  - 探した年: 2027 / 令和9 — https://www.city.yokohama.lg.jp/kurashi/sumai-kurashi/gomi-recycle/gomi/

