# 仙台市 (sendai) extractor

一次ソース: 市公式「収集曜日一覧」の区別 HTML (5 区)。照合相手: 同じ内容の区別 PDF「生活ごみ収集曜日一覧」(令和7年7月1日)。

```
node fetch.mjs                          # cache/ に HTML・PDF・年末年始のお知らせ・出し方ページ
EXTRACTED_AT=2026-12-15 node build.mjs  # course-*.yaml (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                         # PDF との全行照合・年末年始・祝日と改竄 15 通り
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・区・列 → 語彙・年末年始の特記・PDF との既知の食い違い (PDF_DIFFS) |
| `parse.mjs` | HTML の表 → 行、曜日の書き方 → 規則の鍵、住所 → 町名と番地、年末年始のお知らせ → 区分・曜日ごとの年末最後・年始最初 |
| `build.mjs` | 4 区分の曜日の組み合わせ = コース。年末年始は overrides、expandRange で全日を自己照合 |
| `extract_pdf.py` | 区別 PDF の罫線から格子を組み立てて表を読む (verify 用) |
| `verify.mjs` | PDF との照合 (住所の書き方の違いは ALIASES)、年末年始・祝日、改竄試験 |
