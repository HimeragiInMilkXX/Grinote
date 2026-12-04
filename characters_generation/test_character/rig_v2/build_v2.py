"""Gecko v2 rig: bone-skinned arms/legs/tail, rigged eyes (pupils, mesh lids, frame clip), mesh mouth,
procedural animations baked to keyframes.  Writes gecko_v2.scene.json  (build with make_riv.mjs).

All rig coordinates are original character.png pixels; the 'rig' group scales them onto the artboard.
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PARTS = os.path.join(HERE, "parts_v2")
META = json.load(open(os.path.join(PARTS, "meta.json")))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "gecko_v2.scene.json")

FPS = 60
S = 0.42
ART_W = ART_H = 600
RIG_X = 300 - 690 * S
RIG_Y = 582 - 1215 * S

P_T = np.array([555.0, 1000.0])      # torso pivot (hips)
NECK = np.array([560.0, 515.0])      # head pivot
MOUTH_C = np.array([566.0, 420.0])   # mouth image anchor (head space)

ARM = {"L": [(445, 600), (385, 668), (328, 730), (262, 775)],
       "R": [(673, 600), (735, 668), (795, 735), (855, 775)]}
LEG = {"L": [(414, 985), (402, 1055), (410, 1125), (385, 1185)],
       "R": [(688, 985), (698, 1055), (688, 1125), (712, 1185)]}
TAIL = [(760, 1060), (840, 1015), (915, 975), (975, 920), (1000, 850), (1003, 770), (1000, 690), (1015, 620),
        (1050, 565), (1110, 528), (1165, 520)]
NT = len(TAIL) - 1


# =====================================================================================  math helpers
def aff(a=1, b=0, c=0, d=1, tx=0, ty=0):
    return np.array([[a, c, tx], [b, d, ty], [0, 0, 1]], np.float64)


def Tm(x, y): return aff(tx=x, ty=y)
def Rm(deg):
    t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    return aff(c, s, -s, c)
def Sm(sx, sy): return aff(sx, 0, 0, sy)


def ap(M, p):
    v = M @ np.array([p[0], p[1], 1.0])
    return np.array([v[0], v[1]])


def ang(v): return math.degrees(math.atan2(v[1], v[0]))
def dirv(a): return np.array([math.cos(math.radians(a)), math.sin(math.radians(a))])
def wrap180(a): return (a + 180) % 360 - 180


class Chain:
    def __init__(self, pts):
        self.p = [np.array(q, np.float64) for q in pts]
        self.L = [float(np.linalg.norm(self.p[i + 1] - self.p[i])) for i in range(len(pts) - 1)]
        self.A = [ang(self.p[i + 1] - self.p[i]) for i in range(len(pts) - 1)]   # rest absolute angles


ARMC = {k: Chain(v) for k, v in ARM.items()}
LEGC = {k: Chain(v) for k, v in LEG.items()}
TAILC = Chain(TAIL)


def ik2(root, L1, L2, target, sign):
    """2-bone IK in a flat frame. returns (a1, a2) absolute angles."""
    d = target - root
    dist = float(np.linalg.norm(d))
    dist = min(max(dist, abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3)
    phi = ang(d)
    ca = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)
    alpha = math.degrees(math.acos(max(-1, min(1, ca))))
    a1 = phi + sign * alpha
    e = root + L1 * dirv(a1)
    a2 = ang(target - e)
    return a1, a2


def rest_sign(ch):
    v1 = ch.p[2] - ch.p[0]; v2 = ch.p[1] - ch.p[0]
    cr = v1[0] * v2[1] - v1[1] * v2[0]
    # elbow on the side given by cross product: a1 = phi + sign*alpha
    return 1 if cr > 0 else -1


SIGN = {("arm", k): rest_sign(c) for k, c in ARMC.items()}
SIGN.update({("leg", k): rest_sign(c) for k, c in LEGC.items()})
MODE_SIGN = {}


def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def ease_out(t): t = clamp(t); return 1 - (1 - t) ** 3
def ease_in(t): t = clamp(t); return t ** 3
def osc(f, period, phase=0.0): return math.sin(2 * math.pi * f / period + phase)


def curve(f, keys, mode="io"):
    """keys [(frame, value), ...] -> eased piecewise value (value may be tuple)."""
    if f <= keys[0][0]:
        v = keys[0][1]
    elif f >= keys[-1][0]:
        v = keys[-1][1]
    else:
        for i in range(len(keys) - 1):
            f0, v0 = keys[i][0], keys[i][1]
            f1, v1 = keys[i + 1][0], keys[i + 1][1]
            if f0 <= f <= f1:
                t = (f - f0) / (f1 - f0) if f1 > f0 else 1
                m = keys[i + 1][2] if len(keys[i + 1]) > 2 else mode
                t = {"io": smooth, "o": ease_out, "i": ease_in, "l": lambda x: x}[m](t)
                if isinstance(v0, (tuple, list)):
                    return tuple(lerp(a, b, t) for a, b in zip(v0, v1))
                return lerp(v0, v1, t)
    return tuple(v) if isinstance(v, (tuple, list)) else v


def pulse(f, start, up, down, period=None):
    """0->1 over `up` frames then 1->0 over `down` frames (optionally periodic)."""
    t = f - start
    if period:
        t %= period
    if t < 0 or t > up + down:
        return 0.0
    return smooth(t / up) if t < up else 1 - smooth((t - up) / down)


def blink(f, at, dur=10):
    t = f - at
    if t < 0 or t > dur:
        return 0.0
    if t < 3:
        return smooth(t / 3)
    if t < 5:
        return 1.0
    return 1 - smooth((t - 5) / (dur - 5))


# =====================================================================================  pose
class Pose:
    def __init__(s):
        s.body = [0.0, 0.0, 0.0, 1.0, 1.0]          # dx dy rot sx sy
        s.head = [0.0, 0.0, 0.0, 1.0, 1.0]
        s.look = [0.0, 0.0]
        s.pup = 1.0
        s.lidT = [0.0, 0.0]
        s.lidB = [0.0, 0.0]
        s.eye_sy = 1.0
        s.brow = {"L": [0.0, 0.0, 0.0], "R": [0.0, 0.0, 0.0]}   # dx dy rot
        s.mouth = [1.0, 0.0, 1.0, 0.0, 0.0]          # open smile width dx dy
        s.blush = 1.0
        s.armFK = {"L": [0.0, 0.0, 0.0], "R": [0.0, 0.0, 0.0]}
        s.armIK = {"L": None, "R": None}             # (wrist_world xy, hand_world_angle, weight[, "down"|"up"])
        s.armIK2 = {"L": None, "R": None}            # second IK layer, blended over the first (angle space)
        s.leg = {"L": [0.0, 0.0, 0.0], "R": [0.0, 0.0, 0.0]}   # ankle world dx dy, foot rot delta
        s.tail = [0.0] * NT
        s.food = [566.0, 700.0, 0.0, 0.0]            # x y rot scale (rig space)
        s.desk = 0.0
        s.lap = 0.0
        s.lap_rot = 0.0
        s.logo = 1.0
        s.glow = 0.0
        s.z = [[0.0, 0.0, 0.0, 0.0] for _ in range(3)]      # dx dy scale rot (from z anchor)
        s.spark = [[0.0, 0.0, 0.0, 0.0] for _ in range(3)]  # x y scale rot (rig space)
        s.tear = {"L": [0.0, 0.0], "R": [0.0, 0.0]}        # dy scale
        s.sweat = [0.0, 0.0]
        s.bubble = 0.0
        s.shadow = [1.0, 1.0]


def torso_M(P):
    dx, dy, rot, sx, sy = P.body
    return Tm(P_T[0] + dx, P_T[1] + dy) @ Rm(rot) @ Sm(sx, sy) @ Tm(-P_T[0], -P_T[1])


def head_M(P, MT=None):
    MT = torso_M(P) if MT is None else MT
    dx, dy, rot, sx, sy = P.head
    return MT @ Tm(NECK[0] + dx, NECK[1] + dy) @ Rm(rot) @ Sm(sx, sy) @ Tm(-NECK[0], -NECK[1])


def _mode_sign(side, mode):
    """IK sign that puts the elbow outward for a target straight below ("down") or above ("up") the shoulder."""
    ch = ARMC[side]
    tgt = ch.p[0] + np.array([0.0, 120.0 if mode == "down" else -120.0])
    best = None
    for sg in (1, -1):
        b1, _ = ik2(ch.p[0], ch.L[0], ch.L[1], tgt, sg)
        ex = ch.p[0][0] + ch.L[0] * math.cos(math.radians(b1))
        out = (P_T[0] - ex) if side == "L" else (ex - P_T[0])
        if best is None or out > best[0]:
            best = (out, sg)
    return best[1]


MODE_SIGN.update({(sd, md): _mode_sign(sd, md) for sd in "LR" for md in ("down", "up")})


def _ik_layer(ch, side, ik, a, P, MT):
    tgt_w, hand_w, w = ik[0], ik[1], ik[2]
    mode = ik[3] if len(ik) > 3 else "down"
    if w <= 0:
        return a
    a1, a2, a3 = a
    tgt = ap(np.linalg.inv(MT), tgt_w)
    b1, b2 = ik2(ch.p[0], ch.L[0], ch.L[1], tgt, MODE_SIGN[(side, mode)])
    b3 = hand_w - P.body[2]
    b1 = a1 + wrap180(b1 - a1); b2 = a2 + wrap180(b2 - a2); b3 = a3 + wrap180(b3 - a3)
    return lerp(a1, b1, w), lerp(a2, b2, w), lerp(a3, b3, w)


def arm_angles(P, side, MT):
    ch = ARMC[side]
    d = P.armFK[side]
    a1 = ch.A[0] + d[0]
    a2 = a1 + (ch.A[1] - ch.A[0]) + d[1]
    a3 = a2 + (ch.A[2] - ch.A[1]) + d[2]
    a = (a1, a2, a3)
    for ik in (P.armIK[side], P.armIK2[side]):      # layer 2 blends on top of layer 1 in angle space
        if ik is not None:
            a = _ik_layer(ch, side, ik, a, P, MT)
    return a


def arm_points(side, angles, MT):
    ch = ARMC[side]
    a1, a2, a3 = angles
    s = ch.p[0]
    e = s + ch.L[0] * dirv(a1)
    w = e + ch.L[1] * dirv(a2)
    h = w + ch.L[2] * dirv(a3)
    palm = w + 0.5 * ch.L[2] * dirv(a3)
    return [ap(MT, q) for q in (s, e, w, h, palm)]


def leg_angles(P, side, MT):
    ch = LEGC[side]
    dx, dy, frot = P.leg[side]
    tgt_w = ch.p[2] + np.array([dx, dy])
    tgt = ap(np.linalg.inv(MT), tgt_w)
    a1, a2 = ik2(ch.p[0], ch.L[0], ch.L[1], tgt, SIGN[("leg", side)])
    a3 = ch.A[2] + frot - P.body[2]
    return a1, a2, a3


# =====================================================================================  face rig geometry
EYE = {}
for side in "LR":
    e = META["eyes"][side]
    oc = np.array(e["outer"][:2])
    hcx, hcy, ha, hb, hang = e["hole"]
    EYE[side] = {"c": oc, "hole": (hcx - oc[0], hcy - oc[1], ha + 2.5, hb + 2.5, hang),
                 "pup_rest": np.array([e["pupil"]["cx"], e["pupil"]["cy"]]) - oc}
LID_C, LID_R = 8, 4
LID_E = 3.5      # spill under the ring


def lid_verts(side, closure, which):
    """mesh vertex positions (eye-local) for top/bottom lid; rows R+1 x cols C+1."""
    cx, cy, a, b, angd = EYE[side]["hole"]
    ae, be = a + LID_E, b + LID_E
    ca, sa = math.cos(math.radians(angd)), math.sin(math.radians(angd))
    out = []
    lash = 9.0 if which == "T" else 6.5
    kap = 0.22 * b
    rows = []
    for c in range(LID_C + 1):
        u = -1 + 2 * c / LID_C
        u = max(-0.999, min(0.999, u))
        q = math.sqrt(1 - u * u)
        yt, yb = -be * q, be * q
        x = u * ae
        if which == "T":
            Y = lerp(-be - kap - 2, be + kap + 4, closure)
            ye = Y + kap * (1 - u * u) * -1 + kap * (1 - u * u) * 0  # arch (center higher)
            ye = Y - kap * (1 - u * u) + kap
            r4 = min(max(ye, yt), yb)
            r3 = max(yt, r4 - lash)
            col = [yt, lerp(yt, r3, 1 / 3), lerp(yt, r3, 2 / 3), r3, r4]
        else:
            Y = lerp(be + kap + 2, -be, closure)
            ye = Y - kap * (1 - u * u) + 0
            r0 = max(min(ye, yb), yt)
            r1 = min(yb, r0 + lash)
            col = [r0, r1, lerp(r1, yb, 1 / 3), lerp(r1, yb, 2 / 3), yb]
        rows.append([(x, y) for y in col])
    for r in range(LID_R + 1):
        line = []
        for c in range(LID_C + 1):
            x, y = rows[c][r]
            line.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
        out.append(line)
    return out


MO = META["mouth"]
MO_C, MO_R = 12, 4
MO_X = np.array(MO["cols_x"])
MO_T, MO_IT, MO_IB, MO_B = (np.array(MO[k]) for k in ("top", "itop", "ibot", "bot"))
MO_CX = 567.0
MO_HW = (MO_X[-1] - MO_X[0]) / 2


def mouth_verts(o, s, w, dx, dy):
    out = [[None] * (MO_C + 1) for _ in range(MO_R + 1)]
    for c in range(MO_C + 1):
        xo = MO["x0"] + c / MO_C * MO["w"]
        xc = min(max(xo, MO_X[0]), MO_X[-1])
        t = float(np.interp(xc, MO_X, MO_T)); it = float(np.interp(xc, MO_X, MO_IT))
        ib = float(np.interp(xc, MO_X, MO_IB)); b = float(np.interp(xc, MO_X, MO_B))
        u = (xc - MO_CX) / MO_HW
        x = MO_CX + (xo - MO_CX) * w + dx
        off = -s * 20.0 * (u * u - 0.35) + dy
        k = 0.5 + 0.5 * min(o, 1.0)
        Tt, Tb, hi = it - t, b - ib, max(ib - it, 0)
        r0 = t + off - 1.0
        r1 = t + off + Tt * k
        r3 = r1 + hi * o
        r2 = (r1 + r3) / 2
        r4 = r3 + Tb * k + 1.0
        for r, y in enumerate((r0, r1, r2, r3, r4)):
            out[r][c] = (x - MOUTH_C[0], y - MOUTH_C[1])
    return out


# =====================================================================================  scene objects
groups, images, bones = [], [], []


def G(id, parent, x, y, **kw):
    g = {"id": id, "parent": parent, "x": round(float(x), 3), "y": round(float(y), 3)}
    g.update(kw)
    groups.append(g)


def IMG(id, parent, x, y, png, **kw):
    d = {"id": id, "pngPath": os.path.relpath(os.path.join(PARTS, png), HERE).replace("\\", "/"),
         "parent": parent, "x": round(float(x), 3), "y": round(float(y), 3), "scale": 1}
    d.update(kw)
    images.append(d)


G("rig", None, RIG_X, RIG_Y, scaleX=S, scaleY=S)
groups[0].pop("parent")
G("shadowG", "rig", 560, 1212)
G("torsoG", "rig", *P_T)
G("headG", "torsoG", *(NECK - P_T))
for side in "LR":
    e = EYE[side]
    G("eye%sG" % side, "headG", *(e["c"] - NECK))
    G("pup%sG" % side, "eye%sG" % side, *e["pup_rest"])
    br = META["brow" + side]
    G("brow%sG" % side, "headG", br["cx"] - NECK[0], br["cy"] - NECK[1])
    bl = META["blush" + side]
    G("blush%sG" % side, "headG", bl["cx"] - NECK[0], bl["cy"] - NECK[1])
TEAR0 = {"L": np.array([372.0, 352.0]), "R": np.array([764.0, 354.0])}
for side in "LR":
    G("tear%sG" % side, "headG", *(TEAR0[side] - NECK), scaleX=0, scaleY=0)
SWEAT0 = np.array([300.0, 205.0])
G("sweatG", "headG", *(SWEAT0 - NECK), scaleX=0, scaleY=0)
BUBBLE0 = np.array([606.0, 318.0])
G("bubbleG", "headG", *(BUBBLE0 - NECK), scaleX=0, scaleY=0)
G("glowG", "headG", 567 - NECK[0], 330 - NECK[1], opacity=0)
G("foodG", "rig", 566, 700, scaleX=0, scaleY=0)
G("deskG", "rig", 560, 1215, scaleX=0, scaleY=0)
G("lapG", "rig", 560, 875, scaleX=0, scaleY=0)
G("logoG", "lapG", 0, -57)
ZA = np.array([800.0, 120.0])
for i in range(3):
    G("z%dG" % i, "rig", *ZA, scaleX=0, scaleY=0)
for i in range(3):
    G("spark%dG" % i, "rig", 560, 200, scaleX=0, scaleY=0)

# ---- bones
def bone_root(id, parent, p, a, L):
    bones.append({"id": id, "parent": parent, "x": round(float(p[0]), 3), "y": round(float(p[1]), 3),
                  "rotation": round(a, 4), "length": round(L, 3)})


def bone(id, parent, rel, L):
    bones.append({"id": id, "parent": parent, "rotation": round(rel, 4), "length": round(L, 3)})


bone_root("anc", "torsoG", (0, -300), 0, 60)
BONES = {}
for side in "LR":
    ch = ARMC[side]
    n = ["sh" + side, "el" + side, "wr" + side]
    bone_root(n[0], "torsoG", ch.p[0] - P_T, ch.A[0], ch.L[0])
    bone(n[1], n[0], ch.A[1] - ch.A[0], ch.L[1])
    bone(n[2], n[1], ch.A[2] - ch.A[1], ch.L[2])
    BONES["arm" + side] = n
    ch = LEGC[side]
    n = ["hip" + side, "kn" + side, "ft" + side]
    bone_root(n[0], "torsoG", ch.p[0] - P_T, ch.A[0], ch.L[0])
    bone(n[1], n[0], ch.A[1] - ch.A[0], ch.L[1])
    bone(n[2], n[1], ch.A[2] - ch.A[1], ch.L[2])
    BONES["leg" + side] = n
tn = ["t%d" % i for i in range(NT)]
bone_root(tn[0], "torsoG", TAILC.p[0] - P_T, TAILC.A[0], TAILC.L[0])
for i in range(1, NT):
    bone(tn[i], tn[i - 1], TAILC.A[i] - TAILC.A[i - 1], TAILC.L[i])
BONES["tail"] = tn


# ---- skin weights
def chain_weights(cx, cy, w, h, cols, rows, ch, blends):
    """vertex weights: index 0 = anchor, i+1 = bone i. blends: half-width per joint (joint 0 = root)."""
    cum = [0.0]
    for L in ch.L:
        cum.append(cum[-1] + L)
    out = []
    for r in range(rows + 1):
        for c in range(cols + 1):
            p = np.array([cx + (c / cols - 0.5) * w, cy + (r / rows - 0.5) * h])
            best = None
            for i in range(len(ch.L)):
                a, b = ch.p[i], ch.p[i + 1]
                d = b - a
                t = float(np.dot(p - a, d) / np.dot(d, d))
                tc = min(max(t, 0), 1)
                dist = float(np.linalg.norm(a + tc * d - p))
                if i == 0 and t < 0:
                    tc = t
                if i == len(ch.L) - 1 and t > 1:
                    tc = t
                if best is None or dist < best[0] - 1e-6:
                    best = (dist, cum[i] + tc * ch.L[i])
            s = best[1]
            # segment index by s
            nb = len(ch.L)
            wts = None
            for j in range(nb):
                bw = blends[j]
                if cum[j] - bw <= s <= cum[j] + bw:
                    t = smooth((s - (cum[j] - bw)) / (2 * bw))
                    wts = [[j, 1 - t], [j + 1, t]]     # j: previous bone (anchor when j==0), j+1: bone j
                    break
            if wts is None:
                k = 0
                while k < nb and s > cum[k]:
                    k += 1
                wts = [[k, 1.0]]                     # k==0 -> anchor
            out.append(wts)
    return out


def skinned(id, piece, cols, rows, chain, bone_names, blends):
    m = META[piece] if isinstance(piece, str) else piece
    W = chain_weights(m["cx"], m["cy"], m["w"], m["h"], cols, rows, chain, blends)
    IMG(id, "rig", m["cx"], m["cy"], m["file"],
        mesh={"columns": cols, "rows": rows, "bones": ["anc"] + bone_names, "weights": W})


# ---- draw order
IMG("shadow", "shadowG", 0, 0, "shadow.png")
TAIL_M = META.get("tail", {"file": "tail.png", "cx": 957.5, "cy": 792.5, "w": 465, "h": 609})
skinned("tail", TAIL_M, 8, 10, TAILC, BONES["tail"], [22] + [0.38 * min(TAILC.L[i - 1], TAILC.L[i]) for i in range(1, NT)])
m = META["hips_fill"]
IMG("hips_fill", "torsoG", m["cx"] - P_T[0], m["cy"] - P_T[1], m["file"])
for side in "LR":
    skinned("leg" + side, "leg" + side, 10, 14, LEGC[side], BONES["leg" + side], [34, 26, 16])
m = META["torso"]
IMG("torso", "torsoG", m["cx"] - P_T[0], m["cy"] - P_T[1], m["file"])
m = META["head"]
IMG("head", "headG", m["cx"] - NECK[0], m["cy"] - NECK[1], m["file"])
for side in "LR":
    e = META["eyes"][side]
    c = EYE[side]["c"]
    IMG("eye%s_sclera" % side, "eye%sG" % side, e["sclera"]["cx"] - c[0], e["sclera"]["cy"] - c[1], e["sclera"]["file"])
    IMG("eye%s_pupil" % side, "pup%sG" % side, e["pupil"]["cx"] - e["pupil"]["cx"], 0, e["pupil"]["file"])
    IMG("eye%s_lidB" % side, "eye%sG" % side, 0, 0, "lid_bot.png", mesh={"columns": LID_C, "rows": LID_R})
    IMG("eye%s_lidT" % side, "eye%sG" % side, 0, 0, "lid_top.png", mesh={"columns": LID_C, "rows": LID_R})
    IMG("eye%s_frame" % side, "eye%sG" % side, e["frame"]["cx"] - c[0], e["frame"]["cy"] - c[1], e["frame"]["file"])
for side in "LR":
    IMG("blush" + side, "blush%sG" % side, 0, 0, META["blush" + side]["file"])
for side in "LR":
    IMG("brow" + side, "brow%sG" % side, 0, 0, META["brow" + side]["file"])
IMG("mouth", "headG", *(MOUTH_C - NECK), "mouth.png", mesh={"columns": MO_C, "rows": MO_R})
IMG("bubble", "bubbleG", 30, -30, "bubble.png")
for side in "LR":
    IMG("tear" + side, "tear%sG" % side, 0, 0, "tear.png")
IMG("sweat", "sweatG", 0, 0, "tear.png")
IMG("glow", "glowG", 0, 0, "glow.png")
IMG("apple", "foodG", 0, 0, "apple.png", scale=1.6)
for side in "LR":
    skinned("arm" + side, "arm" + side, 16, 16, ARMC[side], BONES["arm" + side], [14, 28, 16])
IMG("desk", "deskG", 0, -172, "desk.png")
IMG("lap_base", "lapG", 0, -12, "lap_base.png")
IMG("lap_lid", "lapG", 0, -57, "lap_lid.png")
IMG("logo", "logoG", 0, 0, "logo.png", scale=0.8)
for i in range(3):
    IMG("z%d" % i, "z%dG" % i, 0, 0, "z.png")
for i in range(3):
    IMG("spark%d" % i, "spark%dG" % i, 0, 0, "spark.png")


# =====================================================================================  bake
def bake(P):
    """Pose -> {(target, prop): value}"""
    v = {}
    MT = torso_M(P)
    dx, dy, rot, sx, sy = P.body
    v[("torsoG", "x")] = P_T[0] + dx; v[("torsoG", "y")] = P_T[1] + dy
    v[("torsoG", "rotation")] = rot; v[("torsoG", "scaleX")] = sx; v[("torsoG", "scaleY")] = sy
    hx, hy, hr, hsx, hsy = P.head
    v[("headG", "x")] = NECK[0] - P_T[0] + hx; v[("headG", "y")] = NECK[1] - P_T[1] + hy
    v[("headG", "rotation")] = hr; v[("headG", "scaleX")] = hsx; v[("headG", "scaleY")] = hsy
    for i, side in enumerate("LR"):
        e = EYE[side]
        v[("eye%sG" % side, "scaleY")] = P.eye_sy
        v[("pup%sG" % side, "x")] = e["pup_rest"][0] + P.look[0]
        v[("pup%sG" % side, "y")] = e["pup_rest"][1] + P.look[1]
        v[("pup%sG" % side, "scaleX")] = P.pup; v[("pup%sG" % side, "scaleY")] = P.pup
        # fade the dark eye ring out as the lids meet, leaving only the closed lash line
        _, _, ha_, hb_, _ = e["hole"]
        be_ = hb_ + LID_E; kap_ = 0.22 * hb_
        yT = lerp(-be_ - kap_ - 2, be_ + kap_ + 4, P.lidT[i])
        yB = lerp(be_ + kap_ + 2, -be_, P.lidB[i])
        ring = smooth(((yB - yT) - 0.1 * be_) / (0.3 * be_))
        v[("eye%s_frame" % side, "opacity")] = ring
        v[("eye%s_sclera" % side, "opacity")] = ring
        for which, cl in (("T", P.lidT[i]), ("B", P.lidB[i])):
            vs = lid_verts(side, cl, which)
            for r in range(LID_R + 1):
                for c in range(LID_C + 1):
                    v[("eye%s_lid%s#v%d_%d" % (side, which, r, c), "x")] = vs[r][c][0]
                    v[("eye%s_lid%s#v%d_%d" % (side, which, r, c), "y")] = vs[r][c][1]
        br = META["brow" + side]
        bdx, bdy, brot = P.brow[side]
        v[("brow%sG" % side, "x")] = br["cx"] - NECK[0] + bdx
        v[("brow%sG" % side, "y")] = br["cy"] - NECK[1] + bdy
        v[("brow%sG" % side, "rotation")] = brot
        v[("blush%sG" % side, "scaleX")] = P.blush; v[("blush%sG" % side, "scaleY")] = P.blush
        tdy, ts = P.tear[side]
        v[("tear%sG" % side, "y")] = TEAR0[side][1] - NECK[1] + tdy
        v[("tear%sG" % side, "scaleX")] = ts * 0.9; v[("tear%sG" % side, "scaleY")] = ts
    mv = mouth_verts(*P.mouth)
    for r in range(MO_R + 1):
        for c in range(MO_C + 1):
            v[("mouth#v%d_%d" % (r, c), "x")] = mv[r][c][0]
            v[("mouth#v%d_%d" % (r, c), "y")] = mv[r][c][1]
    # bones
    for side in "LR":
        a1, a2, a3 = arm_angles(P, side, MT)
        n = BONES["arm" + side]
        v[(n[0], "rotation")] = a1; v[(n[1], "rotation")] = a2 - a1; v[(n[2], "rotation")] = a3 - a2
        a1, a2, a3 = leg_angles(P, side, MT)
        n = BONES["leg" + side]
        v[(n[0], "rotation")] = a1; v[(n[1], "rotation")] = a2 - a1; v[(n[2], "rotation")] = a3 - a2
    for i in range(NT):
        base = TAILC.A[0] if i == 0 else TAILC.A[i] - TAILC.A[i - 1]
        v[(BONES["tail"][i], "rotation")] = base + P.tail[i]
    # props
    fx, fy, fr, fs = P.food
    v[("foodG", "x")] = fx; v[("foodG", "y")] = fy; v[("foodG", "rotation")] = fr
    v[("foodG", "scaleX")] = fs; v[("foodG", "scaleY")] = fs
    v[("deskG", "scaleX")] = P.desk; v[("deskG", "scaleY")] = P.desk
    v[("lapG", "scaleX")] = P.lap; v[("lapG", "scaleY")] = P.lap; v[("lapG", "rotation")] = P.lap_rot
    v[("logoG", "scaleX")] = P.logo; v[("logoG", "scaleY")] = P.logo
    v[("glowG", "opacity")] = P.glow
    for i in range(3):
        zx, zy, zs, zr = P.z[i]
        v[("z%dG" % i, "x")] = ZA[0] + zx; v[("z%dG" % i, "y")] = ZA[1] + zy
        v[("z%dG" % i, "scaleX")] = zs; v[("z%dG" % i, "scaleY")] = zs; v[("z%dG" % i, "rotation")] = zr
        sx_, sy_, ss_, sr_ = P.spark[i]
        v[("spark%dG" % i, "x")] = sx_; v[("spark%dG" % i, "y")] = sy_
        v[("spark%dG" % i, "scaleX")] = ss_; v[("spark%dG" % i, "scaleY")] = ss_; v[("spark%dG" % i, "rotation")] = sr_
    v[("sweatG", "y")] = SWEAT0[1] - NECK[1] + P.sweat[0]
    v[("sweatG", "scaleX")] = P.sweat[1] * 0.8; v[("sweatG", "scaleY")] = P.sweat[1]
    v[("bubbleG", "scaleX")] = P.bubble; v[("bubbleG", "scaleY")] = P.bubble
    v[("shadowG", "scaleX")] = P.shadow[0]; v[("shadowG", "scaleY")] = P.shadow[1]
    return v


def tol_for(key):
    t, p = key
    if "#v" in t:
        return 0.35
    if p == "rotation":
        return 0.12
    if p in ("scaleX", "scaleY"):
        return 0.002
    if p == "opacity":
        return 0.008
    return 0.3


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
        k = int(np.argmax(err))
        if err[k] > tol:
            m = i + 1 + k
            keep.add(m)
            stack += [(i, m), (m, j)]
    return sorted(keep)


def make_anim(name, duration, fn, loop="loop"):
    frames = [bake(fn(f)) for f in range(duration + 1)]
    keys = frames[0].keys()
    tracks = []
    nk = 0
    for key in keys:
        vals = np.array([fr[key] for fr in frames], np.float64)
        if key[1] == "rotation":
            vals = np.degrees(np.unwrap(np.radians(vals)))
        idx = rdp(vals, tol_for(key))
        kfs = [{"frame": int(i), "value": round(float(vals[i]), 3)} for i in idx]
        tracks.append({"target": key[0], "property": key[1], "keyframes": kfs})
        nk += len(kfs)
    print("  %-10s %4d frames  %4d tracks  %6d keys" % (name, duration, len(tracks), nk))
    return {"name": name, "fps": FPS, "duration": duration, "loop": loop, "tracks": tracks}


# =====================================================================================  animations
def tail_wave(P, f, period, amp, k=0.6, curl=None, grow=0.12):
    for i in range(NT):
        a = amp * (0.35 + grow * i)
        P.tail[i] = a * osc(f, period, -k * i) + (curl[i] if curl else 0.0)


TAIL_DROOP = [0, 4, 7, 9, 10, 9, 7, 5, 3, 2]
TAIL_PERK = [0, -3, -5, -6, -5, -3, -2, -1, 0, 0]


def face_idle(P):
    P.mouth = [0.45, 0.6, 0.95, 0, 0]


# ---------------------------------------------------------------- idle (6 s)
def idle(f):
    P = Pose()
    br = osc(f, 180)
    sw = osc(f, 360)
    P.body = [10 * sw, 2.5 * sw * sw, 1.2 * sw, 1 + 0.012 * br, 1 - 0.006 * br]
    look = curve(f - 6, [(0, (0, 0)), (50, (0, 0)), (62, (-11, 1)), (130, (-11, 1)), (142, (1, -3)),
                         (200, (1, -3)), (212, (11, 0)), (270, (11, 0)), (282, (0, 0)), (360, (0, 0))])
    lk = curve(f, [(0, (0, 0)), (50, (0, 0)), (60, (-11, 1)), (130, (-11, 1)), (140, (1, -3)),
                   (200, (1, -3)), (210, (11, 0)), (270, (11, 0)), (280, (0, 0)), (360, (0, 0))])
    P.look = list(lk)
    P.head = [0.6 * look[0], -1.5 * br + 0.4 * look[1], -2.0 * osc(f, 360, 0.5) + 0.35 * look[0], 1, 1]
    up = curve(f, [(0, 0), (130, 0), (140, 1), (200, 1), (210, 0), (360, 0)])
    P.brow["L"] = [0, -4 * up, 0]
    P.brow["R"] = [0, -4 * up - 3 * curve(f, [(0, 0), (205, 0), (215, 1), (265, 1), (275, 0), (360, 0)]), 0]
    b = max(blink(f, 96), blink(f, 300), blink(f, 314))
    P.lidT = [b, b]
    P.eye_sy = 1 - 0.06 * b
    heh = curve(f, [(0, 0), (225, 0), (236, 1), (262, 1), (274, 0), (360, 0)])
    P.mouth = [0.45 + 0.05 * br + 0.35 * heh, 0.6 + 0.25 * heh, 0.95, 0, 0]
    P.lidB = [0.18 * heh, 0.18 * heh]
    lag = 5 * math.cos(2 * math.pi * f / 360 - 0.5)
    for side, sg in (("L", 1), ("R", -1)):
        P.armFK[side] = [lag + sg * 2.5 * osc(f, 180, -0.5), 4 * osc(f, 360, -1.0) + sg * 2 * osc(f, 180, -0.9),
                         7 * osc(f, 360, -1.5) + sg * 4 * osc(f, 180, -1.3)]
    tap = sum(pulse(f, t0, 5, 7) for t0 in (150, 166))
    P.leg["L"] = [0, 0, 15 * tap]
    tail_wave(P, f, 180, 6, 0.55)
    face_idle(P) if False else None
    return P


# ---------------------------------------------------------------- happy (2 s, two hops)
def happy(f):
    P = Pose()
    p = f % 60
    hop = f // 60
    dy = curve(p, [(0, 0), (9, 16, "o"), (18, -62, "o"), (29, -92, "o"), (40, -48, "i"), (47, 12, "i"), (54, -3), (60, 0)])
    sy = curve(p, [(0, 1), (9, 0.9), (16, 1.09), (28, 1.0), (40, 1.03), (47, 0.9), (54, 1.03), (60, 1)])
    lean = (-4 if hop == 0 else 4) * curve(p, [(0, 0), (16, 0), (28, 1), (42, 0), (60, 0)])
    P.body = [0, dy, lean, 1 + (1 - sy) * 0.6, sy]
    air = curve(p, [(0, 0), (10, 0), (20, 1), (40, 1), (48, 0), (60, 0)])
    crouch = curve(p, [(0, 0), (9, 1), (16, 0), (44, 0), (48, 1), (56, 0), (60, 0)])
    for side, sg in (("L", 1), ("R", -1)):
        P.leg[side] = [sg * -7 * air, min(0.0, dy) - 16 * air, sg * 14 * air]
        wave = 22 * osc(f, 15, 0 if side == "L" else 1.6)
        P.armFK[side] = [sg * (-16 * crouch + 100 * air), sg * (22 * air - 6 * crouch), sg * (8 + wave) * air]
    P.head = [0, 4 * crouch, -lean * 1.4 + 3 * osc(f, 60, 1.0), 1 + 0.03 * crouch, 1 - 0.04 * crouch]
    P.mouth = [1.05 - 0.25 * crouch, 0.55, 1.05, 0, 0]
    P.lidB = [0.42 + 0.08 * air] * 2
    P.lidT = [0.08 * crouch] * 2
    P.look = [0, -4 * air]
    P.brow["L"] = [0, -9 * air - 3, -5 * air]
    P.brow["R"] = [0, -9 * air - 3, 5 * air]
    P.blush = 1.12 + 0.08 * osc(f, 30)
    P.pup = 1.06
    tail_wave(P, f, 30, 13, 0.5, TAIL_PERK)
    for i in range(3):
        q = (p - 20 - 4 * i)
        s = math.sin(math.pi * clamp(q / 22)) if 0 <= q <= 22 else 0
        ang0 = [-0.9, -0.35, 0.25][i] + (0.2 if hop else -0.2)
        rad = 300 + 30 * s
        cx, cy = 567 + rad * math.sin(ang0) * 1.25, 260 - 300 * math.cos(ang0) * 0.55 + dy
        P.spark[i] = [cx, cy, 0.9 * s, 90 * q / 22]
    P.shadow = [1 - 0.004 * max(0, -dy) + 0.05 * crouch, 1 - 0.004 * max(0, -dy)]
    return P


# ---------------------------------------------------------------- eating (5 s)
BITES = [60, 140, 216]


def eating(f):
    P = Pose()
    # hamster-style: apple held up at the chin the whole time; bites push it up into the mouth
    C = curve(f, [(0, (566, 492)), (22, (566, 492)), (30, (566, 488)), (46, (566, 490)), (58, (566, 464), "o"), (72, (566, 488)),
                  (126, (566, 492)), (142, (566, 466), "o"), (154, (566, 488)),
                  (202, (566, 492)), (218, (566, 468), "o"), (230, (566, 520))])
    sc = curve(f, [(0, 0), (6, 0), (16, 1.1, "o"), (24, 1.0), (60, 1.0), (63, 0.8, "o"), (140, 0.8), (143, 0.6, "o"),
                   (216, 0.6), (220, 0.75, "o"), (226, 0.0, "i"), (300, 0)])
    wig = 4 * osc(f, 22) * curve(f, [(0, 0), (30, 0), (40, 1), (210, 1), (220, 0), (300, 0)])
    P.food = [C[0], C[1], wig, sc]
    hold = curve(f, [(0, 0), (20, 1), (224, 1), (238, 0)])
    pat = curve(f, [(0, 0), (228, 0), (244, 1), (284, 1), (296, 0), (300, 0)])
    pats = 10 * osc(f, 14) * curve(f, [(0, 0), (240, 0), (246, 1), (278, 1), (284, 0), (300, 0)])
    for side, sg in (("L", -1), ("R", 1)):
        hw = (C[0] + sg * 62, C[1] + 22)
        ha = -82 if side == "L" else 262
        bw = (560 + sg * 60, 722 + pats * (1 if side == "L" else -1))
        ba = 62 if side == "L" else 118
        P.armIK[side] = (hw, ha, hold, "up")
        P.armIK2[side] = (bw, ba, pat, "down")
    # chewing
    chew_on = curve(f, [(0, 0), (62, 0), (66, 1), (128, 1), (132, 0), (144, 0), (148, 1), (204, 1), (208, 0),
                        (222, 0), (226, 1), (252, 1), (258, 0), (300, 0)], "l")
    ch = max(0.0, osc(f, 16)) * chew_on
    opn = 0
    for b0 in BITES:
        opn = max(opn, pulse(f, b0 - 14, 12, 3))
    base_o = curve(f, [(0, 0.45), (14, 0.85), (40, 0.85), (60, 0.1), (250, 0.1), (262, 0.25), (292, 0.25), (300, 0.45)])
    w_ = curve(f, [(0, 0.95), (14, 0.78), (40, 0.78), (60, 0.95), (300, 0.95)])
    P.mouth = [base_o + 0.4 * ch + 1.05 * opn, 0.55 + 0.2 * ch + 0.3 * pat, w_ - 0.08 * ch + 0.12 * opn, 0, 3 * ch]
    nod = sum(pulse(f, b0 - 8, 8, 10) for b0 in BITES)
    P.head = [0, 16 * nod + 1.5 * ch + 4 * pat, 4 * pat * osc(f, 120, 0.3) - 2 * nod, 1, 1 - 0.02 * ch]
    happy_e = curve(f, [(0, 0), (64, 0), (74, 1), (232, 1), (250, 1.3), (290, 1.3), (300, 0)])
    P.lidB = [0.42 * min(happy_e, 1)] * 2
    P.lidT = [0.18 * min(happy_e, 1) + 0.4 * max(0, happy_e - 1) / 0.3] * 2
    b = max(blink(f, 110), blink(f, 186))
    P.lidT = [max(P.lidT[0], b)] * 2
    held = hold
    P.look = list(curve(f, [(0, (0, 0)), (10, (0, 9)), (40, (0, -2)), (60, (0, 0)), (300, (0, 0))]))
    P.look[1] += 8 * held
    P.pup = curve(f, [(0, 1), (12, 1.14), (50, 1.1), (64, 1.0), (300, 1)])
    up = curve(f, [(0, 0), (12, 1), (60, 1), (70, 0.5), (230, 0.5), (300, 0)])
    P.brow["L"] = [0, -7 * up, -4 * up]
    P.brow["R"] = [0, -7 * up, 4 * up]
    P.blush = 1 + 0.18 * ch + 0.15 * pat
    bounce = abs(osc(f, 32)) * chew_on
    P.body = [0, -3 * bounce + 3 * pat, 1.5 * osc(f, 64) * chew_on, 1 + 0.01 * osc(f, 150), 1 - 0.01 * osc(f, 150) - 0.015 * bounce]
    wiggle = chew_on
    P.leg["L"] = [0, 0, 12 * max(0, osc(f, 32)) * wiggle]
    P.leg["R"] = [0, 0, -12 * max(0, osc(f, 32, math.pi)) * wiggle]
    tail_wave(P, f, 50, 10 * (0.4 + chew_on), 0.55)
    return P


# ---------------------------------------------------------------- sleep
def sleep_base(P, f):
    br = osc(f, 180)
    P.body = [3, 6 - 1.5 * br, 1.5, 1 - 0.006 * br, 0.985 + 0.018 * (br + 1) / 2]
    P.head = [8, 22 + 2.5 * br, 14 + 1.2 * br, 1, 1]
    P.lidT = [1.0, 1.0]
    P.lidB = [0.12, 0.12]
    P.eye_sy = 0.94
    P.look = [0, 4]
    P.brow["L"] = [0, 3, -3]
    P.brow["R"] = [0, 3, 3]
    P.mouth = [0.2 + 0.1 * br, 0.3, 0.85, 0, 0]
    P.armFK["L"] = [-10 - 1.5 * br, 10, 12]
    P.armFK["R"] = [10 + 1.5 * br, -10, -12]
    tail_wave(P, f, 360, 3, 0.4, TAIL_DROOP)
    P.bubble = 0.25 + 0.75 * (0.5 - 0.5 * br)
    return br


def sleeping(f):
    P = Pose()
    br = sleep_base(P, f)
    smack = curve(f, [(0, 0), (240, 0), (250, 1), (262, 0), (272, 1), (284, 0), (360, 0)])
    P.mouth[0] = P.mouth[0] * (1 - smack) + 0.05 * smack
    P.mouth[1] += 0.5 * smack
    for i in range(3):
        q = (f - i * 120) % 360
        t = q / 240
        if t <= 1:
            s = math.sin(math.pi * t) * (0.7 + 0.25 * i)
            P.z[i] = [12 + 60 * t + 10 * osc(q, 80), -120 * t, s, -12 + 20 * osc(q, 120)]
    return P


def sleep_in(f):
    P = Pose()
    E = Pose()
    sleep_base(E, 0)
    stretch = curve(f, [(0, 0), (34, 1), (58, 1), (84, 0)])
    yawn = curve(f, [(0, 0), (16, 0.3), (36, 1), (58, 1), (76, 0)])
    settle = curve(f, [(0, 0), (60, 0), (120, 1)])
    P.body = [lerp(0, E.body[0], settle), lerp(-5 * stretch, E.body[1], settle), lerp(0, E.body[2], settle),
              lerp(1 - 0.02 * stretch, E.body[3], settle), lerp(1 + 0.05 * stretch, E.body[4], settle)]
    P.head = [lerp(0, E.head[0], settle), lerp(-8 * yawn, E.head[1], settle), lerp(-7 * yawn, E.head[2], settle), 1, 1]
    for side, sg in (("L", 1), ("R", -1)):
        fk = [sg * (105 * stretch), sg * 18 * stretch, sg * 10 * stretch + 6 * osc(f, 30) * stretch]
        P.armFK[side] = [lerp(fk[k], E.armFK[side][k], settle) for k in range(3)]
        P.leg[side] = [0, 0, 0]
    squeeze = yawn
    lidT = curve(f, [(0, 0), (16, 0.3), (34, 0.9), (60, 0.85), (76, 0.5), (96, 0.75), (104, 0.45), (120, 1.0)])
    P.lidT = [lidT, lidT]
    P.lidB = [0.35 * squeeze + 0.12 * settle] * 2
    P.eye_sy = 1 - 0.06 * settle
    P.look = [0, 4 * settle]
    P.brow["L"] = [0, -6 * yawn + 3 * settle, -3 * settle]
    P.brow["R"] = [0, -6 * yawn + 3 * settle, 3 * settle]
    P.mouth = [lerp(0.45 + 0.85 * yawn, E.mouth[0], settle), lerp(0.55 - 0.45 * yawn, E.mouth[1], settle),
               lerp(0.95 - 0.15 * yawn, E.mouth[2], settle), 0, 0]
    for i in range(NT):
        P.tail[i] = lerp(-5 * stretch * (i / NT) + 4 * osc(f, 60, -0.5 * i) * (1 - settle), E.tail[i], settle)
    P.bubble = E.bubble * curve(f, [(0, 0), (104, 0), (120, 1)])
    return P


# ---------------------------------------------------------------- working
# standing desk: laptop lid top at y~777, hands rest on the keyboard behind it (fingers hidden by the lid),
# forearms roughly level, elbows out.  Typing = small alternating key strikes + hopping between keys.
TYPE_L = [0, 10, 19, 31, 40, 52, 61, 70, 84, 93, 105, 114, 126, 134, 204, 213, 224, 232]
TYPE_R = [5, 15, 25, 36, 46, 57, 66, 78, 88, 99, 110, 120, 130, 208, 218, 228, 237]
KEYX_L = [0, -14, 6, -6, 12, -18, -2, 8, -10, 4, -16, 10, -4, 2, -8, 6, -12, 0]
KEYX_R = [0, 12, -6, 16, 4, -10, 8, 18, -4, 10, 0, 14, -8, 6, 12, -2, 8]
KEYY_L = [0, -3, 2, -2, 3, -4, 0, 2, -3, 1, -2, 3, 0, -1, 2, -2, 1, 0]
KEYY_R = [0, 2, -3, 1, -2, 3, -1, 2, 0, -3, 2, 1, -2, 0, 3, -1, 1]
WRIST = {"L": (450, 744), "R": (670, 744)}
HANDA = {"L": 97, "R": 83}


def _key_track(f, taps, vals):
    keys = [(t0 - 4, v) for t0, v in zip(taps, vals)]
    keys = [(keys[-1][0] - 240, keys[-1][1])] + keys + [(keys[0][0] + 240, keys[0][1])]
    return curve(f % 240, keys)


def work_base(P, f, k=1.0):
    """typing pose; k blends from rest (0) to full (1)."""
    on = k >= 1
    pause = curve(f, [(0, 0), (138, 0), (146, 1), (196, 1), (204, 0), (240, 0)]) if on else 0
    enter = pulse(f, 140, 8, 6) if on else 0
    slam = pulse(f, 154, 2, 8) if on else 0
    for side, taps, kx, ky, sg in (("L", TYPE_L, KEYX_L, KEYY_L, -1), ("R", TYPE_R, KEYX_R, KEYY_R, 1)):
        tp = sum(pulse(f, t0, 2, 5, 240) for t0 in taps) if on else 0        # strike
        pre = sum(pulse(f, t0 - 4, 3, 1, 240) for t0 in taps) if on else 0  # little lift before it
        hx = _key_track(f, taps, kx) if on else 0
        hy = _key_track(f, taps, ky) if on else 0
        wx, wy = WRIST[side]
        wx += hx * (1 - pause)
        wy += hy * (1 - pause) + 7 * tp - 4 * pre - 4 * pause
        if side == "R":
            wy += -30 * enter + 14 * slam
            wx += 10 * enter
        P.armIK[side] = ((wx, wy), HANDA[side] + sg * 7 * tp - sg * 4 * pre - sg * 12 * enter, k)
    return pause, enter, slam


def work_face(P, f, k, pause, enter, slam):
    P.head = [0, 11 * k + 1.2 * osc(f, 60) * (1 - pause), 2.5 * k * osc(f, 240) + 3 * pause * osc(f, 100), 1, 1]
    scan = ((f % 60) / 60.0)
    lx = -8 + 16 * smooth(scan * 1.15) if (f % 60) < 52 else lerp(8, -8, (f % 60 - 52) / 8)
    lx = lerp(lx, 7 * osc(f, 90), pause)
    P.look = [lx * k, 7 * k - 4 * pause]
    P.lidT = [0.28 * k] * 2
    b = max(blink(f, 95), blink(f, 185)) if k >= 1 else 0
    P.lidT = [max(P.lidT[0], b)] * 2
    P.brow["L"] = [0, 3 * k - 5 * pause, 8 * k - 6 * pause]
    P.brow["R"] = [0, 3 * k - 2 * pause, -8 * k + 2 * pause]
    happy_ = curve(f, [(0, 0), (154, 0), (158, 1), (178, 1), (190, 0), (240, 0)]) if k >= 1 else 0
    mumble = pause * (0.12 + 0.08 * max(0, osc(f, 12)))
    P.mouth = [lerp(0.45, 0.06, k) + mumble + 0.3 * happy_, lerp(0.6, 0.05, k) + 0.7 * happy_, lerp(0.95, 0.88, k), 0, 0]
    P.lidB = [0.3 * happy_] * 2


def working(f):
    P = Pose()
    pause, enter, slam = work_base(P, f)
    work_face(P, f, 1, pause, enter, slam)
    P.body = [2 * osc(f, 240), 4 + 0.8 * osc(f, 120) - 2 * enter + 2 * slam, 0.8 * osc(f, 240), 1, 1 + 0.008 * osc(f, 120)]
    P.leg["R"] = [0, 0, -9 * pulse(f, 20, 7, 12, 60) * (1 - pause)]
    P.leg["L"] = [0, 0, 6 * pause * max(0.0, osc(f, 50))]
    tail_wave(P, f, 120, 7, 0.55)
    P.tail[-1] += 25 * pulse(f, 152, 4, 14)
    P.desk, P.lap = 1.0, 1.0
    P.lap_rot = 1.2 * slam * osc(f, 6)
    P.logo = 1 + 0.06 * osc(f, 60) + 0.1 * slam
    P.glow = 0.22 + 0.04 * osc(f, 17) + 0.03 * osc(f, 7) + 0.1 * slam
    sw = curve(f, [(0, 0), (150, 0), (162, 1), (200, 1), (212, 0), (240, 0)])
    P.sweat = [30 * curve(f, [(0, 0), (162, 0), (205, 1), (240, 1)]), sw * 0.9]
    return P


def work_in(f):
    P = Pose()
    k = curve(f, [(0, 0), (14, 0), (46, 1), (60, 1)])
    work_base(P, 0, 1)
    ik = P.armIK
    P.armIK = {s: (ik[s][0], ik[s][1], k) for s in "LR"}
    work_face(P, 0, k, 0, 0, 0)
    P.body = [0, 4 * k, 0, 1, 1]
    P.desk = curve(f, [(0, 0), (14, 1.06, "o"), (22, 1.0), (60, 1.0)])
    P.lap = curve(f, [(0, 0), (8, 0), (22, 1.1, "o"), (30, 1.0), (60, 1.0)])
    P.logo = 1 + 0.06 * osc(0, 60)
    P.glow = curve(f, [(0, 0), (22, 0), (34, 0.3), (46, 0.22 + 0.04 * osc(0, 17) + 0.03 * osc(0, 7)), (60, 0.22 + 0.04 * osc(0, 17) + 0.03 * osc(0, 7))])
    W0 = working(0)
    for i in range(NT):
        P.tail[i] = W0.tail[i] * k
    P.leg["R"] = [0, 0, 0]
    # match working frame 0 exactly at the end
    if f >= 60:
        return W0
    return P


# ---------------------------------------------------------------- sad
def sad_base(P, f, k=1.0):
    br = osc(f, 240)
    P.body = [-2 * k, (10 - 1.5 * br) * k, -1.5 * k, 1 + 0.01 * k, 1 - (0.035 - 0.01 * br) * k]
    P.head = [-6 * k, (26 + 2 * br) * k, -7 * k, 1, 1]
    P.look = [-3 * k, 8 * k]
    P.lidT = [0.42 * k] * 2
    P.lidB = [0.1 * k] * 2
    P.brow["L"] = [0, -3 * k, -13 * k]
    P.brow["R"] = [0, -3 * k, 13 * k]
    P.mouth = [lerp(0.45, 0.12, k), lerp(0.6, -1.0, k), lerp(0.95, 0.82, k), 0, 2 * k]
    P.blush = 1 - 0.2 * k
    for side, sg in (("L", -1), ("R", 1)):
        P.armIK[side] = ((560 + sg * 46 + 4 * osc(f, 60, 0 if side == "L" else 2), 742 + 3 * osc(f, 80)),
                         30 if side == "L" else 150, k)
        P.leg[side] = [-sg * 5 * k, 0, sg * 12 * k]
    tail_wave(P, f, 240, 2.5 * k, 0.4, [v * 1.6 * k for v in TAIL_DROOP])
    return br


def sad_in(f):
    P = Pose()
    k = curve(f, [(0, 0), (50, 1), (60, 1)])
    sad_base(P, 0, k)
    if f >= 60:
        return sad(0)
    return P


TEARS = {"L": [20, 140], "R": [80, 200]}


def sad(f):
    P = Pose()
    sad_base(P, f)
    sn = pulse(f, 60, 4, 12) + pulse(f, 170, 4, 12)
    P.body[1] -= 6 * sn
    P.head[2] -= 3 * sn
    P.head[1] -= 4 * sn
    P.mouth[0] += 0.3 * sn + 0.03 * osc(f, 9)
    P.mouth[1] += 0.08 * osc(f, 13)
    P.brow["L"][1] -= 3 * sn
    P.brow["R"][1] -= 3 * sn
    b = max(blink(f, 30), blink(f, 210))
    P.lidT = [max(0.42, b)] * 2
    for side in "LR":
        dy, s = 0.0, 0.0
        for t0 in TEARS[side]:
            q = f - t0
            if 0 <= q <= 90:
                dy = 70 * (q / 90) ** 1.6
                s = smooth(q / 10) * (1 - smooth((q - 75) / 15))
        P.tear[side] = [dy, s]
    # wipe the left cheek
    wipe = curve(f, [(0, 0), (96, 0), (112, 1), (148, 1), (162, 0), (240, 0)])
    if wipe > 0:
        MT = torso_M(P)
        MH = head_M(P, MT)
        cheek = ap(MH, (408 + 14 * osc(f, 18), 452))
        P.armIK2["L"] = ((cheek[0], cheek[1]), -70, wipe, "up")
        P.lidT[0] = max(P.lidT[0], 0.75 * wipe)
    P.leg["R"][2] += 10 * pulse(f, 200, 8, 14)
    P.tail[-1] += 6 * pulse(f, 120, 5, 12)
    P.tail[-2] += 4 * pulse(f, 122, 5, 12)
    return P


# =====================================================================================  assemble
anims = [
    make_anim("idle", 360, idle),
    make_anim("happy", 120, happy),
    make_anim("eating", 300, eating),
    make_anim("sleep_in", 120, sleep_in, "oneShot"),
    make_anim("sleeping", 360, sleeping),
    make_anim("work_in", 60, work_in, "oneShot"),
    make_anim("working", 240, working),
    make_anim("sad_in", 60, sad_in, "oneShot"),
    make_anim("sad", 240, sad),
]

STATES = [("Idle", "idle"), ("Happy", "happy"), ("Eating", "eating"), ("SleepIn", "sleep_in"), ("Sleeping", "sleeping"),
          ("WorkIn", "work_in"), ("Working", "working"), ("SadIn", "sad_in"), ("Sad", "sad")]
TRIGGERS = {"idle": ("Idle", {"Idle"}), "happy": ("Happy", {"Happy"}), "eating": ("Eating", {"Eating"}),
            "sleeping": ("SleepIn", {"SleepIn", "Sleeping"}), "working": ("WorkIn", {"WorkIn", "Working"}),
            "sad": ("SadIn", {"SadIn", "Sad"})}
BLEND_MS = 220
transitions = [{"from": "entry", "to": "Idle"}]
for name, _ in STATES:
    for inp, (target, skip) in TRIGGERS.items():
        if name not in skip:
            transitions.append({"from": name, "to": target, "condition": {"input": inp}, "durationMs": BLEND_MS})
for a_in, a_loop, ms in (("SleepIn", "Sleeping", 2000), ("WorkIn", "Working", 1000), ("SadIn", "Sad", 1000)):
    transitions.append({"from": a_in, "to": a_loop, "exitTimeMs": ms})

scene = {
    "artboard": {"name": "Gecko", "width": ART_W, "height": ART_H},
    "groups": groups,
    "bones": bones,
    "images": images,
    "animations": anims,
    "stateMachine": {
        "name": "Character",
        "inputs": [{"name": n, "type": "trigger"} for n in TRIGGERS],
        "states": [{"name": n, "animation": a} for n, a in STATES],
        "transitions": transitions,
    },
}
with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(scene, fh, separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB;", len(transitions), "transitions")
