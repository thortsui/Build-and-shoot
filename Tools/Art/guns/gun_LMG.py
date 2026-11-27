"""機槍 1 -- LMG: M249 silhouette, chunky low-poly toy style (see STYLE.md).

Traced from the reference sheet Tools/Art/Refs/Gun_LMG_sheet.jpg (right side view). Outlines are in sheet
pixels (crop x0=40, y0=80 of the 2752-wide sheet) mapped to metres by M(): butt 32 px .. muzzle 1278 px is
scaled to the STYLE.md length 0.88 m, the barrel centre line (y=172 px) is the bore L.BORE_Z and the front of
the pistol grip (x=508 px) is X=0. The M249 bore sits high above the hand, so the grip hangs lower (STYLE.md).
Stock and grip are dark polymer ('grip'); receiver, handles and guard are 'body'; ammo box 'accent'.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import notched_rail, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#d9455e', 'accent': '#f5c518'}

B = 0.035
_S = 0.88 / 1246.0
_OX, _BY = 508, 172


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
    hw = 0.025

    # --- receiver + handguard: one big red body ------------------------------------------------
    P.append(L.profile(MP([(360, 140), (410, 125), (750, 125), (750, 150), (1000, 150), (1030, 175), (1030, 255),
                           (945, 250), (930, 290), (750, 295), (745, 270), (600, 270), (405, 270), (385, 255),
                           (362, 200)]), 2 * hw, color='body', chamfer=0.004, name='receiver'))

    # --- carry handle over the receiver (window frame) + rail inside + rear sight -----------------
    P.append(L.profile(MP([(425, 127), (425, 60), (445, 32), (472, 32), (715, 50), (730, 62), (735, 100), (718, 127),
                           (700, 127), (712, 100), (712, 64), (505, 62), (505, 127)]), 0.030,
                       color='body', chamfer=0.003, name='carry_handle'))
    P.append(notched_rail(L, X(505), X(702), Z(126), 0.003, 0.006, 0.022, 7))
    x, z = M(455, 55)
    P.append(L.tube(0.0085, 0.036, start=(x, -0.018, z), color='dark', sides=8, axis='Y', name='rear_sight'))

    # --- side details: charging slot + knob (right), feed block (left) -----------------------------
    P.append(L.profile(MP([(625, 145), (680, 145), (680, 165), (625, 165)]), 0.003, y=-hw - 0.0005,
                       color='dark', chamfer=0.0, name='charging_slot'))
    x, z = M(715, 182)
    P.append(L.tube(0.0105, 0.010, start=(x, -hw - 0.008, z), color='dark', sides=6, axis='Y', name='charging_knob'))
    P.append(L.profile(MP([(640, 205), (715, 205), (715, 213), (640, 213)]), 0.003, y=-hw - 0.0005,
                       color='dark', chamfer=0.0, name='bolt_slot'))
    P.append(L.profile(MP([(675, 134), (727, 134), (727, 273), (675, 273)]), 0.016, y=hw + 0.006,
                       color='dark', chamfer=0.0, name='feed_block'))

    # --- dark barrel jacket, barrel, flash hider ---------------------------------------------------
    P.append(L.profile(MP([(750, 120), (1005, 128), (1010, 170), (750, 170)]), 0.034, color='dark',
                       chamfer=0.0, name='jacket'))
    P.append(L.tube(0.0134, X(1215) - X(1005), start=(X(1005), 0, B), color='dark', sides=8, name='barrel'))
    P.append(L.tube(0.0155, X(1278) - X(1210), start=(X(1210), 0, B), color='dark', sides=8, name='flash_hider'))
    P.append(bore_cap(L, X(1278) + 0.0005, 0.009))

    # --- gas tube + ring under the barrel -------------------------------------------------------
    zg = Z(218)
    P.append(L.tube(0.0110, X(1150) - X(1028), start=(X(1028), 0, zg), color='dark', sides=8, name='gas_tube'))
    P.append(L.tube(0.0145, X(1150) - X(1128), start=(X(1128), 0, zg), color='dark', sides=8, name='gas_ring'))

    # --- tall front sight: base + two ears ------------------------------------------------------
    P.append(L.profile(MP([(1092, 186), (1124, 186), (1121, 96), (1098, 96)]), 0.018, color='dark',
                       chamfer=0.0, name='fs_base'))
    for y in (-0.006, 0.006):
        P.append(L.profile(MP([(1100, 98), (1119, 98), (1118, 74), (1110, 70), (1100, 72)]), 0.006, y=y,
                           color='dark', chamfer=0.0, name='fs_ear'))

    # --- deployed bipod: hinge block + two splayed legs with feet -------------------------------
    hx, hz = M(1052, 228)
    P.append(L.box((X(1078) - X(1032), 0.030, 0.016), center=(hx, 0, hz), color='dark', chamfer=0.0,
                   name='bipod_hinge'))
    leg = [M(px, py) for px, py in [(1040, 230), (1062, 230), (1068, 478), (1086, 490), (1086, 508), (1034, 508),
                                     (1034, 494), (1048, 478)]]
    leg = [(x, z - hz) for x, z in leg]
    for a in (16, -16):
        ob = L.profile(leg, 0.009, color='dark', chamfer=0.0, rot=(math.radians(a), 0, 0), name='bipod_leg')
        L.transform(ob, loc=(0, 0, hz))
        P.append(ob)

    # --- barrel carry handle: red grip on a dark arm ---------------------------------------------
    P.append(L.profile(MP([(872, 142), (888, 86), (896, 72), (908, 78), (906, 92), (894, 142)]), 0.008, y=-0.006,
                       color='dark', chamfer=0.0, name='handle_arm'))
    P.append(L.profile(MP([(772, 48), (775, 35), (787, 28), (890, 60), (897, 78), (886, 84)]), 0.018, y=-0.006,
                       color='body', chamfer=0.003, name='barrel_handle'))

    # --- ammo box (big, chamfered) with dark lid ---------------------------------------------------
    P.append(L.profile(MP([(600, 282), (610, 272), (726, 272), (735, 282), (735, 474), (725, 485), (610, 485),
                           (600, 474)]), 0.110, color='accent', chamfer=0.006, name='ammo_box'))
    P.append(L.profile(MP([(614, 258), (722, 258), (722, 275), (614, 275)]), 0.090, color='dark', chamfer=0.0,
                       name='box_lid'))

    # --- guard (red, part of the receiver), trigger, grip -------------------------------------
    P.append(L.profile(MP([(515, 266), (515, 322), (525, 333), (586, 333), (594, 322), (594, 266),
                           (584, 266), (584, 318), (580, 323), (530, 323), (525, 318), (525, 266)]), 0.012,
                       color='body', chamfer=0.0015, name='guard'))
    P.append(L.profile(MP([(535, 272), (548, 272), (548, 296), (554, 318), (545, 320), (536, 300)]), 0.006,
                       color='dark', chamfer=0.0, name='trigger'))
    P.append(L.profile(MP([(440, 266), (507, 266), (500, 330), (482, 375), (472, 435), (462, 440), (390, 410),
                           (385, 400), (432, 335)]), 0.032, color='grip', chamfer=0.004, name='grip'))

    # --- skeleton stock (dark polymer) ----------------------------------------------------------
    P.append(L.profile(MP([(70, 158), (300, 160), (360, 143), (392, 145), (392, 255), (290, 255), (258, 228),
                           (262, 197), (70, 197)]), 0.038, color='grip', chamfer=0.004, name='stock_top'))
    P.append(L.profile(MP([(82, 338), (258, 225), (290, 255), (100, 362)]), 0.032, color='grip', chamfer=0.003,
                       name='stock_diag'))
    P.append(L.profile(MP([(32, 165), (45, 152), (78, 152), (82, 362), (75, 368), (40, 368), (32, 356)]), 0.042,
                       color='grip', chamfer=0.004, name='stock_butt'))
    return P
