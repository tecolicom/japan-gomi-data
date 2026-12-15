# 舟橋村 令和8年度カレンダー (A3 1枚、文字の層なし) を画像の色で読む。PR の書き起こしは見ずに作成。
# 12 か月のブロック (3列×4段)、各ブロックは 5 段 (6 週ある月は 5 段目を上下に分ける)。
# マスの中の色の画素を数える: 桃=可燃、白地+水色の枠=プラ、灰=不燃、青=びん・缶(+ペット)、
# 濃い灰の小箱=古紙類、桃の下段の濃い文字=剪定枝、青のマスの黒い枠=ペット・紙容器 (第4木)。
# 使い方: python3 -I read_cal.py <pdf> <out.json>
import sys, json, datetime as dt, calendar
import pypdfium2 as pdfium
pdf, out = sys.argv[1], sys.argv[2]
im = pdfium.PdfDocument(pdf)[0].render(scale=2).to_pil().convert('RGB'); px = im.load()
BX = [47, 585, 1124]; TOP0, BH, RH = 238, 482, 71.2
MO = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
def feats(x, y, dx, dy):
    f = dict(pink=0, blue=0, grey=0, cyan=0, white=0, kosi=0, dark_low=0, black=0, n=0)
    for X in range(int(x-dx), int(x+dx)):
        for Y in range(int(y-dy), int(y+dy)):
            r, g, b = px[X, Y]; f['n'] += 1
            if r > 190 and 60 < g < 160 and 100 < b < 210: f['pink'] += 1
            elif r < 120 and 100 < g < 200 and b > 160: f['blue'] += 1
            elif r < 130 and g > 150 and b > 200: f['cyan'] += 1
            elif 165 < r < 215 and g >= r-3 and abs(g-b) < 18 and g < 232 and b >= r-3: f['grey'] += 1
            elif r > 232 and g > 232 and b > 232: f['white'] += 1
            if 110 < r < 150 and abs(r-g) < 10 and abs(g-b) < 10 and Y > y+dy*0.1: f['kosi'] += 1
            if r+g+b < 330 and Y > y+dy*0.35: f['dark_low'] += 1
            if r+g+b < 120: f['black'] += 1
    return f
res = {}
for i, (yy, mm) in enumerate(MO):
    br, bc = divmod(i, 3)
    first = dt.date(yy, mm, 1); nd = calendar.monthrange(yy, mm)[1]
    off = (first.weekday()+1) % 7   # 日曜はじまり
    nweeks = (off+nd+6)//7
    for d in range(1, nd+1):
        k, w = divmod(off+d-1, 7)
        x = BX[bc]+36+73*w; yc = TOP0+BH*br+100+RH*(k+.5) if k < 5 else None
        dy = 32
        if nweeks == 6 and k >= 4:
            other = (w in [(off+dd-1) % 7 for dd in range(1, nd+1) if (off+dd-1)//7 == (9-k)])
            if other:
                yc = TOP0+BH*br+100+RH*4.5 + (-RH/4 if k == 4 else RH/4); dy = 15
            else: yc = TOP0+BH*br+100+RH*4.5
        res[str(dt.date(yy, mm, d))] = dict(feats(x, yc, 30, dy), x=x, y=round(yc), half=dy == 15)
json.dump(res, open(out, 'w'), indent=0)
# 分類 (閾値は 365 マスの分布で、間が大きく空いている所に置いた)
cal = {}
for d, v in res.items():
    s = 0.47 if v['half'] else 1
    t = []
    if v['pink'] > 800*s:
        t.append('可燃')
        if v['dark_low'] > 250*s: t.append('剪定枝')
    elif v['blue'] > 1000*s:
        t.append('びん・缶'); t.append('ペット・紙容器' if v['black'] > 150 else 'ペット')
    elif v['grey'] > 1000*s:
        t.append('不燃')
        if v['kosi'] > 300: t.append('古紙類')
    elif v['white'] > 2000*s and v['cyan']+v['blue'] > 100 and v['black'] > 150: t.append('プラ')
    cal[d] = t
json.dump({'feats': res, 'cal': cal}, open(out, 'w'), ensure_ascii=False, indent=0)
