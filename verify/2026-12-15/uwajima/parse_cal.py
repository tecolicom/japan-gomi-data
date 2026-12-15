#!/usr/bin/env python3 -I
"""宇和島市 ごみ出しカレンダー PDF (文字はすべてアウトライン) を 2 通りで読む。
usage: parse_cal.py <pdf dir> <out json> [id ...]
  (1) vec  = マス内のアイコン (塗りつぶしの角丸、8pt 以上) の塗り色 (CMYK) → 種別
  (2) pix  = pypdfium2 で 4 倍に描いた画像のマス内の色相ごとの画素数 → 種別
マス = 月の枠 (250x186pt の stroke rect 12 個、左上から 4,5,6/7,8,9/10,11,12/1,2,3 月) の罫線。
日付の数字は読めない (アウトライン) ので、暦から置き、
  - 数字のあるマス = その月の日のマス
  - 赤い数字のマス = 日曜 + 祝日
で月の並びとマスの対応を確かめる (合わなければ報告)。
同じ SHA-256 の PDF は 1 回だけ読む。"""
import sys, os, json, hashlib, datetime, colorsys
from collections import Counter, defaultdict
import pdfplumber, pypdfium2 as pdfium
import numpy as np

MONTHS=[(2026,m) for m in (4,5,6,7,8,9,10,11,12)]+[(2027,m) for m in (1,2,3)]
HOL={'2026-04-29','2026-05-03','2026-05-04','2026-05-05','2026-05-06','2026-07-20','2026-08-11',
     '2026-09-21','2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23',
     '2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-21','2027-03-22'}
ICON={(0.0,0.55,1.0,0.0):'燃',(1.0,0.6,0.0,0.0):'不',(0.4,0.9,0.8,0.1):'びん缶',(0.7,0.1,1.0,0.0):'ペット',(0.4,0.6,0.0,0.0):'紙'}
BLACK=(0.0,0.0,0.0,1.0); RED=(0.1,1.0,1.0,0.0); SATBLUE=(1.0,0.5,0.0,0.0)
SCALE=4

def col(o):
    c=o.get('non_stroking_color')
    if c is None: return None
    if isinstance(c,(int,float)): c=(c,)
    return tuple(round(float(x),3) for x in c)

def hue_class(rgb):
    """rgb: HxWx3 uint8 → 色の組ごとの画素数"""
    a=rgb.reshape(-1,3).astype(float)/255
    mx=a.max(1); mn=a.min(1); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-9),0)
    r,g,b=a[:,0],a[:,1],a[:,2]
    d=np.maximum(mx-mn,1e-9)
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    s=sat>0.45
    out={}
    out['燃']=int((s&(h>=20)&(h<50)&(mx>0.8)).sum())
    out['ペット']=int((s&(h>=80)&(h<150)).sum())
    out['不']=int((s&(h>=190)&(h<225)).sum())
    out['紙']=int(((sat>0.2)&(h>=250)&(h<300)&(mx>0.5)).sum())
    out['びん缶']=int((s&((h>=330)|(h<15))&(mx<0.72)&(mx>0.3)).sum())
    out['赤']=int((s&((h>=345)|(h<12))&(mx>=0.8)).sum())
    return out

def parse(path):
    pdf=pdfplumber.open(path); assert len(pdf.pages)==1; p=pdf.pages[0]
    fr=[r for r in p.rects if 245<r['width']<255 and 183<r['height']<189 and r['stroke']]
    # 重なった同じ枠を 1 つに
    uniq=[]
    for r in fr:
        if not any(abs(r['x0']-u['x0'])<2 and abs(r['top']-u['top'])<2 for u in uniq): uniq.append(r)
    fr=sorted(uniq,key=lambda r:(round(r['top']/30),r['x0']))
    assert len(fr)==12,(path,len(fr))
    img=np.asarray(pdfium.PdfDocument(path)[0].render(scale=SCALE).to_pil().convert('RGB'))
    objs=[o for o in p.curves+p.rects if o['fill']]
    vec={}; pix={}; warn=[]; split_info=[]; rest=[]; unknown=Counter()
    for (y,m),f in zip(MONTHS,fr):
        hs=sorted(set(round(l['top'],1) for l in p.lines if l['width']>240 and abs(l['x0']-f['x0'])<2 and f['top']-1<=l['top']<=f['bottom']+1))
        vs=sorted(set(round(l['x0'],1) for l in p.lines if 160<l['height']<170 and l['width']<1 and f['top']-1<=l['top']<=f['bottom']+1 and f['x0']-1<=l['x0']<=f['x1']+1))
        # 近い線をまとめる
        def merge(v):
            o=[]
            for x in v:
                if not o or x-o[-1]>3: o.append(x)
            return o
        hs=merge(hs); vs=merge(vs)
        vs=[x for x in vs if f['x0']+5<x<f['x1']-5]
        hs=[x for x in hs if f['top']+25<x<f['bottom']-5]   # 曜日行の下端から
        assert len(vs)==6 and len(hs)==5,(path,m,vs,hs)
        xs=[f['x0']]+vs+[f['x1']]; ys=hs+[f['bottom']]
        first=datetime.date(y,m,1); ndays=((datetime.date(y+(m==12),m%12+1,1))-first).days
        off=(first.weekday()+1)%7
        cellday=defaultdict(list)
        for d in range(1,ndays+1):
            i=off+d-1; r,c=divmod(i,7)
            if r==5: r=4
            cellday[(r,c)].append(d)
        for r in range(5):
            for c in range(7):
                x0,x1,y0,y1=xs[c],xs[c+1],ys[r],ys[r+1]
                inc=[o for o in objs if x0<=(o['x0']+o['x1'])/2<x1 and y0<=(o['top']+o['bottom'])/2<y1]
                digits=[o for o in inc if col(o) in (BLACK,RED,SATBLUE,(0.0,1.0,1.0,0.0)) and 7.5<o['height']<11.5 and o['width']<8]
                reddig=[o for o in digits if col(o) in (RED,(0.0,1.0,1.0,0.0)) and (len(cellday.get((r,c),[]))>1 or o['top']-y0<6)]
                icons=[o for o in inc if col(o) in ICON and o['width']>=6 and o['height']>=6]
                for o in inc:
                    # 広告の地図の絵 (枠の外にはみ出して切り取られている塗り) は数えない
                    if o['width']>=8 and o['height']>=8 and col(o) not in ICON and col(o) not in ((0.0,0.0,0.0,0.0),(0.438,0.0,0.871,0.0),(0.6,0.0,0.27,0.0),(0.329,0.313,0.34,0.0),(0.21,0.2,0.217,0.0)):
                        unknown[(col(o),round(o['width']),round(o['height']))]+=1
                cross=[o for o in inc if col(o)==BLACK and 10<o['width']<14 and 10<o['height']<14]
                ims=[im for im in p.images if x0<=(im['x0']+im['x1'])/2<x1 and y0<=(im['top']+im['bottom'])/2<y1]
                days=cellday.get((r,c),[])
                if not days:
                    if digits or icons or ims or cross: warn.append(f'{y}-{m:02d} 空のはずのマス r{r}c{c} に digits={len(digits)} icons={len(icons)} img={len(ims)}')
                    continue
                if not digits: warn.append(f'{y}-{m:02d}-{days} 数字が無い')
                isred=bool(reddig)
                # 画像の画素 (数字の箱を除く)
                px0,px1,py0,py1=[int(round(v*SCALE)) for v in (x0+1,x1-1,y0+1,y1-1)]
                sub=img[py0:py1,px0:px1].copy()
                if len(days)==1:
                    key=f'{y}-{m:02d}-{days[0]:02d}'
                    ks=sorted(set(ICON[col(o)] for o in icons))
                    cnt=Counter(ICON[col(o)] for o in icons)
                    if any(v>1 for v in cnt.values()): warn.append(f'{key} 同じ色のアイコンが複数 {dict(cnt)}')
                    vec[key]=ks
                    if cross: rest.append(key)
                    if ims: vec[key]=vec[key]+['IMG']
                    exp_red=(datetime.date(y,m,days[0]).weekday()==6) or key in HOL
                    if isred!=exp_red: warn.append(f'{key} 数字の赤={isred} 暦の日祝={exp_red}')
                    sub[:int(13.5*SCALE),:int(17*SCALE)]=255   # 日付の数字の箱
                    pix[key]=hue_class(sub)
                else:
                    # 斜線 (左下→右上) で分けたマス: 斜線の左上 = 1 つ目の日、右下 = 2 つ目の日
                    def upper(o): return ((o['x0']+o['x1'])/2-x0)/(x1-x0)+((o['top']+o['bottom'])/2-y0)/(y1-y0)<1
                    hh,ww=sub.shape[:2]
                    yy,xx=np.mgrid[0:hh,0:ww]; up=(xx/ww+yy/hh)<1
                    for k,d in enumerate(days):
                        key=f'{y}-{m:02d}-{d:02d}'
                        part=[o for o in icons if upper(o)==(k==0)]
                        vec[key]=sorted(set(ICON[col(o)] for o in part))
                        if any(upper(im)==(k==0) for im in ims): vec[key].append('IMG')
                        s2=sub.copy(); s2[up if k==1 else ~up]=255
                        pix[key]=hue_class(s2); pix[key]['split']=1
                    if icons or ims or cross:
                        split_info.append((f'{y}-{m:02d}',days,[(ICON[col(o)],round(o['x0']-x0,1),round(o['top']-y0,1),round(o['width']),round(o['height'])) for o in icons],len(ims),len(cross)))
    return {'vec':vec,'pix':pix,'rest':rest,'warn':warn,'split':split_info,'unknown':{str(k):v for k,v in unknown.items()},
            'images':[[round(im[k],1) for k in ('x0','top','x1','bottom')] for im in p.images]}

if __name__=='__main__':
    d,outp=sys.argv[1],sys.argv[2]; ids=sys.argv[3:] or sorted(f[:-4] for f in os.listdir(d) if f.endswith('.pdf'))
    byhash={}; res={'files':{},'cal':{}}
    for i in ids:
        path=f'{d}/{i}.pdf'; h=hashlib.sha256(open(path,'rb').read()).hexdigest()
        res['files'][i]=h
        if h in res['cal']: continue
        try: res['cal'][h]=parse(path)
        except AssertionError as e: print('SKIP (暦の枠が無い)',i,str(e)[:100],file=sys.stderr); res['cal'][h]=None; continue
        c=res['cal'][h]
        print(i,h[:12],'days',len(c['vec']),'rest',c['rest'],'warn',c['warn'][:6],'split',c['split'],'unknown',c['unknown'],file=sys.stderr)
    json.dump(res,open(outp,'w'),ensure_ascii=False)
