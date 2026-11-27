// Small vector / rotation helpers. Game space = Unreal space: centimetres, X forward, Y right, Z up,
// yaw 0 = +X, yaw 90 = +Y, pitch > 0 looks up. Vectors are plain {x, y, z} objects.

export const DEG = Math.PI / 180;

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const vcopy = (a) => ({ x: a.x, y: a.y, z: a.z });
export const vadd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const vsub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const vscale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const vmad = (a, b, s) => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
export const vdot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const vcross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const vlen = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const vlen2d = (a) => Math.sqrt(a.x * a.x + a.y * a.y);
export const vdist = (a, b) => vlen(vsub(a, b));
export const vdist2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const vlerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export function vnorm(a) {
  const l = vlen(a);
  return l > 1e-8 ? vscale(a, 1 / l) : v3();
}
export function vnorm2d(a) {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-8 ? v3(a.x / l, a.y / l, 0) : v3();
}

export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Normalise an angle in degrees to (-180, 180]. */
export function normAxis(a) {
  a = ((a % 360) + 360) % 360;
  return a > 180 ? a - 360 : a;
}

/** Unit view direction for (pitch, yaw) in degrees. */
export function dirFromRot(pitch, yaw) {
  const cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
  const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG);
  return v3(cp * cy, cp * sy, sp);
}

/** (pitch, yaw) in degrees of a direction. */
export function rotFromDir(d) {
  return { pitch: Math.atan2(d.z, Math.hypot(d.x, d.y)) / DEG, yaw: Math.atan2(d.y, d.x) / DEG };
}

/**
 * Axes of an Unreal FRotator (pitch, yaw, roll in degrees): returns {x, y, z} unit vectors,
 * exactly like FRotationMatrix(Rot).GetUnitAxis(EAxis::X/Y/Z).
 */
export function rotAxes(pitch = 0, yaw = 0, roll = 0) {
  const SP = Math.sin(pitch * DEG), CP = Math.cos(pitch * DEG);
  const SY = Math.sin(yaw * DEG), CY = Math.cos(yaw * DEG);
  const SR = Math.sin(roll * DEG), CR = Math.cos(roll * DEG);
  return {
    x: v3(CP * CY, CP * SY, SP),
    y: v3(SR * SP * CY - CR * SY, SR * SP * SY + CR * CY, -SR * CP),
    z: v3(-(CR * SP * CY + SR * SY), CY * SR - CR * SP * SY, CR * CP),
  };
}

/** Random direction inside a cone of half-angle `rad` around unit vector `d` (like FMath::VRandCone). */
export function randCone(d, rad, rnd = Math.random) {
  if (rad <= 0) return vcopy(d);
  // Build a basis around d.
  const up = Math.abs(d.z) < 0.99 ? v3(0, 0, 1) : v3(1, 0, 0);
  const r = vnorm(vcross(up, d));
  const u = vcross(d, r);
  const cosMax = Math.cos(rad);
  const cosT = 1 - rnd() * (1 - cosMax);
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const phi = rnd() * Math.PI * 2;
  return vnorm(vadd(vadd(vscale(d, cosT), vscale(r, sinT * Math.cos(phi))), vscale(u, sinT * Math.sin(phi))));
}

/** Deterministic PRNG (mulberry32) for map decoration scatter. */
export function seeded(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  return next;
}

export const frand = (a, b) => a + (b - a) * Math.random();
export const irand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
