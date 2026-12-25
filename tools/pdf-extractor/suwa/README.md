# 諏訪市 (suwa) extractor

一次ソース: 市公式「（令和8年度）諏訪市家庭ごみ収集カレンダーについて」に張られた冊子 PDF 1 本
(https://www.city.suwa.lg.jp/uploaded/attachment/50504.pdf)。2 ページ (燃やすごみ) と 3 ページ (資源物) の表を使う。

```
node fetch.mjs                          # cache/ に PDF と案内ページ
EXTRACTED_AT=2026-12-15 node build.mjs  # course-*.yaml (meta.yaml / taxonomy.yaml は手書き)
node verify.mjs                         # 目視の全マス照合 + 改竄 16 通り (1 分ほどかかる)
```

| ファイル | 役割 |
|---|---|
| `sources.mjs` | URL・期間・注意書きの文言・休み・3 ページの町内会の書き方の対応 (RESOURCE_TOKENS)・品目 → 語彙 |
| `extract.py` | pdfplumber の find_tables で 2 表を取り出す (JSON) |
| `parse.mjs` | 表 → 燃やすごみの組 / 資源物の行。振替でないマスが「第n ○曜日」そのものか、振替のマスの添えた曜日が実際と一致するかを検査 |
| `build.mjs` | 燃やすごみの組 × 資源物の行 = コース。classifyRules で規則化し、expandRange で全日を自己照合 |
| `verify.mjs` | 2・3 ページを目で読んだ値 (全マス) と生成 YAML の照合、改竄試験 |

## 改竄試験 (verify.mjs)

| 改竄 | 検出 |
|---|---|
| 資源物の日を 1 つ消す / 1 つ足す | 照合 A |
| 同日品目の 1 つ (hazardous) を消す | 照合 A |
| 燃やすごみの 2 つ目の曜日 木→金 | 照合 B |
| 第n を第1・3 → 第1・4 | 照合 A |
| 振替収集日 1/8 の override を 1 品目消す | 照合 A |
| 年末年始の休み 12/31 を消す | 照合 B |
| 町内会を別コースへ移す / 消す | 照合 A・B |
| 表: 振替の印を消す / 日付を 1 日ずらす / 添えた曜日を違える | build が停止 |
| 表: 町内会を資源物の表から消す / 未登録の番号まとめ語 | build が停止 |
| 表: 休みの注意書きを変える | build が停止 |
| 表: 燃やすごみの曜日を変える | 照合 B |
