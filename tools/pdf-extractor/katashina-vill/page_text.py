# PDF のページを pdfplumber でテキストにして標準出力へ。
# 広報かたしなは pdftotext だと Adobe-Japan1 の CMap が無い環境で読めないため pdfplumber を使う。
# 使い方: <python> page_text.py <pdf> <page(1始まり。0 なら全ページ)>
import sys
import pdfplumber

with pdfplumber.open(sys.argv[1]) as pdf:
    n = int(sys.argv[2])
    pages = pdf.pages if n == 0 else [pdf.pages[n - 1]]
    sys.stdout.write('\n'.join((p.extract_text() or '') for p in pages))
