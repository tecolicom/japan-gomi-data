# 自分の展開 (mine.json) と PR の展開 (pr.json) を区域単位で突き合わせる
import json,sys,unicodedata
mine=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2]))
N=lambda s: unicodedata.normalize('NFKC',s)
pa={}
for c,v in pr.items():
    for a in v['areas']: pa.setdefault(N(a),[]).append(c)
ma={}
for r,v in mine.items():
    for a in v['areas']: ma.setdefault(N(a),[]).append(r)
print('areas mine',sum(map(len,ma.values())),'pr',sum(map(len,pa.values())))
for a in sorted(set(ma)-set(pa)): print('only mine:',a)
for a in sorted(set(pa)-set(ma)): print('only PR:',a)
# 行ごとの比較: 行の全区域が PR で同じ course に載っているか、その course の暦が一致するか
days=pairs=dmis=pmis=0; diffs=[]
for r,v in mine.items():
    from collections import Counter
    cnt=Counter(c for a in v['areas'] for c in pa.get(N(a),[]))
    cs={cnt.most_common(1)[0][0]}
    exp=set(N(a) for a in v['areas']); got=set(N(a) for a in pr[list(cs)[0]]['areas'])
    if exp!=got: print('row',r,'area diff', sorted(exp-got), sorted(got-exp))
    if len(cs)!=1: print('row',r,v['areas'][:2],'-> courses',cs); 
    for c in cs:
        pc=pr[c]['cal']; mc=v['cal']
        for d in sorted(set(pc)|set(mc)):
            days+=1; a,b=set(mc.get(d,[])),set(pc.get(d,[]))
            pairs+=len(a|b)
            if a!=b: dmis+=1; pmis+=len(a^b); diffs.append((v['district'],v['areas'][0],c,d,sorted(a-b),sorted(b-a)))
print('collection days',days,'(date,item) pairs',pairs,'mismatch days',dmis,'mismatch pairs',pmis)
for x in diffs[:40]: print(x)
