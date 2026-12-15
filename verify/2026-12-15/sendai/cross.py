# HTML の一覧 (929 行) と区別 PDF (935 行) を、区 + 住所で突き合わせる。
# usage: python3 -I cross.py html_rows.json pdf_rows.json
import sys, json, re, unicodedata, collections
H = json.load(open(sys.argv[1])); P = json.load(open(sys.argv[2]))['rows']
def na(s):
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'\s+', '', s)
    return s.replace('ヶ', 'ケ').replace('~', '～').replace('〜', '～').replace('−', '-').replace('‐', '-')
def sched_h(r):
    m = re.fullmatch(r'(.)曜・(.)曜', r['home']); assert m, r
    a = re.fullmatch(r'(.)曜', r['pla']); b = re.fullmatch(r'(.)曜', r['can'])
    p = re.fullmatch(r'([12])・([34])(.)曜', r['paper']); assert a and b and p, r
    return (m.group(1) + m.group(2), a.group(1), b.group(1), p.group(1) + p.group(2) + p.group(3))
def sched_p(r):
    m = re.fullmatch(r'(.)・(.)', r['home'])
    p = re.fullmatch(r'([12])[･・]([34])(.)', r['paper'])
    if not (m and p and len(r['pla']) == 1 and len(r['can']) == 1): return None
    return (m.group(1) + m.group(2), r['pla'], r['can'], p.group(1) + p.group(2) + p.group(3))
hk = collections.defaultdict(list); pk = collections.defaultdict(list)
for r in H: hk[(r['ward'], na(r['addr']))].append(r)
for r in P: pk[(r['ward'], na(r['addr']))].append(r)
assert all(len(v) == 1 for v in hk.values())
dup = {k: v for k, v in pk.items() if len(v) > 1}
print('PDF で同じ住所が 2 行:', [(k, [sched_p(x) for x in v]) for k, v in dup.items()])
same = diff = 0
for k in sorted(set(hk) & set(pk)):
    a = sched_h(hk[k][0])
    for x in pk[k]:
        b = sched_p(x)
        if a == b: same += 1
        else: diff += 1; print('曜日の違い:', k, 'HTML', a, 'PDF', b)
print('住所が一致した行:', len(set(hk) & set(pk)), '曜日 4 区分とも同じ:', same, '違う:', diff)
oh = sorted(set(hk) - set(pk)); op = sorted(set(pk) - set(hk))
print('HTML だけ', len(oh)); [print('  H', k, sched_h(hk[k][0])) for k in oh]
print('PDF だけ', len(op)); [print('  P', k, [sched_p(x) or (x['home'], x['pla'], x['can'], x['paper']) for x in pk[k]]) for k in op]
