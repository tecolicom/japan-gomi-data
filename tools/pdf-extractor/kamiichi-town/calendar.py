# 上市町: 収集カレンダー PDF (上期・下期、各 1 ページ) のテキスト層を読む。
#
# 出力 (JSON, ファイル名 → 結果):
#   title   表題の行
#   months  [{month, label, cells: [{day, extra, col, red, codes, nashi, nomi}]}]
#           暦の各マス。day は日の数字、extra は「24/31」「23 と /30」のように同じマスに
#           入る 2 つ目の日。codes は「可燃A」などの札、nashi は「収集なし」、nomi は「のみ」。
#           red は日の数字が赤 (日曜・祝日など)。
#   boxes   凡例の枠ごとの [{code, head, text}] (枠の中の文字を行ごとにつないだもの)
#   bottom  凡例の下 (白萩東部・大岩の欄) の文字
#
# --lines を先頭に付けると、各ファイルの文字を行ごとに返すだけ (7748.pdf「ごみの出し方」用)。
#
# 未知の札・マスに入らない札・2 つのマスに掛かる文字は黙って捨てずに止める。
import json
import re
import sys

import pdfplumber

WD = ['日', '月', '火', '水', '木', '金', '土']
CODE = re.compile(r'^(可燃|不燃|プラ|資源)[A-E]$')
DAY = re.compile(r'^(\d{1,2})(?:/(\d{1,2}))?$')
EXTRA = re.compile(r'^/(\d{1,2})$')
CID = {'(cid:20276)': '鍵', '(cid:7782)': '稗'}  # 画像で確かめた字 (鍵町・稗田)
RED = (0.901, 0.0, 0.07)


def near(a, b, tol=0.02):
    return a is not None and len(a) == len(b) and all(abs(x - y) < tol for x, y in zip(a, b))


def fail(msg):
    raise SystemExit(f'calendar.py: {msg}')


def read(path):
    page = pdfplumber.open(path).pages[0]
    words = page.extract_words(extra_attrs=['non_stroking_color', 'size'])
    out = {}
    out['title'] = ''.join(w['text'] for w in words if w['top'] < 40)

    # ── 暦 ──
    cal = [w for w in words if 40 < w['top'] < 600]
    big = sorted((dict(w) for w in cal if abs(w['size'] - 12.0) < 0.2), key=lambda w: (round(w['top']), w['x0']))
    merged = []
    for w in big:  # 「11」「月」のように割れた見出しをつなぐ
        if merged and abs(merged[-1]['top'] - w['top']) < 2 and 0 <= w['x0'] - merged[-1]['x1'] < 4:
            merged[-1]['text'] += w['text']
            merged[-1]['x1'] = w['x1']
        else:
            merged.append(w)
    for w in merged:
        w['text'] = w['text'].translate(str.maketrans('０１２３４５６７８９', '0123456789'))
    titles = [w for w in merged if re.fullmatch(r'\d{1,2}月', w['text'])]
    others = [w['text'] for w in merged if w not in titles and w['text'] != '令和9年']
    if others:
        fail(f'{path}: 暦の見出しに未知の文字 {others}')
    if len(titles) != 6:
        fail(f'{path}: 月の見出しが {len(titles)} 個')
    titles.sort(key=lambda w: (round(w['top']), w['x0']))
    small = [w for w in cal if abs(w['size'] - 8.5) < 0.2]
    for w in cal:
        if abs(w['size'] - 8.5) >= 0.2 and (CODE.match(w['text']) or w['text'] in ('収集なし', 'のみ')):
            fail(f'{path}: 札か印「{w["text"]}」の字の大きさが {w["size"]:.1f} (暦の字は 8.5)')
    months = []
    for i, t in enumerate(titles):
        cx = (t['x0'] + t['x1']) / 2
        head = [w for w in small if w['text'] in WD and 5 < w['top'] - t['top'] < 30 and abs((w['x0'] + w['x1']) / 2 - cx) < 140]
        head.sort(key=lambda w: w['x0'])
        if [w['text'] for w in head] != WD:
            fail(f'{path} {t["text"]}: 曜日の見出しが {[w["text"] for w in head]}')
        hx = [(w['x0'] + w['x1']) / 2 for w in head]
        top = head[0]['top'] + 5
        below = [o['top'] for o in titles if o['top'] > t['top'] + 20 and abs((o['x0'] + o['x1']) / 2 - cx) < 140]
        bottom = min(below) - 5 if below else 600
        left, right = hx[0] - 22, hx[6] + 22
        toks = [w for w in small if top < w['top'] < bottom and left < (w['x0'] + w['x1']) / 2 < right]

        def col_of(w):
            c = (w['x0'] + w['x1']) / 2
            j = min(range(7), key=lambda k: abs(hx[k] - c))
            return j if abs(hx[j] - c) < 22 else None

        cells = []
        notes = []
        for w in toks:
            m = DAY.match(w['text'])
            if not m:
                continue
            j = col_of(w)
            if j is None:
                fail(f'{path} {t["text"]}: 日 {w["text"]} の列が決まらない')
            cells.append({'day': int(m.group(1)), 'extra': int(m.group(2)) if m.group(2) else None, 'col': j,
                          'red': near(w['non_stroking_color'], RED), 'top': w['top'],
                          'codes': [], 'nashi': False, 'nomi': False})
        for w in toks:
            txt = w['text']
            if DAY.match(txt):
                continue
            j = col_of(w)
            owner = [c for c in cells if j is not None and c['col'] == j and 0 < w['top'] - c['top'] < 46]
            known = CODE.match(txt) or EXTRA.match(txt) or txt in ('収集なし', 'のみ')
            if not owner:
                if known:
                    fail(f'{path} {t["text"]}: 「{txt}」(x={w["x0"]:.0f}, y={w["top"]:.0f}) がどのマスにも入らない')
                if re.search(r'(可燃|不燃|プラ|資源)[A-E]', txt) or txt == '収集なし':
                    fail(f'{path} {t["text"]}: マスの外の文に札が混ざる「{txt}」')
                notes.append(txt)
                continue  # 注記の文 (※…) はマスの外
            if len(owner) != 1:
                fail(f'{path}: 「{txt}」が 2 つのマスに掛かる')
            c = owner[0]
            if CODE.match(txt):
                c['codes'].append(txt)
            elif EXTRA.match(txt):
                if c['extra'] is not None:
                    fail(f'{path}: 2 つ目の日が重なる')
                c['extra'] = int(EXTRA.match(txt).group(1))
            elif txt == '収集なし':
                c['nashi'] = True
            elif txt == 'のみ':
                c['nomi'] = True
            else:
                fail(f'{path} {t["text"]} {c["day"]}日: マスの中に未知の文字「{txt}」')
        for c in cells:
            del c['top']
        cells.sort(key=lambda c: c['day'])
        months.append({'month': int(t['text'][:-1]), 'notes': notes,
                       'cells': cells})
    out['months'] = months

    # ── 凡例 (枠ごと) ──
    chars = [c for c in page.chars if c['top'] > 600]
    frames = []
    for o in page.curves:
        if o['top'] > 600 and o['x1'] - o['x0'] > 80 and o['bottom'] - o['top'] > 40:
            key = (round(o['x0']), round(o['top']), round(o['x1']), round(o['bottom']))
            if key not in frames:
                frames.append(key)
    boxes = []
    for (x0, y0, x1, y1) in frames:
        inside = [c for c in chars if x0 < (c['x0'] + c['x1']) / 2 < x1 and y0 < (c['top'] + c['bottom']) / 2 < y1]
        lines = []
        for c in sorted(inside, key=lambda c: (c['top'], c['x0'])):
            if lines and abs(lines[-1][0] - c['top']) < 2.5:
                lines[-1][1].append(c)
            else:
                lines.append([c['top'], [c]])
        text = []
        bigs = []
        for _, cs in lines:
            cs.sort(key=lambda c: c['x0'])
            bigs.append(''.join(CID.get(c['text'], c['text']) for c in cs if c['size'] > 11))
            text.append(''.join(CID.get(c['text'], c['text']) for c in cs if c['size'] <= 11))
        big = re.sub(r'\s', '', ''.join(bigs))
        m = re.fullmatch(r'(.+?)((可燃|不燃|プラ|資源)[A-E])', big)
        if not m:
            fail(f'{path}: 凡例の枠 {(x0, y0)} の見出し「{big}」')
        head, code = m.group(1), m.group(2)
        boxes.append({'code': code, 'head': head, 'text': ''.join(text)})
    boxes.sort(key=lambda b: b['code'])
    out['boxes'] = boxes
    rest = [c for c in chars if (c['top'] + c['bottom']) / 2 > 1135]
    lines = []
    for c in sorted(rest, key=lambda c: (c['top'], c['x0'])):
        if lines and abs(lines[-1][0] - c['top']) < 4:
            lines[-1][1].append(c)
        else:
            lines.append([c['top'], [c]])
    out['bottom'] = [''.join(c['text'] for c in sorted(cs, key=lambda c: c['x0'])) for _, cs in lines]
    for k in CID:
        if k in json.dumps(out, ensure_ascii=False):
            fail(f'{path}: 置き換えていない {k} が残る')
    if '(cid:' in json.dumps(out, ensure_ascii=False):
        fail(f'{path}: 未知の cid が残る')
    return out


def lines(path):
    # 「ごみの出し方」(7748.pdf) の文字を行ごとに返す (燃やせるごみの特別収集日を build が読む)
    with pdfplumber.open(path) as pdf:
        return [ln for pg in pdf.pages for ln in (pg.extract_text() or '').split('\n')]


if __name__ == '__main__':
    if sys.argv[1:2] == ['--lines']:
        print(json.dumps({p.rsplit('/', 1)[-1]: lines(p) for p in sys.argv[2:]}, ensure_ascii=False))
    else:
        print(json.dumps({p.rsplit('/', 1)[-1]: read(p) for p in sys.argv[1:]}, ensure_ascii=False))
