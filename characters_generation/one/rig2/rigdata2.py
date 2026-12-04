"""Extra rig landmarks for the per-stage action rigs (original 1254x1254 image px).

On top of rig/rigdata.py (torso / head / tail / eyes, shared with the evolution rig) every stage gets
  arms[side]  : shoulder S, elbow E, hand tip H, radii (upper, fore)  -> 2-bone arm mesh (own layer, in front)
  arm_zone    : polygon roughly enclosing the arm; line-art regions mostly inside it become the arm layer
  pad_zone    : polygon around the shoulder armour; those regions become a pad layer drawn OVER the arm
                (the body keeps its own copy underneath, so nothing opens up when the pad shifts a little)
  behind      : polygon of hidden torso behind the arm that gets inpainted on the body (stage 1 only)
  legs[side]  : hip, knee, ankle -> thigh/shin bones inside the body mesh (feet stay planted)
side "L" = image left.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "rig"))
from rigdata import STAGES, ART_W, ART_H, GROUND, X0, H5, HEIGHT_FRAC, BITMAP_HEADROOM  # noqa: E402,F401


def mx(c, pts):
    return [(2 * c - x, y) for x, y in pts]


def mp(c, p):
    return (2 * c - p[0], p[1])


RIG2 = {}

# ---------------------------------------------------------------- stage 1 (chibi: the arm IS the round pad + paw)
c = 505
RIG2[1] = dict(
    arms={"L": dict(S=(292, 712), E=(280, 800), H=(288, 895), r=(66, 54))},
    arm_zone={"L": [(196, 672), (300, 660), (352, 690), (360, 760), (352, 905), (230, 915), (196, 840)]},
    pad_zone={},
    behind={"L": [(318, 700), (360, 690), (380, 760), (376, 905), (340, 905), (326, 800)]},
    legs={"L": dict(hip=(355, 960), knee=(352, 1030), ankle=(350, 1092)),
          "R": dict(hip=(650, 960), knee=(655, 1030), ankle=(658, 1092))},
)
# ---------------------------------------------------------------- stage 2
c = 557
RIG2[2] = dict(
    arms={"L": dict(S=(398, 494), E=(328, 640), H=(300, 870), r=(40, 46))},
    arm_zone={"L": [(232, 590), (330, 528), (446, 538), (452, 590), (410, 650), (385, 770), (385, 905), (228, 905)]},
    pad_zone={"L": [(328, 388), (462, 388), (480, 470), (458, 566), (328, 566)]},
    behind={},
    legs={"L": dict(hip=(450, 800), knee=(440, 950), ankle=(432, 1085)),
          "R": dict(hip=(660, 800), knee=(672, 950), ankle=(680, 1085))},
)
# ---------------------------------------------------------------- stage 3
c = 570
RIG2[3] = dict(
    arms={"L": dict(S=(380, 424), E=(302, 625), H=(282, 865), r=(44, 52))},
    arm_zone={"L": [(215, 540), (300, 450), (420, 440), (440, 500), (400, 600), (375, 720), (375, 890), (205, 890)]},
    pad_zone={"L": [(282, 280), (470, 290), (478, 420), (470, 510), (282, 510)]},
    behind={},
    legs={"L": dict(hip=(455, 800), knee=(425, 960), ankle=(412, 1095)),
          "R": dict(hip=(675, 800), knee=(700, 960), ankle=(705, 1095))},
)
# ---------------------------------------------------------------- stage 4
c = 540
RIG2[4] = dict(
    arms={"L": dict(S=(368, 452), E=(292, 640), H=(268, 850), r=(40, 50))},
    arm_zone={"L": [(200, 580), (290, 480), (400, 470), (420, 530), (385, 620), (360, 720), (360, 880), (195, 880)]},
    pad_zone={"L": [(280, 340), (445, 340), (450, 430), (440, 515), (280, 515)]},
    behind={},
    legs={"L": dict(hip=(435, 800), knee=(412, 950), ankle=(402, 1085)),
          "R": dict(hip=(650, 800), knee=(665, 950), ankle=(672, 1085))},
)
# ---------------------------------------------------------------- stage 5
c = 500
RIG2[5] = dict(
    arms={"L": dict(S=(310, 424), E=(218, 625), H=(192, 868), r=(54, 62))},
    arm_zone={"L": [(110, 560), (200, 460), (350, 460), (370, 520), (300, 620), (275, 740), (280, 900), (105, 900)]},
    pad_zone={"L": [(205, 268), (410, 268), (420, 400), (405, 500), (205, 500)]},
    behind={},
    legs={"L": dict(hip=(365, 800), knee=(342, 960), ankle=(332, 1095)),
          "R": dict(hip=(640, 800), knee=(655, 960), ankle=(660, 1095))},
)

CENTER = {1: 505, 2: 557, 3: 570, 4: 540, 5: 500}
for k, R in RIG2.items():
    c = CENTER[k]
    a = R["arms"]["L"]
    R["arms"]["R"] = dict(S=mp(c, a["S"]), E=mp(c, a["E"]), H=mp(c, a["H"]), r=a["r"])
    for key in ("arm_zone", "pad_zone", "behind"):
        if "L" in R[key]:
            R[key]["R"] = mx(c, R[key]["L"])

OUTLINE_LUM = 46      # line-art threshold (luminance)
OUTLINE_R = 9         # outline thickness shared by neighbouring layers (orig px)
