"""步槍 2 -- BR: AK-47 silhouette, wood furniture, chunky low-poly toy style.

Built from the reference sheet Tools/Art/Refs/Gun_BR_sheet.jpg (right side view). Outlines are written in
sheet pixels (crop x-40, y-60 of the full-res sheet) and converted with S(): butt (px 30) .. muzzle (px 1280)
= 0.76 m; X0 = front of the grip, Y0 = bore line. The AK bore sits high, so the grip top hangs ~7 mm below Z=0.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, trigger, curved_mag, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#b8743f', 'accent': '#a84835'}

B = 0.035
K = 0.76 / 1250          # metres per sheet pixel
X0, Y0 = 500, 193        # sheet px of the grip front / bore line


def X(px):
    return (px - X0) * K


def Z(py):
    return B - (py - Y0) * K


def S(*pts):
    return [(X(x), Z(y)) for x, y in pts]


def rect(L, x0, y0, x1, y1, w, y=0.0, color='dark', chamfer=0.0, name='rect'):
    return L.box(((x1 - x0) * K, w, (y1 - y0) * K), center=(X((x0 + x1) / 2), y, Z((y0 + y1) / 2)),
                 color=color, chamfer=chamfer, name=name)


def build(L):
    P = []
    # --- wood stock + steel butt plate ---------------------------------------------------------
    P.append(L.profile(S((28, 207), (48, 206), (66, 372), (46, 374)), 0.044, color='dark', chamfer=0.003,
                       name='buttplate'))
    P.append(L.profile(S((46, 206), (240, 187), (388, 183), (388, 262), (66, 372)), 0.040, color='body',
                       chamfer=0.004, name='stock'))

    # --- receiver (dark) ----------------------------------------------------------------------
    P.append(L.profile(S((382, 160), (405, 150), (432, 128), (745, 128), (745, 150), (780, 150), (780, 250),
                         (600, 252), (500, 262), (382, 262)), 0.034, color='dark', chamfer=0.004, name='receiver'))
    # right side (-Y): bolt carrier (light metal) + charging knob, selector lever with pivot, side recess
    P.append(L.profile(S((614, 150), (745, 150), (745, 186), (620, 186), (612, 170)), 0.004, y=-0.0180,
                       color='metal', chamfer=0.0, name='bolt_carrier'))
    P.append(L.tube(0.0065, 0.014, start=(X(728), -0.033, Z(170)), axis='Y', sides=6, color='metal',
                    name='charging'))
    P.append(L.profile(S((472, 204), (600, 168), (616, 172), (612, 182), (484, 222)), 0.003, y=-0.0180,
                       color='grip', chamfer=0.0, name='selector'))
    P.append(L.tube(0.008, 0.004, start=(X(478), -0.0205, Z(212)), axis='Y', sides=8, color='grip', name='pivot'))
    for y in (-0.0172, 0.0172):
        P.append(rect(L, 652, 205, 765, 230, 0.002, y=y, color='darker', name='recess'))

    # --- rear sight block with notch ears ------------------------------------------------------
    P.append(L.profile(S((742, 152), (842, 152), (842, 118), (828, 106), (762, 112), (742, 122)), 0.026,
                       color='dark', chamfer=0.002, name='rs_base'))
    for y in (-0.0085, 0.0085):
        P.append(L.profile(S((744, 114), (762, 112), (760, 98), (748, 98)), 0.005, y=y, color='dark', chamfer=0.0,
                           name='rs_ear'))

    # --- wood handguard (upper over the gas tube is taller), vent slots, retainer band --------
    P.append(L.profile(S((776, 170), (848, 170), (848, 118), (998, 118), (1005, 128), (1005, 238), (840, 245),
                         (812, 262), (778, 252)), 0.042, color='body', chamfer=0.004, name='handguard'))
    for y in (-0.0212, 0.0212):
        for x0, x1 in ((865, 905), (938, 975)):
            P.append(rect(L, x0, 166, x1, 178, 0.002, y=y, color='darker', name='vent'))
    P.append(rect(L, 1000, 126, 1022, 242, 0.044, color='dark', name='retainer'))

    # --- gas tube + raked gas block, barrel, cleaning rod -------------------------------------
    P.append(L.tube(15 * K, (1095 - 1015) * K, start=(X(1015), 0, Z(145)), color='dark', sides=8, name='gas_tube'))
    P.append(L.profile(S((1088, 130), (1102, 130), (1140, 176), (1140, 212), (1118, 212), (1088, 165)), 0.024,
                       color='dark', chamfer=0.002, name='gas_block'))
    P.append(L.tube(0.0095, (1255 - 1015) * K, start=(X(1015), 0, B), color='dark', sides=8, name='barrel'))
    P.append(L.tube(0.003, (1240 - 1020) * K, start=(X(1020), 0, Z(226)), color='dark', sides=6, name='cleaning_rod'))
    P.append(rect(L, 1112, 205, 1135, 236, 0.014, color='dark', name='rod_catch'))

    # --- front sight: raked base, two hood ears + post ----------------------------------------
    P.append(L.profile(S((1200, 212), (1252, 212), (1252, 125), (1222, 125), (1200, 175)), 0.020, color='dark',
                       chamfer=0.002, name='fs_base'))
    for y in (-0.0075, 0.0075):
        P.append(L.profile(S((1226, 127), (1252, 127), (1252, 97), (1238, 97)), 0.004, y=y, color='dark',
                           chamfer=0.0, name='fs_ear'))
    P.append(rect(L, 1238, 106, 1245, 127, 0.004, color='dark', name='fs_post'))
    # muzzle nut
    P.append(L.tube(0.0115, (1280 - 1250) * K, start=(X(1250), 0, B), color='dark', sides=8, name='muzzle_nut'))
    P.append(bore_cap(L, X(1280) + 0.0005, 0.0065))

    # --- wood pistol grip, trigger guard, trigger ---------------------------------------------
    P.append(L.profile(S((400, 262), (505, 262), (500, 298), (475, 318), (465, 418), (445, 428), (395, 415),
                         (380, 400), (402, 285)), 0.030, color='body', chamfer=0.004, name='grip'))
    P.append(trigger_guard(L, X(500), X(596), Z(258), Z(313), round_front=0.006))
    P.append(trigger(L, X(526), Z(260), length=36 * K))

    # --- banana magazine (strong curve, no base plate on the sheet) ---------------------------
    mag, _ = curved_mag((X(642), Z(248)), 75 * K, 273 * K, 50, segs=4)
    P.append(L.profile(mag, 0.026, color='accent', chamfer=0.003, name='mag'))
    return P
