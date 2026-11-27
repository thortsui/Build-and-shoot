"""霰彈槍 1 -- Shotgun: 870-style pump action, wood furniture, chunky low-poly toy style (see STYLE.md).

Built from the reference sheet Tools/Art/Refs/Gun_Shotgun_sheet.jpg (right side view). Outlines are
traced in sheet pixels and mapped with px(): 1246 px (butt pad -> muzzle) = 0.86 m, bore line at y=224 px.

Layout (x, metres; origin = grip point behind the trigger guard):
  butt pad -0.275 | wood stock with pistol-grip wrist | light-grey receiver -0.024..0.197 + ejection port
  | ribbed pump forend 0.276..0.426 over the tube magazine | mag clamp + cap 0.49..0.53 | barrel -> 0.585
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, trigger, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#c98a4b', 'accent': '#ffd166', 'metal': '#a6aab4'}  # light-grey receiver (sheet)

B = 0.035
S = 0.86 / 1246.0          # metres per sheet pixel
OX, OY = 470, 224 + B / S  # sheet pixel of the origin (bore pixel row 224 -> z = BORE_Z)


def px(x, y):
    return ((x - OX) * S, (OY - y) * S)


def pts(*xy):
    return [px(x, y) for x, y in xy]


BR = 24 * S                # barrel radius
MR = 23 * S                # tube magazine radius
MZ = px(0, 275)[1]         # tube magazine centre line
X_REC = px(755, 0)[0]      # receiver front
X_MUZ = px(1318, 0)[0]


def build(L):
    P = []

    # --- wood stock: comb, dipped wrist, pistol-grip swell, long belly to the toe ----------------------
    P.append(L.profile(pts((452, 226), (395, 285), (345, 252), (100, 274), (110, 468), (335, 380), (385, 400),
                           (440, 342), (462, 318)),
                       0.040, color='body', chamfer=0.004, name='stock'))
    # dark recoil pad (raked butt line)
    P.append(L.profile(pts((100, 274), (72, 278), (84, 470), (110, 468)),
                       0.044, color='grip', chamfer=0.003, name='buttpad'))

    # --- receiver (light grey): bevelled rear top, flat top flush with the barrel -------------------------
    P.append(L.profile(pts((440, 238), (508, 200), (755, 200), (755, 300), (612, 300), (600, 312), (470, 316),
                           (455, 312)),
                       0.037, color='metal', chamfer=0.004, name='receiver'))
    # right side (-Y): ejection port (dark frame) with the grey bolt inside
    P.append(L.box((116 * S, 0.003, 46 * S), center=(px(673, 0)[0], -0.0190, px(0, 232)[1]), color='dark',
                   chamfer=0.0, name='port'))
    P.append(L.box((100 * S, 0.003, 32 * S), center=(px(668, 0)[0], -0.0196, px(0, 232)[1]), color='metal',
                   chamfer=0.0, name='bolt'))
    P.append(L.box((12 * S, 0.003, 10 * S), center=(px(718, 0)[0], -0.0202, px(0, 236)[1]), color='dark',
                   chamfer=0.0, name='bolt_lug'))
    # trigger-plate pin, both sides
    P.append(L.tube(0.0032, 0.039, start=(px(475, 0)[0], -0.0195, px(0, 272)[1]), axis='Y', color='dark', sides=6,
                    name='pin'))

    # --- trigger plate + guard + trigger -------------------------------------------------------------
    P.append(L.profile(pts((462, 312), (612, 302), (600, 318), (575, 332), (470, 326)),
                       0.030, color='dark', chamfer=0.002, name='trigger_plate'))
    gx0, gx1 = px(466, 0)[0], px(578, 0)[0]
    P.append(trigger_guard(L, gx0, gx1, px(0, 318)[1], px(0, 372)[1], thick=0.0075, width=0.012,
                           round_front=0.016))
    P.append(trigger(L, px(500, 0)[0], px(0, 320)[1], length=0.024, width=0.007))

    # --- barrel + front sight blade -------------------------------------------------------------------
    P.append(L.tube(BR, X_MUZ - X_REC + 0.002, start=(X_REC - 0.002, 0, B), color='dark', sides=8, name='barrel'))
    P.append(bore_cap(L, X_MUZ + 0.0005, BR * 0.62))
    P.append(L.profile(pts((1222, 202), (1246, 202), (1244, 190), (1230, 188)), 0.005, color='dark', chamfer=0.0,
                       name='front_sight'))

    # --- tube magazine, barrel clamp, cap --------------------------------------------------------------
    P.append(L.tube(MR, px(1212, 0)[0] - X_REC + 0.002, start=(X_REC - 0.002, 0, MZ), color='dark', sides=8,
                    name='mag_tube'))
    P.append(L.profile(pts((1180, 228), (1208, 228), (1208, 300), (1180, 300)), 0.034, color='dark', chamfer=0.002,
                       name='mag_clamp'))
    P.append(L.tube(MR - 0.002, 18 * S, start=(px(1208, 0)[0], 0, MZ), radius2=MR - 0.0055, color='dark', sides=8,
                    name='mag_cap'))

    # --- ribbed pump forend (wood) ------------------------------------------------------------------------
    P.append(L.profile(pts((870, 246), (1088, 246), (1088, 318), (1076, 332), (882, 332), (870, 318)),
                       0.054, color='body', chamfer=0.004, name='forend'))
    n = 7
    for i in range(n):
        x = 902 + i * 25.5
        P.append(L.box((10 * S, 0.0555, 52 * S), center=(px(x, 0)[0], 0, px(0, 290)[1]), color='wood_dark',
                       chamfer=0.0, name='groove'))
    return P
