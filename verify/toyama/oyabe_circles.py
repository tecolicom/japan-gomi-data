# 小矢部市カレンダー: 可燃の収集日は日付の数字を囲む円 (22x20pt の曲線)。円の中心に最も近い日付の数字を当てる
import sys, json, datetime as dt, pdfplumber
p = pdfplumber.open(sys.argv[1]).pages[0]
ws = p.extract_words()
WD = '日月火水木金土'
heads = []
for w in ws:
    if w['text'] != '日': continue
    row = [w]
    for k in WD[1:]:
        c = [v for v in ws if v['text'] == k and abs(v['top'] - w['top']) < 2 and 0 < v['x0'] - row[-1]['x0'] < 40]
        if not c: break
        row.append(min(c, key=lambda v: v['x0']))
    if len(row) == 7: heads.append(row)
heads.sort(key=lambda r: (round(r[0]['top']), r[0]['x0']))
assert len(heads) == 12, len(heads)
months = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
nums = []  # (date, cx, cy)
for i, row in enumerate(heads):
    y, m = months[i]; cx = [(r['x0'] + r['x1']) / 2 for r in row]
    top = row[0]['bottom']
    cand = [w for w in ws if w['text'].isdigit() and cx[0] - 12 < (w['x0'] + w['x1']) / 2 < cx[6] + 12 and top < w['top'] < top + 120]
    cand.sort(key=lambda w: w['top'])
    rowsy = sorted({round(w['top']) for w in cand})
    for w in cand:
        c = min(range(7), key=lambda k: abs((w['x0'] + w['x1']) / 2 - cx[k]))
        try: d = dt.date(y, m, int(w['text']))
        except ValueError: continue
        if (d.weekday() + 1) % 7 != c: continue
        nums.append((d, (w['x0'] + w['x1']) / 2, (w['top'] + w['bottom']) / 2))
got = {}
circ = [o for o in p.curves if 18 < o['width'] < 26 and 16 < o['height'] < 24]
for o in circ:
    ox, oy = (o['x0'] + o['x1']) / 2, (o['top'] + o['bottom']) / 2
    d, x, yy = min(nums, key=lambda n: (n[1] - ox) ** 2 + (n[2] - oy) ** 2)
    dist = ((x - ox) ** 2 + (yy - oy) ** 2) ** .5
    got[str(d)] = round(dist, 1)
print(len(nums), len(circ), len(got), max(got.values()))
json.dump(sorted(got), open(sys.argv[2], 'w'))
