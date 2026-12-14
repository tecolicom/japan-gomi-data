# pdfium の文字の枠から語を作る (朝日町の parse_cal.py と同じやり方)
import pypdfium2
def words(pdf, gap=.35):
    doc = pypdfium2.PdfDocument(pdf); pg = doc[0]
    H = pg.get_height(); tp = pg.get_textpage()
    ws, cur = [], None
    for i in range(tp.count_chars()):
        t = tp.get_text_range(i, 1)
        l, b, r, tt = tp.get_charbox(i, loose=True)
        top, bot, sz = H-tt, H-b, round(tt-b, 1)
        if t.strip() == '':
            cur = None; continue
        if cur and abs(cur['size']-sz) < .3 and abs(cur['top']-top) < 2 and -1 < l-cur['x1'] < sz*gap:
            cur['text'] += t; cur['x1'] = r; continue
        cur = {'text': t, 'x0': l, 'x1': r, 'top': top, 'bottom': bot, 'size': sz}; ws.append(cur)
    return pg, ws
