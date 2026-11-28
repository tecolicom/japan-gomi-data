# ふじみ野市 extractor

市公式「地域収集カレンダー」(A〜D 地域、A3判 1 ページの通年カレンダー PDF) から
course YAML を生成する。手順の全体は [`docs/playbook.md`](../../../docs/playbook.md)。

```
fetch.mjs              一次ソース (日本語版 PDF 4 本) + 照合用 (英語版 PDF 4 本) の取得
fetch-yomi.mjs         ABR 町字マスター → cache/abr-town.json (yomi / machiaza_id)
extract_fujimino.py    PDF → {category: [日付...]} (pdfplumber)
build.mjs              抽出 → classify → course YAML (自己検証つき)
verify.mjs             英語版 PDF (別組版) の独立抽出と全日照合
sources.mjs            URL・コース・地区 (町名) の定義
```

使い方:

```
node fetch.mjs && node fetch-yomi.mjs
EXTRACTED_AT=YYYY-MM-DD node build.mjs
node verify.mjs
```

- 抽出には **pdfplumber を持つ python** が要る (`_lib/python.mjs` の `findPython()` が探す)。
- 日本語版 PDF は、この環境の pdftotext では Adobe-Japan1 マッピング欠落で読めないが、
  テキスト層自体は健全で pdfplumber では全文字が読める。画像 PDF ではない。
- セルには品目ラベル文字列と品目色の背景が併記されている。build 側の抽出は文字列を正とし、
  背景色と全セル照合する (食い違えば throw)。6 週必要な月の最終週は最終行セルの斜め分割で
  表され、そこの日付だけ文字列が無いので背景色 (三角の上下) で決める。
- 英語版 PDF は全面アウトライン化されていてラベル文字列が読めないため、
  verify では日付数字 + 背景色だけで独立抽出する。
- 粗大ごみは市の分別 BOOK 上も集積所収集 (一部品目は有料の納付券を貼る) で、
  カレンダーの「有害・粗大」の日に出す。申込制の戸別収集ではない。
