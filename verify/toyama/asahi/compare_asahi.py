# 朝日町 PR の展開結果 (pr.json) と parse_cal.py の読み取り (cal_*.json) を全日比較する
import json, sys, datetime as dt
d = sys.argv[1]
pr = json.load(open(f'{d}/pr.json'))
M = {'1': 'sakaimiyazaki', '2': 'daira', '3': 'sasagawa', '4': '4tomari1ku2ku', '5': '5tomari2kunozoku',
     '6': '6tomari2kuhontyousaiwaityou', '7': '7tomari3ku', '8': '8gokasyousakuramatiasahigaoka',
     '9': '9gokasyoutukiyamakusanoakagawa', '10': '10nanbomatinanbohoka', '11': '11nanbonozoku',
     '12': '12tonomati', '13': '13yamazakinozoku', '14': '14ooienosyou', '15': '8gokasyousakuramatiasahigaoka'}
NO_R = {'15'}  # 桜町: 凡例の資源物の欄が「資源物（旭ヶ丘）」
MAP = {'B': {'burnable'}, 'V': {'non_burnable'}, 'K': {'metal', 'oversized'},
       'R': {'glass_bottle', 'beverage_can', 'plastic', 'paper'}}
days = [dt.date(2026, 4, 1)+dt.timedelta(i) for i in range(365)]
tot = ok = 0; bad = []
for c, p in M.items():
    cells = json.load(open(f'{d}/cal_{p}.json'))['cells']
    for x in days:
        k = x.isoformat()
        marks = [m for m in cells[k] if not (c in NO_R and m == 'R')]
        exp = set().union(*[MAP[m] for m in marks]) if marks else set()
        got = set(pr[c]['cal'].get(k, []))
        tot += 1
        if exp == got: ok += 1
        else: bad.append((c, k, sorted(exp-got), sorted(got-exp)))
print(f'{ok}/{tot} 一致')
for b in bad: print(b)
