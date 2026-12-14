# 002798.pdf (住所と地区名の対照表、2011) を読み、{住所: {yomi, ku}} を作る
# 行ごとに語を x 順に並べ、「読み(ひらがな) 住所 校区(漢字の断片)」の繰り返しとして読む
import sys, json, pdfplumber, re
p = pdfplumber.open(sys.argv[1]).pages[0]
ws = [w for w in p.extract_words() if w['text'] not in ('読み方', '住所', '校', '区')]
ws = [w for w in ws if not (len(w['text']) == 1 and re.fullmatch(r'[ぁ-ん]', w['text']))]  # 索引の頭文字
ws.sort(key=lambda w: w['top'])
rows = []
for w in ws:
    if rows and abs(rows[-1][0]['top'] - w['top']) < 3: rows[-1].append(w)
    else: rows.append([w])
out = {}; bad = []
H = lambda s: re.fullmatch(r'[ぁ-んー]+', s)
for r in rows:
    t = [w['text'] for w in sorted(r, key=lambda w: w['x0'])]
    i = 0
    while i < len(t):
        if not H(t[i]) or i + 2 >= len(t) + 0 and i + 1 >= len(t): bad.append(t); break
        yomi, addr = t[i], t[i + 1]; j = i + 2; ku = ''
        while j < len(t) and not H(t[j]): ku += t[j]; j += 1
        out[addr] = {'yomi': yomi, 'ku': ku}; i = j
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
from collections import Counter
print(len(out), 'bad', bad); print(Counter(v['ku'] for v in out.values()))
