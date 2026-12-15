#!/usr/bin/env python3 -I
"""市のページの町内会名 (areas.json) と ABR 町字マスター (data/abr/ の pref42、五島市) の名前を比べる。

  python3 -I abr_check.py areas.json <data/abr/mt_town_fullset_pref42.csv.zip>

町内会名と大字・町名が同名かどうかを見るだけ (町内会が町字と同じ範囲だとは言えない)。
"""
import sys, json, zipfile, csv, io, collections
areas = json.load(open(sys.argv[1]))
z = zipfile.ZipFile(sys.argv[2])
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8-sig')))
goto = [r for r in rows if r['city'] == '五島市']
oaza = collections.Counter(r['oaza_cho'] for r in goto if r['oaza_cho'])
print('ABR 五島市: 行', len(goto), ' 大字・町名の種類', len(oaza))
names = collections.Counter(n for o in areas for n in o['names'])
strip = lambda s: s[:-1] if s.endswith(('町', '郷')) else s
ab = collections.defaultdict(list)
for o in oaza:
    ab[strip(o)].append(o)
hit = {n: ab[strip(n)] for n in names if strip(n) in ab}
exact = [n for n in names if n in oaza]
print('町内会名', len(names), '種類 (延べ', sum(names.values()), ')  ABR と完全同名', len(exact), ' 「町」「郷」を外して同名', len(hit))
print('完全同名:', '、'.join(sorted(exact)))
print('末尾を外して同名:', '、'.join(f'{n}={"/".join(v)}' for n, v in sorted(hit.items()) if n not in exact))
print('ABR に同名の無い町内会:', '、'.join(sorted(n for n in names if n not in hit)))
print('町内会名に出てこない ABR の大字・町名:', '、'.join(sorted(o for o in oaza if not any(o in v for v in hit.values()))))
