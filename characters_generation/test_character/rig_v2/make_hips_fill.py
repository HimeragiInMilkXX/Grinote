"""Underlay drawn behind legs+torso so rotating thighs never reveal white gaps at the hips."""
import json, os
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(HERE, "parts_v2")
meta = json.load(open(os.path.join(P, "meta.json")))
W, H = 1254, 1254
mask = np.zeros((H, W), bool); cols = []
for k in ("legL", "legR"):
    m = meta[k]; a = np.array(Image.open(os.path.join(P, m["file"])).convert("RGBA"))
    sub = np.zeros((H, W), bool); sub[m["y0"]:m["y0"] + a.shape[0], m["x0"]:m["x0"] + a.shape[1]] = a[..., 3] > 128
    sub[1060:] = False                       # thigh tops only
    mask |= sub
    rgb = a[..., :3][(a[..., 3] > 200)]
    g = rgb[(rgb[:, 1] > 150) & (rgb[:, 0] < 170) & (rgb[:, 2] < 110)]   # body green, not outline/spots
    cols.append(np.median(g, 0))
col = np.mean(cols, 0).astype(np.uint8)
er = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))   # stay inside the silhouette
ys, xs = np.nonzero(np.array(er))
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
out = np.zeros((y1 - y0, x1 - x0, 4), np.uint8); out[..., :3] = col; out[..., 3] = np.array(er)[y0:y1, x0:x1]
Image.fromarray(out).save(os.path.join(P, "hips_fill.png"))
meta["hips_fill"] = {"file": "hips_fill.png", "x0": int(x0), "y0": int(y0), "w": int(x1 - x0), "h": int(y1 - y0),
                     "cx": (x0 + x1) / 2, "cy": (y0 + y1) / 2}
json.dump(meta, open(os.path.join(P, "meta.json"), "w"), indent=1)
print("hips_fill", meta["hips_fill"], "color", col)
