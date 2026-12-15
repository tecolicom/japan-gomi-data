#!/usr/bin/env python3
"""町名の表 (areas.py の rows.json) を自分で丁目に展開し、PR の course-*.yaml の areas と比べる。ABR とも比べる。

使い方: python3 -I compare_areas.py rows05.json <PR の作業ツリー> [<ABR の mt_town csv/zip があるディレクトリ>]
"""
import sys, re, json, os, glob, csv, io, zipfile
import yaml

rows = json.load(open(sys.argv[1]))['rows']
wt = sys.argv[2]


def expand(town):
    town = re.sub(r'\(.*?\)|（.*?）', '', town)
    m = re.fullmatch(r'(.+?)(\d+)丁目～(\d+)丁目', town)
    if m:
        return ['%s%d丁目' % (m.group(1), i) for i in range(int(m.group(2)), int(m.group(3)) + 1)]
    m = re.fullmatch(r'(.+?)((?:\d+丁目・)+\d+丁目)', town)
    if m:
        return [m.group(1) + x for x in m.group(2).split('・')]
    assert '～' not in town and '・' not in town, town
    return [town]


exp = {}   # 名前 → (番号, 表の町名)
excs = []  # (表の町名, 説明, 番号)
for r in rows:
    if 'fujimi' in r:
        parts = r['town'].split('、')
        for p in parts:
            m = re.fullmatch(r'富士見町赤城山のうち', p)
            if m:
                continue
            m = re.findall(r'「(.+?)」', p)
            if m:
                for j in m:
                    excs.append(('富士見町赤城山', j + '自治会', r['main']))
                continue
            exp['富士見町' + p] = (r['main'], r['town'][:10])
        continue
    for n in expand(r['town']):
        if n in exp:
            assert exp[n][0] == r['main'], (n, exp[n], r)
        exp[n] = (r['main'], r['town'])
    for desc, no in r['exc']:
        excs.append((r['town'], desc, no))

pr = {}
for f in sorted(glob.glob(os.path.join(wt, 'municipalities/gunma/maebashi/2026-10--2027-03/course-*.yaml'))):
    y = yaml.safe_load(open(f, encoding='utf-8'))
    c = int(y['metadata']['course'])
    for a in y['metadata']['areas']:
        assert a['name'] not in pr, a['name']
        pr[a['name']] = dict(a, course=c)
print('表の行', len(rows), '→ 展開した町名', len(exp), '+ 例外', len(excs), '/ PR の area', len(pr))
plain = {n: a for n, a in pr.items() if '（' not in n}
paren = {n: a for n, a in pr.items() if '（' in n}
print('PR: 括弧なし', len(plain), '括弧つき', len(paren))
for n in sorted(set(exp) | set(plain)):
    if n not in plain:
        print('表にあって PR に無い:', n, exp[n])
    elif n not in exp:
        print('PR にあって表に無い:', n, plain[n]['course'], plain[n].get('note'))
    elif exp[n][0] != plain[n]['course']:
        print('番号が違う:', n, exp[n], plain[n]['course'])
print('--- 例外 (表) と PR の括弧つき area')
used = set()
for town, desc, no in excs:
    base = re.sub(r'\d+丁目.*', '', town)
    cand = [n for n, a in paren.items() if a['course'] == no and n.startswith(base) and n not in used]
    hit = [n for n in cand if desc.replace('自治会の方', '自治会') in n or desc in n]
    if len(hit) != 1 and len(cand) == 1:
        hit = cand
    if len(hit) == 1:
        used.add(hit[0])
        print('  %s（%s）No.%d → PR %s' % (town, desc, no, hit[0]))
    else:
        print('  !! %s（%s）No.%d → PR 候補 %s' % (town, desc, no, cand))
for n in sorted(set(paren) - used):
    print('  PR だけ:', n, paren[n]['course'], paren[n].get('note'))
print('--- note のある area')
for n, a in sorted(pr.items()):
    if a.get('note'):
        print('  No.%d %s: %s' % (a['course'], n, a['note']))
json.dump({'exp': exp, 'excs': excs, 'pr': pr}, open(os.path.join(os.path.dirname(sys.argv[1]), 'areas_cmp.json'), 'w'), ensure_ascii=False, indent=1)
