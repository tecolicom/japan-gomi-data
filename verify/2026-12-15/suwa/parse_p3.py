"""3 ページ (資源物) の表を 2 通りで読む。
 usage: python3 -I parse_p3.py <pdf> <out.json>
 (1) 文字層: 「第」列の数字 17 個の y で行を、月見出し 12 個の x で列を決め、マス内の文字 (日付の数字と「（曜）」) を取る
 (2) 色: 文字層の塗り rect (振替収集日の色 = 凡例の箱と同じ色) と、pypdfium2 で描いた画像のマス左上寄りの画素の色
 2 通りの色の判定が全マスで同じこと、振替の印と「（曜）」の有無が同じことを assert する。
"""
import sys, json, re, unicodedata
import pdfplumber, pypdfium2 as pdfium
pdfpath, out = sys.argv[1], sys.argv[2]
pdf = pdfplumber.open(pdfpath); p = pdf.pages[2]
cb = p.cropbox
nf = lambda s: unicodedata.normalize('NFKC', s)
words = p.extract_words(keep_blank_chars=False)
# 月見出し
hdr = [w for w in words if re.fullmatch(r'[0-9０-９]{1,2}月', w['text']) and 690 < w['top'] < 712]
hdr.sort(key=lambda w: w['x0'])
months = [int(nf(w['text'])[:-1]) for w in hdr]
assert months == [4,5,6,7,8,9,10,11,12,1,2,3], months
xc = [(w['x0']+w['x1'])/2 for w in hdr]
pitch = (xc[-1]-xc[0])/11
xedges = [xc[0]-pitch/2 + i*pitch for i in range(13)]
# 「第」列の数字
dai = [c for c in p.chars if 397 < (c['x0']+c['x1'])/2 < 416 and c['top'] > 712 and nf(c['text']).isdigit()]
dai.sort(key=lambda c: c['top'])
assert len(dai) == 17, len(dai)
yc = [(c['top']+c['bottom'])/2 for c in dai]
nth = [int(nf(c['text'])) for c in dai]
# 行の境界 = 水平線 (白マスの上下端) から
ys = sorted({round(r['top'],0) for r in p.rects if r['fill'] and 30 < r['width'] < 40 and r['top']>700} | {round(r['bottom'],0) for r in p.rects if r['fill'] and 30 < r['width'] < 40 and r['top']>700})
# 近い値をまとめる
edges=[]
for y in ys:
    if edges and y-edges[-1] < 3: continue
    edges.append(y)
assert len(edges) == 18, edges
for i in range(17): assert edges[i] < yc[i] < edges[i+1], (i, edges, yc)
# 凡例の色
leg = [r for r in p.rects if r['fill'] and round(r['width'])==20 and round(r['height'])==20]
assert len(leg)==1; FURI = leg[0]['non_stroking_color']
# 曜日列・町内会列
def text_in(x0,x1,y0,y1):
    cs=[c for c in p.chars if x0<=(c['x0']+c['x1'])/2<x1 and y0<=(c['top']+c['bottom'])/2<y1]
    cs.sort(key=lambda c:(round(c['top']/3),c['x0']))
    lines={}
    for c in cs: lines.setdefault(round(((c['top']+c['bottom'])/2)/4),[]).append(c)
    return [''.join(c['text'] for c in sorted(v,key=lambda c:c['x0'])) for k,v in sorted(lines.items())]
# 画像
doc = pdfium.PdfDocument(pdfpath); SC=3
img = doc[2].render(scale=SC).to_pil().convert('RGB')
# pdfium の画像は cropbox の範囲。pdfplumber の cropbox は (x0, top, x1, bottom)
def px(x,y):
    return img.getpixel((int((x-cb[0])*SC), int((y-cb[1])*SC)))
rows=[]
n_txt=n_furi=0; mism=[]
for i in range(17):
    y0,y1=edges[i],edges[i+1]
    cells=[]
    for j in range(12):
        x0,x1=xedges[j],xedges[j+1]
        cs=[c for c in p.chars if x0<=(c['x0']+c['x1'])/2<x1 and y0<=(c['top']+c['bottom'])/2<y1]
        cs.sort(key=lambda c:(round(c['top']/4),c['x0']))
        t=nf(''.join(c['text'] for c in cs)).replace(' ','')
        m=re.fullmatch(r'(\d{1,2})(?:\((.)\))?',t)
        assert m,(i,j,t)
        n_txt+=1
        # 色 (1) rect
        fr=[r for r in p.rects if r['fill'] and r['non_stroking_color']==FURI and x0<=(r['x0']+r['x1'])/2<x1 and y0<=(r['top']+r['bottom'])/2<y1]
        others=[r for r in p.rects if r['fill'] and r['width']<100 and r['height']<100 and x0<=(r['x0']+r['x1'])/2<x1 and y0<=(r['top']+r['bottom'])/2<y1 and r['non_stroking_color'] not in (FURI,(1.0,1.0,1.0))]
        assert not others,(i,j,others)
        c_rect=bool(fr)
        # 色 (2) 画素: マスの四隅寄り 4 点
        pts=[px(x0+5,y0+4),px(x1-5,y0+4),px(x0+5,y1-4),px(x1-5,y1-4)]
        isf=[ (abs(r-242)<25 and abs(g-155)<25 and abs(b-118)<25) for r,g,b in pts]
        # 白、または 1 行おきの地の薄緑 (ページの地色 0.81,0.907,0.821)
        isw=[ (r>235 and g>235 and b>235) or (abs(r-207)<8 and abs(g-231)<8 and abs(b-209)<8) for r,g,b in pts]
        assert all(isf) or all(isw),(i,j,pts)
        c_px=all(isf)
        if c_rect!=c_px or c_rect!=bool(m.group(2)): mism.append((i,j,t,c_rect,c_px))
        n_furi+=c_rect
        cells.append({'month':months[j],'day':int(m.group(1)),'wd':m.group(2),'furikae':c_rect})
    rows.append({'nth':nth[i],'cells':cells})
# 行の束 (曜日・町内会): 曜日列 (x 148〜170) の 16pt の字 9 個と、表の行 2 つずつ (最後だけ 1 つ)
groups=[[0,1],[2,3],[4,5],[6,7],[8,9],[10,11],[12,13],[14,15],[16]]
blocks=[]
for g in groups:
    y0,y1=edges[g[0]],edges[g[-1]+1]
    wd=''.join(text_in(148,170,y0,y1))
    assert len(wd)==1 and wd in '月火水木金',wd
    towns=[nf(t) for t in text_in(172,397,y0,y1)]
    blocks.append({'wd':wd,'towns':towns,'rows':g})
# 左端の「第１・３収集地区」など
left=nf(''.join(text_in(78,114,712,1195)))
notes=[nf(w['text']) for w in words if 640<w['top']<682]
print('文字マス',n_txt,'振替',n_furi,'色2通り・曜日添えの食い違い',mism)
print('左端',left); print(notes)
for b in blocks: print(b['wd'],b['rows'],[rows[i]['nth'] for i in b['rows']],b['towns'])
for r in rows: print(r['nth'],' '.join(f"{c['day']}{'*'+c['wd'] if c['furikae'] else ''}" for c in r['cells']))
assert not mism
json.dump({'rows':rows,'blocks':blocks,'notes':notes,'left':left},open(out,'w'),ensure_ascii=False,indent=1)
