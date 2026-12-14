# 立山町 R8calender.pdf (表 4〜9 月・裏 10〜3 月) の文字レイヤから、日付ごとのマスの中身を取り出す。
# 出力: {日付: {"kanen": [A/B], "head": "リサイクル"|"不燃物・小型家電"|None, "head_areas": [...], "pura": [...], "kyu": bool, "raw": [...]}}
# 使い方: python3 -I parse_cal.py R8calender.pdf out.json
import sys, json, re, datetime as dt, pdfplumber
WD = ['日','月','火','水','木','金','土']
pdf = pdfplumber.open(sys.argv[1])
res, warn = {}, []
for pi, page in enumerate(pdf.pages):
    words = page.extract_words(extra_attrs=['size'])
    heads = []
    for w in words:
        if w['text'] != '日': continue
        row = [w]
        for k in WD[1:]:
            c = [v for v in words if v['text'] == k and abs(v['top']-w['top']) < 3 and v['x0'] > row[-1]['x0'] and v['x0']-row[-1]['x0'] < 150]
            if not c: break
            row.append(min(c, key=lambda v: v['x0']))
        if len(row) == 7: heads.append(row)
    heads.sort(key=lambda r: (round(r[0]['top']/50), r[0]['x0']))
    assert len(heads) == 6, (pi, len(heads))
    y0, m0 = (2026, 4) if pi == 0 else (2026, 10)
    tops = sorted({h[0]['top'] for h in heads})
    for i, row in enumerate(heads):
        m = m0 + i; y = y0 + (m-1)//12; m = (m-1) % 12 + 1
        cx = [(r['x0']+r['x1'])/2 for r in row]
        # 列の境: 隣の見出しの中点
        edges = [cx[0]-(cx[1]-cx[0])/2] + [(a+b)/2 for a, b in zip(cx, cx[1:])] + [cx[6]+(cx[6]-cx[5])/2]
        top = row[0]['bottom']
        below = [t for t in tops if t > top+50]
        bot = below[0]-5 if below else top+700
        inb = [w for w in words if edges[0] <= (w['x0']+w['x1'])/2 <= edges[7] and top < w['top'] < bot]
        col = lambda w: max(k for k in range(7) if edges[k] <= (w['x0']+w['x1'])/2)
        nums = []
        for w in inb:
            if re.fullmatch(r'\d+', w['text']) and 13 <= w['size'] <= 20:
                try: d = dt.date(y, m, int(w['text']))
                except ValueError: continue
                c = col(w)
                if (d.weekday()+1) % 7 != c: warn.append(f'{d} col mismatch'); continue
                nums.append((w, d, c))
        rowtops = sorted({round(n[0]['top']) for n in nums if n[2] != 0})
        rowtops = [t for k, t in enumerate(rowtops) if k == 0 or t - rowtops[k-1] > 20]
        for w, d, c in nums:
            nxt = sorted(n2[0]['top'] for n2 in nums if n2[2] == c and n2[0]['top'] > w['top']+5)
            pitch = sorted(b-a for a, b in zip(rowtops, rowtops[1:]))[len(rowtops)//2-1]
            lim = (nxt[0]-2) if nxt else min(w['top']+pitch-2, bot)
            cell = sorted([v for v in inb if col(v) == c and w['top']+3 < v['top'] < lim and v is not w], key=lambda v: (round(v['top']), v['x0']))
            r = {'kanen': [], 'head': None, 'head_areas': [], 'pura': [], 'kyu': False, 'raw': [v['text'] for v in cell]}
            state = None
            for v in cell:
                t = v['text']
                if t in ('リサイクル', '不燃物・小型家電'): r['head'] = t; state = 'head'
                elif re.fullmatch(r'可燃[ＡＢ]', t): r['kanen'].append('A' if t[-1] == 'Ａ' else 'B'); state = None
                elif t == 'プラ・紙容器': state = 'pura'
                elif t in ('収', '集', '休', '収集休', '収 集 休'): r['kyu'] = True
                elif state in ('head', 'pura'):
                    for n in re.split(r'[・･\s]+', t):
                        if n: r['head_areas' if state == 'head' else 'pura'].append(n)
            res[str(d)] = r
        if len(nums) != (dt.date(y+(m == 12), m % 12+1, 1)-dt.date(y, m, 1)).days:
            got = {n[1].day for n in nums}
            warn.append(f'{y}-{m}: {len(nums)} numbers, missing {sorted(set(range(1,32))-got)}')
json.dump(dict(sorted(res.items())), open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
print(len(res), 'days'); print('\n'.join(warn))
