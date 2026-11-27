"""衝鋒槍 1 -- SMG: MP5 silhouette (collapsed retractable stock), chunky low-poly toy style (see STYLE.md).

Traced from the reference sheet Tools/Art/Refs/Gun_SMG_sheet.jpg (right side view). Outlines are written in
sheet pixels (crop of the right-side view: x0=40, y0=80 in the 2752-wide sheet) and mapped to metres by M():
the sheet length (butt 30 px .. muzzle 1278 px) is scaled to the STYLE.md length 0.56 m, the muzzle centre
line (y=178 px) is the bore L.BORE_Z, and the front of the pistol grip (x=528 px) is X=0.
The sheet's grip starts ~1.5 cm below the bore-0.035 level; the grip keeps the sheet shape and hangs from there.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import bore_cap  # noqa: E402  (shared anchor helper)

COLORS = {'body': '#58c8ff', 'accent': '#f5c518'}

B = 0.035
_S = 0.56 / 1248.0   # metres per sheet pixel
_OX, _BY = 528, 178  # grip-front x, bore y (sheet px)


def M(px, py):
    return ((px - _OX) * _S, B - (py - _BY) * _S)


def MP(pts):
    return [M(*p) for p in pts]


def X(px):
    return (px - _OX) * _S


def build(L):
    P = []
    hw = 0.018  # receiver half width

    # --- receiver (upper), trigger housing, magwell ---------------------------------------------
    P.append(L.profile(MP([(338, 135), (352, 100), (778, 100), (778, 205), (345, 205)]),
                       0.036, color='body', chamfer=0.004, name='receiver'))
    P.append(L.profile(MP([(355, 203), (655, 203), (652, 292), (500, 292), (470, 285), (440, 258), (365, 255),
                           (355, 240)]), 0.032, color='body', chamfer=0.003, name='lower'))
    P.append(L.profile(MP([(650, 203), (748, 203), (752, 270), (674, 292), (656, 292)]),
                       0.030, color='body', chamfer=0.003, name='magwell'))
    # tapered handguard under the cocking tube
    P.append(L.profile(MP([(776, 140), (1060, 140), (1100, 150), (1100, 212), (776, 240)]),
                       0.034, color='body', chamfer=0.004, name='handguard'))

    # --- cocking tube (dark, along the top front), front sight block + hooded post ----------------
    _, zt = M(0, 122)
    P.append(L.tube(0.0085, X(1070) - X(776), start=(X(776), 0, zt), color='dark', sides=8, name='cocking_tube'))
    P.append(L.profile(MP([(1066, 108), (1100, 108), (1105, 118), (1105, 150), (1066, 150)]), 0.022,
                       color='dark', chamfer=0.002, name='tube_cap'))
    P.append(L.profile(MP([(1104, 103), (1146, 103), (1146, 205), (1104, 205)]), 0.026,
                       color='dark', chamfer=0.002, name='fs_block'))
    _, zh = M(0, 73)
    P.append(L.ring(0.0120, 0.0035, X(1141) - X(1109), center=((X(1109) + X(1141)) / 2, 0, zh), color='dark',
                    sides=8, axis='X', name='fs_hood'))
    P.append(L.box((0.004, 0.004, 0.014), center=((X(1109) + X(1141)) / 2, 0, zh - 0.004), color='dark',
                   chamfer=0.0, name='fs_post'))

    # --- barrel, lug collar, long muzzle device ---------------------------------------------------
    P.append(L.tube(0.0065, X(1170) - X(1140), start=(X(1140), 0, B), color='dark', sides=8, name='barrel'))
    P.append(L.tube(0.0115, X(1186) - X(1165), start=(X(1165), 0, B), color='dark', sides=8, name='lug_collar'))
    P.append(L.tube(0.0095, X(1278) - X(1184), start=(X(1184), 0, B), color='dark', sides=8, name='muzzle'))
    P.append(bore_cap(L, X(1278) + 0.0005, 0.006))

    # --- chunky rear sight block (drum) with a dark aperture facing the player -------------------
    P.append(L.profile(MP([(440, 104), (440, 68), (475, 55), (515, 70), (510, 104)]), 0.026,
                       color='dark', chamfer=0.002, name='rear_sight'))
    x, z = M(441, 82)
    P.append(L.box((0.002, 0.008, 0.007), center=(x - 0.0005, 0, z), color='darker', chamfer=0.0, name='rs_aperture'))

    # --- side details: strut grooves (both sides), ejection port (right), selector + cocking knob (left) -
    for y in (-hw - 0.0003, hw + 0.0003):
        P.append(L.profile(MP([(425, 168), (708, 168), (708, 190), (425, 190)]), 0.002, y=y,
                           color='dark', chamfer=0.0, name='strut_groove'))
    P.append(L.profile(MP([(640, 128), (712, 128), (716, 136), (716, 160), (636, 160), (636, 132)]), 0.002,
                       y=-hw - 0.0005, color='dark', chamfer=0.0, name='port'))
    P.append(L.profile(MP([(505, 245), (540, 222), (552, 230), (520, 255)]), 0.004, y=0.0175,
                       color='dark', chamfer=0.0, name='selector'))
    x, z = M(955, 100)
    P.append(L.box((0.014, 0.012, 0.008), center=(x, 0.006, z), color='dark', chamfer=0.0, name='cocking_knob'))

    # --- collapsed stock: two struts, latch, blocky butt + dark pad --------------------------------
    _, zs = M(0, 183)
    for y in (-0.020, 0.020):
        P.append(L.tube(0.0058, X(345) - X(128), start=(X(128), y, zs), color='dark', sides=6, name='strut'))
    P.append(L.profile(MP([(325, 155), (345, 155), (352, 258), (335, 258), (325, 250)]), 0.030,
                       color='dark', chamfer=0.002, name='stock_latch'))
    P.append(L.profile(MP([(56, 133), (140, 143), (150, 160), (150, 205), (105, 232), (92, 245), (86, 345),
                           (72, 355), (54, 350)]), 0.048, color='body', chamfer=0.004, name='butt'))
    P.append(L.profile(MP([(32, 142), (58, 135), (62, 350), (46, 352), (30, 332)]), 0.044,
                       color='dark', chamfer=0.003, name='butt_pad'))

    # --- grip, guard, trigger, mag release -------------------------------------------------------
    P.append(L.profile(MP([(528, 290), (522, 318), (502, 350), (476, 430), (470, 452), (458, 457), (440, 446),
                           (386, 420), (380, 408), (420, 330), (440, 288)]), 0.028, color='grip', chamfer=0.004,
                       name='grip'))
    P.append(L.profile(MP([(520, 290), (520, 352), (532, 360), (600, 360), (630, 290),
                           (619, 290), (594, 350), (537, 350), (529, 344), (529, 290)]), 0.010,
                       color='dark', chamfer=0.0015, name='guard'))
    P.append(L.profile(MP([(544, 292), (556, 292), (558, 314), (568, 334), (560, 338), (546, 318)]), 0.006,
                       color='dark', chamfer=0.0, name='trigger'))
    P.append(L.profile(MP([(640, 290), (660, 290), (656, 322), (645, 322)]), 0.010,
                       color='dark', chamfer=0.0, name='mag_release'))

    # --- slim curved mag (raked and curving forward) ---------------------------------------------
    P.append(L.profile(MP([(745, 268), (755, 350), (780, 430), (815, 500), (778, 512), (736, 436), (704, 360),
                           (676, 290)]), 0.022, color='accent', chamfer=0.003, name='mag'))
    return P
