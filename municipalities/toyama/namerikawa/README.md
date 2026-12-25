---
code: "16206"
handle: namerikawa
name_ja: 滑川市
status: collected
source_type: pdf
schedule_url: https://www.city.namerikawa.toyama.jp/gomi_search/8232.html
calendar_urls:
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_higashi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_nishi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_hama.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_hayatsuki.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_kita.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_higashikadumi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_naka.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_nishikadumi.pdf
  - https://www.city.namerikawa.toyama.jp/material/files/group/10/2026_yama.pdf
verify_sources:
  - 地区の対応表 gomi_search/8230.html (町内会だけ。日程の照合には使えない)
license: proprietary-site
difficulty: 3
granularity: dates
district_unit: 9 地区 (自治会・町内会をまとめたもの。住所ではない)
district_count_approx: 9
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 滑川市 調査記録

令和8年度の「地区別ごみ収集カレンダー」PDF が 9 地区ぶんある (市公式 ページID 8232、更新日 2026-02-18)。
自治会・町内会がどの地区に入るかは別ページ「滑川市の地区について」(ページID 8230、更新日 2023-08-10) の対応表にある。

- **収録:** 2026-12-14 に収録済み (9 コース・142 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/namerikawa](../../../tools/pdf-extractor/namerikawa/)
- **資料:** [research/](research/README.md) (PDF 9 本と掲載ページ・対応表のページ。Kaz さんの Mac から取得)

## 一次ソース

- 市公式「地区別ごみ収集カレンダー」(gomi_search/8232.html) に令和8年度・令和7年度の PDF が地区ごとに 9 本ずつある。
  令和8年度は各 1.7〜1.8MB で、令和7年度 (各 450〜520KB) より大きい
- 地区と自治会・町内会の対応表は gomi_search/8230.html (担当は市民課)。
  表の下に「※住所ではありませんのでご注意ください。」とある

## 形式と読み方の罠

- PDF は A3 縦 1 ページ。見出しの収集区分表・地区名・町内会の一覧・欄外の案内は文字 (テキスト層) で、
  **12 か月の暦だけが 1 枚の画像** (透過マスク付き)。画像の大きさは地区で 2 通り (1112×1573 と 1146×1622 px)
- テキスト層は pdftotext では CMap が無くて化ける。pdfplumber なら読める。
  町内会の一覧は縦書きで、右の列から読む。資源1 の品目の欄は縦書きと横書きが混ざって文字の順が崩れる
- 東加積・中加積は見出しの区分名 (「燃やせるごみ（可燃ごみ）」など) の一部が文字になっていない。
  収集曜日 (「毎週 月・木」「毎月 第n X」) と並び順で読む
- 暦のマスには色付きの札 (可燃=桃・不燃=灰・資源1=水色・資源2=黄)。休みの日は札の代わりに赤い字で「収集しません」、
  月の下に赤い注記 (「※ 5月4日の可燃ごみは休みます。」)。どちらも画像の中の字
- 5 行の枠に 6 週ある月 (5月・8月・1月など) は、最後の行の左に「24/31」のような 2 日分のマスがある。
  今年度はどの地区もそのマスに収集が無い
- 規則に無い休みは、祝日の 5/4・5/5 (地区による)、12/31 (木)、1/1 (金) だけ。ほかの祝日 (7/20・8/11・9/21・10/12・11/3・11/23・1/11・2/11・2/23 など) は収集する。
  5/6 (振替休日) も、その日が収集日の地区 (第1水が不燃・資源2 の地区) は収集する
- 「町内会・自治会別収集日検索」(gomi_search/chikubetushushubi/2957.html) は家庭ごみの品目検索と同じ画面で、
  50 音の検索結果は空 (2026-12-14 にブラウザで「あ」を開いて確認)。収集日の情報源にならない
- PDF に宣伝のあるアプリ「さんあ〜る」は民間のサービスなので使っていない

## 地区の単位

9 地区 (滑川東・滑川西・浜加積・早月加積・北加積・東加積・中加積・西加積・山加積)。
各地区に自治会・町内会が属する。対応表の写しは [research/chiku.md](research/chiku.md)。

- PDF の町内会の一覧と対応表は、次の 3 点を除いて一字一句同じ (build で検査)
  - **駅前団地**: 対応表では滑川東地区。ごみは西加積地区の PDF に「駅前団地（滑川東地区）」として載る。西加積のコースに入れた
  - 表記: PDF「デイズイン上梅沢」/ 対応表「ディズイン上梅沢」、PDF「泉ヶ丘」/ 対応表「泉ケ丘」。area の name は PDF に合わせた
- 町内会は住所ではないので machiaza_id は付けない。読みは ABR の同名の町字から (142 のうち 103)

## 経緯

- 2026-12-14 調査開始。作業環境 (クラウド) から市のサイトに接続できないため、PDF は Kaz さんの Mac から取得してもらった
- 2026-12-14 収録 (9 コース・142 area)。規則は見出しの文字、休みは月の下の注記から作り、暦の画像を色で読んだものと全日照合した
