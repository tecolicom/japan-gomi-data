#!/usr/bin/env python3
"""外国語版 PDF (Excel 出力・テキスト層あり) の月×行の数字を読む。
月見出しの x 中心に最も近い列へ数字を割り当てる。数字が 1 つ以上ある y を行とする。
使い方: textlayer.py <pdf>  -> JSON {rows:[{top, label, cells[12]}]}
"""
import sys, json, re, pdfplumber
p = pdfplumber.open(sys.argv[1]).pages[0]
ws = p.extract_words(keep_blank_chars=False)
MON = [['Apr', '４月', 'Abril'], ['May', '５月', 'Maio'], ['Jun', '６月', 'Junho'], ['Jul', '７月', 'Julho'],
       ['Aug', '８月', 'Agosto'], ['Sep', '９月', 'Setembro'], ['Oct', '１０月', 'Outubro'], ['Nov', '１１月', 'Novembro'],
       ['Dec', '１２月', 'Dezembro'], ['Jan', '１月', 'Janeiro'], ['Feb', '２月', 'Fevereiro'], ['Mar', '３月', 'Março']]
hdr = [w for w in ws if w['top'] < 130]
cx = []; htop = []
for names in MON:
    c = [w for w in hdr if any(w['text'].rstrip('.') == n for n in names)]
    assert c, names
    w = min(c, key=lambda w: w['top']); cx.append((w['x0'] + w['x1']) / 2); htop.append(w['bottom'])
pitch = (cx[-1] - cx[0]) / 11
nums = [w for w in ws if re.fullmatch(r'\d{1,2}', w['text']) and w['top'] > max(htop) + 2 and cx[0] - pitch/2 < (w['x0']+w['x1'])/2 < cx[-1] + pitch/2]
nums.sort(key=lambda w: w['top'])
rows = []
for w in nums:
    if rows and abs(w['top'] - rows[-1]['top']) < 3: rows[-1]['w'].append(w)
    else: rows.append({'top': w['top'], 'w': [w]})
out = []
for r in rows:
    cells = [None] * 12
    for w in r['w']:
        m = min(range(12), key=lambda i: abs(cx[i] - (w['x0'] + w['x1']) / 2))
        assert cells[m] is None, (r['top'], w['text'])
        cells[m] = int(w['text'])
    lab = ' '.join(x['text'] for x in ws if abs(x['top'] - r['top']) < 4 and x['x1'] < cx[0] - pitch/2)
    out.append({'top': round(r['top'], 1), 'label': lab, 'cells': cells})
json.dump({'pdf': sys.argv[1].split('/')[-1], 'rows': out}, sys.stdout, ensure_ascii=False)
