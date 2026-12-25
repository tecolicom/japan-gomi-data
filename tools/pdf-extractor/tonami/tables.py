# PDF 1 ページ目の表を pdfplumber で読み、JSON (表の配列。表は行の配列、行はセルの配列) で標準出力へ。
# 使い方: <python> tables.py <pdf>
import sys, json
import pdfplumber

with pdfplumber.open(sys.argv[1]) as pdf:
    sys.stdout.write(json.dumps(pdf.pages[0].extract_tables(), ensure_ascii=False))
