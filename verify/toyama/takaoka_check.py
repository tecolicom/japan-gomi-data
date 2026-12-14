# 高岡市: PDF (2026getsumoku / 2026kakin) を画像で読んだ日付と、HTML の町名表から町ごとの全日を作り、PR と比べる
import json,sys,datetime as dt,collections
html_rows=json.load(open(sys.argv[1])); pr=json.load(open(sys.argv[2]))
WD={'月':0,'火':1,'水':2,'木':3,'金':4}
start,end=dt.date(2026,4,1),dt.date(2027,3,31)
days=[start+dt.timedelta(i) for i in range((end-start).days+1)]
# PDF で「ー」(収集なし) の日: 燃やせる・燃やせないとも同じ。画像で 1 マスずつ確かめた
SKIP={dt.date(2026,5,4),dt.date(2026,5,5),dt.date(2026,12,31),dt.date(2027,1,1),dt.date(2027,1,11),dt.date(2027,2,11),dt.date(2027,2,23)}
def burn(b): return {d for d in days if d.weekday() in b and d not in SKIP}
B={'月木':burn({0,3}),'火金':burn({1,4})}
def nb(ns,w): return {d for d in days if d.weekday()==w and (d.day-1)//7+1 in ns and d not in SKIP}
# PDF 燃やせないごみの表: 地区 → 第n・曜日
NB_PDF={}
for names,ns,w in [('川原',{1,3},0),('西条',{1,3},1),('二上 能町 野村 木津 国吉 太田 福岡 西五位 赤丸',{1,3},2),('平米 福田 小勢 中田',{1,3},3),('守山 二塚 牧野',{1,3},4),
 ('東五位 立野',{2,4},0),('横田 石堤',{2,4},1),('定塚 下関 博労 戸出 山王 大滝 五位山',{2,4},2),('伏木 古府',{2,4},3),('成美 佐野',{2,4},4)]:
    for n in names.split(): NB_PDF[n]=(frozenset(ns),w)
# PDF 燃やせるごみ: 地区全体が一方のもの (分かれる地区は町名単位なので HTML に従う)
BURN_PDF={**{k:'月木' for k in '定塚 野村 能町 牧野 伏木 古府 中田 福岡 西五位 赤丸'.split()},
          **{k:'火金' for k in '横田 西条 川原 東五位 福田 小勢 佐野 木津 立野 太田 守山 二上 国吉 石堤 山王 大滝 五位山'.split()}}
issues=[]
mine=[]
for f,name,kana,dist,b,n in html_rows:
    bk='月木' if '月曜' in b else '火金'
    ns=frozenset(int(x) for x in n[1:].split('週')[0].split('・')); w=WD[n.split('週')[1][0]]
    if dist not in NB_PDF: issues.append(('地区がPDFの燃やせない表に無い',name,dist))
    elif NB_PDF[dist]!=(ns,w): issues.append(('燃やせないがPDFと違う',name,dist,n))
    if dist in BURN_PDF and BURN_PDF[dist]!=bk: issues.append(('燃やせるがPDFと違う',name,dist,b))
    mine.append((name,bk,ns,w,{**{d.isoformat():{'burnable'} for d in B[bk]}}, {d.isoformat() for d in nb(ns,w)}))
for x in issues: print('HTML/PDF:',x)
# PR 側: 名前 → course
byname=collections.defaultdict(list)
for c,v in pr.items():
    for a in v['areas']:
        byname[a].append(c)
        if '（' in a: byname[a.split('（')[0]].append(c)  # 「大町（成美地区）」のような区別付きの名前
used=collections.Counter(); tot=mis=0; out=[]
for name,bk,ns,w,bcal,nbs in mine:
    exp={}
    for d in bcal: exp.setdefault(d,set()).add('burnable')
    for d in nbs: exp.setdefault(d,set()).add('non_burnable')
    cands=byname.get(name,[])
    best=None
    for c in cands:
        got={d:set(cs) for d,cs in pr[c]['cal'].items()}
        if got==exp: best=c;break
    if best: used[(name,best)]+=1; tot+=1
    else:
        mis+=1; out.append((name,bk,sorted(ns),w,cands))
print('町名行',len(mine),'一致',tot,'不一致/見つからない',mis)
for x in out[:30]: print('NG',x)
# PR にあって HTML に無い名前
hn={m[0] for m in mine}
print('PRだけの名前',[a for a in byname if a not in hn and a.split('（')[0] not in hn][:30])
print('日数合計 (course×日)',sum(len(v['cal']) for v in pr.values()),'組',sum(len(cs) for v in pr.values() for cs in v['cal'].values()))
# 日数
c0=next(iter(pr)); print('PR categories', sorted({c for v in pr.values() for cs in v['cal'].values() for c in cs}))
print('course 別日数', {c:len(v['cal']) for c,v in pr.items()})
