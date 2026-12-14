# 魚津市 地区別カレンダー PDF (テキスト層あり) → JSON
# 使い方: python extract.py <pdf>...
import sys, json, re
import pdfplumber

LABELS = {'可燃', 'ビニ・プラ', '金物・粗大', 'びん・缶', '容器・資源', '容器包装', '収集しません'}
# 凡例の色 (CMYK)。照合 C でセルの塗りを品目に戻す
COLORS = {(0.0, 0.3, 0.0, 0.0): '可燃', (0.0, 0.15, 0.3, 0.0): 'ビニ・プラ', (0.25, 0.0, 0.3, 0.0): '金物・粗大',
          (0.3, 0.0, 0.0, 0.0): 'びん・缶', (0.2, 0.2, 0.0, 0.0): '容器・資源'}
SMALL_ORDER = ['ビニ・プラ', '金物・粗大', 'びん・缶', '容器・資源', '容器包装', '可燃']
NOTE_MARK = re.compile(r'^注意[①②③④⑤]$')
PITCH_X = 25.5

def fontkind(w):
    f = w['fontname'].split('+')[-1]
    for k in ('Ultra', 'ExLight', 'DeBold', 'Medium', 'Regular', 'Bold'):
        if k in f: return k
    return f

def dedupe(ws):
    out, seen = [], set()
    for w in ws:
        key = (w['text'], round(w['x0']), round(w['top']))
        # 重ね書き (同じ文字が 1pt 未満ずれて 2 回ある) を 1 つにする
        near = [k for k in seen if k[0] == w['text'] and abs(k[1] - w['x0']) <= 1.0 and abs(k[2] - w['top']) <= 1.5]
        if near: continue
        seen.add((w['text'], w['x0'], w['top'])); out.append(w)
    return out

def extract(path):
    pdf = pdfplumber.open(path)
    if any(c['text'] == '日' and 'MS-PGothic' in c['fontname'] for c in pdf.pages[0].chars):
        return extract_table(path, pdf)
    if len(pdf.pages) != 1: raise SystemExit(f'{path}: ページ数 {len(pdf.pages)}')
    p = pdf.pages[0]
    ws = dedupe(p.extract_words(extra_attrs=['size', 'fontname'], use_text_flow=False))
    for w in ws: w['kind'] = fontkind(w)
    shapes = [sh for sh in p.rects + p.curves if sh.get('fill') and sh['non_stroking_color'] is not None]
    # 月の見出し: Ultra 12pt の数字の直後に「月」
    heads = []
    for w in ws:
        if w['kind'] == 'Ultra' and abs(w['size'] - 12) < 0.5 and w['text'].isdigit():
            nxt = [v for v in ws if v['text'].startswith('月') and abs(v['top'] - w['top'] - 2.9) < 1.5 and -0.5 <= v['x0'] - w['x1'] < 1.5]
            if nxt: heads.append({'month': int(w['text']), 'x': w['x0'], 'y': w['top']})
    heads.sort(key=lambda h: (round(h['y']), h['x']))
    if [h['month'] for h in heads] != [4,5,6,7,8,9,10,11,12,1,2,3]:
        raise SystemExit(f'{path}: 月見出しの並びが想定外 {[h["month"] for h in heads]}')
    title = ' '.join(w['text'] for w in ws if w['top'] < 30 and w['size'] > 14)
    blocks = []
    for i, h in enumerate(heads):
        # 曜日見出し「日」: 見出しの下 13pt 前後、見出しの左端から 12pt 以内
        # 見出しは枠の中で位置が変わるので、枠 (日の左 10pt から 7 列ぶん) に見出しが入る「日」を探す
        sun = [w for w in ws if w['text'] == '日' and w['kind'] == 'Medium' and 10 < w['top'] - h['y'] < 16
               and w['x0'] - 12 <= h['x'] < w['x0'] - 10 + 7 * PITCH_X]
        if len(sun) != 1: raise SystemExit(f'{path}: {h["month"]}月の曜日見出し 日 が {len(sun)} 個')
        left = sun[0]['x0'] - 10.0
        top = sun[0]['bottom'] + 1.0
        # 次の段の見出し (同じ列) まで
        below = [g['y'] for g in heads if g['y'] > h['y'] + 20]
        bottom = min(below) - 1.0 if below else top + 6 * 21.25 + 4
        blocks.append({'month': h['month'], 'left': left, 'top': top, 'bottom': bottom, 'right': left + 7 * PITCH_X})
    cells, others = [], []
    used = set()
    for b in blocks:
        inb = [w for w in ws if b['left'] - 2 <= w['x0'] < b['right'] and b['top'] <= w['top'] < b['bottom']]
        dates = [w for w in inb if w['kind'] == 'Ultra' and abs(w['size'] - 7) < 0.5 and w['text'].isdigit()]
        tops = sorted({round(w['top']) for w in dates})
        # 週の行: 先頭の行から 21.25pt 刻み。外れた日付は 6 週目の分割セルの右下
        row0 = tops[0]
        def rowof(y):
            # 6 週目の分割セルでは後の日付が 11pt ほど下にある。同じ行に入れる
            return int((y - row0 + 3) // 21.25)
        def colof(x):
            return int((x - b['left']) // PITCH_X)
        grid = {}
        for w in dates:
            r, c = rowof(w['top']), colof(w['x0'])
            off = (w['top'] - row0) - r * 21.25
            grid.setdefault((r, c), []).append({'day': int(w['text']), 'x': w['x0'], 'y': w['top'], 'off': off})
            used.add(id(w))
        for k in grid: grid[k].sort(key=lambda d: d['y'])
        frags = []
        for w in inb:
            if id(w) in used: continue
            t = w['text']
            is_label = (t in LABELS and w['kind'] == 'Medium') or (NOTE_MARK.match(t) and w['kind'] == 'DeBold')
            if not is_label and w['kind'] == 'Medium' and w['size'] < 4.6:
                frags.append(w); continue
            if not is_label:
                others.append({'month': b['month'], 'text': t, 'x': round(w['x0'], 1), 'y': round(w['top'], 1), 'size': w['size'], 'kind': w['kind']}); continue
            cx, cy = (w['x0'] + w['x1']) / 2, (w['top'] + w['bottom']) / 2
            c = colof(cx)
            # その列で、上端が label の上端 +3 以下の最も下の行
            cand = sorted({k[0] for k in grid if k[1] == c and grid[k][0]['y'] <= w['top'] + 3 + 0.0})
            if not cand: raise SystemExit(f'{path}: {b["month"]}月 {t} ({w["x0"]:.1f},{w["top"]:.1f}) のセルが無い')
            r = cand[-1]
            ds = grid[(r, c)]
            if len(ds) == 1:
                d = ds[0]
            elif len(ds) == 2:
                # 6 週目の分割セル: 対角線の左上が先の日、右下が後の日
                cl = b['left'] + c * PITCH_X; ct = row0 + r * 21.25 - 2.0
                u = (cx - cl) / PITCH_X; v = (cy - ct) / 21.25
                d = ds[0] if u + v < 1 else ds[1]
            else:
                raise SystemExit(f'{path}: セルに日付が {len(ds)} 個')
            d.setdefault('labels', []).append({'text': t, 'x': round(w['x0'], 1), 'y': round(w['top'], 1), 'size': w['size']})
        # 分割セルの小さい文字 (2 行に折り返した品目名) を文字単位で組み立てる
        if frags:
            fch = [ch for ch in p.chars if ch['size'] < 4.6 and any(f['x0'] - 0.2 <= ch['x0'] and ch['x1'] <= f['x1'] + 0.2 and f['top'] - 0.2 <= ch['top'] <= f['bottom'] for f in frags)]
            # 重ね書きを除く
            uniq = []
            for ch in fch:
                if not any(u['text'] == ch['text'] and abs(u['x0'] - ch['x0']) < 0.5 and abs(u['top'] - ch['top']) < 0.5 for u in uniq): uniq.append(ch)
            groups = {}
            for ch in uniq:
                cx, cy = (ch['x0'] + ch['x1']) / 2, (ch['top'] + ch['bottom']) / 2
                c = colof(cx)
                cand = sorted({k[0] for k in grid if k[1] == c and grid[k][0]['y'] <= ch['top'] + 3})
                if not cand or len(grid[(cand[-1], c)]) != 2: raise SystemExit(f'{path}: {b["month"]}月 小さい文字 {ch["text"]} が分割セルの外')
                r = cand[-1]
                cl = b['left'] + c * PITCH_X; ct = row0 + r * 21.25 - 2.0
                u = (cx - cl) / PITCH_X; v = (cy - ct) / 21.25
                groups.setdefault((r, c, 0 if u + v < 1 else 1), []).append(ch)
            for (r, c, i), chs in groups.items():
                # 同じ三角形の中で、左右に離れた塊ごとに行を組む
                chs.sort(key=lambda ch: ch['x0'])
                clusters = []
                for ch in chs:
                    for cl_ in clusters:
                        if any(abs(ch['x0'] - o['x0']) < 9 for o in cl_): cl_.append(ch); break
                    else: clusters.append([ch])
                clusters.sort(key=lambda cl_: (min(o['top'] for o in cl_), min(o['x0'] for o in cl_)))
                for cl_ in clusters:
                    lines = {}
                    for ch in cl_: lines.setdefault(round(ch['top']), []).append(ch)
                    text = ''.join(''.join(o['text'] for o in sorted(lines[k], key=lambda o: o['x0'])) for k in sorted(lines))
                    while text:
                        for lab in SMALL_ORDER:
                            if text.startswith(lab): grid[(r, c)][i].setdefault('labels', []).append({'text': lab, 'x': 0, 'y': 0, 'size': 4}); text = text[len(lab):]; break
                        else: raise SystemExit(f'{path}: {b["month"]}月 小さい文字を品目に分けられない: {text}')
        # 照合 C 用: セルの塗り (文字とは別の描画命令)。セルの枠に入る塗りつぶしの矩形・曲線の色を集める
        for (r, c), ds in grid.items():
            cl = b['left'] + c * PITCH_X; ct = row0 + r * 21.25 - 2.0
            for sh in shapes:
                if not (cl - 1.5 <= sh['x0'] and sh['x1'] <= cl + PITCH_X + 1.5 and ct - 1.5 <= sh['top'] and sh['bottom'] <= ct + 21.25 + 1.5): continue
                col = COLORS.get(tuple(round(v, 2) for v in sh['non_stroking_color']) if isinstance(sh['non_stroking_color'], (tuple, list)) else sh['non_stroking_color'])
                if col is None: continue
                if len(ds) == 1: tgt = ds[0]
                else:
                    pts = sh.get('pts') or [(sh['x0'], sh['top']), (sh['x1'], sh['bottom'])]
                    mx = sum(x for x, _ in pts) / len(pts); my = sum(y for _, y in pts) / len(pts)
                    tgt = ds[0] if (mx - cl) / PITCH_X + (my - ct) / 21.25 < 1 else ds[1]
                tgt.setdefault('fills', set()).add(col)
        for (r, c), ds in grid.items():
            if len(ds) == 2 and not (ds[1]['day'] == ds[0]['day'] + 7): raise SystemExit(f'{path}: 分割セルの日付が想定外 {ds}')
            for d in ds:
                cells.append({'month': b['month'], 'day': d['day'], 'row': r, 'col': c, 'split': len(ds) == 2,
                              'labels': [l['text'] for l in sorted(d.get('labels', []), key=lambda l: (l['y'], l['x']))],
                              'fills': sorted(d.get('fills', []))})
    # ブロック外の文字 (凡例・留意事項・広告)
    inblock = lambda w: any(b['left'] - 2 <= w['x0'] < b['right'] and b['top'] <= w['top'] < b['bottom'] for b in blocks)
    outside = [w['text'] for w in ws if not inblock(w)]
    return {'file': path.split('/')[-1], 'title': title, 'cells': cells, 'others': others, 'outside': outside}


ZEN = str.maketrans('０１２３４５６７８９', '0123456789')
LABELS_B = {'可燃', 'ビニ・プラ', '金物・粗大', 'びん・缶', '容器包装', '収集しない', '休'}

def extract_table(path, pdf):
    """松倉地区（山手4地区）の表計算ソフト形式 (MS-PGothic, 日付の行の下に品目の行)"""
    if len(pdf.pages) != 1: raise SystemExit(f'{path}: ページ数 {len(pdf.pages)}')
    p = pdf.pages[0]
    ws = p.extract_words(extra_attrs=['size', 'fontname'], use_text_flow=False)
    title = ' '.join(w['text'] for w in ws if w['top'] < 30)
    heads = []
    for w in ws:
        t = w['text'].translate(ZEN)
        if abs(w['size'] - 13.6) < 0.3 and t.isdigit():
            nxt = [v for v in ws if v['text'] == '月' and abs(v['top'] - w['top']) < 1 and 0 < v['x0'] - w['x1'] < 12]
            if nxt: heads.append({'month': int(t), 'x': w['x0'], 'y': w['top']})
    heads.sort(key=lambda h: (round(h['y']), h['x']))
    if [h['month'] for h in heads] != [4,5,6,7,8,9,10,11,12,1,2,3]:
        raise SystemExit(f'{path}: 月見出しの並びが想定外 {[h["month"] for h in heads]}')
    suns = [w for w in ws if w['text'] == '日' and abs(w['size'] - 7.6) < 0.3]
    cells, others, used = [], [], set()
    blocks = []
    for h in heads:
        sun = [w for w in suns if 10 < w['top'] - h['y'] < 20 and w['x0'] < h['x'] < w['x0'] + 7 * 24.4]
        if len(sun) != 1: raise SystemExit(f'{path}: {h["month"]}月の 日 が {len(sun)} 個')
        sat = [w for w in ws if w['text'] == '土' and abs(w['top'] - sun[0]['top']) < 1 and 0 < w['x0'] - sun[0]['x0'] < 7 * 24.4]
        if len(sat) != 1: raise SystemExit(f'{path}: {h["month"]}月の 土 が {len(sat)} 個')
        pitch = (sat[0]['x0'] - sun[0]['x0']) / 6
        left = sun[0]['x0'] - pitch / 2 + (sun[0]['x1'] - sun[0]['x0']) / 2
        top = sun[0]['top'] + 3
        below = [g['y'] for g in heads if g['y'] > h['y'] + 20]
        bottom = min(below) - 1 if below else p.height - 40
        blocks.append({'month': h['month'], 'left': left, 'pitch': pitch, 'top': top, 'bottom': bottom})
    for b in blocks:
        right = b['left'] + 7 * b['pitch']
        inb = [w for w in ws if b['left'] - 2 <= w['x0'] < right and b['top'] <= w['top'] < b['bottom']]
        col = lambda w: int(((w['x0'] + w['x1']) / 2 - b['left']) // b['pitch'])
        dates = [w for w in inb if re.fullmatch(r'\d+(/\d+)?', w['text'])]
        grid = []
        for w in dates:
            used.add(id(w))
            days = [int(x) for x in w['text'].split('/')]
            grid.append({'days': days, 'col': col(w), 'y': w['top'], 'labels': []})
        for w in inb:
            if id(w) in used: continue
            if w['text'] not in LABELS_B:
                others.append({'month': b['month'], 'text': w['text'], 'x': round(w['x0'], 1), 'y': round(w['top'], 1), 'size': w['size'], 'kind': 'MS-PGothic'}); continue
            c = col(w)
            cand = [g for g in grid if g['col'] == c and 0 < w['top'] - g['y'] < 16]
            if len(cand) != 1: raise SystemExit(f'{path}: {b["month"]}月 {w["text"]} ({w["x0"]:.1f},{w["top"]:.1f}) のセルが {len(cand)} 個')
            if len(cand[0]['days']) != 1: raise SystemExit(f'{path}: 分割セルに品目 {w["text"]}')
            cand[0]['labels'].append(w['text'])
        rows = sorted({round(g['y']) for g in grid})
        for g in grid:
            for d in g['days']:
                cells.append({'month': b['month'], 'day': d, 'row': rows.index(round(g['y'])), 'col': g['col'], 'split': len(g['days']) == 2, 'labels': g['labels']})
    inblock = lambda w: any(b['left'] - 2 <= w['x0'] < b['left'] + 7 * b['pitch'] and b['top'] <= w['top'] < b['bottom'] for b in blocks)
    outside = [w['text'] for w in ws if not inblock(w)]
    return {'file': path.split('/')[-1], 'title': title, 'cells': cells, 'others': others, 'outside': outside}

if __name__ == "__main__":
    print(json.dumps([extract(f) for f in sys.argv[1:]], ensure_ascii=False))
