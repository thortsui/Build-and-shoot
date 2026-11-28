// Low-poly soldier: third-person characters (other players and bots) and first-person arms.
// Look follows Tools/Art/refs/character_soldier.png: dark grey helmet, tinted goggles, dark grey plate
// carrier with pouches, dark shoulder/elbow/knee pads, black gloves and boots, uniform in the player's colour.
// Everything is built in code from flat-shaded faceted pieces (one colour per face, like the guns and maps).
//
// Third person: one SkinnedMesh per character (rigid skinning, one bone per vertex, one draw call) plus the
// gun and two glove meshes. The bones are posed procedurally every frame: gait from the interpolated
// velocity, crouch, slide, jump, aim pitch, ADS, sprint, reload, recoil; arms and legs use 2-bone IK so both
// hands stay on the gun (right hand = grip = gun origin, left hand = handguard / around the pistol grip).
//
// Frames: character local space is metres, x = forward (aim yaw), y = up, z = right, origin on the ground
// between the feet. Gun local space: origin = grip, +x = muzzle, +y = up, +z = right side.

import * as THREE from 'three';

const { Vector3, Quaternion, Matrix4, Color } = THREE;
const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0), AZ = new Vector3(0, 0, 1);

// ------------------------------------------------------------------------------------------------
// Small math helpers
// ------------------------------------------------------------------------------------------------
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, tgt, rate, dt) => cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
/** Critically damped spring toward target (smooth start and stop, unlike plain exponential damping). */
function spring(o, key, target, w, dt) {
  const V = o._v || (o._v = {});
  let x = o[key], v = V[key] || 0;
  for (let left = dt; left > 1e-6;) {
    const h = Math.min(left, 1 / 120);
    v += (w * w * (target - x) - 2 * w * v) * h;
    x += v * h;
    left -= h;
  }
  o[key] = x; V[key] = v;
  return x;
}
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const qAxis = (axis, a, out = new Quaternion()) => out.setFromAxisAngle(axis, a);
/** Yaw in the game's sense (+ = turn right), pitch (+ = nose up), roll (+ = lean right). */
const qYaw = (a) => qAxis(AY, -a);
const qPitch = (a) => qAxis(AZ, a);
const qRoll = (a) => qAxis(AX, a);
const qMul = (...qs) => { const o = new Quaternion(); for (const q of qs) o.multiply(q); return o; };

/** Frame whose +x points from a to b, +y as close as possible to `hint`. */
const _fx = new Vector3(), _fy = new Vector3(), _fz = new Vector3(), _fm = new Matrix4();
function segQuat(a, b, hint, out) {
  _fx.subVectors(b, a).normalize();
  _fy.copy(hint).addScaledVector(_fx, -hint.dot(_fx));
  if (_fy.lengthSq() < 1e-8) _fy.set(0, 1, 0).addScaledVector(_fx, -_fx.y);
  _fy.normalize();
  _fz.crossVectors(_fx, _fy);
  _fm.makeBasis(_fx, _fy, _fz);
  return out.setFromRotationMatrix(_fm);
}

/** 2-bone IK: root S, wrist/ankle target T, bone lengths, bend toward `pole`. Writes the joint into outJ.
 *  stretch: allow the bones to grow (returned scale) so the end reaches the target. */
const _d = new Vector3(), _pd = new Vector3();
function ik2(S, T, l1, l2, pole, outJ, stretch) {
  _d.subVectors(T, S);
  let len = _d.length() || 1e-6;
  _d.divideScalar(len);
  let k = 1;
  const reach = (l1 + l2) * 0.999;
  if (len > reach) {
    if (stretch) k = Math.min(len / reach, 1.35);
    len = Math.min(len, reach * k);
  }
  const L1 = l1 * k, L2 = l2 * k;
  len = Math.max(len, Math.abs(L1 - L2) + 1e-4);
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _pd.subVectors(pole, S).addScaledVector(_d, -_pd.subVectors(pole, S).dot(_d));
  if (_pd.lengthSq() < 1e-10) _pd.set(0, -1, 0);
  _pd.normalize();
  outJ.copy(S).addScaledVector(_d, a).addScaledVector(_pd, h);
  return { k, end: new Vector3().copy(S).addScaledVector(_d, len) };
}

// ------------------------------------------------------------------------------------------------
// Faceted mesh builder
// ------------------------------------------------------------------------------------------------
class Builder {
  constructor() { this.p = []; this.c = []; this.s = []; this.m = new Matrix4(); this.bone = 0; }
  at(bone, m) { this.bone = bone; this.m = m || new Matrix4(); return this; }

  /** Rings of points (same count each) joined into a closed hull; faces turned outwards. */
  loft(rings, color, caps = true) {
    const col = new Color(color);
    const n = rings[0].length;
    const R = rings.map((r) => r.map((p) => p.clone().applyMatrix4(this.m)));
    const cen = new Vector3();
    let cnt = 0;
    for (const r of R) for (const p of r) { cen.add(p); cnt++; }
    cen.divideScalar(cnt);
    const e1 = new Vector3(), e2 = new Vector3(), mid = new Vector3();
    const tri = (a, b, c) => {
      e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
      if (e1.lengthSq() < 1e-14) return;
      mid.copy(a).add(b).add(c).divideScalar(3).sub(cen);
      if (e1.dot(mid) < 0) { const t = b; b = c; c = t; }
      for (const v of [a, b, c]) { this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); this.s.push(this.bone); }
    };
    for (let r = 0; r < R.length - 1; r++) {
      for (let i = 0; i < n; i++) {
        const a = R[r][i], b = R[r][(i + 1) % n], c = R[r + 1][(i + 1) % n], d = R[r + 1][i];
        tri(a, b, c); tri(a, c, d);
      }
    }
    if (caps) {
      for (const r of [R[0], R[R.length - 1]]) {
        const c0 = r.reduce((s, p) => s.add(p), new Vector3()).divideScalar(n);
        for (let i = 0; i < n; i++) tri(c0, r[i], r[(i + 1) % n]);
      }
    }
    return this;
  }

  /** Box with chamfered edges, centre c, size s (metres). */
  box(c, s, color, cut) {
    const hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2;
    cut = Math.min(cut ?? Math.min(s[0], s[1], s[2]) * 0.22, hy * 0.8, hx * 0.8, hz * 0.8);
    const oct = (y, ins) => {
      const a = hx - ins, b = hz - ins, k = Math.min(cut, a * 0.9, b * 0.9);
      return [[a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b], [a, -b + k]]
        .map(([x, z]) => new Vector3(c[0] + x, c[1] + y, c[2] + z));
    };
    return this.loft([oct(-hy, cut), oct(-hy + cut, 0), oct(hy - cut, 0), oct(hy, cut)], color);
  }

  /** Tapered n-sided tube along +x from x0 to x1 (radius r0 -> r1), cross-section scaled by sy/sz. */
  tube(x0, x1, r0, r1, color, n = 7, sy = 1, sz = 1) {
    const ring = (x, r) => Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return new Vector3(x, Math.cos(a) * r * sy, Math.sin(a) * r * sz);
    });
    const e0 = Math.min(r0 * 0.35, (x1 - x0) * 0.25), e1 = Math.min(r1 * 0.35, (x1 - x0) * 0.25);
    return this.loft([ring(x0, r0 * 0.72), ring(x0 + e0, r0), ring(x1 - e1, r1), ring(x1, r1 * 0.72)], color);
  }

  /** Stack of horizontal ellipses [y, rx, rz] (helmet dome etc.), centred at (cx, cz). */
  lathe(list, color, n = 10, cx = 0, cz = 0, caps = true) {
    const rings = list.map(([y, rx, rz]) => Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return new Vector3(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz);
    }));
    return this.loft(rings, color, caps);
  }

  geometry(skinned) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (skinned) {
      const n = this.s.length;
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = this.s[i]; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    }
    g.computeVertexNormals();
    return g;
  }
}

// ------------------------------------------------------------------------------------------------
// Look
// ------------------------------------------------------------------------------------------------
export const PAL = {
  vest: 0x4b515c, vestDark: 0x3c414b, pad: 0x525863, helmet: 0x5b616c, band: 0x2e3238,
  black: 0x1c1e22, sole: 0x111214, skin: 0xc48a60, lens: 0x18202b, lensRim: 0x24272c,
};
const shade = (hex, k) => new Color(hex).multiplyScalar(k).getHex();

// Bone indices of the third-person rig.
const B = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, uaR: 5, faR: 6, uaL: 7, faL: 8, thR: 9, shR: 10, ftR: 11, thL: 12, shL: 13, ftL: 14 };
const NB = 15;
// Segment lengths (m).
const UA = 0.29, FA = 0.26, TH = 0.45, SH = 0.44, ANKLE = 0.085;

function upperArm(b, team) {
  b.tube(-0.035, 0.09, 0.064, 0.06, team, 7);          // shoulder (deltoid)
  b.tube(0, UA, 0.056, 0.046, team, 7);
  b.tube(0.125, 0.16, 0.054, 0.053, PAL.band, 7);       // dark arm band
}
function foreArm(b, team) {
  b.tube(0, 0.235, 0.047, 0.038, team, 7);
  b.tube(-0.035, 0.055, 0.056, 0.054, PAL.pad, 7);      // elbow pad
  b.tube(0.195, FA + 0.018, 0.043, 0.046, PAL.black, 7); // glove cuff
}

/** Whole soldier for one uniform colour; vertices are in each bone's local frame. */
function buildBody(team) {
  const b = new Builder();
  const pants = team, pocket = shade(team, 0.82);
  // Pelvis (origin between the hip joints).
  b.at(B.pelvis);
  b.box([0, 0.025, 0], [0.23, 0.19, 0.34], pants);
  b.box([0, 0.118, 0], [0.25, 0.045, 0.355], PAL.band);   // belt
  b.box([0.01, -0.06, 0], [0.17, 0.09, 0.17], pants);
  b.box([-0.02, 0.09, 0.17], [0.09, 0.07, 0.035], PAL.vestDark); // hip pouch
  // Spine (abdomen).
  b.at(B.spine);
  b.box([0, 0.08, 0], [0.21, 0.19, 0.31], team);
  // Chest: shirt, plate carrier, pouches, straps, back plate, collar.
  b.at(B.chest);
  b.box([-0.01, 0.13, 0], [0.22, 0.26, 0.38], team);
  b.box([0.005, 0.1, 0], [0.29, 0.31, 0.355], PAL.vest);
  for (const z of [-0.095, 0, 0.095]) b.box([0.163, 0.0, z], [0.05, 0.11, 0.085], PAL.vestDark);
  b.box([0.158, 0.145, 0], [0.035, 0.085, 0.2], PAL.vestDark);
  b.box([0.17, 0.145, -0.045], [0.02, 0.05, 0.05], PAL.vest);
  for (const z of [-0.105, 0.105]) b.box([0, 0.245, z], [0.27, 0.035, 0.075], PAL.vest);
  b.box([-0.16, 0.11, 0], [0.035, 0.25, 0.28], PAL.vestDark);
  b.box([0.0, 0.262, 0], [0.13, 0.06, 0.165], team);
  // Neck.
  b.at(B.neck);
  b.box([0.01, 0.045, 0], [0.095, 0.11, 0.095], PAL.skin);
  // Head (origin at the top of the neck): face, helmet, goggles, chin strap.
  b.at(B.head);
  b.box([0.025, 0.085, 0], [0.165, 0.18, 0.145], PAL.skin);
  b.box([0.045, 0.0, 0], [0.11, 0.06, 0.115], PAL.skin);
  b.box([0.11, 0.06, 0], [0.03, 0.045, 0.032], PAL.skin);
  for (const z of [-0.078, 0.078]) b.box([0.0, 0.085, z], [0.04, 0.05, 0.02], PAL.skin);
  b.lathe([[0.108, 0.122, 0.116], [0.122, 0.131, 0.124], [0.18, 0.129, 0.121], [0.235, 0.1, 0.094], [0.266, 0.055, 0.05], [0.275, 0.018, 0.016]], PAL.helmet, 10, -0.008);
  b.box([-0.085, 0.09, 0], [0.06, 0.075, 0.2], PAL.helmet);
  b.lathe([[0.07, 0.1, 0.086], [0.1, 0.1, 0.086]], PAL.band, 10, 0.005, 0, false); // goggle strap
  b.box([0.093, 0.085, 0], [0.034, 0.064, 0.178], PAL.lensRim);
  b.box([0.106, 0.086, 0], [0.03, 0.048, 0.162], PAL.lens);
  for (const z of [-0.079, 0.079]) b.box([0.035, 0.035, z], [0.016, 0.1, 0.008], PAL.band);
  // Arms (x along the bone).
  b.at(B.uaR); upperArm(b, team);
  b.at(B.faR); foreArm(b, team);
  b.at(B.uaL); upperArm(b, team);
  b.at(B.faL); foreArm(b, team);
  // Legs: thigh / shin x runs down the leg, y = knee front, z = character right.
  for (const [th, sh, ft, side] of [[B.thR, B.shR, B.ftR, 1], [B.thL, B.shL, B.ftL, -1]]) {
    b.at(th);
    b.tube(-0.06, 0.06, 0.088, 0.086, pants, 7);
    b.tube(0, TH, 0.084, 0.064, pants, 7);
    b.box([0.22, 0.0, side * 0.074], [0.14, 0.1, 0.04], pocket);
    b.at(sh);
    b.tube(0, SH, 0.064, 0.05, pants, 7);
    b.tube(0.015, 0.065, 0.068, 0.066, PAL.band, 7);
    b.box([0.035, 0.06, 0], [0.13, 0.045, 0.115], PAL.pad);
    b.tube(0.26, SH + 0.03, 0.058, 0.058, PAL.black, 7); // boot shaft
    b.at(ft);
    b.box([0.0, 0.0, 0], [0.12, 0.085, 0.115], PAL.black);
    b.box([0.05, -0.04, 0], [0.25, 0.085, 0.115], PAL.black, 0.02);
    b.box([0.05, -0.077, 0], [0.265, 0.018, 0.12], PAL.sole, 0.006);
  }
  return b.geometry(true);
}

// ------------------------------------------------------------------------------------------------
// Gloves (gun-local, attached to the gun) and the per-gun hand table
// ------------------------------------------------------------------------------------------------
// Support (left) hand per gun: lx = where it holds the handguard (m from the grip), mag = magazine
// [x, y] the hand goes to while reloading. Pistols are held two-handed around the grip.
export const GUN_HANDS = {
  AR: { lx: 0.22, mag: [0.09, -0.1] },
  BR: { lx: 0.22, mag: [0.11, -0.11] },
  Burst: { lx: 0.16, mag: [-0.1, -0.1] },
  SMG: { lx: 0.15, mag: [0.07, -0.09] },
  Vector: { lx: 0.13, mag: [0.065, -0.09] },
  LMG: { lx: 0.27, mag: [0.09, -0.1] },
  Shotgun: { lx: 0.3, mag: [0.12, -0.02] },
  DMR: { lx: 0.27, mag: [0.12, -0.1] },
  Sniper: { lx: 0.27, mag: [0.1, -0.07] },
  Pistol: { pistol: true, mag: [-0.035, -0.095] },
  Revolver: { pistol: true, mag: [0.03, 0.0] },
};

/** Where the support hand sits on this gun: handguard bottom (ly) and half width (hw) at lx, from the mesh. */
export function gunHandInfo(id, obj) {
  const t = GUN_HANDS[id] || { lx: Math.max(0.1, (obj.userData.length || 0.4) * 0.45), mag: [0.08, -0.08] };
  const info = { lx: t.lx || 0, mag: t.mag, pistol: !!t.pistol, ly: 0.0, hw: 0.028 };
  if (info.pistol) return info;
  let minY = Infinity, maxZ = 0;
  const v = new Vector3();
  obj.updateMatrixWorld(true);
  const inv = new Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const m = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (Math.abs(v.x - info.lx) > 0.015 || v.y < -0.05 || v.y > 0.06) continue;
      if (v.y < minY) minY = v.y;
    }
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (Math.abs(v.x - info.lx) > 0.015 || v.y < minY || v.y > minY + 0.045) continue;
      maxZ = Math.max(maxZ, Math.abs(v.z));
    }
  });
  if (Number.isFinite(minY)) info.ly = clamp(minY, -0.04, 0.03);
  info.hw = clamp(maxZ || 0.028, 0.017, 0.045);
  return info;
}

const GRIP = new Matrix4().makeRotationZ(-0.38); // the pistol grip rakes back ~22 degrees
/** Right glove around the pistol grip (gun origin). wrist = where the forearm ends (gun-local). */
function buildRightHand() {
  const b = new Builder();
  const K = PAL.black;
  b.at(0, GRIP);
  b.box([-0.022, -0.045, 0.026], [0.07, 0.08, 0.022], K);
  b.box([-0.055, -0.05, 0.004], [0.032, 0.085, 0.05], K);
  for (let i = 0; i < 3; i++) {
    const y = -0.032 - 0.021 * i;
    b.box([0.008, y, 0.004], [0.025, 0.019, 0.052], K);
    b.box([-0.012, y, -0.022], [0.03, 0.018, 0.016], K);
  }
  b.box([-0.025, -0.004, -0.022], [0.05, 0.019, 0.019], K);
  b.box([-0.085, -0.07, 0.02], [0.05, 0.065, 0.065], K);
  b.at(0);
  b.box([0.022, -0.014, 0.02], [0.05, 0.017, 0.017], K); // trigger finger
  return { geo: b.geometry(false), wrist: new Vector3(-0.1, -0.075, 0.02).applyMatrix4(GRIP) };
}

/** Left glove: under the handguard (rifles) or wrapped around the right hand (pistols). Frame = support frame. */
function buildLeftHand(info) {
  const b = new Builder();
  const K = PAL.black;
  if (info.pistol) {
    b.box([-0.015, -0.05, -0.036], [0.07, 0.075, 0.022], K);
    for (let i = 0; i < 3; i++) b.box([0.02, -0.035 - 0.02 * i, -0.008], [0.02, 0.018, 0.058], K);
    b.box([0.028, 0.0, -0.023], [0.05, 0.018, 0.018], K);
    b.box([-0.06, -0.075, -0.05], [0.05, 0.06, 0.06], K);
    return { geo: b.geometry(false), wrist: new Vector3(-0.085, -0.085, -0.06), local: new Matrix4() };
  }
  const hw = info.hw;
  b.box([-0.005, -0.014, -0.006], [0.085, 0.026, 2 * hw + 0.012], K);
  for (let i = 0; i < 4; i++) b.box([-0.035 + 0.023 * i, 0.012, hw + 0.009], [0.019, 0.05, 0.017], K);
  b.box([0.01, 0.006, -hw - 0.01], [0.055, 0.019, 0.019], K);
  b.box([-0.05, -0.025, -hw * 0.5], [0.04, 0.04, hw + 0.03], K);
  b.box([-0.075, -0.035, -hw], [0.05, 0.06, 0.06], K);
  return { geo: b.geometry(false), wrist: new Vector3(-0.1, -0.04, -hw - 0.01), local: new Matrix4().makeTranslation(info.lx, info.ly, 0) };
}

/** Shared geometry and materials (one per renderer). */
export class AvatarKit {
  constructor() {
    this.bodies = new Map();
    this.fpArms = new Map();
    this.hands = new Map();
    this.rightHand = buildRightHand();
    this.gloveMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, metalness: 0 });
    this.bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0 });
  }
  body(color) {
    if (!this.bodies.has(color)) this.bodies.set(color, buildBody(color));
    return this.bodies.get(color);
  }
  /** Non-skinned arm pieces (first person). */
  arms(color) {
    if (!this.fpArms.has(color)) {
      const ua = new Builder(); upperArm(ua, color);
      const fa = new Builder(); foreArm(fa, color);
      this.fpArms.set(color, { ua: ua.geometry(false), fa: fa.geometry(false) });
    }
    return this.fpArms.get(color);
  }
  handsFor(id, info) {
    const key = id + '|' + (info ? `${info.lx}|${info.ly.toFixed(3)}|${info.hw.toFixed(3)}|${info.pistol}` : '');
    if (!this.hands.has(key)) this.hands.set(key, { R: this.rightHand, L: buildLeftHand(info || { lx: 0.2, ly: 0, hw: 0.028, pistol: false }) });
    return this.hands.get(key);
  }
}

// ------------------------------------------------------------------------------------------------
// Pose helpers shared by third and first person
// ------------------------------------------------------------------------------------------------
/** Gait: phase in cycles; returns per-foot offset along the move direction and lift. d = stance share. */
function footCycle(p, A, H, d, run = 0) {
  p -= Math.floor(p);
  if (p < d) return { x: A * (1 - (2 * p) / d), y: 0, s: -1 };
  const s = (p - d) / (1 - d);
  // Running: the heel kicks up behind before the leg swings through.
  const kick = run * H * 0.9 * Math.sin(Math.PI * clamp(s * 1.7, 0, 1));
  return { x: A * (-1 + 2 * sstep(0.2 * run, 1, s)), y: H * Math.sin(Math.PI * s) + kick, s };
}

/** Left-hand reload path: 0 = on the gun, then to the mag, pouch, back to the mag, back to the gun. */
function reloadKeys(p) {
  // [t, key]: 0 = support grip, 1 = magazine, 2 = pouch
  const K = [[0, 0], [0.14, 1], [0.28, 1], [0.46, 2], [0.56, 2], [0.74, 1], [0.84, 1], [0.95, 0]];
  if (p <= 0 || p >= 1) return [0, 0, 0];
  for (let i = 0; i < K.length - 1; i++) {
    const [t0, a] = K[i], [t1, b] = K[i + 1];
    if (p <= t1) return [a, b, sstep(t0, t1, p)];
  }
  return [0, 0, 0];
}

const _m1 = new Matrix4(), _m2 = new Matrix4(), _v1 = new Vector3(), _q1 = new Quaternion();
/** Blend two transforms (pos, quat) into out. */
function blendXf(pa, qa, pb, qb, k, outP, outQ) {
  outP.lerpVectors(pa, pb, k);
  outQ.slerpQuaternions(qa, qb, k);
}

// ------------------------------------------------------------------------------------------------
// Third-person character
// ------------------------------------------------------------------------------------------------
export class Avatar {
  /** kit: AvatarKit. The renderer adds `root` to the character group (capsule centre). */
  constructor(kit) {
    this.kit = kit;
    this.root = new THREE.Group();
    this.bones = [];
    for (let i = 0; i < NB; i++) { const bn = new THREE.Bone(); this.bones.push(bn); this.root.add(bn); }
    this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new Matrix4()));
    this.mat = kit.bodyMat.clone();
    this.color = null;
    this.mesh = null;
    this.gun = new THREE.Group();     // gun model is children[0] (render.js muzzleOf relies on it)
    this.root.add(this.gun);
    this.handR = new THREE.Mesh(kit.rightHand.geo, kit.gloveMat);
    this.handL = new THREE.Mesh(kit.rightHand.geo, kit.gloveMat);
    this.handR.castShadow = this.handL.castShadow = true;
    this.root.add(this.handL);
    this.gunId = null;
    this.hands = null;
    this.reset();
  }

  reset() {
    this.t = null;
    this.prevYaw = null;
    this.legRel = 0;
    this.turning = false;
    this.phase = 0;
    this.sv = new Vector3();       // smoothed velocity (aim frame, m/s): x fwd, z right, y up
    this.crouch = 0; this.aim = 0; this.sprint = 0; this.slide = 0; this.air = 0;
    this.dip = 0; this.dipV = 0;
    this.wasGrounded = true;
    this.lastVz = 0;
    this.recoil = 0; this.recoilS = 0;
    this.reloadP = 0; this.reloadW = 0;
    this.feetY = null;
    this._v = {};
    this.fresh = true;
  }

  setColor(hex) {
    if (this.color === hex) return;
    this.color = hex;
    const geo = this.kit.body(hex);
    if (this.mesh) { this.root.remove(this.mesh); }
    this.mesh = new THREE.SkinnedMesh(geo, this.mat);
    this.mesh.castShadow = true;
    this.mesh.bind(this.skeleton, new Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new Vector3(0, 0.9, 0), 1.3);
    this.mesh.frustumCulled = true;
    this.root.add(this.mesh);
  }

  /** gunObj: a gun object from Renderer.gunMesh (userData.hands = gunHandInfo). */
  setGun(id, gunObj) {
    this.gun.clear();
    this.gun.add(gunObj);
    this.gunObj = gunObj;
    this.gunId = id;
    this.info = gunObj.userData.hands || gunHandInfo(id, gunObj);
    this.hands = this.kit.handsFor(id, this.info);
    this.handR.geometry = this.hands.R.geo;
    this.handL.geometry = this.hands.L.geo;
    this.gun.add(this.handR);
  }

  fired() { this.recoil = Math.min(1.6, this.recoil + 1); }

  /**
   * s: { vel: {x,y,z} UE cm/s, yaw, pitch (deg), cr, sl, g, ad, sp, rl (0..1 progress), rlT (s), prot, feetZ (m, three y) }
   * groupY: the character group's three y (capsule centre), t: seconds.
   */
  update(s, groupY, t) {
    const dt = this.t == null ? 1 / 60 : clamp(t - this.t, 0, 0.1);
    this.t = t;
    const yawR = ((s.yaw || 0) * Math.PI) / 180;
    const pitch = clamp(((s.pitch || 0) * Math.PI) / 180, -1.2, 1.3);
    // ---- velocity in the aim frame ----
    const vx = (s.vel ? s.vel.x : 0) / 100, vy = (s.vel ? s.vel.y : 0) / 100, vz = (s.vel ? s.vel.z : 0) / 100;
    const cy = Math.cos(yawR), sy = Math.sin(yawR);
    const fwd = vx * cy + vy * sy, right = -vx * sy + vy * cy;
    if (this.fresh) { this.sv.set(fwd, vz, right); this.prevYaw = yawR; this.crouch = s.cr ? 1 : 0; this.aim = s.ad ? 1 : 0; }
    spring(this.sv, 'x', fwd, 11, dt);
    spring(this.sv, 'z', right, 11, dt);
    this.sv.y = vz;
    const speed = Math.hypot(this.sv.x, this.sv.z);
    const grounded = s.g !== 0 && s.g !== false;
    const moveAmt = sstep(0.15, 1.2, speed) * (grounded ? 1 : 0.3);
    const run = sstep(2.5, 6.5, speed);
    // ---- smoothed state blends ----
    spring(this, 'crouch', s.cr && !s.sl ? 1 : 0, 13, dt);
    spring(this, 'slide', s.sl ? 1 : 0, 14, dt);
    spring(this, 'aim', s.ad ? 1 : 0, 16, dt);
    const sprinting = s.sp != null ? !!s.sp : (speed > 5.6 && this.sv.x > 3.5 && !s.ad);
    spring(this, 'sprint', sprinting && grounded ? 1 : 0, 11, dt);
    spring(this, 'air', grounded ? 0 : 1, grounded ? 18 : 11, dt);
    // Landing dip (spring).
    if (grounded && !this.wasGrounded && !this.fresh) this.dipV -= Math.min(1.6, Math.max(0.3, -this.lastVz * 0.22));
    this.wasGrounded = grounded;
    this.lastVz = vz;
    this.dipV += (-170 * this.dip - 2 * Math.sqrt(170) * this.dipV) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.2, 0.05);
    // Recoil impulse -> smoothed kick.
    this.recoil *= Math.exp(-11 * dt);
    this.recoilS = damp(this.recoilS, this.recoil, 40, dt);
    // Reload: follow the reported progress, advance it locally between snapshots.
    const rl = s.rl || 0;
    if (rl > 0) {
      const rate = 1 / Math.max(0.3, s.rlT || 2);
      this.reloadP = Math.abs(this.reloadP - rl) > 0.2 || this.reloadP === 0 ? rl : Math.min(1, this.reloadP + rate * dt);
    } else this.reloadP = 0;
    const rlEnv = this.reloadP > 0 ? sstep(0, 0.12, this.reloadP) * (1 - sstep(0.88, 1, this.reloadP)) : 0;
    spring(this, 'reloadW', rlEnv, 16, dt);

    // ---- lower body yaw (legs) relative to the aim ----
    const dYaw = this.fresh ? 0 : wrapPi(yawR - this.prevYaw);
    this.prevYaw = yawR;
    this.legRel = wrapPi(this.legRel - dYaw);
    let turnRate = 0;
    const prevLeg = this.legRel;
    if (this.slide > 0.5 || moveAmt > 0.2) {
      this.turning = false;
      let tgt = 0;
      if (speed > 0.3) {
        const m = Math.atan2(this.sv.z, this.sv.x);
        tgt = Math.abs(m) <= 1.9 ? clamp(m, -0.75, 0.75) : clamp(wrapPi(m - Math.PI), -0.75, 0.75);
      }
      spring(this, 'legRel', tgt * Math.min(1, moveAmt * 1.5), 10, dt);
    } else {
      if (Math.abs(this.legRel) > 0.8) this.turning = true;
      if (this.turning) {
        spring(this, 'legRel', 0, 9, dt);
        if (Math.abs(this.legRel) < 0.06) this.turning = false;
      }
    }
    this.legRel = clamp(this.legRel, -1.25, 1.25);
    turnRate = Math.abs(this.legRel - prevLeg) / Math.max(dt, 1e-3);

    // ---- gait phase ----
    const c = this.crouch, sl = this.slide;
    const stepLen = clamp((0.34 + 0.145 * speed) * (1 - 0.3 * c), 0.3, 1.35);
    if (grounded && sl < 0.5) this.phase += (dt * speed) / (2 * stepLen);
    const turnAmt = sstep(0.3, 2.5, turnRate) * (1 - moveAmt);
    this.phase += dt * turnAmt * 1.6;
    const ph = this.phase;
    const duty = lerp(0.56, 0.4, run);
    const A = duty * stepLen * moveAmt;
    const H = (0.07 + 0.11 * run) * moveAmt * (1 - 0.45 * c) + 0.06 * turnAmt;

    // ---- pelvis and spine ----
    const lean = clamp(this.sv.x * 0.04, -0.12, 0.3) * (1 - sl) + 0.12 * this.sprint;
    const side = clamp(this.sv.z * 0.025, -0.15, 0.15) * (1 - sl);
    const bob = (0.012 + 0.03 * run) * moveAmt * Math.cos(4 * Math.PI * (ph - duty / 2)) * (1 - sl);
    const sway = 0.018 * Math.sin(2 * Math.PI * ph) * moveAmt * (1 - run) * (1 - sl);
    const breathe = 0.004 * Math.sin(t * 1.9);
    let pelvisY = lerp(0.99, 0.36, c);
    pelvisY = lerp(pelvisY, 0.36, sl) - bob * 0.9 + this.dip;
    const pelvisX = lerp(0, -0.07, c) + lerp(0, -0.08, sl);
    const crouchLean = 0.55 * c;
    const slideBack = -0.38 * sl;
    const twist = 0.13 * Math.sin(2 * Math.PI * ph) * moveAmt * (1 - sl);
    const pelvisP = new Vector3(pelvisX, pelvisY, sway);
    const pelvisQ = qMul(qYaw(this.legRel + twist), qPitch(-lean * 0.3 - crouchLean * 0.2 - slideBack * 0.3), qRoll(side * 0.4));
    const spineP = new Vector3(0, 0.09, 0).applyQuaternion(pelvisQ).add(pelvisP);
    const spineQ = qMul(qYaw(this.legRel * 0.5 + twist * 0.3), qPitch(-lean * 0.5 - crouchLean * 0.5 - slideBack * 0.6 + pitch * 0.15), qRoll(side * 0.7));
    const chestP = new Vector3(0, 0.14, 0).applyQuaternion(spineQ).add(spineP);
    chestP.y += breathe;
    const adsTilt = 0.1 * this.aim;
    const chestQ = qMul(qYaw(this.legRel * 0.12 - twist * 0.35), qPitch(-lean * 0.6 - crouchLean - slideBack + pitch * 0.38), qRoll(side + adsTilt * 0.4));
    const neckP = new Vector3(0, 0.26, 0).applyQuaternion(chestQ).add(chestP);
    const neckQ = qMul(qPitch(pitch * 0.55 - lean * 0.2 - crouchLean * 0.4), qRoll(adsTilt * 0.6));
    const headP = new Vector3(0, 0.085, 0).applyQuaternion(neckQ).add(neckP);
    const headQ = qMul(qPitch(pitch * 0.92), qRoll(adsTilt * 1.4));

    // ---- gun frame ----
    const info = this.info || { pistol: false, lx: 0.2, ly: 0, hw: 0.028, mag: [0.08, -0.08] };
    const sightY = (this.gunObj && this.gunObj.userData.sightY) || 0.08;
    const pivot = new Vector3(0, 0.25, 0).applyQuaternion(chestQ).add(chestP); // between the shoulders
    const aimQ = qPitch(pitch);
    const P = info.pistol;
    const hipPos = P ? new Vector3(0.36, -0.08, 0.04) : new Vector3(0.27, -0.13, 0.1);
    const adsPos = P ? new Vector3(0.42, 0.155 - sightY, 0.0) : new Vector3(0.2, 0.158 - sightY, 0.04);
    const sprPos = P ? new Vector3(0.2, -0.26, 0.1) : new Vector3(0.2, -0.24, 0.07);
    const sprQ = P ? qPitch(-1.05) : qMul(qAxis(AY, 0.55), qPitch(-0.5), qRoll(0.35));
    const rlPos = P ? new Vector3(0.28, -0.12, 0.02) : new Vector3(0.23, -0.16, 0.05);
    const rlQ = qMul(qRoll(0.6), qPitch(0.18));
    const gp = new Vector3().lerpVectors(hipPos, adsPos, this.aim);
    const gq = new Quaternion();
    const spr = this.sprint * (1 - this.aim);
    gp.lerp(sprPos, spr);
    gq.slerp(sprQ, spr);
    gp.lerp(rlPos, this.reloadW);
    gq.slerp(rlQ, this.reloadW);
    // crouch walk: gun a little lower, slide: gun pulled in
    gp.y -= 0.02 * c * (1 - this.aim);
    // gait bob / sprint pump, recoil
    gp.y += 0.012 * Math.sin(4 * Math.PI * ph) * moveAmt * (1 - 0.7 * this.aim);
    gq.multiply(qRoll(0.1 * Math.sin(2 * Math.PI * ph) * this.sprint));
    gp.x -= 0.045 * this.recoilS;
    gp.y += 0.008 * this.recoilS;
    gq.premultiply(qPitch(0.16 * this.recoilS));
    const gunP = gp.applyQuaternion(aimQ).add(pivot);
    const gunQ = aimQ.clone().multiply(gq);
    this.gun.position.copy(gunP);
    this.gun.quaternion.copy(gunQ);

    // ---- left hand (on the gun, or travelling during a reload) ----
    const gunM = _m1.compose(gunP, gunQ, new Vector3(1, 1, 1));
    const hands = this.hands || this.kit.handsFor('', null);
    const supM = new Matrix4().multiplyMatrices(gunM, hands.L.local);
    const lp = new Vector3(), lq = new Quaternion(), tmpS = new Vector3();
    supM.decompose(lp, lq, tmpS);
    if (this.reloadP > 0) {
      const magM = new Matrix4().multiplyMatrices(gunM, new Matrix4().compose(new Vector3(info.mag[0] - 0.01, info.mag[1] - 0.02, 0), qRoll(-0.3), new Vector3(1, 1, 1)));
      const mp = new Vector3(), mq = new Quaternion();
      magM.decompose(mp, mq, tmpS);
      const pouchP = new Vector3(0.17, 0.0, -0.1).applyQuaternion(chestQ).add(chestP);
      const pouchQ = qMul(chestQ, qPitch(-1.2));
      const keys = [[lp.clone(), lq.clone()], [mp, mq], [pouchP, pouchQ]];
      const [a, b2, k] = reloadKeys(this.reloadP);
      blendXf(keys[a][0], keys[a][1], keys[b2][0], keys[b2][1], k, lp, lq);
    }
    this.handL.position.copy(lp);
    this.handL.quaternion.copy(lq);
    const wristL = hands.L.wrist.clone().applyQuaternion(lq).add(lp);
    const wristR = hands.R.wrist.clone().applyMatrix4(gunM);

    // ---- arms (IK from the shoulders) ----
    const shR = new Vector3(-0.01, 0.23, 0.185).applyQuaternion(chestQ).add(chestP);
    const shL = new Vector3(-0.01, 0.23, -0.185).applyQuaternion(chestQ).add(chestP);
    const poleR = new Vector3(lerp(-0.1, -0.05, this.aim), lerp(-0.6, -0.25, this.aim), lerp(0.3, 0.6, this.aim)).applyQuaternion(chestQ).add(shR);
    const poleL = new Vector3(-0.05, -0.6, -0.35).applyQuaternion(chestQ).add(shL);
    this.setArm(B.uaR, B.faR, shR, wristR, poleR);
    this.setArm(B.uaL, B.faL, shL, wristL, poleL);

    // ---- legs ----
    const legQ = qYaw(this.legRel);
    const md = new Vector3(this.sv.x, 0, this.sv.z);
    if (md.lengthSq() > 1e-6) md.normalize();
    md.applyQuaternion(qYaw(-this.legRel)); // move direction in the leg frame
    md.z *= 0.75;
    const feet = [];
    for (const [sd, off] of [[1, 0], [-1, 0.5]]) {
      const fc = footCycle(ph + off, A, H, duty, run * moveAmt);
      // Stand: feet under the hips; crouch: right foot back, left forward (kneeling-ish squat).
      const base = new Vector3(lerp(0.01, sd > 0 ? -0.08 : 0.12, c), ANKLE, sd * lerp(0.11, 0.15, c));
      const p = base.clone().addScaledVector(md, fc.x);
      p.y += fc.y;
      let pitchF = fc.s >= 0 ? -0.5 * Math.sin(2 * Math.PI * fc.s) * moveAmt : 0;
      // Airborne: knees up, one leg ahead of the other.
      if (this.air > 0.01) {
        const ap = new Vector3(sd > 0 ? 0.14 : -0.1, Math.max(ANKLE, pelvisY - 0.62 - (sd > 0 ? 0 : 0.06)), sd * 0.12);
        p.lerp(ap, this.air);
        pitchF = lerp(pitchF, sd > 0 ? 0.2 : -0.4, this.air);
      }
      // Slide: lead leg out in front, the other folded under.
      if (sl > 0.01) {
        const sp2 = sd > 0 ? new Vector3(0.62, ANKLE + 0.03, 0.1) : new Vector3(-0.02, ANKLE, -0.17);
        p.lerp(sp2, sl);
        pitchF = lerp(pitchF, sd > 0 ? 0.5 : -0.2, sl);
      }
      // Crouch: the back foot rests on its toes.
      if (c > 0.01 && sd > 0) { p.y += 0.04 * c * (1 - moveAmt); pitchF += -0.6 * c * (1 - moveAmt); }
      feet.push({ p: p.applyQuaternion(legQ), pitchF, sd });
    }
    for (const f of feet) {
      const hip = new Vector3(0, -0.035, f.sd * 0.1).applyQuaternion(pelvisQ).add(pelvisP);
      const knee = new Vector3();
      const kneeDir = new Vector3(1, 0.1, f.sd * 0.12);
      if (sl > 0.01 && f.sd < 0) kneeDir.set(lerp(1, 0.2, sl), lerp(0.1, -0.6, sl), -0.3 * sl - 0.12);
      const pole = kneeDir.applyQuaternion(legQ).multiplyScalar(0.6).add(hip);
      const r = ik2(hip, f.p, TH, SH, pole, knee, false);
      const [th, sh, ft] = f.sd > 0 ? [B.thR, B.shR, B.ftR] : [B.thL, B.shL, B.ftL];
      const fwdHint = new Vector3().subVectors(pole, hip);
      this.setSeg(th, hip, knee, fwdHint);
      this.setSeg(sh, knee, r.end, fwdHint);
      const fb = this.bones[ft];
      fb.position.copy(r.end);
      fb.quaternion.copy(qMul(legQ, qYaw(f.sd * 0.12), qPitch(f.pitchF)));
      fb.scale.set(1, 1, 1);
    }
    // ---- torso bones ----
    this.setBone(B.pelvis, pelvisP, pelvisQ);
    this.setBone(B.spine, spineP, spineQ);
    this.setBone(B.chest, chestP, chestQ);
    this.setBone(B.neck, neckP, neckQ);
    this.setBone(B.head, headP, headQ);

    // ---- feet on the ground: smooth steps up/down, follow jumps exactly ----
    if (s.feetY != null) {
      if (this.feetY == null || !grounded || Math.abs(s.feetY - this.feetY) > 0.6) this.feetY = s.feetY;
      else this.feetY = damp(this.feetY, s.feetY, 18, dt);
      this.root.position.y = this.feetY - groupY;
    }
    // Spawn protection pulse.
    const pulse = s.prot ? 0.5 + 0.5 * Math.sin(t * 20) : 0;
    this.mat.emissive.setRGB(pulse * 0.55, pulse * 0.55, pulse * 0.55);
    this.fresh = false;
  }

  setBone(i, p, q) { const b = this.bones[i]; b.position.copy(p); b.quaternion.copy(q); b.scale.set(1, 1, 1); }
  setSeg(i, a, b, hint) {
    const bn = this.bones[i];
    bn.position.copy(a);
    segQuat(a, b, hint, bn.quaternion);
    bn.scale.set(1, 1, 1);
  }
  setArm(ua, fa, S, W, pole) {
    const E = new Vector3();
    const r = ik2(S, W, UA, FA, pole, E, true);
    const hint = new Vector3().subVectors(E, S).cross(new Vector3().subVectors(W, S)).cross(new Vector3().subVectors(E, S));
    const b1 = this.bones[ua], b2 = this.bones[fa];
    b1.position.copy(S); segQuat(S, E, hint.lengthSq() > 1e-9 ? hint : AY, b1.quaternion); b1.scale.set(r.k, 1, 1);
    b2.position.copy(E); segQuat(E, r.end, hint.lengthSq() > 1e-9 ? hint : AY, b2.quaternion); b2.scale.set(r.k, 1, 1);
  }
}

// ------------------------------------------------------------------------------------------------
// First-person arms and gun motion
// ------------------------------------------------------------------------------------------------
export class FPArms {
  /** camera: THREE camera; holder: the first-person gun group (child of the camera). */
  constructor(kit, camera, holder) {
    this.kit = kit;
    this.camera = camera;
    this.holder = holder;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0 });
    this.parts = {};
    for (const k of ['uaR', 'faR', 'uaL', 'faL']) {
      const m = new THREE.Mesh(kit.arms(PAL.vest).ua, this.mat);
      m.frustumCulled = false;
      camera.add(m);
      this.parts[k] = m;
    }
    this.handR = new THREE.Mesh(kit.rightHand.geo, kit.gloveMat);
    this.handL = new THREE.Mesh(kit.rightHand.geo, kit.gloveMat);
    this.handR.frustumCulled = this.handL.frustumCulled = false;
    camera.add(this.handL);
    this.color = null;
    this.gunId = null;
    this.reset();
  }

  reset() {
    this.phase = 0; this.move = 0; this.sprint = 0; this.crouch = 0; this.air = 0;
    this.lookYaw = 0; this.lookPitch = 0; this.prevYaw = null; this.prevPitch = null;
    this.airY = 0; this.dip = 0; this.dipV = 0; this.wasGrounded = true; this.lastVz = 0;
    this.recoil = 0; this.recoilS = 0; this.lastShot = null; this.reloadW = 0; this.slide = 0;
    this._v = {};
  }

  setColor(hex) {
    if (this.color === hex) return;
    this.color = hex;
    const g = this.kit.arms(hex);
    this.parts.uaR.geometry = this.parts.uaL.geometry = g.ua;
    this.parts.faR.geometry = this.parts.faL.geometry = g.fa;
  }

  setGun(id, gunObj) {
    this.gunId = id;
    this.gunObj = gunObj;
    this.info = gunObj.userData.hands || gunHandInfo(id, gunObj);
    this.hands = this.kit.handsFor(id, this.info);
    this.handR.geometry = this.hands.R.geo;
    this.handL.geometry = this.hands.L.geo;
    this.holder.add(this.handR);
  }

  setVisible(on) {
    for (const m of Object.values(this.parts)) m.visible = on;
    this.handL.visible = on;
    this.handR.visible = on;
  }

  /**
   * Pose the first-person gun holder and the arms.
   * base: { hip: Vector3, ads: Vector3 } camera-space holder positions; aim 0..1.
   * st: { dt, t, speed (m/s), sprint, grounded, crouched, sliding, vz (m/s), reload 0..1, shot (time of last shot), yaw, pitch (deg) }
   */
  update(base, aim, st) {
    const dt = clamp(st.dt ?? 1 / 60, 0, 0.1);
    const t = st.t ?? 0;
    const info = this.info || { pistol: false, lx: 0.2, ly: 0, hw: 0.028, mag: [0.08, -0.08] };
    const P = info.pistol;
    const speed = st.speed || 0;
    const grounded = st.grounded !== false;
    spring(this, 'move', grounded && !st.sliding ? sstep(0.2, 1.5, speed) : 0, 10, dt);
    const run = sstep(2.5, 6.5, speed);
    const stepLen = clamp(0.34 + 0.145 * speed, 0.3, 1.35);
    if (grounded && !st.sliding) this.phase += (dt * speed) / (2 * stepLen);
    spring(this, 'sprint', st.sprint ? 1 : 0, 11, dt);
    spring(this, 'crouch', st.crouched ? 1 : 0, 13, dt);
    spring(this, 'slide', st.sliding ? 1 : 0, 14, dt);
    // Look inertia (deg/s, smoothed).
    if (this.prevYaw != null && dt > 0) {
      const dy = ((((st.yaw - this.prevYaw) % 360) + 540) % 360) - 180;
      const dp = st.pitch - this.prevPitch;
      this.lookYaw = damp(this.lookYaw, clamp(dy / dt, -600, 600), 10, dt);
      this.lookPitch = damp(this.lookPitch, clamp(dp / dt, -400, 400), 10, dt);
    }
    this.prevYaw = st.yaw; this.prevPitch = st.pitch;
    // Jump / land.
    this.airY = damp(this.airY, grounded ? 0 : clamp(-(st.vz || 0) * 0.005, -0.03, 0.03), 10, dt);
    if (grounded && !this.wasGrounded) this.dipV -= Math.min(0.5, Math.max(0.12, -this.lastVz * 0.06));
    this.wasGrounded = grounded; this.lastVz = st.vz || 0;
    this.dipV += (-160 * this.dip - 2 * Math.sqrt(160) * this.dipV) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.06, 0.02);
    // Recoil.
    if (st.shot != null && this.lastShot != null && st.shot > this.lastShot) this.recoil = Math.min(1.5, this.recoil + 1);
    this.lastShot = st.shot;
    this.recoil *= Math.exp(-13 * dt);
    this.recoilS = damp(this.recoilS, this.recoil, 45, dt);
    // Reload.
    const rp = st.reload || 0;
    const env = rp > 0 ? sstep(0, 0.12, rp) * (1 - sstep(0.88, 1, rp)) : 0;
    spring(this, 'reloadW', env, 16, dt);

    // ---- holder transform (camera space: x right, y up, z back) ----
    const steady = 1 - 0.85 * aim;
    const pos = new Vector3().lerpVectors(base.hip, base.ads, aim);
    const q = new Quaternion();
    const ph = this.phase * Math.PI * 2;
    const bobK = this.move * steady * (1 + 0.8 * this.sprint);
    pos.x += 0.011 * Math.sin(ph) * bobK;
    pos.y += 0.008 * Math.cos(2 * ph) * bobK - 0.004 * bobK;
    q.multiply(qAxis(AZ, 0.025 * Math.sin(ph) * bobK));
    // idle breathing
    pos.y += 0.0025 * Math.sin(t * 1.8) * steady;
    pos.x += 0.0015 * Math.sin(t * 0.9) * steady;
    // look sway: the gun lags behind the view
    const sw = 1 - 0.75 * aim;
    pos.x += clamp(-this.lookYaw * 0.00005, -0.02, 0.02) * sw;
    pos.y += clamp(-this.lookPitch * 0.00005, -0.015, 0.015) * sw;
    q.multiply(qAxis(AY, clamp(this.lookYaw * 0.00022, -0.07, 0.07) * sw));
    q.multiply(qAxis(AX, clamp(-this.lookPitch * 0.00022, -0.06, 0.06) * sw));
    // sprint: gun lowered and canted (pistol: pointed down)
    const spr = this.sprint * (1 - aim);
    if (P) {
      pos.add(new Vector3(-0.02, -0.07, 0.05).multiplyScalar(spr));
      q.multiply(qAxis(AX, -0.75 * spr)).multiply(qAxis(AY, 0.25 * spr));
    } else {
      pos.add(new Vector3(-0.03, -0.035, 0.02).multiplyScalar(spr));
      q.multiply(qAxis(AY, 0.32 * spr)).multiply(qAxis(AX, -0.3 * spr)).multiply(qAxis(AZ, 0.5 * spr));
      q.multiply(qAxis(AZ, 0.05 * Math.sin(ph) * spr));
    }
    // crouch / slide
    pos.add(new Vector3(-0.012, -0.004, 0.012).multiplyScalar(this.crouch * steady));
    q.multiply(qAxis(AZ, -0.06 * this.crouch * steady - 0.12 * this.slide * steady));
    // jump / land
    pos.y += this.airY * steady + this.dip;
    q.multiply(qAxis(AX, this.dip * 1.2));
    // reload: tilt the gun to show its left side, bring it down a little
    const rw = this.reloadW * (1 - aim);
    pos.add(new Vector3(-0.07, 0.01, 0.02).multiplyScalar(rw));
    q.multiply(qAxis(AY, 0.3 * rw)).multiply(qAxis(AZ, -0.6 * rw)).multiply(qAxis(AX, 0.22 * rw));
    // recoil: back and up
    pos.z += 0.03 * this.recoilS * (1 - 0.4 * aim);
    pos.y += 0.006 * this.recoilS;
    q.multiply(qAxis(AX, 0.07 * this.recoilS * (1 - 0.5 * aim)));
    this.holder.position.copy(pos);
    this.holder.quaternion.copy(q).multiply(qAxis(AY, Math.PI / 2)); // gun +x -> camera -z
    this.holder.updateMatrix();

    // ---- hands and arms ----
    const gunM = this.holder.matrix;
    const hands = this.hands;
    if (!hands) return;
    const supM = new Matrix4().multiplyMatrices(gunM, hands.L.local);
    const lp = new Vector3(), lq = new Quaternion(), sc = new Vector3();
    supM.decompose(lp, lq, sc);
    if (rp > 0) {
      const magM = new Matrix4().multiplyMatrices(gunM, new Matrix4().compose(new Vector3(info.mag[0] - 0.01, info.mag[1] - 0.02, 0), qRoll(-0.3), new Vector3(1, 1, 1)));
      const mp = new Vector3(), mq = new Quaternion();
      magM.decompose(mp, mq, sc);
      const pouchP = new Vector3(-0.1, -0.36, -0.22);
      const pouchQ = qMul(qAxis(AY, Math.PI / 2), qAxis(AZ, -0.9));
      const keys = [[lp.clone(), lq.clone()], [mp, mq], [pouchP, pouchQ]];
      const [a, b, k] = reloadKeys(rp);
      blendXf(keys[a][0], keys[a][1], keys[b][0], keys[b][1], k, lp, lq);
    }
    this.handL.position.copy(lp);
    this.handL.quaternion.copy(lq);
    const wristL = hands.L.wrist.clone().applyQuaternion(lq).add(lp);
    const wristR = hands.R.wrist.clone().applyMatrix4(gunM);
    // Shoulders sit just below and behind the eye; FP arms are a bit long (as in most shooters).
    const shR = new Vector3(0.2, -0.24, 0.04), shL = new Vector3(-0.17, -0.25, 0.02);
    this.arm('uaR', 'faR', shR, wristR, new Vector3(0.55, -0.6, 0.1));
    this.arm('uaL', 'faL', shL, wristL, new Vector3(-0.5, -0.7, -0.1));
  }

  arm(ua, fa, S, W, poleOff) {
    const E = new Vector3();
    const l1 = UA * 1.08, l2 = FA * 1.08;
    const r = ik2(S, W, l1, l2, poleOff.clone().add(S), E, true);
    const hint = poleOff;
    const m1 = this.parts[ua], m2 = this.parts[fa];
    m1.position.copy(S); segQuat(S, E, hint, m1.quaternion); m1.scale.set(r.k * 1.08, 1, 1);
    m2.position.copy(E); segQuat(E, r.end, hint, m2.quaternion); m2.scale.set(r.k * 1.08, 1, 1);
  }
}
