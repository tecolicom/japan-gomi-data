"""自分の書き起こしの展開 (mine.json) と PR の course-*.yaml / 全日展開 (yaml.json) を突き合わせる。
使い方: python3 -I compare_nago.py mine.json <PR の yaml.json> <PR の収録期間ディレクトリ> [--tamper]"""
import json,sys,glob,os,unicodedata,datetime as dt,yaml
mine=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2])); ydir=sys.argv[3]
N=lambda s: unicodedata.normalize('NFKC',s).replace('〜','~').replace('～','~').replace(' ','')
# 内閣府「国民の祝日」CSV (2026-12-15 取得) の 2026-04〜2027-03 分を検証者が書き写したもの + 慰霊の日
HOL={"2026-04-29":"昭和の日","2026-05-03":"憲法記念日","2026-05-04":"みどりの日","2026-05-05":"こどもの日","2026-05-06":"休日",
"2026-07-20":"海の日","2026-08-11":"山の日","2026-09-21":"敬老の日","2026-09-22":"休日","2026-09-23":"秋分の日",
"2026-10-12":"スポーツの日","2026-11-03":"文化の日","2026-11-23":"勤労感謝の日","2027-01-01":"元日","2027-01-11":"成人の日",
"2027-02-11":"建国記念の日","2027-02-23":"天皇誕生日","2027-03-21":"春分の日","2027-03-22":"休日","2026-06-23":"慰霊の日"}
if "--tamper" in sys.argv:
    c=pr["C"]["cal"]; d="2026-10-08"; print("改竄: C",d,c[d],"→ 削除"); del c[d]
bad=0
# 区域
tot=0
for c in sorted(mine):
    y=yaml.safe_load(open(os.path.join(ydir,f"course-{c}.yaml")))
    assert y["metadata"]["period"]=="2026-04--2027-03"
    pa=[(a["name"],a.get("note","")) for a in y["metadata"]["areas"]]
    ma=[tuple(x) for x in mine[c]["areas"]]
    tot+=len(ma)
    if [a for a,_ in pa]!=[a for a,_ in ma] and sorted(a for a,_ in pa)!=sorted(a for a,_ in ma):
        bad+=1; print("区域の不一致",c,sorted(set(pa)-set(ma)),sorted(set(ma)-set(pa)))
    md=dict();
    for a,b in ma: md.setdefault(a,[]).append(b)
    for a,nt in pa:
        mb=md[a][0]
        if nt=="":
            if not mb.endswith("全域"): bad+=1; print("note 無しだが資料は全域でない",c,a,mb)
        elif not N(nt).startswith(N(mb)): bad+=1; print("note の文言が違う",c,a,"| 資料:",mb,"| PR:",nt)
        elif N(nt)!=N(mb): print("  (note に資料の地域詳細以外の文が付く)",c,a,"→",nt[len(mb):])
    for k in y: 
        if k not in("metadata","rules","overrides","unknown_periods"): print("未知のキー",c,k)
print("区域", tot, "行")
# 暦
days=same=unk=0; start=dt.date(2026,4,1)
for c in sorted(mine):
    unkd=set()
    for u in pr[c]["unknown"]:
        d=dt.date.fromisoformat(u["from"])
        while d<=dt.date.fromisoformat(u["to"]): unkd.add(d.isoformat()); d+=dt.timedelta(1)
        if u["from"] not in HOL or (HOL[u["from"]] not in u["reason"]): bad+=1; print("unknown の理由と祝日名が合わない",c,u)
    for i in range(365):
        d=(start+dt.timedelta(i)).isoformat(); days+=1
        a=set(mine[c]["cal"].get(d,[])); b=set(pr[c]["cal"].get(d,[]))
        if d in unkd:
            unk+=1
            if b: bad+=1; print("不明の日に PR が品目を出している",c,d,b)
            if not a: bad+=1; print("規則上収集の無い日が不明になっている",c,d)
            continue
        if d in HOL and a: bad+=1; print("祝日・慰霊の日なのに不明になっていない",c,d,HOL[d],sorted(a),sorted(b))
        if a==b: same+=1
        else: bad+=1; print("不一致",c,d,"資料:",sorted(a),"PR:",sorted(b))
print(f"{days} 日枠: 一致 {same}、PR が不明 (祝日・慰霊の日) としている日 {unk}、問題 {bad}")
