---
code: "16207"
handle: kurobe
name_ja: 黒部市
status: collected
source_type: pdf
schedule_url: https://www.city.kurobe.toyama.jp/category/page.aspx?servno=45617
calendar_urls:
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050018.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050019.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050020.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050021.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050022.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050023.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050024.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050025.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050026.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050027.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050028.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050029.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050030.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050031.pdf
  - https://www.city.kurobe.toyama.jp/attach/EDIT/050/050032.pdf
verify_sources:
  - pdf-text-layer
  - pdf-fill-color
  - rule-text
  - visual-sample
license: proprietary-site
difficulty: 2
granularity: dates
district_unit: 地区 (カレンダーを出す環境衛生組合・協議会の単位。生地・石田・田家・村椿・大布施・三日市・前沢・荻生・若栗・東布施・宇奈月温泉・内山・音沢 (1 地区)・愛本・下立・浦山)
district_count_approx: 15
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 黒部市 調査記録

令和8年度 (2026-04〜2027-03) の「家庭ごみ・資源物の収集カレンダー」が地区ごとに 15 本の PDF で公開されている
(ページ更新 2026-03-02)。どれも A3 縦 1 ページで、テキスト層がある。

- **収録:** 2026-12-14 に収録 (15 コース・15 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/kurobe](../../../tools/pdf-extractor/kurobe/)
- **資料:** [research/](research/README.md) (地区 PDF 15 本・ガイドブック・早見表・掲載ページ。Mac で取得)

## 一次ソース

- 「令和８年度 家庭ごみ・資源物の収集カレンダー」(servno=45617)。地区名を選ぶとその地区の PDF が開く
- 発行は地区の環境衛生組合・協議会と黒部市の連名 (例: 「三日市保健衛生組合・黒部市」「黒部市環境衛生協議会宇奈月支部・黒部市」)
- 1 枚に 2 つの表現がある。上側は区分ごとの「収集日（基準日）」の文 (表)、下側は 12 か月の暦 (日のマスに品目名と塗り色)
  (「毎週火・金曜日」「毎月第１・３・４・５木曜日」など)
- 黒部地域 (旧黒部市の 10 地区) は 4 区分: もやせるごみ / ビニ・プラ (ビニール・プラスチック・ゴム類) / 金属・粗大 (金属類・陶器・粗大ごみ類) / 資源物 (ビン・缶類、ペットボトル、古紙類、プラスチック資源)
- 宇奈月地域 (旧宇奈月町の 5 地区) は 6 区分: もやせる / ビニ・プラ / 金属・粗大 / 紙容器・段ボール / プラ資源 / ビン・缶。
  ペットボトルは回収ボックス (ガイドブック p.18) で、カレンダーに日は無い
- 地区に属する町内会・町字の一覧は、カレンダーにもガイドブックにも無い

## 形式と読み方の罠

- **作業環境から市のサイト (www.city.kurobe.toyama.jp) に直接つながらない** (2026-12-14、プロキシが拒否)。
  原本はリポジトリ管理者の Mac から取得して research/ に置いてもらった
- 品目名の字の大きさが 3 通りある: 1 品目のマス 7pt、2 品目のマス 6.3pt、斜線で 2 日に分けたマス 4.5pt。
  最初は 6.3pt を落とし、村椿の第2火曜日 (もやせる + 資源物) を取りこぼした。塗り色の照合で見つかった
- 暦の最終行の下にページ下部の 9pt の文があり、ブロックの範囲を広く取ると暦の中身として拾う
- 空いたマスに 8pt の呼びかけ (「ごみの野焼きは違法です。」「市公式LINEにご登録を」など) が入る。品目名ではない
- 三日市の 2027-01-02 の「休」は同じ位置に 2 回置かれている
- 石田・前沢・荻生・若栗・東布施は 1 月・2 月の見出しの帯に「※冬季は資源物収集を停止する場合有。」とある。暦には資源物の日が印刷されたまま
- 2 品目のマスは斜めに 2 色で塗り分けてある。塗り色は区分ごとに決まっていて、文字を読まずに区分を決められる

## 祝日・年末年始

- 決まった文は無い。祝日・振替休日・お盆・年末年始の前後の振り替えは、すべて暦の日付に入っている
- 2027-01-01〜01-03 は全 15 地区で「休」
- 基準日の文と暦が違う日は全地区で 130 件。品目が前後の日に移るか、その回が無くなる。祝日でも収集する日もあり、地区と品目で違う
  (例: 2027-02-11 (祝) の金属・粗大が 2/18 へ、2/18 のビニ・プラが 2/15 へ)
- 浦山のビン・缶 (第4木曜日) は 12〜2 月のマスが空。理由は書かれていない

## 照合に使えるもの

- 同じ PDF の中の別の表現: 基準日の文と暦 (照合 C)、マスの塗り色と品目名 (照合 B)
- PDF を画像にして目で読んだ 9 か月 (照合 D)
- 収集日のオープンデータは無い (市のオープンデータは福祉避難所・Wi-Fi・人口・バス GTFS のみ。2026-12-14 確認)
- 黒部市ごみガイドブック (令和8年3月24日改訂、050360.pdf): 区分の中身 (品目の対応に使った)

## ライセンス・オープンデータ

- ライセンス明示なし

## 街のこと

- 「ごみ」と「資源物」のページ (servno=692): 資源物は原則月 2 回、宇奈月地域は月 1 回でビン類・缶類のみ、
  新聞・雑誌は黒部地域のみ収集
- 令和8年4月から、プラスチック製容器包装とプラスチック製品を「プラスチック資源」として一緒に集める (ガイドブック p.23)
- 処理は新川広域圏事務組合 (もやせる = エコぽ～と、もやせない = 宮沢清掃センター)
