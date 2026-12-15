#!/usr/bin/env python3 -I
"""PR の course-*.yaml の areas (name / yomi / machiaza_id / note) を、町別地区検索一覧 (towns.json) と
ABR 町字マスター (data/abr/mt_town_fullset_pref38.csv.zip、lg_code 382019) に照らす。
使い方: python3 -I check_areas.py <PR の course ディレクトリ> towns.json <abr zip>
"""
import sys, os, re, glob, csv, io, zipfile, json, collections, unicodedata
import yaml

cdir, towns_p, abr_p = sys.argv[1:4]
towns = json.load(open(towns_p))
z = zipfile.ZipFile(abr_p)
abr = [r for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), encoding='utf-8')) if r['lg_code'] == '382019']
live = [r for r in abr if not r['ablt_date']]
print('ABR 382019:', len(abr), '行 (廃止日あり', len(abr) - len(live), ')')
def kata2hira(s): return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
def aname(r): return (r['oaza_cho'] + r['chome'] + r['koaza'])
def Z2H(s): return unicodedata.normalize('NFKC', s)
def kan2num(s):
    t = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10}
    def f(m):
        x = m.group(1); n = 0
        if x == '十': n = 10
        elif x.startswith('十'): n = 10 + t[x[1]]
        elif x.endswith('十') and len(x) == 2: n = t[x[0]] * 10
        elif '十' in x: n = t[x[0]] * 10 + t[x[2]]
        else: n = t[x]
        return f'{n}丁目'
    return re.sub(r'([一二三四五六七八九十]+)丁目$', f, s)
byid = {r['machiaza_id']: r for r in abr}
areas = []
for f in sorted(glob.glob(os.path.join(cdir, 'course-*.yaml')), key=lambda p: int(re.search(r'course-(\d+)', p).group(1))):
    y = yaml.safe_load(open(f))
    for a in y['metadata']['areas']:
        areas.append(dict(course=y['metadata']['course'], cname=y['metadata']['course_name_ja'], **a))
print('PR areas', len(areas), 'machiaza_id あり', sum('machiaza_id' in a for a in areas), 'yomi あり', sum('yomi' in a for a in areas))
tk = {}
for t in towns:
    m = re.fullmatch(r'(.+?)[（(](\d+)[）)]', t['name'])
    tk[f"{m.group(1)}（{t['chiku']}地区）" if m else t['name']] = t
idc = collections.defaultdict(list); nm_bad = []; yomi_diff = []; yomi_city_diff = []; abl = []; types = collections.Counter()
for a in areas:
    mid = a.get('machiaza_id')
    ids = mid if isinstance(mid, list) else [mid]
    for i in ids:
        assert re.fullmatch(r'382019-\d{7}', i), a
        r = byid.get(i[7:])
        if r is None: print('ABR に無い ID:', a); continue
        idc[i].append(a['name'])
        types[r['machiaza_type']] += 1
        if r['ablt_date']: abl.append((a['name'], i, r['ablt_date']))
        base = re.sub(r'（.+地区）$', '', a['name'])
        base = re.sub(r'（興居島）$', '', base)
        if Z2H(base) != Z2H(kan2num(aname(r))): nm_bad.append((a['course'], a['name'], i, aname(r)))
        # yomi: ABR の大字・町 (または小字) のカナ
        ak = kata2hira(r['oaza_cho_kana'] or r['koaza_kana'])
        if a.get('yomi') != ak: yomi_diff.append((a['course'], a['name'], a.get('yomi'), ak or '(ABR にカナなし)'))
    t = tk.get(a['name'])
    if t:
        ck = kata2hira(re.sub(r'\d+チョウメ$', '', Z2H(t['kana'])))
        if ck != a.get('yomi'): yomi_city_diff.append((a['course'], a['name'], a.get('yomi'), ck))
print('machiaza_type', dict(types))
print('名前が ABR の町字名と違う', len(nm_bad)); [print('  ', x) for x in nm_bad]
print('yomi が ABR のカナと違う', len(yomi_diff)); [print('  ', x) for x in yomi_diff]
print('yomi が市の表のカナと違う', len(yomi_city_diff)); [print('  ', x) for x in yomi_city_diff]
print('廃止日のある ID', abl)
dup = {i: n for i, n in idc.items() if len(n) > 1}
odd = {i: n for i, n in dup.items() if len({re.sub(r'（.+地区）$', '', x) for x in n}) > 1}
print('同じ ID を持つ area (分かれる町):', len(dup), '、うち町名が違うもの:', odd)
used = {i[7:] for i in idc}
used_oaza = {byid[i]['oaza_cho'] for i in used if byid[i]['chome']}
miss = [r for r in live if r['machiaza_id'] not in used and r['machiaza_type'] != '4']
parent = [r for r in miss if not r['chome'] and r['oaza_cho'] in used_oaza]   # 丁目を持つ町の親の行 (丁目が PR にある)
rest = [r for r in miss if r not in parent]
print('ABR にあって PR に無い町字:', len(miss), '、うち丁目が PR にある町の親の行', len(parent), '、残り', len(rest))
tnames = {re.sub(r'[（(].+[）)]$', '', t['name']) for t in towns}
for r in rest:
    nm = Z2H(kan2num(aname(r)))
    near = sorted(x for x in tnames if x.startswith(re.sub(r'町?(\d+丁目)?$', '', nm)))[:6]
    print('  ', r['machiaza_id'], 'type', r['machiaza_type'], aname(r), r['oaza_cho_kana'] or r['koaza_kana'], '〒' + r['post_code'], '| 市の表で似た名前:', near)
