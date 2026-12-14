# 福光の日付表で、赤文字 (振替) の数字と、第 n 曜日の規則からずれた日付が一致するかを見る。
import sys, json, re, datetime as dt, unicodedata, pdfplumber
from PIL import Image
pdf, png, tab = sys.argv[1:4]
p = pdfplumber.open(pdf).pages[0]; im = Image.open(png).convert('RGB'); k = 200/72
chars = [c for c in p.chars if c['text'].isdigit() and c['top'] > p.height*0.6]
def red(c):
    return c.get('non_stroking_color')
cols = {}
for c in chars:
    cols.setdefault(str(c.get('non_stroking_color')), 0); cols[str(c.get('non_stroking_color'))] += 1
print(cols)
