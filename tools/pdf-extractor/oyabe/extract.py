# 小矢部市「令和8年度 ごみ収集カレンダー」PDF (1 ページ、A3) を読んで JSON を出す。
# 判断はしない。座標・色・文字をそのまま渡し、検査と組み立ては build.mjs がする。
#
# 出すもの:
#   months     … 12 か月のブロック。見出しの年 (令和N年) と月 (大きな数字)、
#                曜日の見出し (日〜土) の x、日付の数字 (と ＊) の位置・文字色、
#                その数字に重なる桃色の丸 (可燃ごみの収集日の印) の有無
#   circles    … 桃色の丸の総数と、どの日付にも重ならなかった丸の数
#   lines      … 本文の行 (表題・地区名・収集しない日・凡例など)。y でまとめた文字列
#   saturday   … 下の「不燃・資源・有害ごみの収集日」の表。列ごとに見出し・地区名の行・
#                日付の行 (セルごと、塗りの有無つき)・凡例
#
# 使い方: python -I extract.py <pdf>
import json, re, sys
import pdfplumber

MAGENTA = (0.894, 0.0, 0.497)   # 丸と見出しの色
SHADE = (0.986, 0.901, 0.939)   # 土曜日の表で塗ったセル


def close(a, b, tol=0.01):
    return a is not None and b is not None and len(a) == len(b) and all(abs(x - y) <= tol for x, y in zip(a, b))


def color(c):
    return [round(x, 3) for x in c] if c else None


def group_lines(chars, ytol=2.5):
    rows = []
    for ch in sorted(chars, key=lambda c: (round(c['top'], 1), c['x0'])):
        for r in rows:
            if abs(r['top'] - ch['top']) <= ytol:
                r['chars'].append(ch)
                break
        else:
            rows.append({'top': ch['top'], 'chars': [ch]})
    out = []
    for r in sorted(rows, key=lambda r: r['top']):
        cs = sorted(r['chars'], key=lambda c: c['x0'])
        out.append({'top': round(r['top'], 1), 'x0': round(cs[0]['x0'], 1), 'text': ''.join(c['text'] for c in cs)})
    return out


def main(path):
    page = pdfplumber.open(path).pages[0]
    chars = page.chars

    # ── 月のブロック ──
    # 月の数字は 27.3pt。同じ行で隣り合う数字 (10・11・12) をつなぐ
    big = sorted([c for c in chars if abs(c['size'] - 27.3) < 0.2], key=lambda c: (round(c['top']), c['x0']))
    heads = []
    for c in big:
        if not c['text'].isdigit():
            raise SystemExit(f'月の見出しに数字以外: {c["text"]!r}')
        if heads and abs(heads[-1]['top'] - c['top']) < 1 and c['x0'] - heads[-1]['x1'] < 6:
            heads[-1]['text'] += c['text']
            heads[-1]['x1'] = c['x1']
        else:
            heads.append({'text': c['text'], 'x0': c['x0'], 'x1': c['x1'], 'top': c['top']})
    # 年: 「令和N年」(13pt) のうち、月の数字と同じ行・同じ列のもの
    words = page.extract_words(extra_attrs=['size', 'non_stroking_color'])
    years = [w for w in words if re.fullmatch(r'令和\d+年', w['text']) and abs(w['size'] - 13) < 0.2]
    # 曜日の見出し
    dow_words = [w for w in words if w['text'] in list('日月火水木金土') and abs(w['size'] - 13) < 0.2]
    # 日付の数字と ＊ (15pt)
    day_chars = [c for c in chars if abs(c['size'] - 15) < 0.2 and (c['text'].isdigit() or c['text'] == '＊')]
    circles = [c for c in page.curves if c.get('fill') and close(c.get('non_stroking_color'), MAGENTA)
               and abs((c['x1'] - c['x0']) - 21.5) < 0.5 and abs((c['bottom'] - c['top']) - 19.5) < 0.5]

    months = []
    for h in heads:
        cx = (h['x0'] + h['x1']) / 2
        ys = [y for y in years if abs(y['top'] - h['top']) < 15 and abs((y['x0'] + y['x1']) / 2 - cx) < 90]
        if len(ys) != 1:
            raise SystemExit(f'月 {h["text"]} の年が 1 つに決まらない: {[y["text"] for y in ys]}')
        # ブロックの範囲: 見出しから下、次の行の見出しの手前まで。列は見出しの中心 ±90pt
        below = [x['top'] for x in heads if x['top'] > h['top'] + 50]
        bottom = min(below) if below else 770
        dws = sorted([w for w in dow_words if h['top'] + 15 < w['top'] < h['top'] + 50 and abs((w['x0'] + w['x1']) / 2 - cx) < 90],
                     key=lambda w: w['x0'])
        if ''.join(w['text'] for w in dws) != '日月火水木金土':
            raise SystemExit(f'月 {h["text"]} の曜日の見出しが読めない: {"".join(w["text"] for w in dws)}')
        dow_x = [round((w['x0'] + w['x1']) / 2, 1) for w in dws]
        top = dws[0]['bottom']
        cs = [c for c in day_chars if top < c['top'] < bottom and dow_x[0] - 14 < (c['x0'] + c['x1']) / 2 < dow_x[6] + 14]
        # 数字を語にまとめる (同じ行で隙間 < 2pt)
        cs.sort(key=lambda c: (round(c['top']), c['x0']))
        toks = []
        for c in cs:
            if toks and abs(toks[-1]['top'] - c['top']) < 1 and c['x0'] - toks[-1]['x1'] < 2 \
                    and c['text'].isdigit() and toks[-1]['text'].isdigit():
                toks[-1]['text'] += c['text']
                toks[-1]['x1'] = c['x1']
                toks[-1]['bottom'] = max(toks[-1]['bottom'], c['bottom'])
            else:
                toks.append({'text': c['text'], 'x0': c['x0'], 'x1': c['x1'], 'top': c['top'], 'bottom': c['bottom'],
                             'color': color(c['non_stroking_color'])})
        days = []
        for t in toks:
            mx, my = (t['x0'] + t['x1']) / 2, (t['top'] + t['bottom']) / 2
            col = min(range(7), key=lambda i: abs(dow_x[i] - mx))
            hit = [k for k, ci in enumerate(circles) if ci['x0'] <= mx <= ci['x1'] and ci['top'] <= my <= ci['bottom']]
            days.append({'text': t['text'], 'col': col, 'dx': round(mx - dow_x[col], 1), 'top': round(t['top'], 1),
                         'color': t['color'], 'circle': hit})
        months.append({'year': ys[0]['text'], 'month': h['text'], 'dow': dow_x, 'days': days})

    used = sorted({k for m in months for d in m['days'] for k in d['circle']})

    # ── 本文の行 (日付の数字・土曜日の表を除く) ──
    sat_top = min(c['top'] for c in chars if c['text'] == '第' and abs(c['size'] - 18) < 0.2)
    body = [c for c in chars if c not in day_chars and abs(c['size'] - 27.3) >= 0.2 and c['text'].strip()
            and c['text'] != '＊' and (c['top'] < sat_top - 30 or c['top'] > 1050) and 30 < c['x0'] < 800]
    lines = group_lines(body)
    # 右上の「◯・◯曜日に収集する地区」の枠 (16pt)
    districts = group_lines([c for c in chars if 600 < c['x0'] < 800 and c['top'] < 165 and abs(c['size'] - 16) < 0.2])
    # 「収集しない日」の行 (数字 22pt と文字 15.4pt が混ざるので縦の許容を広げる)
    nc_top = [c['top'] for c in chars if c['text'] == '収' and abs(c['size'] - 18) < 0.2 and 700 < c['top'] < 800]
    if len(nc_top) != 1:
        raise SystemExit('「収集しない日」の見出しが 1 つに決まらない')
    nocollect = ''.join(c['text'] for c in sorted([c for c in chars if abs(c['top'] - nc_top[0]) < 8 and c['x0'] < 800 and c['text'].strip()],
                                                  key=lambda c: c['x0']))

    # ── 土曜日の表 ──
    # 塗ったセル (59×20pt)。火・金の PDF はページ全体の背景にも同じ色の矩形があるので大きさで絞る
    shaded = [r for r in page.rects if r.get('fill') and close(r.get('non_stroking_color'), SHADE)
              and abs((r['x1'] - r['x0']) - 59.2) < 1 and abs((r['bottom'] - r['top']) - 19.8) < 1]
    heads2 = sorted([c for c in chars if c['text'] == '第' and abs(c['size'] - 18) < 0.2], key=lambda c: c['x0'])
    saturday = []
    for i, hc in enumerate(heads2):
        x0 = hc['x0'] - 20
        x1 = heads2[i + 1]['x0'] - 20 if i + 1 < len(heads2) else 800
        col = [c for c in chars if x0 <= c['x0'] < x1 and sat_top - 5 < c['top'] < 1055 and c['text'].strip()]
        head = group_lines([c for c in col if c['top'] < sat_top + 15])
        names = group_lines([c for c in col if sat_top + 15 < c['top'] < 955 and abs(c['size'] - 16) < 0.2])
        # 日付のセル: 13pt の数字 + 9.1pt の「月」「日」。行ごとに「N月N日」を切り出す
        cells = []
        date_chars = sorted([c for c in col if 955 < c['top'] < 1035], key=lambda c: (round(c['top'] / 5), c['x0']))
        rows = {}
        for c in date_chars:
            rows.setdefault(round(c['top'] / 5), []).append(c)
        for key in sorted(rows):
            rc = sorted(rows[key], key=lambda c: c['x0'])
            text = ''.join(c['text'] for c in rc)
            ms = list(re.finditer(r'(\d+)月(\d+)日', text))
            if ''.join(m.group(0) for m in ms) != text:
                raise SystemExit(f'土曜日の表の行が読めない: {text!r}')
            # 各セルの x 範囲を文字から取り、塗ったセルに入るかを見る
            pos = 0
            for m in ms:
                seg = rc[pos:pos + len(m.group(0))]
                pos += len(m.group(0))
                mx = (seg[0]['x0'] + seg[-1]['x1']) / 2
                my = (seg[0]['top'] + seg[0]['bottom']) / 2
                sh = any(r['x0'] <= mx <= r['x1'] and r['top'] <= my <= r['bottom'] for r in shaded)
                cells.append({'month': int(m.group(1)), 'day': int(m.group(2)), 'shaded': sh})
        legend = group_lines([c for c in col if 1035 < c['top'] < 1055])
        saturday.append({'head': ''.join(l['text'] for l in head), 'names': [l['text'] for l in names],
                         'cells': cells, 'legend': ''.join(l['text'] for l in legend)})

    return {'months': months, 'circles': {'total': len(circles), 'unused': len(circles) - len(used)},
            'shaded': len(shaded), 'districts': [l['text'] for l in districts], 'nocollect': nocollect,
            'lines': [l['text'] for l in lines], 'saturday': saturday}


if __name__ == '__main__':
    out = {p: main(p) for p in sys.argv[1:]}
    json.dump(out, sys.stdout, ensure_ascii=False)
