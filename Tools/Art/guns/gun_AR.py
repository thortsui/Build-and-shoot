"""步槍 1 -- AR: M4-carbine silhouette, chunky low-poly toy style (style anchor, see STYLE.md).

Built from Tools/Art/Refs/Gun_AR_sheet.jpg (sheet scaled to 0.72 m: 0.000584 m per sheet pixel).
Layout (x, metres; origin = top-front of the pistol grip):
  butt -0.276 | stock -0.263..-0.121 | buffer tube | receiver -0.066..0.141 under a carry handle
  | delta ring | fat handguard 0.159..0.30 | A-frame front sight 0.30..0.346 | barrel -> flash hider 0.443
"""
import math

COLORS = {'body': '#ff7fb6', 'accent': '#ffd21a'}

B = 0.035  # bore line (L.BORE_Z)


# ---------------------------------------------------------------------------------------------
# Reusable part helpers (import them: `from gun_AR import grip_points, ...` -- see STYLE.md "Conventions")
# ---------------------------------------------------------------------------------------------
def grip_points(top_front, length, depth, angle, front=None, back_hump=0.0, top_extra=0.012):
    """Pistol-grip outline (x, z): hangs down from top_front, raked back by `angle` degrees.
    front = [(s, t), ...] extra points down the front strap (s = distance down, t = + forward bulge)
    for finger bumps. back_hump bulges the back strap near the top (the web of the hand)."""
    a = math.radians(angle)
    dx, dz = -math.sin(a), -math.cos(a)      # down the grip
    fx, fz = math.cos(a), -math.sin(a)       # toward the front strap
    x0, z0 = top_front

    def P(s, t):
        return (x0 + s * dx + t * fx, z0 + s * dz + t * fz)
    pts = [P(-top_extra, 0.0), P(0.0, 0.0)]
    pts += [P(s, t) for s, t in (front or [])]
    pts += [P(length - 0.004, 0.0), P(length, -0.006), P(length + 0.002, -depth + 0.004), P(length - 0.004, -depth)]
    if back_hump:
        pts += [P(length * 0.35, -depth - back_hump * 0.5), P(length * 0.12, -depth - back_hump)]
    pts += [P(-top_extra, -depth)]
    return pts


def trigger_guard(L, x0, x1, z_top, z_bot, thick=0.005, width=0.010, color='dark', round_front=0.008, chamfer=0.0015,
                  name='guard'):
    """Trigger guard as ONE concave U-profile (no holes): the open top is hidden inside the receiver.
    x0 = rear (meets the grip), x1 = front, round_front cuts the bottom-front corner (1-segment 'curve')."""
    r, t = round_front, thick
    outer = [(x0, z_top), (x0, z_bot), (x1 - r, z_bot), (x1, z_bot + r), (x1, z_top)]
    inner = [(x1 - t, z_top), (x1 - t, z_bot + t + r * 0.6), (x1 - t - r * 0.6, z_bot + t),
             (x0 + t, z_bot + t), (x0 + t, z_top)]
    return L.profile(outer + inner, width, color=color, chamfer=chamfer, name=name)


def trigger(L, x, z_top, length=0.018, width=0.006, color='dark', name='trigger'):
    """Curved trigger blade: 3 straight segments, tip curls forward."""
    pts = [(x - 0.002, z_top), (x + 0.004, z_top), (x + 0.004, z_top - length * 0.45),
           (x + 0.002, z_top - length * 0.8), (x + 0.005, z_top - length),
           (x - 0.001, z_top - length * 0.95), (x - 0.002, z_top - length * 0.5)]
    return L.profile(pts, width, color=color, chamfer=0.0, name=name)


def curved_mag(top_center, top_len, depth, curve, segs=3, plate=0.008, plate_grow=0.004):
    """Curved box magazine outline (x, z) + base plate outline. The spine goes straight down from
    top_center and turns forward by `curve` degrees over `segs` straight segments (faceted curve).
    top_len = front-to-back size, depth = length below top_center. Returns (mag_pts, plate_pts)."""
    x, z = top_center
    ang = 0.0
    spine = [(x, z, 0.0)]
    step = depth / segs
    for i in range(segs):
        ang += math.radians(curve) / segs
        # direction: down, rotated toward +x by ang
        x += step * math.sin(ang)
        z -= step * math.cos(ang)
        spine.append((x, z, ang))
    h = top_len / 2

    def side(px, pz, a, off):
        # perpendicular to the spine (front = +off)
        return (px + off * math.cos(a), pz + off * math.sin(a))
    front = [side(px, pz, a, h) for px, pz, a in spine]
    back = [side(px, pz, a, -h) for px, pz, a in spine]
    mag = front + back[::-1]
    px, pz, a = spine[-1]
    ex, ez = px + plate * math.sin(a), pz - plate * math.cos(a)
    hp = h + plate_grow
    plate_pts = [side(px, pz, a, hp), side(ex, ez, a, hp), side(ex, ez, a, -hp), side(px, pz, a, -hp)]
    return mag, plate_pts


def notched_rail(L, x0, x1, z0, base_h, tooth_h, width, teeth, color='dark', name='rail'):
    """Top rail: one profile, square teeth along the top (chunky, few teeth). chamfer 0 keeps tris low."""
    pts = [(x0, z0), (x1, z0), (x1, z0 + base_h + tooth_h)]
    pitch = (x1 - x0) / teeth
    gap = pitch * 0.38
    zt, zb = z0 + base_h + tooth_h, z0 + base_h
    xs = x1
    for i in range(teeth - 1):
        xs = x1 - pitch * (i + 1)
        pts += [(xs + gap, zt), (xs + gap, zb), (xs, zb), (xs, zt)]
    pts += [(x0, zt)]
    return L.profile(pts, width, color=color, chamfer=0.0, name=name)


def bore_cap(L, x_tip, radius):
    """Dark disc at the muzzle so the bore reads from the front."""
    return L.tube(radius, 0.002, start=(x_tip - 0.0015, 0, B), color='darker', sides=8)


# ---------------------------------------------------------------------------------------------
def build(L):
    P = []
    # Parts below the upper receiver are raised 13 mm from the sheet so the grip top sits near the
    # origin (sheet bore-to-grip distance is taller than the contract's BORE_Z).

    # --- stock (collapsible M4 style, angled toe) + buffer tube ---------------------------------
    P.append(L.tube(0.0165, 0.060, start=(-0.124, 0, B), color='dark', sides=8, name='buffer'))
    P.append(L.profile([(-0.121, 0.054), (-0.263, 0.054), (-0.263, -0.079), (-0.221, -0.047), (-0.212, -0.044),
                        (-0.150, -0.018), (-0.145, 0.004), (-0.121, 0.008)],
                       0.040, color='body', chamfer=0.004, name='stock'))
    P.append(L.profile([(-0.277, 0.056), (-0.262, 0.056), (-0.262, -0.081), (-0.277, -0.081)],
                       0.044, color='dark', chamfer=0.003, name='buttpad'))
    P.append(L.box((0.022, 0.012, 0.010), center=(-0.178, 0, -0.026), color='dark', chamfer=0.0, name='lever'))

    # --- upper receiver + carry handle with rear sight ------------------------------------------
    P.append(L.profile([(-0.066, 0.004), (0.141, 0.004), (0.141, 0.066), (0.135, 0.071), (-0.060, 0.071),
                        (-0.066, 0.065)], 0.036, color='body', chamfer=0.004, name='upper'))
    # handle = one upside-down U (open at the bottom) + a flat base bar: no holes needed
    P.append(L.profile([(-0.037, 0.072), (-0.037, 0.108), (-0.029, 0.118), (0.130, 0.118), (0.138, 0.110),
                        (0.138, 0.072), (0.124, 0.072), (0.124, 0.102), (0.008, 0.102), (0.008, 0.072)],
                       0.022, color='dark', chamfer=0.002, name='carry_handle'))
    P.append(L.box((0.175, 0.026, 0.010), center=(0.050, 0, 0.075), color='dark', chamfer=0.002, name='handle_base'))
    P.append(L.tube(0.008, 0.032, start=(-0.020, -0.016, 0.101), axis='Y', color='dark', sides=8,
                    name='rs_drum'))
    for y in (-0.0075, 0.0075):
        P.append(L.box((0.016, 0.006, 0.008), center=(-0.024, y, 0.121), color='dark', chamfer=0.0, name='rs_ear'))
    P.append(L.box((0.010, 0.040, 0.008), center=(-0.068, 0, 0.064), color='dark', chamfer=0.0, name='charging'))
    # right side (-Y): ejection port + forward assist
    P.append(L.box((0.075, 0.003, 0.026), center=(0.085, -0.0185, 0.031), color='dark', chamfer=0.0, name='port'))
    P.append(L.tube(0.0075, 0.040, start=(-0.058, -0.019, 0.040), color='body', sides=6, name='fwd_assist'))

    # --- lower receiver with magwell + left-side controls (+Y, the player's view) -----------------
    P.append(L.profile([(-0.066, 0.012), (0.141, 0.012), (0.141, 0.000), (0.134, -0.034), (0.053, -0.034),
                        (0.050, -0.012), (-0.040, -0.012), (-0.060, -0.004), (-0.066, 0.004)],
                       0.034, color='body', chamfer=0.004, name='lower'))
    P.append(L.box((0.006, 0.003, 0.028), center=(0.058, 0.0180, 0.006), color='dark', chamfer=0.0, name='bolt_catch'))
    P.append(L.box((0.026, 0.003, 0.005), center=(0.046, 0.0180, -0.006), color='dark', chamfer=0.0, name='mag_release'))
    P.append(L.profile([(-0.030, -0.004), (-0.010, 0.000), (-0.010, 0.005), (-0.030, 0.003)], 0.003, y=0.0180,
                       color='dark', chamfer=0.0, name='selector'))
    # pistol grip (22 deg), trigger guard, trigger
    P.append(L.profile(grip_points((0.002, -0.010), 0.100, 0.046, 22,
                                   front=[(0.040, 0.004), (0.055, 0.0)], back_hump=0.006),
                       0.030, color='dark', chamfer=0.004, name='grip'))
    P.append(trigger_guard(L, 0.0, 0.054, -0.010, -0.040, round_front=0.006))
    P.append(trigger(L, 0.018, -0.011, length=0.022))

    # --- curved 30-rd magazine ----------------------------------------------------------------
    mag, plate = curved_mag((0.090, -0.028), 0.072, 0.128, 13, segs=3, plate=0.004, plate_grow=0.002)
    P.append(L.profile(mag, 0.026, color='accent', chamfer=0.003, name='mag'))
    P.append(L.profile(plate, 0.030, color='accent', chamfer=0.0015, name='mag_base'))

    # --- delta ring, fat handguard with a ribbed top strip, barrel ------------------------------
    P.append(L.tube(0.033, 0.019, start=(0.141, 0, B), color='dark', sides=8, name='delta_ring'))
    P.append(L.tube(0.0355, 0.133, start=(0.159, 0, B), color='body', sides=8, name='handguard'))
    P.append(L.tube(0.0355, 0.009, start=(0.292, 0, B), radius2=0.027, color='body', sides=8, name='hg_nose'))
    P.append(notched_rail(L, 0.168, 0.288, 0.0625, 0.004, 0.003, 0.020, 8, name='hg_rib'))
    P.append(L.tube(0.009, 0.252, start=(0.141, 0, B), color='dark', sides=8, name='barrel'))

    # --- A-frame front sight: base block + raked frame (open at the bottom) + post -------------
    P.append(L.profile([(0.300, 0.012), (0.346, 0.012), (0.346, 0.058), (0.300, 0.058)],
                       0.022, color='dark', chamfer=0.002, name='fs_base'))
    P.append(L.profile([(0.302, 0.056), (0.331, 0.108), (0.335, 0.112), (0.346, 0.112), (0.346, 0.056),
                        (0.339, 0.056), (0.339, 0.094), (0.313, 0.056)],
                       0.012, color='dark', chamfer=0.0, name='fs_frame'))
    P.append(L.box((0.004, 0.004, 0.010), center=(0.341, 0, 0.116), color='dark', chamfer=0.0, name='fs_post'))
    P.append(L.box((0.010, 0.008, 0.010), center=(0.340, 0, 0.006), color='dark', chamfer=0.0, name='bayonet_lug'))

    # --- flash hider: thin neck then a fat can, ends at max X ------------------------------------
    P.append(L.tube(0.011, 0.010, start=(0.391, 0, B), color='dark', sides=8, name='fh_neck'))
    P.append(L.tube(0.014, 0.042, start=(0.400, 0, B), color='dark', sides=8, name='flash_hider'))
    P.append(bore_cap(L, 0.4425, 0.008))
    return P
