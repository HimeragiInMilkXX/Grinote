"""Bitmaps for the per-stage action rigs -> parts/ + parts/meta2.json

per stage k:
  body{k}.png        everything except the arms (shoulder pads stay on the body as an under-copy);
                     stage 1: the torso side hidden behind the stubby arms is inpainted + outlined
  arm{k}{L|R}.png    arm layer; its top is extended (inpainted) under the shoulder pad so a raised arm
                     never shows a cut edge
  pad{k}{L|R}.png    shoulder armour layer, drawn over the arm
  lid{k}{L|R}T.png   eyelids. stages 1-2: copied from the evolution rig; stages 3-5: new slanted lids
also copies sil*/fx bitmaps and the evolution meta from ../rig/parts.
All crops keep original-pixel geometry in meta (centre, size) and are stored at bitmap scale b.
"""
import json, math, os, shutil, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rigdata2 import STAGES, RIG2  # noqa: E402
from imgutil import bleed, inpaint  # noqa: E402
from segment import segment, load, poly_mask, disk  # noqa: E402

OLD = os.path.join(os.path.dirname(HERE), "rig", "parts")
OUT = os.path.join(HERE, "parts")
os.makedirs(OUT, exist_ok=True)
META_OLD = json.load(open(os.path.join(OLD, "meta.json")))["stages"]
DARK = np.array([34, 16, 52], np.float32)

# eyes of stages 3-5 (orig px): centre, half axes, slant (deg, + = inner corner lower for the left eye)
EYES2 = {
    3: {"L": (518, 155, 21, 11.5, 42), "R": (636, 155, 20, 12, -45)},
    4: {"L": (466, 214, 27, 14, 41), "R": (605, 214, 26.5, 13.5, -44.5)},
    5: {"L": (446, 127, 24, 12.5, 38), "R": (564, 127, 24, 12.5, -38)},
}


def save(arr, name):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name), optimize=True)


def crop_layer(rgb, alpha, b, name, pad=6):
    """crop to alpha bbox, bleed colours, scale by b; returns centre/size meta in orig px."""
    ys, xs = np.nonzero(alpha > 0)
    x0, x1 = max(0, xs.min() - pad), min(alpha.shape[1], xs.max() + pad + 1)
    y0, y1 = max(0, ys.min() - pad), min(alpha.shape[0], ys.max() + pad + 1)
    a = alpha[y0:y1, x0:x1].astype(np.uint8)
    c = bleed(rgb[y0:y1, x0:x1], a)
    W, H = x1 - x0, y1 - y0
    bw, bh = max(2, round(W * b)), max(2, round(H * b))
    img = Image.fromarray(np.dstack([c, a])).resize((bw, bh), Image.LANCZOS)
    img.save(os.path.join(OUT, name), optimize=True)
    return {"c": [x0 + W / 2, y0 + H / 2], "px": [bw, bh], "wh": [W, H], "box": [int(x0), int(y0), int(x1), int(y1)]}


def capsule_mask(shape, p0, p1, r):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]].astype(np.float32)
    p0 = np.array(p0, np.float32); p1 = np.array(p1, np.float32)
    d = p1 - p0
    t = np.clip(((xx - p0[0]) * d[0] + (yy - p0[1]) * d[1]) / max(1e-6, d @ d), 0, 1)
    qx, qy = p0[0] + t * d[0], p0[1] + t * d[1]
    return np.hypot(xx - qx, yy - qy) <= r


def fill_region(rgb, known, fill, box_pad=40):
    """inpaint rgb inside `fill` from `known` pixels (local box)."""
    ys, xs = np.nonzero(fill)
    if len(xs) == 0:
        return rgb
    x0, x1 = max(0, xs.min() - box_pad), min(rgb.shape[1], xs.max() + box_pad)
    y0, y1 = max(0, ys.min() - box_pad), min(rgb.shape[0], ys.max() + box_pad)
    sub = rgb[y0:y1, x0:x1].astype(np.float32).copy()
    unk = ~known[y0:y1, x0:x1]
    sub = inpaint(sub, unk, iters=500)
    out = rgb.copy()
    f = fill[y0:y1, x0:x1]
    out[y0:y1, x0:x1][f] = np.clip(sub[f], 0, 255).astype(np.uint8)
    return out


def remove_specks(m, min_px=400):
    lab, n = ndi.label(m)
    if n <= 1:
        return m
    sz = ndi.sum(np.ones_like(lab), lab, np.arange(1, n + 1))
    keep = np.zeros(n + 1, bool)
    keep[1:] = sz >= min_px
    return keep[lab]


meta = {"stages": {}}
for k in STAGES:
    R2 = RIG2[k]
    Mo = META_OLD[str(k)]
    b = Mo["b"]
    rgb, a = load(k)
    rgb = bleed(rgb, a)
    masks, lbl = segment(k, rgb, a)
    st = {"b": b, "s": Mo["s"], "feet": Mo["feet"], "layers": {}}

    # ------------------------------------------------ body
    body_m = remove_specks(masks["body"])
    feather = np.array(Image.fromarray((body_m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))) / 255.0
    body_a = a.astype(np.float32) * np.where(body_m, 1.0, feather)
    body_rgb = rgb.copy()
    for side, poly in R2["behind"].items():
        pm = poly_mask(a.shape, poly)
        fill = pm & (body_a < 250)
        lum = body_rgb.astype(np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)
        known = (body_a >= 250) & ~fill & (lum >= 75)      # galaxy skin only, not outlines/armour
        body_rgb = fill_region(body_rgb, known, fill)
        new_a = np.maximum(body_a, np.where(fill, 255.0, 0))
        # outline the new silhouette edge inside the filled area
        outside = new_a < 128
        dist = ndi.distance_transform_edt(~outside)
        edge = fill & (dist < 8)
        k_ = np.clip((8 - dist) / 3.0, 0, 1)[..., None]
        body_rgb = np.where(edge[..., None], body_rgb * (1 - k_) + DARK * k_, body_rgb).astype(np.uint8)
        # soften the outer boundary
        new_a = np.where(fill, np.clip(dist * 255 / 1.5, 0, 255), new_a)
        body_a = new_a
    for side in "LR":
        if "pad" + side not in masks:
            continue
        A = R2["arms"][side]
        S, E = np.array(A["S"], float), np.array(A["E"], float)
        c0 = S + (E - S) * 0.30
        yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
        disc = np.hypot(xx - c0[0], yy - c0[1]) <= A["r"][0] * 1.25
        hole = masks["arm" + side] & (body_a < 250) & disc
        if not hole.any():
            continue
        lum = rgb.astype(np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)
        # skin colour from the arm + torso galaxy, never the dark armour/outlines
        known = (a >= 250) & ~hole & (lum >= 75) & (masks["arm" + side] | (body_a >= 250))
        body_rgb = fill_region(body_rgb, known, hole)
        new_a = np.maximum(body_a, np.where(hole, 255.0, 0))
        outside = new_a < 128
        dist = ndi.distance_transform_edt(~outside)
        edge = hole & (dist < 8)
        k_ = np.clip((8 - dist) / 3.0, 0, 1)[..., None]
        body_rgb = np.where(edge[..., None], body_rgb * (1 - k_) + DARK * k_, body_rgb).astype(np.uint8)
        body_a = np.where(hole, np.clip(dist * 255 / 1.5, 0, 255), new_a)
    # body is cropped with the evolution crop so the mesh geometry matches the old rig
    x0, y0, W, H = Mo["crop"]
    bw, bh = Mo["body_px"]
    crop = np.dstack([bleed(body_rgb, body_a.astype(np.uint8)), body_a.astype(np.uint8)])[y0:y0 + H, x0:x0 + W]
    Image.fromarray(crop).resize((bw, bh), Image.LANCZOS).save(os.path.join(OUT, "body%d.png" % k), optimize=True)
    st["layers"]["body"] = {"c": Mo["body_c"], "px": [bw, bh], "wh": [W, H]}

    # ------------------------------------------------ arms (+ extension under the pad)
    for side in "LR":
        am = masks["arm" + side]
        arm_a = a.astype(np.float32) * am
        arm_rgb = rgb.copy()
        A = R2["arms"][side]
        padm = masks.get("pad" + side)
        if padm is not None:
            S, E = np.array(A["S"], float), np.array(A["E"], float)
            cap = capsule_mask(a.shape, S, E, A["r"][0] * 1.0)
            solid_pad = ndi.binary_erosion(padm & (a >= 250), disk(3))
            ext = cap & solid_pad & (arm_a < 250)
            lum = rgb.astype(np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)
            known = (arm_a >= 250) & ~ext & (lum >= 75)
            arm_rgb = fill_region(arm_rgb, known, ext)
            dist = ndi.distance_transform_edt(cap)
            arm_a = np.maximum(arm_a, np.where(ext, np.clip(dist * 255 / 2.0, 0, 255), 0))
        st["layers"]["arm" + side] = crop_layer(arm_rgb, arm_a, b, "arm%d%s.png" % (k, side))
        if padm is not None:
            pad_a = a.astype(np.float32) * padm
            st["layers"]["pad" + side] = crop_layer(rgb, pad_a, b, "pad%d%s.png" % (k, side))

    # ------------------------------------------------ eyelids
    if k in EYES2:
        lids = {}
        for side, (cx, cy, rx, ry, ang) in EYES2[k].items():
            m = 12
            rr = math.radians(ang)
            yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
            u = (xx - cx) * math.cos(rr) + (yy - cy) * math.sin(rr)
            v = -(xx - cx) * math.sin(rr) + (yy - cy) * math.cos(rr)
            inner = (u / (rx + 6)) ** 2 + (v / (ry + 6)) ** 2 <= 1
            skin = fill_region(rgb, ~inner & (a > 250), inner, box_pad=30)
            # sample the inpainted skin into the eye's local frame (u right, v down)
            Wl, Hl = int(2 * (rx + m)), int(2 * (ry + m))
            ss = 1
            uu, vv = np.meshgrid(np.arange(Wl) - Wl / 2 + 0.5, np.arange(Hl) - Hl / 2 + 0.5)
            X = cx + uu * math.cos(rr) - vv * math.sin(rr)
            Y = cy + uu * math.sin(rr) + vv * math.cos(rr)
            ix = np.clip(np.round(X).astype(int), 0, a.shape[1] - 1)
            iy = np.clip(np.round(Y).astype(int), 0, a.shape[0] - 1)
            loc = skin[iy, ix].astype(np.float32)
            shade = 1.0 - 0.12 * np.clip(-vv / ry, 0, 1)
            loc = loc * shade[..., None]
            lash_v = lambda U: ry * (0.58 + 0.16 * (1 - np.clip((U / rx) ** 2, 0, 1)))
            cyv = lash_v(uu)
            upper_a = np.clip(cyv + 1.5 - vv, 0, 1)
            st_img = Image.new("L", (Wl * 4, Hl * 4), 0)
            dr = ImageDraw.Draw(st_img)
            pts = [((U + Wl / 2) * 4, (lash_v(U) + Hl / 2) * 4) for U in np.linspace(-rx * 1.02, rx * 1.02, 40)]
            lw = max(3, round(ry * 0.32))
            dr.line(pts, fill=255, width=lw * 4, joint="curve")
            stroke = np.array(st_img.resize((Wl, Hl), Image.LANCZOS)).astype(np.float32) / 255
            up_rgb = loc * (1 - stroke[..., None]) + DARK * stroke[..., None]
            up_a = np.maximum(upper_a, stroke)
            yb = int(math.ceil(Hl / 2 + ry * 0.74 + lw)) + 1
            save(np.dstack([up_rgb, up_a * 255])[:yb], "lid%d%sT.png" % (k, side))
            lids[side] = {"cx": cx, "cy": cy, "rx": rx, "ry": ry, "ang": ang, "W": Wl, "H": Hl, "T_h": yb}
        st["lids2"] = lids
    elif "lids" in Mo:
        for side in "LR":
            for tb in "TB":
                shutil.copy(os.path.join(OLD, "lid%d%s%s.png" % (k, side, tb)), OUT)
    st["old"] = Mo
    meta["stages"][str(k)] = st
    print("stage", k, {n: v["px"] for n, v in st["layers"].items()})

for f in os.listdir(OLD):
    if f.startswith("sil") or f in ("aura.png", "flash.png", "ring.png", "spark.png", "eyeglow.png", "shadow.png"):
        shutil.copy(os.path.join(OLD, f), OUT)
with open(os.path.join(OUT, "meta2.json"), "w") as fh:
    json.dump(meta, fh, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
print("wrote", OUT)
