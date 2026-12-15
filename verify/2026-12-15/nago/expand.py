import json,sys,datetime as dt
from transcription import *
assert len(ROWS)==66
# 一覧と地区ページの突き合わせ
WD="月火水木金土日"; LBL={"燃やしていいごみ":"burn","空き缶":"can","空きびん・ガラス類":"glass","ペットボトル":"pet"}
for d,pg in DISTRICT_PAGES.items():
    got={}
    for head,items in pg.items():
        for it in items:
            k=LBL.get(it) or ("paper" if it in("古紙類","古着") else "nb")
            if head.startswith("第"):
                v=("nth",[int(c) for c in head if c.isdigit()],WD.index(head[2]))
            else: v=[WD.index(c) for c in head.split("・")]
            assert got.setdefault(k,v)==v,(d,k)
    assert got==RULES[d],(d,got,RULES[d])
print("一覧 ↔ 地区ページ: 5 地区 × 6 列 一致")
def expand(start,end):
    out={}
    for d,r in RULES.items():
        cal={}
        day=start
        while day<=end:
            ks=[]
            for col,v in r.items():
                if isinstance(v,tuple): hit = day.weekday()==v[2] and ((day.day-1)//7+1) in v[1]
                else: hit = day.weekday() in v
                if hit: ks+=KEYS[col]
            if day.isoformat() in YEAREND_CLOSED: ks=[]
            if ks: cal[day.isoformat()]=sorted(ks)
            day+=dt.timedelta(1)
        out[d]={"areas":[[a,b] for a,b,c in ROWS if c==d],"cal":cal}
    return out
if __name__=="__main__":
    o=expand(dt.date(2026,4,1),dt.date(2027,3,31))
    json.dump(o,open(sys.argv[1],"w"),ensure_ascii=False,indent=0)
    for d,v in o.items(): print(d,len(v["areas"]),"地域",len(v["cal"]),"収集日")
