#!/usr/bin/env python3 -I
"""市の「ごみカレンダー」ページ (research/gomi-calendar-page.html) から、町内会 → カレンダー PDF の対応を取る。

  python3 -I areas.py <gomi-calendar-page.html> <areas.json>

出力: [{region (h2), district (h3), pdf, names: [町内会…]}]  ページの並びのまま。
"""
import sys, re, json, html

s = open(sys.argv[1], encoding='utf-8').read()
body = s[s.index('<div class="txtbox">'):s.index('<div class="acrobat">')]
out = []; region = None
for m in re.finditer(r'<h2>(.*?)</h2>|<h3>(.*?)</h3>\s*<p>(.*?)</p>\s*<ul>\s*<li><a href="\./([^"]+\.pdf)">(.*?)</a></li>\s*</ul>', body, re.S):
    if m.group(1):
        region = html.unescape(m.group(1)); continue
    names = [n.strip() for n in html.unescape(m.group(3)).split('、')]
    assert all(names), names
    out.append({'region': region, 'district': html.unescape(m.group(2)), 'pdf': m.group(4), 'link': html.unescape(m.group(5)), 'names': names})
# 取りこぼしが無いこと: h3 と PDF リンクの数が拾った数と同じ
assert len(re.findall(r'<h3>', body)) == len(out) == len(re.findall(r'\.pdf"', body)), (len(out),)
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
tot = 0
for o in out:
    tot += len(o['names']); print(o['region'], '/', o['district'], o['pdf'], len(o['names']))
print('区域 (ページの名前の延べ数)', tot, ' PDF', len({o['pdf'] for o in out}), ' 見出し', len(out))
