import sys, os
from PIL import Image, ImageDraw

OUT = sys.argv[1]
SS = 4  # supersampling
SKIN = (151, 201, 58, 255)
INK = (58, 32, 16, 255)


def canvas(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def finish(im, name):
    w, h = im.size[0] // SS, im.size[1] // SS
    im.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, name))


def S(v):
    if isinstance(v, (list, tuple)):
        return [S(x) for x in v] if isinstance(v[0], (list, tuple)) else tuple(x * SS for x in v)
    return v * SS


# ---- eyelid: skin ellipse + lash line at the bottom edge (178 x 182 px)
im = canvas(178, 182)
d = ImageDraw.Draw(im)
d.ellipse(S((0, 0, 178, 182)), fill=SKIN)
d.rounded_rectangle(S((46, 157, 132, 166)), radius=4 * SS, fill=INK)
finish(im, "lid.png")

# ---- mouth covers (204 x 149 px): green top, cream bottom, + a mouth line
W, H, SEAM = 204, 149, 62


def arc_points(half, sag, thick, cx, cy, n=24):
    xs = [-half + 2 * half * i / n for i in range(n + 1)]
    top = [(cx + x, cy + sag * (1 - (x / half) ** 2) - thick / 2) for x in xs]
    bot = [(cx + x, cy + sag * (1 - (x / half) ** 2) + thick / 2) for x in reversed(xs)]
    return top + bot


def cover(name, half, sag):
    im = canvas(W, H)
    layer = canvas(W, H)
    ld = ImageDraw.Draw(layer)
    ld.rectangle(S((0, 0, W, SEAM)), fill=SKIN)
    top_c, bot_c = (255, 242, 189), (252, 233, 174)
    for y in range(SEAM, H):
        t = (y - SEAM) / (H - SEAM)
        col = tuple(int(top_c[i] + (bot_c[i] - top_c[i]) * t) for i in range(3)) + (255,)
        ld.rectangle(S((0, y, W, y + 1.2)), fill=col)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(S((0, 0, W, H)), radius=22 * SS, fill=255)
    im.paste(layer, (0, 0), mask)
    d = ImageDraw.Draw(im)
    d.polygon([(x * SS, y * SS) for x, y in arc_points(half, sag, 6.2, W / 2, 59)], fill=INK)
    finish(im, name)


cover("cov_smile.png", 66, 15.6)
cover("cov_frown.png", 53, -17.8)
cover("cov_flat.png", 49, 2.7)

# ---- tear drop (40 x 56 px)
im = canvas(40, 56)
d = ImageDraw.Draw(im)
fill, edge = (124, 200, 245, 255), (59, 143, 201, 255)
d.polygon(S([(20, 3), (34, 30), (6, 30)]), fill=fill)
d.ellipse(S((3, 20, 37, 54)), fill=fill)
# outline: draw slightly larger shape underneath
im2 = canvas(40, 56)
d2 = ImageDraw.Draw(im2)
d2.polygon(S([(20, 0), (36.5, 30), (3.5, 30)]), fill=edge)
d2.ellipse(S((0, 17, 40, 56)), fill=edge)
im2.alpha_composite(im)
d = ImageDraw.Draw(im2)
d.ellipse(S((11, 34, 18, 46)), fill=(255, 255, 255, 200))
finish(im2, "tear.png")

# ---- laptop back (300 x 195 px)
im = canvas(300, 195)
d = ImageDraw.Draw(im)
d.rounded_rectangle(S((16, 0, 284, 173)), radius=16 * SS, fill=(207, 213, 222, 255), outline=(143, 151, 165, 255), width=4 * SS)
d.rounded_rectangle(S((4, 181, 296, 195)), radius=7 * SS, fill=(154, 162, 176, 255))
finish(im, "laptop.png")

# ---- laptop logo (44 x 44 px)
im = canvas(44, 44)
d = ImageDraw.Draw(im)
d.ellipse(S((2, 2, 42, 42)), fill=(255, 255, 255, 255), outline=(190, 198, 210, 255), width=2 * SS)
finish(im, "logo.png")

# ---- apple (130 x 150 px)
im = canvas(130, 150)
d = ImageDraw.Draw(im)
d.ellipse(S((14, 36, 116, 134)), fill=(230, 59, 50, 255), outline=(158, 36, 32, 255), width=4 * SS)
d.rounded_rectangle(S((62, 18, 69, 44)), radius=2 * SS, fill=(107, 61, 28, 255))
leaf = canvas(130, 150)
ld = ImageDraw.Draw(leaf)
ld.ellipse(S((70, 22, 108, 42)), fill=(92, 177, 48, 255))
leaf = leaf.rotate(25, center=S((89, 32)), resample=Image.BICUBIC)
im.alpha_composite(leaf)
shine = canvas(130, 150)
sd = ImageDraw.Draw(shine)
sd.ellipse(S((30, 52, 48, 84)), fill=(255, 255, 255, 230))
shine = shine.rotate(20, center=S((39, 68)), resample=Image.BICUBIC)
im.alpha_composite(shine)
finish(im, "apple.png")
print("ok", sorted(os.listdir(OUT)))
