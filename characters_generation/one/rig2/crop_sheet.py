"""crop each cell of a riv_render_sprites sheet to a box (artboard px, 1000x1000) and tile them.
usage: python crop_sheet.py sheet.png out.png x0 y0 x1 y1 [cols]"""
import json, sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
x0, y0, x1, y1 = map(int, sys.argv[3:7])
cols = int(sys.argv[7]) if len(sys.argv) > 7 else 4
m = json.load(open(src[:-4] + ".json"))
im = Image.open(src).convert("RGB")
cw, ch = m["cellW"], m["cellH"]
sc = cw / 1000
cells = []
for i in range(m["count"]):
    cx, cy = (i % m["cols"]) * cw, (i // m["cols"]) * ch
    cells.append(im.crop((int(cx + x0 * sc), int(cy + y0 * sc), int(cx + x1 * sc), int(cy + y1 * sc))))
w, h = cells[0].size
rows = (len(cells) + cols - 1) // cols
o = Image.new("RGB", (w * cols, h * rows), "white")
for i, c in enumerate(cells):
    o.paste(c, ((i % cols) * w, (i // cols) * h))
o.save(out)
print(o.size)
