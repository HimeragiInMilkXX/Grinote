"""combine batch sprite sheets (dirs) into one review image: one row per animation, cells cropped to box."""
import json, sys
from PIL import Image, ImageDraw
out = sys.argv[1]; x0, y0, x1, y1 = map(int, sys.argv[2:6]); dirs = sys.argv[6:]
rows = []
for d in dirs:
    import glob
    png = glob.glob(d + "/*.sprites.png")[0]
    m = json.load(open(png[:-4] + ".json"))
    im = Image.open(png).convert("RGB")
    cw = m["cellW"]; sc = cw / 1000
    cells = []
    for i in range(m["count"]):
        cx, cy = (i % m["cols"]) * cw, (i // m["cols"]) * m["cellH"]
        c = im.crop((int(cx + x0 * sc), int(cy + y0 * sc), int(cx + x1 * sc), int(cy + y1 * sc)))
        h = 330; c = c.resize((int(c.width * h / c.height), h))
        cells.append(c)
    row = Image.new("RGB", (sum(c.width for c in cells), 330), "white")
    x = 0
    for c in cells:
        row.paste(c, (x, 0)); x += c.width
    ImageDraw.Draw(row).text((4, 4), d.split("/")[-1], fill=(255, 0, 0))
    rows.append(row)
o = Image.new("RGB", (max(r.width for r in rows), 330 * len(rows)), "white")
for i, r in enumerate(rows):
    o.paste(r, (0, 330 * i))
o.save(out); print(o.size)
