# PR の area 名 (区 + 町名) と ABR 町字マスター (pref04、仙台市 5 区) を比べる。
# usage: python3 -I abr_check.py yaml.json data/abr/mt_town_fullset_pref04.csv.zip
import sys, json, zipfile, csv, io, re, collections, unicodedata
pr = json.load(open(sys.argv[1]))
z = zipfile.ZipFile(sys.argv[2])
rows = list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), 'utf-8-sig')))
sen = [r for r in rows if r['city'] == '仙台市']
print('ABR 仙台市: 行', len(sen), collections.Counter(r['ward'] for r in sen))
K = '〇一二三四五六七八九'
def kan(n):
    n = int(n)
    if n < 10: return K[n]
    if n < 20: return '十' + (K[n % 10] if n % 10 else '')
    return K[n // 10] + '十' + (K[n % 10] if n % 10 else '')
def norm(s):
    s = unicodedata.normalize('NFKC', s).replace('ヶ', 'ケ').replace('ｹ', 'ケ')
    return re.sub(r'(\d+)丁目', lambda m: kan(m.group(1)) + '丁目', s)
abr = collections.defaultdict(set); oaza = collections.defaultdict(set)
for r in sen:
    full = norm(r['oaza_cho'] + r['chome'] + r['koaza']); abr[r['ward']].add(full); oaza[r['ward']].add(norm(r['oaza_cho']))
names = set()
for c, v in pr.items():
    for n, t in zip(v['areas'], v['notes']):
        names.add((re.match(r'^(.+?区)', t).group(1), n))
ex = [x for x in names if norm(x[1]) in abr[x[0]]]
oz = [x for x in names if norm(x[1]) not in abr[x[0]] and norm(x[1]) in oaza[x[0]]]
aza = [x for x in names if x not in ex and x not in oz and x[1].endswith('字') and norm(x[1][:-1]) in oaza[x[0]]]
rest = sorted(set(names) - set(ex) - set(oz) - set(aza))
print('PR の (区, name) の種類', len(names), ' ABR の町字と同名', len(ex), ' 大字・町名と同名 (丁目のある町をまとめた名)', len(oz), ' 「○○字」= 大字の小字すべて', len(aza), ' 対応なし', len(rest))
print('対応なし:', '、'.join(f'{w}{n}' for w, n in rest))
cov = set()
for w, n in names:
    k = norm(n[:-1] if n.endswith('字') else n)
    cov.add((w, re.sub(r'[一二三四五六七八九十]+丁目$', '', k)))
miss = sorted((w, o) for w in oaza for o in oaza[w] if (w, o) not in cov and not any(c[0] == w and o.startswith(c[1]) for c in cov))
print('PR のどの name にも出てこない ABR の大字・町名:', len(miss), '、'.join(f'{w}{o}' for w, o in miss))
