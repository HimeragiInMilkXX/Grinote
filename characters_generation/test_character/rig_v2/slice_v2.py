"""Slice character.png into rig parts for the v2 (skinned) gecko rig.

Outputs parts_v2/*.png and parts_v2/meta.json (all coordinates in original-image px).
"""
import json, os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "character.png")
OUT = os.path.join(HERE, "parts_v2")
os.makedirs(OUT, exist_ok=True)

A = np.array(Image.open(SRC).convert("RGBA")).astype(np.float32)
H, W = A.shape[:2]
r, g, b, al = A[..., 0], A[..., 1], A[..., 2], A[..., 3]
YY, XX = np.mgrid[0:H, 0:W]

body = al > 20
D = body & (r < 110) & (g < 90) & (b < 70)
WHITE = body & (r > 225) & (g > 225) & (b > 225)
GREEN = body & (g > r) & (g > 150)
CREAM = body & (r > 230) & (g > 200) & (b < 205) & (g < 245)
PINK = body & (r > 200) & (g < 175) & (b < 165)

DCOL = np.array([45, 23, 11], np.float32)


# ------------------------------------------------------------------ morphology helpers
def dil1(m, diag=True):
    o = m.copy()
    o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]
    if diag:
        o[1:, 1:] |= m[:-1, :-1]; o[:-1, :-1] |= m[1:, 1:]; o[1:, :-1] |= m[:-1, 1:]; o[:-1, 1:] |= m[1:, :-1]
    return o


def dilate(m, n):
    for i in range(n):
        m = dil1(m, diag=(i % 2 == 1))
    return m


def erode(m, n):
    return ~dilate(~m, n)


def flood(allowed, seed):
    x, y = seed
    assert allowed[y, x], ("seed not allowed", seed)
    cur = np.zeros_like(allowed); cur[y, x] = True
    while True:
        nxt = dil1(cur) & allowed
        if nxt.sum() == cur.sum():
            return nxt
        # grow faster: several steps per check
        for _ in range(15):
            nxt = dil1(nxt) & allowed
        cur = nxt


def fill_holes(m):
    outside = np.zeros_like(m)
    outside[0, :] = outside[-1, :] = True
    outside[:, 0] = outside[:, -1] = True
    outside &= ~m
    bg = ~m
    cur = outside
    while True:
        nxt = dil1(cur, diag=False) & bg
        for _ in range(30):
            nxt = dil1(nxt, diag=False) & bg
        if nxt.sum() == cur.sum():
            break
        cur = nxt
    return m | (bg & ~cur)


def poly_x(pts, y):
    """piecewise-linear x(y) through pts=[(x,y)...] sorted by y."""
    ys = np.array([p[1] for p in pts], np.float32)
    xs = np.array([p[0] for p in pts], np.float32)
    return np.interp(y, ys, xs)


def bbox(m, pad=4):
    ys, xs = np.nonzero(m)
    return (max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + pad + 1), min(H, ys.max() + pad + 1))


def save_piece(name, rgba, mask, box=None, pad=4):
    """rgba: HxWx4 float; mask bool or float alpha multiplier. Returns placement meta."""
    if box is None:
        box = bbox(mask > 0 if mask.dtype != bool else mask, pad)
    x0, y0, x1, y1 = box
    m = mask.astype(np.float32) if mask.dtype == bool else mask
    out = rgba.copy()
    out[..., 3] = out[..., 3] * m
    crop = np.clip(out[y0:y1, x0:x1], 0, 255).astype(np.uint8)
    Image.fromarray(crop, "RGBA").save(os.path.join(OUT, name + ".png"))
    return {"file": name + ".png", "x0": int(x0), "y0": int(y0), "w": int(x1 - x0), "h": int(y1 - y0),
            "cx": (x0 + x1) / 2.0, "cy": (y0 + y1) / 2.0}


def median_col(mask):
    return np.median(A[mask][:, :3], axis=0)


meta = {"image": [W, H]}

# ------------------------------------------------------------------ head
nonD = body & ~D
head_int = flood(nonD & (YY <= 523), (560, 250))
head = fill_holes(dilate(head_int, 13) & body & (YY <= 523))
print("head px", head.sum(), bbox(head))

# ------------------------------------------------------------------ tail (only to subtract it; tail.png is reused)
body_int = flood(nonD & ~head, (560, 700))
tail_int = flood(nonD & ~head, (1000, 800))
assert not tail_int[700, 560], "tail flood leaked into body"
tail = tail_int | (D & dilate(tail_int, 14) & ~dilate(body_int, 13))
tail = dilate(tail, 1) & body & ~dilate(body_int, 1)
print("tail px", tail.sum())

bodyNT = body & ~tail & ~head

# ------------------------------------------------------------------ arms
SEP_L = [(453, 520), (455, 545), (466, 552), (462, 580), (456, 610), (452, 630), (446, 640), (442, 650), (438, 660),
         (429, 670), (421, 680), (423, 700), (411, 720), (398, 740), (385, 760), (377, 780), (381, 800), (383, 820),
         (375, 840), (370, 860), (360, 880), (350, 905)]
SEP_R = [(666, 520), (665, 545), (653, 552), (656, 580), (659, 610), (661, 628), (669, 640), (672, 650), (676, 660),
         (684, 670), (679, 680), (690, 700), (702, 720), (715, 740), (728, 760), (735, 780), (730, 800), (728, 820),
         (737, 840), (760, 860), (770, 880), (780, 905)]
sepL = poly_x(SEP_L, YY)
sepR = poly_x(SEP_R, YY)
band = (YY >= 520) & (YY <= 905)
armL = flood(bodyNT & band & (XX < sepL), (260, 760))
armR = flood(bodyNT & band & (XX > sepR), (850, 770))
print("arms", armL.sum(), armR.sum())

# ------------------------------------------------------------------ legs
def line_y(p, q, x):
    return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])

LB = ((330, 958), (489, 1012))
RB = ((619, 1012), (780, 966))
INNER_L = [(489, 1012), (489, 1020), (481, 1030), (475, 1040), (469, 1050), (464, 1060), (460, 1070), (456, 1080),
           (453, 1090), (450, 1100), (448, 1110), (446, 1120), (446, 1126)]
INNER_R = [(619, 1012), (616, 1020), (622, 1030), (627, 1040), (632, 1050), (635, 1060), (638, 1070), (641, 1080),
           (645, 1090), (645, 1100), (647, 1110), (649, 1120), (649, 1126)]
inL = poly_x(INNER_L, YY)
inR = poly_x(INNER_R, YY)
below_L = YY > line_y(*LB, XX)
below_R = YY > line_y(*RB, XX)
legL = bodyNT & ~armL & ~armR & (XX < 555) & below_L & (
    ((YY < 1012) & (XX < 489)) | ((YY >= 1012) & (YY <= 1126) & (XX <= inL)) | (YY > 1126))
legR = bodyNT & ~armL & ~armR & (XX >= 555) & below_R & (
    ((YY < 1012) & (XX > 619)) | ((YY >= 1012) & (YY <= 1126) & (XX >= inR)) | (YY > 1126))
# remove stray tail-removal crumbs
legL = flood(legL, (410, 1100))
legR = flood(legR, (688, 1100))
print("legs", legL.sum(), legR.sum())

torso = bodyNT & ~armL & ~armR & ~legL & ~legR
torso = flood(torso, (560, 700))
print("torso", torso.sum())

# ------------------------------------------------------------------ face features (inside head)
# eyes
eyes = {}
for side, seed in (("L", (402, 262)), ("R", (734, 263))):
    em = fill_holes(flood(head & (D | WHITE), seed))
    x0, y0, x1, y1 = bbox(em, 0)
    print("eye", side, (x0, y0, x1, y1), em.sum())
    eyes[side] = em

# brows: dark components in the upper face, outside eyes
brows = {}
for side, seed in (("L", (410, 128)), ("R", (727, 128))):
    # find a dark pixel near seed
    ys, xs = np.nonzero(D[seed[1] - 15:seed[1] + 15, seed[0] - 30:seed[0] + 30])
    sx, sy = xs[0] + seed[0] - 30, ys[0] + seed[1] - 15
    bm = flood(head & D, (int(sx), int(sy)))
    print("brow", side, bbox(bm, 0), bm.sum())
    brows[side] = bm

# mouth: dark outline + inner red + tongue
MOUTHY = body & ~GREEN & ~CREAM & ~WHITE & head & ~(body & (g > r))
mouth = fill_holes(flood(MOUTHY, (567, 440)))
print("mouth", bbox(mouth, 0), mouth.sum())

# blush
blush = {}
for side, seed in (("L", (335, 378)), ("R", (800, 378))):
    bm = flood(PINK & head & ~mouth, seed)
    print("blush", side, bbox(bm, 0), bm.sum())
    blush[side] = bm

SKIN = median_col(head & GREEN & (YY > 150) & (YY < 330) & (XX > 480) & (XX < 650) & ~dilate(D, 4))
CREAMC = median_col(CREAM & head & (YY > 430) & (YY < 500))
print("skin", SKIN, "cream", CREAMC)

# ------------------------------------------------------------------ head base (features removed)
headimg = A.copy()
fill_skin = dilate(eyes["L"] | eyes["R"], 4) | dilate(brows["L"] | brows["R"], 3) | dilate(blush["L"] | blush["R"], 3)
headimg[fill_skin & head, :3] = SKIN
# mouth: green above seam, cream below
seam_pts = []
for x in list(range(440, 466, 3)) + list(range(670, 700, 3)):
    col = CREAM[380:470, x]
    ys = np.nonzero(col)[0]
    if len(ys):
        seam_pts.append((x, 380 + ys[0]))
seam_pts = np.array(seam_pts, np.float32)
k = np.polyfit(seam_pts[:, 0], seam_pts[:, 1], 1)
print("seam fit", k, seam_pts.tolist())
mfill = dilate(mouth, 4) & head
seam_y = k[0] * XX + k[1]
headimg[mfill & (YY < seam_y - 0.5), :3] = SKIN
headimg[mfill & (YY >= seam_y + 0.5), :3] = CREAMC
mid = mfill & (np.abs(YY - seam_y) < 0.5)
t = (YY - seam_y + 0.5)[mid][:, None]
headimg[mid, :3] = SKIN * (1 - t) + CREAMC * t
headimg[head, 3] = A[head, 3]
meta["head"] = save_piece("head", headimg, head, pad=3)
meta["head"]["pivot"] = [560, 522]

# ------------------------------------------------------------------ torso (neck extension + shoulder outlines)
torsoimg = A.copy()
tmask = torso.copy()
for x in range(458, 668):
    col = torso[:, x]
    ys = np.nonzero(col[515:560])[0]
    if not len(ys):
        continue
    ytop = 515 + ys[0]
    src = torsoimg[ytop + 2, x].copy()
    for y in range(430, ytop + 2):
        torsoimg[y, x] = src
        tmask[y, x] = True
# keep the extension within the neck outline columns only (inside head silhouette)
tmask &= ~((YY < 524) & ~dilate(head, 0) & ~torso)
# paint the hidden shoulder edge outline
for (sep, sgn, y0, y1) in ((SEP_L, 1, 548, 632), (SEP_R, -1, 548, 630)):
    for y in range(y0, y1):
        xe = poly_x(sep, np.float32(y))
        for dx in np.arange(0, 9.0, 0.5):
            xx = int(round(xe + sgn * dx))
            if tmask[y, xx]:
                torsoimg[y, xx, :3] = DCOL
                torsoimg[y, xx, 3] = 255
meta["torso"] = save_piece("torso", torsoimg, tmask, pad=3)

# ------------------------------------------------------------------ arms (skinned) – add pinned root extension from torso
for side, am, sep, sgn in (("L", armL, sepL, 1), ("R", armR, sepR, -1)):
    ext = torso & (YY >= 535) & (YY <= 645) & (sgn * (XX - sep) >= 0) & (sgn * (XX - sep) < 24) & ~CREAM
    m = am | ext
    meta["arm" + side] = save_piece("arm" + side, A, m, pad=6)

# ------------------------------------------------------------------ legs (skinned) – hidden extension under torso
for side, lm, lb, xr in (("L", legL, LB, (335, 489)), ("R", legR, RB, (619, 785))):
    above = (YY <= line_y(*lb, XX)) & (YY > line_y(*lb, XX) - 70) & (XX >= xr[0]) & (XX <= xr[1])
    ext = bodyNT & ~armL & ~armR & above & ~CREAM
    m = lm | ext
    meta["leg" + side] = save_piece("leg" + side, A, m, pad=6)

# ------------------------------------------------------------------ eyes: sclera, pupil, frame
def fit_ellipse(xs, ys):
    """algebraic conic fit -> (cx, cy, a, b, theta)"""
    x = xs.astype(np.float64); y = ys.astype(np.float64)
    Dm = np.stack([x * x, x * y, y * y, x, y, np.ones_like(x)], 1)
    _, _, Vt = np.linalg.svd(Dm, full_matrices=False)
    A_, B_, C_, D_, E_, F_ = Vt[-1]
    M = np.array([[A_, B_ / 2], [B_ / 2, C_]])
    c = np.linalg.solve(2 * M, [-D_, -E_])
    F0 = F_ + (A_ * c[0] ** 2 + B_ * c[0] * c[1] + C_ * c[1] ** 2 + D_ * c[0] + E_ * c[1])
    w, V = np.linalg.eigh(M)
    axes = np.sqrt(-F0 / w)
    ang = np.degrees(np.arctan2(V[1, 0], V[0, 0]))
    return float(c[0]), float(c[1]), float(axes[0]), float(axes[1]), float(ang)


def ellipse_cov(cx, cy, a, b, ang, ss=4):
    """supersampled coverage of ellipse over full image grid (local window)"""
    R = max(a, b) + 3
    x0, x1 = int(cx - R), int(cx + R) + 1
    y0, y1 = int(cy - R), int(cy + R) + 1
    cov = np.zeros((H, W), np.float32)
    t = np.radians(ang)
    ct, st = np.cos(t), np.sin(t)
    acc = np.zeros((y1 - y0, x1 - x0), np.float32)
    for i in range(ss):
        for j in range(ss):
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            xx += (i + 0.5) / ss - 0.5; yy += (j + 0.5) / ss - 0.5
            dx, dy = xx - cx, yy - cy
            u = (dx * ct + dy * st) / a
            v = (-dx * st + dy * ct) / b
            acc += (u * u + v * v <= 1)
    cov[y0:y1, x0:x1] = acc / (ss * ss)
    return cov


RING = 11
meta["eyes"] = {}
for side in ("L", "R"):
    em = eyes[side]
    hole = erode(em, RING)
    # hole ellipse (for lids)
    edge = hole & ~erode(hole, 1)
    ys, xs = np.nonzero(edge)
    he = fit_ellipse(xs, ys)
    # outer ellipse (sanity)
    edge_o = em & ~erode(em, 1)
    ys, xs = np.nonzero(edge_o)
    oe = fit_ellipse(xs, ys)
    # sclera vs highlights
    wh = WHITE & hole
    near_ring = dilate(em & ~hole, 2)
    sclera_w = np.zeros_like(wh)
    rem = wh.copy()
    highlights = np.zeros_like(wh)
    while rem.any():
        ys, xs = np.nonzero(rem)
        comp = flood(rem, (int(xs[0]), int(ys[0])))
        if (comp & near_ring).any() or comp.sum() > 3000:
            sclera_w |= comp
        else:
            highlights |= comp
        rem &= ~comp
    # pupil = dark region inside the hole (opened to drop thin ring bits), extended under the ring
    pm = fill_holes(hole & (D | highlights))
    pm = dilate(erode(pm, 5), 5) & pm
    ys, xs = np.nonzero(pm)
    pcx, pcy = int(np.median(xs)), int(np.median(ys))
    pm = flood(pm, (pcx, pcy))
    pm_ext = pm | (dilate(pm, 9) & em & ~sclera_w & ~dilate(sclera_w, 1))
    ys, xs = np.nonzero(pm)
    pe = [float(xs.mean()), float(ys.mean()), float(xs.std() * 2), float(ys.std() * 2), 0.0]
    print("eye", side, "hole", [round(v, 1) for v in he], "outer", [round(v, 1) for v in oe], "pupil", [round(v, 1) for v in pe])
    # normalize ellipse axes so a is horizontal-ish
    def norm(e):
        cx, cy, a, b, ang = e
        if abs(((ang + 90) % 180) - 90) > 45:
            a, b, ang = b, a, ang - 90
        ang = ((ang + 90) % 180) - 90
        return [cx, cy, a, b, ang]
    he, oe, pe = norm(he), norm(oe), norm(pe)

    # sclera image: white over the eye minus 3px
    sc = np.zeros((H, W, 4), np.float32)
    sc[..., :3] = 255
    scm = erode(em, 3)
    sc[..., 3] = 255
    lum = A[..., :3].mean(-1)
    dark_alpha = np.clip((250 - lum) / (250 - 26), 0, 1)
    # pupil image: dark region with original highlights; AA edge toward sclera from darkness
    pu = np.zeros((H, W, 4), np.float32)
    pu[..., :3] = DCOL
    pu[..., 3] = 255
    hl = dilate(highlights, 2) & pm
    pu[hl, :3] = A[hl, :3]
    pc = pm_ext.astype(np.float32)
    aa = dilate(pm_ext, 2) & ~pm_ext & em
    pc[aa] = dark_alpha[aa]
    pupil_zone = dilate(pm_ext, 3)
    ring_m = em & ~hole
    thick = em & hole & D & ~pupil_zone
    fr = np.zeros((H, W, 4), np.float32)
    fr[..., :3] = DCOL
    fr_alpha = np.zeros((H, W), np.float32)
    rmask = ring_m | thick
    fr_alpha[rmask] = dark_alpha[rmask] * 255
    # inner edge AA pixels just inside the hole adjacent to ring (blend to white)
    inner_aa = dilate(rmask, 2) & em & ~rmask & ~pupil_zone
    fr_alpha[inner_aa] = dark_alpha[inner_aa] * 255
    margin = dilate(em, 9) & ~em & head
    mo = margin & ~dilate(em, 3)
    mi = margin & dilate(em, 3)
    fr[mi, :3] = A[mi, :3]
    fr[mi & PINK, :3] = SKIN
    fr[mo, :3] = headimg[mo, :3]
    fr_alpha[margin] = 255
    fr[..., 3] = fr_alpha

    box = bbox(dilate(em, 10), 2)
    m_sc = save_piece("eye%s_sclera" % side, sc, scm, box)
    m_pu = save_piece("eye%s_pupil" % side, pu, pc, bbox(pc > 0, 3))
    m_fr = save_piece("eye%s_frame" % side, fr, np.ones((H, W), np.float32) * (fr_alpha > 0), box)
    meta["eyes"][side] = {"sclera": m_sc, "pupil": m_pu, "frame": m_fr, "hole": he, "outer": oe, "pupilE": pe}

# ------------------------------------------------------------------ brows, blush
for side in ("L", "R"):
    bm = dilate(brows[side], 2) & head
    img = A.copy()
    # convert to dark with alpha by darkness (clean edges on any skin)
    lum = img[..., :3].mean(-1)
    alpha = np.clip((175 - lum) / (175 - 26), 0, 1)
    img[..., :3] = DCOL
    img[..., 3] = 255
    meta["brow" + side] = save_piece("brow" + side, img, bm.astype(np.float32) * alpha, pad=3)
    bl = dilate(blush[side], 1) & head
    img = A.copy()
    img[bl, :3] = np.array([245, 137, 127], np.float32)
    # soft edge alpha
    soft = erode(blush[side], 1).astype(np.float32) * 0.5 + bl.astype(np.float32) * 0.5
    meta["blush" + side] = save_piece("blush" + side, img, soft, pad=3)

# ------------------------------------------------------------------ mouth texture (column-resampled for mesh rig)
mx0, my0, mx1, my1 = bbox(mouth, 0)
mx1 -= 1; my1 -= 1
cols = list(range(mx0, mx1 + 1))
top, bot, itop, ibot = [], [], [], []
for x in cols:
    ys = np.nonzero(mouth[:, x])[0]
    t0, b0 = ys.min(), ys.max()
    inner = np.nonzero(mouth[t0:b0 + 1, x] & ~D[t0:b0 + 1, x])[0]
    if len(inner) >= 2:
        it, ib = t0 + inner.min(), t0 + inner.max()
    else:
        it = ib = (t0 + b0) / 2.0
    top.append(t0); bot.append(b0); itop.append(it); ibot.append(ib)
top, bot, itop, ibot = map(lambda v: np.array(v, np.float32), (top, bot, itop, ibot))

def smooth(v, k=5):
    pad = np.pad(v, k, mode="edge")
    ker = np.ones(2 * k + 1) / (2 * k + 1)
    return np.convolve(pad, ker, mode="valid")

top_s, bot_s, it_s, ib_s = smooth(top, 2), smooth(bot, 2), smooth(itop, 3), smooth(ibot, 3)
TW = len(cols) + 4
BAND = 24
TH = BAND * 4
tex = np.zeros((TH, TW, 4), np.float32)
tex[..., :3] = DCOL
tex[..., 3] = 255
# vertical alpha ramps at the outer edges
for i in range(3):
    tex[i, :, 3] = 255 * (i + 0.5) / 3.5
    tex[TH - 1 - i, :, 3] = 255 * (i + 0.5) / 3.5
for j in range(2):
    tex[:, j, 3] *= (j + 0.5) / 2.5
    tex[:, TW - 1 - j, 3] *= (j + 0.5) / 2.5
# interior rows (bands 1..2)
for ci, x in enumerate(cols):
    it, ib = itop[ci], ibot[ci]
    for row in range(BAND, 3 * BAND):
        v = (row - BAND + 0.5) / (2 * BAND)
        y = it + v * (ib - it)
        y0 = int(np.floor(y)); f = y - y0
        y0 = min(max(y0, 0), H - 2)
        px = A[y0, x, :3] * (1 - f) + A[y0 + 1, x, :3] * f
        if ib - it < 2:
            px = DCOL
        tex[row, ci + 2, :3] = px
    # soften transition outline<->interior by one row
    tex[BAND, ci + 2, :3] = (tex[BAND, ci + 2, :3] + DCOL) / 2
    tex[3 * BAND - 1, ci + 2, :3] = (tex[3 * BAND - 1, ci + 2, :3] + DCOL) / 2
for j in (0, 1):
    tex[:, j, :3] = tex[:, 2, :3]
    tex[:, TW - 1 - j, :3] = tex[:, TW - 3, :3]
Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(OUT, "mouth.png"))
meta["mouth"] = {"file": "mouth.png", "w": TW, "h": TH, "x0": int(mx0) - 2,
                 "cols_x": [float(x) for x in cols],
                 "top": top_s.tolist(), "itop": it_s.tolist(), "ibot": ib_s.tolist(), "bot": bot_s.tolist()}

# ------------------------------------------------------------------ lid textures (mesh)
LT = np.zeros((32, 32, 4), np.float32)
LT[..., :3] = SKIN; LT[..., 3] = 255
LT[24:, :, :3] = DCOL
LT[23, :, :3] = (SKIN + DCOL) / 2
LT[31, :, 3] = 110
Image.fromarray(LT.astype(np.uint8), "RGBA").save(os.path.join(OUT, "lid_top.png"))
LB_ = np.zeros((32, 32, 4), np.float32)
LB_[..., :3] = SKIN; LB_[..., 3] = 255
LB_[:6, :, :3] = DCOL
LB_[6, :, :3] = (SKIN + DCOL) / 2
LB_[0, :, 3] = 110
Image.fromarray(LB_.astype(np.uint8), "RGBA").save(os.path.join(OUT, "lid_bot.png"))
meta["skin"] = SKIN.tolist()
meta["cream"] = CREAMC.tolist()

# ------------------------------------------------------------------ debug composite: all parts tinted
dbg = np.zeros((H, W, 3), np.float32) + 200
def tint(m, c):
    dbg[m] = dbg[m] * 0.2 + np.array(c, np.float32) * 0.8
tint(torso, (230, 200, 120)); tint(head, (120, 200, 120)); tint(armL, (220, 80, 80)); tint(armR, (80, 80, 220))
tint(legL, (220, 140, 40)); tint(legR, (40, 180, 220)); tint(tail, (160, 60, 200))
for s in "LR":
    tint(eyes[s], (30, 30, 30)); tint(brows[s], (0, 0, 0)); tint(blush[s], (255, 120, 200))
tint(mouth, (140, 0, 0))
dbg[D & body] *= 0.6
Image.fromarray(dbg.astype(np.uint8)).save(os.path.join(OUT, "_debug_parts.png"))
Image.fromarray(np.clip(headimg, 0, 255).astype(np.uint8)).save(os.path.join(OUT, "_debug_head.png"))

with open(os.path.join(OUT, "meta.json"), "w") as f:
    json.dump(meta, f, indent=1)
print("done")
