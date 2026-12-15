# 前橋市 ごみ収集カレンダー抽出 (txt-extractor/maebashi)

前橋市「家庭用 資源・ごみ収集カレンダー」令和8年度下半期 (2026年10月〜2027年3月) の
**テキスト版** 24 本から `municipalities/gunma/maebashi/2026-10--2027-03/course-*.yaml` を生成し、
同じカレンダーの **PDF 版** のマス目と照合する。`meta.yaml` と `taxonomy.yaml` は手書き (build は書かない)。

## 一次ソース

- テキスト版のページ: https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/2/51306.html
  (`tekisutoshimohannkiNN.txt`、No.1〜9・11・13〜26。No.10・12 は無い)
- PDF 版のページ: https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/2/51305.html
  (`r8shimoNN.pdf`、A3 2 ページ。地区名の列のある町名の表もこちら)
- 分別ルール (資源ごみの中身): https://www.city.maebashi.gunma.jp/kurashi_tetsuzuki/1/3/3/10371.html
- 町字: ABR 町字マスター (`_lib/abr.mjs`。配信元に届かなければ同梱版)

テキスト版は月ごとに次の形。

```
10月
可燃ごみは　火曜日と金曜日
プラ容器は　　　7日　　21日　　28日
不燃ごみは　　　14日
資源ごみは　　　5日　　19日
紙・衣類等は　　1日　　15日　　29日
```

可燃ごみだけが曜日 (休みの日は「※1日は除く」)、ほかは日付の列。富士見地区 (No.23・24) は
「びんは」「かんは」「ペットボトルは」、総社地区 (No.25・26) は「資源ごみと紙・衣類等は」の行になる。

## パイプライン

```
node fetch.mjs                          # ページ 3 つ・テキスト 24 本・PDF 24 本 (各 4MB)・ABR を cache/ に
EXTRACTED_AT=YYYY-MM-DD node build.mjs  # テキスト → course YAML。expandRange の再展開と抽出日付の一致を自己検証
node verify.mjs [--mutate]              # PDF 版・町名の表 2 つ・PDF の表紙と照合
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・番号・区分 → 語彙の対応 (`KIND2CATS`)・町名の別表記・不明の日 |
| `parse.mjs` | テキスト版の月ブロックと町名の表 (51305 / 51306) のパース |
| `areas.mjs` | 町名の表 → area (丁目の展開、例外の地域、富士見町・総社町総社の自治会) |
| `pdf_grid.py` | PDF 版 1 ページ目のマス目 (日の数字と英語・日本語の品目名) と表紙の町名を読む |

## 読み方の罠

- テキスト版 No.9 は、令和8年度下半期のあとに**令和7年度下半期の本文が続いている**。
  見出し「令和7年度下半期ごみ収集カレンダー №9」で読むのをやめる (ほかの番号に出たら止まる)
- 月の行の後ろに空白やタブがある。可燃の行は全角空白のものと半角空白のものがある
- 町名の表 (51305) は 1 か所「資資源・ごみ収集カレンダー」と字が重なっている (件数を確かめて読む)
- 51306 の表は古市町の 2 行目以降の説明が空欄 (前の行を引き継ぐ)
- 富士見町の表は列が 1 つ多い (地域の列)
- PDF の 1月は 24 と 31 が同じマスで、字が小さい。`pdf_grid.py` はこのマスを品目の持ち主にしない
- PDF の文字は pdftotext では読めない (Adobe-Japan1 の CMap が無い)。pdfplumber で読む

## 照合

`verify.mjs` の冒頭のコメントと `municipalities/gunma/maebashi/meta.yaml` の検証の notes を見る。
PDF 版との照合は区分 → 語彙の対応表を生成と共有しているので、対応表の誤りは見つからない。
