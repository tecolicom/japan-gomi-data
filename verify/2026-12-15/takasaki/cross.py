"""町内会別ごみ収集表 (mine.json) と年間収集カレンダー (cal.json) を、PR を見ずに互いに突き合わせる。

使い方: python3 -I cross.py <mine.json> <cal.json>

1. 日付: カレンダーのまとまりごとに、そこに載る町内会の表の行を引き、表の規則から展開した
   燃やせないごみの日 (吉井の右の表は資源物 (紙類・ペットボトル) の日) とカレンダーの 24 マスを比べる。
2. 割り当て: 町内会 (町名 + 括弧の区分) ごとに (燃やせるごみの曜日, 第n曜日) を比べる。
   書き方が違って機械的に対応が取れない名前は一覧にして人が見る。
"""
import sys, json, re, unicodedata
WD = '月火水木金土日'

def norm(s):
    s = s.replace('(cid:7708)', '鞘')
    s = unicodedata.normalize('NFKC', s)
    s = s.replace('ー丁目', '一丁目').replace('·', '・').replace('､', '、').replace(' ', '').replace('\n', '')
    return s

def items(cell):
    """'相生町(1)、(2)' → ['相生町(1)', '相生町(2)']。丁目の並びも町名を補う"""
    cell = norm(cell)
    cell = re.sub(r'\(例\).*$', '', cell)
    cell = cell.replace(')(', ')、(')
    cell = re.sub(r'(?<=、)(\d+区)', r'金古\1', cell)  # 群馬「金古1区、2区、…、5区」
    # 括弧の中の読点は区切りにしない
    parts = []; depth = 0; cur = ''
    for ch in cell:
        if ch == '(': depth += 1
        if ch == ')': depth -= 1
        if ch == '、' and depth == 0: parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    out = []; base = town = None
    for p in parts:
        if not p: continue
        # 「片岡町一丁目・二丁目・三丁目」「(一丁目・二丁目・三丁目・四丁目)」を割る
        m = re.fullmatch(r'(.+?町)\(?((?:西?[一二三四五]丁目・)+西?[一二三四五]丁目)\)?', p)
        if m:
            base = town = m.group(1)
            out += [base + x for x in m.group(2).split('・')]; continue
        m = re.fullmatch(r'(西?[一二三四五]丁目)(.*)', p)
        if m and base:
            out.append(town + p); base = town + m.group(1) if m.group(2) else town; continue
        if p.startswith('('):
            assert base, cell
            out.append(base + p); continue
        m = re.match(r'(.+?町西?[一二三四五]丁目)\(', p)
        if m: sub = m.group(1)
        else: sub = None
        m = re.match(r'(.+?[町])(?=[一二三四五]丁目|\(|$|[^一-龥ぁ-んァ-ヶ])', p)
        base = m.group(1) if m else re.sub(r'\(.*$', '', p)
        town = base
        if sub: base = sub
        out.append(p)
    return out

mine = json.load(open(sys.argv[1])); cal = json.load(open(sys.argv[2]))
A = {}  # (region, item) -> row
for r in mine['rows']:
    for it in items(r['cell']):
        k = (r['region'], it)
        assert k not in A, k
        A[k] = r
def sched(r):
    return ('・'.join(WD[w] for w in r['burn']), '・'.join(map(str, r['nb']['n'])) + WD[r['nb']['wd']] + '曜')

# 1. 日付
ALIAS = {}  # (region, カレンダーの名前) -> 表の名前。目で対応を決めたもの (下の一覧を見て足した)
if len(sys.argv) > 3:
    ALIAS = {tuple(k.split('|')): v for k, v in json.load(open(sys.argv[3])).items()}
B = {}
cells = bad = 0; unmatched = []; calonly = []; usedA = set()
for b in cal:
    names = items('、'.join(x.strip().rstrip('、') for x in b['names_raw'])) if b['region'] == '高崎' else [norm(x) for x in b['names_raw']]
    res = b['label'].startswith('資源')
    lab = b['label'].replace('資源 ', '')
    got = sorted(d['date'] for d in b['dates'] if d['date'])
    rows = []
    if res:
        want_res = lab
        rows = [r for r in mine['rows'] if r['region'] == '吉井' and '・'.join(WD[w] for w in r['burn']) == b['burn']]
        for r in rows:
            assert '・'.join(map(str, r['res']['rule']['n'])) + WD[r['res']['rule']['wd']] + '曜' == lab, r['cell']
    for n in names:
        B[(b['region'], n)] = (b['burn'], lab)
        ks = [(b['region'], x) for x in ALIAS.get((b['region'], n), [n])]
        if not ks: calonly.append((b['region'], n, b['burn'], lab))
        for k in ks:
            if k in A: rows.append(A[k]); usedA.add(k)
            else: unmatched.append((b['region'], n, b['burn'], lab))
    for r in rows:
        cat = 'paper' if res else 'non_burnable'
        exp = sorted(d for d, cs in r['cal'].items() if cat in cs)
        cells += 24
        if exp != got:
            bad += 1; print('日付の不一致', b['region'], b['burn'], b['label'], r['cell'], sorted(set(exp) ^ set(got)))
        if not res and sched(r) != (b['burn'], lab):
            bad += 1; print('割り当ての不一致', b['region'], r['cell'], '表', sched(r), 'カレンダー', (b['burn'], lab))
print(f'表の行とカレンダーのまとまりの照合: 延べ {cells // 24} 組 × 24 マス、不一致 {bad}')
print('カレンダーにあって表に同じ書き方の無い名前', len(unmatched))
for u in unmatched: print('  ', u)
print('カレンダーだけにある名前 (alias.json で対応なしとしたもの)', calonly)
onlyA = [k for k in A if k not in usedA and k[0] not in ('倉渕', '新町')]
print('表にあってカレンダーに同じ書き方の無い名前', len(onlyA))
for k in onlyA: print('  ', k, sched(A[k]))
