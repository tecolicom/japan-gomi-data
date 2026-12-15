#!/usr/bin/env python3
"""内子町 令和8年ごみ収集日程表 PDF 5 本の表を 2 通りに読む (PR の書き起こしは見ない)。

  (1) pdfplumber の find_tables() でマスの文字
  (2) pypdfium2 (別エンジン) で同じマスの矩形内の文字
食い違いがあれば throw。資源の表の日付は文字色 (赤 = ※ でずらした日) も取る。
使い方: python3 -I parse_tables.py <research dir> out.json
"""
import sys, json, re, unicodedata
import pdfplumber
import pypdfium2 as pdfium

NAMES = ['uchiko', 'uchikohigashi', 'oze', 'ikazaki', 'oda']
KINDS = ['古紙', '空き缶', '空きびん、ペットボトル白色トレイ、布・古着', '燃えないごみ']

def nz(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', s or ''))

def main(rdir, out):
    res = {}
    ncell = 0
    for n in NAMES:
        path = f'{rdir}/{n}.pdf'
        pdf = pdfplumber.open(path)
        assert len(pdf.pages) == 1, n
        page = pdf.pages[0]
        doc = pdfium.PdfDocument(path)
        tp = doc[0].get_textpage()
        H = page.height
        title = nz(page.extract_text().split('\n')[0])
        assert '令和8年1月~12月' in title, title
        words = page.extract_words(keep_blank_chars=False)
        lines = page.extract_text_lines()
        weekly, resource = [], []
        section = None
        for t in sorted(page.find_tables(), key=lambda t: t.bbox[1]):
            rows = t.extract()
            head = [nz(c) for c in rows[0]]
            # (2) 別エンジンで同じマスを読む
            for ri, row in enumerate(t.rows):
                for ci, cell in enumerate(row.cells):
                    if cell is None:
                        continue
                    x0, top, x1, bot = cell
                    s2 = tp.get_text_bounded(left=x0 + 1, bottom=H - bot + 1, right=x1 - 1, top=H - top - 1)
                    s1 = rows[ri][ci]
                    if head and head[0] == 'ごみの種類' or head[-1] == '収集しない日':
                        a, b = nz(s1), nz(s2)
                        if sorted(a) != sorted(b):
                            raise SystemExit(f'{n}: エンジン間の食い違い {a!r} / {b!r}')
                        ncell += 1
            if head[-1] == '収集しない日':
                # 直前の見出し (■ 生ごみ / ■ 燃えるごみ)
                above = [l for l in lines if l['bottom'] <= t.bbox[1] + 2 and nz(l['text']).startswith('■')]
                sec = nz(above[-1]['text']).lstrip('■')
                sec = '生ごみ' if sec.startswith('生ごみ') else '燃えるごみ' if sec.startswith('燃えるごみ') else None
                assert sec, above[-1]
                for r in rows[1:]:
                    r = [c or '' for c in r]
                    weekly.append({'section': sec, 'area': r[-3].split('\n'), 'kubun': nz(r[0]) if len(r) == 4 else None,
                                   'weekdays': nz(r[-2]), 'skip': nz(r[-1])})
            elif head[0] == 'ごみの種類':
                assert [h for h in head if h][2:] == [f'{m}月' for m in range(1, 13)], head
                # 表のすぐ上の行 (対象地区と ※ の注記)。前の表との間にある行すべて
                prev_bottom = max([tt.bbox[3] for tt in page.find_tables() if tt.bbox[3] < t.bbox[1]] or [0])
                label = [l['text'] for l in lines if prev_bottom - 1 < l['top'] and l['bottom'] < t.bbox[1] + 1
                         and not nz(l['text']).startswith('■')]
                tab = {'label': label, 'rows': {}, 'red': [], 'kome': []}
                assert len(rows) == 5
                for ri, r in enumerate(rows[1:], start=1):
                    kind = nz(r[1] if r[1] else r[0])
                    kind = kind.replace('資源ごみ', '')
                    assert kind == KINDS[ri - 1], kind
                    wd = nz(r[2])
                    m = re.fullmatch(r'第(\d)([月火水木金土日])曜日', wd)
                    assert m, wd
                    days = []
                    for mi, c in enumerate(r[3:], start=1):
                        c2 = nz(c)
                        mm = re.fullmatch(r'(※?)(\d{1,2})', c2)
                        if not mm:
                            raise SystemExit(f'{n}: 読めないマス {c!r}')
                        days.append(int(mm.group(2)))
                        if mm.group(1):
                            tab['kome'].append([kind, mi, int(mm.group(2))])
                        # 文字色: マス内の数字の non_stroking_color
                        x0, top, x1, bot = t.rows[ri].cells[2 + mi]
                        cols = {tuple(ch['non_stroking_color']) for ch in page.chars
                                if ch['text'].isdigit() and x0 <= (ch['x0'] + ch['x1']) / 2 <= x1
                                and top <= (ch['top'] + ch['bottom']) / 2 <= bot}
                        assert len(cols) == 1, (n, kind, mi, cols)
                        col = cols.pop()
                        black = col in [(0.0,), (0,), (0.0, 0.0, 0.0, 1.0), (0, 0, 0, 1), (0.0, 0.0, 0.0)]
                        if not black:
                            tab['red'].append([kind, mi, int(mm.group(2)), list(col)])
                    tab['rows'][kind] = {'nth': int(m.group(1)), 'wd': m.group(2), 'days': days}
                resource.append(tab)
        res[n] = {'title': title, 'weekly': weekly, 'resource': resource}
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print('マス', ncell, '個: pdfplumber と pdfium の読みは一致')
    for n in NAMES:
        print(n, 'weekly', len(res[n]['weekly']), 'resource', len(res[n]['resource']))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
