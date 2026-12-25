"""柏崎市の収集カレンダー PDF (日本語版・英語版) の表を読む。

使い方: python extract.py <pdf>
出力 (JSON):
  header  表の上の文 (燃やすごみの曜日・年末年始)
  areas   表の下の「収集対象町内会」の欄
  labels  列番号 → 見出しの文字 (空白・改行を除く)
  months  12 行。label = 月の見出し、cells = 列番号 → その列に入る語の並び

列の境目は find_tables のセル (全列が揃っている行の値) で決め、各語は x の中央で列に割り当てる。
英語版の 4 月の行のように隣の列とセルが結合して見える行があるため、セルの文字ではなく語の位置で読む。
"""
import json
import sys
from collections import Counter

import pdfplumber


def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページが {len(pdf.pages)}')
    page = pdf.pages[0]
    tables = page.find_tables()
    if len(tables) != 1:
        raise SystemExit(f'{path}: 表が {len(tables)}')
    t = tables[0]
    text = t.extract()

    # 列の境目: 月の行のセル (結合されていないもの) の x0 / x1。
    # 月の行ごとに独立したセルの並びを作り、最も多い並びを採る。15 列でなければ止める。
    # (英語版の一部は見出しの細い枠のせいで find_tables の列が 16 になるので、列番号ではなく月の行の実セルで決める)
    seen = Counter()
    for ri, r in enumerate(t.rows):
        lab = ''.join((text[ri][0] or '').split())
        if lab.endswith('月') or lab[-3:] in ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'):
            seen[tuple((round(c[0], 1), round(c[2], 1)) for c in r.cells if c is not None)] += 1
    if not seen:
        raise SystemExit(f'{path}: 月の行が無い')
    bounds, n = seen.most_common(1)[0]
    if len(bounds) != 15 or n < 10:
        raise SystemExit(f'{path}: 月の行の列が {len(bounds)} ({n} 行)')

    def col_of(xc):
        for i, (x0, x1) in enumerate(bounds):
            if x0 <= xc < x1:
                return i
        return None

    words = page.extract_words(keep_blank_chars=False, use_text_flow=False)

    # 月の行: 先頭セルが月見出しの行 (日本語「…月」/ 英語の月名)
    months = []
    first_month_row = None
    for ri, r in enumerate(t.rows):
        label = (text[ri][0] or '').strip()
        flat = label.replace('\n', '').replace(' ', '')
        is_month = flat.endswith('月') or flat[-3:] in (
            'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
        if not is_month or not r.cells[0]:
            continue
        if first_month_row is None:
            first_month_row = ri
        top, bottom = r.cells[0][1], r.cells[0][3]
        cells = {}
        for w in words:
            yc = (w['top'] + w['bottom']) / 2
            if not (top <= yc < bottom):
                continue
            ci = col_of((w['x0'] + w['x1']) / 2)
            if ci is None:
                raise SystemExit(f'{path}: 表の外の語 {w["text"]} (月 {flat})')
            if ci == 0:
                continue
            cells.setdefault(ci, []).append(w['text'])
        months.append({'label': label, 'cells': cells})

    # 見出し: 月の行より上の行の、列ごとの文字
    labels = {}
    for ri in range(first_month_row or 0):
        for ci, v in enumerate(text[ri][:15]):
            if v:
                labels[ci] = labels.get(ci, '') + ''.join(v.split())

    header = text[0][1] or ''
    areas = ''
    for row in text:
        if row[0] and ''.join(row[0].split()) in ('収集対象町内会', 'CollectionArea'):
            areas = next(v for v in row[1:] if v)
    if not areas:
        raise SystemExit(f'{path}: 収集対象町内会の欄が無い')
    print(json.dumps({'header': header, 'areas': areas, 'labels': labels, 'months': months},
                     ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1])
