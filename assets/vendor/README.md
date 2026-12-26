# 印刷用 PDF を作るための外部の部品

`assets/print-pdf.mjs` が、ページの「印刷用PDFを作る」が押されたときだけ読み込む。配布物をそのまま置いている
(pdf-lib は末尾の sourceMappingURL の行だけ外した)。

| ファイル | 元 | ライセンス |
|---|---|---|
| `pdf-lib.esm.min.js` | npm `pdf-lib` 1.17.1 `dist/` (https://github.com/Hopding/pdf-lib) | MIT (`LICENSE-pdf-lib.md`) |
| `fontkit.umd.min.js` | npm `@pdf-lib/fontkit` 1.1.1 `dist/` (https://github.com/Hopding/fontkit) | MIT |

文字は `assets/fonts/` の BIZ UDPゴシック (SIL Open Font License 1.1、`OFL.txt`)。
Google Fonts の `BIZUDPGothic-Regular.ttf` から、JIS X 0208 と cp932 の字、収録データに出る字だけを残した (4.7 MB → 2.0 MB)。

- 字を残す: `python3 -m fontTools.subset BIZUDPGothic-Regular.ttf --text-file=chars.txt --no-hinting --layout-features='' --name-IDs='*' --notdef-outline`
- 詰め直す: fontTools で `font['glyf'].padding = 4` にして保存する。これをしないと、pdf-lib の部分埋め込みで字が抜ける
  (字の位置の表が、奇数の位置から始まる字を指せないためと見られる。詰め直すと抜けは無くなった)
- 入っていない字は、紙面では「〓」になる
