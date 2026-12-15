"""2 つ目の読み: 一覧の各行のマスの色 (凡例 A=黄 B=橙 C=桃 D=水色 E=黄緑) から地区を決め、目視の書き起こしと比べる。
使い方: python3 -I colors.py <handbook.pdf>"""
import sys
import pypdfium2 as p, numpy as np
sys.path.insert(0,'.')
from transcription import P34,P35
d=p.PdfDocument(sys.argv[1])
PROTO={"A":(255,255,150),"B":(255,228,148),"C":(255,213,233),"D":(180,242,245),"E":(218,240,160),"?":(255,255,255)}
def classify(rgb):
    if min(rgb)<120: return "?"   # 罫線・文字
    return min(PROTO,key=lambda k:sum((rgb[i]-PROTO[k][i])**2 for i in range(3)))
bad=0
for pno,rows in ((34,P34),(35,P35)):
    im=np.asarray(d[pno].render(scale=200/72).to_pil().convert("RGB")).astype(int)
    H,W,_=im.shape
    # 古紙・古着の列 (右端の列) の、文字の左の余白の帯。各走査線の中央値を地色とする
    seg=im[:,int(W*0.868):int(W*0.879),:]
    col=np.median(seg,axis=1)
    lab=[classify(c) for c in col]
    # 連続する同じラベルの帯 (高さ 15px 以上) を行として拾う。罫線で区切られる
    runs=[];cur=None;st=0
    for y,l in enumerate(lab+["?"]):
        if l!=cur:
            if cur not in(None,"?") and y-st>=15: runs.append((cur,st,y))
            cur=l;st=y
    # 同じ色の行が続くと帯がつながる (罫線が細い) ので、連続する同色をまとめた並びで比べる。
    # 帯の高さ / 標準の行の高さ (約 50px) を行数の目安として添える
    # 表の本体より上 (ページ上部の帯・凡例) は除く
    runs=[r for r in runs if r[2]-r[1]>=30 and r[1]>{34:300,35:230}[pno]]
    seq=[]
    for l,y0,y1 in runs:
        if seq and seq[-1][0]==l and y0-seq[-1][2]<12: seq[-1][2]=y1
        else: seq.append([l,y0,y1])
    exp=[]
    for a_,b_,c in rows:
        if exp and exp[-1][0]==c: exp[-1][1]+=1
        else: exp.append([c,1])
    cs="".join(x[0] for x in seq); ce="".join(x[0] for x in exp)
    print(f"p{pno}: 色の並び {cs}")
    print(f"p{pno}: 目視の並び {ce}  ({len(rows)} 行)")
    if cs!=ce: bad+=1
    else:
        for (l,y0,y1),(c,n) in zip(seq,exp):
            est=(y1-y0)/50.5
            flag="" if abs(est-n)<0.6 or n==1 else "  (高さからの行数と合わない)"
            if flag and not (pno==35): bad+=1
            print(f"   {l} y={y0}-{y1} 高さ/50.5={est:.1f} 目視の行数={n}{flag}")
print("食い違い",bad)
