#!/usr/bin/env python3 -I
"""五島市 令和8年度ごみカレンダー PDF (地区別 15 本) を PR の書き起こしを見ずに読む。

  python3 -I parse_cal.py <research dir> <out.json>

1 本 = 2 ページ (4〜9月 / 10〜3月)、1 ページに 6 か月の枠 (312.5×226.8pt、7 列 × 5 段)。
読み方は 2 通りで、両方を日付ごとに出す:
  text  : マスの中の小さい文字 (札。上段と下段)
  color : マスの塗り (rect の CMYK)。色→種別は同じページの凡例の箱 (129×25.5pt) から引く
日付は 24.5pt の数字。列の曜日と暦の曜日が合うこと、365 日そろうことを assert する。
「24/31」「1/8」のように 1 マスに 2 日入るマスは split として記録する (札・塗りがあれば別途目視)。
"""
import sys, os, json, re, datetime, collections
import pdfplumber

LEGEND_NAMES = ['燃やすごみ', '燃やせないごみ', '有害ごみ', '粗大ごみ',
                '資源ごみ1', '資源ごみ2', '資源ごみ3', '資源ごみ4']


def key(c):
    return tuple(round(x, 2) for x in c) if isinstance(c, (tuple, list)) else c


def inside(x, y, r, pad=0.5):
    return r['x0'] - pad <= x <= r['x1'] + pad and r['top'] - pad <= y <= r['bottom'] + pad


def legend(page):
    """凡例: 塗りの箱 (129×25.5) とその中の文字から 色→種別名。"""
    # 同じ位置に箱が重ねてある PDF (半泊ほか: 元の色の上に桃色) は、後から描かれた方 = 見えている色を取る
    top = {}
    for r in page.rects:
        if abs(r['width'] - 129.0) < 1 and abs(r['height'] - 25.5) < 1 and r['fill']:
            top[(round(r['x0']), round(r['top']))] = r
    out = {}
    for r in top.values():
        chars = [c for c in page.chars
                 if inside((c['x0'] + c['x1']) / 2, (c['top'] + c['bottom']) / 2, r) and c['size'] > 12]
        chars.sort(key=lambda c: c['x0'])
        seen = set(); name = ''   # 重ね打ちの文字は 1 つに数える
        for c in chars:
            p = (round(c['x0']), c['text'])
            if p not in seen and c['text'].strip():
                seen.add(p); name += c['text']
        assert name in LEGEND_NAMES, name
        out.setdefault(key(r['non_stroking_color']), set()).add(name)
    assert sorted(n for v in out.values() for n in v) == sorted(LEGEND_NAMES), out
    # 凡例の箱が複数同じ色の PDF (品目を分けない地区) は 1 色 = 「全種別(n)」
    return {k: (next(iter(v)) if len(v) == 1 else '全種別(%d)' % len(v)) for k, v in out.items()}


def parse_page(page, year_of, leg):
    res = {}
    splits = []
    frames = [r for r in page.rects if abs(r['width'] - 312.5) < 1 and abs(r['height'] - 226.8) < 1]
    assert len(frames) == 6, len(frames)
    big = [c for c in page.chars if c['size'] > 60]          # 月の大きな数字
    digits = [c for c in page.chars if 24 < c['size'] < 25]   # 日付
    small = [c for c in page.chars if c['size'] < 12]
    # マスの塗り: 幅 44.6pt (半分に割ったマスは 22.3pt)。高さは 42.5 (1 色)・21.3 (上下 2 色)。
    # 見出しの日曜 (赤)・土曜 (水色) の帯 (高さ 14.2) だけが凡例に無い色で、それ以外の色があれば止める
    HEAD = {(0.0, 1.0, 1.0, 0.0), (1.0, 0.0, 0.0, 0.0)}
    cand = [r for r in page.rects if r['fill'] and (abs(r['width'] - 44.6) < 1 or abs(r['width'] - 22.3) < 1)
            and any(inside((r['x0'] + r['x1']) / 2, (r['top'] + r['bottom']) / 2, f) for f in frames)]
    fills = [r for r in cand if key(r['non_stroking_color']) in leg]
    other = [r for r in cand if key(r['non_stroking_color']) not in leg
             and not (key(r['non_stroking_color']) in HEAD and abs(r['height'] - 14.2) < 0.5)]
    assert not other, [(r['x0'], r['top'], r['height'], r['non_stroking_color']) for r in other]
    used_digits = used_fills = 0
    for f in frames:
        # 月: 枠の左にある大きな数字
        mch = [c for c in big if f['x0'] - 60 < c['x0'] < f['x0'] and f['top'] - 20 < c['top'] < f['bottom']]
        mch.sort(key=lambda c: c['x0'])
        month = int(''.join(c['text'] for c in mch))
        year = year_of(month)
        cw = f['width'] / 7
        head = f['height'] - 5 * 42.52
        assert 13 < head < 15.5, head
        cells = collections.defaultdict(lambda: {'d': [], 't': [], 'c': []})
        for c in digits:
            x, y = (c['x0'] + c['x1']) / 2, (c['top'] + c['bottom']) / 2
            if inside(x, y, f):
                col = int((x - f['x0']) // cw); row = int((y - f['top'] - head) // 42.52)
                cells[(row, col)]['d'].append(c); used_digits += 1
        for c in small:
            x, y = (c['x0'] + c['x1']) / 2, (c['top'] + c['bottom']) / 2
            if inside(x, y, f, 0) and y > f['top'] + head:
                col = int((x - f['x0']) // cw); row = int((y - f['top'] - head) // 42.52)
                cells[(row, col)]['t'].append(c)
        for r in fills:
            x, y = (r['x0'] + r['x1']) / 2, (r['top'] + r['bottom']) / 2
            if inside(x, y, f):
                col = int((x - f['x0']) // cw); row = int((y - f['top'] - head) // 42.52)
                cells[(row, col)]['c'].append(leg[key(r['non_stroking_color'])]); used_fills += 1
        for (row, col), cell in sorted(cells.items()):
            ds = sorted(cell['d'], key=lambda c: c['x0'])
            dtext = ''.join(c['text'] for c in ds)
            # 札: 上下で行に分ける
            lines = collections.defaultdict(list)
            for c in cell['t']:
                lines[round(c['top'] / 4)].append(c)
            labels = []
            for _, cs in sorted(lines.items()):
                cs.sort(key=lambda c: c['x0'])
                labels.append(''.join(c['text'] for c in cs).strip())
            labels = [l for l in labels if l]
            assert dtext, (month, row, col, labels, cell['c'])
            days = [int(x) for x in dtext.split('/')]
            if len(days) > 1:
                splits.append({'month': month, 'cell': dtext, 'col': col, 'labels': labels, 'colors': cell['c']})
            for i, d in enumerate(days):
                dt = datetime.date(year, month, d)
                assert (dt.weekday() + 1) % 7 == col, (dt, col)   # 列 0 = 日曜
                assert dt.isoformat() not in res
                # 2 日入りマスの札・塗りは両日に付けておき、split で報告して目視する
                res[dt.isoformat()] = {'text': labels, 'color': sorted(set(cell['c'])), 'nfill': len(cell['c'])}
    assert used_digits == len(digits), (used_digits, len(digits))
    assert used_fills == len(fills), (used_fills, len(fills))
    return res, splits


def main():
    rdir, out = sys.argv[1], sys.argv[2]
    allres = {}
    for fn in sorted(os.listdir(rdir)):
        if not fn.endswith('.pdf'):
            continue
        pdf = pdfplumber.open(os.path.join(rdir, fn))
        assert len(pdf.pages) == 2
        title = None
        cal = {}; splits = []; notes = []
        for pi, page in enumerate(pdf.pages):
            leg = legend(page)
            words = page.extract_words(extra_attrs=['size'])
            t = [w['text'] for w in words if w['top'] < 40 and w['x0'] < 560]
            tt = ' '.join(t)
            assert title in (None, tt), (title, tt)
            title = tt
            r, s = parse_page(page, (lambda m: 2026 if m >= 4 else 2027), leg)
            assert not (set(r) & set(cal))
            cal.update(r); splits += s
            # 枠の外の注記 (赤帯の白文字など): 凡例より上で、マスの外にある 7〜10pt の行
            for line in page.extract_text_lines():
                if '※' in line['text'] or '12/31' in line['text'] or '収集' in line['text']:
                    notes.append(f"p{pi+1}: {line['text']}")
        d0 = datetime.date(2026, 4, 1)
        want = {(d0 + datetime.timedelta(i)).isoformat() for i in range(365)}
        assert set(cal) == want, (fn, sorted(want - set(cal)), sorted(set(cal) - want))
        allres[fn] = {'title': title, 'cal': dict(sorted(cal.items())), 'splits': splits, 'notes': notes}
        print(fn, title, 'days', len(cal), 'splits', [(s['month'], s['cell'], s['labels'], s['colors']) for s in splits])
    json.dump(allres, open(out, 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
