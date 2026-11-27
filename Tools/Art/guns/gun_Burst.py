"""步槍 3 -- Burst: FAMAS bullpup silhouette, chunky low-poly toy style.

Built from the reference sheet Tools/Art/Refs/Gun_Burst_sheet.jpg (right side view). Outlines are in sheet
pixels (crop x-40, y-60 of the full-res sheet) converted with S(): butt (px 30) .. muzzle (px 1278) = 0.66 m;
X0 = front of the grip, Y0 = bore line.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger, curved_mag, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#9b7bff', 'accent': '#f2c81e'}

B = 0.035
K = 0.66 / 1248
X0, Y0 = 602, 200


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
    # --- butt pad + main body (stock, action, handguard with the notched underside) ----------
    P.append(L.profile(S((30, 128), (66, 126), (66, 362), (45, 366), (30, 350)), 0.046, color='dark',
                       chamfer=0.003, name='buttpad'))
    teeth = []
    for c in (962, 905, 848, 786):
        teeth += [(c + 14, 272), (c, 250), (c - 14, 272)]
    P.append(L.profile(S((64, 128), (178, 130), (215, 163), (445, 152), (1040, 155), (1050, 175), (1050, 225),
                         (1032, 272), *teeth, (700, 270), (602, 268), (500, 265), (445, 262), (412, 300),
                         (270, 302), (262, 280), (220, 300), (110, 362), (64, 362)),
                       0.042, color='body', chamfer=0.004, name='body'))
    # dark cheek / action block behind the handle, ejection window (right), mag well
    P.append(L.profile(S((232, 168), (242, 150), (418, 150), (418, 215), (392, 265), (290, 265), (262, 215),
                         (232, 210)), 0.046, color='dark', chamfer=0.003, name='action_block'))
    P.append(rect(L, 256, 183, 400, 215, 0.003, y=-0.0235, color='metal', name='port'))
    P.append(L.profile(S((262, 280), (400, 275), (416, 355), (398, 358), (380, 305), (268, 305)), 0.044,
                       color='dark', chamfer=0.002, name='magwell'))

    # --- big carry handle (open window) + small rear-sight ears on top -------------------------
    P.append(L.profile(S((445, 158), (445, 45), (470, 30), (1030, 52), (1048, 72), (1048, 158), (992, 158),
                         (992, 95), (975, 78), (525, 78), (510, 95), (510, 158)),
                       0.028, color='body', chamfer=0.004, name='handle'))
    for y in (-0.006, 0.006):
        P.append(rect(L, 474, 20, 492, 34, 0.004, y=y, color='dark', name='rs_ear'))

    # --- inside the handle: cocking hook, sight block + rod -----------------------------------
    P.append(L.profile(S((718, 156), (722, 122), (736, 102), (750, 100), (752, 108), (742, 114), (738, 128),
                         (740, 156)), 0.010, color='dark', chamfer=0.0, name='cocking'))
    P.append(rect(L, 748, 145, 790, 158, 0.012, color='dark', name='cocking_base'))
    P.append(rect(L, 835, 122, 868, 158, 0.014, color='dark', name='sight_block'))
    P.append(L.tube(0.0037, (990 - 868) * K, start=(X(868), 0, Z(132)), color='dark', sides=6, name='sight_rod'))

    # --- folded bipod legs on both sides: rod, collar, round foot -----------------------------
    for y in (-0.026, 0.026):
        P.append(rect(L, 518, 152, 540, 200, 0.010, y=y, color='dark', name='bipod_cap'))
        P.append(L.tube(0.0055, (955 - 540) * K, start=(X(540), y, Z(176)), color='dark', sides=6, name='bipod_leg'))
        P.append(L.tube(0.008, (905 - 880) * K, start=(X(880), y, Z(176)), color='dark', sides=6, name='bipod_collar'))
        P.append(L.tube(0.0125, (1000 - 950) * K, start=(X(950), y, Z(176)), radius2=0.010, color='dark', sides=8,
                        name='bipod_foot'))

    # --- grip with finger grooves, long violet hand guard, trigger ----------------------------
    P.append(L.profile(S((500, 265), (606, 265), (600, 290), (606, 330), (588, 345), (582, 380), (562, 395),
                         (556, 420), (548, 442), (530, 466), (470, 452), (462, 410), (466, 380), (482, 345),
                         (500, 300)), 0.030, color='grip', chamfer=0.004, name='grip'))
    P.append(L.profile(S((768, 270), (668, 470), (650, 488), (582, 493), (526, 472), (532, 461), (582, 477),
                         (640, 474), (654, 460), (750, 270)), 0.010, color='body', chamfer=0.0015, name='guard'))
    P.append(trigger(L, X(616), Z(270), length=55 * K))

    # --- straight 25-rd magazine behind the grip -----------------------------------------------
    mag, _ = curved_mag((X(325), Z(300)), 110 * K, 232 * K, 12, segs=2)
    P.append(L.profile(mag, 0.026, color='accent', chamfer=0.003, name='mag'))

    # --- barrel collar, slim barrel, long flash hider -----------------------------------------
    P.append(L.tube(0.013, (1074 - 1046) * K, start=(X(1046), 0, B), color='dark', sides=8, name='collar'))
    P.append(L.tube(0.0070, (1195 - 1070) * K, start=(X(1070), 0, B), color='dark', sides=8, name='barrel'))
    P.append(L.tube(0.0125, (1278 - 1190) * K, start=(X(1190), 0, B), color='dark', sides=8, name='flash_hider'))
    P.append(bore_cap(L, X(1278) + 0.0005, 0.0075))
    return P
