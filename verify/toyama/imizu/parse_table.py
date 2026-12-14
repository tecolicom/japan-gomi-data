# 射水市 地区別カレンダー PDF の「燃えないごみ・リサイクル物」の表と「燃えるごみ」の囲みを読む (文字レイヤのある 13 本)。
#  表: 月の列 (4月〜3月) の日付、行の見出し (第n○曜日)、分類の列のアイコン (塗り色で判定)、収集区域の列のまとまり
#  まとまり (結合したセル) は、行の境目に罫線があるかを画素で見て決める
# 使い方: python3 -I parse_table.py <pdf> <out.json>
import sys, re, json, datetime as dt, collections
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from words import words
pdf, out = sys.argv[1], sys.argv[2]
pg, ws = words(pdf)
S = 3
img = pg.render(scale=S).to_pil().convert('RGB'); px = img.load()
def P(x, y): return px[int(x*S), int(y*S)]
# 表の見出し
hdr = [w for w in ws if w['text'] == '収集区域']
hdr = min(hdr, key=lambda w: w['top'])
ht = hdr['top']
mon = {}
for w in ws:
    m = re.fullmatch(r'(\d+)月', w['text'])
    if m and abs(w['top']-ht) < 3: mon[int(m.group(1))] = (w['x0']+w['x1'])/2
assert len(mon) == 12, mon
yobi = [w for w in ws if w['text'] == '曜日' and abs(w['top']-ht) < 3][0]
bunrui = [w for w in ws if w['text'] == '分類' and abs(w['top']-ht) < 3][0]
MO = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]
xs = [mon[m] for m in MO]; pitch = (xs[-1]-xs[0])/11
# 日付のセル
nums = [w for w in ws if w['top'] > ht+5 and xs[0]-pitch/2 < (w['x0']+w['x1'])/2 < xs[-1]+pitch/2
        and re.fullmatch(r'\d+(/\d+)?', w['text']) and (w['size'] > 8.5 or ('/' in w['text'] and w['size'] > 6))]
rows = []
for w in sorted(nums, key=lambda w: w['top']):
    if rows and abs(rows[-1][0]['top']-w['top']) < 4: rows[-1].append(w)
    else: rows.append([w])
rows = [r for r in rows if len(r) >= 6]
# 表の下端: 最後の行から下 (凡例の前)
res = {'rows': [], 'warn': []}
tops = [sum(v['top'] for v in r)/len(r) for r in rows]
bots = [sum(v['bottom'] for v in r)/len(r) for r in rows]
mid = [(t+b)/2 for t, b in zip(tops, bots)]
bnd = [mid[0]-(mid[1]-mid[0])/2] + [(mid[i]+mid[i+1])/2 for i in range(len(mid)-1)] + [mid[-1]+(mid[-1]-mid[-2])/2]
labels = [w for w in ws if re.match(r'第[１-５1-5]', w['text']) and yobi['x0']-25 < w['x0'] < yobi['x1']+25]
for i, r in enumerate(rows):
    dates = {}
    for w in r:
        k = min(range(12), key=lambda j: abs((w['x0']+w['x1'])/2-xs[j]))
        m = MO[k]; y = 2026 if m >= 4 else 2027
        t = w['text']
        if '/' in t:
            a, b = map(int, t.split('/')); mm = a; yy = 2026 if a >= 4 else 2027
            dates[m] = dt.date(yy, mm, b)
        else: dates[m] = dt.date(y, m, int(t))
    lab = [l['text'] for l in labels if bnd[i] < (l['top']+l['bottom'])/2 < bnd[i+1]]
    res['rows'].append({'label': lab, 'dates': {m: str(d) for m, d in dates.items()}, 'y': [bnd[i], bnd[i+1]]})
# アイコン (分類の列): 色ごとの画素を数える
ICON = {'燃': (64, 144, 240), 'プラ': (245, 150, 0), 'びん': (0, 100, 40), 'ペット': (228, 50, 35), '缶': (20, 20, 130), '紙': (115, 35, 130)}
def near(p, c, tol=60): return sum(abs(a-b) for a, b in zip(p, c)) < tol
ix0, ix1 = yobi['x1']+4, xs[0]-pitch/2-2
for rr in res['rows']:
    y0, y1 = rr['y']
    cnt = collections.Counter()
    for X in range(int(ix0*S), int(ix1*S), 2):
        for Y in range(int((y0+1)*S), int((y1-1)*S), 2):
            p = px[X, Y]
            for k, c in ICON.items():
                if near(p, c): cnt[k] += 1
    rr['icon_px'] = dict(cnt)
# 罫線: 行の境目に、列の幅の 7 割以上で背景と違う色の線があるか
def hline(xa, xb, y):
    best = 0
    for dy in range(-6, 7):
        Y = int(y*S)+dy
        row = [px[X, Y] for X in range(int(xa*S), int(xb*S))]
        base = collections.Counter(row).most_common(1)[0][1]/len(row)
        best = max(best, base)
    return best
res['bnd'] = bnd
res['icon_x'] = [ix0, ix1]
res['area_x'] = [hdr['x0']-8, yobi['x0']-6]
WDJ = '月火水木金土日'
Z = str.maketrans('１２３４５', '12345')
for rr in res['rows']:
    lab = ''.join(rr['label']).translate(Z)
    m = re.search(r'第(\d)(.)曜日', lab)
    if not m: res['warn'].append(f'no label {rr["dates"]}'); continue
    n, wd = int(m.group(1)), WDJ.index(m.group(2))
    rr['nth'], rr['wd'] = n, wd
    for mm, d in rr['dates'].items():
        d = dt.date.fromisoformat(d)
        y = 2026 if mm >= 4 else 2027
        first = dt.date(y, mm, 1); off = (wd-first.weekday()) % 7
        try: nom = first + dt.timedelta(off + 7*(n-1))
        except Exception: nom = None
        if nom != d: rr.setdefault('moved', {})[mm] = [str(nom), str(d)]
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
for rr in res['rows']: print(''.join(rr['label']), len(rr['dates']), rr.get('moved', ''))
print(res['warn'])
