"""佐渡市のごみ収集カレンダー PDF (地区ごと 1 枚) を読む。

使い方: python extract.py <pdf>
出力 (JSON):
  head    表題まわりの語 (地区名・地区の範囲・◆の注意書き)。上から順に行ごとに連結
  legend  凡例 (品目ごとの規則の欄)。[{label: 帯の品目名, text: その下の文}]
  months  12 か月。cells = [{dates: [日...], col: 曜日 (0=日), text: マスの品目の文字 (改行・空白なし)}]
  notes   月のブロックの中の「※」で始まる注記 (どのマスの近くにあるか)
  foot    月のブロックより下の語 (古紙回収指定場所・取扱店など)

月のブロックは「N月」の見出し (28pt の数字) で見つけ、曜日の見出し (日〜土) の x で列を、
日の数字 (15.6pt) の y で行を決める。品目の語は x の中央が最も近い列、y がその行の範囲に入るマスに割り当てる。
1 つのマスに日が 2 つある (「24/31」のように斜線で分けたマス) ときは dates が 2 つになる。
前後の月の日 (灰色の小さい「12/27」「1/1」など) は日として数えない。
"""
import json
import re
import sys

import pdfplumber

DAY_SIZE = 15.6
MONTH_SIZE = 28.0
DOW = '日月火水木金土'
LEGEND_LABELS = ('燃やすごみ', '燃やさないごみ', '発火性危険ごみ', '粗大ごみ', '空缶', 'ペットボトル', '廃プラスチック',
                 '古紙回収', '廃乾電池', '使用済')
PALE = {(0.625, 0.626, 0.628), (0.945, 0.619, 0.753)}


def near(a, b, tol=0.15):
    return abs(a - b) <= tol


def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページが {len(pdf.pages)}')
    # 同じ位置に同じ字が重ねて置かれていることがある (色違いの重ね刷り。両津A地区の 4/28 など)。1 つにまとめる
    page = pdf.pages[0].dedupe_chars(tolerance=1)
    words = page.extract_words(keep_blank_chars=False, use_text_flow=False, extra_attrs=['size', 'non_stroking_color'])
    for w in words:
        w['xc'] = (w['x0'] + w['x1']) / 2
        w['yc'] = (w['top'] + w['bottom']) / 2

    # 月の見出し: 28pt の数字 (全角も) と、その右の「月」
    z2h = str.maketrans('０１２３４５６７８９', '0123456789')
    heads = [w for w in words if near(w['size'], MONTH_SIZE) and re.fullmatch(r'[0-9０-９]{1,2}', w['text'])]
    if len(heads) != 12:
        raise SystemExit(f'{path}: 月の見出しが {len(heads)}')
    heads.sort(key=lambda w: (round(w['top'] / 50), w['x0']))
    blocks = []
    for h in heads:
        month = int(h['text'].translate(z2h))
        # 同じ段のブロックの左端 = 見出しの x0 付近、右端 = 次のブロックの左端 (無ければページ端)
        blocks.append({'month': month, 'x0': h['x0'] - 15, 'top': h['top']})
    for b in blocks:
        same_row = sorted([o for o in blocks if abs(o['top'] - b['top']) < 20], key=lambda o: o['x0'])
        i = same_row.index(b)
        b['x1'] = same_row[i + 1]['x0'] if i + 1 < len(same_row) else page.width
        lower = sorted([o['top'] for o in blocks if o['top'] > b['top'] + 20])
        b['bottom'] = lower[0] if lower else None
    # 最下段のブロックの下端: 段の間隔と同じだけ下 (その下の欄外の連絡先などを拾わない)
    tops = sorted(set(round(b['top']) for b in blocks))
    gap = min(t2 - t1 for t1, t2 in zip(tops, tops[1:]) if t2 - t1 > 20)
    for b in blocks:
        if b['bottom'] is None:
            b['bottom'] = b['top'] + gap

    used = set()
    months = []
    notes = []
    for b in blocks:
        inb = [w for w in words if b['x0'] <= w['xc'] < b['x1'] and w['top'] > b['top'] + 10
               and w['top'] < b['bottom'] - 5]
        # 曜日の見出し (17pt の 日〜土 が 1 行にそろう)
        dows = [w for w in inb if w['text'] in DOW and near(w['size'], 17.0)]
        hdr_top = min(w['top'] for w in dows) if dows else None
        dows = [w for w in dows if abs(w['top'] - hdr_top) < 3]
        dows.sort(key=lambda w: w['x0'])
        if ''.join(w['text'] for w in dows) != DOW:
            raise SystemExit(f'{path} {b["month"]}月: 曜日の見出しが「{"".join(w["text"] for w in dows)}」')
        colx = [w['xc'] for w in dows]
        pitch = (colx[-1] - colx[0]) / 6
        for w in dows:
            used.add(id(w))

        def col_of(xc):
            i = min(range(7), key=lambda k: abs(colx[k] - xc))
            if abs(colx[i] - xc) > pitch * 0.6:
                return None
            return i

        # 前後の月の日 (淡い灰色・淡い桃色の「12/27」「1/1」など) は日として数えず、捨てる
        for w in inb:
            if tuple(w['non_stroking_color'] or ()) in PALE and re.fullmatch(r'[0-9/]+', w['text']):
                used.add(id(w))
        # 日の数字: 通常は 15.6pt。品目の入った斜線マス (8 月の 24/31 など) は 14pt や 11pt になる
        days = [w for w in inb if id(w) not in used and w['size'] > 10.5 and re.fullmatch(r'\d{1,2}', w['text'])
                and w['top'] > hdr_top + 5]
        # 同じ位置に同じ数字が 2 回重ねて置かれていることがある (色違いの重ね刷り)。1 つにまとめる
        uniq = []
        for w in sorted(days, key=lambda w: (w['top'], w['x0'])):
            if any(u['text'] == w['text'] and abs(u['x0'] - w['x0']) < 2 and abs(u['top'] - w['top']) < 2 for u in uniq):
                used.add(id(w))
                continue
            uniq.append(w)
        days = uniq
        # 行: 日の数字の top を 10pt 以内でまとめる。斜線で分けたマスの下の日 (top が 20pt ほど下) は前の行に入れる
        tops = sorted(set(round(w['top']) for w in days))
        rows = []
        for t in tops:
            if rows and t - rows[-1][-1] < 10:
                rows[-1].append(t)
            else:
                rows.append([t])
        row_tops = [r[0] for r in rows]
        # 斜線マスの下の日: ある行の top から 15〜30pt 下にあり、その位置に別の行が無い
        diffs = sorted(b2 - a2 for a2, b2 in zip(row_tops, row_tops[1:]))
        pitch_y = diffs[len(diffs) // 2]  # 中央値 (斜線マスの下の日との差は小さいので外れる)
        real_rows = [row_tops[0]]
        for t in row_tops[1:]:
            if t - real_rows[-1] < pitch_y * 0.75:
                continue  # 斜線マスの下の日
            real_rows.append(t)
        row_pitch = min(b2 - a2 for a2, b2 in zip(real_rows, real_rows[1:]))

        def row_of(y):
            for i, t in enumerate(real_rows):
                if t - 3 <= y < t + row_pitch - 3:
                    return i
            return None

        cells = {}
        for w in days:
            used.add(id(w))
            c, r = col_of(w['xc']), row_of(w['top'])
            if c is None or r is None:
                raise SystemExit(f'{path} {b["month"]}月: 日 {w["text"]} のマスが決まらない')
            cell = cells.setdefault((r, c), {'dates': [], 'words': [], 'day_tops': []})
            cell['dates'].append(int(w['text']))
            cell['day_tops'].append(w['top'])
        for w in inb:
            if id(w) in used:
                continue
            if w['text'].startswith('※'):
                notes.append({'month': b['month'], 'text': w['text'], 'col': col_of(w['xc']), 'row': row_of(w['top']),
                              'x0': round(w['x0']), 'top': round(w['top'])})
                used.add(id(w))
                continue
            c, r = col_of(w['xc']), row_of(w['top'])
            if w['top'] < hdr_top + 5:
                continue  # 見出しまわり (「N月」の「月」など)
            if r is None:
                # 最終行のマスの下半分 (斜線マスの下の日の品目) は最終行に入れる
                if w['top'] >= real_rows[-1] and w['top'] < real_rows[-1] + row_pitch * 1.6:
                    r = len(real_rows) - 1
                else:
                    raise SystemExit(f'{path} {b["month"]}月: 語「{w["text"]}」のマスが決まらない (top {w["top"]:.0f})')
            used.add(id(w))
            key = (r, c)
            if c is None:
                # 複数のマスにまたがる文 (年末年始の「12/31〜1/3の間、…」など)
                cells.setdefault(('span', r), {'dates': [], 'words': [], 'day_tops': []})['words'].append(w)
                continue
            cells.setdefault(key, {'dates': [], 'words': [], 'day_tops': []})['words'].append(w)
        out = []
        for key, v in sorted(cells.items(), key=lambda kv: (str(kv[0][0]), str(kv[0][1]))):
            ws = sorted(v['words'], key=lambda w: (round(w['top']), w['x0']))
            out.append({
                'row': key[0] if key[0] != 'span' else None,
                'col': key[1] if key[0] != 'span' else None,
                'span_row': key[1] if key[0] == 'span' else None,
                'dates': v['dates'],
                'text': ''.join(w['text'] for w in ws),
                'sizes': sorted(set(round(w['size'], 1) for w in ws)),
                # 斜線で分けたマスは、語の位置 (マスの上の日からの y の差) も出す
                'words': [{'text': w['text'], 'dy': round(w['top'] - v['day_tops'][0])} for w in ws]
                if len(v['dates']) > 1 else None,
            })
        months.append({'month': b['month'], 'cells': out})

    first_top = min(b['top'] for b in blocks)
    head_words = [w for w in words if w['top'] < first_top - 5]
    # 凡例: 品目の欄 (y は表題・注意書きの下)。欄の左右は帯の色の矩形で分かれるが、ここでは語を行ごとに連結するだけ
    lines = {}
    for w in sorted(head_words, key=lambda w: (round(w['top']), w['x0'])):
        lines.setdefault(round(w['top']), []).append(w['text'])
    head = [''.join(v) for _, v in sorted(lines.items())]
    # 凡例: 品目名の帯 (「燃やすごみ」…) の x0 で欄を分け、その下の語を行ごとに連結する
    labels = sorted([w for w in head_words if w['text'] in LEGEND_LABELS and 190 < w['top'] < 250], key=lambda w: w['x0'])
    legend = []
    for i, lab in enumerate(labels):
        x1 = labels[i + 1]['x0'] - 8 if i + 1 < len(labels) else page.width
        cw = [w for w in head_words if lab['x0'] - 8 <= w['xc'] < x1 and lab['bottom'] + 2 < w['top'] < first_top - 5]
        cw.sort(key=lambda w: (round(w['top'] / 6), w['x0']))
        legend.append({'label': lab['text'], 'text': ' '.join(w['text'] for w in cw)})
    last_bottom = max(w['bottom'] for w in words if near(w['size'], DAY_SIZE))
    foot = [w['text'] for w in sorted(words, key=lambda w: (round(w['top']), w['x0'])) if w['top'] > last_bottom + 30]
    print(json.dumps({'head': head, 'legend': legend, 'months': months, 'notes': notes, 'foot': foot},
                     ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1])
