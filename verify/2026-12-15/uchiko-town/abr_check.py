#!/usr/bin/env python3
"""私の区域名 (mine.json) と ABR 町字マスター (data/abr pref38、内子町) の大字名を比べる。

  python3 -I abr_check.py mine.json <data/abr/mt_town_fullset_pref38.csv.zip>

同名かどうかを見るだけ (区・自治会・集落が大字と同じ範囲だとは言えない)。
"""
import sys, json, zipfile, csv, io, collections, re
mine = json.load(open(sys.argv[1]))
z = zipfile.ZipFile(sys.argv[2])
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8-sig')))
u = [r for r in rows if r['city'] == '内子町']
oaza = {}
for r in u:
    if r['oaza_cho']: oaza.setdefault(r['oaza_cho'], (r['oaza_cho_kana'], r['machiaza_id']))
print('ABR 内子町: 行', len(u), ' 大字の種類', len(oaza))
print('  ', '、'.join(f'{k}({v[0]})' for k, v in sorted(oaza.items())))
hit = collections.defaultdict(list)
for aid, v in mine.items():
    for a in v['areas']:
        base = re.sub(r'（.*$', '', a).replace('自治会', '')
        subs = re.findall(r'（([^（）［］]+?)(?:［.*?］)?）', a)
        for cand in [base] + [s for x in subs for s in x.split('・')]:
            if cand in oaza: hit[cand].append((v['pdf'], a))
print('区域名 (本体または括弧内の集落名) が ABR の大字と同名:', len(hit))
for k, vs in sorted(hit.items()): print('  ', k, oaza[k], sorted({p for p, _ in vs}), [a for _, a in vs])
print('区域名に出てこない ABR の大字:', '、'.join(sorted(o for o in oaza if o not in hit)))
