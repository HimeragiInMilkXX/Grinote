"""Smooth the joints between sliced parts (run after slice_v2.py + make_hips_fill.py).

Reads the untouched slices from parts_v2/_orig/ (made on first run) and rewrites parts_v2/:
  * torso: rounded shoulder underlay (arm root region, flat green + clean outline) so a moving arm never
    reveals white notches; removes the painted straight "shoulder edge" lines; bottom edge over the thighs
    is feathered instead of a hard straight cut.
  * arms: the root band that overlaps the torso fades out (no hard vertical cut edge).
  * legs: the hidden band under the torso fades near its top (torso stays opaque there).
  * tail: root extended under the body with a soft fade (no flat cut edge when the right leg moves).
  * hips_fill: covers the whole lower-torso / thigh junction.
  * every part: transparent pixels get the colour of the nearest opaque pixel (no dark fringes when the
    renderer filters the texture -> fixes the faint ghost ring around the eyes).
"""
import json, os, shutil
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "parts_v2")
ORIG = os.path.join(P, "_orig")
SRC = os.path.join(HERE, "..", "character.png")
H = W = 1254
DCOL = np.array([45, 23, 11], np.float32)
OUT_W = 8.5                      # outline thickness of the source art (px)

ARM0 = {"L": (445.0, 600.0), "R": (673.0, 600.0)}
TAIL_BOX = {"file": "tail.png", "cx": 957.5, "cy": 792.5, "w": 465, "h": 609}

if not os.path.isdir(ORIG):
    os.makedirs(ORIG)
    for f in os.listdir(P):
        if f.endswith(".png") or f == "meta.json":
            shutil.copy(os.path.join(P, f), os.path.join(ORIG, f))
meta = json.load(open(os.path.join(ORIG, "meta.json")))
meta["tail"] = dict(TAIL_BOX) if "tail" not in meta else meta["tail"]
A = np.array(Image.open(SRC).convert("RGBA")).astype(np.float32)
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


# ------------------------------------------------------------------ helpers
def load(name):
    m = meta[name]
    im = np.array(Image.open(os.path.join(ORIG, m["file"])).convert("RGBA")).astype(np.float32)
    x0 = int(round(m["cx"] - m["w"] / 2)); y0 = int(round(m["cy"] - m["h"] / 2))
    full = np.zeros((H, W, 4), np.float32)
    full[y0:y0 + im.shape[0], x0:x0 + im.shape[1]] = im
    return full


def edt(target, R=80):
    """exact euclidean distance to the nearest True pixel of `target` (capped ~R)."""
    big = 1e6
    g = np.where(target, 0.0, big).astype(np.float64)
    for y in range(1, H):
        g[y] = np.minimum(g[y], g[y - 1] + 1)
    for y in range(H - 2, -1, -1):
        g[y] = np.minimum(g[y], g[y + 1] + 1)
    g = np.minimum(g, R + 1)
    g2 = g * g
    best = g2.copy()
    for dx in range(1, R + 1):
        best[:, dx:] = np.minimum(best[:, dx:], g2[:, :-dx] + dx * dx)
        best[:, :-dx] = np.minimum(best[:, :-dx], g2[:, dx:] + dx * dx)
    return np.sqrt(best)


def sstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def blur(m, r):
    im = Image.fromarray(np.clip(m * 255, 0, 255).astype(np.uint8))
    return np.array(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255


def bleed(rgba, src=None, iters=8):
    """fill RGB of transparent pixels (and optionally non-src pixels) from the nearest src pixel."""
    src = rgba[..., 3] > 8 if src is None else src
    out = rgba.copy()
    cur = src.copy()
    rgb = np.where(src[..., None], rgba[..., :3], 0)
    for _ in range(iters):
        if cur.all():
            break
        acc = np.zeros_like(rgb); cnt = np.zeros(cur.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            c = np.roll(np.roll(cur, dy, 0), dx, 1)
            v = np.roll(np.roll(rgb, dy, 0), dx, 1)
            acc += v * c[..., None]; cnt += c
        new = ~cur & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        cur |= new
    keep = src if src is not None else rgba[..., 3] > 8
    out[..., :3] = np.where(keep[..., None], rgba[..., :3], rgb)
    return out


def save(name, full, pad=3):
    a = full[..., 3] > 0.5
    ys, xs = np.nonzero(a)
    x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x1, y1 = min(W, xs.max() + pad + 1), min(H, ys.max() + pad + 1)
    full = bleed(full)
    crop = np.clip(full[y0:y1, x0:x1], 0, 255).astype(np.uint8)
    fn = meta[name]["file"] if name in meta else name + ".png"
    Image.fromarray(crop, "RGBA").save(os.path.join(P, fn))
    meta[name] = {**meta.get(name, {}), "file": fn, "x0": int(x0), "y0": int(y0), "w": int(x1 - x0), "h": int(y1 - y0),
                  "cx": (x0 + x1) / 2.0, "cy": (y0 + y1) / 2.0}


lum = A[..., :3].mean(-1)
DARK = (A[..., 3] > 20) & (lum < 110)
BODY = A[..., 3] > 20

torso = load("torso"); arm = {s: load("arm" + s) for s in "LR"}; leg = {s: load("leg" + s) for s in "LR"}
tail = load("tail")
tm = torso[..., 3] > 127
GREEN_T = tm & (torso[..., 1] > torso[..., 0]) & (torso[..., 1] > 150) & (torso[..., 0] > 120)
skin_t = np.median(torso[GREEN_T & (YY > 560) & (YY < 900)][:, :3], 0)
print("torso green", skin_t)

# ------------------------------------------------------------------ torso: rounded shoulders
new_t = torso.copy()
core = {s: (arm[s][..., 3] > 127) & ~tm for s in "LR"}
E = np.zeros((H, W), bool)
D_T = edt(tm, 40)
zone = np.zeros((H, W), bool)
for s in "LR":
    px, py = ARM0[s]
    r2 = (XX - px) ** 2 + (YY - py) ** 2
    d_t = D_T
    E |= core[s] & ((r2 < 52 ** 2) | (d_t < 16)) & (YY >= 515) & (YY < 740)
    zone |= (r2 < 112 ** 2) | ((d_t < 44) & (YY < 790) & core[s])
zone &= YY >= 505
zone = blur(zone.astype(np.float32), 3) > 0.5
# painted shoulder-edge lines inside the torso: dark in torso.png but not dark in the source art
painted = tm & zone & (torso[..., :3].mean(-1) < 110) & ~DARK
N = tm | E
f = blur(N.astype(np.float32), 5)
Ns = np.where(zone, f > 0.5, N)
fill = (Ns & ~tm) | painted
new_t[fill, :3] = skin_t
d_out = edt(~Ns, 20)
cov = np.clip(OUT_W + 0.5 - d_out, 0, 1) * zone * Ns
cov = np.where(tm & ~painted & ~(d_out < OUT_W + 1) , 0, cov)   # untouched interior of the original torso
new_t[..., :3] = new_t[..., :3] * (1 - cov[..., None]) + DCOL * cov[..., None]
alpha_s = sstep((f - 0.3) / 0.4) * 255
new_t[..., 3] = np.where(zone & ~tm, alpha_s * Ns, new_t[..., 3])

# ------------------------------------------------------------------ torso bottom over the thighs (split feather)
legm = {s: leg[s][..., 3] > 127 for s in "LR"}
legs_any = legm["L"] | legm["R"]
O = tm & legs_any                                  # band where torso and hidden leg top overlap
d1 = edt(legs_any & ~tm, 80)                      # -> where the leg continues below the torso
d2 = edt(tm & ~legs_any, 80)                      # -> torso-only region above the band
t = d1 / np.maximum(d1 + d2, 1e-3)
tor_mult = np.where(O, sstep(2 * t), 1.0)
new_t[..., 3] *= tor_mult
for s in "LR":
    lm = np.where(O & legm[s], sstep(2 * (1 - t)), 1.0)
    leg[s][..., 3] *= lm
print("torso/leg overlap px", int(O.sum()))

# ------------------------------------------------------------------ arms: feather the root band over the torso
for s in "LR":
    a = arm[s]
    am = a[..., 3] > 127
    ext = am & tm
    dc = edt(core[s], 60)
    de = edt(~am, 60)
    mult = np.where(ext, sstep(de / np.maximum(dc + de, 1e-3) * 1.6), 1.0)
    a[..., 3] *= mult
    save("arm" + s, a)
    save("leg" + s, leg[s])
save("torso", new_t)

# ------------------------------------------------------------------ tail: soft root extension under the body
tcore = tail[..., 3] > 127
tint = tcore & (tail[..., :3].mean(-1) > 120)
dt = edt(tcore, 50)
X = BODY & ~tcore & (dt < 46) & (XX < 900) & (YY > 900)
ext_rgba = bleed(tail, tint, 64)
tail[X, :3] = ext_rgba[X, :3]
tail[X, 3] = 255 * (1 - sstep(dt[X] / 46))
save("tail", tail)

# ------------------------------------------------------------------ hips underlay: whole hip / crotch junction
hf = load("hips_fill")
hm = (hf[..., 3] > 0) | ((tm | legs_any) & BODY & (YY > 880) & (YY < 1070))
hm = np.array(Image.fromarray((hm * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 0
hips = np.zeros((H, W, 4), np.float32)
hips[..., :3] = skin_t; hips[..., 3] = hm * 255
save("hips_fill", hips)

# ------------------------------------------------------------------ head: re-fill under the mouth along the real jaw curve
head_full = load("head")
MO = meta["mouth"]
cols = np.array(MO["cols_x"]); mtop = np.array(MO["top"]); mbot = np.array(MO["bot"])
mouth_m = np.zeros((H, W), bool)
for x, t0, b0 in zip(cols.astype(int), mtop, mbot):
    mouth_m[int(np.floor(t0)):int(np.ceil(b0)) + 1, x] = True
mfill = (edt(mouth_m, 8) <= 4.5) & (head_full[..., 3] > 0)
CREAM = (A[..., 0] > 230) & (A[..., 1] > 200) & (A[..., 2] < 205) & (A[..., 1] < 245)
mx0, mx1 = np.nonzero(mfill.any(0))[0][[0, -1]]
pts = []
for x in list(range(mx0 - 34, mx0 - 1)) + list(range(mx1 + 2, mx1 + 35)):
    ys = np.nonzero(CREAM[380:520, x] & ~mfill[380:520, x])[0]
    if len(ys):
        pts.append((x, 380 + ys[0] - 0.5))
pts = np.array(pts)
kq = np.polyfit(pts[:, 0], pts[:, 1], 2)
seam = np.polyval(kq, XX)
print("jaw seam fit", kq, "resid", float(np.abs(np.polyval(kq, pts[:, 0]) - pts[:, 1]).max()))
skin_h = np.array(meta["skin"], np.float32); cream_h = np.array(meta["cream"], np.float32)
tt = np.clip(YY - seam + 0.5, 0, 1)[..., None]
col = skin_h * (1 - tt) + cream_h * tt
head_full[mfill, :3] = col[mfill]
save("head", head_full)

# ------------------------------------------------------------------ mouth texture: sample along the smoothed lip lines
it_s = np.array(MO["itop"]); ib_s = np.array(MO["ibot"])
TW = len(cols) + 4; BAND = 24; TH = BAND * 4
tex = np.zeros((TH, TW, 4), np.float32); tex[..., :3] = DCOL; tex[..., 3] = 255
for i in range(3):
    tex[i, :, 3] = 255 * (i + 0.5) / 3.5
    tex[TH - 1 - i, :, 3] = 255 * (i + 0.5) / 3.5
for j in range(2):
    tex[:, j, 3] *= (j + 0.5) / 2.5
    tex[:, TW - 1 - j, 3] *= (j + 0.5) / 2.5
for ci, x in enumerate(cols.astype(int)):
    it, ib = it_s[ci] + 1.0, ib_s[ci] - 1.0
    for row in range(BAND, 3 * BAND):
        v = (row - BAND + 0.5) / (2 * BAND)
        y = it + v * (ib - it)
        y0 = int(np.floor(y)); fy = y - y0
        # average 3 neighbouring columns -> no vertical streaks
        px = np.zeros(3, np.float32)
        for dx, wgt in ((-1, 0.25), (0, 0.5), (1, 0.25)):
            px += wgt * (A[y0, x + dx, :3] * (1 - fy) + A[y0 + 1, x + dx, :3] * fy)
        tex[row, ci + 2, :3] = px if ib - it >= 2 else DCOL
for r in range(BAND, 3 * BAND):            # light horizontal smoothing
    tex[r, 2:-2, :3] = (tex[r, 1:-3, :3] + 2 * tex[r, 2:-2, :3] + tex[r, 3:-1, :3]) / 4
for k, wgt in ((0, 0.6), (1, 0.3)):        # soft lip-line -> interior transition
    tex[BAND + k, 2:-2, :3] = tex[BAND + k, 2:-2, :3] * (1 - wgt) + DCOL * wgt
    tex[3 * BAND - 1 - k, 2:-2, :3] = tex[3 * BAND - 1 - k, 2:-2, :3] * (1 - wgt) + DCOL * wgt
for j in (0, 1):
    tex[:, j, :3] = tex[:, 2, :3]; tex[:, TW - 1 - j, :3] = tex[:, TW - 3, :3]
Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(P, "mouth.png"))

# ------------------------------------------------------------------ everything else: just bleed edges
done = {"torso", "armL", "armR", "legL", "legR", "tail", "hips_fill", "head", "mouth"}
for f in sorted(os.listdir(ORIG)):
    if not f.endswith(".png") or f.startswith("_") or f[:-4] in done:
        continue
    im = np.array(Image.open(os.path.join(ORIG, f)).convert("RGBA")).astype(np.float32)
    if f.startswith("eye") and f.endswith("_frame.png"):
        # widen the opaque skin margin (pupils looking sideways must never peek past it), soft outer edge
        side = f[3]
        fm = meta["eyes"][side]["frame"]
        fx0, fy0 = int(round(fm["cx"] - fm["w"] / 2)), int(round(fm["cy"] - fm["h"] / 2))
        PADM = 12
        full = np.zeros((H, W, 4), np.float32)
        full[fy0:fy0 + im.shape[0], fx0:fx0 + im.shape[1]] = im
        cur = full[..., 3] > 0
        # solid eye silhouette = everything not reachable from the outside without crossing the frame
        y_a, y_b, x_a, x_b = fy0 - 20, fy0 + im.shape[0] + 20, fx0 - 20, fx0 + im.shape[1] + 20
        free = ~cur[y_a:y_b, x_a:x_b]
        out_ = np.zeros_like(free); out_[0, :] = out_[-1, :] = out_[:, 0] = out_[:, -1] = True
        out_ &= free
        while True:
            nx = out_.copy()
            nx[1:] |= out_[:-1]; nx[:-1] |= out_[1:]; nx[:, 1:] |= out_[:, :-1]; nx[:, :-1] |= out_[:, 1:]
            nx &= free
            if nx.sum() == out_.sum():
                break
            out_ = nx
        cur = np.ones((H, W), bool); cur[y_a:y_b, x_a:x_b] = ~out_
        cur[:y_a] = cur[y_b:] = False; cur[:, :x_a] = cur[:, x_b:] = False
        dist = edt(cur, PADM + 2)
        ring = (dist > 0) & (dist <= PADM) & (head_full[..., 3] > 250)
        full[ring, :3] = head_full[ring, :3]
        full[ring, 3] = 255 * np.clip(PADM + 0.5 - dist[ring], 0, 1) ** 0.7
        ys, xs = np.nonzero(full[..., 3] > 0)
        fx0, fy0, fx1, fy1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3
        im = full[fy0:fy1, fx0:fx1]
        meta["eyes"][side]["frame"].update({"x0": int(fx0), "y0": int(fy0), "w": int(fx1 - fx0), "h": int(fy1 - fy0),
                                            "cx": (fx0 + fx1) / 2.0, "cy": (fy0 + fy1) / 2.0})
    if im[..., 3].max() > 0:
        h_, w_ = im.shape[:2]
        full = np.zeros((h_ + 2, w_ + 2, 4), np.float32); full[1:-1, 1:-1] = im
        src = full[..., 3] > 8
        out = full.copy()
        # local bleed (small images)
        cur = src.copy(); rgb = np.where(src[..., None], full[..., :3], 0)
        for _ in range(6):
            acc = np.zeros_like(rgb); cnt = np.zeros(cur.shape, np.float32)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                c = np.roll(np.roll(cur, dy, 0), dx, 1); v = np.roll(np.roll(rgb, dy, 0), dx, 1)
                acc += v * c[..., None]; cnt += c
            new = ~cur & (cnt > 0); rgb[new] = acc[new] / cnt[new][:, None]; cur |= new
        out[..., :3] = np.where(src[..., None], full[..., :3], rgb)
        im = out[1:-1, 1:-1]
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(P, f))

json.dump(meta, open(os.path.join(P, "meta.json"), "w"), indent=1)
print("refined:", {k: (meta[k]["cx"], meta[k]["cy"], meta[k]["w"], meta[k]["h"]) for k in ("torso", "armL", "tail", "hips_fill")})
