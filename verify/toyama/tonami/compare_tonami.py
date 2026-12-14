# mine.json (単位=course 番号) と pr.json を比較。PR の品目は burnable / plastic / それ以外=RES に寄せる
import json,sys
mine=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2]))
G=lambda c: c if c in ('burnable','plastic') else 'RES'
tot=days=0; mis=[]
for lab,v in mine.items():
    if lab not in pr: print('PR に無い単位:',lab); continue
    pc={d:sorted({G(c) for c in cs}) for d,cs in pr[lab]['cal'].items()}
    mc=v['cal']
    for d in sorted(set(pc)|set(mc)):
        days+=1; a,b=set(mc.get(d,[])),set(pc.get(d,[])); tot+=len(a|b)
        if a!=b: mis.append((lab,pr[lab]['name'],d,sorted(a-b),sorted(b-a)))
print('days',days,'(date,group) pairs',tot,'mismatch',len(mis))
for x in mis: print(x)
for lab,v in mine.items():
    if v['unknown']: print('mine unknown',lab,v['unknown'])
