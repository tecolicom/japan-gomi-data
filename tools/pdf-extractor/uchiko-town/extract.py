"""内子町「ごみ収集日程表」PDF 1 本 → JSON (標準出力)。

find_tables() で表を取り、表の種類を見出し行で決める。
- weekly: 「対象地区 | 収集曜日 | 収集しない日」(先頭に「区分」の列がある版もある)
- dates:  「ごみの種類 | | 収集曜日 | 1月 … 12月」
- お問い合わせの表は捨てる。それ以外の形は throw する。
表の上 (前の表の下端から) にある文字は heading として残す (■ 見出し・資源の地区名・※ の注記)。
表の外の「（注）」の行は notes に入れる。
"""
import json, re, sys
import pdfplumber

WEEKLY_HEAD = ['対象地区', '収集曜日', '収集しない日']
DATES_HEAD = ['ごみの種類', '', '収集曜日'] + [f'{m}月' for m in range(1, 13)]


def norm(s):
    return re.sub(r'\s+', '', s or '')


def keep_lines(s):
    # 週の表の地区の欄は行ごとに意味がある (五十崎の「五十崎側」など) ので、改行を「／」で残す
    return '／'.join(norm(l) for l in (s or '').split('\n') if norm(l))


def lines_in(page, top, bottom):
    crop = page.crop((0, top, page.width, bottom))
    text = crop.extract_text() or ''
    return [norm(l) for l in text.split('\n') if norm(l)]


def main(path):
    pdf = pdfplumber.open(path)
    if len(pdf.pages) != 1:
        raise SystemExit(f'{path}: ページ数 {len(pdf.pages)} (1 を想定)')
    page = pdf.pages[0]
    # お問い合わせ欄 (右上または右下の囲み) を除いたページで読む。
    # 欄の左上は「お問い合わせ」の文字、下端は「…のみ受付」の行。どちらかが無ければ止まる。
    head_w = page.search('お問い合わせ')
    end_w = page.search('のみ受付')
    if len(head_w) != 1 or len(end_w) != 1:
        raise SystemExit(f'{path}: お問い合わせ欄が見つからない')
    cx, ctop, cbottom = head_w[0]['x0'] - 15, head_w[0]['top'] - 20, end_w[0]['bottom'] + 30
    page = page.filter(lambda o: not (o.get('x0', 0) >= cx and o.get('top', 0) >= ctop and o.get('bottom', 0) <= cbottom))
    title_w = page.search('ごみ収集日程表')
    if len(title_w) != 1:
        raise SystemExit(f'{path}: 表題が見つからない')
    title_bottom = title_w[0]['bottom'] + 2
    title = lines_in(page, 0, title_bottom)
    tables = sorted(page.find_tables(), key=lambda t: (t.bbox[1], t.bbox[0]))
    out = {'title': title, 'tables': [], 'notes': []}
    prev_bottom = title_bottom
    for t in tables:
        raw = t.extract()
        rows = [[norm(c) for c in r] for r in raw]
        x0, top, x1, bottom = t.bbox
        text = page.crop((0, prev_bottom, page.width, top)).extract_text() or ''
        # 前の表の最終行の数字が表の枠の下にはみ出して拾われるので、数字だけの行は捨てる
        heading = [norm(l) for l in text.split('\n') if norm(l) and not re.fullmatch(r'\d+', norm(l))]
        prev_bottom = bottom
        head = rows[0]
        if not any(c for r in rows for c in r):
            continue  # お問い合わせ欄の枠だけが残ったもの (文字は除いてある)
        if head[-3:] in (WEEKLY_HEAD, ['対象自治会'] + WEEKLY_HEAD[1:]) and head[:-3] in ([], ['区分']):
            body = []
            for rr in raw[1:]:
                r = [keep_lines(c) for c in rr[len(head) - 3:]]
                if not r[0] or not r[1]:
                    raise SystemExit(f'{path}: 週の表に空の欄 {r}')
                body.append({'districts': r[0], 'days': r[1], 'skip': r[2]})
            out['tables'].append({'kind': 'weekly', 'heading': heading, 'rows': body})
        elif head == DATES_HEAD:
            body = []
            for r in rows[1:]:
                item = r[1] or r[0]
                cells = []
                for c in r[3:]:
                    m = re.fullmatch(r'(※?)(\d{1,2})', c)
                    if not m:
                        raise SystemExit(f'{path}: 日付の欄が読めない {c!r} ({r})')
                    cells.append({'day': int(m.group(2)), 'mark': bool(m.group(1))})
                body.append({'item': item, 'rule': r[2], 'cells': cells})
            out['tables'].append({'kind': 'dates', 'heading': heading, 'rows': body})
        else:
            raise SystemExit(f'{path}: 想定外の表 {head}')
    # 表の外の注記 (（注）で始まる行)
    for l in lines_in(page, title_bottom, page.height):
        if l.startswith('（注）') and len(l) > 4:
            out['notes'].append(l)
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)


main(sys.argv[1])
