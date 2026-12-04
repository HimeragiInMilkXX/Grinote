"""image helpers shared with rig/prep.py (copied)."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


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


