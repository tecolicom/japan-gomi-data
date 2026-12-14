# 朝日町 地区別カレンダー PDF (1 ページ 12 か月) のマスごとの区分を読む。
# 2 通りで読み、食い違いを warn に出す:
#  text: マスの中の文字 (燃やせるごみ / ビニ・プラ / 金属・粗大 / 資 源 物)
#  color: マスの塗り (桃 = 燃やせる、青 = ビニ・プラ、橙 = 金属・粗大、緑の三角 = 資源物)
# 使い方: python3 -I parse_cal.py <pdf> <out.json>
import sys, json, re, datetime as dt, pypdfium2
pdf, out = sys.argv[1], sys.argv[2]
S = 3
doc = pypdfium2.PdfDocument(pdf); pg = doc[0]
img = pg.render(scale=S).to_pil().convert('RGB'); px = img.load()
# 文字の位置は pdfium から取る (pdfplumber は空白の後ろの文字の x が描画とずれることがあった: 殿町 8/1)
H = pg.get_height(); tp = pg.get_textpage()
chars = []
for i in range(tp.count_chars()):
    t = tp.get_text_range(i, 1)
    l, b, r, tt = tp.get_charbox(i, loose=True)
    chars.append((t, l, H-tt, r, H-b, round(tt-b, 1)))
ws, cur = [], None
for t, l, top, r, bot, sz in chars:
    if t.strip() == '' or t in '\r\n':
        cur = None; continue
    if cur and abs(cur['size']-sz) < .2 and abs(cur['top']-top) < 3 and -1 < l-cur['x1'] < sz*.3:
        cur['text'] += t; cur['x1'] = r; continue
    cur = {'text': t, 'x0': l, 'x1': r, 'top': top, 'bottom': bot, 'size': sz}; ws.append(cur)
WD = '日月火水木金土'
heads = []
for w in ws:
    if w['text'] != '日' or abs(w['size']-15.9) > .5: continue
    row = [w]
    for k in WD[1:]:
        c = [v for v in ws if v['text'] == k and abs(v['top']-w['top']) < 2 and 0 < v['x0']-row[-1]['x0'] < 80]
        if not c: break
        row.append(min(c, key=lambda v: v['x0']))
    if len(row) == 7: heads.append(row)
heads.sort(key=lambda r: (round(r[0]['top']/50), r[0]['x0']))
assert len(heads) == 12, len(heads)
months = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
LAB = {'燃やせるごみ': 'B', 'ビニ': 'V', '金属': 'K', '資': 'R'}  # 「・」で語が切れるので頭の語で見る
COL = {'B': (238, 135, 180), 'V': (134, 179, 224), 'K': (250, 192, 61), 'R': (171, 205, 3)}
def kind(rgb):
    for k, c in COL.items():
        if sum(abs(a-b) for a, b in zip(rgb, c)) < 30: return k
    return None
res, warn = {}, []
for i, row in enumerate(heads):
    y, m = months[i]
    cx = [(h['x0']+h['x1'])/2 for h in row]; cw = cx[1]-cx[0]
    top = row[0]['bottom']
    later = [h[0]['top'] for h in heads if h[0]['top'] > top+20 and abs(h[0]['x0']-row[0]['x0']) < 30]
    bot = min(later)-40 if later else top+165
    nums = [w for w in ws if abs(w['size']-15.4) < .3 and top < w['top'] < bot and re.fullmatch(r'\d+(/\d+)?', w['text'])
            and cx[0]-cw/2 < w['x0'] < cx[6]+cw/2]
    for w in nums:
        col = min(range(7), key=lambda k: abs(w['x0'] - (cx[k]-cw/2+6)))
        ds = [int(t) for t in w['text'].split('/')]
        dates = [dt.date(y, m, d) for d in ds]
        if any((d.weekday()+1) % 7 != col for d in dates): warn.append(f'col {w["text"]} {m}'); continue
        x0, x1 = cx[col]-cw/2, cx[col]+cw/2
        nxt = [v['top'] for v in nums if v['top'] > w['top']+5]
        yb = min(min(nxt) if nxt else w['top']+34, w['top']+34)
        tl = {LAB[v['text']] for v in ws if v['text'] in LAB and x0 < (v['x0']+v['x1'])/2 < x1 and w['top'] < v['top'] < yb}
        # 色: 数字の左上 (塗りの地) と、マスの右下 (資源物の三角)
        base = kind(px[int((w['x0']-2)*S), int((w['top']+6)*S)])
        tri = kind(px[int((w['x0']+26)*S), int((w['top']+11)*S)])
        cl = {k for k in (base, tri) if k}
        if tl != cl: warn.append(f'{dates[0]} text {sorted(tl)} color {sorted(cl)}')
        for d in dates: res[str(d)] = sorted(tl)
d = dt.date(2026, 4, 1)
while d <= dt.date(2027, 3, 31):
    if str(d) not in res: warn.append(f'missing {d}')
    d += dt.timedelta(1)
json.dump({'cells': dict(sorted(res.items())), 'warn': warn}, open(out, 'w'), ensure_ascii=False, indent=0)
print(len(res), 'days', len(warn), 'warn', *warn[:8])
