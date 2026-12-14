# 入善町 PR の展開結果 (expand_courses.mjs) と、地区別カレンダー PDF を画素の色で読んだ結果 (parse_cal.py) を全日比較する
import json, sys, datetime as dt
d = sys.argv[1]
pr = json.load(open(f'{d}/pr.json'))
M = {'1':['nyuzen--a'],'2':['nyuzenB'],'3':['uehara'],'4':['aoki','iino'],'5':['kosurido','kunugiyamaa'],
     '6':['araya'],'7':['kunugiyamab'],'8':['yokoyama'],'9':['hunami','nojyu']}
MAP = {'B':{'burnable'},'V':{'non_burnable'},'T':{'non_burnable'},'K':{'metal','oversized','spray_can'},
       'R':{'glass_bottle','beverage_can','pet_bottle','plastic','paper'}}
days = [dt.date(2026,4,1)+dt.timedelta(i) for i in range(365)]
tot = ok = 0; bad = []
for c, pdfs in M.items():
    cal = pr[c]['cal']
    for p in pdfs:
        cells = json.load(open(f'{d}/cal_{p}.json'))['cells']
        for x in days:
            k = x.isoformat()
            exp = set().union(*[MAP[m] for m in cells.get(k, [])]) if cells.get(k) else set()
            got = set(cal.get(k, []))
            tot += 1
            if exp == got: ok += 1
            else: bad.append((c, p, k, sorted(exp-got), sorted(got-exp)))
print(f'{ok}/{tot} 一致')
for b in bad: print(b)
