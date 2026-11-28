// Automated checks for the shared game code (no browser needed): node test/run.js
// Mirrors the Unreal self-test: map height probes, spawn points clear, movement numbers, walls, shooting.

import { getMap, THEMES, spawnPoint, NUM_SPAWNS } from '../shared/maps.js';
import { World } from '../shared/physics.js';
import { Character } from '../shared/character.js';
import { DEFAULT_TUNING, SHAPE } from '../shared/tuning.js';
import { v3, vdist2d } from '../shared/math.js';

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
}

const T = { ...DEFAULT_TUNING };
const DT = 1 / 60;

function settle(world, x, y, z, seconds = 2, setup) {
  const c = new Character(1, T);
  c.spawn(v3(x, y, z), 0, -10);
  if (setup) setup(c);
  let t = 0;
  for (; t < seconds; t += DT) { world.setTime(t); c.tick(DT, t, world); }
  return c;
}

for (const theme of THEMES) {
  const map = getMap(theme);
  const world = new World(map);
  // Height probes: drop a capsule from 3 m above and see where the feet land.
  for (const p of map.probes) {
    // Movers at time 0 sit at their start; skip probes that would land on one (none do in the layouts).
    const c = settle(world, p.x, p.y, p.z + 300 + SHAPE.standHalf);
    const feet = c.feetZ();
    const tol = p.slope ? 8 : 3;
    check(`${theme}: ${p.name}`, Math.abs(feet - p.z) <= tol && c.grounded, `feet ${feet.toFixed(1)} want ${p.z}`);
  }
  // Spawn points: free capsule, lands on the floor.
  for (let i = 0; i < NUM_SPAWNS; i++) {
    const s = spawnPoint(i);
    const free = world.capsuleFree(s.loc, SHAPE.standHalf, SHAPE.radius);
    const c = settle(world, s.loc.x, s.loc.y, s.loc.z, 1);
    check(`${theme}: spawn ${i} clear`, free && c.grounded && Math.abs(c.feetZ()) < 3 && vdist2d(c.pos, s.loc) < 5,
      `free=${free} feet=${c.feetZ().toFixed(1)}`);
  }
  // Movers really move.
  if (map.movers.length) {
    const w2 = new World(map);
    w2.setTime(0);
    const a = map.movers.map((m, i) => (m.kind === 'turntable' ? 0 : JSON.stringify(w2.movers[i].top)));
    w2.setTime(3.7);
    const moved = map.movers.every((m, i) => m.kind === 'turntable' ? Math.abs(w2.movers[i].yaw) > 1 : JSON.stringify(w2.movers[i].top) !== a[i]);
    check(`${theme}: ${map.movers.length} moving platforms move`, moved);
  }
}

// ---- movement numbers on Candy open floor (1000, -300) ----
{
  const world = new World(getMap('Candy'));
  const start = () => settle(world, -1800, -500, 200, 1);
  // walk speed
  let c = start();
  c.yaw = 0; c.inputMove(0, 1);
  let t = 1;
  for (let i = 0; i < 90; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('walk speed 4.5 m/s', Math.abs(Math.hypot(c.vel.x, c.vel.y) - 450) < 5, Math.hypot(c.vel.x, c.vel.y).toFixed(1));
  c.inputSprint(true);
  for (let i = 0; i < 90; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('sprint speed 7 m/s', Math.abs(Math.hypot(c.vel.x, c.vel.y) - 700) < 5, Math.hypot(c.vel.x, c.vel.y).toFixed(1));
  // slide
  const before = { ...c.pos };
  c.inputCrouch(true, t);
  check('slide starts', c.sliding);
  let slideEnd = null;
  for (let i = 0; i < 180; i++, t += DT) {
    world.setTime(t); c.tick(DT, t, world);
    if (!c.sliding && !slideEnd) slideEnd = { ...c.pos };
  }
  const slideDist = slideEnd ? Math.hypot(slideEnd.x - before.x, slideEnd.y - before.y) : -1;
  check('slide about 4 m', slideDist > 340 && slideDist < 470, slideDist.toFixed(0) + ' cm');
  check('crouched after slide (crouch held)', c.crouched);
  c.inputCrouch(false, t); c.inputMove(0, 0); c.inputSprint(false);
  for (let i = 0; i < 60; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('stands up and stops', !c.crouched && Math.hypot(c.vel.x, c.vel.y) < 1);
  // jump height
  c = start(); t = 5;
  const z0 = c.feetZ(); let zmax = z0;
  c.inputJump(t);
  for (let i = 0; i < 120; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); zmax = Math.max(zmax, c.feetZ()); }
  check('jump height 1 m', Math.abs(zmax - z0 - 100) < 4, (zmax - z0).toFixed(1));
  check('lands again', c.grounded && Math.abs(c.feetZ() - z0) < 2);
}

// ---- walk up the Candy cake ramp onto the cake (1.5 m) ----
{
  const world = new World(getMap('Candy'));
  const c = settle(world, 1300, 0, 200, 1);
  c.yaw = 180; c.inputMove(0, 1);
  let t = 1;
  for (let i = 0; i < 240; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('walks up the cake ramp onto the cake', c.grounded && Math.abs(c.feetZ() - 150) < 3, `feet ${c.feetZ().toFixed(1)} x ${c.pos.x.toFixed(0)}`);
}

// ---- step into the beach pool (40 cm) and back out ----
{
  const world = new World(getMap('Beach'));
  const c = settle(world, 0, 800, 200, 1);
  c.yaw = -90; c.inputMove(0, 1);
  let t = 1;
  for (let i = 0; i < 90; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('steps down into the pool', Math.abs(c.feetZ() + 40) < 3, `feet ${c.feetZ().toFixed(1)} y ${c.pos.y.toFixed(0)}`);
  c.yaw = 90;
  for (let i = 0; i < 120; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('steps back out of the pool', Math.abs(c.feetZ()) < 3 && c.pos.y > 560, `feet ${c.feetZ().toFixed(1)} y ${c.pos.y.toFixed(0)}`);
}

// ---- ride a lift up (Candy SE biscuit) ----
{
  const map = getMap('Candy');
  const world = new World(map);
  const mv = map.movers[0];
  const c = settle(world, mv.A.x, mv.A.y, 300, 0.01);
  let t = 0, top = 0;
  for (let i = 0; i < 60 * 9; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); top = Math.max(top, c.feetZ()); }
  check('lift carries you up to 3 m', top > 290, `max feet ${top.toFixed(1)}`);
}

// ---- turntable turns the rider (Factory) ----
{
  const world = new World(getMap('Factory'));
  const c = settle(world, 300, 0, 300, 0.5);
  const a0 = Math.atan2(c.pos.y, c.pos.x);
  let t = 0.5;
  for (let i = 0; i < 60 * 5; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  const a1 = Math.atan2(c.pos.y, c.pos.x);
  const deg = ((a1 - a0) * 180) / Math.PI;
  check('gear platform turns the rider ~12 deg/s', Math.abs(deg - 60) < 6 && Math.abs(c.feetZ() - 100) < 3, deg.toFixed(1) + ' deg');
}

// ---- wall drawing: rectangle, min area, blocks movement and bullets, cannot stand on it ----
{
  const world = new World(getMap('Candy'));
  const c = settle(world, 1000, -800, 200, 1);
  c.yaw = 90; c.pitch = 20;
  let wall = null;
  c.onWall = (w) => { wall = w; };
  c.inputDrawWall(1);
  check('first click starts drawing', c.drawing);
  c.yaw = 140; c.pitch = -30;
  const r = c.drawRect();
  check('rectangle grows with view', r && r.sx > 50 && r.sy > 50, r ? `${r.sx.toFixed(0)} x ${r.sy.toFixed(0)}` : '');
  c.inputDrawWall(1);
  check('second click spawns a wall', wall && !c.drawing);
  // too small
  wall = null;
  c.yaw = 90; c.pitch = 0;
  c.inputDrawWall(2); c.yaw = 91; c.inputDrawWall(2);
  check('tiny wall is not spawned', wall === null);
  // left click while drawing cancels and fires
  c.inputDrawWall(3);
  c.inputStartFire();
  check('fire while drawing cancels drawing', !c.drawing && c.wantsFire);
  c.inputStopFire();
  // reload blocks drawing
  c.ammo = 5; c.inputReload(4);
  c.inputDrawWall(4);
  check('cannot draw while reloading', !c.drawing);
}
{
  // Walls/blocks block walking and bullets, and can be stood on (user decision 2026-11-28).
  const world = new World(getMap('Candy'));
  world.setWall(7, { c: v3(1000, -500, 100), sx: 300, sy: 200, yaw: 90, thick: 3 });
  const c = settle(world, 1000, -800, 200, 1);
  c.yaw = 90; c.inputMove(0, 1);
  let t = 1;
  for (let i = 0; i < 120; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); }
  check('wall blocks walking', c.pos.y < -500 - 35 + 1, `y ${c.pos.y.toFixed(1)}`);
  const hit = world.raycast(v3(1000, -800, 100), v3(1000, -200, 100));
  check('wall blocks bullets', hit && hit.shape.kind === 'wall');
  const s = settle(world, 1000, -500, 400, 2);
  check('can stand on top of a drawn block', Math.abs(s.feetZ() - 200) < 3, `feet ${s.feetZ().toFixed(1)}`);
}

// ---- shooting: spread, recoil, rate, headshots ----
{
  const world = new World(getMap('Candy'));
  const a = settle(world, 1000, -800, 200, 1);
  const b = settle(world, 1000, 0, 200, 1);
  a.yaw = 90; a.pitch = 0;
  const shots = [];
  a.onShot = (o, d) => shots.push({ o, d });
  a.inputStartFire();
  let t = 10;
  for (let i = 0; i < 60; i++, t += DT) { world.setTime(t); a.tick(DT, t, world); }
  check('assault rifle 750 rounds/min (about 12-13 in 1 s)', shots.length >= 12 && shots.length <= 14, String(shots.length));
  check('recoil raises the view', a.pitch > 2, a.pitch.toFixed(2));
  a.inputStopFire();
  // body and head hit zones
  const eye = a.eye();
  const toBody = { x: b.pos.x - eye.x, y: b.pos.y - eye.y, z: b.pos.z - eye.z };
  check('ray hits body', b.rayHit(eye, toBody)?.head === false);
  const headC = { x: b.pos.x, y: b.pos.y, z: b.pos.z + b.half - SHAPE.headRadius };
  const toHead = { x: headC.x - eye.x, y: headC.y - eye.y, z: headC.z - eye.z };
  check('ray hits head', b.rayHit(eye, toHead)?.head === true);
  // magazine + reload
  a.ammo = 1; a.inputStartFire();
  for (let i = 0; i < 10; i++, t += DT) { world.setTime(t); a.tick(DT, t, world); }
  check('empty magazine starts reload', a.reloading);
  for (let i = 0; i < 130; i++, t += DT) { world.setTime(t); a.tick(DT, t, world); }
  check('reload refills to 30', a.ammo > 0 && a.ammo <= 30);
}

// ---- guns: modes, pellets, aiming, body parts ----
{
  const world = new World(getMap('Candy'));
  const mk = (gun) => { const c = settle(world, -1800, -500, 200, 1); c.setWeapon(gun); c.spawn(c.pos, 0, -10); return c; };
  const run = (c, sec, t0 = 20) => { let t = t0; for (let i = 0; i < sec * 60; i++, t += DT) { world.setTime(t); c.tick(DT, t, world); } return t; };
  check('11 guns defined', Object.keys(T.Weapons).length === 11);
  let c = mk('Pistol'); let n = 0; c.onShot = () => n++;
  c.inputStartFire(); run(c, 1);
  check('semi-auto: holding fires once', n === 1, String(n));
  c.inputStopFire(); run(c, 0.1, 21); c.inputStartFire(); run(c, 0.1, 21.2);
  check('semi-auto: a new pull fires again', n === 2, String(n));
  c = mk('Burst'); n = 0; c.onShot = () => n++;
  c.inputStartFire(); run(c, 0.05); c.inputStopFire(); run(c, 0.5, 20.05);
  check('burst rifle: one pull fires 3', n === 3, String(n));
  c = mk('Shotgun'); let dirs = null; c.onShot = (o, d) => { dirs = d; };
  c.inputStartFire(); run(c, 0.05);
  check('shotgun fires 8 pellets', dirs && dirs.length === 8);
  check('magazine sizes follow the gun', mk('LMG').ammo === 100 && mk('Sniper').ammo === 5);
  c = mk('AR'); const hip = c.spreadDeg(); c.inputAim(true); run(c, 0.5);
  check('aiming down sights shrinks spread', c.spreadDeg() < hip * 0.5, `${hip.toFixed(2)} -> ${c.spreadDeg().toFixed(2)}`);
  c.inputMove(0, 1); run(c, 1.5, 21);
  check('aiming slows you to 60%', Math.abs(Math.hypot(c.vel.x, c.vel.y) - 450 * 0.6) < 5, Math.hypot(c.vel.x, c.vel.y).toFixed(0));
  // Aim is a toggle (2026-11-28): sprinting lowers it for a while, it comes back afterwards; only death ends it.
  c = mk('AR'); c.inputToggleAim(); run(c, 0.5);
  check('aim toggle: one press stays aimed', c.aimHeld && c.aim === 1);
  c.inputMove(0, 1); c.inputSprint(true); run(c, 1.5, 22);
  check('aim toggle: sprint still works and pauses aim', c.isSprinting() && c.aim === 0 && c.aimPaused() && Math.abs(Math.hypot(c.vel.x, c.vel.y) - 700) < 5, Math.hypot(c.vel.x, c.vel.y).toFixed(0));
  c.inputSprint(false); run(c, 0.5, 24);
  check('aim toggle: aim comes back after sprinting', c.aim === 1 && !c.aimPaused());
  c.inputToggleAim(); run(c, 0.5, 25);
  check('aim toggle: second press stops aiming', !c.aimHeld && c.aim === 0);
  c.inputToggleAim(); c.spawn(c.pos, 0, 26);
  check('aim toggle: respawn resets it', !c.aimHeld);
  c = mk('LMG'); c.inputMove(0, 1); run(c, 1.5);
  check('LMG walks at 88%', Math.abs(Math.hypot(c.vel.x, c.vel.y) - 450 * 0.88) < 5, Math.hypot(c.vel.x, c.vel.y).toFixed(0));
  const { damageFor } = await import('../shared/character.js');
  const tgt = settle(world, 1000, 0, 200, 1); tgt.yaw = 180;
  const shoot = (z, y = 0) => tgt.rayHit(v3(400, y, z), v3(1200, 0, 0));
  const base = tgt.pos.z;
  check('head hit', shoot(base + 72)?.part === 'head');
  check('torso hit', shoot(base + 25)?.part === 'body');
  check('leg hit', shoot(base - 50, 11)?.part === 'limb');
  const W = T.Weapons;
  check('sniper: headshot 200, body 100, leg 90', damageFor(W.Sniper, 'head') === 200 && damageFor(W.Sniper, 'body') === 100 && damageFor(W.Sniper, 'limb') === 90);
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
