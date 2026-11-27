"""手槍 1 -- Pistol: M1911 silhouette, chunky low-poly toy style (style anchor, see STYLE.md).

Built from Tools/Art/Refs/Gun_Pistol_sheet.jpg (sheet scaled to 0.20 m: 0.000208 m per sheet pixel).
Layout (x, metres; origin = top-front of the grip, behind the trigger guard):
  beavertail -0.074 | hammer | slide -0.052..0.122 over a full-length frame | bushing -> muzzle 0.126
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gun_AR import trigger_guard, bore_cap  # noqa: E402  (shared anchor helpers)

COLORS = {'body': '#ff9f43', 'accent': '#d9701f'}   # accent = darker orange for the slide serrations

B = 0.035
YL = 0.0125   # left-side (+Y) lever plane, just proud of the frame


def build(L):
    P = []
    # --- slide: lowered front edge, slanted rear face ---------------------------------------------
    P.append(L.profile([(-0.052, 0.0236), (0.0842, 0.0236), (0.0988, 0.0277), (0.1223, 0.0277), (0.1223, 0.0471),
                        (-0.0458, 0.0471), (-0.0520, 0.0380)], 0.024, color='body', chamfer=0.003, name='slide'))
    # 7 raked cocking serrations (darker orange, cut right through so both sides show them)
    for i in range(7):
        x = -0.0352 + i * 0.0048
        P.append(L.profile([(x, 0.0250), (x + 0.0024, 0.0250), (x + 0.0054, 0.0415), (x + 0.0030, 0.0415)],
                           0.0245, color='accent', chamfer=0.0, name='serration'))
    # ejection port (right side, -Y, open on top)
    P.append(L.box((0.028, 0.004, 0.010), center=(0.0265, -0.0105, 0.0425), color='dark', chamfer=0.0, name='port'))
    # sights: rear notch (two ears) and front blade
    for y in (-0.005, 0.005):
        P.append(L.box((0.0064, 0.0060, 0.0060), center=(-0.0342, y, 0.0496), color='dark', chamfer=0.0,
                       name='rear_sight'))
    P.append(L.profile([(0.1090, 0.0465), (0.1186, 0.0465), (0.1186, 0.0515), (0.1110, 0.0515)],
                       0.006, color='dark', chamfer=0.0, name='front_sight'))
    # barrel bushing (bore) + recoil-spring plug below it: the dark nose of the sheet
    P.append(L.tube(0.0095, 0.0045, start=(0.1213, 0, B), color='dark', sides=8, name='bushing'))
    P.append(bore_cap(L, 0.1263, 0.006))
    P.append(L.tube(0.0060, 0.0035, start=(0.1213, 0, 0.0215), color='dark', sides=6, name='spring_plug'))

    # --- frame: full-length dust cover, trigger guard, grip -----------------------------------------
    P.append(L.profile([(-0.052, 0.0236), (0.0842, 0.0236), (0.0988, 0.0277), (0.1213, 0.0277), (0.1213, 0.0121),
                        (0.0400, 0.0121), (0.0000, 0.0040), (-0.052, 0.0040)],
                       0.021, color='body', chamfer=0.003, name='frame'))
    P.append(trigger_guard(L, -0.002, 0.0400, 0.011, -0.015, thick=0.0055, width=0.009, color='body',
                           round_front=0.008, chamfer=0.0))
    P.append(L.profile([(0.0070, 0.0100), (0.0140, 0.0100), (0.0146, 0.0020), (0.0120, -0.0080), (0.0080, -0.0120),
                        (0.0060, -0.0080), (0.0090, 0.0000)], 0.006, color='dark', chamfer=0.0, name='trigger'))
    # grip frame (26 deg rake like the sheet), dark arched mainspring housing on the back strap
    P.append(L.profile([(0.0020, 0.0100), (0.0020, -0.0020), (-0.0260, -0.0648), (-0.0640, -0.0659),
                        (-0.0680, -0.0560), (-0.0570, -0.0222), (-0.0520, 0.0069), (-0.0480, 0.0120)], 0.021, color='body', chamfer=0.003, name='grip_frame'))
    P.append(L.profile([(-0.0551, 0.0069), (-0.0614, -0.0222), (-0.0738, -0.0555), (-0.0700, -0.0659),
                        (-0.0640, -0.0659), (-0.0680, -0.0560), (-0.0570, -0.0222), (-0.0520, 0.0069)], 0.019, color='dark', chamfer=0.0,
                       name='mainspring_housing'))
    # grip panels (stand proud on both sides) + magazine base
    P.append(L.profile([(-0.0354, 0.0163), (-0.0083, 0.0121), (-0.0322, -0.0630), (-0.0645, -0.0605)],
                       0.027, color='grip', chamfer=0.002, name='grip_panels'))
    P.append(L.profile([(-0.0620, -0.0640), (-0.0239, -0.0640), (-0.0239, -0.0690), (-0.0600, -0.0690)],
                       0.017, color='dark', chamfer=0.0, name='mag_base'))

    # --- hammer spur + beavertail grip safety (dark) --------------------------------------------------
    P.append(L.profile([(-0.0520, 0.0236), (-0.0520, 0.0360), (-0.0551, 0.0392), (-0.0614, 0.0423),
                        (-0.0645, 0.0412), (-0.0593, 0.0370), (-0.0572, 0.0298), (-0.0551, 0.0236)],
                       0.008, color='dark', chamfer=0.0, name='hammer'))
    P.append(L.profile([(-0.0520, 0.0215), (-0.0634, 0.0163), (-0.0707, 0.0152), (-0.0738, 0.0121),
                        (-0.0718, 0.0094), (-0.0634, 0.0086), (-0.0551, 0.0069), (-0.0520, 0.0089)],
                       0.018, color='dark', chamfer=0.0, name='beavertail'))

    # --- left side (+Y, the side the player sees): slide stop, thumb safety, mag release ------------
    P.append(L.profile([(-0.0067, 0.0130), (0.0220, 0.0130), (0.0266, 0.0160), (0.0220, 0.0190), (-0.0067, 0.0170)],
                       0.004, y=YL, color='dark', chamfer=0.0, name='slide_stop'))
    P.append(L.profile([(-0.0510, 0.0200), (-0.0400, 0.0223), (-0.0366, 0.0160), (-0.0440, 0.0080),
                        (-0.0480, 0.0100)], 0.004, y=YL, color='dark', chamfer=0.0, name='thumb_safety'))
    P.append(L.tube(0.0035, 0.004, start=(-0.0056, 0.0100, -0.0093), axis='Y', color='dark', sides=6,
                    name='mag_release'))
    return P
