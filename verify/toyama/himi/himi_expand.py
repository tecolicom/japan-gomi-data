# 計画表 (自分の書き起こし himi_rows.py) を 2026-04..2027-03 の日付に展開する。PR のコードは使わない。
import json,sys,datetime as dt
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from himi_rows import ROWS
WD={'月':0,'火':1,'水':2,'木':3,'金':4,'土':5,'日':6}
start,end=dt.date(2026,4,1),dt.date(2027,3,31)
def nth(d): return (d.day-1)//7+1
def nthrule(s):  # "2,4月" -> ({2,4},0)
    return set(int(x) for x in s[:-1].split(',')),WD[s[-1]]
OFF={dt.date(2027,1,1),dt.date(2027,1,2),dt.date(2027,1,3)}
RES=['beverage_can','glass_bottle','paper']
out={}
for i,(dist,areas,burn,nb,res,pl,t1,t2) in enumerate(ROWS):
    bdays={WD[c] for c in burn}
    rules=[('non_burnable',)+nthrule(nb),('RES',)+nthrule(res),('plastic',)+nthrule(pl)]
    twice={dt.date(2026 if int(t.split('/')[0])>=4 else 2027,*map(int,t.split('/'))) for t in (t1,t2)}
    cal={}
    d=start
    while d<=end:
        cats=set()
        if d.weekday() in bdays: cats.add('burnable')
        for cat,ns,wd in rules:
            if d.weekday()==wd and nth(d) in ns:
                cats|=set(RES) if cat=='RES' else {cat}
        if d in twice: cats.add('metal')
        if d in OFF: cats=set()
        if cats: cal[d.isoformat()]=sorted(cats)
        d+=dt.timedelta(1)
    if dist=='神代':  # 振替 1/10 (日): 資源ごみ (缶・びん・紙…・プラ)
        cal['2027-01-10']=sorted(RES+['plastic'])
    out[str(i)]={'district':dist,'areas':areas.split('・'),'cal':cal}
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False)
