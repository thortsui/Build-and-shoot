"""衝鋒槍 2 -- Vector: Vector-style SMG silhouette, chunky low-poly toy style (see STYLE.md).

Traced from the reference sheet Tools/Art/Refs/Gun_Vector_sheet.jpg (right side view). Outlines are in sheet
pixels (crop x0=40, y0=80 of the 2752-wide sheet) mapped to metres by M(): butt 30 px .. muzzle 1278 px is
scaled to the STYLE.md length 0.54 m, the suppressor centre line (y=187 px) is the bore L.BORE_Z and the front
of the pistol grip (x=527 px) is X=0. Like the real gun, the grip top sits level with the bore, so the grip
hangs from z~0.035 and the hand point (origin) is inside the grip.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import notched_rail, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#63e0b0', 'accent': '#f5c518'}

B = 0.035
_S = 0.54 / 1248.0
_OX, _BY = 527, 187


def M(px, py):
    return ((px - _OX) * _S, B - (py - _BY) * _S)


def MP(pts):
    return [M(*p) for p in pts]


def X(px):
    return (px - _OX) * _S


def Z(py):
    return B - (py - _BY) * _S


def build(L):
    P = []
    hw = 0.021  # upper half width

    # --- upper receiver (long box) + top rail -------------------------------------------------------
    P.append(L.profile(MP([(418, 107), (1055, 107), (1062, 115), (1062, 245), (870, 245), (600, 194), (420, 194)]),
                       0.042, color='body', chamfer=0.004, name='upper'))
    P.append(notched_rail(L, X(420), X(1050), Z(107), 0.003, 0.0035, 0.024, 16))

    # --- lower: chin slopes from under the barrel down-back to the magwell; open V frame ---------
    P.append(L.profile(MP([(600, 190), (870, 238), (862, 250), (780, 388), (555, 400), (540, 382), (568, 335),
                           (603, 212)]), 0.038, color='body', chamfer=0.004, name='lower'))
    P.append(L.profile(MP([(398, 326), (560, 378), (556, 400), (400, 346)]), 0.034, color='body', chamfer=0.003,
                       name='frame_bar'))
    P.append(L.profile(MP([(518, 238), (602, 246), (600, 262), (518, 257)]), 0.016, color='body', chamfer=0.002,
                       name='guard_bar'))

    # --- flip-up sights ----------------------------------------------------------------------------
    P.append(L.profile(MP([(460, 100), (500, 100), (496, 82), (468, 82)]), 0.024, color='dark', chamfer=0.002,
                       name='rs_base'))
    for y in (-0.0075, 0.0075):
        P.append(L.profile(MP([(468, 84), (494, 84), (490, 50), (482, 40), (472, 42)]), 0.006, y=y,
                           color='dark', chamfer=0.0, name='rs_ear'))
    P.append(L.profile(MP([(984, 100), (1036, 100), (1036, 86), (986, 86)]), 0.024, color='dark', chamfer=0.002,
                       name='fs_base'))
    for y in (-0.0065, 0.0065):
        P.append(L.profile(MP([(988, 88), (1034, 88), (1002, 42), (991, 40)]), 0.005, y=y,
                           color='dark', chamfer=0.0, name='fs_fin'))

    # --- fat suppressor --------------------------------------------------------------------------
    P.append(L.tube(0.013, X(1278) - X(1060), start=(X(1060), 0, B), color='dark', sides=8, name='suppressor'))
    P.append(bore_cap(L, X(1278) + 0.0005, 0.008))

    # --- side details ------------------------------------------------------------------------------
    for y in (-hw - 0.002, hw + 0.002):   # side rail sections on the nose
        P.append(L.profile(MP([(870, 187), (1050, 187), (1050, 222), (870, 222)]), 0.006, y=y,
                           color='dark', chamfer=0.0, name='side_rail'))
    P.append(L.profile(MP([(870, 240), (1055, 240), (1055, 256), (870, 256)]), 0.024, color='dark', chamfer=0.0,
                       name='bottom_rail'))
    P.append(L.profile(MP([(736, 122), (826, 122), (826, 190), (736, 190)]), 0.003, y=-hw - 0.0005,
                       color='dark', chamfer=0.0, name='port'))
    P.append(L.profile(MP([(465, 152), (500, 140), (515, 150), (505, 165), (468, 162)]), 0.004, y=-hw - 0.001,
                       color='dark', chamfer=0.0, name='lever_r'))
    P.append(L.profile(MP([(465, 152), (500, 140), (515, 150), (505, 165), (468, 162)]), 0.004, y=hw + 0.001,
                       color='dark', chamfer=0.0, name='lever_l'))
    P.append(L.profile(MP([(759, 164), (995, 164), (995, 178), (759, 178)]), 0.004, y=hw + 0.001,
                       color='dark', chamfer=0.0, name='charging_bar'))

    # --- grip + trigger ------------------------------------------------------------------------
    P.append(L.profile(MP([(440, 185), (530, 185), (528, 200), (520, 250), (505, 320), (498, 352), (400, 332),
                           (405, 300), (430, 240), (440, 215)]), 0.030, color='grip', chamfer=0.004, name='grip'))
    P.append(L.profile(MP([(535, 192), (548, 192), (552, 215), (560, 238), (549, 241), (538, 216)]), 0.006,
                       color='dark', chamfer=0.0, name='trigger'))

    # --- straight mag, raked back as on the sheet -----------------------------------------------
    P.append(L.profile(MP([(712, 380), (758, 388), (700, 550), (632, 528)]), 0.026, color='accent',
                       chamfer=0.003, name='mag'))

    # --- skeleton stock (unfolded) -------------------------------------------------------------
    P.append(L.profile(MP([(388, 108), (422, 108), (422, 180), (388, 180)]), 0.034, color='dark', chamfer=0.002,
                       name='hinge'))
    P.append(L.profile(MP([(392, 112), (392, 172), (332, 192), (165, 192), (165, 143), (330, 143)]), 0.026,
                       color='body', chamfer=0.003, name='stock_arm'))
    P.append(L.profile(MP([(165, 186), (200, 190), (132, 322), (108, 318)]), 0.024, color='body', chamfer=0.003,
                       name='stock_diag'))
    P.append(L.profile(MP([(60, 196), (175, 196), (168, 240), (60, 240)]), 0.024, color='body', chamfer=0.003,
                       name='stock_top'))
    P.append(L.profile(MP([(60, 312), (150, 312), (140, 357), (60, 357)]), 0.024, color='body', chamfer=0.003,
                       name='stock_bottom'))
    P.append(L.profile(MP([(30, 200), (45, 192), (72, 196), (80, 372), (48, 380), (38, 362)]), 0.034,
                       color='dark', chamfer=0.003, name='buttpad'))
    return P
