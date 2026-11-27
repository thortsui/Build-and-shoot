"""射手步槍 1 -- DMR: M14 silhouette with a small scope, chunky low-poly toy style.

Built from the reference sheet Tools/Art/Refs/Gun_DMR_sheet.jpg (right side view). Outlines are in sheet
pixels (crop x-40, y-60 of the full-res sheet) converted with S(): butt (px 30) .. muzzle (px 1278) = 0.94 m;
X0 = front of the pistol grip, Y0 = bore line. The sheet's bore sits high over the hand, so (per STYLE.md)
the bore stays at Z=0.035 and the grip top hangs ~4 cm below Z=0.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, trigger, curved_mag, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#f28c38', 'accent': '#f2c81e'}

B = 0.035
K = 0.94 / 1248
X0, Y0 = 495, 190
LENS = '#5b8fd0'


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
    # --- butt plate + one-piece stock (zig-zag wrist, long fore-end) ---------------------------
    P.append(L.profile(S((30, 240), (55, 237), (70, 410), (48, 412)), 0.044, color='dark', chamfer=0.003,
                       name='buttplate'))
    P.append(L.profile(S((52, 238), (300, 218), (345, 253), (412, 212), (445, 208), (1052, 195), (1052, 255),
                         (770, 262), (745, 282), (600, 287), (415, 292), (340, 350), (290, 318), (68, 410)),
                       0.040, color='body', chamfer=0.004, name='stock'))

    # --- receiver, rear sight drum, dark upper handguard ---------------------------------------
    P.append(L.profile(S((440, 214), (748, 214), (748, 165), (700, 170), (530, 175), (500, 178), (450, 180),
                         (440, 188)), 0.032, color='dark', chamfer=0.003, name='receiver'))
    P.append(rect(L, 498, 150, 528, 180, 0.020, color='dark', name='rs_base'))
    P.append(L.tube(0.010, 0.028, start=(X(513), -0.014, Z(158)), axis='Y', color='dark', sides=8, name='rs_drum'))
    P.append(L.profile(S((740, 200), (1052, 197), (1052, 170), (1045, 163), (748, 158), (740, 165)), 0.036,
                       color='dark', chamfer=0.003, name='handguard'))
    # right side (-Y): op-rod rib + bolt stop knob
    P.append(L.profile(S((540, 182), (890, 198), (900, 210), (540, 200)), 0.003, y=-0.0175, color='grip',
                       chamfer=0.0, name='op_rod'))
    P.append(L.tube(0.006, 0.010, start=(X(486), -0.030, Z(225)), axis='Y', color='dark', sides=6, name='bolt_knob'))

    # --- scope: base, two posts + rings, eyepiece, tube, turret, objective, blue lenses --------
    P.append(rect(L, 572, 140, 720, 175, 0.020, color='dark', chamfer=0.002, name='scope_base'))
    for x0, x1 in ((598, 615), (678, 695)):
        P.append(rect(L, x0, 112, x1, 142, 0.012, color='dark', name='scope_post'))
        P.append(L.tube(0.0135, (x1 - x0) * K, start=(X(x0), 0, Z(100)), color='dark', sides=10, name='scope_ring'))
    P.append(L.tube(0.0155, (568 - 528) * K, start=(X(528), 0, Z(100)), radius2=0.0115, color='dark', sides=10,
                    name='eyepiece'))
    P.append(L.tube(0.009, (705 - 566) * K, start=(X(566), 0, Z(100)), color='dark', sides=10, name='scope_tube'))
    P.append(rect(L, 622, 85, 668, 117, 0.024, color='dark', name='turret_body'))
    P.append(L.tube(0.0075, 0.010, start=(X(647), 0, Z(85)), axis='Z', color='dark', sides=8, name='turret_top'))
    P.append(L.tube(0.009, (738 - 703) * K, start=(X(703), 0, Z(100)), radius2=0.0165, color='dark', sides=10,
                    name='objective_cone'))
    P.append(L.tube(0.0165, (775 - 736) * K, start=(X(736), 0, Z(100)), color='dark', sides=10, name='objective'))
    P.append(L.tube(0.0125, 0.002, start=(X(775) - 0.0005, 0, Z(100)), color=LENS, sides=10, name='lens_front'))
    P.append(L.tube(0.0125, 0.002, start=(X(528) - 0.0015, 0, Z(100)), color=LENS, sides=10, name='lens_rear'))

    # --- front end: collar, barrel, band, gas cylinder + plug, front blade, flash hider --------
    P.append(rect(L, 1052, 165, 1068, 245, 0.030, color='dark', name='collar'))
    P.append(L.tube(0.0085, (1205 - 1066) * K, start=(X(1066), 0, B), color='dark', sides=8, name='barrel'))
    P.append(L.tube(0.014, (1125 - 1100) * K, start=(X(1100), 0, B), color='dark', sides=8, name='band'))
    P.append(L.tube(0.0105, (1130 - 1066) * K, start=(X(1066), 0, Z(226)), color='dark', sides=8, name='gas_cyl'))
    P.append(L.tube(0.0065, (1150 - 1130) * K, start=(X(1130), 0, Z(226)), color='dark', sides=8, name='gas_plug'))
    P.append(L.profile(S((1180, 182), (1202, 182), (1202, 145), (1194, 145), (1184, 162)), 0.005, color='dark',
                       chamfer=0.0, name='front_sight'))
    P.append(L.tube(0.0155, (1278 - 1200) * K, start=(X(1200), 0, B), color='dark', sides=8, name='flash_hider'))
    P.append(bore_cap(L, X(1278) + 0.0005, 0.009))

    # --- orange pistol grip, trigger guard, trigger, straight yellow mag ----------------------
    P.append(L.profile(S((415, 288), (498, 288), (498, 300), (480, 322), (476, 340), (462, 405), (455, 416),
                         (440, 416), (400, 402), (395, 385), (410, 330)), 0.030, color='body', chamfer=0.004,
                       name='grip'))
    P.append(trigger_guard(L, X(497), X(552), Z(285), Z(326), round_front=0.008))
    P.append(trigger(L, X(515), Z(288), length=30 * K))
    mag, _ = curved_mag((X(645), Z(283)), 80 * K, 150 * K, 10, segs=2)
    P.append(L.profile(mag, 0.028, color='accent', chamfer=0.003, name='mag'))
    return P
