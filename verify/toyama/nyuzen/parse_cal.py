# 入善町 地区別カレンダー PDF (1 ページ 12 か月) の日付ごとのマークを、画素の色で読む。
# マーク: 水色の袋 = 燃やせる (B)、桃色の輪郭の袋 = ビニ・プラ (V)、桃色で塗った袋 = 金属・粗大 (K)、
#         日付の数字の緑の丸 = リサイクル ● (R)、袋の中の「特」 = 特別収集 (T, 文字レイヤ)
# 使い方: python3 -I parse_cal.py <pdf> <out.json>
import sys, json, re, datetime as dt, pdfplumber, pypdfium2
WD = ['日','月','火','水','木','金','土']
S = 200/72
pdf, out = sys.argv[1], sys.argv[2]
p = pdfplumber.open(pdf).pages[0]
img = pypdfium2.PdfDocument(pdf)[0].render(scale=S).to_pil().convert('RGB')
px = img.load()
words = p.extract_words(extra_attrs=['size'])
heads = []
for w in words:
    if w['text'] != '日' or w['size'] < 12: continue
    row = [w]
    for k in WD[1:]:
        c = [v for v in words if v['text'] == k and abs(v['top']-w['top']) < 2 and v['x0'] > row[-1]['x0'] and v['x0']-row[-1]['x0'] < 70]
        if not c: break
        row.append(min(c, key=lambda v: v['x0']))
    if len(row) == 7: heads.append(row)
heads.sort(key=lambda r: (round(r[0]['top']/40), r[0]['x0']))
assert len(heads) == 12, len(heads)
months = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
# 祝日名・「休」などの文字 (桃色) は数えない: 数字と「特」以外の語の枠を除く
MASK = [(w['x0']-1, w['top']-1, w['x1']+1, w['bottom']+1) for w in words if w['size'] < 12 or w['text'] == '休']
def count(x0, y0, x1, y1):
    c = {'cyan': 0, 'mag': 0, 'green': 0}
    for X in range(int(x0*S), int(x1*S)):
        for Y in range(int(y0*S), int(y1*S)):
            if any(a <= X/S <= b2 and t <= Y/S <= b for a, t, b2, b in MASK if t < y1 and b > y0): continue
            r, g, b = px[X, Y]
            if r < 90 and g > 140 and b > 190: c['cyan'] += 1
            elif r > 190 and g < 90 and b > 90: c['mag'] += 1
            elif g > 120 and r < 90 and b < 120: c['green'] += 1
    return c
res, raw, warn = {}, {}, []
for i, row in enumerate(heads):
    y, m = months[i]
    cx = [(r['x0']+r['x1'])/2 for r in row]; cw = cx[1]-cx[0]
    top = row[0]['bottom']
    later = [h[0]['top'] for h in heads if h[0]['top'] > top+20 and abs(h[0]['x0']-row[0]['x0']) < 30]
    bot = min(later)-10 if later else top+140
    for w in words:
        if not (top < w['top'] < bot and cx[0]-cw/2 <= (w['x0']+w['x1'])/2 <= cx[6]+cw/2): continue
        mt = re.fullmatch(r'(\d+)(?:/(\d+))?', w['text'])
        if not mt or w['size'] < 12: continue
        c = min(range(7), key=lambda k: abs((w['x0']+w['x1'])/2 - (cx[k]-cw/2+6)) if False else abs(w['x0'] - (cx[k]-cw/2)))
        ds = [int(g) for g in mt.groups() if g]
        try: dates = [dt.date(y, m, d) for d in ds]
        except ValueError: continue
        if any((d.weekday()+1) % 7 != c for d in dates): warn.append(f'{dates} col {c}'); continue
        right = cx[c]+cw/2
        ic = count(w['x1']+1, w['top']-2, right-1, w['bottom']+2)
        nc = count(w['x0']-2, w['top']-2, w['x1']+2, w['bottom']+2)
        toku = any(v['text'] == '特' and w['x1'] < v['x0'] < right and abs(v['top']-w['top']) < 10 for v in words)
        marks = []
        if ic['cyan'] > 150: marks.append('B')
        if ic['mag'] > 150: marks.append('K' if ic['mag'] > 900 else 'V')
        if toku: marks = [x for x in marks if x != 'V'] + ['T']
        if nc['green'] > 600: marks.append('R')  # ●は1100以上。150〜250 は下の段の●の上端が枠に入っただけ (上原 4/1 で目視)
        for d in dates:
            res[str(d)] = marks; raw[str(d)] = [ic['cyan'], ic['mag'], nc['green']]
d = dt.date(2026, 4, 1)
while d <= dt.date(2027, 3, 31):
    if str(d) not in res and d.weekday() == 6: res[str(d)] = []  # 日曜の列は数字の位置が列の左外にあり、マークは無い
    d += dt.timedelta(1)
n = len(res)
json.dump({'cells': dict(sorted(res.items())), 'raw': raw, 'warn': warn}, open(out, 'w'), ensure_ascii=False, indent=0)
print(n, 'days', *warn)
