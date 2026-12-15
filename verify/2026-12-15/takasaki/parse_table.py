"""町内会別ごみ収集表 (5492.html) を読み、行ごとの規則と 2026-04〜2027-03 の全日展開を作る。

使い方: python3 -I parse_table.py <5492.html> <出力 mine.json>

PR の course YAML・生成器は見ずに書いた。規則の解釈:
- 燃やせるごみ「X曜日・Y曜日」= 毎週。燃やせないごみ「第n・m X曜日」= その月の n 回目・m 回目の X 曜日
  (新町地域のごみかわら版に「毎月 第1・3水曜日 (1回目と3回目の水曜日)」とある)。
- 年末年始 2026-12-30〜2027-01-03 は収集なし (5815.html、各カレンダーの注記)。祝日・振替休日は収集あり (4287.html)。
- 品目の組 (ごみかわら版 2026 の各地域 1 ページ目):
  高崎・箕郷・群馬・榛名: 燃やせないごみの日 = 燃やせないごみ + 資源物 (古紙・ペットボトル・飲料缶・びん類) + 危険物
  新町: 燃やせるごみの日 = 燃やせるごみ + 古紙。燃やせないごみの日 = 燃やせないごみ + ペットボトル・飲料缶・びん類・白色トレイ + 危険物
  倉渕: 燃やせないごみ = 第n水曜 (単独)。資源物・危険物 = 第4日曜 (12月は第3日曜)
  吉井: 燃やせないごみの日 = 燃やせないごみ + 飲料缶・びん類 + 危険物。資源物 (紙類・ペットボトル) の日 = 古紙・ペットボトル
"""
import sys, json, re, datetime, html
from html.parser import HTMLParser

WD = '月火水木金土日'
START, END = datetime.date(2026, 4, 1), datetime.date(2027, 3, 31)
REST = (datetime.date(2026, 12, 30), datetime.date(2027, 1, 3))

class T(HTMLParser):
    def __init__(s):
        super().__init__(); s.tables = []; s.heads = []; s.cur = None; s.cell = None; s.h = None; s.row = None
    def handle_starttag(s, tag, attrs):
        a = dict(attrs)
        if tag in ('h2', 'h3', 'h4'): s.h = ''
        elif tag == 'table': s.cur = {'head': s.heads[-1] if s.heads else '', 'rows': []}
        elif tag == 'tr' and s.cur is not None: s.row = []
        elif tag in ('td', 'th') and s.row is not None:
            s.cell = {'t': '', 'rs': int(a.get('rowspan', 1)), 'cs': int(a.get('colspan', 1)), 'th': tag == 'th'}
        elif tag == 'br' and s.cell is not None: s.cell['t'] += '\n'
    def handle_endtag(s, tag):
        if tag in ('h2', 'h3', 'h4') and s.h is not None: s.heads.append(s.h.strip()); s.h = None
        elif tag in ('td', 'th') and s.cell is not None: s.row.append(s.cell); s.cell = None
        elif tag == 'tr' and s.row is not None: s.cur['rows'].append(s.row); s.row = None
        elif tag == 'table' and s.cur is not None: s.tables.append(s.cur); s.cur = None
    def handle_data(s, d):
        if s.cell is not None: s.cell['t'] += d
        elif s.h is not None: s.h += d

def grid(rows):
    """rowspan / colspan を展開した 2 次元の表"""
    out = []; carry = {}
    for r in rows:
        line = []; ci = 0; it = iter(r)
        while True:
            if ci in carry:
                t, left = carry[ci]; line.append(t)
                if left > 1: carry[ci] = (t, left - 1)
                else: del carry[ci]
                ci += 1; continue
            c = next(it, None)
            if c is None:
                if any(k > ci for k in carry): line.append(None); ci += 1; continue
                break
            t = re.sub(r'[ \t\r　]+', ' ', c['t']).strip()
            for k in range(c['cs']):
                line.append(t)
                if c['rs'] > 1: carry[ci] = (t, c['rs'] - 1)
                ci += 1
        out.append(line)
    return out

def wdays(t):
    m = re.fullmatch(r'([月火水木金土日])曜日・([月火水木金土日])曜日', t)
    assert m, t
    return [WD.index(m.group(1)), WD.index(m.group(2))]

def nth(t):
    m = re.fullmatch(r'第(\d)(?:・(\d))?([月火水木金土日])曜日', t)
    assert m, t
    return {'n': [int(x) for x in m.groups()[:2] if x], 'wd': WD.index(m.group(3))}

def nth_dates(rule, override=None):
    out = set()
    y, m = START.year, START.month
    while (y, m) <= (END.year, END.month):
        ns = rule['n']
        if override and m in override: ns = override[m]
        first = datetime.date(y, m, 1)
        for n in ns:
            d = first + datetime.timedelta(days=(rule['wd'] - first.weekday()) % 7 + 7 * (n - 1))
            assert d.month == m
            out.add(d)
        y, m = (y, m + 1) if m < 12 else (y + 1, 1)
    return out

NB_FULL = ['non_burnable', 'paper', 'pet_bottle', 'beverage_can', 'glass_bottle', 'spray_can', 'hazardous']

def expand(region, burn, nb, res):
    cal = {}
    def add(d, cats):
        if REST[0] <= d <= REST[1]: return
        cal.setdefault(d.isoformat(), set()).update(cats)
    d = START
    while d <= END:
        if d.weekday() in burn:
            add(d, ['burnable', 'paper'] if region == '新町' else ['burnable'])
        d += datetime.timedelta(days=1)
    if region in ('高崎', '箕郷', '群馬', '榛名'):
        for d in nth_dates(nb): add(d, NB_FULL)
    elif region == '新町':
        for d in nth_dates(nb): add(d, ['non_burnable', 'pet_bottle', 'beverage_can', 'glass_bottle', 'plastic', 'spray_can', 'hazardous'])
    elif region == '倉渕':
        for d in nth_dates(nb): add(d, ['non_burnable'])
        for d in nth_dates(res['rule'], res['override']): add(d, ['paper', 'pet_bottle', 'beverage_can', 'glass_bottle', 'spray_can', 'hazardous'])
    elif region == '吉井':
        for d in nth_dates(nb): add(d, ['non_burnable', 'beverage_can', 'glass_bottle', 'spray_can', 'hazardous'])
        for d in nth_dates(res['rule']): add(d, ['paper', 'pet_bottle'])
    else:
        raise ValueError(region)
    return {k: sorted(v) for k, v in sorted(cal.items())}

def main(src, out):
    s = open(src, encoding='utf-8').read()
    p = T(); p.feed(s)
    rows = []; redirects = []
    for tb in p.tables:
        g = grid(tb['rows'])
        head = tb['head']
        m = re.match(r'(高崎|倉渕|新町|群馬|榛名|箕郷|吉井)地域', head)
        assert m, head
        region = m.group(1)
        hdr = g[0]
        for line in g[1:]:
            if region == '高崎':
                assert len(hdr) == 4
                if len(line) == 3 or '別表' in line[1]:
                    mm = re.fullmatch(r'(..)地域の別表をご覧ください。', line[1]); assert mm, line
                    redirects.append({'name': line[0], 'to': mm.group(1), 'chiku': line[-1]})
                    continue
                name, b, n, chiku = line
                rows.append({'region': region, 'cell': name, 'burn': wdays(b), 'nb': nth(n), 'res': None, 'chiku': chiku})
            elif region == '倉渕':
                name, b, n, r = line
                mm = re.fullmatch(r'第4日曜日\s*ただし\s*12月のみ\s*第3日曜日', re.sub(r'\s+', '', r).replace('ただし', ' ただし ').replace('12月のみ', '12月のみ ')) or re.fullmatch(r'第4日曜日ただし12月のみ第3日曜日', re.sub(r'\s+', '', r))
                assert mm, r
                rows.append({'region': region, 'cell': name, 'burn': wdays(b), 'nb': nth(n), 'res': {'rule': {'n': [4], 'wd': 6}, 'override': {12: [3]}}})
            elif region == '新町':
                name, b, n = line
                rows.append({'region': region, 'cell': name, 'burn': wdays(b), 'nb': nth(n), 'res': None})
            elif region in ('群馬', '榛名', '箕郷'):
                assert len(line) == 4, line
                _, name, b, n = line
                rows.append({'region': region, 'cell': name, 'burn': wdays(b), 'nb': nth(n), 'res': None})
            elif region == '吉井':
                assert len(line) == 5, line
                _, name, b, n, r = line
                rows.append({'region': region, 'cell': name, 'burn': wdays(b), 'nb': nth(n), 'res': {'rule': nth(r), 'override': None}})
    for r in rows:
        r['cal'] = expand(r['region'], r['burn'], r['nb'], r['res'])
    from collections import Counter
    print('行', len(rows), dict(Counter(r['region'] for r in rows)), '別表へ送る行', len(redirects))
    json.dump({'rows': rows, 'redirects': redirects}, open(out, 'w'), ensure_ascii=False, indent=0)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
