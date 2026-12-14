# 黒部市: 文字層で読んだセルのラベル (cal_*.json) と PR の展開を、地区ごと・日ごとに比べる
import json, sys, datetime as dt
D = sys.argv[1]; pr = json.load(open(f'{D}/pr.json'))
FILES = [f'0500{n}' for n in range(18, 33)]  # 掲載順 = course 1..15
LAB = {'もやせる': 'B', 'ビニ・プラ': 'V', '金属・粗大': 'K', '資源物': 'R', 'ビン・缶': 'G', '紙容器・段ボール': 'P', 'プラ資源': 'L'}
G = {'burnable': 'B', 'non_burnable': 'V', 'metal': 'K', 'oversized': 'K', 'hazardous': 'K', 'spray_can': 'K'}
tot = ok = 0
for i, f in enumerate(FILES):
    c = json.load(open(f'{D}/cal_{f}.json'))['cells']
    v = pr[str(i + 1)]; uz = i >= 10
    bad = []
    d = dt.date(2026, 4, 1)
    while d <= dt.date(2027, 3, 31):
        s = d.isoformat(); m = {LAB[x] for x in c.get(s, []) if x in LAB}
        if s in ('2026-08-31',) and 'B' in {LAB[x] for x in c.get('2026-08-24', []) if x in LAB}: m.add('B')  # 斜線セル (画像で確認)
        cs = set(v['cal'].get(s, [])); g = {G[x] for x in cs if x in G}
        if uz:
            if cs & {'glass_bottle', 'beverage_can'}: g.add('G')
            if 'paper' in cs: g.add('P')
            if 'plastic' in cs: g.add('L')
            if 'pet_bottle' in cs: g.add('PET?')
        else:
            r = cs & {'glass_bottle', 'beverage_can', 'pet_bottle', 'paper', 'plastic'}
            if r: g.add('R' if len(r) == 5 else 'R?')
        tot += 1
        if m == g: ok += 1
        else: bad.append((s, sorted(m), sorted(g)))
        d += dt.timedelta(1)
    print(f, v['name'], len(bad), bad[:6])
print('日', tot, '一致', ok)
