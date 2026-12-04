"""Line-art segmentation of a stage image into body / arm / shoulder-pad layers.

Interior regions = opaque pixels that are not outline (dark).  Each region goes to the arm (or pad) layer when
most of it lies inside that zone polygon; regions straddling a zone are split by the polygon.  Outline pixels are
given to every layer whose interior is within OUTLINE_R, so neighbouring layers both own the shared line
(identical pixels at rest -> no visible seam, and each layer keeps a full outline when it moves).
usage: python segment.py [k ...]   -> _dbg/seg{k}.png
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rigdata2 import RIG2, OUTLINE_LUM, OUTLINE_R  # noqa: E402
from imgutil import clean_alpha  # noqa: E402

SRC = os.path.dirname(HERE)


def poly_mask(shape, pts):
    im = Image.new("L", (shape[1], shape[0]), 0)
    ImageDraw.Draw(im).polygon([tuple(map(float, p)) for p in pts], fill=255)
    return np.array(im) > 0


def disk(r):
    y, x = np.mgrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r


def load(k):
    im = np.array(Image.open(os.path.join(SRC, "%d.png" % k)).convert("RGBA"))
    a, _ = clean_alpha(im[..., 3])
    return im[..., :3], a


def segment(k, rgb=None, a=None):
    if rgb is None:
        rgb, a = load(k)
    R = RIG2[k]
    lum = rgb.astype(np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)
    solid = a >= 128
    interior = solid & (lum >= OUTLINE_LUM)
    interior = ndi.binary_opening(interior, disk(1))
    lab, n = ndi.label(interior)
    sizes = ndi.sum(np.ones_like(lab), lab, np.arange(1, n + 1))
    owner = np.zeros(n + 1, np.int32)        # 0 body, 1 armL, 2 armR, 3 padL, 4 padR
    split = []
    zones = []
    for side, code in (("L", 1), ("R", 2)):
        if side in R["arm_zone"]:
            zones.append((code, poly_mask(a.shape, R["arm_zone"][side])))
    for side, code in (("L", 3), ("R", 4)):
        if side in R["pad_zone"]:
            zones.append((code, poly_mask(a.shape, R["pad_zone"][side])))
    lab_flat = lab.ravel()
    for code, zm in zones:
        inside = ndi.sum(zm, lab, np.arange(1, n + 1))
        frac = inside / np.maximum(sizes, 1)
        for i in np.flatnonzero(frac > 0.5) + 1:
            if owner[i] == 0:
                if frac[i - 1] > 0.85 or sizes[i - 1] < 400:
                    owner[i] = code
                else:
                    split.append((i, code, zm))
    lbl = owner[lab]
    for i, code, zm in split:
        lbl[(lab == i) & zm] = code
    lbl[lab == 0] = -1
    masks = {}
    for code, name in ((0, "body"), (1, "armL"), (2, "armR"), (3, "padL"), (4, "padR")):
        core = lbl == code
        if not core.any():
            continue
        m = ndi.binary_dilation(core, disk(OUTLINE_R)) & (a > 0)
        if name != "body":
            # isolated outline bits (claw tips etc.) that touch the layer but no other interior
            pass
        masks[name] = m
    # outline pixels nobody reached (far from every interior): give them to whoever is nearest
    anym = np.zeros(a.shape, bool)
    for m in masks.values():
        anym |= m
    left = (a > 0) & ~anym
    if left.any():
        idx = ndi.distance_transform_edt(lbl < 0, return_distances=False, return_indices=True)
        near = lbl[idx[0], idx[1]]
        for code, name in ((0, "body"), (1, "armL"), (2, "armR"), (3, "padL"), (4, "padR")):
            if name in masks:
                masks[name] |= left & (near == code)
    # outline shared by an arm and its pad belongs to the pad only (the pad is drawn over the arm, and a
    # rotating arm must not carry the pad's edge with it)
    for side, code in (("L", 3), ("R", 4)):
        if "arm" + side in masks and "pad" + side in masks:
            near_pad = ndi.binary_dilation(lbl == code, disk(OUTLINE_R))
            masks["arm" + side] &= ~(near_pad & (lbl != (1 if side == "L" else 2)))
    # the body never loses pixels to the pads (it keeps a copy underneath)
    body = (a > 0).copy()
    for nm in ("armL", "armR"):
        if nm in masks:
            only = masks[nm] & ~ndi.binary_dilation(lbl == 0, disk(OUTLINE_R)) | (lbl == (1 if nm == "armL" else 2))
            body &= ~only
    masks["body"] = body
    return masks, lbl


def debug(k):
    rgb, a = load(k)
    masks, lbl = segment(k, rgb, a)
    base = np.dstack([rgb, a]).astype(np.float32) / 255
    out = np.ones(a.shape + (3,), np.float32)
    col = {"armL": (1, 0.2, 0.2), "armR": (0.2, 0.4, 1), "padL": (1, 0.8, 0.1), "padR": (0.1, 0.9, 0.3)}
    rgbf = base[..., :3] * base[..., 3:] + (1 - base[..., 3:])
    out = rgbf * 0.6 + 0.4
    for nm, c in col.items():
        if nm in masks:
            m = masks[nm]
            out[m] = out[m] * 0.45 + np.array(c) * 0.55
    hole = (a > 0) & ~masks["body"]
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    R = RIG2[k]
    for key, c in (("arm_zone", (200, 0, 0)), ("pad_zone", (160, 120, 0)), ("behind", (0, 120, 0))):
        for pts in R[key].values():
            d.line([tuple(p) for p in pts] + [tuple(pts[0])], fill=c, width=2)
    for arm in R["arms"].values():
        d.line([arm["S"], arm["E"], arm["H"]], fill=(0, 0, 0), width=4)
    for lg in R["legs"].values():
        d.line([lg["hip"], lg["knee"], lg["ankle"]], fill=(0, 0, 0), width=4)
    im.save(os.path.join(HERE, "_dbg", "seg%d.png" % k))
    # body alone
    b = np.dstack([rgb, np.where(masks["body"], a, 0)])
    bg = Image.new("RGBA", (a.shape[1], a.shape[0]), (255, 255, 255, 255))
    bg.alpha_composite(Image.fromarray(b.astype(np.uint8)))
    bg.convert("RGB").save(os.path.join(HERE, "_dbg", "body%d.png" % k))
    print("stage", k, {n: int(m.sum()) for n, m in masks.items()})


if __name__ == "__main__":
    for k in [int(x) for x in sys.argv[1:]] or RIG2:
        debug(k)
