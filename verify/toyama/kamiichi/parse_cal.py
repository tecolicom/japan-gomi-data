# 上市町 町全体カレンダー (上期 7746・下期 7747) の文字レイヤから、日付ごとのセル内ラベルを取り出す。
# 使い方: python3 -I parse_cal.py <pdf> <first_year> <first_month> <out.json>
# 斜線セル: 「24/31」は 1 つのセルに 2 日 (同じ曜日) が入り、ラベルは両日に当たる。
#           「/31」のように前に数字の無いものは、同じ列の直上の数字のセルの 2 日目 (ラベルなしの日曜)。
import sys, json, re, datetime as dt, pdfplumber
WD = ['日','月','火','水','木','金','土']
pdf, y0, m0, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
p = pdfplumber.open(pdf).pages[0]
words = p.extract_words(extra_attrs=['size'])
heads = []
for w in words:
    if w['text'] != '日': continue
    row = [w]
    for k in WD[1:]:
        c = [v for v in words if v['text'] == k and abs(v['top']-w['top']) < 2 and v['x0'] > row[-1]['x0'] and v['x0']-row[-1]['x0'] < 120]
        if not c: break
        row.append(min(c, key=lambda v: v['x0']))
    if len(row) == 7: heads.append(row)
heads.sort(key=lambda r: (round(r[0]['top']/50), r[0]['x0']))
assert len(heads) == 6, len(heads)
months = []
y, m = y0, m0
for _ in range(6):
    months.append((y, m)); m += 1
    if m == 13: y, m = y+1, 1
res, warn, alias = {}, [], {}
tops = sorted({round(h[0]['top']/50)*50 for h in heads})
for i, row in enumerate(heads):
    y, m = months[i]
    cx = [(r['x0']+r['x1'])/2 for r in row]; cw = cx[1]-cx[0]
    x0, x1 = cx[0]-cw/2, cx[6]+cw/2
    top = row[0]['bottom']
    below = [t for t in tops if t > top+5]
    bot = below[0]-40 if below else top+250
    inb = [w for w in words if x0 <= (w['x0']+w['x1'])/2 <= x1 and top < w['top'] < bot]
    col = lambda w: min(range(7), key=lambda k: abs((w['x0']+w['x1'])/2 - cx[k]))
    nums = []  # (word, [dates], col)
    for w in inb:
        mt = re.fullmatch(r'(\d+)(?:/(\d+))?', w['text'])
        if mt and w['size'] < 12:
            ds = [int(g) for g in mt.groups() if g]
            try: dates = [dt.date(y, m, d) for d in ds]
            except ValueError: continue
            c = col(w)
            if any((d.weekday()+1) % 7 != c for d in dates):
                warn.append(f'{dates} col={WD[c]} mismatch'); continue
            nums.append((w, dates, c))
    for w in inb:
        if re.fullmatch(r'/(\d+)', w['text']):
            c = col(w); d = dt.date(y, m, int(w['text'][1:]))
            cu = [n for n in nums if n[2] == c and n[0]["top"] < w["top"]+1]
            if not cu: warn.append(f"{y}-{m} slash {w['text']} no upper"); continue
            up = max(cu, key=lambda n: n[0]["top"])
            alias[str(d)] = str(up[1][0])
    for w in inb:
        if re.fullmatch(r'/?\d+(/\d+)?', w['text']) and w['size'] < 12: continue
        c = col(w)
        cand = [n for n in nums if n[2] == c and n[0]['top'] <= w['top']+2]
        if not cand:
            warn.append(f'{y}-{m} orphan "{w["text"]}"'); continue
        n = max(cand, key=lambda n: n[0]['top'])
        for d in n[1]: res.setdefault(str(d), []).append(w['text'])
    for n in nums:
        for d in n[1]: res.setdefault(str(d), [])
for a, b in alias.items(): res[a] = []  # 日曜の 2 日目: ラベルなし (セルが日曜のため)
json.dump({'cells': dict(sorted(res.items())), 'warn': warn, 'alias': alias}, open(out, 'w'), ensure_ascii=False, indent=0)
print(len(res), 'days'); print('\n'.join(warn))
