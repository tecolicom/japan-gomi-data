#!/usr/bin/env python3 -I
"""自分の書き起こし (cells.json = マスの文字) → 全日展開 mine.json。あわせて
  (1) 2 通り目の読み (colors.json = アイコンの色) とマス単位で比べる
  (2) PDF 下半分の規則の文 (rules.json) を暦に展開して、マスの実日付と比べ、ずれを列挙する
  (3) 町別地区検索一覧 (towns.json) から地区 → 町名を付ける
使い方: python3 -I expand.py cells.json colors.json rules.json towns.json <chars のディレクトリ> mine.json
"""
import sys, os, json, re, datetime, collections, unicodedata

cells, colors, rules, towns = [json.load(open(p)) for p in sys.argv[1:5]]
chars_dir, outp = sys.argv[5], sys.argv[6]
N = lambda s: unicodedata.normalize('NFKC', s)

# 資料の品目名 → schema/categories.yaml のキー (自分で対応させた。taxonomy.yaml の割り当てと後で比べる)
SHORT = {'可燃': 'burnable', 'プラ': 'plastic', '紙類': 'paper', '金・ガ': 'metal', 'ペット': 'pet_bottle', '埋立': 'non_burnable', '水銀': 'hazardous'}
LEGEND_SHORT = {'可燃ごみ': '可燃', 'プラスチック製容器包装': 'プラ', '紙類': '紙類', '金物・ガラス類': '金・ガ', 'ペットボトル': 'ペット', '埋立ごみ': '埋立', '水銀ごみ': '水銀'}
ITEM = {'缶類': 'beverage_can', '金物・ガラス類': 'metal', '埋立': 'non_burnable', '水銀': 'hazardous', '粗大ごみ': 'oversized',
        'ペットボトル': 'pet_bottle', 'プラスチック製容器包装': 'plastic', '紙類': 'paper', 'びん類': 'glass_bottle'}
PANEL = {'可燃ごみ': 'burnable', 'プラスチック製容器包装': 'plastic', '紙類': 'paper', '金物・ガラス類': 'metal', '埋立ごみ': 'non_burnable',
         '水銀ごみ': 'hazardous', 'ペットボトル': 'pet_bottle', 'びん類': 'glass_bottle', '缶類': 'beverage_can', '粗大ごみ': 'oversized'}
WD = '月火水木金土日'
START, END = datetime.date(2026, 4, 1), datetime.date(2027, 3, 31)
ALL = [START + datetime.timedelta(days=i) for i in range((END - START).days + 1)]
assert len(ALL) == 365

def nth(d): return (d.day - 1) // 7 + 1

def nakajima_legend(name):
    """中島地域の凡例: 「第n曜ごみ」(17pt) の右の 9.7pt の品目の並び。行は近いほうの見出しに付ける"""
    ch = [c for c in json.load(open(os.path.join(chars_dir, name + '.json')))['chars'] if 28 < c['top'] < 100 and 280 < c['x0'] < 610 and c['text'].strip()]
    heads = collections.OrderedDict()
    for c in ch:
        if abs(c['size'] - 17) < 0.6: heads.setdefault(round(c['top']), []).append(c)
    heads = [(t, ''.join(c['text'] for c in sorted(v, key=lambda c: c['x0']))) for t, v in sorted(heads.items())]
    lines = collections.defaultdict(list)
    for c in ch:
        if abs(c['size'] - 9.69) < 0.2: lines[round(c['top'])].append(c)
    out = collections.OrderedDict((h, '') for t, h in heads)
    for t, v in sorted(lines.items()):
        h = min(heads, key=lambda x: abs(x[0] - t + 4))[1]
        out[h] += ''.join(c['text'] for c in sorted(v, key=lambda c: c['x0']))
    res = {}
    for h, s in out.items():
        if h == '可燃ごみ': assert s == ''; continue
        m = re.fullmatch(r'第(\d)(.)曜ごみ', N(h)); assert m, h
        items = [x for x in s.split('、') if x]
        res[f'第{m.group(1)}{m.group(2)}'] = [ITEM[x] for x in items]   # 知らない品目なら KeyError で止まる
    return res

def rule_dates(title, rule, shoseki=False):
    """規則の文 → 日付の集合。読めない文なら止まる"""
    r = rule
    m = re.fullmatch(r'毎週(.)・(.)', r)
    if m: return {d for d in ALL if WD[d.weekday()] in m.groups()}
    m = re.fullmatch(r'毎週(.)曜日', r)
    if m: return {d for d in ALL if WD[d.weekday()] == m.group(1)}
    m = re.fullmatch(r'毎月の第(\d)(.)曜日', r)
    if m: return {d for d in ALL if WD[d.weekday()] == m.group(2) and nth(d) == int(m.group(1))}
    m = re.fullmatch(r'第(\d)・第(\d)(.)曜日', r)
    if m: return {d for d in ALL if WD[d.weekday()] == m.group(3) and nth(d) in (int(m.group(1)), int(m.group(2)))}
    parts = re.findall(r'((?:\d+・)*\d+)月の第(\d)(.)曜日', r)
    if parts and ''.join(f'{a}月の第{b}{c}曜日' for a, b, c in parts) == r:
        s = set()
        for ms, n, w in parts:
            s |= {d for d in ALL if d.month in map(int, ms.split('・')) and WD[d.weekday()] == w and nth(d) == int(n)}
        return s
    parts = re.findall(r'第(\d)(.)曜日', r)
    if parts and ''.join(f'第{a}{b}曜日' for a, b in parts) == r:
        return {d for d in ALL if any(WD[d.weekday()] == w and nth(d) == int(n) for n, w in parts)}
    raise ValueError((title, rule))

mine = {}; ab_cells = ab_mis = 0; rule_dev = []; tot_rule_days = 0
for name, r in cells.items():
    island = any(v['text'].startswith('第') for v in r['days'].values())
    leg = nakajima_legend(name) if island else None
    cal = {}; closed = []
    for day, v in r['days'].items():
        t = v['text']
        if t == '': continue
        if t == '休止': closed.append(day); continue
        if island:
            if t == '可燃': cal[day] = ['burnable']
            else:
                m = re.fullmatch(r'(第\d.)(振替)?', N(t)); assert m, (name, day, t)
                cal[day] = sorted(leg[m.group(1)])
        else:
            cal[day] = [SHORT[t]]
    # (1) 色との比較
    lg = dict((c, n_) for n_, c in colors[name]['legend'])
    for day, v in r['days'].items():
        cv = colors[name]['days'][day]
        cc = {k: x for k, x in cv['c'].items() if k != 'red'}
        best = max(cc, key=cc.get)
        thr = 30 if cv['split'] else 150
        if cc[best] >= thr:
            nm = lg[best]
            b = LEGEND_SHORT[nm] if not island or nm == '可燃ごみ' else re.fullmatch(r'(第\d.)曜ごみ', N(nm)).group(1)
        elif cv['corners'] >= 20: b = '休止'
        else: b = ''
        assert not (cc[best] >= thr and cv['corners'] >= 20), (name, day)
        a = N(v['text']).replace('振替', '')
        ab_cells += 1
        if a != b: ab_mis += 1; print('A/B 食い違い', name, day, repr(a), repr(b), cc)
    # (2) 規則との比較
    rl = dict(rules[name]); rl.pop('お問合せ先', None)
    if not island: assert rl.pop('粗大ごみ') == '戸別収集年6回'
    bycat = collections.defaultdict(set)
    for day, cs in cal.items():
        for c in cs: bycat[c].add(datetime.date.fromisoformat(day))
    assert set(PANEL[t] for t in rl) == set(bycat), (name, set(rl), set(bycat))
    for title, rule in rl.items():
        k = PANEL[title]
        if rule.startswith('隔週の'):
            w = re.fullmatch(r'隔週の(.)曜日', rule).group(1)
            continue   # 下でまとめて
        exp = rule_dates(title, rule); got = bycat[k]
        tot_rule_days += len(exp | got)
        for d in sorted(exp ^ got):
            rule_dev.append((name, r['title'], title, rule, d.isoformat(), '規則にあり暦に無い' if d in exp else '暦にあり規則に無い', r['days'][d.isoformat()]['text']))
    if not island:
        assert rl['紙類'] == rl['金物・ガラス類']
        w = re.fullmatch(r'隔週の(.)曜日', rl['紙類']).group(1)
        seq = [(d, [c for c in cal.get(d.isoformat(), []) if c in ('paper', 'metal')]) for d in ALL if WD[d.weekday()] == w]
        prev = None
        for d, cs in seq:
            tot_rule_days += 1
            assert len(cs) <= 1 and set(cal.get(d.isoformat(), [])) <= {'paper', 'metal'}, (name, d)
            exp = None if prev is None else ('metal' if prev == 'paper' else 'paper')
            if not cs:
                rule_dev.append((name, r['title'], '紙類/金物・ガラス類', rl['紙類'], d.isoformat(), f'隔週の番 ({exp}) だが暦に無い', r['days'][d.isoformat()]['text']))
            elif exp and cs[0] != exp:
                rule_dev.append((name, r['title'], '紙類/金物・ガラス類', rl['紙類'], d.isoformat(), f'隔週の番は {exp} だが暦は {cs[0]}', r['days'][d.isoformat()]['text']))
            if exp or cs: prev = cs[0] if cs else exp   # 休止の日も番は進む、と仮に置いてずれを見る
        for k in ('paper', 'metal'):
            for d in bycat[k]:
                if WD[d.weekday()] != w: rule_dev.append((name, r['title'], k, rl['紙類'], d.isoformat(), '隔週の曜日でない日', ''))
    # (3) 地区と町名
    title = r['title']
    mine[name] = dict(title=title, island=island, cal=cal, closed=sorted(closed), legend=leg, notes=r['notes'])

# 表題が 2 行の 1 本 (吉木・饒・畑里・中島粟井)
print('2 行の表題:', {n: v['title'] for n, v in mine.items() if '／' in v['title']})
chiku_all = sorted({t['chiku'] for t in towns})
used = collections.Counter()
for name, v in mine.items():
    if v['island']: v['areas'] = []; v['chiku'] = []; continue
    assert v['title'].endswith('地区') and '／' not in v['title']
    ck = v['title'][:-2].split('・')
    for c in ck:
        if c not in chiku_all: print('表題の地区が町別地区検索一覧に無い:', name, c); continue
        used[c] += 1
    v['chiku'] = ck
    v['areas'] = [dict(name=t['name'], kana=t['kana'], chiku=t['chiku']) for t in towns if t['chiku'] in ck]
assert set(used) == set(chiku_all) and set(used.values()) == {1}, (set(chiku_all) - set(used), used)
json.dump(mine, open(outp, 'w'), ensure_ascii=False)
print('A/B: マス', ab_cells, '食い違い', ab_mis)
print('収集日', sum(len(v['cal']) for v in mine.values()), '(日付,品目) 組', sum(len(c) for v in mine.values() for c in v['cal'].values()), '休止', sum(len(v['closed']) for v in mine.values()))
print('規則と比べた (日付,品目)', tot_rule_days, 'ずれ', len(rule_dev))
cnt = collections.Counter((x[4], x[5].split('(')[0].split('は ')[0]) for x in rule_dev)
for k, n in sorted(cnt.items()): print('  ', k, n)
for x in rule_dev: print('   ', x)
