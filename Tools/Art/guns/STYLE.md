# Gun models: style guide and contract

User decisions (do not change):
- **Shape:** each gun follows its real firearm (silhouette and main parts).
- **Look:** the art style takes its cue from the browser shooter *Shell Shockers*: low-poly, chunky, faceted, flat colours.
  - Take only the general qualities listed under "Look rules". Never copy its gun designs, names, egg theme or any of its assets.
  - The guns sit in our own cheerful toy/candy arenas.
- **Materials:** no brand names, logos, text or markings.
- **Names:** in-game names are "class + number" (步槍 1 …). Model files use the ids below.

## Look rules

1. **Low-poly and faceted.** Every face is flat-shaded (the build script does this).
   - Round parts are 6–10-sided prisms: barrels 8, scopes 10, revolver cylinder 6–8.
   - No smooth curves; curves are 3–6 straight segments.
2. **Chunky toy proportions.** Real silhouettes, but simplified and slightly exaggerated:
   - Barrels about 1.3× real thickness.
   - Magazines, sights, muzzle devices and stocks about 1.2× real.
   - Small details dropped (no screws, pins, text, knurling, tiny levers).
   - Each gun is about 8–25 big readable parts.
3. **Cut corners.** Boxes and profiles use a small chamfer (`chamfer=0.002–0.004`), so edges catch light like a toy. Never perfectly sharp, never rounded.
4. **Flat colours, 2–4 per gun.**
   - `body` is the gun's bright main colour: receiver, handguard or furniture.
   - `dark` is metal: barrel, sights, bolt, trigger, mag base.
   - `grip` is the pistol grip and pads.
   - Optionally `accent` (one small highlight: mag, stock pad or a stripe) or `metal` (light grey: bolt handle, revolver cylinder).
   - Wood guns (步槍 2 / AK, 霰彈槍 / 870, 手槍 2 / revolver) use `wood` / `wood_dark` for furniture.
   - No gradients and no textures.
5. **Readable from first person.**
   - The game shows the gun at the lower right of the screen, and the player mostly sees its top and left side from behind.
   - The rear sight, top rail or scope, and the back of the receiver must look good from there.
   - Keep the top line clean.
6. **Budget:** 300–1500 triangles per gun (pistols ≤ 800). The report prints `tris`.

## Contract (the game depends on this)

- Blender metres, **+X = muzzle**, **+Z = up**, +Y = left side. The model is symmetric about Y = 0 unless the real part sits on one side.
- **Origin (0,0,0) = shooting-hand grip point:** the top-front of the pistol grip, right behind the trigger.
  - Everything is built relative to it.
  - The pistol grip hangs below the origin (z < 0) and slopes back (−X) like the real one.
- **Bore line at Z = `L.BORE_Z` (0.035 m).** The barrel is centred on it, and the muzzle tip is the largest X of the model.
  - The receiver top sits a little above the bore and the grip below it.
  - If the real gun's bore is much higher above the hand (AK, M249), keep the bore at BORE_Z and let the grip go lower instead.
- The build script adds a muzzle marker at (max X, 0, BORE_Z). Set `MUZZLE = (x, y, z)` in the module only if that is wrong.

## Sizes (overall length incl. stock, metres; stylised ≈ 0.85 × real)

The trigger/grip (origin) sits at the real gun's grip position along the length.

| id | in-game | real reference | length | body colour | notes |
|---|---|---|---|---|---|
| AR | 步槍 1 | M4 carbine | 0.72 | `#ff7fb6` pink | collapsible stock, carry rail on top, curved 30-rd mag, short handguard, A-frame front sight |
| BR | 步槍 2 | AK-47 | 0.76 | wood `#b8743f` + dark | banana mag (strong curve), gas tube over barrel, fixed wood stock, front sight post, dust cover |
| Burst | 步槍 3 | FAMAS (bullpup) | 0.66 | `#9b7bff` violet | long carry handle along the whole top, mag behind the grip, short barrel, bullpup butt |
| SMG | 衝鋒槍 1 | MP5 | 0.56 | `#58c8ff` sky blue | slim curved mag, retractable stock (collapsed), drum front sight hood, cocking tube |
| Vector | 衝鋒槍 2 | Vector-style SMG | 0.54 | `#63e0b0` mint | angular boxy body, mag well below and in front of the grip, folding stock, top rail |
| LMG | 機槍 1 | M249 | 0.88 | `#d9455e` red | box mag below/side, folded bipod under the barrel, carry handle, heavy stock, feed cover |
| Shotgun | 霰彈槍 1 | 870-style pump | 0.86 | wood `#c98a4b` + dark | tube magazine under the barrel, pump forend, full stock, bead sight |
| DMR | 射手步槍 1 | M14 | 0.94 | `#f28c38` orange | long barrel, straight 20-rd mag, full stock, small scope on top |
| Sniper | 狙擊槍 1 | AWM-style | 1.02 | `#f2c94c` yellow | thumbhole stock, long fluted barrel with big muzzle brake, large scope, bolt handle (right side, −Y), folded bipod |
| Pistol | 手槍 1 | M1911 | 0.20 | `#ff9f43` orange | slide, hammer, grip safety, straight mag in grip |
| Revolver | 手槍 2 | single-action revolver | 0.27 | `#c08457` + `metal` | 6-shot cylinder, long barrel, curved grip, hammer, ejector rod |

## Workflow

- **Module.** Write `Tools/Art/guns/gun_<id>.py` with `COLORS = {...}` and `def build(L): return [parts]`. The helpers are in `gun_lib.py`:
  - `profile` (side silhouette extruded across Y), the main tool.
  - `top_profile`, `box`, `tube` (prisms along X/Y/Z), `ring`, `mirror_y`, `transform`.
- **Build and render:**

  ```
  "C:/Program Files/Blender Foundation/Blender 4.2/blender.exe" -b --factory-startup -P Tools/Art/guns/build_guns.py -- <id>
  ```

  This writes `Tools/Art/guns/preview/<id>_side.png` (right side, muzzle right), `_34.png`, `_top.png` and `_front.png`, and prints a `GUN {...}` line (tris, size, muzzle).
- **Check:** look at the PNGs, compare with the real gun, and iterate until it reads instantly as that gun in this style.
- **Ownership:** only edit your own `gun_<id>.py` files. `gun_lib.py` and `build_guns.py` are shared. If you need a new helper, put it in your own file.

## Conventions from the anchor guns

Set by `gun_AR.py` (M4, 1388 tris, 30 parts) and `gun_Pistol.py` (M1911, 660 tris, 22 parts). Match these.

**Shared helpers.** Import them instead of rewriting: `from gun_AR import grip_points, trigger_guard, trigger, curved_mag, notched_rail, bore_cap` (`build_guns.py` already puts this folder on `sys.path`).

**Chamfer by part size.**
- Big parts (receiver, stock, slide, frame, grip, mag): `chamfer=0.003–0.004`.
- Medium parts (≈1–2 cm, mag base, rear-sight base): `0.002`.
- Tiny parts (< 1 cm: ears, posts, levers, trigger, serrations, ports), rails and barrels: `0`.
- A chamfered part costs about 3–4× the tris of a sharp one (box: 44 vs 12; 8-point profile: ~92 vs ~24), so spend chamfer where it catches light.

**Barrels and round parts.**
- `tube(..., sides=8)`, chamfer 0.
- Rifle barrel `r ≈ 0.0095`. Muzzle device `≈ 1.3 × barrel r`. Handguard `≈ 2.7 × barrel r`, slight taper (`radius2`).
- A dark ring (`r + 0.003`, 1 cm long) at each end of the handguard.
- Muzzle ends with `bore_cap(L, x_tip, r)`: a `darker` disc so the bore reads from the front. It is the max-X vertex.

**Rails.** One `notched_rail` profile, chamfer 0, `dark`.
- Few chunky teeth (7 over 20 cm), 6 mm base + 6 mm teeth, 24 mm wide.
- Never model one slot per real slot.

**Sights** (`dark`, top of the gun about 0.06 m above the bore on rifles, 0.026 m on pistols):
- **Rear sight:** a base block plus two ear profiles at `y = ±0.0085` (the notch between them faces the player). Add a 6-sided `ring` peep for aperture sights.
- **Front sight:** a post between two wings (A-frame), or a single blade on pistols.

**Trigger group.**
- Origin = front of the grip.
- `trigger_guard(L, 0.0, ~0.06, z_top, z_bot)`: one concave U-profile with its open top buried in the receiver, and the bottom-front corner cut once.
- The trigger is a 7-point curved blade (rifles) or a plain thin box (1911).
- Guard: `dark` on rifles, `body` when it is part of the frame (pistols).

**Grip.**
- `grip_points(top_front, length, depth, angle)`, extruded 0.028 wide (rifle) or 0.020 frame + 0.027 panels (pistol).
- Rake: rifle 22°, 1911 18°.
- Keep the grip a bit narrower than the receiver so the buried top does not z-fight.

**Curved mags.**
- `curved_mag(top_center, top_len, depth, curve_deg, segs=3)` gives the mag outline and a base-plate outline (one faceted bend per segment).
- AR: 0.064 front-to-back, 0.10 deep, 20°. AK should use about 35–40°.
- Mag `accent`, base plate `dark` and 0.006 wider.

**Colours.**
- `body`: receiver, handguard, stock / slide, frame.
- `dark`: barrel, buffer tube, rail, sights, levers, trigger, mag base, ports.
- `grip`: pistol grip, butt pad, grip panels.
- `accent`: the magazine only.
- Right-side details (ejection port, forward assist) at `y = -(half width + 0.0005)`. Left side (the player's view) gets the levers.

```python
# AR lower: magwell is part of the lower profile; grip/guard/trigger hang off the origin
P.append(L.profile(grip_points((0.002, -0.002), 0.100, 0.036, 22,
                               front=[(0.030, 0.003), (0.045, 0.0)], back_hump=0.006),
                   0.028, color='grip', chamfer=0.004, name='grip'))
P.append(trigger_guard(L, 0.0, 0.060, 0.000, -0.028, round_front=0.006))
P.append(trigger(L, 0.024, -0.002, length=0.018))
mag, plate = curved_mag((0.095, -0.025), 0.064, 0.100, 20, segs=3)
P.append(L.profile(mag, 0.024, color='accent', chamfer=0.003, name='mag'))
P.append(L.profile(plate, 0.030, color='dark', chamfer=0.002, name='mag_base'))
```
