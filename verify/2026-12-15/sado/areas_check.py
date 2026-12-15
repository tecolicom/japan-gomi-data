#!/usr/bin/env python3 -I
"""PR の areas (name / note / yomi / machiaza_id) を、案内ページ 79776.html の「地区の範囲」と
同梱 ABR 町字マスター (pref15、佐渡市 152242) に突き合わせる。

usage: areas_check.py <PR worktree> <79776.html> <mine.json>
"""
import sys, zipfile, csv, io, glob, re, collections, html, json
root, page, mine = sys.argv[1], open(sys.argv[2], encoding='utf-8').read(), json.load(open(sys.argv[3]))


def kana(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)


z = zipfile.ZipFile(root + '/data/abr/mt_town_fullset_pref15.csv.zip')
rows = [r for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), encoding='utf8')) if r['lg_code'] == '152242']
abr = {}
for r in rows:
    abr[r['machiaza_id']] = dict(oaza=r['oaza_cho'], chome=r['chome'], koaza=r['koaza'],
                                 name=(r['oaza_cho'] or '') + (r['chome'] or '') + (r['koaza'] or ''),
                                 yomi=kana((r['oaza_cho_kana'] or '') + (r['chome_kana'] or '') + (r['koaza_kana'] or '')))
oaza = collections.defaultdict(list)
for i, a in abr.items():
    if i.endswith('000'):
        oaza[a['oaza']].append(i)
print('ABR 佐渡市', len(abr), '行、大字・町 (ID の下 3 桁 000)', sum(len(v) for v in oaza.values()), '、名前の種類', len(oaza))

# 案内ページ
t = page[page.find('<table'):page.rfind('</table>')]
districts = {}
for r in re.findall(r'<tr.*?</tr>', t, re.S):
    m = re.search(r'href="/uploaded/attachment/(\d+\.pdf)"[^>]*>(.*?)</a>', r, re.S)
    if not m:
        continue
    name = re.sub(r'\s*\[PDF.*', '', html.unescape(re.sub(r'<[^>]+>', '', m.group(2)))).strip()
    rng = html.unescape(re.sub(r'<[^>]+>', '', re.findall(r'<td.*?</td>', r, re.S)[-1])).strip()
    parts, depth, cur = [], 0, ''
    for ch in rng:
        depth += ch in '（('
        depth -= ch in '）)'
        if ch == '、' and depth == 0:
            parts.append(cur); cur = ''
        else:
            cur += ch
    parts.append(cur)
    districts[name] = (m.group(1), parts, rng)

# PR の course YAML (areas の所だけ読む)
courses = {}
for f in sorted(glob.glob(root + '/municipalities/niigata/sado/2026-04--2027-03/course-*.yaml')):
    c = re.search(r'course-([\w-]+)\.yaml', f).group(1)
    areas, cur, cname, src = [], None, None, None
    for line in open(f, encoding='utf8'):
        m = re.match(r'  course_name_ja: (.*)', line)
        if m:
            cname = m.group(1).strip('"\'')
        m = re.match(r'    source_url: (.*)', line)
        if m:
            src = m.group(1).strip()
        m = re.match(r'    - name: (.*)', line)
        if m:
            cur = dict(name=m.group(1).strip('"\'')); areas.append(cur); continue
        m = re.match(r'      (yomi|machiaza_id|note): (.*)', line)
        if m and cur is not None:
            cur[m.group(1)] = m.group(2).strip('"\'')
        if line.startswith('rules:'):
            break
    courses[c] = (cname, src, areas)

tot = bad = 0
allareas = []
for c, (cname, src, areas) in courses.items():
    matsu = cname.endswith('のうち松ヶ崎')
    base = cname[:-6] if matsu else cname
    pdf, parts, rng = districts[base]
    if not src.endswith('/' + pdf):
        bad += 1; print('!! source_url が案内ページのリンクと違う', c, src, pdf)
    if matsu:
        exp = ['松ヶ崎']
    else:
        exp = [p for p in parts if not (p == '松ヶ崎' and base == '畑野地区（長谷～猿八）')]
    # 作者は「name（note）」に分けているので、name + （note の先頭） で元の文字列に戻して比べる
    got = []
    for a in areas:
        allareas.append((c, a))
        n = a['name']
        note = a.get('note', '')
        got.append((n, note))
    tot += len(areas)
    names = sorted(n for n, _ in got)
    def strip(p):
        return re.sub(r'[（(].*', '', p).replace('の一部地区', '').replace('地区の一部', '')
    expn = sorted(strip(p) for p in exp)
    if names != expn:
        bad += 1
        print('!! 区域名の過不足', c, '案内のみ', sorted(set(expn) - set(names)), 'PR のみ', sorted(set(names) - set(expn)))
    for p in exp:
        if strip(p) != p:
            a = [x for x in areas if x['name'] == strip(p)]
            print(f'   括弧・一部: {c} 案内「{p}」→ PR', [(x['name'], x.get('note')) for x in a])
print('コース', len(courses), 'area', tot, '区域名の過不足のあるコース', bad)

# ABR
nid = nbad = 0
for c, a in allareas:
    if 'machiaza_id' in a:
        nid += 1
        lg, mid = a['machiaza_id'].split('-')
        r = abr.get(mid)
        if lg != '152242' or not r:
            nbad += 1; print('!! ID が ABR に無い', c, a); continue
        nm = r['name'].replace('ケ', 'ヶ')
        an = a['name'].replace('ケ', 'ヶ')
        if r['yomi'] != a.get('yomi'):
            nbad += 1; print('!! yomi が ABR と違う', c, a, r)
        if nm != an:
            print(f'   名前が ABR と違う (冠など): {c} {a["name"]} → ABR {r["name"]} ({r["yomi"]})')
            # 同名の町字が ABR に別にあるか
        cands = [i for n, ids in oaza.items() for i in ids if n.replace('ケ', 'ヶ') == an or n.replace('ケ', 'ヶ').endswith(an)]
        if len(cands) > 1:
            print(f'   候補が複数: {c} {a["name"]} → 付いた {mid} {r["name"]}; ABR の候補',
                  [(i, abr[i]['name'], abr[i]['yomi']) for i in cands])
    elif 'yomi' in a:
        nbad += 1; print('!! yomi だけある', c, a)
print('machiaza_id あり', nid, '/', len(allareas), '誤り', nbad)
print('--- ID の無い area と、ABR で名前の末尾が一致する町字')
for c, a in allareas:
    if 'machiaza_id' not in a:
        an = a['name'].replace('ケ', 'ヶ')
        cands = [(abr[i]['name'], abr[i]['yomi']) for n, ids in oaza.items() for i in ids if n.replace('ケ', 'ヶ').endswith(an) or an.endswith(n.replace('ケ', 'ヶ'))]
        print(f'   {c} {a["name"]}', cands if cands else '')
# 同じ ID が複数の area に付いていないか
ids = collections.Counter(a['machiaza_id'] for _, a in allareas if 'machiaza_id' in a)
for i, n in ids.items():
    if n > 1:
        print('同じ ID が複数', i, abr[i.split('-')[1]]['name'], [(c, a['name'], a.get('note', '')[:12]) for c, a in allareas if a.get('machiaza_id') == i])
# PDF の表題と案内ページの範囲の違い
print('--- PDF の表題 (mine.json) と案内ページ')
for name, (pdf, parts, rng) in districts.items():
    print(pdf, name); print('    案内:', rng); print('    PDF :', mine[pdf]['title'])
