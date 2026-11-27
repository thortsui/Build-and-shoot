"""狙擊槍 1 -- Sniper: AWM-style bolt-action, thumbhole stock, big scope, chunky low-poly toy style (see STYLE.md).

Built from the reference sheet Tools/Art/Refs/Gun_Sniper_sheet.jpg (right side view). Outlines are
traced in sheet pixels and mapped with px(): 1244 px (butt pad -> brake) = 1.02 m, bore at y=265 px.

Layout (x, metres; origin = top-front of the thumbhole grip, right behind the trigger guard):
  butt pad -0.321 | butt + dark cheek riser | octagonal thumbhole | dark action + rail + scope rings
  | yellow forend with vent slot to 0.443 + folded bipod | fluted barrel | ported brake -> 0.699
"""
import math
import os
import sys

import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, trigger, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#f2c94c', 'accent': '#8fd8ff'}

B = 0.035
S = 1.02 / 1244.0          # metres per sheet pixel
OX, OY = 462, 265 + B / S  # sheet pixel of the origin (bore row 265 -> z = BORE_Z)


def px(x, y=None):
    if y is None:
        return (x - OX) * S
    return ((x - OX) * S, (OY - y) * S)


def pz(y):
    return (OY - y) * S


def pts(*xy):
    return [px(x, y) for x, y in xy]


SZ = pz(168)               # scope axis height
X_MUZ = px(1316)


def fluted_tube(L, r_out, r_in, flutes, length, start, color='dark', name='fluted'):
    """Prism along +X whose cross-section has `flutes` flat lands (r_out) separated by V-grooves (r_in).
    A land sits on top so the barrel's top line stays clean."""
    bm = bmesh.new()
    pp = []
    step = 2 * math.pi / flutes
    half = step * 0.28
    for i in range(flutes):
        a = math.pi / 2 + i * step
        pp += [(r_out, a - half), (r_out, a + half), (r_in, a + step / 2)]
    r0 = [bm.verts.new((0.0, r * math.cos(a), r * math.sin(a))) for r, a in pp]
    r1 = [bm.verts.new((length, r * math.cos(a), r * math.sin(a))) for r, a in pp]
    n = len(pp)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    caps = [bm.faces.new(r0[::-1]), bm.faces.new(r1)]
    bmesh.ops.triangulate(bm, faces=caps, quad_method='BEAUTY', ngon_method='EAR_CLIP')
    return L._finish(bm, name, color, start, (0, 0, 0))


def disc_x(L, radius, x, sides=10, z=None, color='accent', facing=1, name='lens'):
    """Single flat n-gon facing +X (facing=1) or -X: a lens that costs sides-2 triangles."""
    bm = bmesh.new()
    vs = []
    for i in range(sides):
        a = 2 * math.pi * i / sides + math.pi / sides
        vs.append(bm.verts.new((0.0, radius * math.cos(a), radius * math.sin(a))))
    f = bm.faces.new(vs if facing > 0 else vs[::-1])
    bmesh.ops.triangulate(bm, faces=[f])
    ob = L._new_obj(bm, name)
    L.transform(ob, loc=(x, 0, SZ if z is None else z))
    return L.paint(ob, color)


def strut(L, a, b, size, color='dark', name='strut'):
    """Box of square cross-section `size` from point a to point b (any direction)."""
    d = [b[i] - a[i] for i in range(3)]
    ln = math.sqrt(sum(c * c for c in d))
    yaw = math.atan2(d[1], d[0])
    pitch = -math.atan2(d[2], math.hypot(d[0], d[1]))
    c = [(a[i] + b[i]) / 2 for i in range(3)]
    return L.box((ln, size, size), center=c, rot=(0, pitch, yaw), color=color, chamfer=0.0, name=name)


def build(L):
    P = []

    # --- yellow stock: butt, top line, forend; wraps over the octagonal thumbhole ------------------------
    P.append(L.profile(pts((100, 290), (440, 290), (480, 272), (1000, 268), (1004, 276), (1004, 330), (996, 338),
                           (770, 338), (700, 362), (552, 366), (548, 342), (462, 342), (397, 333), (340, 333),
                           (315, 356), (315, 395), (250, 428), (172, 428), (166, 450), (100, 450)),
                       0.046, color='body', chamfer=0.004, name='stock'))
    # grip column + lower beam closing the thumbhole (slightly narrower)
    P.append(L.profile(pts((462, 340), (452, 420), (442, 486), (385, 488), (300, 458), (250, 428), (318, 398),
                           (340, 414), (397, 414), (419, 391), (419, 356), (432, 336)),
                       0.042, color='body', chamfer=0.004, name='grip'))
    # chunky guard moulded into the stock + trigger + bolt-release lever
    P.append(trigger_guard(L, px(456), px(548), pz(345), pz(402), thick=0.009, width=0.016, color='body',
                           round_front=0.014, chamfer=0.0))
    P.append(trigger(L, px(493), pz(348), length=0.026, width=0.007))
    P.append(L.box((0.006, 0.012, 0.020), center=(px(553), 0, pz(386)), color='dark', chamfer=0.0, name='release'))
    # vent slot along the forend (both sides) + sling-stud dot on the butt
    P.append(L.box((px(990) - px(815), 0.0475, 0.011), center=((px(990) + px(815)) / 2, 0, pz(298)), color='dark',
                   chamfer=0.0, name='vent_slot'))
    P.append(L.tube(0.0075, 0.048, start=(px(175), -0.024, pz(312)), axis='Y', color='dark', sides=6, name='stud'))
    # dark cheek riser and thick butt pad
    P.append(L.profile(pts((110, 291), (110, 272), (116, 267), (282, 267), (292, 280), (292, 291)),
                       0.040, color='dark', chamfer=0.0, name='cheek'))
    P.append(L.profile(pts((100, 272), (78, 272), (70, 282), (70, 456), (80, 466), (100, 466)),
                       0.050, color='dark', chamfer=0.003, name='buttpad'))
    # monopod under the butt
    P.append(L.box((10 * S, 0.010, 22 * S), center=(px(140), 0, pz(458)), color='dark', chamfer=0.0, name='monopod'))
    P.append(L.tube(0.012, 0.007, start=(px(140), 0, pz(474)), axis='Z', color='dark', sides=6, name='monopod_foot'))

    # --- action: receiver, front block, rail, ejection port, bolt handle on the RIGHT (-Y) -----------------
    P.append(L.profile(pts((452, 282), (452, 244), (466, 232), (690, 232), (690, 272)),
                       0.032, color='dark', chamfer=0.003, name='receiver'))
    P.append(L.profile(pts((690, 236), (800, 240), (800, 270), (690, 272)), 0.030, color='dark', chamfer=0.0,
                       name='receiver_front'))
    P.append(L.box((px(742) - px(470), 0.022, 8 * S), center=((px(742) + px(470)) / 2, 0, pz(232)), color='dark',
                   chamfer=0.0, name='rail'))
    P.append(L.box((px(690) - px(580), 0.003, 14 * S), center=((px(690) + px(580)) / 2, -0.0165, pz(255)),
                   color='metal', chamfer=0.0, name='port'))
    stem0 = (px(516), -0.016, pz(262))
    stem1 = (px(492), -0.040, pz(306))
    P.append(strut(L, stem0, stem1, 0.008, name='bolt_stem'))
    P.append(L.tube(0.0150, 0.020, start=(stem1[0], stem1[1] - 0.010, stem1[2]), axis='Y', color='dark', sides=8,
                    name='bolt_knob'))

    # --- magazine --------------------------------------------------------------------------------------------
    P.append(L.profile(pts((566, 360), (690, 360), (690, 432), (684, 440), (572, 440), (566, 432)),
                       0.034, color='dark', chamfer=0.0, name='mag'))

    # --- barrel: plain shank, fluted run, ported brake ------------------------------------------------------
    BR = 20 * S
    P.append(L.tube(BR, px(820) - px(795), start=(px(795), 0, B), color='dark', sides=8, name='barrel'))
    P.append(fluted_tube(L, BR, BR * 0.72, 6, px(1212) - px(818), (px(818), 0, B), name='barrel_fluted'))
    MR = 30 * S
    P.append(L.tube(BR * 0.9, px(1314) - px(1208), start=(px(1208), 0, B), color='darker', sides=6,
                    name='brake_core'))
    for a, b in ((1210, 1240), (1255, 1270), (1285, 1316)):
        P.append(L.tube(MR, px(b) - px(a), start=(px(a), 0, B), color='dark', sides=8, name='brake_seg'))
    for sgn in (1, -1):
        P.append(L.box((px(1316) - px(1210), MR * 0.76, MR * 0.30),
                       center=((px(1316) + px(1210)) / 2, 0, B + sgn * MR * 0.77), color='dark', chamfer=0.0,
                       name='brake_bar'))
    P.append(bore_cap(L, X_MUZ + 0.0005, BR * 0.6))

    # --- folded bipod: angled mount under the forend, legs folded forward, round foot ----------------------
    P.append(L.profile(pts((946, 336), (992, 336), (992, 366), (958, 376)), 0.030, color='dark', chamfer=0.0,
                       name='bipod_mount'))
    for y in (-0.010, 0.010):
        P.append(L.box((px(1168) - px(990), 0.009, 0.009), center=((px(1168) + px(990)) / 2, y, pz(358)),
                       color='dark', chamfer=0.0, name='bipod_leg'))
    P.append(L.tube(0.0165, 0.010, start=(px(1166), 0, pz(358)), color='dark', sides=6, name='bipod_foot'))

    # --- scope: eyepiece, ocular taper, tube, rings, turret housing, objective bell, lenses ------------------
    P.append(L.tube(0.0270, px(515) - px(405), start=(px(405), 0, SZ), color='dark', sides=10, name='eyepiece'))
    P.append(disc_x(L, 0.021, px(405) - 0.0005, facing=-1, name='lens_rear'))
    P.append(L.tube(0.0270, px(545) - px(515), start=(px(515), 0, SZ), radius2=0.0145, color='dark', sides=10,
                    name='ocular_bell'))
    P.append(L.tube(0.0145, px(762) - px(545), start=(px(545), 0, SZ), color='dark', sides=10, name='scope_tube'))
    P.append(L.box((px(645) - px(590), 0.040, 0.040), center=(px(617), 0, SZ), color='dark', chamfer=0.0,
                   name='turret_house'))
    P.append(L.tube(0.0130, pz(118) - SZ - 0.019, start=(px(616), 0, SZ + 0.019), axis='Z', color='dark', sides=8,
                    name='turret_elev'))
    P.append(L.tube(0.0200, 0.010, start=(px(617), -0.030, SZ), axis='Y', color='dark', sides=8, name='turret_wind'))
    P.append(L.tube(0.0200, 0.010, start=(px(617), 0.020, SZ), axis='Y', color='dark', sides=8, name='parallax'))
    P.append(L.tube(0.0145, px(840) - px(760), start=(px(760), 0, SZ), radius2=0.0345, color='dark', sides=10,
                    name='obj_bell'))
    P.append(L.tube(0.0345, px(920) - px(840), start=(px(840), 0, SZ), color='dark', sides=10, name='objective'))
    P.append(disc_x(L, 0.029, px(920) + 0.0005, facing=1, name='lens_front'))
    for a, b in ((545, 580), (660, 690)):
        x0, x1 = px(a), px(b)
        P.append(L.tube(0.0185, x1 - x0, start=(x0, 0, SZ), color='dark', sides=10, name='ring'))
        P.append(L.box((x1 - x0, 0.024, pz(192) - pz(230)), center=((x0 + x1) / 2, 0, (pz(192) + pz(230)) / 2),
                       color='dark', chamfer=0.0, name='ring_base'))
    return P
