# カレンダー PDF 右端の縦書き町内会一覧 (x0>=740, 12pt) を列ごとに読み、読点で区切る
import sys, pdfplumber, unicodedata, json
out = {}
for k in sys.argv[2:]:
    p = pdfplumber.open(f'{sys.argv[1]}/2026_{k}.pdf').pages[0]
    cs = [c for c in p.chars if c['x0'] >= 700 and abs(c['size'] - 12) < 1.5 and c['top'] > 150 and c['top'] < 1150]
    cols = {}
    for c in cs: cols.setdefault(round(c['x0'] / 4), []).append(c)
    text = ''
    for x in sorted(cols, reverse=True):
        text += ''.join(c['text'] for c in sorted(cols[x], key=lambda c: c['top']))
    text = unicodedata.normalize('NFKC', text)
    out[k] = text
    print(k, text)
json.dump(out, open('areas_raw.json', 'w'), ensure_ascii=False, indent=1)
