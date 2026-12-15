"""PDF のページを画像にする。 usage: python3 -I render.py <pdf> <outdir> <dpi> <page(1-origin)>..."""
import sys
import pypdfium2 as pdfium
pdf = pdfium.PdfDocument(sys.argv[1]); out = sys.argv[2]; dpi = int(sys.argv[3])
for p in map(int, sys.argv[4:]):
    pdf[p-1].render(scale=dpi/72).to_pil().save(f"{out}/p{p}-{dpi}.png")
    print(p, pdf[p-1].get_size())
