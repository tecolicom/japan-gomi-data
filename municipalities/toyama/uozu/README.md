---
code: "16204"
handle: uozu
name_ja: 魚津市
status: collected
source_type: pdf
schedule_url: https://www.city.uozu.toyama.jp/guide/svGuideDtl.aspx?servno=26611
calendar_urls:
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078276.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078277.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078278.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078279.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078280.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078281.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078282.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078283.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078284.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078285.pdf
  - https://www.city.uozu.toyama.jp/attach/EDIT/078/078314.pdf
verify_sources:
  - blind-transcript
  - pdf-fill-color
  - legend-rules
license: proprietary-site
difficulty: 3
granularity: dated-calendar
district_unit: 地区 (大町・村木地区など。住所と地区名の対照表 PDF で住所から引く)
district_count_approx: 12
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 魚津市 調査記録

令和8年度の日程は、市公式「2026年度地区別ごみ・資源物収集カレンダー」(servno=26611、更新日 2026-02-25) の
地区別 PDF 11 本にある。日付入りの月別カレンダー (2026年4月〜2027年3月) で、1 地区 1 ページ。テキスト層あり。

- **収録:** 2026-12-14 に収録 (12 コース・134 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/uozu](../../../tools/pdf-extractor/uozu/)
- **資料:** [research/](research/README.md) (地区別 PDF 11 本・対照表・分別ガイド・関連ページ。Mac で取得)

## 一次ソース

- 掲載ページ: 市公式「2026年度地区別ごみ・資源物収集カレンダー」
- 地区別 PDF (リンクテキスト → ファイル):
  大町・村木地区 078276 / 下中島・上中島地区 078277 / 松倉地区 078278 / 上野方地区 078279 / 本江地区 078280 /
  片貝地区 078281 / 加積地区 078282 / 道下地区 078283 / 経田地区 078284 / 天神・西布施地区 078285 /
  松倉地区（山手4地区）(鉢・虎谷・小菅沼・池谷) 078314
- 「住所と地区名の対照表」(attach/EDIT/002/002798.pdf、2011年) で住所から地区を引く (134 行)

## 形式と読み方の罠

- この作業環境 (クラウド) からは市のサイトに直接つながらない (プロキシが接続を拒否する)。ブラウザでは表示できる。PDF は Mac で取得した
- カレンダーの表示: 可燃 / ビニ・プラ (もやせないごみ: ビニール・プラスチック類・ゴム類) / 金物・粗大 (もやせないごみ: 金物・陶器・ガラス類・粗大ごみ) /
  びん・缶 / 容器・資源 (プラスチック資源・紙製容器包装・ペットボトル)
- 24/31 のように 1 つのセルに 2 つの日付が入るところは斜めに区切られ、小さい字の表示名が三角の中に入る。テキスト層では文字がばらばらになるので、文字ごとに三角へ割り当てて組み直した
- 品目のセルは凡例の色で塗られている。塗りは文字と別の描画命令なので、照合に使えた
- 山手4地区のカレンダー (078314) だけ表の形が違う (MS-PGothic の表、凡例に曜日規則がある)。松倉地区との関係はページの上の備考に書いた
- 片貝地区の大菅沼は凡例の注記だけで日程が違う (もやせるごみ 水曜日だけ・ビニ・プラ 第3金曜日だけ)
- 大町・村木地区の 6/4 は町内会単位の休止 (欄外の注記)。住所と対応しないので、course-1.yaml の 6/4 に注記だけの例外を置き、ページの上の備考 (meta.yaml の notices) に 1 回だけ書いた
- 対照表は 2011年のもので、ABR の町字 139 のうち 16 と結べない。「大字〜村」「大字〜町」の形の 11 件・田地方・本江一丁目は対照表に無く、どの地区か分からない。稗畑 (ABR は稗畠) は字体の違いで、読みが同じなので結んだ
- 「プラスチック資源一括回収」のページ (servno=27332) は容器・資源の日を「毎月第２月曜日・第４土曜日」と 1 つだけ書くが、地区別カレンダーは地区ごとに違う

## 祝日・年末年始

- もやせないごみ (ビニ・プラ・金物・粗大) は「祝日は収集しません 振替日要確認」。振替日には「注意①」(振替日は午後収集になることがあります) が付く
- GW・年末年始の休みは地区ごとにカレンダーに「収集しません」と入っている。カレンダーの日付どおりに収録した

## 照合に使えるもの

- 地区別カレンダーと独立に日付を並べた資料は見つからなかった
- セルの塗り色 (同じ PDF の別の描画命令): 10 地区の全日で照合 (照合 B、不一致 0)
- 画像だけからの別の読み取り (経田地区・山手4地区): 全日照合 (照合 A、不一致 0)
- 山手4地区の凡例の曜日規則: 全日照合 (照合 C、違いはすべてカレンダーで説明がつく)

## ライセンス・オープンデータ

- 収集日のオープンデータ・CSV は見当たらない。ライセンス明示なし
- 魚津市 LINE 公式アカウントにごみ収集日の通知がある (カレンダーの欄外)

## 経緯

- 2026-12-14 調査開始、同日収録 (ドラフト PR)
