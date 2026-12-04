"""Per-stage action rig -> stage{K}.scene.json   (then: node make_riv.mjs stage{K}.scene.json ../stage{K}.riv)

usage: python build2.py K [out.scene.json]

Rig per stage (all skinned meshes, no cover patches):
  body  mesh : anchor(feet) / thigh+shin x2 / spine / head / tail chain     (arms cut out, pads kept as under-copy)
  arm   mesh : upper + fore bones, drawn in front of the body
  pad   mesh : shoulder armour over the arm (spine + a little upper-arm weight)
  eyes       : stages 1-2 top/bottom lids (clipped), stages 3-5 slanted top lids + glow
Animations: idle, working (loop), happy, fail, encouraged, flexing (one-shot reactions -> back to idle),
            evolve (stage K -> K+1, the same grow animation as one_evolution.riv) and next_idle (K+1 idle).
State machine "Stage": triggers idle / working / happy / fail / encouraged / flexing / evolve.
"""
import json, math, os, sys
import numpy as np
from PIL import Image as _Im

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rigdata2 import STAGES, RIG2, ART_W, ART_H, GROUND, X0  # noqa: E402

K = int(sys.argv[1])
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "stage%d.scene.json" % K)
META = json.load(open(os.path.join(HERE, "parts", "meta2.json")))["stages"]
FPS = 60
TAU = 2 * math.pi
GRID = 24.0
SOFT = 13.0
KS = [K] + ([K + 1] if K < 5 else [])


# ===================================================================== math
def ang(v): return math.degrees(math.atan2(v[1], v[0]))
def dirv(a): return np.array([math.cos(math.radians(a)), math.sin(math.radians(a))])
def wrap180(a): return (a + 180) % 360 - 180
def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def ease_out(t): t = clamp(t); return 1 - (1 - t) ** 3
def ease_in(t): t = clamp(t); return t ** 3
def ramp(f, a, b, fn=smooth): return fn((f - a) / (b - a)) if b > a else float(f >= a)
def osc(f, period, phase=0.0): return math.sin(TAU * f / period + phase)


def curve(f, keys, mode="io"):
    """keys [(frame, value[, ease]), ...] -> eased piecewise value."""
    if f <= keys[0][0]:
        return keys[0][1]
    if f >= keys[-1][0]:
        return keys[-1][1]
    for i in range(len(keys) - 1):
        f0, v0 = keys[i][0], keys[i][1]
        f1, v1 = keys[i + 1][0], keys[i + 1][1]
        if f0 <= f <= f1:
            t = (f - f0) / (f1 - f0) if f1 > f0 else 1
            m = keys[i + 1][2] if len(keys[i + 1]) > 2 else mode
            t = {"io": smooth, "o": ease_out, "i": ease_in, "l": lambda x: x}[m](t)
            return lerp(v0, v1, t)
    return keys[-1][1]


def pulse(f, start, up, down):
    t = f - start
    if t < 0 or t > up + down:
        return 0.0
    return smooth(t / up) if t < up else 1 - smooth((t - up) / down)


def blink(f, at, dur=12):
    t = f - at
    if t < 0 or t > dur:
        return 0.0
    if t < 4:
        return smooth(t / 4)
    if t < 6:
        return 1.0
    return 1 - smooth((t - 6) / (dur - 6))


def seg_dist(P, a, b):
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = b - a
    t = np.clip(((P - a) @ d) / max(1e-9, d @ d), 0, 1)
    q = a + t[:, None] * d
    return np.linalg.norm(P - q, axis=1), t


def cap_sd(P, cap):
    a, b, r = cap
    return seg_dist(P, a, b)[0] - r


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
        if i == 0:
            a = np.asarray(pts[0], float); dv = (np.asarray(pts[1], float) - a) / L
            raw = (P - a) @ dv
            s = np.where(raw < 0, raw, s)
        m = sd < best
        best[m] = sd[m]; s_best[m] = s[m]
    return best, s_best, cum


def ik2(root, L1, L2, target, sign):
    """2-bone IK, returns absolute angles (a1, a2)."""
    root = np.asarray(root, float); target = np.asarray(target, float)
    d = target - root
    dist = float(np.linalg.norm(d))
    dist = min(max(dist, abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3)
    phi = ang(d)
    ca = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)
    alpha = math.degrees(math.acos(max(-1, min(1, ca))))
    a1 = phi + sign * alpha
    e = root + L1 * dirv(a1)
    return a1, ang(target - e)


def bend_sign(p0, p1, p2):
    v1 = np.subtract(p2, p0); v2 = np.subtract(p1, p0)
    return 1 if v1[0] * v2[1] - v1[1] * v2[0] > 0 else -1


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


REST = {}
STAGE_KEYS = {k: [] for k in KS}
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


def weights_body(k, R, R2, P, names, TL, tp, cum_blend):
    """soft primitive weights; columns follow `names`."""
    nb = len(names)
    nt = len(TL)
    legs = R2["legs"]
    r_leg = [R["legs"][0][2], R["legs"][1][2]]
    feet = [R["legs"][2], R["legs"][3]]
    (S_L, S_R) = R2["arms"]["L"]["S"], R2["arms"]["R"]["S"]
    shoulder = (S_L, S_R, max(R2["arms"]["L"]["r"][0] * 1.5, 50))
    d_feet = np.min([cap_sd(P, c) for c in feet], 0)
    d_tor = np.minimum(cap_sd(P, R["torso"]), cap_sd(P, shoulder))
    d_head = ell_sd(P, R["head"])
    dl = []
    for i, sd in enumerate("LR"):
        lg = legs[sd]
        dl.append(cap_sd(P, (lg["hip"], lg["knee"], r_leg[i])))
        dl.append(cap_sd(P, (lg["knee"], lg["ankle"], r_leg[i] * 0.9)))
    d_tail, s_tail, cum = tail_sd(P, tp, R["tail_r"])
    D = np.stack([d_feet, d_tor, d_head] + dl + [d_tail], 1)
    E = np.exp(-(D - D.min(1, keepdims=True)) / SOFT)
    E /= E.sum(1, keepdims=True)
    Wm = np.zeros((len(P), nb))
    Wm[:, :7] += E[:, :7]
    wt = E[:, 7]
    sv = s_tail
    assigned = np.zeros(len(P), bool)
    T0 = 7
    for j in range(nt):
        bwj = cum_blend[j]
        m = (~assigned) & (sv >= cum[j] - bwj) & (sv <= cum[j] + bwj)
        t = np.array([smooth(x) for x in (sv[m] - (cum[j] - bwj)) / (2 * bwj)])
        prev = 1 if j == 0 else T0 + j - 1      # tail root blends into the spine/pelvis
        Wm[m, prev] += wt[m] * (1 - t)
        Wm[m, T0 + j] += wt[m] * t
        assigned |= m
    m = (~assigned) & (sv < 0)
    Wm[m, 1] += wt[m]
    m = (~assigned) & (sv >= 0)
    jj = np.clip(np.searchsorted(cum, sv[m]) - 1, 0, nt - 1)
    Wm[np.flatnonzero(m), T0 + jj] += wt[m]
    return Wm


def content_aware(P, own, wfn, png, center, wh, b):
    """vertex takes the average weights of the opaque pixels around it."""
    ba = np.array(_Im.open(os.path.join(HERE, "parts", png)))[..., 3].astype(np.float32) / 255
    bh, bw = ba.shape
    cx, cy = center; Wo, Ho = wh
    step = 4.0
    gx = np.arange(cx - Wo / 2, cx + Wo / 2, step); gy = np.arange(cy - Ho / 2, cy + Ho / 2, step)
    GX, GY = np.meshgrid(gx, gy)
    ix = np.clip(((GX - (cx - Wo / 2)) * b).astype(int), 0, bw - 1)
    iy = np.clip(((GY - (cy - Ho / 2)) * b).astype(int), 0, bh - 1)
    A = ba[iy, ix].ravel()
    Q = np.stack([GX.ravel(), GY.ravel()], 1)[A > 0.05]
    A = A[A > 0.05]
    WQ = wfn(Q)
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
    return Wm


def pack_w(Wm):
    W = []
    for vi in range(len(Wm)):
        idx = np.argsort(-Wm[vi])[:4]
        W.append([[int(i), float(Wm[vi, i])] for i in idx if Wm[vi, i] > 1e-3])
    return W


def grid_pts(center, wh, step):
    cx, cy = center; Wo, Ho = wh
    cols, rows = max(4, round(Wo / step)), max(4, round(Ho / step))
    us, vs = np.meshgrid(np.arange(cols + 1) / cols, np.arange(rows + 1) / rows)
    P = np.stack([cx + (us.ravel() - 0.5) * Wo, cy + (vs.ravel() - 0.5) * Ho], 1)
    return P, cols, rows


def build_stage(k):
    R = STAGES[k]
    R2 = RIG2[k]
    M = META[str(k)]
    Mo = M["old"]
    s, b = M["s"], M["b"]
    F = np.array(Mo["feet"], float)
    rel = lambda p: (p[0] - F[0], p[1] - F[1])
    hips = np.array(R["hips"], float); neck = np.array(R["neck"], float)
    st, col, sil = "st%d" % k, "col%d" % k, "sil%d" % k
    pel, tg, hg = "pel%d" % k, "torso%d" % k, "head%d" % k
    G(st, None, X0, GROUND, scaleX=s, scaleY=s, opacity=1.0 if k == K else 0.0)
    G(col, st, 0, 0)
    G(pel, col, *rel(hips))
    G(tg, pel, 0, 0)
    G(hg, tg, *(neck - hips))
    G(sil, st, 0, 0, opacity=0)
    rest((st, "opacity"), 1.0 if k == K else 0.0)
    rest((col, "opacity"), 1.0)
    rest((sil, "opacity"), 0.0)
    rest((st, "x"), X0); rest((st, "y"), GROUND)
    rest((sil, "scaleX"), 1.0); rest((sil, "scaleY"), 1.0)
    rest((col, "scaleX"), 1.0); rest((col, "scaleY"), 1.0)
    rest((pel, "x"), rel(hips)[0]); rest((pel, "y"), rel(hips)[1])
    for key, v in (((tg, "scaleX"), 1.0), ((tg, "scaleY"), 1.0), ((tg, "rotation"), 0.0),
                   ((hg, "rotation"), 0.0), ((hg, "y"), neck[1] - hips[1]), ((hg, "x"), neck[0] - hips[0])):
        rest(key, v, k)
    I = dict(F=F, hips=hips, neck=neck, s=s, b=b, U=float(hips[1] - neck[1]))

    # ---- bones
    names = ["anc%d" % k, "sp%d" % k, "hd%d" % k]
    RB("anc%d" % k, col, 0, -20, -90, 40)
    t0, t1, _ = R["torso"]
    RB("sp%d" % k, tg, 0, 0, -90, abs(t0[1] - t1[1]))
    RB("hd%d" % k, hg, 0, 0, -90, 100)
    legs = {}
    for sd in "LR":
        lg = R2["legs"][sd]
        a1 = ang(np.subtract(lg["knee"], lg["hip"])); a2 = ang(np.subtract(lg["ankle"], lg["knee"]))
        L1 = math.dist(lg["hip"], lg["knee"]); L2 = math.dist(lg["knee"], lg["ankle"])
        th, sh = "th%d%s" % (k, sd), "sh%d%s" % (k, sd)
        RB(th, pel, lg["hip"][0] - hips[0], lg["hip"][1] - hips[1], a1, L1)
        CB(sh, th, a2 - a1, L2)
        names += [th, sh]
        sign = bend_sign(lg["hip"], lg["knee"], lg["ankle"])
        legs[sd] = dict(a1=a1, a2=a2, L1=L1, L2=L2, sign=sign, th=th, sh=sh,
                        hip=np.array(lg["hip"], float) - hips, ankle=np.array(lg["ankle"], float) - F)
        rest((th, "rotation"), a1, k); rest((sh, "rotation"), a2 - a1, k)
    tp = R["tail"]
    TA = [ang(np.subtract(tp[i + 1], tp[i])) for i in range(len(tp) - 1)]
    TL = [math.dist(tp[i], tp[i + 1]) for i in range(len(tp) - 1)]
    tnames = ["t%d_%d" % (k, i) for i in range(len(TA))]
    RB(tnames[0], pel, tp[0][0] - hips[0], tp[0][1] - hips[1], TA[0], TL[0])
    for i in range(1, len(TA)):
        CB(tnames[i], tnames[i - 1], TA[i] - TA[i - 1], TL[i])
    for i, n in enumerate(tnames):
        rest((n, "rotation"), TA[0] if i == 0 else TA[i] - TA[i - 1], k)
    names += tnames
    arms = {}
    for sd in "LR":
        A = R2["arms"][sd]
        S, E, H = (np.array(A[q], float) for q in "SEH")
        a1, a2 = ang(E - S), ang(H - E)
        ua, fa = "ua%d%s" % (k, sd), "fa%d%s" % (k, sd)
        RB(ua, tg, S[0] - hips[0], S[1] - hips[1], a1, float(np.linalg.norm(E - S)))
        CB(fa, ua, a2 - a1, float(np.linalg.norm(H - E)))
        arms[sd] = dict(a1=a1, a2=a2, L1=float(np.linalg.norm(E - S)), L2=float(np.linalg.norm(H - E)),
                        S=S - hips, E=E - hips, H=H - hips, sign=bend_sign(S, E, H), ua=ua, fa=fa)
        rest((ua, "rotation"), a1, k); rest((fa, "rotation"), a2 - a1, k)
    I.update(TA=TA, TL=TL, tnames=tnames, legs=legs, arms=arms)

    # ---- body mesh
    lay = M["layers"]
    cx, cy = lay["body"]["c"]; Wo, Ho = lay["body"]["wh"]
    P, cols, rows = grid_pts((cx, cy), (Wo, Ho), GRID)
    blends = [28] + [0.38 * min(TL[i - 1], TL[i]) for i in range(1, len(TL))]
    wfn = lambda Q: weights_body(k, R, R2, Q, names, TL, tp, blends)
    Wm = content_aware(P, wfn(P), wfn, "body%d.png" % k, (cx, cy), (Wo, Ho), b)
    IMG("body%d" % k, col, cx - F[0], cy - F[1], "body%d.png" % k, scale=1 / b,
        mesh={"columns": cols, "rows": rows, "bones": names, "weights": pack_w(Wm)})

    # ---- eyes (children of the head; drawn above the body)
    if R["eye_kind"] == "blink":
        for side, L in Mo["lids"].items():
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
        for side, L in M["lids2"].items():
            gg = "glow%d%s" % (k, side)
            r = (L["rx"] + L["ry"]) * 0.75
            G(gg, hg, L["cx"] - neck[0], L["cy"] - neck[1], opacity=0.3)
            IMG(gg + "i", gg, 0, 0, "eyeglow.png", scale=2 * r * 1.7 / 128)
            rest((gg, "opacity"), 0.3, k)
        for side, L in M["lids2"].items():
            eg = "eye%d%s" % (k, side)
            G(eg, hg, L["cx"] - neck[0], L["cy"] - neck[1], rotation=L["ang"], clipBy="clip%d%s" % (k, side))
            shapes.append({"id": "clip%d%s" % (k, side), "type": "ellipse", "parent": eg, "x": 0, "y": 0,
                           "width": 2 * (L["rx"] + 4), "height": 2 * (L["ry"] + 4)})
            G(eg + "T", eg, 0, -L["H"] / 2, scaleY=0)
            IMG("lid%d%sT" % (k, side), eg + "T", 0, L["T_h"] / 2, "lid%d%sT.png" % (k, side))
            rest((eg + "T", "scaleY"), 0.0, k)

    # ---- arms (2-bone) and pads, in front of the body
    for sd in "LR":
        A = R2["arms"][sd]
        ly = lay["arm" + sd]
        P, c_, r_ = grid_pts(ly["c"], ly["wh"], 20.0)
        S, E, H = (np.array(A[q], float) for q in "SEH")
        L1 = np.linalg.norm(E - S); L2 = np.linalg.norm(H - E)
        d1, t1_ = seg_dist(P, S, E); d2, t2_ = seg_dist(P, E, H)
        # arc position along the chain
        sv = np.where(d1 <= d2, t1_ * L1, L1 + t2_ * L2)
        bw_ = 0.28 * min(L1, L2)
        wf = np.array([smooth(x) for x in (sv - (L1 - bw_)) / (2 * bw_)])
        Wm = np.stack([1 - wf, wf], 1)
        IMG("arm%d%s" % (k, sd), col, ly["c"][0] - F[0], ly["c"][1] - F[1], "arm%d%s.png" % (k, sd), scale=1 / b,
            mesh={"columns": c_, "rows": r_, "bones": [arms[sd]["ua"], arms[sd]["fa"]], "weights": pack_w(Wm)})
    for sd in "LR":
        if "pad" + sd not in lay:
            continue
        ly = lay["pad" + sd]
        P, c_, r_ = grid_pts(ly["c"], ly["wh"], 20.0)
        S = np.array(R2["arms"][sd]["S"], float)
        # outer/lower part of the pad follows the arm a little
        outward = np.abs(P[:, 0] - hips[0]) - abs(S[0] - hips[0])
        w_arm = 0.16 * np.clip(outward / 50 + 0.3, 0, 1) * np.clip((P[:, 1] - (S[1] - 30)) / 70, 0, 1)
        Wm = np.stack([1 - w_arm, w_arm], 1)
        IMG("pad%d%s" % (k, sd), col, ly["c"][0] - F[0], ly["c"][1] - F[1], "pad%d%s.png" % (k, sd), scale=1 / b,
            mesh={"columns": c_, "rows": r_, "bones": ["sp%d" % k, arms[sd]["ua"]], "weights": pack_w(Wm)})

    # ---- silhouette (evolution effect)
    IMG("sil%di" % k, sil, Mo["body_c"][0] - F[0], Mo["body_c"][1] - F[1], "sil%d.png" % k, scale=1 / b)
    INFO[k] = I


for k in KS:
    build_stage(k)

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


def world_h(k):
    Mo = META[str(k)]["old"]
    return (Mo["feet"][1] - Mo["solid_top"]) * Mo["s"]


def shadow_w(k):
    xs = [p[0] for c in STAGES[k]["legs"] for p in c[:2]]
    return (max(xs) - min(xs) + 200) * META[str(k)]["s"] / 380.0


for k in KS:
    INFO[k]["H"] = world_h(k)
REST[("shadowG", "scaleX")] = shadow_w(K)


# ===================================================================== pose -> properties
class Pose:
    def __init__(s, k):
        I = INFO[k]
        s.k = k
        s.root = [0.0, 0.0]          # artboard px
        s.sq = [1.0, 1.0]            # squash/stretch around the feet
        s.pel = [0.0, 0.0]           # orig px
        s.torso = [0.0, 1.0, 1.0]    # rot, sx, sy
        s.head = [0.0, 0.0, 0.0]     # rot, dx, dy
        s.arm = {sd: [I["arms"][sd]["a1"], I["arms"][sd]["a2"]] for sd in "LR"}   # absolute angles, torso frame
        s.tail = [0.0] * len(I["TA"])
        s.lidT = 0.0
        s.lidB = 0.0
        s.glow = 0.3
        s.lidTside = None             # optional per-side override {"L": x}
        s.sparks = {}                 # i -> (x, y, opacity, scale, rot) world px relative to fx origin


def arm_rest_L(k, sd):
    a = INFO[k]["arms"][sd]
    return (a["a1"], a["a2"]) if sd == "L" else (180 - a["a1"], 180 - a["a2"])


def set_arm_L(P, sd, up, fore, t=1.0):
    """absolute angles in left-arm terms (90 = down, 180 = straight out, 270 = up, 0 = across the chest)."""
    if sd == "R":
        up, fore = 180 - up, 180 - fore
    cu, cf = P.arm[sd]
    P.arm[sd] = [cu + wrap180(up - cu) * t, cf + wrap180(fore - cf) * t]


def off_arm(P, sd, du, df, t=1.0):
    """offsets in left-arm terms from the rest pose (+ = outward / up)."""
    ru, rf = arm_rest_L(P.k, sd)
    set_arm_L(P, sd, ru + du, rf + du + df, t)


def ik_arm(P, sd, target, t=1.0):
    """target in torso frame (orig px relative to the hips)."""
    a = INFO[P.k]["arms"][sd]
    a1, a2 = ik2(a["S"], a["L1"], a["L2"], target, a["sign"])
    cu, cf = P.arm[sd]
    P.arm[sd] = [cu + wrap180(a1 - cu) * t, cf + wrap180(a2 - cf) * t]


def hand_target(k, sd, ox, oy):
    """point relative to the shoulder in torso-length units; ox + = outward, oy + = down."""
    a = INFO[k]["arms"][sd]
    U = INFO[k]["U"]
    sg = -1 if sd == "L" else 1
    return a["S"] + np.array([sg * ox * U, oy * U])


def mid_target(k, sd, fx, oy):
    """hand near the body midline: fx = fraction of the way from the rest hand x to the midline."""
    a = INFO[k]["arms"][sd]
    U = INFO[k]["U"]
    x = lerp(a["H"][0], 0.0, fx)
    return np.array([x, a["S"][1] + oy * U])


def apply(P, v):
    k = P.k
    I = INFO[k]
    F, hips, neck = I["F"], I["hips"], I["neck"]
    v[("st%d" % k, "x")] = X0 + P.root[0]
    v[("st%d" % k, "y")] = GROUND + P.root[1]
    v[("col%d" % k, "scaleX")] = P.sq[0]
    v[("col%d" % k, "scaleY")] = P.sq[1]
    px, py = hips[0] - F[0] + P.pel[0], hips[1] - F[1] + P.pel[1]
    v[("pel%d" % k, "x")] = px
    v[("pel%d" % k, "y")] = py
    tg, hg = "torso%d" % k, "head%d" % k
    v[(tg, "rotation")] = P.torso[0]
    v[(tg, "scaleX")] = P.torso[1]
    v[(tg, "scaleY")] = P.torso[2]
    v[(hg, "rotation")] = P.head[0]
    v[(hg, "x")] = neck[0] - hips[0] + P.head[1]
    v[(hg, "y")] = neck[1] - hips[1] + P.head[2]
    for sd in "LR":
        a = I["arms"][sd]
        up, fo = P.arm[sd]
        v[(a["ua"], "rotation")] = up
        v[(a["fa"], "rotation")] = wrap180(fo - up)
        lg = I["legs"][sd]
        # legs: keep the ankle planted while the pelvis moves (pelvis frame is unrotated)
        root = lg["hip"]
        target = lg["ankle"] - np.array([px, py])
        a1, a2 = ik2(root, lg["L1"], lg["L2"], target, lg["sign"])
        v[(lg["th"], "rotation")] = a1
        v[(lg["sh"], "rotation")] = wrap180(a2 - a1)
    for i, n in enumerate(I["tnames"]):
        v[(n, "rotation")] = REST[(n, "rotation")] + P.tail[i]
    if STAGES[k]["eye_kind"] == "blink":
        for sd in "LR":
            lt = P.lidTside[sd] if P.lidTside else P.lidT
            v[("eye%d%sT" % (k, sd), "scaleY")] = clamp(lt)
            v[("eye%d%sB" % (k, sd), "scaleY")] = clamp(P.lidB)
    else:
        for sd in "LR":
            lt = P.lidTside[sd] if P.lidTside else P.lidT
            v[("eye%d%sT" % (k, sd), "scaleY")] = clamp(lt)
            v[("glow%d%s" % (k, sd), "opacity")] = clamp(P.glow * (1 - 0.85 * clamp(lt)))
    for i, (x, y, op, sc, rot) in P.sparks.items():
        g = "sp%dG" % i
        v[(g, "x")] = x; v[(g, "y")] = y; v[(g, "opacity")] = op
        v[(g, "scaleX")] = sc; v[(g, "scaleY")] = sc; v[(g, "rotation")] = rot


def fk_world(P, p_torso):
    """torso-frame point -> fx-group (artboard, relative to X0/GROUND) coordinates (approx, ignores squash)."""
    k = P.k
    I = INFO[k]
    F, hips = I["F"], I["hips"]
    r = math.radians(P.torso[0])
    x, y = p_torso[0] * P.torso[1], p_torso[1] * P.torso[2]
    x, y = x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)
    cx_ = hips[0] - F[0] + P.pel[0] + x
    cy_ = hips[1] - F[1] + P.pel[1] + y
    return P.root[0] + cx_ * I["s"], P.root[1] + cy_ * I["s"]


def elbow_torso(P, sd):
    a = INFO[P.k]["arms"][sd]
    return a["S"] + a["L1"] * dirv(P.arm[sd][0])


def hand_torso(P, sd):
    a = INFO[P.k]["arms"][sd]
    return elbow_torso(P, sd) + a["L2"] * dirv(P.arm[sd][1])


def tail_wave(P, f, period, amp, lag=0.35, base=None, k_amp=1.0):
    n = len(P.tail)
    for i in range(n):
        w = 0.35 + 0.65 * i / max(1, n - 1)
        P.tail[i] += amp * k_amp * w * math.sin(TAU * f / period - i * lag)
        if base is not None:
            P.tail[i] += base * w


def tail_curl(P, amt):
    """amt > 0 curls the tail up/in, < 0 lets it droop (deg per joint, weighted to the tip)."""
    n = len(P.tail)
    for i in range(n):
        P.tail[i] -= amt * (0.3 + 0.7 * i / max(1, n - 1))


def spark(P, i, xy, t, scale=0.8, rot=0.0):
    """t in [0,1] life -> twinkle."""
    if t <= 0 or t >= 1:
        return
    op = math.sin(math.pi * t)
    P.sparks[i] = (xy[0], xy[1], op, scale * (0.5 + 0.7 * math.sin(math.pi * t)), rot + 140 * t)


# ===================================================================== animations
IDLE = {
    1: dict(L=240, Pb=80, Ab=0.035, Ar=1.2, Ah=3.0, Ahy=7, Aa=5.0, Pt=120, At=5.5, lag=0.38, blinks=[70, 196]),
    2: dict(L=240, Pb=120, Ab=0.026, Ar=1.2, Ah=2.6, Ahy=6, Aa=4.0, Pt=240, At=5.0, lag=0.36, blinks=[150, 166]),
    3: dict(L=300, Pb=150, Ab=0.020, Ar=1.0, Ah=2.0, Ahy=5, Aa=3.0, Pt=300, At=4.5, lag=0.34, Pg=100, blinks=[210]),
    4: dict(L=300, Pb=150, Ab=0.021, Ar=1.0, Ah=2.2, Ahy=5, Aa=3.2, Pt=300, At=4.5, lag=0.34, Pg=150, blinks=[120]),
    5: dict(L=300, Pb=150, Ab=0.018, Ar=0.8, Ah=1.8, Ahy=5, Aa=2.6, Pt=300, At=4.0, lag=0.32, Pg=150, blinks=[240]),
}
# energy: the baby bounces, the adult moves heavier and cooler
EN = {1: 1.0, 2: 0.9, 3: 0.78, 4: 0.72, 5: 0.65}


def pose_idle(k, f, gain=1.0):
    p = IDLE[k]
    P = Pose(k)
    ph = TAU * f / p["Pb"]
    br = (0.5 - 0.5 * math.cos(ph)) * gain
    brl = (0.5 - 0.5 * math.cos(ph - 0.7)) * gain
    P.torso = [p["Ar"] * math.sin(TAU * f / p["L"]) * gain, 1 - 0.3 * p["Ab"] * br, 1 + p["Ab"] * br]
    P.head = [(p["Ah"] * math.sin(TAU * f / p["L"] * 2) * 0.6 - p["Ar"] * 0.5 * math.sin(TAU * f / p["L"])) * gain,
              0.0, -p["Ahy"] * (brl - br * 0.4)]
    for sd in "LR":
        off_arm(P, sd, p["Aa"] * brl, 0.6 * p["Aa"] * (brl - 0.5 * gain))
    tail_wave(P, f, p["Pt"], p["At"] * gain, p["lag"])
    c = max([blink(f, a) for a in p.get("blinks", [])] + [0.0]) * gain
    P.lidT = c
    P.lidB = c if STAGES[k]["eye_kind"] == "blink" else 0.0
    if STAGES[k]["eye_kind"] != "blink":
        g = 0.30 + 0.45 * (0.5 - 0.5 * math.cos(TAU * f / p["Pg"]))
        P.glow = g * gain + 0.3 * (1 - gain)
    return P


def show_only(v, k):
    for j in KS:
        v[("st%d" % j, "opacity")] = 1.0 if j == k else 0.0
        v[("col%d" % j, "opacity")] = 1.0
        v[("sil%d" % j, "opacity")] = 0.0
    v[("shadowG", "scaleX")] = shadow_w(k)


def anim(k, L, posefn, shadow=True):
    def fn(f):
        v = {}
        show_only(v, k)
        P = posefn(f)
        apply(P, v)
        if shadow:   # shadow shrinks when the body leaves the ground
            h = max(0.0, -P.root[1]) / INFO[k]["H"]
            v[("shadowG", "scaleX")] = shadow_w(k) * (1 - 0.9 * h) * (1 + 0.03 * (P.sq[0] - 1) * 10)
            v[("shadowG", "scaleY")] = 1 - 0.9 * h
        return v
    return fn, L, [k]


# ---------------------------------------------------------------- working (4 s loop)
# hands hammer/knead/type in front of the belly, head down and focused, burst of effort, a shake-out, back at it.
def working(k, f):
    I = INFO[k]; U = I["U"]; e = EN[k]
    P = pose_idle(k, f % IDLE[k]["L"], gain=0.35)
    L = 240
    # phase weights: tap (0-150), shake-out (150-196), tap again (196-240)
    shake = curve(f, [(0, 0), (150, 0), (160, 1), (186, 1), (198, 0), (240, 0)])
    tap_k = 1 - shake
    rate = 13 if f < 150 else 10        # faster after the shake-out
    ph = (f if f < 150 else f - 196) / rate
    # per-hand strike: sharp down, slower up; alternate hands
    def strike(x):
        x = x % 1.0
        return ease_out(x / 0.3) if x < 0.3 else 1 - smooth((x - 0.3) / 0.7)
    sL, sR = strike(ph), strike(ph + 0.5)
    if 150 <= f < 196:
        sL = sR = 0.0
    # lean in: crouch a little, head down toward the work
    lean = curve(f, [(0, 1), (150, 1), (162, 0.35), (186, 0.35), (200, 1), (240, 1)])
    P.pel[1] += U * 0.035 * lean * e
    P.torso[0] += 1.5 * math.sin(TAU * f / 120)
    P.torso[2] *= 1 - 0.015 * lean
    P.head[2] += U * 0.07 * lean - U * 0.012 * (sL + sR)
    P.head[0] += 2.0 * math.sin(TAU * f / 80) * lean
    # little bob with every strike
    P.pel[1] += U * 0.012 * (sL + sR) * tap_k
    # hands: in front of the belly, hopping between "keys"
    hop_x = [0.0, 0.10, -0.06, 0.08, -0.04, 0.12, 0.0]
    for sd, st_, phase in (("L", sL, 0), ("R", sR, 3)):
        n = int(math.floor(ph + (0.5 if sd == "R" else 0))) + phase
        hx = hop_x[n % len(hop_x)] * 0.6
        tgt = mid_target(k, sd, 0.80 + hx, 0.34 + 0.13 * st_ - 0.03 * (1 - st_))
        ik_arm(P, sd, tgt, 0.94 * tap_k * lean + 0.0)
    # shake-out: arms flick out and down, head shakes, a big breath
    if shake > 0:
        fl = math.sin(TAU * (f - 150) / 9)
        for sd in "LR":
            off_arm(P, sd, (14 + 10 * fl) * shake, (-10 + 18 * fl) * shake, 1.0)
        P.head[0] += 7 * math.sin(TAU * (f - 150) / 12) * shake * ramp(f, 150, 160) * (1 - ramp(f, 182, 194))
        br = pulse(f, 168, 12, 18)
        P.torso[2] *= 1 + 0.035 * br
        P.torso[1] *= 1 + 0.02 * br
        P.head[2] -= U * 0.04 * br
    # focused eyes: squint; blinks only at the shake-out
    P.lidT = 0.30 * (1 - shake) + blink(f, 172) + 0.1 * shake
    P.lidB = 0.22 * (1 - shake) + blink(f, 172) if STAGES[k]["eye_kind"] == "blink" else 0.0
    if STAGES[k]["eye_kind"] != "blink":
        P.glow = 0.75 + 0.15 * math.sin(TAU * f / 20) * tap_k
        P.lidT = 0.36 * (1 - shake) + blink(f, 172)
    # tail: tip taps in rhythm (only the last joints)
    n = len(P.tail)
    for i in range(n - 4, n):
        P.tail[i] += -5 * (sL - sR) * (i - (n - 5)) / 4 * tap_k
    tail_wave(P, f, 120, 2.0)
    return P


# ---------------------------------------------------------------- happy (2.5 s)
# crouch, jump with both arms flung up, eyes ^^, land, happy wiggle with pumping arms, content nod
def happy(k, f):
    I = INFO[k]; U = I["U"]; H = I["H"]; e = EN[k]
    P = pose_idle(k, 0, gain=0)
    jump = curve(f, [(0, 0), (10, 0), (24, -1, "o"), (34, -1.05, "l"), (44, 0, "i"), (60, 0)])
    jump2 = curve(f, [(60, 0), (68, -0.32, "o"), (76, 0, "i"), (84, 0), (92, -0.32, "o"), (100, 0, "i"), (150, 0)])
    hgt = 0.16 * H * e
    P.root[1] = (jump if f < 60 else jump2) * hgt
    crouch = pulse(f, 0, 10, 8) + pulse(f, 42, 3, 10) * 1.1
    sy = 1 - 0.07 * crouch + 0.06 * ramp(f, 12, 18) * (1 - ramp(f, 28, 40))
    P.sq = [1 + (1 - sy) * 0.6, sy]
    P.pel[1] += U * 0.05 * crouch
    up = curve(f, [(0, 0), (8, -0.15), (16, 1, "o"), (40, 1), (48, 0.6), (56, 1), (110, 1), (135, 0), (150, 0)])
    pump = math.sin(TAU * (f - 56) / 24) if 56 <= f < 112 else 0.0
    for sd, sg in (("L", 1), ("R", -1)):
        pp = pump * (1 if sd == "L" else -1)
        set_arm_L(P, sd, 228 + 10 * pp, 238 + 14 * pp, clamp(up))
        if up < 0:
            off_arm(P, sd, 12 * up * -1, 0, 1)
    wig = math.sin(TAU * (f - 56) / 48) * ramp(f, 52, 62) * (1 - ramp(f, 104, 120))
    P.torso[0] = 5 * wig * e
    P.root[0] = 6 * wig * e
    P.head[0] = -4 * up * (1 - abs(wig)) + 8 * wig
    nod = pulse(f, 118, 8, 14)
    P.head[2] = -U * 0.03 * up + U * 0.05 * nod
    P.head[0] += 0
    P.torso[2] *= 1 + 0.03 * up
    # tail: perk up, fast wag
    tail_curl(P, 1.4 * up)
    tail_wave(P, f, 22, 3.2 * up + 1.2, 0.3)
    # eyes ^^
    c = curve(f, [(0, 0), (12, 0), (20, 1), (120, 1), (134, 0), (150, 0)])
    if STAGES[k]["eye_kind"] == "blink":
        P.lidT = c; P.lidB = c
    else:
        P.lidT = 0.55 * c; P.glow = 0.4 + 0.6 * c
    # celebratory sparkles around the head at the jump apex
    hx, hy = fk_world(P, I["neck"] - I["hips"] + np.array([0, -U * 0.6]))
    for i in range(6):
        t = (f - (22 + 5 * i)) / 34.0
        a_ = -2.6 + 1.04 * i
        rr = H * (0.32 + 0.06 * (i % 2))
        spark(P, i, (hx + rr * math.cos(a_) * (0.8 + 0.2 * t), hy + rr * 0.8 * math.sin(a_) - 20 * t), t, 0.7)
    return P


# ---------------------------------------------------------------- fail (3.5 s)
# flinch, then the air goes out: knees soften, shoulders and head drop, arms hang, tail droops, sigh, head shake
def fail(k, f):
    I = INFO[k]; U = I["U"]; e = EN[k]
    P = pose_idle(k, 0, gain=0)
    flinch = pulse(f, 0, 4, 14)
    slump = curve(f, [(0, 0), (10, 0), (46, 1), (165, 1), (205, 0), (210, 0)])
    P.root[1] = -0.025 * I["H"] * flinch
    P.sq = [1 - 0.03 * flinch, 1 + 0.04 * flinch]
    br = math.sin(TAU * (f - 46) / 150) if 46 <= f < 196 else 0.0
    sigh_in = pulse(f, 70, 30, 34)                 # big breath in, then let it all out
    P.pel[1] += U * (0.06 * slump * e - 0.025 * sigh_in)
    P.torso[0] = -2.5 * slump
    P.torso[1] = 1 + 0.02 * slump
    P.torso[2] = 1 - 0.045 * slump + 0.05 * sigh_in
    shake = math.sin(TAU * (f - 118) / 22) * ramp(f, 118, 124) * (1 - ramp(f, 150, 162))
    P.head = [7 * slump - 9 * flinch + 6 * shake, -U * 0.02 * slump, U * (0.16 * slump - 0.05 * sigh_in) - U * 0.03 * flinch]
    for sd in "LR":
        off_arm(P, sd, 22 * flinch, 25 * flinch)
        off_arm(P, sd, -9 * slump, -6 * slump + 3 * br)
    # tail droops to the floor, tip twitches once
    tail_curl(P, -4.2 * slump)
    tail_wave(P, f, 200, 1.5 * slump)
    P.tail[-1] += 10 * pulse(f, 140, 6, 14)
    lid = 0.0 * flinch + 0.5 * slump + 0.35 * pulse(f, 104, 10, 30)
    if STAGES[k]["eye_kind"] == "blink":
        P.lidT = lid + blink(f, 40); P.lidB = 0.08 * slump
    else:
        P.lidT = 0.62 * slump + blink(f, 40)
        P.glow = 0.75 * flinch + lerp(0.3, 0.06, slump)
    return P


# ---------------------------------------------------------------- encouraged (3.5 s)
# head lifts from a low pose, eyes open wide, determined nod + chest out, fist pumps x2, ready stance bounce
def encouraged(k, f):
    I = INFO[k]; U = I["U"]; H = I["H"]; e = EN[k]
    P = pose_idle(k, 0, gain=0)
    low = curve(f, [(0, 0.55), (8, 0.55), (32, 0, "o"), (210, 0)])
    P.head[2] += U * 0.10 * low
    P.head[0] += 4 * low
    P.pel[1] += U * 0.03 * low
    for sd in "LR":
        off_arm(P, sd, -6 * low, -4 * low)
    tail_curl(P, -2.5 * low)
    # determined nod + puff the chest
    nod = pulse(f, 34, 7, 12)
    puff = curve(f, [(0, 0), (30, 0), (48, 1), (168, 1), (200, 0), (210, 0)])
    P.head[2] += U * 0.05 * nod - U * 0.02 * puff
    P.torso[1] *= 1 + 0.03 * puff
    P.torso[2] *= 1 + 0.025 * puff
    # fist pump with the left arm: elbow out, forearm up, pull down twice ("yosh!")
    pumpk = curve(f, [(0, 0), (52, 0), (64, 1, "o"), (118, 1), (132, 0), (210, 0)])
    pumps = pulse(f, 76, 4, 9) + pulse(f, 96, 4, 9)
    set_arm_L(P, "L", 160 - 26 * pumps, 262 - 20 * pumps, pumpk)
    P.root[1] -= 0.035 * H * e * (pulse(f, 72, 4, 6) + pulse(f, 92, 4, 6))
    P.pel[1] += U * 0.03 * pumps
    P.torso[0] += -3 * pumps
    P.head[0] += -3 * pumps
    # ready stance: both arms up in front, crouch, two springy bounces
    ready = curve(f, [(0, 0), (120, 0), (136, 1, "o"), (184, 1), (204, 0), (210, 0)])
    for sd in "LR":
        ik_arm(P, sd, hand_target(k, sd, 0.12, 0.18), ready * 0.9)
    bounce = abs(math.sin(TAU * (f - 140) / 40)) if 140 <= f < 180 else 0.0
    P.pel[1] += U * 0.05 * ready
    P.root[1] -= 0.05 * H * e * bounce
    P.sq = [1 + 0.02 * ready * (1 - bounce), 1 - 0.03 * ready * (1 - bounce)]
    P.head[2] += U * 0.02 * ready
    # tail perks up, energetic wag
    tail_curl(P, 2.0 * (1 - low) * (puff * 0.6 + ready * 0.5))
    tail_wave(P, f, 36, 4 * puff, 0.4)
    # eyes: wide, a surprised double blink, then a determined squint in the ready stance
    if STAGES[k]["eye_kind"] == "blink":
        P.lidT = 0.25 * low + blink(f, 20, 10) + 0.28 * ready
        P.lidB = 0.0 + 0.18 * ready
    else:
        P.lidT = 0.25 * low + blink(f, 20, 10) + 0.3 * ready
        P.glow = 0.35 + 0.6 * puff + 0.25 * pumps
    # spark from the fist at each pump
    fx_, fy_ = fk_world(P, hand_torso(P, "L"))
    for j, t0 in enumerate((76, 96)):
        for i in range(2):
            t = (f - t0 - 2 * i) / 20.0
            a_ = -1.9 + 0.9 * i + 0.3 * j
            spark(P, j * 2 + i, (fx_ + 50 * math.cos(a_) * (0.5 + t), fy_ + 50 * math.sin(a_) * (0.5 + t)), t, 0.6)
    return P


# ---------------------------------------------------------------- flexing (4 s)
# double biceps, chest out, chin up, smug half-lids; squeeze pulses with a glint; switch to a one-arm flex with
# the other hand on the hip and a slow chin raise; double biceps again; relax.
def flexing(k, f):
    I = INFO[k]; U = I["U"]; H = I["H"]; e = EN[k]
    P = pose_idle(k, 0, gain=0)
    dbl = curve(f, [(0, 0), (8, -0.1), (26, 1, "o"), (92, 1), (108, 0), (172, 0), (186, 1, "o"), (214, 1), (232, 0), (240, 0)])
    side = curve(f, [(0, 0), (96, 0), (114, 1, "o"), (170, 1), (184, 0), (240, 0)])
    squeeze = pulse(f, 40, 5, 12) + pulse(f, 64, 5, 12) + pulse(f, 196, 5, 10)
    sq2 = pulse(f, 132, 5, 14)
    for sd in "LR":
        if dbl > 0:
            set_arm_L(P, sd, 192 + 6 * squeeze, 286 + 14 * squeeze, dbl)
        else:
            off_arm(P, sd, 10 * dbl, 0)
    # one-arm flex (R), left hand on the hip
    if side > 0:
        set_arm_L(P, "R", 186 + 6 * sq2, 290 + 14 * sq2, side)
        hip_t = np.array([-(abs(I["arms"]["L"]["S"][0]) * 0.80), -U * 0.12])
        ik_arm(P, "L", hip_t, side)
    pose = max(dbl, side)
    P.torso[1] = 1 + 0.045 * pose + 0.015 * (squeeze + sq2)
    P.torso[2] = 1 + 0.03 * pose
    P.torso[0] = 3.5 * side - 1.0 * squeeze
    P.pel[1] += U * (0.025 * pose)                       # wide, grounded stance
    P.root[1] -= 0.012 * H * (squeeze + sq2) * e
    chin = curve(f, [(0, 0), (26, 1), (110, 1), (150, 1.6), (172, 1.6), (186, 1), (232, 0), (240, 0)])
    P.head[0] = -3.0 * chin + 6 * side + 1.5 * math.sin(TAU * f / 120) * pose
    P.head[2] = -U * 0.025 * chin
    P.head[1] = U * 0.02 * side
    # tail: curls up proudly, slow confident sway
    tail_curl(P, 1.6 * pose)
    tail_wave(P, f, 120, 3 * pose)
    # smug half-lids, slow eyebrow-like lift on the chin raise
    if STAGES[k]["eye_kind"] == "blink":
        P.lidT = 0.42 * pose - 0.2 * pulse(f, 140, 10, 20) + blink(f, 116, 14)
        P.lidB = 0.2 * pose
    else:
        P.lidT = 0.40 * pose - 0.15 * pulse(f, 140, 10, 20) + blink(f, 116, 14)
        P.glow = 0.4 + 0.55 * pose + 0.3 * (squeeze + sq2)
    # glints on the biceps and one on the head
    for i, (sd, t0) in enumerate((("L", 42), ("R", 66), ("R", 134), ("L", 198))):
        p = elbow_torso(P, sd) * 0.6 + hand_torso(P, sd) * 0.4
        x, y = fk_world(P, p)
        spark(P, i, (x, y), (f - t0) / 26.0, 0.75)
    hx, hy = fk_world(P, I["neck"] - I["hips"] + np.array([U * 0.25, -U * 0.55]))
    spark(P, 5, (hx, hy), (f - 150) / 30.0, 0.9)
    return P


# ---------------------------------------------------------------- evolution (unchanged from one_evolution.riv)
GROW_LEN = 200
SWAPS = [66, 88, 106, 120, 131, 139, 145]


def sil_vis(f):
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
        for j in KS:
            v[("st%d" % j, "opacity")] = 0.0
            v[("col%d" % j, "opacity")] = 1.0
            v[("sil%d" % j, "opacity")] = 0.0
        Hn, Hm = INFO[n]["H"], INFO[m]["H"]
        Pn = pose_idle(n, 0, gain=0)
        cr = math.sin(math.pi * clamp(f / 46.0)) if f < 46 else 0.0
        Pn.torso[2] = 1 - 0.035 * cr
        Pn.torso[1] = 1 + 0.015 * cr
        amp = 5.0 * ramp(f, 8, 50) * (1 - ramp(f, 56, 64))
        Pn.root[0] = amp * math.sin(f * 2.3)
        apply(Pn, v)
        v[("st%d" % n, "opacity")] = 1.0 if f < 150 else 0.0
        silA = ramp(f, 16, 54)
        v[("col%d" % n, "opacity")] = 1.0 if f < 54 else 0.0
        wA, wB, popA, popB = sil_vis(f)
        if f >= 150:
            wA, wB = 0.0, 1.0
        v[("sil%d" % n, "opacity")] = silA * wA
        v[("sil%d" % n, "scaleX")] = popA; v[("sil%d" % n, "scaleY")] = popA
        Pm = pose_idle(m, 0, gain=0)
        if f >= 150:
            t = (f - 150) / 36.0
            bo = math.exp(-3.2 * t) * math.cos(TAU * 0.9 * t) if t <= 1.4 else 0.0
            bo *= (1 - ramp(f, 186, 200))
            Pm.torso[2] = 1 + 0.05 * bo
            Pm.torso[1] = 1 - 0.02 * bo
        apply(Pm, v)
        v[("st%d" % m, "opacity")] = 1.0 if f >= SWAPS[0] else 0.0
        v[("col%d" % m, "opacity")] = 1.0 if f >= 150 else 0.0
        v[("sil%d" % m, "opacity")] = (wB if f < 152 else 1 - ramp(f, 152, 190))
        v[("sil%d" % m, "scaleX")] = popB; v[("sil%d" % m, "scaleY")] = popB
        cy = -lerp(Hn, Hm, ramp(f, 60, 150)) * 0.5
        v[("shadowG", "scaleX")] = lerp(shadow_w(n), shadow_w(m), ramp(f, 140, 160))
        v[("shadowG", "scaleY")] = 1.0
        pulse_ = sum(math.exp(-((f - s_) / 5.0) ** 2) for s_ in SWAPS)
        au = ramp(f, 8, 60) * (1 - ramp(f, 155, 195))
        v[("auraG", "opacity")] = clamp(0.75 * au + 0.2 * pulse_ * au)
        Ra = 0.62 * lerp(Hn, Hm, ramp(f, 60, 150)) + 40
        sc = (0.6 + 0.3 * ramp(f, 8, 60) + 0.06 * pulse_ + 0.1 * ramp(f, 140, 160)) * Ra / 256.0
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
            if f < 70:
                t = ramp(f, 4 + i * 2, 50 + i * 2, ease_in)
                rr = lerp(Ra * 0.95, 30, t)
                a_ = th + 1.6 * t
                op = ramp(f, 4 + i * 2, 14 + i * 2) * (1 - ramp(f, 46 + i * 2, 56 + i * 2))
                v[(g, "x")] = rr * math.cos(a_); v[(g, "y")] = cy + rr * math.sin(a_) * 0.9
                sc_ = 0.6 + 0.6 * t
            elif f >= 150:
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


# ===================================================================== bake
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
    for j in KS:
        keys += [("st%d" % j, "opacity"), ("col%d" % j, "opacity"), ("sil%d" % j, "opacity"),
                 ("sil%d" % j, "scaleX"), ("sil%d" % j, "scaleY"), ("st%d" % j, "x"), ("st%d" % j, "y")]
    keys = list(dict.fromkeys(keys))
    frames = []
    for f in range(dur + 1):
        v = fn(f)
        frames.append({kk: v.get(kk, REST[kk]) for kk in keys})
    tracks, nk = [], 0
    for kk in keys:
        vals = np.array([fr[kk] for fr in frames], np.float64)
        if kk[1] == "rotation":     # unwrap so interpolation never spins the long way round
            vals = np.degrees(np.unwrap(np.radians(vals)))
        idx = rdp(vals, tol_for(kk))
        kfs = [{"frame": int(i), "value": round(float(vals[i]), 4)} for i in idx]
        tracks.append({"target": kk[0], "property": kk[1], "keyframes": kfs})
        nk += len(kfs)
    print("  %-11s %4d frames %4d tracks %6d keys" % (name, dur, len(tracks), nk))
    return {"name": name, "fps": FPS, "duration": dur, "loop": loop, "tracks": tracks}


ACTIONS = [("working", 240, working, "loop"), ("happy", 150, happy, "oneShot"), ("fail", 210, fail, "oneShot"),
           ("encouraged", 210, encouraged, "oneShot"), ("flexing", 240, flexing, "oneShot")]
anims = [make_anim("idle", anim(K, IDLE[K]["L"], lambda f: pose_idle(K, f), shadow=False), "loop")]
for nm, L, fn, lp in ACTIONS:
    anims.append(make_anim(nm, anim(K, L, (lambda fn_: lambda f: fn_(K, f))(fn)), lp))
if K < 5:
    anims.append(make_anim("evolve", grow_fn(K), "oneShot"))
    anims.append(make_anim("next_idle", anim(K + 1, IDLE[K + 1]["L"], lambda f: pose_idle(K + 1, f), shadow=False), "loop"))

# ===================================================================== state machine
STATES = [("Idle", "idle"), ("Working", "working"), ("Happy", "happy"), ("Fail", "fail"),
          ("Encouraged", "encouraged"), ("Flexing", "flexing")]
if K < 5:
    STATES += [("Evolve", "evolve"), ("NextIdle", "next_idle")]
TRIG = {"idle": "Idle", "working": "Working", "happy": "Happy", "fail": "Fail",
        "encouraged": "Encouraged", "flexing": "Flexing"}
if K < 5:
    TRIG["evolve"] = "Evolve"
BLEND = 220
LEN = {nm: L for nm, L, _, _ in ACTIONS}
tr = [{"from": "entry", "to": "Idle"}]
for st_name, _ in STATES:
    if st_name in ("Evolve", "NextIdle"):
        continue
    for inp, target in TRIG.items():
        if target != st_name:
            tr.append({"from": st_name, "to": target, "condition": {"input": inp},
                       "durationMs": 120 if target == "Evolve" else BLEND})
for nm, st_name in (("happy", "Happy"), ("fail", "Fail"), ("encouraged", "Encouraged"), ("flexing", "Flexing")):
    tr.append({"from": st_name, "to": "Idle", "exitTimeMs": round(LEN[nm] / FPS * 1000), "durationMs": 300})
if K < 5:
    tr.append({"from": "Evolve", "to": "NextIdle", "exitTimeMs": round(GROW_LEN / FPS * 1000), "durationMs": 150})

scene = {
    "artboard": {"name": "Stage%d" % K, "width": ART_W, "height": ART_H},
    "groups": groups, "bones": bones, "shapes": shapes, "images": images, "animations": anims,
    "stateMachine": {"name": "Stage", "inputs": [{"name": n, "type": "trigger"} for n in TRIG],
                     "states": [{"name": n, "animation": a} for n, a in STATES], "transitions": tr},
}
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(scene, fh, separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB;", len(tr), "transitions")
