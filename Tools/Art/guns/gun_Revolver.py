"""手槍 2 -- Revolver: single-action Peacemaker-style six-shooter, chunky low-poly toy style (see STYLE.md).

Built from the reference sheet Tools/Art/Refs/Gun_Revolver_sheet.jpg (right side view). Outlines are
traced in sheet pixels and mapped with px(): 1210 px (grip heel -> muzzle) = 0.27 m, bore at y=212 px.

Layout (x, metres; origin = top-front of the grip, right behind the trigger guard):
  long raked plow-handle grip -0.082..-0.03 | hammer spur | frame with open window -0.02..0.07
  around the fluted 6-shot cylinder 0.011..0.054 | barrel 0.07 -> muzzle 0.188, ejector housing (-Y)
"""
import math
import os
import sys

import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, trigger, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#c08457', 'accent': '#ffd166', 'metal': '#b4b8c4'}  # bright cylinder (sheet)

B = 0.035
S = 0.27 / 1210.0          # metres per sheet pixel
OX, OY = 462, 212 + B / S  # sheet pixel of the origin (bore row 212 -> z = BORE_Z)


def px(x, y=None):
    if y is None:
        return (x - OX) * S
    return ((x - OX) * S, (OY - y) * S)


def pz(y):
    return (OY - y) * S


def pts(*xy):
    return [px(x, y) for x, y in xy]


CZ = pz(273)               # cylinder axis (top chamber lines up with the bore)
CR = 86 * S
CX0, CX1 = px(510), px(705)
X_MUZ = px(1305)


def fluted_cylinder(L, x0, x1, z, r_out, r_in, lobes=6, color='metal', name='cylinder'):
    """Revolver cylinder along +X: `lobes` flat lands (one on top) with a V flute between each pair."""
    bm = bmesh.new()
    pp = []
    step = 2 * math.pi / lobes
    half = step * 0.27
    for i in range(lobes):
        a = math.pi / 2 + i * step
        pp += [(r_out, a - half), (r_out, a + half), (r_in, a + step / 2)]
    v0 = [bm.verts.new((0.0, r * math.cos(a), r * math.sin(a))) for r, a in pp]
    v1 = [bm.verts.new((x1 - x0, r * math.cos(a), r * math.sin(a))) for r, a in pp]
    n = len(pp)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    caps = [bm.faces.new(v0[::-1]), bm.faces.new(v1)]
    bmesh.ops.triangulate(bm, faces=caps, quad_method='BEAUTY', ngon_method='EAR_CLIP')
    return L._finish(bm, name, color, (x0, 0, z), (0, 0, 0))


def disc_x(L, radius, center, sides=6, color='darker', name='chamber'):
    """Flat n-gon facing +X (sides-2 triangles): chamber mouths on the cylinder face."""
    bm = bmesh.new()
    vs = [bm.verts.new((0.0, radius * math.cos(2 * math.pi * i / sides), radius * math.sin(2 * math.pi * i / sides)))
          for i in range(sides)]
    f = bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=[f])
    ob = L._new_obj(bm, name)
    L.transform(ob, loc=center)
    return L.paint(ob, color)


def build(L):
    P = []

    # --- frame (tan): U around the cylinder window + rounded recoil shield, closed by the top strap ---------
    P.append(L.profile(pts((480, 157), (508, 157), (508, 361), (705, 361), (705, 157), (735, 157), (775, 170),
                           (775, 300), (740, 390), (700, 405), (612, 422), (470, 446), (400, 450), (370, 356),
                           (405, 295), (420, 230), (462, 172)),
                       0.030, color='body', chamfer=0.003, name='frame'))
    P.append(L.box((CX1 - CX0 + 0.002, 0.024, 28 * S), center=((CX0 + CX1) / 2, 0, pz(171)), color='body',
                   chamfer=0.0, name='top_strap'))
    P.append(L.tube(CR * 0.92, px(512) - px(468), start=(px(468), 0, CZ), color='body', sides=8,
                    name='recoil_shield'))
    # frame screws (both sides)
    for x, y in ((430, 360), (526, 381)):
        P.append(L.tube(0.0026, 0.0315, start=(px(x), -0.01575, pz(y)), axis='Y', color='dark', sides=6,
                        name='screw'))

    # --- long raked plow-handle grip: tan grip frame + dark wood panels -----------------------------------------
    P.append(L.profile(pts((375, 330), (300, 345), (240, 360), (205, 382), (150, 462), (110, 562), (95, 680),
                           (330, 680), (322, 562), (330, 505), (360, 462), (402, 448), (470, 445)),
                       0.024, color='body', chamfer=0.003, name='grip_frame'))
    P.append(L.profile(pts((368, 362), (300, 372), (248, 386), (218, 404), (168, 472), (130, 562), (116, 666),
                           (310, 666), (304, 562), (312, 505), (342, 466), (368, 452)),
                       0.030, color='wood_dark', chamfer=0.0, name='grip_wood'))

    # --- hammer: curled spur standing up behind the frame -------------------------------------------------------
    P.append(L.profile(pts((340, 158), (372, 170), (402, 194), (436, 190), (462, 170), (472, 182), (442, 214),
                           (422, 236), (414, 302), (398, 300), (392, 232), (372, 188)),
                       0.009, color='dark', chamfer=0.0, name='hammer'))

    # --- trigger guard (tan, round bow) + trigger ---------------------------------------------------------------
    P.append(trigger_guard(L, px(462), px(612), pz(425), pz(530), thick=0.0048, width=0.009, color='body',
                           round_front=0.010, chamfer=0.0))
    P.append(trigger(L, px(486), pz(440), length=0.017, width=0.006))

    # --- 6-shot fluted cylinder, chamber mouths, base pin --------------------------------------------------------
    P.append(fluted_cylinder(L, CX0, CX1, CZ, CR, CR * 0.82))
    for k in range(6):
        a = math.pi / 2 + k * math.pi / 3
        P.append(disc_x(L, 0.0036, (CX1 + 0.0004, 0.0125 * math.cos(a), CZ + 0.0125 * math.sin(a))))
    P.append(L.box((px(792) - px(773), 0.006, 0.006), center=((px(792) + px(773)) / 2, 0, CZ), color='dark',
                   chamfer=0.0, name='base_pin'))

    # --- barrel, rounded blade front sight, bore -----------------------------------------------------------------
    P.append(L.tube(40 * S, X_MUZ - px(770), start=(px(770), 0, B), color='dark', sides=8, name='barrel'))
    P.append(bore_cap(L, X_MUZ + 0.0005, 0.0055))
    P.append(L.profile(pts((1212, 176), (1270, 176), (1268, 152), (1256, 139), (1226, 138), (1214, 150)),
                       0.005, color='dark', chamfer=0.0, name='front_sight'))

    # --- right side (-Y): ejector rod housing under the barrel with its stud ----------------------------------------
    P.append(L.tube(27 * S, px(1165) - px(772), start=(px(772), -0.0055, pz(253)), color='dark', sides=6,
                    name='ejector'))
    P.append(L.box((20 * S, 0.006, 16 * S), center=(px(1095), -0.0055, pz(286)), color='dark', chamfer=0.0,
                   name='ejector_stud'))
    return P
