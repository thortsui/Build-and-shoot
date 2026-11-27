// The five map layouts, ported 1:1 from Source/BuildAndShoot/BASArenaThemes.cpp (same numbers, cm).
// A map is plain data: visual prop placements (drawn by the client), hidden collision boxes/cylinders
// (used by both server and client), moving platforms, lighting look, and test probes.

import { rotAxes, v3, vadd, vscale, seeded, DEG } from './math.js';

export const THEMES = ['Candy', 'Toy', 'Ice', 'Beach', 'Factory'];
export const THEME_NAMES = { Candy: '糖果樂園', Toy: '玩具積木房', Ice: '冰雪王國', Beach: '海灘水上樂園', Factory: '蒸氣齒輪工廠' };
export const HALF_SIZE = 2500;
export const NUM_SPAWNS = 8;
const MOVER_HALF = 150; // every travelling platform is 3 x 3 m

/** Spawn point i: ring of r = 21 m, every 45 deg from 22.5 deg, z = 100, facing the centre. */
export function spawnPoint(i) {
  const a = (45 * i + 22.5) * DEG;
  const loc = v3(Math.cos(a) * 2100, Math.sin(a) * 2100, 100);
  return { loc, yaw: Math.atan2(-loc.y, -loc.x) / DEG };
}

const WHITE = 0xffffff;

const DEFAULT_LOOK = {
  sun: [-52, 35, 0], sunIntensity: 9, sunColor: [1, 0.95, 0.88], skyIntensity: 2.2,
  skyLuminance: [1.7, 1.8, 2.1], fogColor: 0xffd9f0, fogDensity: 0.012, saturation: 1.12, exposureBias: 0.4,
};
// FLinearColor(1, 0.85, 0.94) in sRGB is about #ffeff9; the UE fog colour is linear. We store sRGB hex.
DEFAULT_LOOK.fogColor = 0xffeff9;

class MapBuilder {
  constructor(theme) {
    this.theme = theme;
    this.visuals = [];   // { mesh, tint, shadow, loc, rot:[p,y,r], scale:[x,y,z] }
    this.boxes = [];     // { c, size, rot:[p,y,r] }
    this.cyls = [];      // { b, r, h }
    this.movers = [];    // see addMover / addTurntable
    this.spinners = [];  // decorative turning meshes
    this.slabs = [];     // plain coloured boxes (ground, sea): { c, size, color, rough, shadow }
    this.matParams = {}; // 'mesh|tint' -> { roughness, selfLit }
    this.probes = [];
    this.look = { ...DEFAULT_LOOK };
  }

  // ---- building blocks (same names as ABASArena) ----
  place(mesh, loc, rot = [0, 0, 0], scale = 1, tint = WHITE, shadow = true) {
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    this.visuals.push({ mesh, tint, shadow, loc, rot, scale: s });
  }
  blockBox(c, size, rot = [0, 0, 0]) { this.boxes.push({ c, size, rot }); }
  blockCylinder(b, r, h) { this.cyls.push({ b, r, h }); }
  setMat(mesh, tint, params) { this.matParams[mesh + '|' + tint] = params; }

  addRamp(mesh, low, yaw, length, height, width) {
    this.place(mesh, low, [0, yaw, 0]);
    const slope = Math.atan2(height, length) / DEG;
    const slopeLen = Math.hypot(length, height);
    const thick = height + 20;
    const ax = rotAxes(slope, yaw, 0);
    const dir = rotAxes(0, yaw, 0).x;
    const mid = vadd(vadd(low, vscale(dir, length * 0.5)), v3(0, 0, height * 0.5));
    this.blockBox(vadd(mid, vscale(ax.z, -thick * 0.5)), v3(slopeLen, width, thick), [slope, yaw, 0]);
  }

  addMover(mesh, A, B, travel, wait, phase) {
    this.movers.push({ kind: 'lift', mesh, A, B, travel, wait, phase, half: MOVER_HALF, thick: 40 });
  }
  addTurntable(mesh, bottom, radius, height, degPerSec) {
    this.movers.push({ kind: 'turntable', mesh, A: v3(bottom.x, bottom.y, bottom.z + height), B: null,
      bottom, radius, height, spin: degPerSec });
  }
  addSpinner(mesh, loc, facing, scale, degPerSec) { this.spinners.push({ mesh, loc, facing, scale, spin: degPerSec }); }

  buildFloor(tile, colors, skip, floorCollision = true) {
    const T = 500;
    for (let X = 0; X < 10; X++) for (let Y = 0; Y < 10; Y++) {
      if (!skip(X, Y)) this.place(tile, v3(-HALF_SIZE + T * (X + 0.5), -HALF_SIZE + T * (Y + 0.5), 0), [0, 0, 0], 1, colors(X, Y));
    }
    if (floorCollision) this.blockBox(v3(0, 0, -50), v3(HALF_SIZE * 2, HALF_SIZE * 2, 100));
  }

  buildFence(mesh) {
    const wallH = 400, wallT = 100, len = HALF_SIZE * 2 + wallT * 2, off = HALF_SIZE + wallT * 0.5;
    for (let i = 0; i < 10; i++) {
      const t = -HALF_SIZE + 250 + 500 * i;
      this.place(mesh, v3(off, t, 0), [0, 180, 0]);
      this.place(mesh, v3(-off, -t, 0));
      this.place(mesh, v3(-t, off, 0), [0, -90, 0]);
      this.place(mesh, v3(t, -off, 0), [0, 90, 0]);
    }
    this.blockBox(v3(off, 0, wallH / 2), v3(wallT, len, wallH));
    this.blockBox(v3(-off, 0, wallH / 2), v3(wallT, len, wallH));
    this.blockBox(v3(0, off, wallH / 2), v3(len, wallT, wallH));
    this.blockBox(v3(0, -off, wallH / 2), v3(len, wallT, wallH));
  }

  buildGround(color, size = 60000, topZ = -5) {
    this.slabs.push({ c: v3(0, 0, topZ - 100), size: v3(size, size, 200), color, rough: 0.8, shadow: true });
  }

  scatter(mesh, count, minD, maxD, minS, maxS, R, faceCentre = false, yawOffset = 0, z = 0) {
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * (i + R.range(-0.35, 0.35))) / count + R.range(0, 0.3);
      const d = R.range(minD, maxD);
      const yaw = faceCentre ? a / DEG + yawOffset + R.range(-20, 20) : R.range(0, 360);
      this.place(mesh, v3(Math.cos(a) * d, Math.sin(a) * d, z), [0, yaw, 0], R.range(minS, maxS));
    }
  }

  buildClouds(count, minD, maxD) {
    const R = seeded(777);
    this.setMat('SM_CandyCloud', WHITE, { selfLit: 0.6, roughness: 0.9 });
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * (i + R.range(-0.3, 0.3))) / count;
      const d = R.range(minD, maxD);
      this.place('SM_CandyCloud', v3(Math.cos(a) * d, Math.sin(a) * d, R.range(2800, 5500)), [0, R.range(0, 360), 0], R.range(2.5, 5), WHITE, false);
    }
  }

  probe(name, x, y, z, slope = false) { this.probes.push({ name, x, y, z, slope }); }

  build() {
    return {
      theme: this.theme, visuals: this.visuals, boxes: this.boxes, cyls: this.cyls, movers: this.movers,
      spinners: this.spinners, slabs: this.slabs, matParams: this.matParams, probes: this.probes, look: this.look,
    };
  }
}

const noSkip = () => false;
const yFacingCentre = (x, y) => Math.atan2(-y, -x) / DEG - 90;

// =====================================================================================================
// 糖果樂園 Candy Land
// =====================================================================================================
function buildCandy(m) {
  const cakeR = 450, cakeH = 150, blockHalf = 300, blockH = 300, blockC = 1700;
  const shuttleY = 1850, shuttleEndX = blockC - blockHalf - 150, liftY = shuttleEndX;
  m.buildFloor('SM_CandyTile', (X, Y) => ((X + Y) % 2 ? 0xffd3e6 : 0xfff1d6), noSkip);
  m.buildFence('SM_CandyFence');

  m.place('SM_CandyCake', v3());
  m.blockCylinder(v3(), cakeR, cakeH);
  {
    const rampLen = 600, lowX = cakeR - 20 + rampLen;
    m.addRamp('SM_CandyRampLow', v3(lowX, 0, 0), 180, rampLen, cakeH, 300);
    m.addRamp('SM_CandyRampLow', v3(-lowX, 0, 0), 0, rampLen, cakeH, 300);
  }
  m.place('SM_CandyCupcake', v3(0, 0, cakeH));
  m.blockCylinder(v3(0, 0, cakeH), 95, 160);

  for (const k of [[1, 1, 'SM_CandyBlockMint'], [-1, -1, 'SM_CandyBlockLav'], [1, -1, 'SM_CandyBlockLemon'], [-1, 1, 'SM_CandyBlockSky']]) {
    const c = v3(k[0] * blockC, k[1] * blockC, 0);
    m.place(k[2], c);
    m.blockBox(v3(c.x, c.y, blockH / 2), v3(blockHalf * 2, blockHalf * 2, blockH));
  }
  {
    const rampLen = 800, lowY = blockC - blockHalf + 20 - rampLen;
    m.addRamp('SM_CandyRampHigh', v3(blockC, lowY, 0), 90, rampLen, blockH, 300);
    m.addRamp('SM_CandyRampHigh', v3(-blockC, -lowY, 0), -90, rampLen, blockH, 300);
  }
  m.addMover('SM_CandyBiscuit', v3(blockC, -liftY, 0), v3(blockC, -liftY, blockH), 2.5, 2, 0);
  m.addMover('SM_CandyBiscuit', v3(-blockC, liftY, 0), v3(-blockC, liftY, blockH), 2.5, 2, 4.5);
  m.addMover('SM_CandyBiscuit', v3(-shuttleEndX, shuttleY, blockH), v3(shuttleEndX, shuttleY, blockH), 8, 2.5, 0);
  m.addMover('SM_CandyBiscuit', v3(shuttleEndX, -shuttleY, blockH), v3(-shuttleEndX, -shuttleY, blockH), 8, 2.5, 0);

  for (const p of [v3(900, 900, 0), v3(-900, 900, 0), v3(900, -900, 0), v3(-900, -900, 0)]) {
    m.place('SM_CandyGumdrop', p, [0, p.x * 0.03, 0]);
    m.blockCylinder(p, 95, 100);
  }
  for (const s of [1, -1]) {
    m.place('SM_CandyMarshmallow', v3(s * 1350, 0, 0));
    m.blockBox(v3(s * 1350, 0, 50), v3(100, 300, 100));
    m.place('SM_CandyMarshmallow', v3(0, s * 1350, 0), [0, 90, 0]);
    m.blockBox(v3(0, s * 1350, 50), v3(300, 100, 100));
  }
  for (const p of [v3(1950, 0, 0), v3(-1950, 0, 0), v3(0, 1950, 0), v3(0, -1950, 0)]) {
    m.place('SM_CandyCupcake', p);
    m.blockCylinder(p, 95, 160);
  }

  const R = seeded(20261116);
  m.buildGround(0x9be8c4);
  for (let i = 0; i < 16; i++) {
    const a = (2 * Math.PI * (i + R.range(-0.3, 0.3))) / 16, d = R.range(6500, 11000);
    m.place('SM_CandyHill', v3(Math.cos(a) * d, Math.sin(a) * d, -10), [0, R.range(0, 360), 0], [R.range(1.2, 2.4), R.range(1.2, 2.4), R.range(0.8, 1.8)]);
  }
  const tall = ['SM_CandyLollipop', 'SM_CandyLollipop2', 'SM_CandyIceCream'];
  for (let i = 0; i < 18; i++) {
    const a = (2 * Math.PI * (i + R.range(-0.25, 0.25))) / 18, d = R.range(3300, 4800);
    m.place(tall[i % 3], v3(Math.cos(a) * d, Math.sin(a) * d, 0), [0, a / DEG + 90 + R.range(-20, 20), R.range(-6, 6)], R.range(0.9, 1.4));
  }
  for (let i = 0; i < 7; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / 7, d = R.range(5200, 6500);
    m.place('SM_CandyDonut', v3(Math.cos(a) * d, Math.sin(a) * d, 250), [R.range(10, 25), R.range(0, 360), 0], R.range(1.4, 2.2));
  }
  for (let i = 0; i < 14; i++) {
    const a = (2 * Math.PI * (i + R.range(-0.4, 0.4))) / 14, d = R.range(2900, 3500);
    m.place(i % 2 ? 'SM_CandyGumdrop' : 'SM_CandyCupcake', v3(Math.cos(a) * d, Math.sin(a) * d, 0), [0, R.range(0, 360), 0], R.range(1.5, 2.8));
  }
  m.buildClouds(16, 7000, 16000);

  m.probe('cake top is 1.5 m', 250, -50, 150);
  m.probe('cake ramp halfway is 0.75 m', 730, 0, 75, true);
  m.probe('west cake ramp halfway', -730, 0, 75, true);
  m.probe('corner block top is 3 m', 1700, 1650, 300);
  m.probe('corner ramp halfway is 1.5 m', 1700, 1020, 150, true);
  m.probe('SW corner ramp halfway', -1700, -1020, 150, true);
}

// =====================================================================================================
// 玩具積木房 Toy Room
// =====================================================================================================
function buildToy(m) {
  const mats = [0xffa3a3, 0xa3d4ff, 0xffe39a, 0xa8ecb9];
  m.buildFloor('SM_ToyTile', (X, Y) => mats[(X + 2 * Y) % 4], noSkip);
  m.buildFence('SM_ToyFence');

  m.place('SM_ToyBase', v3());
  m.blockBox(v3(0, 0, 75), v3(800, 800, 150));
  m.place('SM_ToyTop', v3(0, 0, 150));
  m.blockBox(v3(0, 0, 225), v3(300, 300, 150));
  m.addRamp('SM_ToySlide', v3(0, 980, 0), -90, 600, 150, 300);
  m.addRamp('SM_ToySlide', v3(0, -980, 0), 90, 600, 150, 300);

  for (const s of [1, -1]) {
    m.place('SM_ToyPlatform', v3(s * 1800, 0, 0));
    m.blockBox(v3(s * 1800, 0, 125), v3(400, 1000, 250));
    m.addRamp('SM_ToySlideHigh', v3(s * 820, 0, 0), s > 0 ? 0 : 180, 800, 250, 300);
  }
  m.addMover('SM_ToyPad', v3(1450, -350, 0), v3(1450, -350, 250), 2.5, 2, 0);
  m.addMover('SM_ToyPad', v3(-1450, 350, 0), v3(-1450, 350, 250), 2.5, 2, 4.5);

  const cubes = ['SM_ToyCubeA', 'SM_ToyCubeB', 'SM_ToyCubeC'];
  let k = 0;
  for (const p of [v3(900, 1300, 0), v3(-900, 1300, 0), v3(900, -1300, 0), v3(-900, -1300, 0), v3(1250, 1000, 0), v3(-1250, -1000, 0)]) {
    const rot = [0, 15 * k, 0];
    m.place(cubes[k % 3], p, rot);
    m.blockBox(v3(p.x, p.y, 50), v3(100, 100, 100), rot);
    k++;
  }
  for (const s of [1, -1]) {
    m.place('SM_ToyBrick', v3(0, s * 1750, 0));
    m.blockBox(v3(0, s * 1750, 50), v3(200, 100, 100));
  }
  for (const p of [v3(650, 650, 0), v3(-650, 650, 0), v3(650, -650, 0), v3(-650, -650, 0)]) {
    m.place('SM_ToyBall', p, [0, p.x * 0.1, 0]);
    m.blockCylinder(p, 58, 120);
  }
  for (const p of [v3(2050, 2050, 0), v3(-2050, 2050, 0), v3(2050, -2050, 0), v3(-2050, -2050, 0)]) {
    m.place(cubes[k % 3], p);
    m.place(cubes[(k + 1) % 3], v3(p.x, p.y, 100), [0, 30, 0]);
    m.blockBox(v3(p.x, p.y, 100), v3(110, 110, 200));
    k++;
  }

  const R = seeded(42);
  m.buildGround(0xe8bd86);
  for (let i = 0; i < 5; i++) {
    const t = -8000 + 4000 * i;
    m.place('SM_ToyRoomWall', v3(10000, t, 0), [0, 180, 0], 2);
    m.place('SM_ToyRoomWall', v3(-10000, t, 0), [0, 0, 0], 2);
    m.place('SM_ToyRoomWall', v3(t, 10000, 0), [0, -90, 0], 2);
    m.place('SM_ToyRoomWall', v3(t, -10000, 0), [0, 90, 0], 2);
  }
  m.scatter('SM_ToyCrayonRed', 4, 3300, 5000, 1, 1.4, R);
  m.scatter('SM_ToyCrayonBlue', 4, 3300, 5000, 1, 1.4, R);
  m.scatter('SM_ToyCrayonGreen', 4, 3300, 5000, 1, 1.4, R);
  m.place('SM_ToyBear', v3(-4300, 3200, 0), [0, yFacingCentre(-4300, 3200), 0], 1.6);
  m.place('SM_ToyBear', v3(5200, -2600, 0), [0, yFacingCentre(5200, -2600), 0], 1.3);
  m.place('SM_ToyRings', v3(4200, 3600, 0), [0, 0, 0], 1.4);
  m.place('SM_ToyDuck', v3(-3600, -4300, 0), [0, 50, 0], 1.2);
  m.place('SM_ToyRocket', v3(4400, -4300, 0), [0, 0, 0], 1.5);
  m.place('SM_ToyRocket', v3(-5200, -800, 0), [0, 40, 0], 1.1);
  m.scatter('SM_ToyBall', 8, 3000, 6000, 2.5, 4.5, R);
  m.scatter('SM_ToyCubeA', 6, 3000, 6500, 2, 4, R);
  m.scatter('SM_ToyCubeB', 6, 3000, 6500, 2, 4, R);
  m.scatter('SM_ToyCubeC', 6, 3000, 6500, 2, 4, R);
  m.buildClouds(10, 12000, 20000);

  Object.assign(m.look, { sun: [-55, 120, 0], fogColor: 0xe8f0ff, fogDensity: 0.008, saturation: 1.15 });

  m.probe('centre brick top is 1.5 m', 280, -280, 150);
  m.probe('top brick is 3 m', 0, 0, 300);
  m.probe('north slide halfway is 0.75 m', 0, 690, 75, true);
  m.probe('east platform top is 2.5 m', 1800, 300, 250);
  m.probe('east slide halfway is 1.25 m', 1220, 0, 125, true);
  m.probe('west slide halfway', -1220, 0, 125, true);
}

// =====================================================================================================
// 冰雪王國 Ice Kingdom
// =====================================================================================================
function buildIce(m) {
  const isLake = (X, Y) => X >= 3 && X <= 6 && Y >= 3 && Y <= 6;
  m.buildFloor('SM_IceTile', (X, Y) => (isLake(X, Y) ? 0xa6dcff : (X + Y) % 2 ? 0xffffff : 0xe9f3ff), noSkip);
  m.setMat('SM_IceTile', 0xa6dcff, { roughness: 0.08 });
  m.buildFence('SM_IceFence');

  m.place('SM_IceCrystals', v3());
  m.blockCylinder(v3(), 110, 350);

  for (const s of [1, -1]) {
    const y = s * 1500;
    m.place('SM_IcePlateau', v3(0, y, 0));
    m.blockBox(v3(0, y, 100), v3(1200, 500, 200));
    m.addRamp('SM_IceRamp', v3(1180, y, 0), 180, 600, 200, 300);
    m.addRamp('SM_IceRamp', v3(-1180, y, 0), 0, 600, 200, 300);
  }
  m.addMover('SM_IceFloe', v3(300, 1100, 200), v3(300, -1100, 200), 7, 2.5, 0);
  m.addMover('SM_IceFloe', v3(-300, -1100, 200), v3(-300, 1100, 200), 7, 2.5, 0);

  for (const p of [v3(1800, 1800, 0), v3(-1800, 1800, 0), v3(1800, -1800, 0), v3(-1800, -1800, 0)]) {
    const yaw = yFacingCentre(p.x, p.y);
    m.place('SM_IceIgloo', p, [0, yaw, 0]);
    m.blockCylinder(p, 185, 180);
    const door = rotAxes(0, yaw + 90, 0).x;
    m.blockBox(vadd(vadd(p, vscale(door, 230)), v3(0, 0, 35)), v3(90, 140, 70), [0, yaw + 90, 0]);
  }
  for (const p of [v3(1300, 0, 0), v3(-1300, 0, 0), v3(700, 700, 0), v3(-700, -700, 0)]) {
    m.place('SM_IceSnowman', p, [0, yFacingCentre(p.x, p.y), 0]);
    m.blockCylinder(p, 55, 200);
  }
  for (const s of [1, -1]) {
    m.place('SM_IceBlock', v3(s * 1950, 0, 0));
    m.blockBox(v3(s * 1950, 0, 55), v3(100, 200, 110));
    m.place('SM_IceBlock', v3(s * 1000, s * -1000, 0), [0, 90, 0]);
    m.blockBox(v3(s * 1000, s * -1000, 55), v3(200, 100, 110));
  }

  const R = seeded(7);
  m.buildGround(0xf4f9ff);
  m.scatter('SM_IcePine', 46, 3000, 7500, 1, 2.2, R);
  m.scatter('SM_IceMountain', 12, 11000, 16000, 1, 1.8, R);
  m.scatter('SM_IceCrystals', 8, 3200, 5000, 2.5, 4.5, R);
  m.scatter('SM_IceSnowman', 5, 3300, 4500, 2.5, 3.5, R, true, 90);
  m.scatter('SM_IceIgloo', 4, 4500, 6000, 1.5, 2.2, R);
  m.buildClouds(14, 8000, 16000);

  Object.assign(m.look, { sun: [-38, -40, 0], sunIntensity: 9, sunColor: [0.96, 0.98, 1], skyIntensity: 2.4,
    skyLuminance: [1.6, 1.8, 2.3], fogColor: 0xdcefff, fogDensity: 0.02, saturation: 1.05, exposureBias: 0.6 });

  m.probe('lake is walkable at ground level', -500, 300, 0);
  m.probe('north plateau top is 2 m', 0, 1600, 200);
  m.probe('plateau ramp halfway is 1 m', 880, 1500, 100, true);
  m.probe('south-west plateau ramp halfway', -880, -1500, 100, true);
}

// =====================================================================================================
// 海灘水上樂園 Beach Water Park
// =====================================================================================================
function buildBeach(m) {
  const poolHalf = 500, poolDepth = 40, H = HALF_SIZE;
  const isPool = (X, Y) => (X === 4 || X === 5) && (Y === 4 || Y === 5);
  m.buildFloor('SM_BeachTile', (X, Y) => ((X + Y) % 2 ? 0xffe6b3 : 0xfcd99c), isPool, false);
  m.blockBox(v3(0, (H + poolHalf) / 2, -50), v3(2 * H, H - poolHalf, 100));
  m.blockBox(v3(0, -(H + poolHalf) / 2, -50), v3(2 * H, H - poolHalf, 100));
  m.blockBox(v3((H + poolHalf) / 2, 0, -50), v3(H - poolHalf, 2 * poolHalf, 100));
  m.blockBox(v3(-(H + poolHalf) / 2, 0, -50), v3(H - poolHalf, 2 * poolHalf, 100));
  m.blockBox(v3(0, 0, -poolDepth - 50), v3(2 * poolHalf, 2 * poolHalf, 100));
  m.place('SM_BeachPool', v3());
  m.setMat('SM_BeachPool', WHITE, { roughness: 0.1 });
  m.place('SM_BeachFloat', v3(-250, 200, -30));
  m.place('SM_BeachBall', v3(250, -200, -poolDepth));
  m.blockCylinder(v3(250, -200, -poolDepth), 58, 120);
  m.buildFence('SM_BeachFence');

  for (const s of [1, -1]) {
    m.place('SM_BeachTower', v3(s * 1800, 0, 0), [0, s > 0 ? 0 : 180, 0]);
    m.blockBox(v3(s * 1800, 0, 150), v3(500, 500, 300));
    m.addRamp('SM_BeachSlide', v3(s * 670, 0, 0), s > 0 ? 0 : 180, 900, 300, 300);
  }
  m.addMover('SM_BeachRaft', v3(1800, 400, 0), v3(1800, 400, 300), 2.5, 2, 0);
  m.addMover('SM_BeachRaft', v3(-1800, -400, 0), v3(-1800, -400, 300), 2.5, 2, 4.5);

  for (const s of [1, -1]) {
    const y = s * 1700;
    m.place('SM_BeachPier', v3(0, y, 0));
    m.blockBox(v3(0, y, 75), v3(1400, 300, 150));
    m.addRamp('SM_BeachPierRamp', v3(1280, y, 0), 180, 600, 150, 300);
    m.addRamp('SM_BeachPierRamp', v3(-1280, y, 0), 0, 600, 150, 300);
  }

  for (const p of [v3(1200, 600, 0), v3(-1200, -600, 0), v3(1200, -600, 0), v3(-1200, 600, 0)]) {
    m.place('SM_BeachCastle', p, [0, p.y > 0 ? 0 : 180, 0]);
    m.blockBox(v3(p.x, p.y, 75), v3(200, 200, 150));
  }
  let k = 0;
  for (const p of [v3(900, 1150, 0), v3(-900, 1150, 0), v3(900, -1150, 0), v3(-900, -1150, 0)]) {
    const rot = [0, 30 + 40 * k, 0];
    m.place(k % 2 ? 'SM_BeachSurfA' : 'SM_BeachSurfB', p, rot);
    m.blockBox(v3(p.x, p.y, 110), v3(64, 18, 220), rot);
    k++;
  }
  for (const p of [v3(400, 1150, 0), v3(-400, -1150, 0)]) {
    m.place('SM_BeachBall', p, [0, p.x, 0]);
    m.blockCylinder(p, 58, 120);
  }
  for (const p of [v3(2150, 2150, 0), v3(-2150, 2150, 0), v3(2150, -2150, 0), v3(-2150, -2150, 0)]) {
    m.place('SM_BeachPalm', p, [0, Math.atan2(p.y, p.x) / DEG, 0]);
    m.blockCylinder(p, 35, 400);
  }

  const R = seeded(99);
  {
    const G = 5500, top = -5, sand = 0xffe3a8;
    m.slabs.push({ c: v3(0, (G + poolHalf) / 2, top - 100), size: v3(2 * G, G - poolHalf, 200), color: sand, rough: 0.8, shadow: true });
    m.slabs.push({ c: v3(0, -(G + poolHalf) / 2, top - 100), size: v3(2 * G, G - poolHalf, 200), color: sand, rough: 0.8, shadow: true });
    m.slabs.push({ c: v3((G + poolHalf) / 2, 0, top - 100), size: v3(G - poolHalf, 2 * poolHalf, 200), color: sand, rough: 0.8, shadow: true });
    m.slabs.push({ c: v3(-(G + poolHalf) / 2, 0, top - 100), size: v3(G - poolHalf, 2 * poolHalf, 200), color: sand, rough: 0.8, shadow: true });
    m.slabs.push({ c: v3(0, 0, -160), size: v3(80000, 80000, 200), color: 0x3cc3ee, rough: 0.05, shadow: false });
  }
  m.scatter('SM_BeachPalm', 22, 3000, 5200, 1, 1.6, R);
  m.scatter('SM_BeachUmbrella', 8, 2900, 4800, 1.5, 2.2, R);
  m.scatter('SM_BeachUmbrella2', 8, 2900, 4800, 1.5, 2.2, R);
  m.scatter('SM_BeachCastle', 6, 3200, 5000, 2, 3.5, R);
  m.scatter('SM_BeachBall', 6, 3000, 5000, 2, 3.5, R);
  m.scatter('SM_BeachIsland', 6, 14000, 22000, 1.5, 3, R, false, 0, -80);
  m.place('SM_BeachLighthouse', v3(-4800, 3800, 0), [0, 0, 0], 1.3);
  m.place('SM_BeachRaft', v3(7000, 1500, -40), [0, 20, 0], 1.5);
  m.buildClouds(16, 8000, 18000);

  Object.assign(m.look, { sun: [-60, 200, 0], sunIntensity: 10, skyLuminance: [1.5, 1.8, 2.3], fogColor: 0xd5f3ff,
    fogDensity: 0.006, saturation: 1.18, exposureBias: 0.3 });

  m.probe('pool floor is 40 cm down', 0, 300, -40);
  m.probe('tower top is 3 m', 1800, -150, 300);
  m.probe('slide halfway is 1.5 m', 1120, 0, 150, true);
  m.probe('west slide halfway', -1120, 0, 150, true);
  m.probe('pier top is 1.5 m', 0, 1700, 150);
  m.probe('pier ramp halfway is 0.75 m', 980, -1700, 75, true);
}

// =====================================================================================================
// 蒸氣齒輪工廠 Steam Gear Factory
// =====================================================================================================
function buildFactory(m) {
  m.buildFloor('SM_FacTile', (X, Y) => ((X + Y) % 2 ? 0xa7b1bc : 0x96a1ad), noSkip);
  m.buildFence('SM_FacFence');

  m.addTurntable('SM_FacGearPlatform', v3(), 450, 100, 12);
  m.addRamp('SM_FacRampLow', v3(930, 0, 0), 180, 500, 100, 300);
  m.addRamp('SM_FacRampLow', v3(-930, 0, 0), 0, 500, 100, 300);

  for (const s of [1, -1]) {
    const c = v3(s * 1700, 1700, 0);
    m.place('SM_FacPlatform', c);
    m.blockBox(v3(c.x, c.y, 150), v3(600, 600, 300));
  }
  m.place('SM_FacCatwalk', v3(0, 1850, 0));
  m.blockBox(v3(0, 1850, 285), v3(2800, 200, 30));
  m.addRamp('SM_FacRamp', v3(-1700, 620, 0), 90, 800, 300, 300);
  m.addMover('SM_FacLift', v3(1700, 1250, 0), v3(1700, 1250, 300), 2.5, 2, 0);

  for (const s of [1, -1]) {
    const c = v3(s * 1700, -1700, 0);
    m.place('SM_FacBoiler', c, [0, yFacingCentre(c.x, c.y), 0]);
    m.blockCylinder(c, 250, 690);
  }

  for (const K of [{ p: v3(900, 900, 0), n: 1, yaw: 10 }, { p: v3(-900, 900, 0), n: 2, yaw: 0 },
    { p: v3(900, -900, 0), n: 2, yaw: 25 }, { p: v3(-900, -900, 0), n: 1, yaw: 40 }]) {
    for (let i = 0; i < K.n; i++) m.place('SM_FacCrate', v3(K.p.x, K.p.y, 100 * i), [0, K.yaw + 12 * i, 0]);
    m.blockBox(v3(K.p.x, K.p.y, 50 * K.n), v3(105, 105, 100 * K.n), [0, K.yaw, 0]);
  }
  for (const p of [v3(500, -1250, 0), v3(-500, -1250, 0), v3(1300, -600, 0), v3(-1300, -600, 0), v3(0, 1300, 0)]) {
    m.place('SM_FacBarrel', p, [0, p.x * 0.07, 0]);
    m.blockCylinder(p, 46, 110);
  }
  for (const s of [1, -1]) {
    m.place('SM_FacPipe', v3(s * 1450, 0, 0));
    m.blockBox(v3(s * 1450, 0, 40), v3(80, 300, 80));
  }
  for (const p of [v3(0, -1550, 0), v3(1000, 400, 0), v3(-1000, -400, 0)]) {
    m.place('SM_FacCog', p);
    m.blockBox(v3(p.x, p.y, 95), v3(185, 40, 190));
  }

  const R = seeded(5);
  m.buildGround(0xc7b39a);
  m.scatter('SM_FacShed', 10, 4000, 7500, 1, 1.5, R, true, 90);
  m.setMat('SM_FacSteam', WHITE, { selfLit: 0.5, roughness: 0.9 });
  for (let i = 0; i < 7; i++) {
    const a = (2 * Math.PI * (i + R.range(-0.3, 0.3))) / 7, d = R.range(5000, 8000), s = R.range(1, 1.5);
    const p = v3(Math.cos(a) * d, Math.sin(a) * d, 0);
    m.place('SM_FacChimney', p, [0, 0, 0], s);
    m.place('SM_FacSteam', v3(p.x, p.y, 2350 * s), [0, R.range(0, 360), 0], s * 1.4, WHITE, false);
    m.place('SM_FacSteam', v3(p.x + 300, p.y + 200, 2350 * s + 700), [0, R.range(0, 360), 0], s * 1.8, WHITE, false);
  }
  for (let i = 0; i < 6; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / 6, d = 3600 + 400 * (i % 2);
    m.addSpinner('SM_FacWallGear', v3(Math.cos(a) * d, Math.sin(a) * d, 600), [0, a / DEG + 90, 90], 1.2, i % 2 ? 20 : -20);
  }
  m.scatter('SM_FacCrate', 14, 2900, 4200, 1.5, 3, R);
  m.scatter('SM_FacBarrel', 10, 2900, 4200, 1.5, 2.5, R);
  m.buildClouds(12, 9000, 18000);

  Object.assign(m.look, { sun: [-30, 70, 0], sunIntensity: 8, sunColor: [1, 0.83, 0.62], skyIntensity: 1.9,
    skyLuminance: [1.8, 1.5, 1.3], fogColor: 0xffd6ad, fogDensity: 0.016, saturation: 1.1, exposureBias: 0.5 });

  m.probe('gear platform top is 1 m', 200, 100, 100);
  m.probe('gear ramp halfway is 0.5 m', 680, 0, 50, true);
  m.probe('west gear ramp halfway', -680, 0, 50, true);
  m.probe('NW platform top is 3 m', -1700, 1600, 300);
  m.probe('catwalk is 3 m', 0, 1850, 300);
  m.probe('NW ramp halfway is 1.5 m', -1700, 1020, 150, true);
}

const BUILDERS = { Candy: buildCandy, Toy: buildToy, Ice: buildIce, Beach: buildBeach, Factory: buildFactory };
const cache = {};

/** Build (once) and return the map data for a theme. */
export function getMap(theme) {
  if (!BUILDERS[theme]) theme = 'Candy';
  if (!cache[theme]) {
    const m = new MapBuilder(theme);
    m.probe('floor at ground level', 1000, -300, 0);
    BUILDERS[theme](m);
    cache[theme] = m.build();
  }
  return cache[theme];
}

/** Top-surface centre of a lift/shuttle at match time t (seconds); same easing as ABASArena::MoverLocation. */
export function moverTop(mv, t) {
  if (mv.kind === 'turntable') return mv.A;
  const period = 2 * (mv.travel + mv.wait);
  let x = (t + mv.phase) % period;
  if (x < 0) x += period;
  const ease = (u) => u * u * (3 - 2 * u);
  const L = (a, b, u) => v3(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
  if (x < mv.wait) return mv.A;
  x -= mv.wait;
  if (x < mv.travel) return L(mv.A, mv.B, ease(x / mv.travel));
  x -= mv.travel;
  if (x < mv.wait) return mv.B;
  x -= mv.wait;
  return L(mv.B, mv.A, ease(x / mv.travel));
}

/** Turntable yaw (degrees) at match time t. */
export function moverYaw(mv, t) {
  return mv.kind === 'turntable' ? (t * mv.spin) % 360 : 0;
}
