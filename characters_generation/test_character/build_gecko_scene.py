import json, math, sys

OUT = sys.argv[1]
PARTS = r"E:\FYP Plan\characters_generation\test_character\parts"
S = 0.45
IMG = 1254
CX = CY = 627
FEET_PY = 1215
COLS, ROWS = 1, 2
CELL_W, CELL_H = IMG / COLS, IMG / ROWS
HEAD_ROWS = 1
FPS = 60
SKIN = "#97C93A"
CREAM = "#FDEEB2"
INK = "#3a2010"


def R(px, py):
    """image px -> root (feet) space"""
    return ((px - CX) * S, (py - FEET_PY) * S)


def W(py):
    return max(0.0, (HEAD_ROWS - py / CELL_H) / HEAD_ROWS)


# ---------------------------------------------------------------- scene objects
groups, images, shapes = [], [], []

groups.append({"id": "root", "x": 270, "y": 560})
groups.append({"id": "headG", "parent": "root", "x": 0, "y": 0})
groups.append({"id": "tailRoot", "parent": "root", "x": R(750, 1000)[0], "y": R(750, 1000)[1]})
# tail image first -> behind the body
images.append({"id": "tail", "pngPath": PARTS + r"\tail.png", "parent": "tailRoot",
               "x": (957.5 - 750) * S, "y": (792.5 - 1000) * S, "scale": S})
images.append({"id": "base", "pngPath": PARTS + r"\base.png", "parent": "root",
               "x": 0, "y": (CY - FEET_PY) * S, "scale": S,
               "mesh": {"columns": COLS, "rows": ROWS}})

# overlays are IMAGES (Rive draws images above shapes), listed after the body image
def ov(i, parent, x, y, png):
    images.append({"id": i, "pngPath": PARTS + "\\" + png, "parent": parent, "x": x, "y": y, "scale": S})


LID_W, LID_H = 80, 82
EYES = {"lidL": R(408, 171), "lidR": R(730, 180)}
for lid, (ex, ey) in EYES.items():
    groups.append({"id": lid, "parent": "headG", "x": ex, "y": ey})
    ov(lid + "_img", lid, 0, LID_H / 2, "lid.png")

groups.append({"id": "mouthG", "parent": "root", "x": 0, "y": 0})
for kind in ("smile", "frown", "flat"):
    ov("cov_" + kind, "mouthG", R(567, 0)[0], R(0, 420.5)[1], "cov_%s.png" % kind)

groups.append({"id": "tearG", "parent": "headG", "x": 0, "y": 0})
TEARS = {"tearL": R(385, 340), "tearR": R(752, 345)}
for tid, (tx, ty) in TEARS.items():
    groups.append({"id": tid, "parent": "tearG", "x": tx, "y": ty, "scaleX": 0, "scaleY": 0})
    ov(tid + "_i", tid, 0, 0, "tear.png")

LAP = R(560, 826)
groups.append({"id": "laptop", "parent": "root", "x": LAP[0], "y": LAP[1], "scaleX": 0, "scaleY": 0})
ov("lap_img", "laptop", 0, 5, "laptop.png")
ov("lap_logo", "laptop", 0, -2, "logo.png")

FOOD_LOW = R(570, 700)
FOOD_MOUTH = R(567, 445)
groups.append({"id": "food", "parent": "root", "x": FOOD_LOW[0], "y": FOOD_LOW[1], "scaleX": 0, "scaleY": 0})
ov("apple_img", "food", 0, -4.5, "apple.png")

# Z's
ZPTS = [{"x": -10, "y": -10}, {"x": 10, "y": -10}, {"x": 10, "y": -6}, {"x": -4, "y": 6}, {"x": 10, "y": 6},
        {"x": 10, "y": 10}, {"x": -10, "y": 10}, {"x": -10, "y": 6}, {"x": 4, "y": -6}, {"x": -10, "y": -6}]
ZBASE = R(850, 170)
ZS = {"z1": (0, 0.9, 0), "z2": (100, 1.25, 12), "z3": (200, 1.6, 26)}
for zid, (start, k, ox) in ZS.items():
    groups.append({"id": zid, "parent": "root", "x": ZBASE[0] + ox, "y": ZBASE[1], "scaleX": 0, "scaleY": 0})
    shapes.append({"id": zid + "_s", "type": "polygon", "parent": zid, "x": 0, "y": 0, "points": ZPTS,
                   "fill": {"color": "#6f9be8"}, "stroke": {"color": "#3d63b8", "thickness": 1.6}})

# ---------------------------------------------------------------- animation helpers
VERTS = [(r, c) for r in range(HEAD_ROWS) for c in range(COLS + 1)]


def vx(c):
    return -CX + c * CELL_W


def vy(r):
    return -CY + r * CELL_H


# every animatable (target, property) with its default value
DEFAULTS = {}
DEFAULTS[("root", "y")] = 560
DEFAULTS[("root", "scaleX")] = 1
DEFAULTS[("root", "scaleY")] = 1
DEFAULTS[("tailRoot", "rotation")] = 0
for lid, (ex, ey) in EYES.items():
    DEFAULTS[(lid, "scaleY")] = 0
for (r, c) in VERTS:
    DEFAULTS[("base#v%d_%d" % (r, c), "x")] = vx(c)
    DEFAULTS[("base#v%d_%d" % (r, c), "y")] = vy(r)
DEFAULTS[("headG", "x")] = 0
DEFAULTS[("headG", "y")] = 0
DEFAULTS[("mouthG", "x")] = 0
DEFAULTS[("mouthG", "y")] = 0
for sid in ("cov_smile", "cov_frown", "cov_flat"):
    DEFAULTS[(sid, "scaleX")] = 0
for tid, (tx, ty) in TEARS.items():
    DEFAULTS[(tid, "y")] = ty
    DEFAULTS[(tid, "scaleX")] = 0
    DEFAULTS[(tid, "scaleY")] = 0
DEFAULTS[("laptop", "y")] = LAP[1]
DEFAULTS[("laptop", "scaleX")] = 0
DEFAULTS[("laptop", "scaleY")] = 0
DEFAULTS[("lap_logo", "scaleX")] = S
DEFAULTS[("lap_logo", "scaleY")] = S
DEFAULTS[("food", "x")] = FOOD_LOW[0]
DEFAULTS[("food", "y")] = FOOD_LOW[1]
DEFAULTS[("food", "scaleX")] = 0
DEFAULTS[("food", "scaleY")] = 0
for zid in ZS:
    DEFAULTS[(zid, "x")] = ZBASE[0] + ZS[zid][2]
    DEFAULTS[(zid, "y")] = ZBASE[1]
    DEFAULTS[(zid, "scaleX")] = 0
    DEFAULTS[(zid, "scaleY")] = 0


def kf(frame, value, easing="ease-in-out"):
    return {"frame": frame, "value": round(value, 2), "easing": easing}


class Anim:
    def __init__(self, name, duration, loop="loop"):
        self.name, self.duration, self.loop = name, duration, loop
        self.tracks = {}

    def set(self, target, prop, keys):
        self.tracks[(target, prop)] = keys

    def head(self, keys, ease="ease-in-out"):
        """keys: [(frame, dx_px, dy_px)] — shears the head mesh and moves everything attached to it."""
        for (r, c) in VERTS:
            w = W(r * CELL_H)
            self.set("base#v%d_%d" % (r, c), "x", [kf(f, vx(c) + dx * w, ease) for f, dx, dy in keys])
            self.set("base#v%d_%d" % (r, c), "y", [kf(f, vy(r) + dy * w, ease) for f, dx, dy in keys])
        w = 0.55
        self.set("headG", "x", [kf(f, dx * w * S, ease) for f, dx, dy in keys])
        self.set("headG", "y", [kf(f, dy * w * S, ease) for f, dx, dy in keys])
        w = 0.33
        self.set("mouthG", "x", [kf(f, dx * w * S, ease) for f, dx, dy in keys])
        self.set("mouthG", "y", [kf(f, dy * w * S, ease) for f, dx, dy in keys])

    def build(self):
        tracks = []
        for key, keys in self.tracks.items():
            keys = sorted(keys, key=lambda k: k["frame"])
            if keys[0]["frame"] != 0:
                keys.insert(0, kf(0, keys[0]["value"], "linear"))
            if keys[-1]["frame"] != self.duration:
                keys.append(kf(self.duration, keys[-1]["value"], "linear"))
            tracks.append({"target": key[0], "property": key[1], "keyframes": keys})
        return {"name": self.name, "fps": FPS, "duration": self.duration, "loop": self.loop, "tracks": tracks}


def blink(a, at, rest=0.0, closed=1.0):
    a.set("lidL", "scaleY", [kf(0, rest, "linear"), kf(at - 4, rest, "linear"), kf(at, closed, "linear"), kf(at + 6, rest, "linear")])
    a.set("lidR", "scaleY", [kf(0, rest, "linear"), kf(at - 4, rest, "linear"), kf(at, closed, "linear"), kf(at + 6, rest, "linear")])


def lids(a, keys):
    for lid in EYES:
        a.set(lid, "scaleY", keys)


def mouth_cover(a, kind, keys):
    """kind: 'mSmile'|'mFrown'|'mFlat'; keys [(frame, 0/1, easing)] — also toggles covG/covC."""
    for sid in (kind,):
        a.set(sid, "scaleX", [kf(f, v * S, e) for f, v, e in keys])


anims = []

reset = Anim("reset", 6, "oneShot")
for key, d in DEFAULTS.items():
    reset.tracks[key] = [{"frame": 0, "value": round(d, 2)}]
RESET_JSON = {"name": "reset", "fps": FPS, "duration": 6, "loop": "oneShot",
              "tracks": [{"target": k[0], "property": k[1], "keyframes": v} for k, v in reset.tracks.items()]}

# ---- idle
a = Anim("idle", 240)
a.head([(0, 0, 0), (60, 16, -6), (120, 0, 0), (180, -16, -6), (240, 0, 0)])
a.set("root", "scaleY", [kf(0, 1), kf(120, 1.012), kf(240, 1)])
a.set("root", "scaleX", [kf(0, 1), kf(120, 0.994), kf(240, 1)])
a.set("tailRoot", "rotation", [kf(0, -5), kf(120, 6), kf(240, -5)])
blink(a, 170)
anims.append(a)

# ---- happy
a = Anim("happy", 120)
a.set("root", "y", [kf(0, 560, "ease-out"), kf(18, 524, "ease-in"), kf(36, 560, "linear"), kf(60, 560, "ease-out"),
                    kf(78, 524, "ease-in"), kf(96, 560, "linear"), kf(120, 560)])
a.set("root", "scaleY", [kf(0, .96, "ease-out"), kf(18, 1.05, "ease-in"), kf(36, .94, "ease-out"), kf(48, 1, "linear"),
                         kf(60, .96, "ease-out"), kf(78, 1.05, "ease-in"), kf(96, .94, "ease-out"), kf(108, 1, "linear"), kf(120, .96)])
a.set("root", "scaleX", [kf(0, 1.03, "ease-out"), kf(18, .97, "ease-in"), kf(36, 1.04, "ease-out"), kf(48, 1, "linear"),
                         kf(60, 1.03, "ease-out"), kf(78, .97, "ease-in"), kf(96, 1.04, "ease-out"), kf(108, 1, "linear"), kf(120, 1.03)])
a.set("tailRoot", "rotation", [kf(i * 15, -12 if i % 2 == 0 else 14) for i in range(9)])
a.head([(0, 0, 0), (18, 22, -30), (36, 0, 20), (60, 0, 0), (78, -22, -30), (96, 0, 20), (120, 0, 0)])
anims.append(a)

# ---- eating
a = Anim("eating", 240)
mouth_x, mouth_y = FOOD_MOUTH
fx = [kf(0, FOOD_LOW[0], "linear")]
a.set("food", "x", [kf(0, FOOD_LOW[0], "linear"), kf(30, FOOD_LOW[0], "ease-in-out"), kf(70, mouth_x, "linear"), kf(240, mouth_x, "linear")])
a.set("food", "y", [kf(0, FOOD_LOW[1], "linear"), kf(30, FOOD_LOW[1], "ease-in-out"), kf(70, mouth_y, "linear"), kf(240, mouth_y, "linear")])
sc = [(0, 0, "ease-out-back"), (14, 1.6, "linear"), (70, 1.6, "ease-out"), (80, 1.12, "linear"), (100, 1.12, "ease-out"),
      (108, .72, "linear"), (128, .72, "ease-out"), (136, .35, "linear"), (156, .35, "ease-out"), (162, 0, "linear"), (240, 0, "linear")]
a.set("food", "scaleX", [kf(f, v, e) for f, v, e in sc])
a.set("food", "scaleY", [kf(f, v, e) for f, v, e in sc])
chew = [(0, 0, "hold")]
head_k = [(0, 0, 0), (60, 0, -14)]
for t in range(70, 130, 20):
    chew += [(t, 1, "hold"), (t + 10, 0, "hold")]
    head_k += [(t, 0, 22), (t + 10, 0, 0)]
chew += [(130, 1, "hold"), (140, 0, "hold")]
head_k += [(130, 0, 22), (140, 0, 0), (240, 0, 0)]
mouth_cover(a, "cov_smile", chew)
a.head(head_k, "ease-in-out")
a.set("tailRoot", "rotation", [kf(0, -4), kf(60, 4), kf(120, -4), kf(180, 4), kf(240, -4)])
blink(a, 205)
anims.append(a)

# ---- sleeping (intro + loop)
SLEEP_HEAD = (80, 64)
a = Anim("sleep_in", 45, "oneShot")
a.head([(0, 0, 0), (45, SLEEP_HEAD[0], SLEEP_HEAD[1])])
lids(a, [kf(0, 0, "ease-in"), kf(30, 1, "linear"), kf(45, 1, "linear")])
mouth_cover(a, "cov_smile", [(0, 0, "hold"), (20, 1, "hold"), (45, 1, "hold")])
a.set("tailRoot", "rotation", [kf(0, -5), kf(45, 2)])
a.set("root", "scaleY", [kf(0, 1), kf(45, 1.01)])
anims.append(a)

a = Anim("sleeping", 360)
a.head([(0, 80, 64), (180, 76, 72), (360, 80, 64)])
lids(a, [kf(0, 1, "linear"), kf(360, 1, "linear")])
mouth_cover(a, "cov_smile", [(0, 1, "hold"), (360, 1, "hold")])
a.set("root", "scaleY", [kf(0, 1.01), kf(180, 1.03), kf(360, 1.01)])
a.set("root", "scaleX", [kf(0, .998), kf(180, .99), kf(360, .998)])
a.set("tailRoot", "rotation", [kf(0, 2), kf(180, 5), kf(360, 2)])
for zid, (start, k, ox) in ZS.items():
    x0, y0 = ZBASE[0] + ox, ZBASE[1]
    s = start
    a.set(zid, "scaleX", [kf(s, 0, "ease-out"), kf(s + 30, k, "linear"), kf(s + 120, k, "ease-in"), kf(s + 150, 0, "linear")])
    a.set(zid, "scaleY", [kf(s, 0, "ease-out"), kf(s + 30, k, "linear"), kf(s + 120, k, "ease-in"), kf(s + 150, 0, "linear")])
    a.set(zid, "x", [kf(s, x0, "linear"), kf(s + 150, x0 + 32, "linear")])
    a.set(zid, "y", [kf(s, y0, "linear"), kf(s + 150, y0 - 58, "linear")])
anims.append(a)

# ---- working (intro + loop)
WORK_HEAD = (0, 50)
a = Anim("work_in", 45, "oneShot")
a.head([(0, 0, 0), (45, WORK_HEAD[0], WORK_HEAD[1])])
lids(a, [kf(0, 0, "ease-out"), kf(45, .25, "linear")])
mouth_cover(a, "cov_flat", [(0, 0, "hold"), (20, 1, "hold"), (45, 1, "hold")])
a.set("laptop", "scaleX", [kf(0, 0, "ease-out-back"), kf(30, 1.25, "linear"), kf(45, 1.25, "linear")])
a.set("laptop", "scaleY", [kf(0, 0, "ease-out-back"), kf(30, 1.25, "linear"), kf(45, 1.25, "linear")])
anims.append(a)

a = Anim("working", 240)
a.head([(0, 0, 50), (40, 10, 56), (80, -8, 50), (120, 8, 56), (160, -10, 50), (200, 0, 56), (240, 0, 50)])
lids(a, [kf(0, .25, "linear"), kf(116, .25, "linear"), kf(120, 1, "linear"), kf(126, .25, "linear"), kf(240, .25, "linear")])
mouth_cover(a, "cov_flat", [(0, 1, "hold"), (240, 1, "hold")])
a.set("laptop", "scaleX", [kf(0, 1, "linear"), kf(240, 1, "linear")])
a.set("laptop", "scaleY", [kf(0, 1, "linear"), kf(240, 1, "linear")])
a.set("laptop", "y", [kf(i * 12, LAP[1] + (-1.6 if i % 2 else 0), "linear") for i in range(21)])
a.set("lap_logo", "scaleX", [kf(i * 30, S if i % 2 == 0 else S * 1.35) for i in range(9)])
a.set("lap_logo", "scaleY", [kf(i * 30, S if i % 2 == 0 else S * 1.35) for i in range(9)])
a.set("tailRoot", "rotation", [kf(0, 3), kf(60, -3), kf(120, 3), kf(180, -3), kf(240, 3)])
a.set("root", "scaleY", [kf(0, 1), kf(120, 1.008), kf(240, 1)])
anims.append(a)

# ---- sad (intro + loop)
SAD_HEAD = (-36, 70)
a = Anim("sad_in", 45, "oneShot")
a.head([(0, 0, 0), (45, SAD_HEAD[0], SAD_HEAD[1])])
lids(a, [kf(0, 0, "ease-out"), kf(45, .4, "linear")])
mouth_cover(a, "cov_frown", [(0, 0, "hold"), (15, 1, "hold"), (45, 1, "hold")])
a.set("tailRoot", "rotation", [kf(0, -5), kf(45, 20)])
a.set("root", "scaleY", [kf(0, 1), kf(45, .985)])
a.set("root", "y", [kf(0, 560), kf(45, 564)])
anims.append(a)

a = Anim("sad", 240)
a.head([(0, -36, 70), (120, -36, 78), (240, -36, 70)])
lids(a, [kf(0, .4, "linear"), kf(150, .4, "linear"), kf(156, 1, "linear"), kf(162, .4, "linear"), kf(240, .4, "linear")])
mouth_cover(a, "cov_frown", [(0, 1, "hold"), (240, 1, "hold")])
a.set("tailRoot", "rotation", [kf(0, 20), kf(120, 24), kf(240, 20)])
a.set("root", "y", [kf(0, 564, "linear"), kf(240, 564, "linear")])
a.set("root", "scaleY", [kf(0, .985), kf(120, .975), kf(240, .985)])
for tid, cycles in (("tearL", [(0, 85), (120, 205)]), ("tearR", [(50, 135), (170, 230)])):
    ty = TEARS[tid][1]
    sx, yk = [], []
    for s, e in cycles:
        sx += [kf(s, 0, "ease-out"), kf(s + 10, 1, "linear"), kf(e - 15, 1, "ease-in"), kf(e, 0, "linear")]
        yk += [kf(s, ty, "linear"), kf(e, ty + 42, "linear")]
    a.set(tid, "scaleX", sx)
    a.set(tid, "scaleY", sx)
    a.set(tid, "y", yk)
anims.append(a)

# ---------------------------------------------------------------- state machine
STATES = [
    ("Idle", "idle"), ("Happy", "happy"), ("Eating", "eating"),
    ("SleepIn", "sleep_in"), ("Sleeping", "sleeping"),
    ("WorkIn", "work_in"), ("Working", "working"),
    ("SadIn", "sad_in"), ("Sad", "sad"),
]
TRIGGERS = {  # input -> (state to reach, states it must not fire from)
    "idle": ("Idle", {"Idle"}),
    "happy": ("Happy", {"Happy"}),
    "eating": ("Eating", {"Eating"}),
    "sleeping": ("SleepIn", {"SleepIn", "Sleeping"}),
    "working": ("WorkIn", {"WorkIn", "Working"}),
    "sad": ("SadIn", {"SadIn", "Sad"}),
}
RESET_MS = 100
state_list = [("Reset_" + t, "reset") for t, _ in TRIGGERS.values()] + STATES
transitions = [{"from": "entry", "to": "Reset_Idle"}]
for t, _ in TRIGGERS.values():
    transitions.append({"from": "Reset_" + t, "to": t, "exitTimeMs": RESET_MS})
for name, _ in STATES:
    for inp, (target, skip) in TRIGGERS.items():
        if name in skip:
            continue
        transitions.append({"from": name, "to": "Reset_" + target, "condition": {"input": inp}})
for a_in, a_loop in (("SleepIn", "Sleeping"), ("WorkIn", "Working"), ("SadIn", "Sad")):
    transitions.append({"from": a_in, "to": a_loop, "exitTimeMs": 750})

scene = {
    "artboard": {"name": "Gecko", "width": 600, "height": 600},
    "groups": groups,
    "images": images,
    "shapes": shapes,
    "animations": [RESET_JSON] + [x.build() for x in anims],
    "stateMachine": {
        "name": "Character",
        "inputs": [{"name": n, "type": "trigger"} for n in TRIGGERS],
        "states": [{"name": n, "animation": an} for n, an in state_list],
        "transitions": transitions,
    },
}
def clean(o):
    if isinstance(o, float):
        o = round(o, 2)
        return int(o) if o == int(o) else o
    if isinstance(o, list):
        return [clean(x) for x in o]
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items() if not (k == "easing" and v == "linear")}
    return o


with open(OUT, "w", encoding="utf-8") as f:
    json.dump(clean(scene), f, separators=(",", ":"))
print("wrote", OUT, len(json.dumps(scene)) // 1024, "KB;", len(transitions), "transitions")
