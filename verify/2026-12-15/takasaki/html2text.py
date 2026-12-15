"""市のページ (HTML) の本文を、表のセルを ' | ' 区切りにしたテキストにする。使い方: python3 -I html2text.py <file.html>"""
import re, html, sys
s = open(sys.argv[1], encoding='utf-8').read()
i = s.find('<h1')
t = re.sub(r'<(script|style)[\s\S]*?</\1>', '', s[i:])
t = re.sub(r'</(tr|h\d|p|table|caption|li|div)>', '\n', t)
t = re.sub(r'\s*</t[dh]>\s*', ' | ', t)
t = re.sub(r'<br ?/?>', '<BR>', t)
t = re.sub(r'<a [^>]*href="([^"]*)"[^>]*>', r'[\1] ', t)
t = re.sub(r'<[^>B]+>', '', t)
t = html.unescape(t)
t = re.sub(r'\n\s*\n+', '\n', t)
j = t.find('このページに関するお問い合わせ先')
print(t[:j if j > 0 else None])
