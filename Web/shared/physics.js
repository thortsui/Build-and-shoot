// Collision world shared by server and client: static boxes (oriented), vertical cylinders, moving
// platforms, turntable and drawn walls. Characters are upright capsules. Everything in cm.

import { v3, vadd, vsub, vscale, vdot, vlen, rotAxes, clamp, DEG } from './math.js';
import { moverTop, moverYaw } from './maps.js';

// ---------------------------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------------------------

/** Oriented box. size = full size, rot = [pitch, yaw, roll] degrees. */
export function makeBox(c, size, rot = [0, 0, 0], extra = {}) {
  const ax = rotAxes(rot[0], rot[1], rot[2]);
  const h = v3(size.x / 2, size.y / 2, size.z / 2);
  const b = { type: 'box', c, h, ax, walkable: true, ...extra };
  updateBoxBounds(b);
  return b;
}

function updateBoxBounds(b) {
  const { h, ax } = b;
  const ex = Math.abs(ax.x.x) * h.x + Math.abs(ax.y.x) * h.y + Math.abs(ax.z.x) * h.z;
  const ey = Math.abs(ax.x.y) * h.x + Math.abs(ax.y.y) * h.y + Math.abs(ax.z.y) * h.z;
  const ez = Math.abs(ax.x.z) * h.x + Math.abs(ax.y.z) * h.y + Math.abs(ax.z.z) * h.z;
  b.min = v3(b.c.x - ex, b.c.y - ey, b.c.z - ez);
  b.max = v3(b.c.x + ex, b.c.y + ey, b.c.z + ez);
}

export function makeCyl(bottom, r, height, extra = {}) {
  const c = { type: 'cyl', b: bottom, r, hgt: height, walkable: true, ...extra };
  c.min = v3(bottom.x - r, bottom.y - r, bottom.z);
  c.max = v3(bottom.x + r, bottom.y + r, bottom.z + height);
  return c;
}

const toLocal = (b, p) => {
  const d = vsub(p, b.c);
  return v3(vdot(d, b.ax.x), vdot(d, b.ax.y), vdot(d, b.ax.z));
};
const toWorldDir = (b, l) => v3(
  b.ax.x.x * l.x + b.ax.y.x * l.y + b.ax.z.x * l.z,
  b.ax.x.y * l.x + b.ax.y.y * l.y + b.ax.z.y * l.z,
  b.ax.x.z * l.x + b.ax.y.z * l.y + b.ax.z.z * l.z);

// ---------------------------------------------------------------------------------------------
// Capsule contacts. A capsule: centre p, half height hh (incl. caps), radius r, always upright.
// Each contact: { n (world unit normal pointing out of the shape toward the capsule), depth, shape }
// ---------------------------------------------------------------------------------------------

function capsuleVsBox(b, p, hh, r) {
  const core = hh - r;
  const a = toLocal(b, v3(p.x, p.y, p.z - core));
  const e = toLocal(b, v3(p.x, p.y, p.z + core));
  const d = vsub(e, a);
  const h = b.h;
  const clampP = (q) => v3(clamp(q.x, -h.x, h.x), clamp(q.y, -h.y, h.y), clamp(q.z, -h.z, h.z));
  const dist2 = (t) => {
    const s = v3(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t);
    const q = clampP(s);
    return (s.x - q.x) ** 2 + (s.y - q.y) ** 2 + (s.z - q.z) ** 2;
  };
  // Distance from a segment to a box is convex along the segment: ternary search.
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (dist2(m1) <= dist2(m2)) hi = m2; else lo = m1;
  }
  const t = (lo + hi) / 2;
  const s = v3(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t);
  const q = clampP(s);
  const diff = vsub(s, q);
  const dl = vlen(diff);
  if (dl >= r) return null;
  if (dl > 1e-4) {
    const n = toWorldDir(b, vscale(diff, 1 / dl));
    const c = { n, depth: r - dl, shape: b };
    // Touching the top face (even at its edge) counts as standing on it when that face is walkable.
    if (q.z >= b.h.z - 0.01 && b.ax.z.z >= 0.71 && n.z > 0) floorPush(c, b, s, q, r);
    return c;
  }
  // Core segment inside the box: push out along the box axis with the least overlap.
  const c = toLocal(b, p);
  const half = vscale(d, 0.5);
  let best = null;
  for (const k of ['x', 'y', 'z']) {
    const over = h[k] + r + Math.abs(half[k]) - Math.abs(c[k]);
    if (!best || over < best.over) best = { k, over, sign: c[k] >= 0 ? 1 : -1 };
  }
  const nl = v3(0, 0, 0);
  nl[best.k] = best.sign;
  const n = toWorldDir(b, nl);
  const res = { n, depth: Math.max(0, best.over), shape: b };
  if (best.k === 'z' && best.sign > 0 && n.z >= 0.71) { res.floor = true; res.up = res.depth / n.z; }
  return res;
}

/** Vertical push that puts the capsule's bottom sphere on point q (local box coords). */
function floorPush(c, b, sLocal, qLocal, r) {
  const toW = (l) => vadd(b.c, toWorldDir(b, l));
  const sw = toW(sLocal), qw = toW(qLocal);
  const dh = Math.hypot(sw.x - qw.x, sw.y - qw.y);
  if (dh >= r - 0.05) return;
  const interior = Math.abs(qLocal.x) < b.h.x - 0.01 && Math.abs(qLocal.y) < b.h.y - 0.01;
  c.floor = true;
  c.up = interior ? c.depth / c.n.z : Math.sqrt(r * r - dh * dh) - (sw.z - qw.z);
  if (!interior) c.edgeN = v3(0, 0, 1);
}

function capsuleVsCyl(c, p, hh, r) {
  const core = hh - r;
  const z0 = p.z - core, z1 = p.z + core; // core segment
  const top = c.b.z + c.hgt, bot = c.b.z;
  const dx = p.x - c.b.x, dy = p.y - c.b.y;
  const dxy = Math.hypot(dx, dy);
  // Closest point on the core segment to the cylinder (vertical segment vs vertical cylinder).
  if (z0 <= top && z1 >= bot) {
    // Vertical overlap of the core with the cylinder's height range.
    if (dxy >= c.r + r) return null;
    const side = c.r + r - dxy;
    if (dxy > c.r) {
      return { n: v3(dx / dxy, dy / dxy, 0), depth: side, shape: c };
    }
    // Core inside the cylinder footprint: choose the cheapest way out.
    const up = top + r - z0, down = z1 - (bot - r);
    if (up <= side && up <= down) return { n: v3(0, 0, 1), depth: up, shape: c, floor: true, up };
    if (down <= side) return { n: v3(0, 0, -1), depth: down, shape: c };
    const nx = dxy > 1e-4 ? dx / dxy : 1, ny = dxy > 1e-4 ? dy / dxy : 0;
    return { n: v3(nx, ny, 0), depth: side, shape: c };
  }
  // Core entirely above (or below) the cylinder: nearest point on the cap disc.
  const above = z0 > top;
  const sz = above ? z0 : z1, cz = above ? top : bot;
  const k = dxy > c.r ? c.r / dxy : 1;
  const q = v3(c.b.x + dx * k, c.b.y + dy * k, cz);
  const diff = v3(p.x - q.x, p.y - q.y, sz - cz);
  const dl = vlen(diff);
  if (dl >= r) return null;
  if (dl < 1e-4) return { n: v3(0, 0, above ? 1 : -1), depth: r, shape: c, floor: above, up: r };
  const res = { n: vscale(diff, 1 / dl), depth: r - dl, shape: c };
  if (above) {
    const dh = Math.hypot(p.x - q.x, p.y - q.y);
    if (dh < r - 0.05) { res.floor = true; res.up = Math.sqrt(r * r - dh * dh) - (sz - cz); }
  }
  return res;
}

/** Contact between one shape and an upright capsule (or null). */
export function capsuleVsShape(s, p, hh, r) {
  return s.type === 'box' ? capsuleVsBox(s, p, hh, r) : capsuleVsCyl(s, p, hh, r);
}

function aabbHit(s, p, hh, r) {
  return p.x + r > s.min.x && p.x - r < s.max.x && p.y + r > s.min.y && p.y - r < s.max.y &&
    p.z + hh > s.min.z && p.z - hh < s.max.z;
}

// ---------------------------------------------------------------------------------------------
// Rays
// ---------------------------------------------------------------------------------------------

/** Ray vs oriented box. Returns { t, n } (t in units of dir, dir need not be unit) or null. */
export function rayBox(b, o, dir, tmax) {
  const lo = toLocal(b, o);
  const ld = v3(vdot(dir, b.ax.x), vdot(dir, b.ax.y), vdot(dir, b.ax.z));
  let tmin = 0, tfar = tmax, nk = null, ns = 0;
  for (const k of ['x', 'y', 'z']) {
    if (Math.abs(ld[k]) < 1e-9) {
      if (lo[k] < -b.h[k] || lo[k] > b.h[k]) return null;
      continue;
    }
    let t1 = (-b.h[k] - lo[k]) / ld[k], t2 = (b.h[k] - lo[k]) / ld[k];
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; nk = k; ns = s; }
    if (t2 < tfar) tfar = t2;
    if (tmin > tfar) return null;
  }
  if (nk === null) return { t: 0, n: vscale(dir, -1) }; // started inside
  const nl = v3(0, 0, 0);
  nl[nk] = ns;
  return { t: tmin, n: toWorldDir(b, nl) };
}

export function rayCyl(c, o, dir, tmax) {
  let best = null;
  // Side.
  const ox = o.x - c.b.x, oy = o.y - c.b.y;
  const A = dir.x * dir.x + dir.y * dir.y;
  if (A > 1e-12) {
    const B = 2 * (ox * dir.x + oy * dir.y), C = ox * ox + oy * oy - c.r * c.r;
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t >= 0 && t <= tmax) {
        const z = o.z + dir.z * t;
        if (z >= c.b.z && z <= c.b.z + c.hgt) {
          const hx = ox + dir.x * t, hy = oy + dir.y * t;
          best = { t, n: v3(hx / c.r, hy / c.r, 0) };
        }
      }
    }
  }
  // Caps.
  if (Math.abs(dir.z) > 1e-9) {
    for (const [cz, nz] of [[c.b.z + c.hgt, 1], [c.b.z, -1]]) {
      const t = (cz - o.z) / dir.z;
      if (t < 0 || t > tmax || (best && t >= best.t)) continue;
      if ((dir.z * nz) >= 0) continue;
      const hx = ox + dir.x * t, hy = oy + dir.y * t;
      if (hx * hx + hy * hy <= c.r * c.r) best = { t, n: v3(0, 0, nz) };
    }
  }
  return best;
}

export function raySphere(center, radius, o, dir, tmax) {
  const oc = vsub(o, center);
  const A = vdot(dir, dir), B = 2 * vdot(oc, dir), C = vdot(oc, oc) - radius * radius;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  if (t < 0 || t > tmax) return null;
  const p = vadd(o, vscale(dir, t));
  return { t, n: vscale(vsub(p, center), 1 / radius) };
}

// ---------------------------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------------------------

export class World {
  constructor(map) {
    this.map = map;
    this.statics = [];
    for (const b of map.boxes) this.statics.push(makeBox(b.c, b.size, b.rot, { kind: 'map' }));
    for (const c of map.cyls) this.statics.push(makeCyl(c.b, c.r, c.h, { kind: 'map' }));
    this.movers = map.movers.map((mv, i) => {
      if (mv.kind === 'turntable') {
        return { mv, index: i, shape: makeCyl(mv.bottom, mv.radius, mv.height, { kind: 'mover', mover: i }), top: mv.A, yaw: 0, vel: v3() };
      }
      const top = moverTop(mv, 0);
      return { mv, index: i, shape: makeBox(v3(top.x, top.y, top.z - mv.thick / 2), v3(mv.half * 2, mv.half * 2, mv.thick), [0, 0, 0], { kind: 'mover', mover: i }), top, yaw: 0, vel: v3() };
    });
    this.walls = new Map(); // ownerId -> box shape
    this.time = 0;
  }

  /** Move platforms to match time t. */
  setTime(t) {
    const dt = t - this.time;
    for (const m of this.movers) {
      if (m.mv.kind === 'turntable') {
        m.yaw = moverYaw(m.mv, t);
        m.spinRate = m.mv.spin;
        continue;
      }
      const top = moverTop(m.mv, t);
      m.vel = dt > 1e-6 ? vscale(vsub(top, m.top), 1 / dt) : v3();
      m.top = top;
      m.shape.c = v3(top.x, top.y, top.z - m.mv.thick / 2);
      updateBoxBounds(m.shape);
    }
    this.time = t;
  }

  /** Where a mover's top-centre is at time t (for carrying riders between ticks). */
  moverTopAt(index, t) { return moverTop(this.movers[index].mv, t); }

  // ---- drawn walls ----
  setWall(ownerId, w) {
    // w: { c, sx, sy, yaw, thick }
    if (!w) { this.walls.delete(ownerId); return; }
    // Drawn blocks can be stood on (user decision 2026-11-28).
    const box = makeBox(w.c, v3(w.thick, w.sx, w.sy), [0, w.yaw, 0], { kind: 'wall', owner: ownerId });
    this.walls.set(ownerId, box);
  }
  clearWalls() { this.walls.clear(); }

  *shapes() {
    yield* this.statics;
    for (const m of this.movers) yield m.shape;
    yield* this.walls.values();
  }

  /** All contacts of an upright capsule. */
  capsuleContacts(p, hh, r) {
    const out = [];
    for (const s of this.shapes()) {
      if (!aabbHit(s, p, hh, r)) continue;
      const c = s.type === 'box' ? capsuleVsBox(s, p, hh, r) : capsuleVsCyl(s, p, hh, r);
      if (c && c.depth > 1e-4) out.push(c);
    }
    return out;
  }

  /** True when an upright capsule at p overlaps nothing (used for standing up and spawning). */
  capsuleFree(p, hh, r) {
    return this.capsuleContacts(p, hh, r).length === 0;
  }

  /**
   * First hit along a segment through map, movers and walls.
   * Returns { t (0..1 fraction), point, n, shape } or null.
   */
  /** skip(shape) -> true leaves a shape out (e.g. your own wall while drawing a new one). */
  raycast(o, end, skip = null) {
    const dir = vsub(end, o);
    let best = null;
    const minx = Math.min(o.x, end.x), maxx = Math.max(o.x, end.x);
    const miny = Math.min(o.y, end.y), maxy = Math.max(o.y, end.y);
    const minz = Math.min(o.z, end.z), maxz = Math.max(o.z, end.z);
    for (const s of this.shapes()) {
      if (s.max.x < minx || s.min.x > maxx || s.max.y < miny || s.min.y > maxy || s.max.z < minz || s.min.z > maxz) continue;
      if (skip && skip(s)) continue;
      const h = s.type === 'box' ? rayBox(s, o, dir, best ? best.t : 1) : rayCyl(s, o, dir, best ? best.t : 1);
      if (h && (!best || h.t < best.t)) best = { t: h.t, n: h.n, shape: s };
    }
    if (best) best.point = vadd(o, vscale(dir, best.t));
    return best;
  }
}

export { DEG };
