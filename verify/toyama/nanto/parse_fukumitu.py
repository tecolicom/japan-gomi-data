# 福光カレンダー下段の「燃えないごみと資源ごみの収集日」2表を文字レイヤから読む。
# 出力: [{table, row_label(収集日), kind(収集区分), dates:[...]}]
import sys, json, re, datetime as dt, pdfplumber
p = pdfplumber.open(sys.argv[1]).pages[0]
ws = p.extract_words(extra_attrs=['size'])
heads = [w for w in ws if re.fullmatch(r'(\d{1,2})月', w['text']) and w['top'] > p.height*0.55]
# 表ごとの見出し行 (4月..3月 が同じ高さ)
rows = {}
for w in heads: rows.setdefault(round(w['top']), []).append(w)
tables = [sorted(v, key=lambda w: w['x0']) for k, v in sorted(rows.items()) if len(v) == 12]
assert len(tables) == 2, [len(v) for v in rows.values()]
out = []
labels = [w for w in ws if re.fullmatch(r'第.*曜', w['text'].replace(' ', '')) or re.match(r'第', w['text'])]
for ti, hd in enumerate(tables):
    top = hd[0]['bottom']; nxt = [t[0]['top'] for t in tables if t[0]['top'] > top]
    bot = nxt[0] - 20 if nxt else p.height*0.93
    xs = [(w['x0']+w['x1'])/2 for w in hd]; half = (xs[1]-xs[0])/2
    nums = [w for w in ws if w['text'].isdigit() and top < w['top'] < bot and xs[0]-half < (w['x0']+w['x1'])/2 < xs[-1]+half]
    # 行: 「第…曜」ラベルの高さ
    lab = [w for w in ws if top < w['top'] < bot and w['text'].startswith('第') and w['x1'] < xs[0]-half]
    lab.sort(key=lambda w: w['top'])
    for lw in lab:
        line = [w for w in ws if abs(w['top']-lw['top']) < 3 and w['x1'] < xs[0]-half]
        text = ''.join(w['text'] for w in sorted(line, key=lambda w: w['x0']))
        ds = []; red = []
        for n in nums:
            if abs((n['top']+n['bottom'])/2 - (lw['top']+lw['bottom'])/2) > 6: continue
            mi = min(range(12), key=lambda i: abs((n['x0']+n['x1'])/2 - xs[i]))
            y, m = (2026, mi+4) if mi < 9 else (2027, mi-8)
            ds.append(str(dt.date(y, m, int(n['text']))))
            cc = [c for c in p.chars if n['x0']-0.5 <= c['x0'] and c['x1'] <= n['x1']+0.5 and abs(c['top']-n['top']) < 1]
            if any(c.get('non_stroking_color') and c['non_stroking_color'][0] > 0.8 for c in cc): red.append(ds[-1])
        out.append({'table': ti, 'label': text, 'dates': sorted(ds), 'red': sorted(red)})
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
for r in out: print(r['table'], r['label'], len(r['dates']))
