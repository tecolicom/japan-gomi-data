#!/usr/bin/env python3 -I
"""市の 4 地区ページ (HTML) の表を rowspan/colspan を展開して読む。
usage: areas.py <site dir> <out areas.json>
出力: [{region, name, pdf, cells:{見出し: 値}}], 表2/表3 (古紙など) も tables に残す。"""
import sys, re, json, html
from html.parser import HTMLParser

class T(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True)
        s.tables=[]; s.cur=None; s.row=None; s.cell=None; s.caption=None; s.incap=False
    def handle_starttag(s,tag,a):
        a=dict(a)
        if tag=='table': s.cur={'caption':'','rows':[]}
        elif s.cur is None: return
        elif tag=='caption': s.incap=True
        elif tag=='tr': s.row=[]
        elif tag in('td','th'):
            s.cell={'t':'','href':None,'rs':int(a.get('rowspan') or 1),'cs':int(a.get('colspan') or 1),'th':tag=='th'}
        elif tag=='a' and s.cell is not None and a.get('href'): s.cell['href']=a['href']
        elif tag=='br' and s.cell is not None: s.cell['t']+='\n'
    def handle_endtag(s,tag):
        if s.cur is None: return
        if tag=='caption': s.incap=False
        elif tag in('td','th') and s.cell is not None: s.row.append(s.cell); s.cell=None
        elif tag=='tr' and s.row is not None: s.cur['rows'].append(s.row); s.row=None
        elif tag=='table': s.tables.append(s.cur); s.cur=None
    def handle_data(s,d):
        if s.cur is None: return
        if s.incap: s.cur['caption']+=d
        elif s.cell is not None: s.cell['t']+=d

def grid(tb):
    g=[]; pend={}  # col -> (remaining, cell)
    for r in tb['rows']:
        out=[]; c=0; it=iter(r)
        cells=list(r); i=0
        while True:
            if c in pend:
                n,cell=pend[c]; out.append(cell)
                if n==1: del pend[c]
                else: pend[c]=(n-1,cell)
                c+=1; continue
            if i>=len(cells):
                if any(k>c for k in pend): out.append(None); c+=1; continue
                break
            cell=cells[i]; i+=1
            for k in range(cell['cs']):
                out.append(cell)
                if cell['rs']>1: pend[c]=(cell['rs']-1,cell)
                c+=1
        g.append(out)
    return g

def clean(t): return re.sub(r'\s+',' ',t.replace('　',' ')).strip()
def nm(t):
    t=clean(t); t=re.sub(r'\s*\[PDFファイル／[^\]]*\]\s*','',t); return t.strip()

site,outp=sys.argv[1],sys.argv[2]
res={'areas':[],'extra':{}}
for region,f in [('宇和島','gomi-u-shushubi2026'),('吉田','gomi-y2026'),('三間','gomi-m2026'),('津島','gomi-t2026')]:
    p=T(); p.feed(open(f'{site}/{f}.html',encoding='utf-8').read())
    for tb in p.tables:
        cap=clean(tb['caption']); g=grid(tb)
        if cap=='表1':
            hdr=[clean(c['t']) if c else '' for c in g[0]]
            body=g[1:]
            if region=='宇和島':
                # 見出し 2 段。左右 2 ブロック (地区/可燃/不燃/びん・缶+ペット)
                hdr2=[clean(c['t']) if c else '' for c in g[1]]
                print(region,'hdr',hdr,hdr2,file=sys.stderr)
                body=g[2:]
                seen={}
                # 列の構成を見出しから決める
                idx=[i for i,h in enumerate(hdr) if h=='地区']
                assert len(idx)==2,hdr
                for r in body:
                    for b,i0 in enumerate(idx):
                        i1=idx[b+1] if b+1<len(idx) else len(hdr)
                        seg=r[i0:i1]
                        if not seg or seg[0] is None: continue
                        name=nm(seg[0]['t'])
                        if not name: 
                            assert all((c is None or not clean(c['t'])) for c in seg),[c and c['t'] for c in seg]
                            continue
                        vals=[clean(c['t']).replace('\u200b','') if c else '' for c in seg[1:]]
                        # 見出し: 3 列目は「不燃」の下に「ペットボトル」(同じ欄)、4 列目が「びん・缶」
                        if id(seg[0]) in seen:   # rowspan の 2 行目 (欄の中で不燃とペットを分けた行)
                            a=seen[id(seg[0])]
                            if vals[1]!=a['cells']['不燃・ペットボトル']: a['cells']['不燃・ペットボトル']+=' / '+vals[1]
                            assert vals[0]==a['cells']['可燃'] and vals[2]==a['cells']['びん・缶']
                            continue
                        a={'region':region,'name':name,'pdf':seg[0]['href'],
                          'cells':{'可燃':vals[0],'不燃・ペットボトル':vals[1],'びん・缶':vals[2]}}
                        seen[id(seg[0])]=a; res['areas'].append(a)
            else:
                print(region,'hdr',hdr,file=sys.stderr)
                for r in body:
                    name=nm(r[0]['t'])
                    res['areas'].append({'region':region,'name':name,'pdf':r[0]['href'],
                        'cells':{hdr[i]:clean(r[i]['t']) for i in range(1,len(r)) if r[i]}})
        else:
            res['extra'][f'{region}/{cap}']=[[clean(c['t']) if c else '' for c in r] for r in g]
json.dump(res,open(outp,'w'),ensure_ascii=False,indent=1)
from collections import Counter
print(Counter(a['region'] for a in res['areas']), 'nopdf',[a['name'] for a in res['areas'] if not a['pdf']],file=sys.stderr)
