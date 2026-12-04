"""Evolution rig for stages 1-5 -> evolution.scene.json  (then: node make_riv.mjs evolution.scene.json ../one_evolution.riv)

Per stage: one skinned mesh (anchor/spine/head/arms/tail-chain bones), blink lids (1-2) or eye glow (3-5).
Animations: idle1..idle5 (loops), grow1..grow4 (one-shot evolve N -> N+1).
State machine "Evolution": number input `stage` (1-5).
  - start: shows Idle<stage>
  - stage raised above the current one -> plays Grow (chains through stages if raised by more than 1)
  - stage lowered -> jumps straight to that idle (for resets / testing)
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rigdata import STAGES, ART_W, ART_H, GROUND, X0  # noqa: E402

META = json.load(open(os.path.join(HERE, "parts", "meta.json")))["stages"]
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "evolution.scene.json")
DEBUG = "--debug" in sys.argv
FPS = 60
TAU = 2 * math.pi
GRID = 24.0          # mesh spacing (orig px)
SOFT = 13.0          # weight softness (orig px)


# ===================================================================== math
def ang(v): return math.degrees(math.atan2(v[1], v[0]))
def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def ease_out(t): t = clamp(t); return 1 - (1 - t) ** 3
def ease_in(t): t = clamp(t); return t ** 3
def ramp(f, a, b, fn=smooth): return fn((f - a) / (b - a)) if b > a else float(f >= a)


def seg_dist(P, a, b):
    """P: (N,2). returns distance to segment and t in [0,1]"""
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / max(1e-9, d @ d), 0, 1)
    q = a + t[:, None] * d
    return np.linalg.norm(P - q, axis=1), t


def cap_sd(P, cap):
    a, b, r = cap
    d, _ = seg_dist(P, a, b)
    return d - r


def ell_sd(P, e):
    cx, cy, rx, ry = e
    n = np.hypot((P[:, 0] - cx) / rx, (P[:, 1] - cy) / ry)
    return (n - 1) * min(rx, ry)


def tail_sd(P, pts, rad):
    best = np.full(len(P), 1e9); s_best = np.zeros(len(P))
    cum = [0.0]
    for i in range(len(pts) - 1):
        cum.append(cum[-1] + math.dist(pts[i], pts[i + 1]))
    for i in range(len(pts) - 1):
        d, t = seg_dist(P, pts[i], pts[i + 1])
        r = rad[i] + (rad[i + 1] - rad[i]) * t
        sd = d - r
        L = cum[i + 1] - cum[i]
        s = cum[i] + t * L
        if i == 0:   # allow negative arc length before the root
            a = np.asarray(pts[0], float); dv = (np.asarray(pts[1], float) - a) / L
            raw = (P - a) @ dv
            s = np.where(raw < 0, raw, s)
        m = sd < best
        best[m] = sd[m]; s_best[m] = s[m]
    return best, s_best, cum


# ===================================================================== scene
groups, bones, images, shapes = [], [], [], []


def G(id, parent, x, y, **kw):
    g = {"id": id, "x": round(float(x), 3), "y": round(float(y), 3)}
    if parent:
        g["parent"] = parent
    g.update(kw)
    groups.append(g)


def IMG(id, parent, x, y, png, scale=1.0, **kw):
    d = {"id": id, "pngPath": "parts/" + png, "parent": parent, "x": round(float(x), 3),
         "y": round(float(y), 3), "scale": scale}
    d.update(kw)
    images.append(d)


def RB(id, parent, x, y, rot, L):
    bones.append({"id": id, "parent": parent, "x": round(float(x), 3), "y": round(float(y), 3),
                  "rotation": round(rot, 4), "length": round(L, 3)})


def CB(id, parent, rel, L):
    bones.append({"id": id, "parent": parent, "rotation": round(rel, 4), "length": round(L, 3)})


REST = {}       # (target, prop) -> rest value, per stage
STAGE_KEYS = {k: [] for k in STAGES}
GLOBAL_KEYS = []
INFO = {}


def rest(key, val, stage=None):
    REST[key] = val
    (STAGE_KEYS[stage] if stage else GLOBAL_KEYS).append(key)


# ---- shared back fx
G("fx", None, X0, GROUND)
G("shadowG", "fx", 0, 0)
IMG("shadow", "shadowG", 0, 0, "shadow.png")
G("auraG", "fx", 0, -400, opacity=0)
IMG("aura", "auraG", 0, 0, "aura.png", scale=1.0)
for key, v in ((("shadowG", "scaleX"), 1), (("shadowG", "scaleY"), 1), (("auraG", "opacity"), 0),
               (("auraG", "scaleX"), 1), (("auraG", "scaleY"), 1), (("auraG", "y"), -400)):
    rest(key, v)

weights_dbg = {}
for k, R in STAGES.items():
    M = META[str(k)]
    s, b = M["s"], M["b"]
    F = np.array(M["feet"], float)
    rel = lambda p: (p[0] - F[0], p[1] - F[1])
    hips = np.array(R["hips"], float); neck = np.array(R["neck"], float)
    st, col, sil = "st%d" % k, "col%d" % k, "sil%d" % k
    G(st, None, X0, GROUND, scaleX=s, scaleY=s, opacity=1.0 if k == 1 else 0.0)
    G(col, st, 0, 0)
    G("torso%d" % k, col, *rel(hips))
    G("head%d" % k, "torso%d" % k, *(neck - hips))
    G(sil, st, 0, 0, opacity=0)
    for p in ("opacity",):
        rest((st, p), 1.0 if k == 1 else 0.0)
        rest((col, p), 1.0)
        rest((sil, p), 0.0)
    rest((st, "x"), X0)
    rest((sil, "scaleX"), 1.0); rest((sil, "scaleY"), 1.0)

    # ---- bones
    names = []
    RB("anc%d" % k, col, 0, -20, -90, 40); names.append("anc%d" % k)
    t0, t1, _ = R["torso"]
    RB("sp%d" % k, "torso%d" % k, 0, 0, -90, abs(t0[1] - t1[1])); names.append("sp%d" % k)
    RB("hd%d" % k, "head%d" % k, 0, 0, -90, 100); names.append("hd%d" % k)
    arm_rest = {}
    for side in "LR":
        a0, a1, _ = R["arms"][side]
        a = ang(np.subtract(a1, a0))
        arm_rest[side] = a
        RB("arm%d%s" % (k, side), "torso%d" % k, a0[0] - hips[0], a0[1] - hips[1], a, math.dist(a0, a1))
        names.append("arm%d%s" % (k, side))
    tp = R["tail"]
    TA = [ang(np.subtract(tp[i + 1], tp[i])) for i in range(len(tp) - 1)]
    TL = [math.dist(tp[i], tp[i + 1]) for i in range(len(tp) - 1)]
    tnames = ["t%d_%d" % (k, i) for i in range(len(TA))]
    RB(tnames[0], col, *rel(tp[0]), TA[0], TL[0])
    for i in range(1, len(TA)):
        CB(tnames[i], tnames[i - 1], TA[i] - TA[i - 1], TL[i])
    names += tnames
    INFO[k] = dict(arm_rest=arm_rest, TA=TA, tnames=tnames, F=F, hips=hips, neck=neck)

    # ---- rest values of the stage rig
    tg, hg = "torso%d" % k, "head%d" % k
    for key, v in (((tg, "scaleX"), 1.0), ((tg, "scaleY"), 1.0), ((tg, "rotation"), 0.0),
                   ((tg, "y"), rel(hips)[1]),
                   ((hg, "rotation"), 0.0), ((hg, "y"), neck[1] - hips[1]), ((hg, "x"), neck[0] - hips[0])):
        rest(key, v, k)
    for side in "LR":
        rest(("arm%d%s" % (k, side), "rotation"), arm_rest[side], k)
    for i, n in enumerate(tnames):
        rest((n, "rotation"), TA[0] if i == 0 else TA[i] - TA[i - 1], k)

    # ---- skin weights
    bw, bh = M["body_px"]
    Wo, Ho = bw / b, bh / b
    cx, cy = M["body_c"]
    cols, rows = max(8, round(Wo / GRID)), max(8, round(Ho / GRID))
    us, vs = np.meshgrid(np.arange(cols + 1) / cols, np.arange(rows + 1) / rows)
    P = np.stack([cx + (us.ravel() - 0.5) * Wo, cy + (vs.ravel() - 0.5) * Ho], 1)
    nb = len(names)
    nt = len(TA)
    blends = [28] + [0.38 * min(TL[i - 1], TL[i]) for i in range(1, nt)]

    def weights_at(P):
        d_leg = np.min([cap_sd(P, c) for c in R["legs"]], 0)
        d_tor = cap_sd(P, R["torso"])
        d_head = ell_sd(P, R["head"])
        d_arm = {sd: cap_sd(P, R["arms"][sd]) for sd in "LR"}
        d_tail, s_tail, cum = tail_sd(P, tp, R["tail_r"])
        D = np.stack([d_leg, d_tor, d_head, d_arm["L"], d_arm["R"], d_tail], 1)
        E = np.exp(-(D - D.min(1, keepdims=True)) / SOFT)
        E /= E.sum(1, keepdims=True)
        Wm = np.zeros((len(P), nb))
        Wm[:, :5] += E[:, :5]
        # tail: distribute along the chain (joint blends); before the root blend into the anchor
        wt = E[:, 5]
        sv = s_tail
        assigned = np.zeros(len(P), bool)
        for j in range(nt):
            bwj = blends[j]
            m = (~assigned) & (sv >= cum[j] - bwj) & (sv <= cum[j] + bwj)
            t = np.array([smooth(x) for x in (sv[m] - (cum[j] - bwj)) / (2 * bwj)])
            prev = 0 if j == 0 else 5 + j - 1
            Wm[m, prev] += wt[m] * (1 - t)
            Wm[m, 5 + j] += wt[m] * t
            assigned |= m
        m = (~assigned) & (sv < 0)
        Wm[m, 0] += wt[m]
        m = (~assigned) & (sv >= 0)
        jj = np.clip(np.searchsorted(cum, sv[m]) - 1, 0, nt - 1)
        Wm[np.flatnonzero(m), 5 + jj] += wt[m]
        return Wm

    own = weights_at(P)
    # content-aware: a vertex takes the weights of the opaque pixels around it, so triangles that
    # straddle a gap don't drag the edge pixels of one part toward another
    from PIL import Image as _Im
    ba = np.array(_Im.open(os.path.join(HERE, "parts", "body%d.png" % k)))[..., 3].astype(np.float32) / 255
    step = 4.0
    gx = np.arange(cx - Wo / 2, cx + Wo / 2, step); gy = np.arange(cy - Ho / 2, cy + Ho / 2, step)
    GX, GY = np.meshgrid(gx, gy)
    ix = np.clip(((GX - (cx - Wo / 2)) * b).astype(int), 0, bw - 1)
    iy = np.clip(((GY - (cy - Ho / 2)) * b).astype(int), 0, bh - 1)
    A = ba[iy, ix].ravel()
    Q = np.stack([GX.ravel(), GY.ravel()], 1)[A > 0.05]
    A = A[A > 0.05]
    WQ = weights_at(Q)
    Wm = own.copy()
    rad = GRID * 1.05
    for vi in range(len(P)):
        d2 = ((Q - P[vi]) ** 2).sum(1)
        m = d2 < rad * rad
        if not m.any():
            continue
        g = A[m] * np.exp(-d2[m] / (2 * (rad * 0.5) ** 2))
        cov = g.sum()
        avg = (WQ[m] * g[:, None]).sum(0) / max(cov, 1e-6)
        c = clamp(cov / 3.0)
        Wm[vi] = c * avg + (1 - c) * own[vi]
    W = []
    for vi in range(len(P)):
        idx = np.argsort(-Wm[vi])[:4]
        W.append([[int(i), float(Wm[vi, i])] for i in idx if Wm[vi, i] > 1e-3])
    weights_dbg[k] = (P, Wm, cols, rows)
    IMG("body%d" % k, col, cx - F[0], cy - F[1], "body%d.png" % k, scale=1 / b,
        mesh={"columns": cols, "rows": rows, "bones": names, "weights": W})

    # ---- eyes
    if R["eye_kind"] == "blink":
        for side, L in M["lids"].items():
            ex, ey = L["cx"] - neck[0], L["cy"] - neck[1]
            eg = "eye%d%s" % (k, side)
            G(eg, hg, ex, ey, clipBy="clip%d%s" % (k, side))
            shapes.append({"id": "clip%d%s" % (k, side), "type": "ellipse", "parent": eg, "x": 0, "y": 0,
                           "width": 2 * (L["rx"] + 7), "height": 2 * (L["ry"] + 7)})
            xc = L["x0"] + L["w"] / 2 - L["cx"]
            G(eg + "T", eg, 0, L["top"] - L["cy"], scaleY=0)
            IMG("lid%d%sT" % (k, side), eg + "T", xc, L["T_h"] / 2, "lid%d%sT.png" % (k, side))
            G(eg + "B", eg, 0, L["bot"] - L["cy"], scaleY=0)
            IMG("lid%d%sB" % (k, side), eg + "B", xc, -L["B_h"] / 2, "lid%d%sB.png" % (k, side))
            rest((eg + "T", "scaleY"), 0.0, k); rest((eg + "B", "scaleY"), 0.0, k)
    else:
        for side, (ex, ey, r) in R["eyes"].items():
            gg = "glow%d%s" % (k, side)
            G(gg, hg, ex - neck[0], ey - neck[1], opacity=0.3)
            IMG(gg + "i", gg, 0, 0, "eyeglow.png", scale=2 * r * 1.7 / 128)
            rest((gg, "opacity"), 0.3, k)

    # ---- silhouette (same centre as the body crop)
    IMG("sil%di" % k, sil, cx - F[0], cy - F[1], "sil%d.png" % k, scale=1 / b)

# ---- shared front fx
G("flashG", "fx", 0, -400, opacity=0)
IMG("flash", "flashG", 0, 0, "flash.png", scale=1.6)
G("ringG", "fx", 0, -400, opacity=0)
IMG("ring", "ringG", 0, 0, "ring.png", scale=1.4)
NSP = 10
for i in range(NSP):
    G("sp%dG" % i, "fx", 0, -400, opacity=0)
    IMG("spark%d" % i, "sp%dG" % i, 0, 0, "spark.png", scale=0.55)
for key, v in ((("flashG", "opacity"), 0), (("flashG", "scaleX"), 1), (("flashG", "scaleY"), 1), (("flashG", "y"), -400),
               (("ringG", "opacity"), 0), (("ringG", "scaleX"), 1), (("ringG", "scaleY"), 1), (("ringG", "y"), -400)):
    rest(key, v)
for i in range(NSP):
    for p, v in (("opacity", 0), ("x", 0), ("y", -400), ("scaleX", 1), ("scaleY", 1), ("rotation", 0)):
        rest(("sp%dG" % i, p), v)


# ===================================================================== stage measures (world px)
def world_h(k):
    M = META[str(k)]
    return (M["feet"][1] - M["solid_top"]) * M["s"]


def shadow_w(k):
    xs = [p[0] for c in STAGES[k]["legs"] for p in c[:2]]
    return (max(xs) - min(xs) + 200) * META[str(k)]["s"] / 380.0


for k in STAGES:
    INFO[k]["H"] = world_h(k)
REST[("shadowG", "scaleX")] = shadow_w(1)


# ===================================================================== animation
IDLE = {
    1: dict(L=240, Pb=80, Ab=0.035, Ar=1.2, Ah=3.0, Ahy=7, Aa=5.0, Pt=120, At=5.5, lag=0.38, blinks=[70, 196]),
    2: dict(L=240, Pb=120, Ab=0.026, Ar=1.2, Ah=2.6, Ahy=6, Aa=4.0, Pt=240, At=5.0, lag=0.36, blinks=[150, 166]),
    3: dict(L=300, Pb=150, Ab=0.020, Ar=1.0, Ah=2.0, Ahy=5, Aa=3.0, Pt=300, At=4.5, lag=0.34, Pg=100),
    4: dict(L=300, Pb=150, Ab=0.021, Ar=1.0, Ah=2.2, Ahy=5, Aa=3.2, Pt=300, At=4.5, lag=0.34, Pg=150),
    5: dict(L=300, Pb=150, Ab=0.018, Ar=0.8, Ah=1.8, Ahy=5, Aa=2.6, Pt=300, At=4.0, lag=0.32, Pg=150),
}


def blink_c(f, at, dur=12):
    if not (at <= f <= at + dur):
        return 0.0
    t = (f - at) / dur
    return smooth(t / 0.4) if t < 0.4 else (1.0 if t < 0.55 else 1 - smooth((t - 0.55) / 0.45))


def pose_idle(v, k, f, gain=1.0):
    p = IDLE[k]
    I = INFO[k]
    R = STAGES[k]
    ph = TAU * f / p["Pb"]
    br = (0.5 - 0.5 * math.cos(ph)) * gain
    brl = (0.5 - 0.5 * math.cos(ph - 0.7)) * gain
    tg, hg = "torso%d" % k, "head%d" % k
    v[(tg, "scaleY")] = 1 + p["Ab"] * br
    v[(tg, "scaleX")] = 1 - 0.3 * p["Ab"] * br
    v[(tg, "rotation")] = p["Ar"] * math.sin(TAU * f / p["L"]) * gain
    v[(hg, "rotation")] = (p["Ah"] * math.sin(TAU * f / p["L"] * 2 + 0.0) * 0.6 - p["Ar"] * 0.5 * math.sin(TAU * f / p["L"])) * gain
    v[(hg, "y")] = REST[(hg, "y")] - p["Ahy"] * (brl - br * 0.4)
    for side, sg in (("L", 1), ("R", -1)):
        v[("arm%d%s" % (k, side), "rotation")] = I["arm_rest"][side] + sg * p["Aa"] * brl
    for i, n in enumerate(I["tnames"]):
        w = 0.35 + 0.65 * i / max(1, len(I["tnames"]) - 1)
        v[(n, "rotation")] = REST[(n, "rotation")] + gain * p["At"] * w * math.sin(TAU * f / p["Pt"] - i * p["lag"])
    if R["eye_kind"] == "blink":
        c = max([blink_c(f, a) for a in p["blinks"]] + [0.0])
        for side in "LR":
            v[("eye%d%sT" % (k, side), "scaleY")] = c
            v[("eye%d%sB" % (k, side), "scaleY")] = c
    else:
        g = 0.30 + 0.45 * (0.5 - 0.5 * math.cos(TAU * f / p["Pg"]))
        for side in "LR":
            v[("glow%d%s" % (k, side), "opacity")] = g * gain + 0.3 * (1 - gain)


def show_only(v, k):
    for j in STAGES:
        v[("st%d" % j, "opacity")] = 1.0 if j == k else 0.0
        v[("col%d" % j, "opacity")] = 1.0
        v[("sil%d" % j, "opacity")] = 0.0
    v[("shadowG", "scaleX")] = shadow_w(k)


def idle_fn(k):
    def fn(f):
        v = {}
        show_only(v, k)
        pose_idle(v, k, f)
        return v
    return fn, IDLE[k]["L"], [k]


GROW_LEN = 200
SWAPS = [66, 88, 106, 120, 131, 139, 145]


def sil_vis(f):
    """returns (wA, wB, popA, popB) visibility of old/new silhouettes during the pulse phase"""
    n = sum(1 for s_ in SWAPS if f >= s_)
    showB = n % 2 == 1
    last = max([s_ for s_ in SWAPS if f >= s_], default=None)
    x = 1.0
    if last is not None:
        x = clamp((f - last) / 3.0)
    wB = x if showB else 1 - x
    if last is None:
        wB = 0.0
    pop = 1.0
    if last is not None:
        pop = 0.92 + 0.08 * ease_out((f - last) / 9.0)
    return 1 - wB, wB, (pop if not showB else 1.0), (pop if showB else 1.0)


def grow_fn(n):
    m = n + 1

    def fn(f):
        v = {}
        for j in STAGES:
            v[("st%d" % j, "opacity")] = 0.0
            v[("col%d" % j, "opacity")] = 1.0
            v[("sil%d" % j, "opacity")] = 0.0
        Hn, Hm = INFO[n]["H"], INFO[m]["H"]
        # ---- phase 1: charge (0-60)  old stage crouches, shakes, turns into light
        tchg = ramp(f, 0, 60)
        pose_idle(v, n, 0, gain=0)
        cr = math.sin(math.pi * clamp(f / 46.0)) if f < 46 else 0.0
        v[("torso%d" % n, "scaleY")] = 1 - 0.035 * cr
        v[("torso%d" % n, "scaleX")] = 1 + 0.015 * cr
        amp = 5.0 * ramp(f, 8, 50) * (1 - ramp(f, 56, 64))
        v[("st%d" % n, "x")] = X0 + amp * math.sin(f * 2.3)
        v[("st%d" % n, "opacity")] = 1.0 if f < 150 else 0.0
        silA = ramp(f, 16, 54)
        v[("col%d" % n, "opacity")] = 1.0 if f < 54 else 0.0
        wA, wB, popA, popB = sil_vis(f)
        if f >= 150:
            wA, wB = 0.0, 1.0
        v[("sil%d" % n, "opacity")] = silA * wA
        v[("sil%d" % n, "scaleX")] = popA; v[("sil%d" % n, "scaleY")] = popA
        # ---- new stage
        v[("st%d" % m, "opacity")] = 1.0 if f >= SWAPS[0] else 0.0
        v[("st%d" % m, "x")] = X0
        v[("col%d" % m, "opacity")] = 1.0 if f >= 150 else 0.0
        v[("sil%d" % m, "opacity")] = (wB if f < 152 else 1 - ramp(f, 152, 190, ease_in if False else smooth))
        v[("sil%d" % m, "scaleX")] = popB; v[("sil%d" % m, "scaleY")] = popB
        pose_idle(v, m, 0, gain=0)
        if f >= 150:
            t = (f - 150) / 36.0
            bo = math.exp(-3.2 * t) * math.cos(TAU * 0.9 * t) if t <= 1.4 else 0.0
            bo *= (1 - ramp(f, 186, 200))
            v[("torso%d" % m, "scaleY")] = 1 + 0.05 * bo
            v[("torso%d" % m, "scaleX")] = 1 - 0.02 * bo
        # ---- fx
        cy = -lerp(Hn, Hm, ramp(f, 60, 150)) * 0.5
        v[("shadowG", "scaleX")] = lerp(shadow_w(n), shadow_w(m), ramp(f, 140, 160))
        v[("shadowG", "scaleY")] = 1.0
        pulse = sum(math.exp(-((f - s_) / 5.0) ** 2) for s_ in SWAPS)
        au = ramp(f, 8, 60) * (1 - ramp(f, 155, 195))
        v[("auraG", "opacity")] = clamp(0.75 * au + 0.2 * pulse * au)
        Ra = 0.62 * lerp(Hn, Hm, ramp(f, 60, 150)) + 40          # aura radius (fades before the artboard edge)
        sc = (0.6 + 0.3 * ramp(f, 8, 60) + 0.06 * pulse + 0.1 * ramp(f, 140, 160)) * Ra / 256.0
        v[("auraG", "scaleX")] = sc; v[("auraG", "scaleY")] = sc
        v[("auraG", "y")] = cy
        fl = ramp(f, 143, 150, ease_in) * (1 - ramp(f, 151, 184))
        v[("flashG", "opacity")] = fl
        fs = lerp(0.25, 1.1, ramp(f, 143, 184, ease_out)) * Ra / 410.0
        v[("flashG", "scaleX")] = fs; v[("flashG", "scaleY")] = fs
        v[("flashG", "y")] = cy
        rt = ramp(f, 150, 196, ease_out)
        v[("ringG", "opacity")] = (1 - rt) * ramp(f, 149, 153) if f >= 149 else 0.0
        rs = lerp(0.45, 1.25, rt) * Ra / 358.0
        v[("ringG", "scaleX")] = rs; v[("ringG", "scaleY")] = rs
        v[("ringG", "y")] = cy
        for i in range(NSP):
            g = "sp%dG" % i
            th = TAU * i / NSP + 0.4
            if f < 70:   # converge
                t = ramp(f, 4 + i * 2, 50 + i * 2, ease_in)
                rr = lerp(Ra * 0.95, 30, t)
                a_ = th + 1.6 * t
                op = ramp(f, 4 + i * 2, 14 + i * 2) * (1 - ramp(f, 46 + i * 2, 56 + i * 2))
                v[(g, "x")] = rr * math.cos(a_); v[(g, "y")] = cy + rr * math.sin(a_) * 0.9
                sc_ = 0.6 + 0.6 * t
            elif f >= 150:   # burst
                t = ramp(f, 150, 196, ease_out)
                rr = lerp(Ra * 0.3, Ra * (0.85 + 0.1 * (i % 3)), t)
                a_ = th + 0.3
                op = ramp(f, 151, 157) * (1 - ramp(f, 172, 198))
                v[(g, "x")] = rr * math.cos(a_); v[(g, "y")] = cy + rr * math.sin(a_) * 0.9
                sc_ = 1.3 - 0.7 * t
            else:
                op, sc_ = 0.0, 1.0
                v[(g, "x")] = 0.0; v[(g, "y")] = cy
            v[(g, "opacity")] = op
            v[(g, "scaleX")] = sc_; v[(g, "scaleY")] = sc_
            v[(g, "rotation")] = f * 3.0 + i * 36
        return v
    return fn, GROW_LEN, [n, m]


# ---- bake
def tol_for(key):
    p = key[1]
    if p == "rotation":
        return 0.08
    if p in ("scaleX", "scaleY"):
        return 0.0015
    if p == "opacity":
        return 0.006
    return 0.25


def rdp(vals, tol):
    n = len(vals)
    keep = {0, n - 1}
    stack = [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        xs = np.arange(i + 1, j)
        interp = vals[i] + (vals[j] - vals[i]) * (xs - i) / (j - i)
        err = np.abs(vals[i + 1:j] - interp)
        kk = int(np.argmax(err))
        if err[kk] > tol:
            mm = i + 1 + kk
            keep.add(mm)
            stack += [(i, mm), (mm, j)]
    return sorted(keep)


def make_anim(name, spec, loop):
    fn, dur, stages = spec
    keys = list(GLOBAL_KEYS) + [kk for s_ in stages for kk in STAGE_KEYS[s_]]
    for j in STAGES:   # visibility props of every stage
        keys += [("st%d" % j, "opacity"), ("col%d" % j, "opacity"), ("sil%d" % j, "opacity"),
                 ("sil%d" % j, "scaleX"), ("sil%d" % j, "scaleY"), ("st%d" % j, "x")]
    keys = list(dict.fromkeys(keys))
    frames = []
    for f in range(dur + 1):
        v = fn(f)
        frames.append({kk: v.get(kk, REST[kk]) for kk in keys})
    tracks, nk = [], 0
    for kk in keys:
        vals = np.array([fr[kk] for fr in frames], np.float64)
        idx = rdp(vals, tol_for(kk))
        kfs = [{"frame": int(i), "value": round(float(vals[i]), 4)} for i in idx]
        tracks.append({"target": kk[0], "property": kk[1], "keyframes": kfs})
        nk += len(kfs)
    print("  %-7s %4d frames %4d tracks %6d keys" % (name, dur, len(tracks), nk))
    return {"name": name, "fps": FPS, "duration": dur, "loop": loop, "tracks": tracks}


anims = [make_anim("idle%d" % k, idle_fn(k), "loop") for k in STAGES]
anims += [make_anim("grow%d_%d" % (n, n + 1), grow_fn(n), "oneShot") for n in (1, 2, 3, 4)]

states = [{"name": "Idle%d" % k, "animation": "idle%d" % k} for k in STAGES]
states += [{"name": "Grow%d" % n, "animation": "grow%d_%d" % (n, n + 1)} for n in (1, 2, 3, 4)]
tr = []
for k in (5, 4, 3, 2):
    tr.append({"from": "entry", "to": "Idle%d" % k, "condition": {"input": "stage", "op": ">=", "value": k}})
tr.append({"from": "entry", "to": "Idle1"})
for k in STAGES:
    if k < 5:
        tr.append({"from": "Idle%d" % k, "to": "Grow%d" % k, "condition": {"input": "stage", "op": ">=", "value": k + 1},
                   "durationMs": 120})
    for j in range(1, k):
        tr.append({"from": "Idle%d" % k, "to": "Idle%d" % j, "condition": {"input": "stage", "op": "==", "value": j}})
for n in (1, 2, 3, 4):
    tr.append({"from": "Grow%d" % n, "to": "Idle%d" % (n + 1), "exitTimeMs": round(GROW_LEN / FPS * 1000),
               "durationMs": 150})

scene = {
    "artboard": {"name": "Evolution", "width": ART_W, "height": ART_H},
    "groups": groups, "bones": bones, "shapes": shapes, "images": images, "animations": anims,
    "stateMachine": {"name": "Evolution", "inputs": [{"name": "stage", "type": "number", "initial": 1}],
                     "states": states, "transitions": tr},
}
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(scene, fh, separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB;", len(tr), "transitions")

if DEBUG:
    from PIL import Image, ImageDraw
    COL = np.array([[90, 90, 90], [255, 60, 60], [60, 200, 255], [60, 255, 90], [255, 220, 40]], float)
    for k, (P, Wm, cols, rows) in weights_dbg.items():
        im = Image.open(os.path.join(os.path.dirname(HERE), "%d.png" % k)).convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
        bg = Image.blend(bg.convert("RGB"), Image.new("RGB", im.size, (255, 255, 255)), 0.55)
        d = ImageDraw.Draw(bg)
        nt = Wm.shape[1] - 5
        for vi, p in enumerate(P):
            w = Wm[vi]
            c = w[:5] @ COL
            tw = w[5:].sum()
            if tw > 0:
                ti = (w[5:] * np.arange(nt)).sum() / tw / max(1, nt - 1)
                tc = np.array([255 * (1 - ti), 60, 255 * ti])
                c = c + tw * tc
            d.ellipse([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4], fill=tuple(int(x) for x in np.clip(c, 0, 255)))
        R = STAGES[k]
        for cap in R["legs"] + [R["torso"]] + list(R["arms"].values()):
            d.line([tuple(cap[0]), tuple(cap[1])], fill=(0, 0, 0), width=3)
        d.line([tuple(p) for p in R["tail"]], fill=(0, 0, 0), width=3)
        cx, cy, rx, ry = R["head"]; d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=(0, 0, 0), width=2)
        for e in R["eyes"].values():
            rx = e[2]; ry = e[3] if len(e) > 3 else e[2]
            d.ellipse([e[0] - rx, e[1] - ry, e[0] + rx, e[1] + ry], outline=(255, 0, 255), width=2)
        for q in (R["hips"], R["neck"]):
            d.ellipse([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9], outline=(0, 0, 0), width=3)
        bg.resize((627, 627)).save(os.path.join(HERE, "_dbg", "w%d.png" % k))
