"""Inventory actual PDF objects; do not infer readability from screenshots."""
import json
from pathlib import Path
import pdfplumber
cache = Path(__file__).parent / 'cache'
rows = json.loads((cache / 'sources.json').read_text())
for row in rows:
    with pdfplumber.open(cache / (row['slug'] + '.pdf')) as pdf:
        row['pages'] = [dict(chars=len(p.chars), lines=len(p.lines), rects=len(p.rects), curves=len(p.curves), images=len(p.images)) for p in pdf.pages]
print(json.dumps(rows, ensure_ascii=False, indent=2))
