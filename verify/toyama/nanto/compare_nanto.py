# PR のコース展開 (expand_courses.mjs) と nanto_model.py の出力を、地区ごと・日ごと・グループ (B/N/R/P) で照合する。
import json, sys, collections, unicodedata
pr = json.load(open(sys.argv[1])); my = json.load(open(sys.argv[2]))
G = {'burnable': 'B', 'non_burnable': 'N', 'plastic': 'P'}
def grp(cats): return sorted({G.get(c, 'R') for c in cats})
def prcal(c):
    out = {}
    for d, v in c['cal'].items():
        cats = [x if isinstance(x, str) else x.get('category', x.get('id')) for x in v]
        if cats: out[d] = grp(cats)
    return out
region = {'fukumitsu': 'fukumitsu', 'fukuno': 'fukuno', 'inami': 'inami', 'inokuchi': 'inokuchi', 'johana': 'johana', 'kamitaira': 'kamitaira', 'taira': 'taira', 'toga': 'toga'}
used = collections.Counter(); tot = days = pairs = 0; bad = []
for cid, c in pr.items():
    pc = prcal(c); r = region[cid.split('-')[0]]
    for a in c['areas']:
        a = unicodedata.normalize("NFKC", a if isinstance(a, str) else a.get("name"))
        keys = [k for k in my['area'] if k.split('|')[0] == r and unicodedata.normalize('NFKC', k.split('|')[1].split('@')[0]) == a]
        if not keys: bad.append((cid, a, 'NOT IN MODEL')); continue
        best = None
        for k in keys:
            u = my['units'][my['area'][k]]
            ds = set(u) | set(pc)
            diff = [(d, u.get(d), pc.get(d)) for d in sorted(ds) if (u.get(d) or []) != (pc.get(d) or [])]
            if best is None or len(diff) < len(best[1]): best = (k, diff)
        used[best[0]] += 1; tot += 1
        days += len(set(my['units'][my['area'][best[0]]]) | set(pc))
        pairs += sum(len(v) for v in pc.values())
        if best[1]: bad.append((cid, a, best[0], len(best[1]), best[1][:8]))
print('areas', tot, 'days', days, 'pairs', pairs)
for b in bad: print(*b)
print('model areas not used:', [k for k in my['area'] if k not in used])
