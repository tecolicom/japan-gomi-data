"""町内会名 (mine.json) と ABR 町字マスター (data/abr/ の pref20、諏訪市) の名前を比べる。
 usage: python3 -I abr_check.py mine.json <mt_town_fullset_pref20.csv.zip>
 同名かどうかを見るだけ (町内会が町字と同じ範囲だとは言えない)。
"""
import sys, json, zipfile, csv, io, collections, unicodedata, re
nf=lambda s: unicodedata.normalize('NFKC', s)
mine=json.load(open(sys.argv[1]))
z=zipfile.ZipFile(sys.argv[2])
rows=list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]),'utf-8-sig')))
suwa=[r for r in rows if r['city']=='諏訪市']
print('ABR 諏訪市: 行',len(suwa))
oaza=collections.Counter(r['oaza_cho'] for r in suwa if r['oaza_cho'])
print('大字・町名',len(oaza),'種類:','、'.join(f"{k}({v})" for k,v in oaza.items()))
koaza=collections.Counter(r['koaza'] for r in suwa if r.get('koaza'))
print('小字の種類',len(koaza), '丁目のある行',sum(1 for r in suwa if r['chome']))
base=lambda s: re.sub(r'[0-9・]+$','',s)
names=sorted(mine)
ex=[n for n in names if n in oaza]
exb=[n for n in names if n not in oaza and base(n) in oaza]
ko=[n for n in names if base(n) in koaza and base(n) not in oaza]
print('町内会',len(names),' ABR 大字・町名と完全同名',len(ex),':','、'.join(ex))
print('番号を外して同名',len(exb),':','、'.join(exb))
print('小字と同名',len(ko),':','、'.join(ko))
rest=[n for n in names if n not in ex and n not in exb and n not in ko]
print('同名なし',len(rest),':','、'.join(rest))
used={base(n) for n in names}
print('町内会名に出ない ABR 大字・町名:','、'.join(o for o in oaza if o not in used))
