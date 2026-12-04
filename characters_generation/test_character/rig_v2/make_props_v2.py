"""Prop artwork for the v2 gecko rig (sizes are in original-image px; the rig renders them at scale 1)."""
import os, math
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "parts_v2")
if os.path.isdir(os.path.join(OUT, "_orig")):      # refine_parts.py reads sources from _orig and rewrites parts_v2
    OUT = os.path.join(OUT, "_orig")
SS = 4
INK = (45, 23, 11, 255)


def canvas(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def S(v):
    return tuple(int(round(x * SS)) for x in v)


def finish(im, name):
    im.resize((im.size[0] // SS, im.size[1] // SS), Image.LANCZOS).save(os.path.join(OUT, name))


# ---- standing desk: top surface at y=875, floor at 1215 (image 640x344, origin = bottom centre)
W, H = 640, 344
im = canvas(W, H)
d = ImageDraw.Draw(im)
for lx in (34, W - 34 - 40):
    d.rounded_rectangle(S((lx, 40, lx + 40, H - 2)), radius=10 * SS, fill=(150, 98, 52, 255), outline=INK, width=8 * SS)
    d.rounded_rectangle(S((lx - 10, H - 18, lx + 50, H - 2)), radius=7 * SS, fill=(126, 80, 40, 255), outline=INK, width=7 * SS)
d.rounded_rectangle(S((40, 52, W - 40, 72)), radius=6 * SS, fill=(150, 98, 52, 255), outline=INK, width=7 * SS)   # apron
d.rounded_rectangle(S((4, 4, W - 4, 56)), radius=16 * SS, fill=(205, 145, 84, 255), outline=INK, width=9 * SS)
d.rounded_rectangle(S((14, 32, W - 14, 47)), radius=6 * SS, fill=(176, 118, 63, 255))
d.line(S((40, 18, W - 40, 18)), fill=(226, 176, 116, 255), width=5 * SS)
finish(im, "desk.png")

# ---- laptop seen from behind (slightly from above): lid back 400x82 + base slab 444x24
W, H = 400, 82
im = canvas(W, H)
d = ImageDraw.Draw(im)
d.rounded_rectangle(S((5, 5, W - 5, H - 5)), radius=18 * SS, fill=(214, 220, 232, 255), outline=INK, width=9 * SS)
d.rounded_rectangle(S((22, 16, W - 22, 26)), radius=5 * SS, fill=(236, 240, 247, 255))
d.rounded_rectangle(S((40, H - 22, W - 40, H - 14)), radius=4 * SS, fill=(186, 194, 209, 255))
finish(im, "lap_lid.png")

W, H = 444, 24
im = canvas(W, H)
d = ImageDraw.Draw(im)
d.rounded_rectangle(S((4, 3, W - 4, H - 3)), radius=9 * SS, fill=(160, 169, 186, 255), outline=INK, width=7 * SS)
finish(im, "lap_base.png")

W = H = 60
im = canvas(W, H)
d = ImageDraw.Draw(im)
# leaf logo
leaf = [(30 + 22 * math.cos(t) * (1 if t < math.pi else 1), 30 - 24 * math.sin(t) * abs(math.sin(t)) ** 0.2)
        for t in [i * 2 * math.pi / 60 for i in range(60)]]
d.ellipse(S((8, 8, 52, 52)), fill=(166, 227, 106, 255), outline=(102, 170, 60, 255), width=3 * SS)
d.line(S((18, 42, 42, 18)), fill=(102, 170, 60, 255), width=3 * SS)
d.ellipse(S((16, 14, 26, 24)), fill=(240, 255, 225, 255))
finish(im, "logo.png")

# ---- screen glow (radial, cyan)
W, H = 540, 440
g = Image.new("L", (W, H), 0)
gd = ImageDraw.Draw(g)
for i in range(60, 0, -1):
    t = i / 60
    a = int(150 * (1 - t) ** 1.6)
    gd.ellipse((W / 2 - W / 2 * t, H / 2 - H / 2 * t, W / 2 + W / 2 * t, H / 2 + H / 2 * t), fill=a)
g = g.filter(ImageFilter.GaussianBlur(8))
im = Image.new("RGBA", (W, H), (140, 225, 255, 0))
im.putalpha(g)
im.save(os.path.join(OUT, "glow.png"))

# ---- Z (80x80)
W = H = 84
im = canvas(W, H)
d = ImageDraw.Draw(im)
pts = [(12, 10), (72, 10), (72, 24), (34, 60), (72, 60), (72, 74), (12, 74), (12, 60), (50, 24), (12, 24)]
d.polygon([S(p) for p in pts], fill=(111, 155, 232, 255), outline=None)
d.line([S(p) for p in pts + [pts[0]]], fill=(61, 99, 184, 255), width=5 * SS, joint="curve")
finish(im, "z.png")

# ---- sleep bubble (72x72)
W = H = 72
im = canvas(W, H)
d = ImageDraw.Draw(im)
d.ellipse(S((4, 4, 68, 68)), fill=(196, 232, 255, 150), outline=(120, 176, 226, 230), width=3 * SS)
d.ellipse(S((16, 14, 30, 28)), fill=(255, 255, 255, 235))
d.ellipse(S((46, 46, 52, 52)), fill=(255, 255, 255, 180))
finish(im, "bubble.png")

# ---- sparkle (72x72) 4-point star
W = H = 72
im = canvas(W, H)
d = ImageDraw.Draw(im)
c = 36
pts = []
for i in range(8):
    ang = i * math.pi / 4 - math.pi / 2
    rr = 34 if i % 2 == 0 else 9
    pts.append((c + rr * math.cos(ang), c + rr * math.sin(ang)))
d.polygon([S(p) for p in pts], fill=(255, 214, 72, 255))
d.line([S(p) for p in pts + [pts[0]]], fill=(214, 150, 20, 255), width=3 * SS)
d.ellipse(S((c - 6, c - 6, c + 6, c + 6)), fill=(255, 252, 220, 255))
finish(im, "spark.png")

# ---- ground shadow
W, H = 600, 90
g = Image.new("L", (W, H), 0)
gd = ImageDraw.Draw(g)
gd.ellipse((30, 15, W - 30, H - 15), fill=70)
g = g.filter(ImageFilter.GaussianBlur(10))
im = Image.new("RGBA", (W, H), (40, 60, 25, 0))
im.putalpha(g)
im.save(os.path.join(OUT, "shadow.png"))

# reuse v1 tear/apple/tail
import shutil
for n in ("tear.png", "apple.png", "tail.png"):
    shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "parts", n), os.path.join(OUT, n))
print("props ok")
