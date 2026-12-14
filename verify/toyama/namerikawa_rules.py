# セル色の判定結果を凡例の曜日規則と比べ、規則から外れる日を一覧にする
import sys, json, datetime as dt
D = sys.argv[1]
RULES = {
 'hama': ('火金', 3, (2,4), '木', 1), 'hayatsuki': ('火金', 4, (1,3), '木', 2),
 'higashi': ('火金', 2, (1,3), '月', 4), 'higashikadumi': ('月木', 4, (1,3), '金', 2),
 'kita': ('月木', 4, (1,3), '火', 2), 'naka': ('火金', 1, (2,4), '月', 3),
 'nishi': ('月木', 3, (2,4), '火', 1), 'nishikadumi': ('月木', 1, (2,4), '金', 3),
 'yama': ('月木', 2, (1,3), '金', 4)}
WD = '月火水木金土日'
TH = 800
res = {}
for k, (kanen, fun, r1n, r1d, r2) in RULES.items():
    c = json.load(open(f'{D}/cells_{k}.json'))['cells']
    lab, dev = {}, []
    d = dt.date(2026, 4, 1)
    while d <= dt.date(2027, 3, 31):
        s = d.isoformat(); w = WD[d.weekday()]; n = (d.day - 1) // 7 + 1
        exp = set()
        if w in kanen: exp.add('kanen')
        if w == '水' and n == fun: exp.add('funen')
        if w == r1d and n in r1n: exp.add('shigen1')
        if w == '水' and n == r2: exp.add('shigen2')
        got = {x for x, v in c[s].items() if v > TH} if s in c else None
        lab[s] = sorted(got) if got is not None else None
        if got != exp: dev.append((s, w, sorted(exp), lab[s]))
        d += dt.timedelta(1)
    res[k] = lab
    print(k, len(dev))
    for x in dev: print('  ', x)
json.dump(res, open(f'{D}/labels.json', 'w'), ensure_ascii=False)
