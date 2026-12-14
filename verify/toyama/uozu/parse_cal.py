# 魚津市 地区別カレンダー PDF の文字レイヤから、日付ごとのセル内ラベルを取り出す。
# 使い方: python3 -I parse_cal.py <pdf> <out.json>
import sys, json, datetime as dt, pdfplumber
WD = ['日','月','火','水','木','金','土']
pdf, out = sys.argv[1], sys.argv[2]
p = pdfplumber.open(pdf).pages[0]
words = p.extract_words(keep_blank_chars=False, use_text_flow=False, extra_attrs=['size'])
# 曜日見出し行: 「日」の右に 月火水木金土 が同じ高さで並ぶもの
heads = []
for w in words:
    if w['text'] != '日': continue
    row = [w]
    for k in WD[1:]:
        c = [v for v in words if v['text'] == k and abs(v['top']-w['top']) < 2 and v['x0'] > row[-1]['x0'] and v['x0']-row[-1]['x0'] < 120]
        if not c: break
        row.append(min(c, key=lambda v: v['x0']))
    if len(row) == 7: heads.append(row)
heads.sort(key=lambda r: (round(r[0]['top']), r[0]['x0']))
assert len(heads) == 12, len(heads)
months = [(2026, m) for m in range(4, 13)] + [(2027, m) for m in range(1, 4)]
res = {}; warn = []; pos = {}; diag = []
for i, row in enumerate(heads):
    y, m = months[i]
    cx = [(r['x0']+r['x1'])/2 for r in row]
    cw = cx[1]-cx[0]
    x0, x1 = cx[0]-cw/2, cx[6]+cw/2
    top = row[0]['bottom']
    below = [h[0]['top'] for h in heads if h[0]['top'] > top+5 and abs(h[0]['x0']-row[0]['x0']) < 50]
    gaps = sorted({round(h[0]['top']) for h in heads})
    step = min(b-a for a, b in zip(gaps, gaps[1:]) if b-a > 50)
    bot = min(below) - 16 if below else top + step - 16
    inb = [w for w in words if x0 <= (w['x0']+w['x1'])/2 <= x1 and top < w['top'] < bot]
    col = lambda w: min(range(7), key=lambda k: abs((w['x0']+w['x1'])/2 - cx[k]))
    nums = []
    for w in inb:
        if w['text'].isdigit() and 1 <= int(w['text']) <= 31:
            d = int(w['text'])
            try: date = dt.date(y, m, d)
            except ValueError: continue
            c = col(w)
            if (date.weekday()+1) % 7 != c:
                if w['size'] > 20: continue
                warn.append(f'{date} col={WD[c]} weekday mismatch text={w["text"]} size={w["size"]:.1f}'); continue
            nums.append((w, date, c))
    # 同じ日付の数字が複数あればフォントの大きい方
    best = {}
    for w, date, c in nums:
        if date not in best or w['size'] > best[date][0]['size']: best[date] = (w, date, c)
    nums = list(best.values())
    for w in inb:
        if w['text'].isdigit() and any(w is n[0] for n in nums): continue
        c = col(w)
        cand = [n for n in nums if n[2] == c and n[0]['top'] <= w['top']+4]
        if not cand:
            if w['size'] > 20: continue  # 月の大きな数字
            warn.append(f'{y}-{m} orphan "{w["text"]}" col={WD[c]}'); continue
        n = max(cand, key=lambda n: n[0]['top'])
        # 斜線で 2 日を入れたセル (23/30 など): 上の日付と下の日付が近いときは、ラベルの x で分ける
        up = [u for u in nums if u[2] == c and 0 < n[0]['top'] - u[0]['top'] < 15]
        if up:
            n = n if (w['x0']+w['x1'])/2 > cx[c] else up[0]
            diag.append(f'{n[1]} {w["text"]}')
        elif any(u[2] == c and 0 < u[0]['top'] - n[0]['top'] < 15 for u in nums):
            lo = [u for u in nums if u[2] == c and 0 < u[0]['top'] - n[0]['top'] < 15][0]
            n = lo if (w['x0']+w['x1'])/2 > cx[c] else n
            diag.append(f'{n[1]} {w["text"]}')
        res.setdefault(str(n[1]), []).append(w['text'])
    for w, date, c in nums:
        res.setdefault(str(date), [])
        pos[str(date)] = [cx[c]-cw/2, w['top'], cx[c]+cw/2, w['bottom']]
    if len(nums) != (dt.date(y+(m==12), m%12+1, 1)-dt.date(y, m, 1)).days:
        warn.append(f'{y}-{m}: {len(nums)} day numbers')
json.dump({'cells': dict(sorted(res.items())), 'warn': warn, 'pos': pos, 'scale_h': p.height, 'diag': diag}, open(out, 'w'), ensure_ascii=False, indent=0)
print('\n'.join(warn))
