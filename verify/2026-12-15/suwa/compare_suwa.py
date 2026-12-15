"""自分の書き起こし (mine.json = expand.py) と PR の全日展開 (yaml.json) を比べる。
 usage: python3 -I compare_suwa.py mine.json yaml.json [--tamper]
 - 区域 (町内会) ごと: 所属コース (燃やすごみの曜日の組 × 資源物の行) と 365 日の (日付, 種別キー) の全組
 - コース (暦) ごと: 同じコースの町内会が私の側でも同じ暦であること → コース × 365 日
 資料の品目 → 種別キーは taxonomy.yaml / meta.yaml の当て方 (冊子 7〜10 ページの品目と 1 対 1。妥当性は REPORT で述べる)。
 蛍光管・電球 (月の第1回目のみ)・乾電池 (月の第2回目のみ) はどちらも hazardous。資料側は「その日に出せるものがあるか」で hazardous を立てる。
"""
import sys, json, datetime, unicodedata, collections
nf=lambda s: unicodedata.normalize('NFKC', s).replace('･','・')
mine=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2]))
RES=['paper','cloth','plastic','pet_bottle','beverage_can','glass_bottle','metal','non_burnable']
def keys(labels):
    k=set()
    if '燃やすごみ' in labels: k.add('burnable')
    if '資源物' in labels: k|=set(RES)
    if '蛍光管・電球' in labels or '乾電池' in labels: k.add('hazardous')
    return k
if '--tamper' in sys.argv:   # 比較が差を見つけられることの確認: PR 側の 1 日を書き換える
    c=pr['9']['cal']; assert 'burnable' not in c['2026-08-22']; del c['2026-08-22']; c['2026-08-28']=list(RES)+['hazardous']
D0=datetime.date(2026,4,1); DAYS=[(D0+datetime.timedelta(i)).isoformat() for i in range(365)]
town2c={}
for c,v in pr.items():
    assert not v['unknown'] and set(v['cal'])<=set(DAYS)
    for a in v['areas']:
        n=nf(a if isinstance(a,str) else a['name']); assert n not in town2c,n; town2c[n]=c
print('町内会: 資料',len(mine),'PR',len(town2c),'資料だけ',sorted(set(mine)-set(town2c)),'PR だけ',sorted(set(town2c)-set(mine)))
bad=tot=pairs=0; course_cal={}; hz_only=collections.Counter()
for t,v in mine.items():
    c=town2c.get(t)
    if c is None: continue
    name=pr[c]['name']; exp=f"燃やすごみ {'・'.join(v['burn'])} / 資源物 第{'・'.join(map(str,v['res'][1]))}{v['res'][0]}"
    if name!=exp: print('所属コースの違い',t,'資料',exp,'PR',name); bad+=1
    mycal={d:sorted(keys(l)) for d,l in v['cal'].items()}
    course_cal.setdefault(c,mycal); assert course_cal[c]==mycal,(c,t)   # 同じコースの町内会は資料側でも同じ暦
    for d in DAYS:
        a=set(mycal.get(d,[])); b=set(pr[c]['cal'].get(d,[])); tot+=1; pairs+=len(a|b)
        if a!=b: bad+=1; print('不一致',t,'course',c,d,'資料だけ',sorted(a-b),'PR だけ',sorted(b-a))
print(f'町内会 {len(mine)} × {len(DAYS)} 日 = {tot} 日、(日付, 種別) {pairs} 組、不一致 {bad}')
cp=sum(len(set(course_cal[c].get(d,[]))|set(pr[c]['cal'].get(d,[]))) for c in course_cal for d in DAYS)
print(f'コース {len(course_cal)} × {len(DAYS)} 日 = {len(course_cal)*len(DAYS)} 日、収集日 延べ {sum(len(v) for v in course_cal.values())} (PR {sum(len(v["cal"]) for v in pr.values())})、(日付, 種別) {cp} 組')
for c in sorted(pr,key=int):
    v=pr[c]; nb=sum('burnable' in x for x in v['cal'].values()); nr=sum('paper' in x for x in v['cal'].values())
    print(f"  course {c} {v['name']}: 町内会 {len(v['areas'])}、燃やすごみ {nb} 日、資源物 {nr} 日")
