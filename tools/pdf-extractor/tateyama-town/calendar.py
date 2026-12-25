"""立山町: R8calender.pdf (町全体のカレンダー 2 ページ) と毎月収集の集落一覧 PDF のテキスト層を読む。

使い方: python3 -I calendar.py <R8calender.pdf> <集落一覧.pdf>  → JSON を標準出力へ

フォントが CID で pdftotext では読めないが、pdfplumber ならテキスト層が読める。
ここでは文字の位置だけを扱い、意味づけ (どの地区が何曜日か) は build.mjs / verify.mjs がする。

出力:
  pages[i].title     表題の行
  pages[i].header    見出しの表 (可燃 A/B 区域の地区の並び、プラ・紙容器の曜日別の地区、右端の案内)
  pages[i].cells     暦のマス: 日付の数字 (明朝体) ごとに、マスの中の文字
  villages           毎月収集の集落一覧 (地区 → 集落の並び) と、一覧の表題・日付・注意事項
"""
import json
import re
import sys

import pdfplumber


def lines_of(words, tol=4):
    """語を行にまとめる (top の差が tol 以内なら同じ行)。行の中は x の順に空白なしでつなぐ。"""
    ws = sorted(words, key=lambda w: (w['top'], w['x0']))
    rows = []
    for w in ws:
        if rows and abs(w['top'] - rows[-1][0]['top']) <= tol:
            rows[-1].append(w)
        else:
            rows.append([w])
    return [''.join(v['text'] for v in sorted(r, key=lambda v: v['x0'])) for r in rows]


def header(ws):
    box = lambda x0, x1, t0, t1: [w for w in ws if x0 <= w['x0'] and w['x1'] <= x1 and t0 <= w['top'] <= t1]
    out = {}
    # 可燃ごみの曜日 (A は左、B は右) と区域の地区の並び
    out['burn_days_A'] = ''.join(lines_of(box(140, 330, 125, 150)))
    out['burn_days_B'] = ''.join(lines_of(box(510, 700, 125, 150)))
    out['area_A'] = ''.join(lines_of(box(60, 400, 155, 225)))
    out['area_B'] = ''.join(lines_of(box(430, 765, 155, 225)))
    # プラ・紙容器: 曜日の見出しの列に、下の地区名を割り当てる
    heads = [w for w in box(760, 1040, 155, 175) if w['text'] in '月火水木金' and len(w['text']) == 1]
    if [w['text'] for w in sorted(heads, key=lambda w: w['x0'])] != list('月火水木金'):
        raise SystemExit('プラ・紙容器の曜日の見出しが読めない')
    cx = {w['text']: (w['x0'] + 26) for w in heads}  # 「月」と「曜日」を合わせた幅の中央あたり
    cols = {k: [] for k in '月火水木金'}
    for w in box(760, 1040, 185, 275):
        c = min(cx, key=lambda k: abs(cx[k] - (w['x0'] + w['x1']) / 2))
        cols[c].append(w)
    out['plastic'] = {k: lines_of(v) for k, v in cols.items()}
    out['plastic_title'] = ''.join(lines_of(box(760, 1040, 100, 150)))
    out['right'] = lines_of(box(1035, 1165, 100, 275))
    return out


def cells(page, pi):
    ws = page.extract_words(extra_attrs=['size', 'fontname'])
    nums = [w for w in ws if 'Mincho' in w['fontname'] and re.fullmatch(r'\d+', w['text'])]
    for w in nums:
        w['xc'] = (w['x0'] + w['x1']) / 2

    def panel(w):
        col = 0 if w['xc'] < 400 else (1 if w['xc'] < 790 else 2)
        row = 0 if w['top'] < 790 else 1
        return row * 3 + col

    panels = {}
    for w in nums:
        panels.setdefault(panel(w), []).append(w)
    out = []
    for k, lst in sorted(panels.items()):
        xs = sorted(set(round(w['xc']) for w in lst))
        cols = []
        for x in xs:
            if cols and x - cols[-1][-1] < 15:
                cols[-1].append(x)
            else:
                cols.append([x])
        cc = [sum(c) / len(c) for c in cols]
        if len(cc) != 7:
            raise SystemExit(f'page {pi} panel {k}: 暦の列が {len(cc)} 本')
        ys = sorted(set(round(w['top']) for w in lst))
        rows = []
        for y in ys:
            if rows and y - rows[-1][-1] < 8:
                rows[-1].append(y)
            else:
                rows.append([y])
        rr = [min(r) for r in rows]
        diffs = sorted(b - a for a, b in zip(rr, rr[1:]) if b - a > 40)
        rh = diffs[len(diffs) // 2]
        for w in lst:
            ci = min(range(7), key=lambda i: abs(cc[i] - w['xc']))
            x0 = (cc[ci - 1] + cc[ci]) / 2 if ci > 0 else cc[ci] - (cc[1] - cc[0]) / 2
            x1 = (cc[ci] + cc[ci + 1]) / 2 if ci < 6 else cc[ci] + (cc[6] - cc[5]) / 2
            y0 = w['top'] - 2
            # 下端は同じ列のすぐ下の日付 (「24/31」のように 2 日が 1 マスに入る行があるので、列を限る)。
            # 最下段は行の高さの中央値で切る
            below = [v['top'] for v in lst if v['top'] > w['top'] + 8 and abs(v['xc'] - w['xc']) < 15]
            y1 = (min(below) - 2) if below else w['top'] + rh - 2
            texts = [v for v in ws if v is not w and x0 <= (v['x0'] + v['x1']) / 2 < x1
                     and y0 <= (v['top'] + v['bottom']) / 2 < y1]
            texts.sort(key=lambda v: (round(v['top']), v['x0']))
            out.append(dict(page=pi, panel=k, col=ci, day=int(w['text']),
                            text=' '.join(v['text'] for v in texts)))
    return out


def villages(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'集落一覧が {len(pdf.pages)} ページ')
    page = pdf.pages[0]
    tables = page.extract_tables()
    if len(tables) != 1:
        raise SystemExit(f'集落一覧の表が {len(tables)} 個')
    t = tables[0]
    if t[1] != ['地区', '集落', '地区', '集落']:
        raise SystemExit(f'集落一覧の列見出しが違う: {t[1]}')
    groups = []  # [(地区, [集落...])] 掲載順。左の列を上から、続いて右の列
    notes = []
    for side in (0, 2):
        cur = None
        for row in t[2:]:
            chiku, name = row[side], row[side + 1]
            if chiku and chiku.startswith('※'):
                notes.append(chiku)
                cur = None
                continue
            if chiku:
                cur = [chiku.replace('\n', ''), []]
                groups.append(cur)
            if name:
                if cur is None:
                    raise SystemExit(f'集落 {name} の地区が無い')
                cur[1].append(name)
    text = page.extract_text()
    return dict(title=text.splitlines()[0], text=text, head=t[0][0], groups=groups, notes=notes)


def main():
    cal, lst = sys.argv[1], sys.argv[2]
    pdf = pdfplumber.open(cal)
    if len(pdf.pages) != 2:
        raise SystemExit(f'カレンダーが {len(pdf.pages)} ページ')
    pages = []
    for pi, p in enumerate(pdf.pages):
        ws = p.extract_words(extra_attrs=['size'])
        title = ''.join(w['text'] for w in ws if w['top'] < 50 and w['size'] >= 20)
        pages.append(dict(title=title, header=header(ws), cells=cells(p, pi)))
    json.dump(dict(pages=pages, villages=villages(lst)), sys.stdout, ensure_ascii=False)


main()
