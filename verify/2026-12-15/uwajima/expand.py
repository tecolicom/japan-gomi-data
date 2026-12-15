#!/usr/bin/env python3 -I
"""自分の書き起こしを全日に展開する。
usage: expand.py <cal.json> <areas.json> <out mine.json>
  A. PDF の暦 (parse_cal.py の vec。画像で貼ったアイコン IMG は画素の色で種別を決める) → 暦 (SHA) ごとの {日付: [種別]}
  B. HTML の一覧 (areas.py) の規則 → 全日展開 (第n曜日 = 月の n 回目の曜日、祝日・年末年始は考えない素の規則)
  A と B を地区ごとに突き合わせ、ずれを列挙する。"""
import sys, json, re, datetime
from collections import defaultdict, Counter
cal=json.load(open(sys.argv[1])); ar=json.load(open(sys.argv[2]))
START=datetime.date(2026,4,1); END=datetime.date(2027,3,31)
DAYS=[START+datetime.timedelta(i) for i in range((END-START).days+1)]
WD='月火水木金土日'
K=['燃','不','びん缶','ペット','紙']

# ---- A
A={}
for h,c in cal['cal'].items():
    cl={}
    for day,ks in c['vec'].items():
        ks=list(ks)
        if 'IMG' in ks:
            ks.remove('IMG'); p=c['pix'][day]
            got=[k for k in K if p[k]>=200]
            assert len(got)==1,(h,day,p)
            ks=sorted(set(ks+got))
        if ks: cl[day]=sorted(ks)
    assert len(c['vec'])==365
    A[h]={'cal':cl,'rest':c['rest']}

# ---- B
def nth(d): return (d.day-1)//7+1
def rule(text):
    """'月曜日・木曜日' / '第1・3金曜日' / '火曜日' → 日付の判定関数"""
    t=text.strip()
    m=re.fullmatch(r'第([1-5](?:・[1-5])*)([月火水木金土日])曜日',t)
    if m:
        ns={int(x) for x in m.group(1).split('・')}; w=WD.index(m.group(2))
        return lambda d: d.weekday()==w and nth(d) in ns
    m=re.fullmatch(r'([月火水木金土日])曜日(?:・([月火水木金土日])曜日)?',t)
    if m:
        ws={WD.index(x) for x in m.groups() if x}
        return lambda d: d.weekday() in ws
    raise ValueError('未対応の表記: '+repr(text))
def with_nth(text,ns):
    r=rule(text); return lambda d: r(d) and nth(d) in ns

paper_y={r[0]:r[1] for r in ar['extra']['吉田/表2'][1:]}
paper_t={r[0]:r[1] for r in ar['extra']['津島/表3'][1:]}
B={}; notes=[]
for a in ar['areas']:
    c=a['cells']; R={}
    if a['region']=='宇和島':
        R['燃']=rule(c['可燃'])
        fp=c['不燃・ペットボトル']
        if '/' in fp:
            parts=dict(x.split('：') for x in fp.split(' / '))
            try: R['不']=rule(parts['不燃']); R['ペット']=rule(parts['ペット'])
            except ValueError as e: notes.append((a['name'],str(e))); 
            if 'ペット' not in R: R.pop('不',None) if False else None
        else:
            R['不']=rule(fp); R['ペット']=rule(fp)
        R['びん缶']=rule(c['びん・缶'])
    elif a['region']=='吉田':
        R['燃']=rule(c['燃えるごみ']); R['不']=rule(c['燃えないごみ']); R['びん缶']=rule(c['びん・缶']); R['ペット']=rule(c['ペットボトル'])
        if a['name'] in paper_y: R['紙']=rule(paper_y[a['name']])
    elif a['region']=='三間':
        R['燃']=rule(c['燃えるごみ']); R['不']=rule(c['燃えないごみ、びん・缶']); R['びん缶']=R['不']; R['ペット']=rule(c['ペットボトル'])
    elif a['region']=='津島':
        R['燃']=rule(c['燃えるごみ'])
        R['不']=with_nth(c['燃えないごみ （第2・4週）'],{2,4})
        R['びん缶']=with_nth(c['びん・缶 （第1・3・5週）'],{1,3,5})
        R['ペット']=rule(c['ペットボトル']); R['紙']=rule(c['古紙類'])
        assert paper_t[a['name']]==c['古紙類']
    cl={}
    for d in DAYS:
        ks=sorted(k for k,f in R.items() if f(d))
        if ks: cl[d.isoformat()]=ks
    B[a['name']]=cl

# ---- 突き合わせ
out={'cal':{}, 'areas':[], 'rule_diff':{}}
byhash=defaultdict(list)
for a in ar['areas']:
    if not a['pdf']: out['areas'].append({'region':a['region'],'name':a['name'],'pdf':None,'hash':None,'cells':a['cells']}); continue
    pid=a['pdf'].rsplit('/',1)[1][:-4]; h=cal['files'][pid]
    byhash[h].append((a['region'],a['name'],pid))
    out['areas'].append({'region':a['region'],'name':a['name'],'pdf':pid,'hash':h,'cells':a['cells']})
tot=Counter()
for h,lst in sorted(byhash.items(),key=lambda x:min(v[2] for v in x[1])):
    out['cal'][h]={'cal':A[h]['cal'],'rest':A[h]['rest'],'areas':[v[1] for v in lst],'pdfs':sorted(v[2] for v in lst),'region':lst[0][0]}
    diffs=defaultdict(list)
    for reg,name,pid in lst:
        df=[]
        for d in DAYS:
            k=d.isoformat(); a_=A[h]['cal'].get(k,[]); b_=B[name].get(k,[])
            if a_!=b_: df.append((k,WD[d.weekday()],'PDF',tuple(a_),'一覧',tuple(b_)))
        diffs[tuple(df)].append(name)
    out['rule_diff'][h]=[{'areas':v,'diff':list(k)} for k,v in diffs.items()]
    print(f"{lst[0][2]} {h[:8]} {lst[0][0]} 地区{len(lst)} PDF{len(set(v[2] for v in lst))}本 収集日{len(A[h]['cal'])} 休{[x[5:] for x in A[h]['rest']]}")
    for df,names in diffs.items():
        print(f"   一覧とのずれ {len(df)} 日: {'、'.join(names)}")
        if len(df)>12:
            print('      (多数)',Counter((x[1],x[3],x[5]) for x in df).most_common(8))
        else:
            for x in df: print('     ',x[0],x[1],'PDF',','.join(x[3]) or '-','| 一覧',','.join(x[5]) or '-')
print('notes',notes)
print('PDF の無い地区:',[a['name'] for a in out['areas'] if not a['pdf']])
json.dump(out,open(sys.argv[3],'w'),ensure_ascii=False)
