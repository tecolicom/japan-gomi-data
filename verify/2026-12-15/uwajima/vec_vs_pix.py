#!/usr/bin/env python3 -I
"""parse_cal.py の 2 通りの読み (塗り色 vec / 画素 pix) を全日で突き合わせる。
usage: vec_vs_pix.py <cal.json>"""
import sys, json
from collections import defaultdict
d=json.load(open(sys.argv[1]))
K=['燃','不','びん缶','ペット','紙']
pres=defaultdict(list); absn=defaultdict(list)
for h,c in d['cal'].items():
    for day,ks in c['vec'].items():
        for k in K:
            n=c['pix'][day][k]
            (pres if k in ks else absn)[(k,'split' if c['pix'][day].get('split') else 'full')].append((n,h[:8],day))
TH={}
for k in K:
    for s in ('full','split'):
        p=sorted(pres[(k,s)]); a=sorted(absn[(k,s)])
        print(k,s,'あり',len(p),'画素 min',p[:1] and p[0],'max',p[-1:] and p[-1][0],'| なし',len(a),'画素 max',a[-3:])
# 判定: あり の最小の半分をしきい値に
bad=0; tot=0; img=[]
for h,c in d['cal'].items():
    for day,ks in c['vec'].items():
        sp='split' if c['pix'][day].get('split') else 'full'
        if 'IMG' in ks: img.append((h[:8],day,ks,c['pix'][day]))
        for k in K:
            tot+=1
            mn=min(x[0] for x in pres[(k,sp)]) if pres[(k,sp)] else 400
            got=c['pix'][day][k]>=mn/2
            if got!=(k in ks): bad+=1; bad<40 and print('食い違い',h[:8],day,k,'vec',k in ks,'pix',c['pix'][day][k])
print('PDF',len(d['cal']),'日×種別',tot,'食い違い',bad)
print('画像で貼ったアイコンのあるマス:'); [print('  ',x) for x in img]
# 赤 (休の印) の画素
red=defaultdict(list)
for h,c in d['cal'].items():
    for day in c['vec']:
        n=c['pix'][day]['赤']
        if n>150: red[day].append((h[:8],n))
print('赤の多いマス (休):',{k:(len(v),min(x[1] for x in v)) for k,v in red.items()})
print('休 (黒い×) の組:',sorted(set((tuple(c['rest']),) for c in d['cal'].values())))
