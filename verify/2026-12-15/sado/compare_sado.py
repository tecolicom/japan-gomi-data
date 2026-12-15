#!/usr/bin/env python3 -I
"""自分の書き起こし (mine.json = PDF ごとの全日の暦) と PR 側の全日展開 (yaml.json) を比べる。

  - 案内ページ 79776.html の表から「地区名 → PDF → 地区の範囲」を読む (作者の表は使わない)
  - PR のコースは course_name_ja (= 案内ページの地区名) で PDF に結ぶ
  - 「…のうち松ヶ崎」は 58101.pdf の暦から古紙回収を偶数月だけ外したもの
    (凡例「第3水曜日 ※松ヶ崎地区は奇数月」)
  - (日付, 種別) を 365 日 × コースで全部比べる。区域名は案内ページの読点区切りと比べる

使い方: compare_sado.py mine.json 79776.html yaml.json [--mutate]
"""
import sys, json, re, html, datetime, collections

mine = json.load(open(sys.argv[1]))
page = open(sys.argv[2], encoding='utf-8').read()
pr = json.load(open(sys.argv[3]))

# 案内ページの表
t = page[page.find('<table'):page.rfind('</table>')]
rows = re.findall(r'<tr.*?</tr>', t, re.S)
districts = {}
for r in rows:
    m = re.search(r'href="/uploaded/attachment/(\d+\.pdf)"[^>]*>(.*?)</a>', r, re.S)
    if not m:
        continue
    name = re.sub(r'\s*\[PDF.*', '', html.unescape(re.sub(r'<[^>]+>', '', m.group(2)))).strip()
    tds = re.findall(r'<td.*?</td>', r, re.S)
    rng = html.unescape(re.sub(r'<[^>]+>', '', tds[-1])).strip()
    # 括弧の外の読点で区切る
    parts, depth, cur = [], 0, ''
    for ch in rng:
        if ch in '（(':
            depth += 1
        if ch in '）)':
            depth -= 1
        if ch == '、' and depth == 0:
            parts.append(cur)
            cur = ''
        else:
            cur += ch
    parts.append(cur)
    districts[name] = (m.group(1), parts)
assert len(districts) == 32 and len(set(v[0] for v in districts.values())) == 32
assert set(v[0] for v in districts.values()) == set(mine)

if '--mutate' in sys.argv:   # 比較が効いていることの確認: PR 側を 1 日書き換える
    pr['mano-3']['cal'].setdefault('2026-07-15', []).append('paper')
    pr['ogi']['cal'].pop('2026-10-17')

D0 = datetime.date(2026, 4, 1)
ALL = [(D0 + datetime.timedelta(i)).isoformat() for i in range(365)]
ndays = nmis = npairs = 0
used = collections.Counter()
area_total = 0
for c, v in sorted(pr.items()):
    name = v['name']
    matsu = name.endswith('のうち松ヶ崎')
    base = name[:-len('のうち松ヶ崎')] if matsu else name
    if base not in districts:
        print('!! 案内ページに無い地区名', c, name)
        continue
    pdf, parts = districts[base]
    used[pdf] += 1
    cal = {d: set(x) for d, x in mine[pdf]['cal'].items()}
    if matsu:
        for d in cal:
            if int(d[5:7]) % 2 == 0:
                cal[d].discard('paper')
    extra = set(v['cal']) - set(ALL)
    if extra:
        print('!! 収録期間の外の日', c, sorted(extra))
    for d in ALL:
        ndays += 1
        a, b = cal[d], set(v['cal'].get(d, []))
        npairs += len(a)
        if a != b:
            nmis += 1
            print(f'不一致 {c} ({pdf}) {d} 資料={sorted(a)} PR={sorted(b)}')
    # 区域
    if matsu:
        exp = ['松ヶ崎']
    else:
        exp = list(parts)
        if base + 'のうち松ヶ崎' in [x['name'] for x in pr.values()]:
            exp.remove('松ヶ崎')
    area_total += len(v['areas'])
    v['_exp'] = exp
    v['_pdf'] = pdf
print(f'コース {len(pr)}、PDF {len(used)} 本 (2 コースになる PDF: {[k for k, n in used.items() if n > 1]})')
print(f'日枠 {ndays}、資料側の (日付, 種別) の組 {npairs}、不一致 {nmis}')
print(f'PR の area 合計 {area_total}、案内ページの範囲の合計 {sum(len(p) for _, p in districts.values())}')
json.dump({c: {'pdf': v['_pdf'], 'expected': v['_exp'], 'pr_areas': v['areas'], 'pr_notes': v['notes']}
           for c, v in pr.items() if '_exp' in v}, open('/dev/stdout', 'w') if '--dump-areas' in sys.argv else open('/dev/null', 'w'),
          ensure_ascii=False, indent=1)
