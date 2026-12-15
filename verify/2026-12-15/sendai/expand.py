# 自分で読んだ HTML の 929 行を、資料に書いてある規則だけで 2026-04-01〜2027-03-31 に展開する。
#  - 家庭ごみ 週 2 回 / プラ・缶びん 週 1 回 / 紙類「その月の n 回目の曜日」(ichiran-*.html の凡例、PDF の前書き)
#  - 祝休日も収集 (kategomi / yoki / dashikata / kamirui)
#  - 年末年始 (nenmatu.html): 区分 × 曜日ごとの「年末最後」と「年始最初」の間は収集なし。
#    紙類 1・3 金曜地区は 1/1 の代わりに 1/29
# usage: python3 -I expand.py html_rows.json nenmatu.html mine.json
import sys, json, re, datetime as dt, html
rows = json.load(open(sys.argv[1]))
WD = '月火水木金土日'
START, END = dt.date(2026, 4, 1), dt.date(2027, 3, 31)
CAN = ['beverage_can', 'glass_bottle', 'pet_bottle', 'metal', 'hazardous']

# --- 年末年始のお知らせを読む (表 4 つ)
src = open(sys.argv[2], encoding='utf-8').read()
body = src[src.index('<h2>年末年始のごみ収集</h2>'):src.index('お問い合わせ先')]
secs = re.split(r'<h3[^>]*>', body)[1:]
def txt(x): return re.sub(r'\s+', '', html.unescape(re.sub(r'<[^>]+>', '', x)))
def d(s):
    m = re.fullmatch(r'(\d+)月(\d+)日（(.)曜日(?:・祝日)?）', s); assert m, s
    mo, da = int(m.group(1)), int(m.group(2))
    x = dt.date(2026 if mo == 12 else 2027, mo, da)
    assert WD[x.weekday()] == m.group(3), (s, x)   # 資料の曜日と暦が合う = 2026-12 / 2027-01 の話
    return x
YE = {}
for s in secs:
    title = txt(s.split('</h3>')[0])
    trs = re.findall(r'<tr.*?</tr>', s, re.S)
    for tr in trs[1:]:
        c = [txt(x) for x in re.findall(r'<t[dh].*?</t[dh]>', tr, re.S)]
        assert len(c) == 3, c
        if title == '家庭ごみの収集':
            m = re.fullmatch(r'(.)曜日・(.)曜日地区', c[0]); key = ('home', m.group(1) + m.group(2))
        elif title == 'プラスチック資源の収集':
            key = ('pla', re.fullmatch(r'(.)曜日地区', c[0]).group(1))
        elif title == '缶・びん・ペットボトル、廃乾電池類の収集':
            key = ('can', re.fullmatch(r'(.)曜日地区', c[0]).group(1))
        elif title == '紙類の収集':
            m = re.fullmatch(r'毎月(\d)・(\d)回目(.)曜日地区(※?)', c[0]); key = ('paper', m.group(1) + m.group(2) + m.group(3))
        else: raise SystemExit('unknown section ' + title)
        assert key not in YE
        YE[key] = (d(c[1]), d(c[2]))
assert len(YE) == 3 + 5 + 6 + 10, len(YE)
note = txt(body)
assert '「紙類」収集曜日が毎月1・3回目の金曜日地区（※）は、1月1日（金曜日）の代わりに1月29日（金曜日）に収集します。' in note
print('年末年始の行:', len(YE), file=sys.stderr)

def nth(x): return (x.day - 1) // 7 + 1
def rule(kind, key, x):
    w = WD[x.weekday()]
    if kind in ('pla', 'can'): return w == key
    if kind == 'home': return w in key
    return w == key[2] and str(nth(x)) in key[:2]
def collected(kind, key, x):
    r = rule(kind, key, x)
    last, first = YE[(kind, key)]
    assert rule(kind, key, last), (kind, key, last)   # お知らせの日は規則どおりの日
    if (kind, key) == ('paper', '13金'):
        # 1/1 → 1/29。お知らせの「年始最初」は 1/15
        assert first == dt.date(2027, 1, 15)
        if x == dt.date(2027, 1, 29): return True
    else: assert rule(kind, key, first), (kind, key, first)
    if last < x < first: return False
    return r
def parse(r):
    m = re.fullmatch(r'(.)曜・(.)曜', r['home']); a = re.fullmatch(r'(.)曜', r['pla']); b = re.fullmatch(r'(.)曜', r['can'])
    p = re.fullmatch(r'([12])・([34])(.)曜', r['paper']); assert m and a and b and p, r
    return (m.group(1) + m.group(2), a.group(1), b.group(1), p.group(1) + p.group(2) + p.group(3))

combos = {}; cancelled = {}
for r in rows:
    k = parse(r); combos.setdefault(k, []).append([r['ward'], r['addr']])
out = {}
for k, areas in combos.items():
    cal = {}; x = START
    while x <= END:
        cats = []
        for kind, key, keys in (('home', k[0], ['burnable']), ('pla', k[1], ['plastic']), ('can', k[2], CAN), ('paper', k[3], ['paper'])):
            c = collected(kind, key, x)
            if c: cats += keys
            if c != rule(kind, key, x): cancelled.setdefault((kind, key), []).append((x.isoformat(), '収集' if c else '休み'))
        if cats: cal[x.isoformat()] = sorted(cats)
        x += dt.timedelta(1)
    out['/'.join(k)] = {'areas': areas, 'cal': cal}
print('組み合わせ:', len(out), '行:', sum(len(v['areas']) for v in out.values()), file=sys.stderr)
for k, v in sorted(cancelled.items()): print('規則からのずれ', k, sorted(set(v)), file=sys.stderr)
json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False)
