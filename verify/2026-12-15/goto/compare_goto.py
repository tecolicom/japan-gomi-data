#!/usr/bin/env python3 -I
"""自分の書き起こし (mine.json = expand.py、areas.json = areas.py) と PR の全日展開 (yaml.json) を比べる。

  python3 -I compare_goto.py mine.json areas.json yaml.json

- コース (暦) ごと: 収録期間 365 日の (日付, 種別キー) の全組
- 区域 (町内会) ごと: 所属コース (= カレンダー PDF)
凡例の区分 → 種別キーは taxonomy.yaml の説明どおり (PR の当て方をそのまま使う。当て方の妥当性は REPORT で別に述べる)。
"""
import sys, json, re, datetime, unicodedata, collections

KEY = {
    '燃やすごみ': ['burnable'], '燃やせないごみ': ['non_burnable'], '有害ごみ': ['hazardous'],
    '資源ごみ1': ['beverage_can', 'glass_bottle', 'pet_bottle'], '資源ごみ2': ['plastic'],
    '資源ごみ3': ['paper_cloth'], '資源ごみ4': ['metal'],
}
KEY['すべて'] = sorted({k for v in KEY.values() for k in v})
N = lambda s: unicodedata.normalize('NFKC', s)

mine = json.load(open(sys.argv[1])); areas = json.load(open(sys.argv[2])); pr = json.load(open(sys.argv[3]))

# PDF ↔ コース: PDF の題 (● 福江A地区 ●) とコース名
by_name = {}
for c, v in pr.items():
    assert v['name'] not in by_name; by_name[v['name']] = c
pdf2course = {}
for fn, v in mine.items():
    title = re.match(r'● (.*?) ●', v['title']).group(1)
    assert title in by_name, title
    pdf2course[fn] = by_name[title]
assert len(set(pdf2course.values())) == len(pr) == 15

d0 = datetime.date(2026, 4, 1)
days = [(d0 + datetime.timedelta(i)).isoformat() for i in range(365)]
tot = pairs = bad = 0
for fn, v in mine.items():
    c = pdf2course[fn]; pc = pr[c]['cal']
    assert not pr[c].get('unknown'), (c, pr[c]['unknown'])
    assert set(pc) <= set(days), sorted(set(pc) - set(days))[:5]      # 期間外に展開していない
    nb = 0
    for d in days:
        a = {k for cat in v['cal'].get(d, []) for k in KEY[cat]}; b = set(pc.get(d, []))
        tot += 1; pairs += len(a | b)
        if a != b:
            nb += 1; print('不一致', fn, c, d, '資料', sorted(a - b), 'PR', sorted(b - a))
    bad += nb
    print(f"{fn} -> course {c} {pr[c]['name']}: 収集日 資料 {len(v['cal'])} / PR {len(pc)}  不一致 {nb}")
print(f'暦: {len(mine)} コース × {len(days)} 日 = {tot} 日、(日付, 種別) {pairs} 組、不一致 {bad} 日')

# 区域
ma = collections.defaultdict(list)
for o in areas:
    for n in o['names']:
        ma[N(n)].append((pdf2course[o['pdf']], o['region']))
pa = collections.defaultdict(list)
for c, v in pr.items():
    assert len(v['areas']) == len(v['notes'])
    for a, note in zip(v['areas'], v['notes']):
        pa[N(a if isinstance(a, str) else a['name'])].append((c, note))
nm = sum(map(len, ma.values())); npr = sum(map(len, pa.values()))
print(f'区域: 資料 {nm} (名前の種類 {len(ma)}) / PR {npr} (名前の種類 {len(pa)})')
for a in sorted(set(ma) - set(pa)): print('  資料だけ:', a, ma[a])
for a in sorted(set(pa) - set(ma)): print('  PR だけ:', a, pa[a])
ok = 0
for a in sorted(set(ma) & set(pa)):
    m = sorted(ma[a]); p = sorted(pa[a])
    # 同名 (城山町・浜町・職人町・山崎・岳・久木山 など) は (コース, 地区) の組で照合。PR の note は地区名で始まる
    if [x[0] for x in m] == [x[0] for x in p] and all(pp[1].startswith(mm[1]) for mm, pp in zip(m, p)):
        ok += len(m)
    else:
        print('  所属の違い:', a, '資料', m, 'PR', p)
    if len(m) > 1: print('  同名', a, m)
print(f'  所属コース・地区が同じ区域: {ok} / {nm}')
