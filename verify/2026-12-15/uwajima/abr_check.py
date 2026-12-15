#!/usr/bin/env python3 -I
"""PR の area (name / yomi / machiaza_id) を ABR 町字マスター (data/abr pref38、宇和島市 382035) と突き合わせる。
usage: abr_check.py <repo> <course dir>"""
import sys, zipfile, csv, io, glob, re
from collections import defaultdict
repo,cdir=sys.argv[1],sys.argv[2]
z=zipfile.ZipFile(f'{repo}/data/abr/mt_town_fullset_pref38.csv.zip')
rows=list(csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]),'utf-8')))
rows=[r for r in rows if r['lg_code']=='382035']
byid={r['machiaza_id']:r for r in rows}
oaza=defaultdict(list)
for r in rows: oaza[r['oaza_cho']].append(r)
print('ABR 宇和島市',len(rows),'行、大字・町',len(oaza))
kata=lambda s: ''.join(chr(ord(c)-0x60) if 'ァ'<=c<='ヶ' else c for c in s)
areas=[]
for f in sorted(glob.glob(cdir+'/course-*.yaml'),key=lambda x:int(re.search(r'course-(\d+)',x).group(1))):
    t=open(f).read(); blk=t[t.index('  areas:'):t.index('  period:')]
    cur=None
    for ln in blk.split('\n')[1:]:
        m=re.match(r'    - name: (.*)',ln)
        if m: cur={'course':re.search(r'course-(\d+)',f).group(1),'name':m.group(1).strip('"'),'ids':[]}; areas.append(cur); continue
        m=re.match(r'      yomi: (.*)',ln)
        if m: cur['yomi']=m.group(1); continue
        m=re.match(r'      machiaza_id: (.*)',ln)
        if m: cur['ids']=[x.strip() for x in m.group(1).strip('[]"').split(',')]; continue
        m=re.match(r'\s+- "?(38\d{4}-\d+)"?',ln)
        if m: cur['ids'].append(m.group(1)); continue
        if ln.strip() and not ln.strip().startswith('note:'): print('??',f,ln)
print('area',len(areas),'yomi あり',sum('yomi' in a for a in areas),'id あり',sum(bool(a['ids']) for a in areas))
bad=0; used=set(); pref=0
for a in areas:
    if not a['ids'] and 'yomi' not in a: continue
    names=set(); yomis=set()
    for i in a['ids']:
        k=i.split('-')[1]
        if k not in byid: print('ABR に無い id',a); bad+=1; continue
        r=byid[k]; names.add(r['oaza_cho']); yomis.add(kata(r['oaza_cho_kana'])); used.add(r['oaza_cho'])
    if len(names)!=1: print('複数の大字',a,names); bad+=1; continue
    n=list(names)[0]
    if list(yomis)[0]!=a.get('yomi'): print('yomi 違い',a,yomis); bad+=1
    all_ids={r['machiaza_id'] for r in oaza[n]}
    if {i.split('-')[1] for i in a['ids']}!=all_ids: print('丁目の id に過不足',a['name'],len(a['ids']),len(all_ids)); bad+=1
    if n!=a['name']:
        pref+=1; print('名前が違う (ABR の大字 ≠ area 名)',a['course'],a['name'],'→ ABR',n,'yomi',a.get('yomi'))
print('誤り',bad,'/ 名前が ABR の大字と同じでないもの',pref)
names={a['name'] for a in areas}
rest=sorted(set(oaza)-used)
print('PR の area に id で結び付いていない ABR の大字・町',len(rest)); print(' '.join(rest))
