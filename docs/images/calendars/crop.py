import sys
from PIL import Image, ImageChops
for p in sys.argv[1:]:
    im = Image.open(p).convert('RGB')
    bg = Image.new('RGB', im.size, (255, 255, 255))
    box = ImageChops.difference(im, bg).getbbox()
    im.crop((0, 0, im.width, min(im.height, box[3] + 48))).save(p)
    print(p, im.size, '->', (im.width, box[3] + 48))
