---
code: "16211"
handle: imizu
name_ja: 射水市
status: collected
source_type: pdf
schedule_url: https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f
calendar_urls:
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/89409f56-1e81-4054-93c2-2f787df8a6e5/download/162116_household_waste_collection_calendar_shinminato_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c456ddd5-bcb5-492a-8fa7-cb043b5e4192/download/162116_household_waste_collection_calendar_hojyozu_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/99cd3ec8-7351-4e4f-b49b-8eb1ae12911a/download/.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/17f40af0-3d20-4024-b0a3-0f4017f492a5/download/162116_household_waste_collection_calendar_tsukurimichi_kataguchi_horioka_shichimi_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/770a8a6b-eac5-4fe8-83aa-bd7a6316ba7e/download/162116_household_waste_collection_calendar_nakahushiki_ebie_hongo_tsukahara_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c028656e-a841-4feb-b9e2-6c255c358d73/download/162116_household_waste_collection_calendar_sanga_hashigejyo_kanayama_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/4a3af4ef-c201-4260-8e4b-0f65064f27cb/download/162116_household_waste_collection_calendar_hibari_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/c667aaac-31ae-485e-b93d-c2dd27e041aa/download/162116_household_waste_collection_calendar_kurokawa_ikeda_ogo_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/20302e04-8a44-490d-93dd-5c7946cabaae/download/162116_household_waste_collection_calendar_taikoyama_nakataikoyama_minamitaikoyama_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/5bc18986-f900-44b5-a03f-40dc78ac6baa/download/162116_household_waste_collection_calendar_daimon_north_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/01168a2c-9d1b-461c-9f79-a76a9ac47cff/download/162116_household_waste_collection_calendar_daimon_south_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/97e71876-ba65-4937-b96f-150208c47b62/download/162116_household_waste_collection_calendar_oshima_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/7a29fb93-4032-41a8-90e2-5a277174e80f/download/162116_household_waste_collection_calendar_oshima_r8.pdf
  - https://opendata.city.imizu.toyama.jp/dataset/2842674d-6a87-4d55-a33a-ee6edb715f7f/resource/0c6c041d-146c-4258-9188-63e5eb2e909b/download/162116_household_waste_collection_calendar_shimo_r8.pdf
verify_sources:
  - calendar-row-labels
  - calendar-burn-box
  - visual-transcript
license: CC-BY-4.0
difficulty: 3
granularity: dates
district_unit: 地区別カレンダー (旧小学校区程度の地区) の中の町名・自治会名
district_count_approx: 49
yearend: calendar-explicit
surveyed_at: "2026-12-14"
---

# 射水市 調査記録

令和8年度のごみ収集カレンダーは、市オープンデータカタログの地区別 PDF 14 本 (CC BY 4.0)。
どれも左に燃えるごみの曜日の囲み、右に燃えないごみ・リサイクル物の表 (行ごとに 12 か月の実日付) がある。
13 本は文字の層があり座標で読める。放生津地区② だけは字がすべて図形で、画面で読んで書き起こした。

- **収録:** 2026-12-15 に収録 (49 コース・延べ 136 area)。運用ルールと検証の記録は [meta.yaml](meta.yaml)
- **生成器:** [tools/pdf-extractor/imizu](../../../tools/pdf-extractor/imizu/)
- **資料:** [research/](research/README.md)

この README.md の上の項目 (front matter) は調査台帳 (`docs/triage/`) の列になる。

## 一次ソース

- 市オープンデータカタログ「射水市ごみ収集カレンダー」(opendata.city.imizu.toyama.jp)。CC BY 4.0。
  作成 2024-03-13、最終更新 2026-04-01 (カタログの表示)。リソースは令和8年度の地区別 PDF 14 本で、CSV・Excel は無い
- 市公式サイトにも同じ地区別 PDF がある (www.city.imizu.toyama.jp/appupload/EDIT/141/…)。取得していない
- 14 本の地区: 新湊 / 放生津① / 放生津② / 作道・片口・堀岡・七美 / 中伏木・海老江・本江・塚原 / 三ケ・橋下条・金山 /
  戸破 / 黒河・池多・大江 / 太閤山・中太閤山・南太閤山 / 大門 (北部) / 大門 (南部) / 大島① / 大島② / 下

## 形式と読み方の罠

- 作業環境 (クラウド) から市のサイトに接続できない。PDF は 2026-12-14 にリポジトリ管理者の手元の Mac から取得した
- 表は 収集区域 | 曜日 (「第2月曜日」) | 分類 (絵文字) | 4月〜3月。祝日等で動く月は日付のセルが桃色、曜日の欄に赤字の注記 (「5月は4月30日」)
- 放生津地区② (2026-04-01 差し替え) は字がすべて図形 (アウトライン)。文字としては読めないが、図形の形で同じ字かどうかは分かる
- 収集区域の欄と燃えるごみの囲みは縦書き・結合セル。下側の囲みの年末年始の文字 (火・金なら「12月29日（火）」) は文字の層にあるが、前の版 (曜日から 2023年度と見られる) の「12月28日（木）」が約 1pt 下に重なっていて、座標で読むと 2 行が混ざる
- 見えない文字がある: 「年末は12月28日（木）まで」(白い枠か絵の下)、中伏木… の「12/26」(塗りの下)、放生津② の「月は月日」。どれも前の版の残りと見て使っていない
- 下地区の注記に「２月は ２月は4日」という誤記がある (meta.yaml)
- 大島の「資源回収 第1日曜日 上記全域」の行には絵文字が無く、上の見出しの行に品目が書いてある
- 各 PDF に「資源集団回収スケジュール」(団体ごとの回収) が併載されている。市の収集ではないので収録しない

## 地区の単位

- 地区別 PDF の中で、町名・自治会名・班 (例: 大島の中野 1〜15 班 / 16〜26 班) ごとに燃えるごみの曜日と表の行が決まる
- 「戸破地区 (さくら町・元町・中央通り1丁目 (線路以南) を除く)」のように、町名の中を線路で分ける地区がある
- コースは「燃えるごみの曜日 × 表の行の組」で 49。area は PDF の表記で延べ 136。ABR の大字・丁目と一致したもの (64) にだけ読みと町字 ID を付けた

## 祝日・年末年始

- 燃えるごみは「祝日・休日も収集します。ただし、年末年始 (12月30日から1月3日) は除きます」。月・木 は 12/28 まで・1/4 から、火・金 は 12/29 まで・1/5 から
- 燃えないごみ・リサイクル物は実日付で、振替は桃色と赤字の注記 (95 件)。第5週は収集しない

## 照合に使えるもの

- 日付を並べた別の公式資料は無い。PDF を画像にして目で読んだ書き起こし (曜日の見出し・燃えるごみの囲み・各 PDF 1 か月の日付) と照合した (meta.yaml)

## ライセンス・オープンデータ

- 市オープンデータカタログで CC BY 4.0。ただし PDF だけで、機械可読の形式は無い

## 資料から決められない点

- 新湊の南長徳寺自治会1区は、燃えるごみの囲みに名前が無い (燃えるごみの曜日は不明)
- 放生津①の荒屋本町自治会、放生津②の獅子絵田自治会は、表に名前が無い (燃えるごみだけ)
- 囲みの町名と表の自治会名の対応。二の丸町 = 二の丸自治会、放生津町 = 中町・山王町・奈呉町の 3 自治会 とみなし、市に確かめてくださいと注記した (根拠は meta.yaml。リポジトリ管理者の判断、2026-12-26)
- 中央町は新湊と放生津②の両方の表にあり、プラスチック資源の日が違う。両方のコースに残し、市に確かめてくださいと注記した (進行管理役の判断、2026-12-15)
- 土合の北部 (大門北部のカレンダー) の範囲
- 中伏木は PDF の表題にあるが、表にも囲みにも無い

## 経緯

- 2026-12-14 調査を始めた。作業環境から市のサイト (www.city.imizu.toyama.jp・opendata.city.imizu.toyama.jp) に接続できず、
  PDF はリポジトリ管理者の手元の Mac から `research/` に置いてもらった
- 2026-12-15 収録 (49 コース・延べ 138 area)
- 2026-12-26 囲みの町名と表の自治会名を結んだ (二の丸町 = 二の丸自治会、放生津町 = 中町・山王町・奈呉町の 3 自治会)。延べ 136 area
