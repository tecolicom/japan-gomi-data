# 住所と地区名の対照表 (002798.pdf、1 ページ横) → JSON [{yomi, name, ku}]
# 4 つの列群 (読み方・住所・校区)。見出しの位置で列の境界を決める。索引の 1 文字 (あ・か・…) は列の間の余白にある
import sys, json, re
import pdfplumber

def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1: raise SystemExit(f'ページ数 {len(pdf.pages)}')
    ws = pdf.pages[0].extract_words(extra_attrs=['size'])
    head = [w for w in ws if w['text'] in ('読み方', '住所') and w['top'] < 80]
    yx = sorted(w['x0'] for w in head if w['text'] == '読み方')
    nx = sorted(w['x0'] for w in head if w['text'] == '住所')
    kx = sorted(w['x0'] for w in ws if w['text'] == '校' and w['top'] < 80)
    if not (len(yx) == len(nx) == len(kx) == 4): raise SystemExit('見出しが 4 組でない')
    body = [w for w in ws if w['top'] > 78]
    rows = {}
    for w in body: rows.setdefault(round(w['top']), []).append(w)
    out = []
    for top in sorted(rows):
        for g in range(4):
            # 組の境界は前の組の校区の列 (2 文字) の右
            ylo = kx[g - 1] + 40 if g else 0; nlo = nx[g] - 25; klo = kx[g] - 3
            hi = kx[g] + 40
            yo = [w for w in rows[top] if ylo <= w['x0'] < nlo]
            nm = [w for w in rows[top] if nlo <= w['x0'] < klo]
            ku = [w for w in rows[top] if klo <= w['x0'] < hi]
            # 索引の 1 文字は読み方の列より左 (余白) にあることがある
            yo = [w for w in yo if not (len(w['text']) == 1 and re.fullmatch(r'[ぁ-ん]', w['text']))]
            if not (yo or nm or ku): continue
            if not (len(yo) == 1 and len(nm) == 1 and ku):
                raise SystemExit(f'行 {top} 組 {g}: 読み {[w["text"] for w in yo]} 住所 {[w["text"] for w in nm]} 校区 {[w["text"] for w in ku]}')
            out.append({'yomi': yo[0]['text'], 'name': nm[0]['text'], 'ku': ''.join(w['text'] for w in sorted(ku, key=lambda w: w['x0'])), 'group': g, 'top': top})
    out.sort(key=lambda r: (r['group'], r['top']))
    return [{k: r[k] for k in ('yomi', 'name', 'ku')} for r in out]

if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
