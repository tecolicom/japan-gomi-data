#!/bin/bash
# 中津川市ごみカレンダーの独立検証 (再現手順)。要: pdfplumber, numpy, PIL, tesseract, poppler-utils, node
# 使い方: run.sh <japan-gomi-data のパス (node_modules 済み)> <検証する course YAML のディレクトリ>
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd); REPO=$1; YAML=$2
W=$(mktemp -d); SRC=$W/src; mkdir -p $SRC
B=https://www.city.nakatsugawa.lg.jp/material/files/group/56
for f in R8nakatsutiku.pdf R8keihokutiku.pdf 804eigoban.pdf 805chugokugoban.pdf 806porutogarugoban.pdf; do curl -sS -o $SRC/$f $B/$f; done
sha256sum $SRC/*.pdf
pdftoppm -r 400 -png $SRC/R8nakatsutiku.pdf $SRC/hn; pdftoppm -r 400 -png $SRC/R8keihokutiku.pdf $SRC/hk
python3 -I $H/ja_ocr.py $SRC/R8nakatsutiku.pdf $SRC/hn-1.png > $W/ja_n.json
python3 -I $H/ja_ocr.py $SRC/R8keihokutiku.pdf $SRC/hk-1.png > $W/ja_k.json
for l in 804eigoban 805chugokugoban 806porutogarugoban; do python3 -I $H/textlayer.py $SRC/$l.pdf > $W/$l.json; done
python3 -I $H/build_truth.py $W $SRC          # 4 系統の不一致一覧 + truth.json
python3 -I $H/sanity.py $W/truth.json         # 曜日・祝日・休業日との重なり
node $H/verify_yaml.mjs $REPO $YAML $W/truth.json
