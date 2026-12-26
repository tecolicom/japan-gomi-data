import datetime as dt
from PIL import Image, ImageDraw, ImageFont
from data import expand
E=expand()
F='/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
FP='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
def f(n): return ImageFont.truetype(F,n)
COL={'もやせる':(186,226,248),'ビニ・プラ':(247,200,221),'金属・粗大':(255,245,127),'資源物':(191,222,173)}
NAVY=(0,63,152); RED=(214,0,24); ORANGE=(232,98,0); GRID=(150,160,180); BLACK=(30,30,30)
HOL={dt.date(*x) for x in [(2026,4,29),(2026,5,3),(2026,5,4),(2026,5,5),(2026,5,6),(2026,7,20),(2026,8,11),(2026,9,21),(2026,9,22),(2026,9,23),(2026,10,12),(2026,11,3),(2026,11,23),(2027,1,1),(2027,1,11),(2027,2,11),(2027,2,23),(2027,3,21),(2027,3,22)]}
KYU={dt.date(2027,1,1),dt.date(2027,1,2),dt.date(2027,1,3)}
CW,CH,GUT,GAP=80,58,70,30
COLS=[(dt.date(2026,4,1),dt.date(2026,6,30)),(dt.date(2026,7,1),dt.date(2026,9,30)),(dt.date(2026,10,1),dt.date(2026,12,31)),(dt.date(2027,1,1),dt.date(2027,3,31))]
def weeks(a,b):
    s=a-dt.timedelta((a.weekday()+1)%7); out=[]
    while s<=b: out.append([s+dt.timedelta(i) for i in range(7)]); s+=dt.timedelta(7)
    return out
W=[weeks(a,b) for a,b in COLS]
nrow=max(len(w) for w in W)
colw=GUT+7*CW
TOP=170
width=4*colw+3*GAP+40
height=TOP+40+nrow*CH+90
im=Image.new('RGB',(width,height),'white'); d=ImageDraw.Draw(im)
# title
d.rectangle([0,0,width,64],fill=NAVY)
d.text((20,14),'見本　黒部市 田家地区の収集カレンダー (2026年4月〜2027年3月) を、1年分つないで並べ直したもの',font=f(30),fill='white')
d.text((20,78),'記事のために作った見本です。市の公式版ではありません。日付と品目は市のカレンダーと同じです。',font=f(24),fill=BLACK)
x=20
for k,c in COL.items():
    d.rectangle([x,118,x+40,150],fill=c,outline=GRID); d.text((x+50,120),k,font=f(26),fill=BLACK); x+=50+d.textlength(k,font=f(26))+40
d.ellipse([x,116,x+36,152],outline=RED,width=3); d.text((x+6,120),'休',font=f(24),fill=RED); d.text((x+46,120),'収集なし',font=f(26),fill=BLACK)
for ci,(a,b) in enumerate(COLS):
    ox=20+ci*(colw+GAP); oy=TOP
    for i,wd in enumerate('日月火水木金土'):
        X=ox+GUT+i*CW; d.rectangle([X,oy,X+CW,oy+40],fill=NAVY); d.text((X+CW/2,oy+20),wd,font=f(24),fill='white',anchor='mm')
    y0=oy+40
    for r,wk in enumerate(W[ci]):
        for c,day in enumerate(wk):
            X=ox+GUT+c*CW; Y=y0+r*CH
            if not(a<=day<=b): continue
            g=E[day]
            d.rectangle([X,Y,X+CW,Y+CH],fill=COL[g[0]] if g else ('white' if day.month%2 else (242,242,242)),outline=GRID)
            red = c==0 or day in HOL
            num=f'{day.month}/1' if day.day==1 else str(day.day)
            d.text((X+6,Y+4),num,font=f(24),fill=RED if red else BLACK)
            if day in KYU:
                d.ellipse([X+CW-34,Y+20,X+CW-6,Y+48],outline=RED,width=3); d.text((X+CW-20,Y+34),'休',font=f(20),fill=RED,anchor='mm')
            if g:
                n=19
                while ImageFont.truetype(FP,n).getlength(g[0])>CW-8: n-=1
                d.text((X+CW/2,Y+CH-14),g[0],font=ImageFont.truetype(FP,n),fill=BLACK,anchor='mm')

    ms=[]
    for wk in W[ci]:
        for day in wk:
            if a<=day<=b and day.month not in ms: ms.append(day.month)
    H=nrow*CH
    for k,m in enumerate(ms):
        cy=y0+(k+0.5)*H/len(ms); cx=ox+GUT/2-4
        d.text((cx,cy-22),str(m),font=f(52),fill=ORANGE,anchor='mm')
        d.text((cx,cy+26),'月',font=f(34),fill=ORANGE,anchor='mm')
    # month boundaries
    for r,wk in enumerate(W[ci]):
        for c,day in enumerate(wk):
            if not(a<=day<=b): continue
            X=ox+GUT+c*CW; Y=y0+r*CH
            nx=day+dt.timedelta(1); dn=day+dt.timedelta(7); up=day-dt.timedelta(7); pv=day-dt.timedelta(1)
            if c<6 and nx.month!=day.month and a<=nx<=b: d.line([X+CW,Y,X+CW,Y+CH],fill=(110,128,168),width=2)
            if dn.month!=day.month and a<=dn<=b: d.line([X,Y+CH,X+CW,Y+CH],fill=(110,128,168),width=2)
    # outer frame of in-range
d.text((20,height-70),'日付と品目の出典: 黒部市「令和８年度 家庭ごみ・資源物の収集カレンダー」田家地区 (https://www.city.kurobe.toyama.jp/attach/EDIT/050/050020.pdf)',font=f(20),fill=(80,80,80))
d.text((20,height-40),'見本の作成: japan-gomi-data。収集の無い日のマスは、偶数月を薄い灰色にした。マスの外に書かれた案内文 (講座の案内など) は省いた。',font=f(20),fill=(80,80,80))
import sys
im.save(sys.argv[1] if len(sys.argv)>1 else 'kurobe-tanke-sample.png')
print(im.size)
