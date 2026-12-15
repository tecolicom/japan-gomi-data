"""2 ページ (燃やすごみ) の表を文字層から読む。 usage: python3 -I parse_p2.py <pdf> <out.json>
 表の枠 (橙の線) の中で、町内会の行 (x>170) を y で 3 つの枠に分け、収集日の列 (x 120〜170) の曜日の字を枠ごとに取る。
 枠の境は表の水平線 (幅 700pt 超の線・rect の辺)。画像 (p2-170.png) を目で読んだ結果を VISUAL に直書きし、文字層と比べる。
"""
import sys, json, unicodedata, re
import pdfplumber
p = pdfplumber.open(sys.argv[1]).pages[1]
nf = lambda s: unicodedata.normalize('NFKC', s)
cb = p.cropbox
# 表の見出し「収 集 町 内 会」と「資 源 物」の間
ws = p.extract_words()
top = [w for w in ws if w['text']=='お住まい' ][0]
ys=set()
for l in list(p.lines)+list(p.rects):
    if l['width']>700 and l['top']>top['top']-20:
        ys.add(round(l['top'])); ys.add(round(l['bottom']))
ys=sorted(ys)
edges=[]
for y in ys:
    if edges and y-edges[-1]<4: continue
    edges.append(y)
print('水平線', edges, 'cropbox', [round(v) for v in cb])
chars=[c for c in p.chars if cb[0]<c['x0']<cb[2] and cb[1]<c['top']<cb[3]]
hdr_y=top['bottom']
rows=[]
body=[e for e in edges if e>hdr_y-2]
for a,b in zip(body,body[1:]):
    cs=[c for c in chars if a<(c['top']+c['bottom'])/2<b]
    if not cs: continue
    wd=''.join(c['text'] for c in sorted([c for c in cs if c['x0']-cb[0]<150 and c['size']>14],key=lambda c:c['top']))
    lines={}
    for c in cs:
        if c['x0']-cb[0]>=150: lines.setdefault(round((c['top']+c['bottom'])/2/5),[]).append(c)
    txt=[''.join(c['text'] for c in sorted(v,key=lambda c:c['x0'])) for k,v in sorted(lines.items())]
    rows.append({'wd':wd,'lines':txt})
out=[]
for r in rows:
    if not re.search('[月火水木金]',r['wd']): continue
    days=[ch for ch in r['wd'] if ch in '月火水木金']
    names=[]
    for ln in r['lines']:
        names+= [t.strip() for t in ln.split('・') if t.strip()]   # 全角の中点で切る。「弁天１･３」は半角の中点なので切れない
    out.append({'days':days,'towns':names})
    print(days,len(names),names)
notes=[w['text'] for w in ws if ('休み' in w['text'] or '祝日' in w['text'] or '月30' in w['text'] or '日〜' in w['text']) and cb[1]<w['top']<cb[3]]
print(notes)
# 画像を目で読んだもの (170dpi)
VISUAL={
 '月木':'衣之渡 大手２丁目 大手町３丁目 尾玉町 角間新田 金山 くるみ台 湖柳町 桜ヶ丘 緑ヶ丘 島崎１ 島崎２ 城南１ みどり 渋崎 高島町 立石町 茶臼山 中浜町 西大手町 双葉ヶ丘 弁天１･３ 弁天２ 杉菜池 赤沼 飯島 沖田町 桑原 神戸 雇用促進住宅 武津 普門寺 細久保 有賀 小川 文出 北真志野 南真志野',
 '火金':'赤羽根 和泉町 大和１ 大和２ 大和３ 大和５ 角間町 片羽 上町 北小路 北澤 桑原町 榊町 清水１ 清水２ 清水３ 清水４ 新小路 末広１ 末広２ 田宿 伝柳町 富浜町 中町 中村 浜町１ 浜町２ 本町１ 本町２ 南澤町 柳町 湯小路 湯の脇１ 湯の脇２ 湯の脇３ 上金子 中金子 下金子 神宮寺 北福島 福島 福島新町 南町 あさひ 大熊 田辺 水戸代',
 '水':'青木沢 板沢 上野 後山 覗石 霧ヶ峰農場 郊外 沢渡'}
bad=0
for r in out:
    v=[nf(x) for x in VISUAL[''.join(r['days'])].split()]
    t=[nf(x) for x in r['towns']]
    if v!=t: bad+=1; print('目視と文字層の違い',set(v)^set(t))
print('目視と文字層: 組',len(out),'町内会',sum(len(r['towns']) for r in out),'食い違いの組',bad)
assert bad==0
json.dump({'groups':out,'notes':notes},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
