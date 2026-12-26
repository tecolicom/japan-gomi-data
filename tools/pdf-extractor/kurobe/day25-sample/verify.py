import pymupdf, datetime as dt, calendar, collections
from data import expand
p=pymupdf.open(__import__('os').path.join(__import__('os').path.dirname(__file__),'../../../../municipalities/toyama/kurobe/research/050020.pdf'))[0]
ws=p.get_text('words')
months=[(2026,m) for m in range(4,13)]+[(2027,m) for m in (1,2,3)]
def cellmap(yr,mo):
    # Sunday-first rows
    first=dt.date(yr,mo,1); off=(first.weekday()+1)%7
    n=calendar.monthrange(yr,mo)[1]
    grid={}
    for d in range(1,n+1):
        i=off+d-1; r,c=divmod(i,7)
        if r>=5: r=4  # folded into row 4
        grid.setdefault((r,c),[]).append(dt.date(yr,mo,d))
    return grid
LAB={'もやせる':'もやせる','ビニ・プラ':'ビニ・プラ','金属・粗大':'金属・粗大','資源':'資源物','休':'休'}
pdf=collections.defaultdict(set)
unk=[]
for x0,y0,x1,y1,t,*_ in ws:
    if y0<455 or y0>1170: continue
    key=None
    for k in LAB:
        if t.startswith(k): key=LAB[k]
    if not key: continue
    bx=round((x0-33)/265-0.3) if False else None
    # block by x ranges
    bx=0 if x0<285 else (1 if x0<550 else 2)
    by=int((y0-455)//187)
    col=round((x0-(33+265*bx))/36.0)
    row=round((y0-(465+187*by))/29.75)
    if key=='休': row=round((y0-(465+187*by)+12)/29.75)
    mi=by*3+bx; yr,mo=months[mi]
    g=cellmap(yr,mo)
    ds=g.get((row,col))
    if not ds: unk.append((t,round(x0),round(y0),mo,row,col)); continue
    if len(ds)==2:
        d=ds[0] if x0-(33+265*bx+36*col) < 12 else ds[1]
    else: d=ds[0]
    pdf[d].add(key)
e=expand()
bad=0
for d,v in sorted(e.items()):
    pv=sorted(pdf.get(d,set())-{'休'})
    if pv!=v: bad+=1; print('DIFF',d,v,pv)
print('unknown',unk)
print('kyu',sorted(d for d,v in pdf.items() if '休' in v))
print('days',len(e),'bad',bad, 'collection days', sum(1 for v in e.values() if v))
