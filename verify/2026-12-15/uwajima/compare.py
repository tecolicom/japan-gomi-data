#!/usr/bin/env python3 -I
"""自分の全日展開 (expand.py の mine_full.json = PDF の暦 + HTML の地区→PDF) と PR の全日展開 (yaml.json) を比べる。
usage: compare.py <mine_full.json> <yaml.json> [--tamper]
区域 (PR の area) ごとに、市の一覧でその名前が指す PDF の暦と、PR のコースの暦を 365 日 × 種別キーで照合する。"""
import sys, json, re, datetime
from collections import defaultdict, Counter
mine=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2]))
MAP={'燃':['burnable'],'不':['non_burnable'],'びん缶':['beverage_can','glass_bottle'],'ペット':['pet_bottle'],'紙':['paper']}
START=datetime.date(2026,4,1); DAYS=[(START+datetime.timedelta(i)).isoformat() for i in range(365)]
if '--tamper' in sys.argv:   # 比較が効いていることの確認: PR 側を 1 日書き換える
    c=pr['17']['cal']; c['2026-05-29']=[k for k in c['2026-05-29'] if k!='pet_bottle']
    pr['3']['cal'].setdefault('2026-06-10',[]).append('burnable')
def norm(s): return re.sub(r'\s+','',s.replace('(','（').replace(')','）')).lstrip('※')
# 自分の側: 区域名 → 暦。三間は「、」で区切った集落ごと
my={}
for a in mine['areas']:
    names=[a['name']] if a['region']!='三間' else a['name'].split('、')
    for n in names:
        assert norm(n) not in my,n
        my[norm(n)]={'region':a['region'],'row':a['name'],'pdf':a['pdf'],'hash':a['hash']}
def mycal(h):
    out={}
    for d,ks in mine['cal'][h]['cal'].items(): out[d]=sorted(k for x in ks for k in MAP[x])
    return out
seen=set(); bad=0; days=0; pairs=0; nar=0; cdays=0
course_hash=defaultdict(set)
for cid,c in pr.items():
    outside=[d for d in c['cal'] if d not in DAYS]
    if outside: print('期間外',cid,outside[:5])
    for ar in c['areas']:
        name=ar if isinstance(ar,str) else ar.get('name')
        k=norm(name)
        if k not in my: print('PR だけにある区域',cid,name); bad+=1; continue
        seen.add(k); m=my[k]
        if not m['hash']: print('PDF の無い地区が PR にある',cid,name); bad+=1; continue
        course_hash[cid].add(m['hash']); nar+=1
        mc=mycal(m['hash'])
        for d in DAYS:
            a=sorted(mc.get(d,[])); b=sorted(c['cal'].get(d,[])); days+=1; pairs+=len(set(a)|set(b))
            if a!=b: bad+=1; print('不一致',cid,name,d,'資料',a,'PR',b)
    # コース単位
for cid,hs in course_hash.items():
    cdays+=365
    cals={json.dumps(mycal(h),sort_keys=True) for h in hs}
    if len(cals)!=1: print('1 コースに違う暦の PDF が入っている',cid,hs)
print('PR に無い区域 (資料にはある):',[ (v['row'],v['pdf']) for k,v in my.items() if k not in seen])
print(f'コース {len(pr)} × 365 = {cdays} 日、区域 {nar}、区域×日 {days}、(日付,種別) {pairs} 組、不一致 {bad}')
print('コース→PDF の暦 (SHA 先頭 8 桁):',{c:sorted(h[:8] for h in hs) for c,hs in course_hash.items()})
# 同じ暦で別コースに分かれているもの
inv=defaultdict(list)
for cid,hs in course_hash.items():
    for h in hs: inv[json.dumps(mycal(h),sort_keys=True)].append(cid)
print('同じ暦が複数コースに:',[sorted(set(v)) for v in inv.values() if len(set(v))>1])
