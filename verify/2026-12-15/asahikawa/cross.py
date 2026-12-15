# 3 通りの読み (A2 の rect の色 / A2 の 50dpi 画像の画素 / A4 月別版の rect の色) を突き合わせる。
# 使い方: python3 -I cross.py <a2.json> <jpg.json> <a4.json>
import sys, json
a2, jpg, a4 = (json.load(open(f)) for f in sys.argv[1:4])
jpg = {p: {d: v['m'] for d, v in c.items()} for p, c in jpg.items()}
for name, x, y in (('A2 rect ↔ A4 rect', a2, a4), ('A2 rect ↔ JPG 画素', a2, jpg), ('JPG 画素 ↔ A4 rect', jpg, a4)):
    n = 0
    for p in y:
        if p not in x: continue
        for d in x[p]:
            n += 1
            if x[p][d] != y[p][d]: print('  不一致', name, p, d, x[p][d], y[p][d])
    print(name, n, 'マス')
