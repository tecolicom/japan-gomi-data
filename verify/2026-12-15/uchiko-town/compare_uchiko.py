#!/usr/bin/env python3
"""自分の書き起こし (mine.json = expand.py) と PR の全日展開 (yaml.json) を比べる。

  python3 -I compare_uchiko.py mine.json yaml.json [--tamper]

- 区域ごと: 所属コース (私のまとまり ↔ PR の course が 1 対 1 になるか)
- コースごと: 2026-01-01〜12-31 の 365 日の (日付, 種別キー) の全組
品目 → 種別キーは PR の taxonomy.yaml の説明どおり (当て方の妥当性は REPORT で別に述べる)。
--tamper: PR 側の 1 日を書き換えて不一致が出ることを確かめる。
"""
import sys, json, datetime, unicodedata, re

KEY = {'namagomi': ['kitchen'], 'moeru': ['burnable'], 'koshi': ['paper'], 'kan': ['beverage_can'],
       'bin_pet_tray_nuno': ['glass_bottle', 'pet_bottle', 'plastic', 'cloth'], 'moenai': ['non_burnable']}
def N(s):
    s = re.sub(r'\s+', '', unicodedata.normalize('NFKC', s))
    return s.replace('(', '（').replace(')', '）').replace('[', '［').replace(']', '］').replace('~', '〜')
# 私の区域名 → PR の区域名 (粒度・書き方だけが違うもの。REPORT に列挙)
ALIAS = {
    '満穂（論田・河内・石畳）': ['満穂（論田）', '満穂（河内）', '満穂（石畳）'],
    '20区の元・堀川医院の道路向かいの収集場所': ['20区（元・堀川医院の道路向かいの収集場所）'],
}
mine = json.load(open(sys.argv[1])); pr = json.load(open(sys.argv[2]))
if '--tamper' in sys.argv:
    c = pr['oze-7']['cal']; c['2026-08-15'] = c.pop('2026-08-22'); print('[tamper] oze-7 8/22 → 8/15')
    pr['oda-1']['cal']['2026-05-05'] = ['burnable'] if False else pr['oda-1']['cal'].get('2026-05-05', []) + ['paper']; print('[tamper] oda-1 5/5 に paper')
    pr['uchiko-5']['areas'].append('21区'); pr['uchiko-5']['notes'].append(''); print('[tamper] uchiko-5 に 21区')

pa = {}
dup = []
for c, v in pr.items():
    for a in v['areas']:
        n = N(a if isinstance(a, str) else a['name'])
        key = (c.split('-')[0], n)
        if key in pa: dup.append(key)
        pa.setdefault(key, []).append(c)
m2c = {}; nbad = 0; seen = set(); nalias = 0
for aid, v in mine.items():
    cs = set()
    for a in v['areas']:
        names = ALIAS.get(a, [a]); nalias += a in ALIAS
        for n in names:
            key = (v['pdf'], N(n)); seen.add(key)
            if key not in pa: print('PR に無い区域', key); nbad += 1; continue
            cs.update(pa[key])
    if len(cs) != 1: print('区域の所属が割れる', aid, cs); nbad += 1
    m2c[aid] = sorted(cs)[0] if cs else None
for key in pa:
    if key not in seen: print('資料 (私の読み) に無い PR の区域', key, pa[key]); nbad += 1
assert len(set(m2c.values())) == len(m2c) == len(pr) or nbad, m2c
print(f'区域: 私 {sum(len(v["areas"]) for v in mine.values())} / PR {sum(len(v["areas"]) for v in pr.values())} (書き方だけ違う {nalias})、重複 {dup}、過不足・所属違い {nbad}')

d0 = datetime.date(2026, 1, 1)
days = [(d0 + datetime.timedelta(i)).isoformat() for i in range(365)]
assert days[-1] == '2026-12-31'
tot = pairs = bad = cd = 0
for aid, v in mine.items():
    c = m2c[aid]
    if c is None: continue
    pc = pr[c]['cal']
    assert not pr[c].get('unknown'), (c, pr[c]['unknown'])
    out = sorted(set(pc) - set(days)); assert not out, ('期間外', c, out[:5])
    nb = 0
    for d in days:
        a = {k for cat in v['cal'].get(d, []) for k in KEY[cat]}; b = set(pc.get(d, []))
        tot += 1; pairs += len(a | b); cd += bool(a | b)
        if a != b:
            nb += 1; print('不一致', aid, c, d, '資料だけ', sorted(a - b), 'PR だけ', sorted(b - a))
    bad += nb
    print(f"{aid} -> {c} {pr[c]['name']}: 収集日 資料 {len(v['cal'])} / PR {len(pc)}  不一致 {nb}")
print(f'暦: {len(mine)} コース × {len(days)} 日 = {tot} 日 (収集日 延べ {cd}、(日付, 種別) {pairs} 組)、不一致 {bad} 日')
