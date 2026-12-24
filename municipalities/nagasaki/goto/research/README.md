# 五島市 収録の資料

五島市のごみカレンダーを作ったときに見た一次資料です。
次の版 (令和9年度) を作るときの見比べや、データの確かめ直しに使えるように残しています。

## ライセンスの注意

**ここにある市の資料は、このリポジトリの CC BY 4.0 の対象ではありません。**
著作権は五島市にあります。収集日の照合・記録のために、出典を明記して置いています。
転載するときは市の利用条件を確かめてください。

## 市の資料

取得日はすべて 2026-12-15 (UTC)。PDF は市のサイトのものをそのまま保存した (SHA-256 の先頭 16 桁を添える)。

| ファイル | 中身 | 出典 |
|---|---|---|
| `gomi-calendar-page.html` | 「ごみカレンダー」のページ (更新日 2026年4月6日)。町内会の一覧と PDF へのリンク | https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/20190306131800.html |
| `01_R8_fukueA.pdf` | 令和8年度 福江A地区 (8ad8ce564cb60303) | https://www.city.goto.nagasaki.jp/s038/020/010/010/010/120/01_R8_fukueA.pdf |
| `02_R8_fukueB.pdf` | 令和8年度 福江B地区 (80f192c94f5708b2) | 同じ場所の `02_R8_fukueB.pdf` |
| `03_R8_hantomari.pdf` | 令和8年度 半泊地区 (067ebb7dfaaabbfd)。福江地区と岐宿地区の両方から張られている | 同 `03_R8_hantomari.pdf` |
| `04_R8_kabashima.pdf` | 令和8年度 椛島地区 (acc029f9c78aaf51) | 同 `04_R8_kabashima.pdf` |
| `05_R8_oushimaakashima.pdf` | 令和8年度 黄島・赤島地区 (59d1ae7dcfdddb01) | 同 `05_R8_oushimaakashima.pdf` |
| `06_R8_tomieA.pdf` | 令和8年度 富江A地区 (a36fb755b41fc688) | 同 `06_R8_tomieA.pdf` |
| `07_R8_tomieB.pdf` | 令和8年度 富江B地区 (10ed453fa16a53e1) | 同 `07_R8_tomieB.pdf` |
| `08_R8_tamanouraA.pdf` | 令和8年度 玉之浦A地区 (baf8edbd6aa35550) | 同 `08_R8_tamanouraA.pdf` |
| `09_R8_tamanouraB.pdf` | 令和8年度 玉之浦B地区 (983555f6b9808857) | 同 `09_R8_tamanouraB.pdf` |
| `10_R8_miirakuA.pdf` | 令和8年度 三井楽A地区（濱ノ畔） (fbd6498e191b3630) | 同 `10_R8_miirakuA.pdf` |
| `11_R8_miirakuB.pdf` | 令和8年度 三井楽B地区（八ノ川・岳・浜窄） (52d9909f4d8c0363) | 同 `11_R8_miirakuB.pdf` |
| `12_R8_saganoshima.pdf` | 令和8年度 嵯峨島地区 (4b84c6237d34ad69) | 同 `12_R8_saganoshima.pdf` |
| `13_R8_kishikuA.pdf` | 令和8年度 岐宿A地区 (a62488a1035a2ef2) | 同 `13_R8_kishikuA.pdf` |
| `14_R8_kishikuB.pdf` | 令和8年度 岐宿B地区 (3054ed5277451675) | 同 `14_R8_kishikuB.pdf` |
| `15_R8_naru.pdf` | 令和8年度 奈留地区 (cbe714c80d3e9418) | 同 `15_R8_naru.pdf` |

build は `tools/pdf-extractor/goto/cache/` に fetch した同じファイルを読む (ここのファイルは読まない)。

## 切り出した画像

PDF の 1 ページ目を画像にして、下の凡例の部分だけを切り出したもの。色や文字は変えていない。
黄島・赤島地区の凡例では、粗大ごみを除く 7 区分が同じ桃色になっていることを、ほかの地区と見比べるために置く。

| 画像 | 元の PDF | 切り出した範囲 (左, 上, 右, 下。紙面の幅と高さに対する割合) |
|---|---|---|
| `01_R8_fukueA-legend.png` | `01_R8_fukueA.pdf` (福江A地区) | (0.047, 0.756, 0.877, 0.918) |
| `05_R8_oushimaakashima-legend.png` | `05_R8_oushimaakashima.pdf` (黄島・赤島地区) | (0.047, 0.756, 0.877, 0.918) |
