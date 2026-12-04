"""Prepare bitmaps for the evolution rig.

  stage images : clean stray background-removal blotches, alpha-bleed edges, crop, scale -> parts/body{k}.png
  silhouettes  : glowing white silhouette + halo for the evolve effect           -> parts/sil{k}.png
  eye lids     : inpainted skin lids with a lash line (stages with eye_kind=blink) -> parts/lid{k}{L|R}{T|B}.png
  fx           : aura / flash / ring / spark / eye glow / shadow
writes parts/meta.json (all geometry in original image px unless noted).
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rigdata import STAGES, H5, HEIGHT_FRAC, BITMAP_HEADROOM  # noqa: E402

SRC = os.path.dirname(HERE)
OUT = os.path.join(HERE, "parts")
os.makedirs(OUT, exist_ok=True)


# ----------------------------------------------------------------------------- helpers
def clean_alpha(a):
    """keep only big connected solid blobs (+ their antialiased fringe)."""
    # geodesic reconstruction: seed = thick body cores (specks erode away), grow inside the solid mask
    solid = Image.fromarray(np.where(a >= 128, 255, 0).astype(np.uint8), "L")
    smask = np.array(solid) > 0
    seed = np.array(solid.filter(ImageFilter.MinFilter(21))) > 0
    for _ in range(2000):
        grown = np.array(Image.fromarray((seed * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
        grown &= smask
        if (grown == seed).all():
            break
        seed = grown
    keep = seed
    k = Image.fromarray((keep * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(9))
    k = np.array(k) > 0
    return np.where(k, a, 0).astype(np.uint8), int(keep.sum())


def bleed(rgb, a):
    """fill RGB of transparent pixels with nearby colours (no dark fringes when filtered)."""
    rgb = rgb.astype(np.float32)
    af = (a.astype(np.float32) / 255.0)
    out = rgb.copy()
    filled = a > 0
    for r in (3, 10, 30, 90):
        pm = Image.fromarray(np.clip(rgb * af[..., None], 0, 255).astype(np.uint8))
        aa = Image.fromarray((af * 255).astype(np.uint8))
        pb = np.array(pm.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
        ab = np.array(aa.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0
        ok = (~filled) & (ab > 0.01)
        out[ok] = pb[ok] / ab[ok][:, None]
        filled |= ok
    return np.clip(out, 0, 255).astype(np.uint8)


def inpaint(rgb, mask, iters=600):
    """harmonic fill of mask (True = unknown), coarse-to-fine Jacobi."""
    img = rgb.astype(np.float32).copy()

    def solve(img, mask, iters):
        known = ~mask
        if known.any():
            img[mask] = img[known].mean(0)
        for _ in range(iters):
            p = np.pad(img, ((1, 1), (1, 1), (0, 0)), mode="edge")
            avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
            img[mask] = avg[mask]
        return img

    h, w = mask.shape
    sh, sw = max(2, h // 4), max(2, w // 4)
    small = np.array(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((sw, sh), Image.BILINEAR)).astype(np.float32)
    smask = np.array(Image.fromarray(mask.astype(np.uint8) * 255).resize((sw, sh), Image.BILINEAR)) > 20
    small = solve(small, smask, iters)
    up = np.array(Image.fromarray(np.clip(small, 0, 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)).astype(np.float32)
    img[mask] = up[mask]
    img = solve_keep(img, mask, iters // 3)
    return img


def solve_keep(img, mask, iters):
    for _ in range(iters):
        p = np.pad(img, ((1, 1), (1, 1), (0, 0)), mode="edge")
        avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
        img[mask] = avg[mask]
    return img


def save(arr, name):
    Image.fromarray(arr).save(os.path.join(OUT, name), optimize=True)


def radial(size, stops):
    """stops: [(r_frac, (r,g,b,a)), ...] radial gradient RGBA uint8."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2
    d = np.hypot(xx - c, yy - c) / c
    out = np.zeros((size, size, 4), np.float32)
    rs = [s[0] for s in stops]
    for ch in range(4):
        out[..., ch] = np.interp(d, rs, [s[1][ch] for s in stops])
    return np.clip(out, 0, 255).astype(np.uint8)


# ----------------------------------------------------------------------------- stages
meta = {"stages": {}}
solid_h = {}
for k, R in STAGES.items():
    im = np.array(Image.open(os.path.join(SRC, "%d.png" % k)).convert("RGBA"))
    a0 = im[..., 3]
    a, nkeep = clean_alpha(a0)
    removed = int(((a0 > 0) & (a == 0)).sum())
    rgb = bleed(im[..., :3], a)
    ys = np.where((a >= 128).any(1))[0]
    xs = np.where((a > 0).any(0))[0]
    y_top, y_bot = int(ys.min()), int(ys.max())
    solid_h[k] = y_bot - y_top
    feet_rows = a[y_bot - 30:y_bot + 1] >= 128
    fx = np.where(feet_rows.any(0))[0]
    feet = ((fx.min() + fx.max()) / 2.0, float(y_bot))
    s = H5 * HEIGHT_FRAC[k] / solid_h[k]
    b = min(1.0, BITMAP_HEADROOM * s)

    # crop
    yy = np.where((a > 0).any(1))[0]
    x0, x1 = max(0, xs.min() - 6), min(a.shape[1], xs.max() + 7)
    y0, y1 = max(0, yy.min() - 6), min(a.shape[0], yy.max() + 7)
    crop = np.dstack([rgb, a])[y0:y1, x0:x1]
    W, H = x1 - x0, y1 - y0
    bw, bh = max(2, round(W * b)), max(2, round(H * b))
    body = np.array(Image.fromarray(crop).resize((bw, bh), Image.LANCZOS))
    save(body, "body%d.png" % k)

    # silhouette (+ halo) at the same bitmap scale, padded
    M = 70
    pad = np.zeros((H + 2 * M, W + 2 * M), np.float32)
    pad[M:M + H, M:M + W] = a[y0:y1, x0:x1] / 255.0
    lum = np.zeros_like(pad)
    lum[M:M + H, M:M + W] = (rgb[y0:y1, x0:x1].astype(np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)) / 255.0
    lo, hi = np.percentile(lum[pad > 0.5], [5, 95])
    ln = np.clip((lum - lo) / max(1e-3, hi - lo), 0, 1)
    fill = np.array([250, 243, 255], np.float32)
    srgb = fill[None, None] * (0.80 + 0.20 * ln[..., None])
    pil_a = Image.fromarray((pad * 255).astype(np.uint8))
    halo = np.array(pil_a.filter(ImageFilter.GaussianBlur(26))).astype(np.float32) / 255.0
    halo = np.clip(halo * 1.6, 0, 1) * 0.9
    hrgb = np.array([205, 140, 255], np.float32)
    out_a = pad + halo * (1 - pad)
    out_rgb = (srgb * pad[..., None] + hrgb * (halo * (1 - pad))[..., None]) / np.maximum(out_a, 1e-4)[..., None]
    sil = np.dstack([np.clip(out_rgb, 0, 255), out_a * 255]).astype(np.uint8)
    sw, shh = max(2, round((W + 2 * M) * b)), max(2, round((H + 2 * M) * b))
    save(np.array(Image.fromarray(sil).resize((sw, shh), Image.LANCZOS)), "sil%d.png" % k)

    st = {"s": s, "b": b, "feet": feet, "crop": [x0, y0, W, H],
          "body_c": [x0 + W / 2, y0 + H / 2], "body_px": [bw, bh], "sil_px": [sw, shh],
          "solid_top": y_top, "removed_px": removed}

    # eye lids
    if R["eye_kind"] == "blink":
        lids = {}
        for side, (cx, cy, rx, ry) in R["eyes"].items():
            m = 12
            lx0, ly0 = int(cx - rx - m), int(cy - ry - m)
            lx1, ly1 = int(cx + rx + m), int(cy + ry + m)
            patch = rgb[ly0:ly1, lx0:lx1].astype(np.float32)
            hh, ww = patch.shape[:2]
            yy_, xx_ = np.mgrid[0:hh, 0:ww].astype(np.float32)
            ex, ey = cx - lx0, cy - ly0
            ell = ((xx_ - ex) / (rx + 7)) ** 2 + ((yy_ - ey) / (ry + 7)) ** 2 <= 1
            ell_out = ((xx_ - ex) / (rx + 10)) ** 2 + ((yy_ - ey) / (ry + 10)) ** 2 > 1
            mask = ~ell_out
            skin = inpaint(patch, mask)
            # slight soft shading: darker toward the top (lid crease), lighter bottom
            shade = 1.0 - 0.10 * np.clip((ey - yy_) / ry, 0, 1)
            skin = skin * shade[..., None]
            # lash curve (closed-eye smile "U"): corners at +0.05ry, middle at +0.30ry
            ss = 4
            curve_y = lambda X: ey + ry * (0.05 + 0.25 * (1 - np.clip(((X - ex) / rx) ** 2, 0, 1)))
            cy_px = curve_y(xx_)
            upper_a = np.clip(cy_px + 1.5 - yy_, 0, 1)        # 1 above curve
            lower_a = np.clip(yy_ - (cy_px - 4), 0, 1)         # overlaps under the lash
            # stroke drawn supersampled
            st_img = Image.new("L", (ww * ss, hh * ss), 0)
            dr = ImageDraw.Draw(st_img)
            pts = [((X) * ss, curve_y(X) * ss) for X in np.linspace(ex - rx * 0.97, ex + rx * 0.97, 60)]
            lw = max(5, round(rx * 0.13))
            dr.line(pts, fill=255, width=lw * ss, joint="curve")
            for p in (pts[0], pts[-1]):
                dr.ellipse([p[0] - lw * ss / 2, p[1] - lw * ss / 2, p[0] + lw * ss / 2, p[1] + lw * ss / 2], fill=255)
            stroke = np.array(st_img.resize((ww, hh), Image.LANCZOS)).astype(np.float32) / 255.0
            dark = np.array([34, 16, 52], np.float32)
            up_rgb = skin * (1 - stroke[..., None]) + dark * stroke[..., None]
            up_a = np.maximum(upper_a, stroke)
            yb = int(math.ceil(np.max(cy_px[ell]) + lw)) + 1    # upper lid image ends just below the lash
            yt = int(math.floor(np.min(cy_px[ell]) - 6))       # lower lid image starts above the lash
            up = np.dstack([up_rgb, up_a * 255])[:yb]
            lo_ = np.dstack([skin, lower_a * 255])[yt:]
            save(np.clip(up, 0, 255).astype(np.uint8), "lid%d%sT.png" % (k, side))
            save(np.clip(lo_, 0, 255).astype(np.uint8), "lid%d%sB.png" % (k, side))
            lids[side] = {"top": ly0, "bot": ly1, "x0": lx0, "w": ww, "T_h": yb, "B_h": hh - yt,
                          "cx": cx, "cy": cy, "rx": rx, "ry": ry}
        st["lids"] = lids
    meta["stages"][str(k)] = st
    print("stage %d: s=%.3f b=%.3f feet=(%.0f,%.0f) body %dx%d  stray px removed %d" %
          (k, s, b, feet[0], feet[1], bw, bh, removed))

# ----------------------------------------------------------------------------- fx
save(radial(512, [(0, (195, 130, 255, 175)), (0.3, (170, 95, 255, 115)), (0.6, (125, 60, 230, 38)), (0.8, (100, 45, 210, 8)), (1, (90, 40, 200, 0))]), "aura.png")
save(radial(512, [(0, (255, 255, 255, 255)), (0.25, (255, 245, 255, 235)), (0.55, (235, 200, 255, 110)), (1, (200, 150, 255, 0))]), "flash.png")
ring = radial(512, [(0, (255, 255, 255, 0)), (0.78, (240, 210, 255, 0)), (0.88, (255, 240, 255, 230)), (0.94, (220, 170, 255, 120)), (1, (200, 150, 255, 0))])
save(ring, "ring.png")
save(radial(128, [(0, (255, 190, 255, 230)), (0.4, (240, 120, 255, 120)), (1, (200, 80, 255, 0))]), "eyeglow.png")
# 4-point star sparkle
n = 96
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
c = (n - 1) / 2
dx, dy = np.abs(xx - c) / c, np.abs(yy - c) / c
star = np.clip(1 - (np.sqrt(dx) + np.sqrt(dy)) / 1.0, 0, 1) ** 1.2
core = np.clip(1 - np.hypot(dx, dy) * 3.2, 0, 1)
sa = np.clip(star * 1.6 + core, 0, 1)
srgb = np.dstack([np.full_like(sa, 255), 235 - 60 * (1 - core), np.full_like(sa, 255)])
save(np.dstack([srgb, sa * 255]).astype(np.uint8), "spark.png")
# ground shadow
sh = Image.new("L", (440, 90), 0)
ImageDraw.Draw(sh).ellipse([30, 15, 410, 75], fill=255)
sh = np.array(sh.filter(ImageFilter.GaussianBlur(12))).astype(np.float32) / 255.0
save(np.dstack([np.full(sh.shape + (3,), 30, np.uint8), (sh * 110).astype(np.uint8)]), "shadow.png")

with open(os.path.join(OUT, "meta.json"), "w") as fh:
    json.dump(meta, fh, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
print("wrote", OUT)
