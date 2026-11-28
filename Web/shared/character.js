// One player or bot: movement, slide, rifle, recoil/spread, wall drawing. Ported from ABASCharacter.
// The client runs this for its own player; the server runs it for bots. Hit results, damage,
// walls and scores are decided by the server (room.js).

import {
  v3, vcopy, vadd, vsub, vscale, vdot, vlen, vlen2d, vnorm, clamp, normAxis, dirFromRot,
  rotAxes, randCone, frand,
} from './math.js';
import { SHAPE, CMC } from './tuning.js';
import { makeBox, raySphere, rayBox } from './physics.js';
import { DEFAULT_WEAPONS, DEFAULT_WEAPON } from './weapons.js';
import { bodyParts } from './body.js';

const SUBSTEP = 1 / 60;

export class Character {
  constructor(id, tuning) {
    this.id = id;
    this.T = tuning;
    this.pos = v3();
    this.vel = v3();
    this.yaw = 0;
    this.pitch = 0;
    this.crouched = false;
    this.grounded = false;
    this.base = -1;          // index of the mover we stand on, -1 = none
    this.health = tuning.MaxHealth;
    this.dead = false;
    this.spawnProtEnd = 0;
    this.weapons = tuning.Weapons || DEFAULT_WEAPONS;
    this.setWeapon(DEFAULT_WEAPON);
    this.reloading = false;
    this.reloadEnd = 0;
    this.aimHeld = false;
    this.aim = 0;            // 0 = hip, 1 = fully aimed down sights
    this.trigger = false;    // a fresh trigger pull waiting to be used (semi / burst)
    this.burstLeft = 0;
    this.autoTrigger = false; // bots: holding the trigger keeps firing semi guns
    this.wantsFire = false;
    this.nextFireTime = 0;
    this.lastShotTime = -100;
    this.bloom = 0;
    this.recoil = { p: 0, y: 0 };
    this.move = { x: 0, y: 0 }; // x = right, y = forward (-1..1)
    this.sprintHeld = false;
    this.crouchHeld = false;
    this.sliding = false;
    this.slideStart = 0;
    this.slideReady = 0;
    this.slideDecel = 0;
    this.drawing = false;
    this.draw = null;       // { A: first point (world, fixed) }
    this.jumpQueued = false;
    // hooks, set by the owner
    this.onShot = null;     // (eye, dir) => void
    this.onWall = null;     // ({ c, sx, sy, yaw }) => void
    this.onMessage = null;  // (text, color) => void
  }

  /** Pick the gun (used before a spawn). */
  setWeapon(id) {
    this.weaponId = this.weapons[id] ? id : DEFAULT_WEAPON;
    this.W = this.weapons[this.weaponId];
    this.ammo = this.W.Mag;
  }

  get half() { return this.crouched ? SHAPE.crouchHalf : SHAPE.standHalf; }
  get eyeOffset() { return this.crouched ? SHAPE.eyeCrouch : SHAPE.eyeStand; }
  eye() { return v3(this.pos.x, this.pos.y, this.pos.z + this.eyeOffset); }
  aimDir() { return dirFromRot(this.pitch, this.yaw); }
  feetZ() { return this.pos.z - this.half; }
  isSpawnProtected(now) { return now < this.spawnProtEnd; }

  /** Put the character at a spawn point, fully reset (UE: new pawn). */
  spawn(loc, yaw, now) {
    const T = this.T;
    this.pos = vcopy(loc);
    this.vel = v3();
    this.yaw = yaw;
    this.pitch = 0;
    this.crouched = false;
    this.grounded = false;
    this.base = -1;
    this.health = T.MaxHealth;
    this.dead = false;
    this.spawnProtEnd = now + T.SpawnProtectionTime;
    this.ammo = this.W.Mag;
    this.reloading = false;
    this.wantsFire = false;
    this.aimHeld = false;
    this.aim = 0;
    this.trigger = false;
    this.burstLeft = 0;
    this.bloom = 0;
    this.recoil = { p: 0, y: 0 };
    this.sliding = false;
    this.slideReady = 0;
    this.drawing = false;
    this.draw = null;
    this.jumpQueued = false;
  }

  msg(text, color) { if (this.onMessage) this.onMessage(text, color); }

  // =========================================================================================
  // Input (same rules as ABASCharacter::Input*)
  // =========================================================================================
  inputMove(x, y) { this.move.x = x; this.move.y = y; }
  inputStartFire() {
    if (this.dead) return;
    if (this.drawing) this.cancelDraw(); // left click while drawing cancels it and fires at once
    this.wantsFire = true;
    this.trigger = true;
  }
  inputStopFire() { this.wantsFire = false; }
  /**
   * Aim down sights on/off (user decision 2026-11-28: a toggle). aimHeld is the toggle state: sprinting,
   * sliding and drawing only lower the gun for a while (aimPaused), and it comes back up afterwards.
   * Only death (spawn) really turns it off. Bots never aim, so they are unaffected.
   */
  inputAim(on) { this.aimHeld = !!on; }
  inputToggleAim() { if (!this.dead) this.aimHeld = !this.aimHeld; }
  /** The aim toggle is on but temporarily lowered (sprint / slide / drawing a wall). */
  aimPaused() { return this.aimHeld && !this.canAim(); }
  canAim() { return this.aimHeld && !this.drawing && !this.sliding && !this.isSprinting(); }
  inputDrawWall(now) {
    if (this.dead) return null;
    if (!this.drawing) {
      if (this.reloading) { this.msg('換彈中不能畫牆', '#ffcc4d'); return null; }
      this.beginDraw();
      this.drawStartTime = now;
      return null;
    }
    return this.finishDraw();
  }
  /** Button released: places the wall if it is big enough; otherwise keeps drawing (a tap, then tap again to place). */
  inputDrawWallRelease(now) {
    if (this.dead || !this.drawing) return null;
    const r = this.drawRect();
    if (!r || !r.valid) return null;
    return this.finishDraw();
  }
  inputJump(now) {
    if (this.dead || this.drawing) return;
    this.jumpQueued = true;
  }
  inputSprint(held) { this.sprintHeld = held; }
  inputCrouch(held, now) {
    // While drawing, the eye height must not change (the corner would leave the crosshair): apply it afterwards.
    if (this.drawing) { this.crouchPending = held; return; }
    this.crouchHeld = held;
    if (held && !this.dead && !this.drawing) this.tryStartSlide(now);
  }
  inputReload(now) { if (!this.drawing) this.startReload(now); }

  // =========================================================================================
  // Tick
  // =========================================================================================
  /** world: physics World already set to `now`. */
  tick(dt, now, world) {
    this.world = world; // wall drawing snaps its points to what the crosshair hits
    if (this.dead) return;
    this.updateMovementState(now, world);
    const canAim = this.canAim();
    const rate = dt / Math.max(0.01, this.T.AdsTime ?? 0.15);
    this.aim = clamp(this.aim + (canAim ? rate : -rate), 0, 1);
    this.tickWeapon(now);
    this.updateRecoilAndBloom(dt, now);
    let left = Math.min(dt, 0.25);
    while (left > 1e-6) {
      const step = Math.min(SUBSTEP, left);
      this.physStep(step, now - left + step, world);
      left -= step;
    }
  }

  updateMovementState(now, world) {
    const T = this.T;
    if (this.sliding) {
      const s2 = vlen2d(this.vel);
      if (s2 <= T.CrouchSpeed + 5 || !this.grounded || now - this.slideStart > 2) this.endSlide(now);
    }
    if (!this.drawing && !this.sliding) {
      if (this.crouchHeld && !this.crouched && this.grounded) this.setCrouched(true, world);
      else if (!this.crouchHeld && this.crouched) this.setCrouched(false, world);
    }
  }

  isSprinting() {
    return this.sprintHeld && this.move.y > 0.1 && !this.wantsFire && !this.crouched && !this.drawing && !this.sliding;
  }

  maxSpeed() {
    const T = this.T;
    const k = this.W.Move * (1 + ((T.AdsMoveScale ?? 0.6) - 1) * this.aim);
    if (this.crouched) return T.CrouchSpeed * k;
    return (this.isSprinting() ? T.SprintSpeed : T.WalkSpeed) * k;
  }

  /** Change capsule height; standing up needs head room. Feet stay where they are. */
  setCrouched(c, world) {
    if (c === this.crouched) return true;
    const d = SHAPE.standHalf - SHAPE.crouchHalf;
    if (c) {
      this.crouched = true;
      if (this.grounded) this.pos.z -= d;
      return true;
    }
    const p = v3(this.pos.x, this.pos.y, this.grounded ? this.pos.z + d : this.pos.z);
    if (world && !world.capsuleFree(p, SHAPE.standHalf, SHAPE.radius - 1)) return false;
    this.pos = p;
    this.crouched = false;
    return true;
  }

  tryStartSlide(now) {
    const T = this.T;
    const v2 = v3(this.vel.x, this.vel.y, 0);
    const sprinting = this.sprintHeld && this.move.y > 0.1 && vlen(v2) > T.WalkSpeed + 25;
    if (this.sliding || !sprinting || !this.grounded || now < this.slideReady) return;
    this.sliding = true;
    this.slideStart = now;
    this.setCrouched(true, null);
    const V0 = T.SlideStartSpeed, V1 = T.CrouchSpeed;
    this.slideDecel = Math.max(1, (V0 * V0 - V1 * V1) / (2 * Math.max(1, T.SlideDistance)));
    const d = vnorm(v2);
    this.vel = v3(d.x * V0, d.y * V0, this.vel.z);
  }

  endSlide(now) {
    if (!this.sliding) return;
    this.sliding = false;
    this.slideReady = now + this.T.SlideCooldown;
  }

  // ---- velocity (UE CharacterMovementComponent, simplified) ----
  calcVelocity(dt) {
    const T = this.T;
    const blocked = this.drawing || this.sliding || this.dead;
    let mx = blocked ? 0 : this.move.x, my = blocked ? 0 : this.move.y;
    const mag = Math.min(1, Math.hypot(mx, my));
    const ax = rotAxes(0, this.yaw, 0);
    let dir = v3(ax.x.x * my + ax.y.x * mx, ax.x.y * my + ax.y.y * mx, 0);
    const dl = vlen(dir);
    if (dl > 1e-6) dir = vscale(dir, 1 / dl);
    const maxSpeed = this.maxSpeed() * (mag > 0 ? mag : 1);
    const vh = v3(this.vel.x, this.vel.y, 0);
    const speed = vlen(vh);

    if (this.grounded) {
      if (this.sliding) {
        // Friction 0, constant deceleration so the slide covers SlideDistance.
        const ns = Math.max(0, speed - this.slideDecel * dt);
        const k = speed > 1e-6 ? ns / speed : 0;
        this.vel.x *= k; this.vel.y *= k;
        return;
      }
      if (mag > 0.01) {
        const f = Math.min(1, dt * CMC.groundFriction);
        let nv = vsub(vh, vscale(vsub(vh, vscale(dir, speed)), f));
        nv = vadd(nv, vscale(dir, CMC.maxAccel * mag * dt));
        const nl = vlen(nv);
        if (nl > maxSpeed) nv = vscale(nv, Math.max(maxSpeed, Math.min(nl, speed > maxSpeed ? speed - CMC.brakingDecel * dt : maxSpeed)) / nl);
        this.vel.x = nv.x; this.vel.y = nv.y;
      } else if (speed > 0) {
        // Braking: friction * factor plus constant deceleration, never reversing.
        const fr = CMC.groundFriction * CMC.brakingFrictionFactor;
        const ns = Math.max(0, speed - (fr * speed + CMC.brakingDecel) * dt);
        const k = ns / speed;
        this.vel.x *= k; this.vel.y *= k;
      }
    } else {
      this.vel.z -= CMC.gravity * dt;
      if (mag > 0.01) {
        const nv = vadd(vh, vscale(dir, CMC.maxAccel * T.AirControl * mag * dt));
        const nl = vlen(nv);
        const cap = Math.max(maxSpeed, speed);
        const s = nl > cap ? cap / nl : 1;
        this.vel.x = nv.x * s; this.vel.y = nv.y * s;
      }
    }
  }

  physStep(dt, now, world) {
    const T = this.T;
    // Ride the platform we stand on.
    if (this.grounded && this.base >= 0) {
      const m = world.movers[this.base];
      if (m.mv.kind === 'turntable') {
        const da = m.mv.spin * dt * Math.PI / 180;
        const cx = m.mv.A.x, cy = m.mv.A.y;
        const rx = this.pos.x - cx, ry = this.pos.y - cy;
        this.pos.x = cx + rx * Math.cos(da) - ry * Math.sin(da);
        this.pos.y = cy + rx * Math.sin(da) + ry * Math.cos(da);
        this.yaw = normAxis(this.yaw + m.mv.spin * dt);
      } else {
        const a = world.moverTopAt(this.base, now - dt), b = world.moverTopAt(this.base, now);
        this.pos = vadd(this.pos, vsub(b, a));
      }
    }

    // Jump.
    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (!this.dead && !this.drawing && this.grounded) {
        if (this.sliding) this.endSlide(now);
        if (this.crouched) this.setCrouched(false, world);
        if (!this.crouched) {
          const jz = Math.sqrt(2 * CMC.gravity * T.JumpHeight);
          this.leaveBase(world);
          this.vel.z = jz;
          this.grounded = false;
        }
      }
    }

    this.calcVelocity(dt);

    const wasGrounded = this.grounded;
    const start = vcopy(this.pos);
    const move = vscale(this.vel, dt);
    if (wasGrounded) move.z = Math.min(move.z, 0);
    this.pos = vadd(this.pos, move);
    let res = this.resolve(world);

    // Step up onto low ledges (UE MaxStepHeight 45 cm), never onto drawn walls.
    if (wasGrounded && res.wallHit && !res.wallHitUnwalkable && (move.x * move.x + move.y * move.y) > 1e-4) {
      const blockedPos = vcopy(this.pos);
      const tryPos = v3(start.x + move.x, start.y + move.y, start.z + SHAPE.maxStep);
      const blockedVel = vcopy(this.vel);
      if (world.capsuleFree(v3(start.x, start.y, start.z + SHAPE.maxStep), this.half, SHAPE.radius)) {
        this.pos = tryPos;
        this.resolve(world);
        const g = this.findFloor(world, SHAPE.maxStep + 2);
        const gained = Math.hypot(this.pos.x - start.x, this.pos.y - start.y) - Math.hypot(blockedPos.x - start.x, blockedPos.y - start.y);
        if (g && g.z - start.z <= SHAPE.maxStep + 1 && gained > 0.1) {
          this.pos.z = g.z;
          res = { ground: g.ground };
          // Keep walking speed through the step.
          this.vel.x = move.x / dt; this.vel.y = move.y / dt;
        } else {
          this.pos = blockedPos;
          this.vel = blockedVel;
        }
      }
    }

    // Stay glued to the floor when walking down slopes / off small steps.
    if (wasGrounded && !res.ground && this.vel.z <= 0) {
      const g = this.findFloor(world, SHAPE.maxStep);
      if (g) { this.pos.z = g.z; res = { ground: g.ground }; }
    }

    if (res.ground && this.vel.z <= 1) {
      if (!this.grounded && this.crouchHeld && !this.crouched && !this.drawing) {
        // landing while holding crouch
      }
      this.grounded = true;
      this.vel.z = 0;
      this.base = res.ground.shape.kind === 'mover' ? res.ground.shape.mover : -1;
    } else {
      if (this.grounded && !res.ground) this.leaveBase(world);
      this.grounded = false;
      this.base = -1;
    }
  }

  /**
   * Sweep the capsule straight down (up to maxDrop) and return the first walkable floor:
   * { z (new capsule centre z), ground } or null. Side contacts are ignored, so ledges beside us
   * never push us sideways.
   */
  findFloor(world, maxDrop) {
    const r = SHAPE.radius, hh = this.half;
    for (let d = 1; d <= maxDrop + 0.001; d += 3) {
      const p = v3(this.pos.x, this.pos.y, this.pos.z - d);
      const cs = world.capsuleContacts(p, hh, r);
      let best = null;
      for (const c of cs) {
        if (!c.floor || c.shape.walkable === false) continue;
        if (!best || c.up > best.up) best = c;
      }
      if (best) {
        const n = best.edgeN || best.n;
        return { z: p.z + Math.max(0, best.up) + 0.01, ground: { n, shape: best.shape } };
      }
    }
    return null;
  }

  /** Walking or jumping off a moving platform keeps its velocity (UE imparts base velocity). */
  leaveBase(world) {
    if (this.base < 0) return;
    const m = world.movers[this.base];
    if (m && m.mv.kind !== 'turntable') this.vel = vadd(this.vel, m.vel);
    this.base = -1;
  }

  /** Push the capsule out of everything; returns { ground, wallHit, wallHitUnwalkable }. */
  resolve(world) {
    let ground = null, wallHit = false, wallHitUnwalkable = false;
    for (let it = 0; it < 5; it++) {
      const cs = world.capsuleContacts(this.pos, this.half, SHAPE.radius);
      if (!cs.length) break;
      cs.sort((a, b) => b.depth - a.depth);
      for (const c of cs) {
        let n = c.n;
        const walkable = c.shape.walkable !== false;
        if (!walkable && n.z > 0.2) {
          // Drawn walls are never a floor: slide off sideways.
          const ax = c.shape.ax.x;
          const side = vdot(vsub(this.pos, c.shape.c), ax) >= 0 ? 1 : -1;
          n = v3(ax.x * side, ax.y * side, 0);
          c.depth = Math.max(c.depth, 2);
        }
        const floor = c.floor && walkable;
        if (floor) {
          // Floors push straight up (also when perched on an edge), so standing on a slope never
          // slides you downhill and low ledges can be stepped onto.
          this.pos = v3(this.pos.x, this.pos.y, this.pos.z + Math.max(0, c.up) + 0.01);
          if (this.vel.z < 0) this.vel.z = 0;
          n = c.edgeN || n;
        } else {
          this.pos = vadd(this.pos, vscale(n, c.depth + 0.01));
          const vn = vdot(this.vel, n);
          if (vn < 0) this.vel = vsub(this.vel, vscale(n, vn));
        }
        if (floor) {
          if (!ground || n.z > ground.n.z) ground = { n, shape: c.shape };
        } else if (Math.abs(n.z) < SHAPE.walkableZ) {
          wallHit = true;
          if (!walkable) wallHitUnwalkable = true;
        }
        if (n.z < -0.7 && this.vel.z > 0) this.vel.z = 0;
        break; // re-evaluate after each push (contacts change)
      }
    }
    return { ground, wallHit, wallHitUnwalkable };
  }

  // =========================================================================================
  // Weapon
  // =========================================================================================
  spreadDeg() {
    const T = this.T;
    const s2 = vlen2d(this.vel);
    let base;
    if (this.sliding || !this.grounded || s2 > T.WalkSpeed + 25) base = T.SpreadSprintAirSlide;
    else if (s2 > 30) base = T.SpreadMoving;
    else base = this.crouched ? T.SpreadCrouchStill : T.SpreadStill;
    const W = this.W;
    return (base + this.bloom) * W.HipSpread * (1 + (W.AdsSpread - 1) * this.aim);
  }

  reloadProgress(now) {
    if (!this.reloading) return 0;
    const dur = Math.max(0.01, this.W.Reload);
    return clamp(1 - (this.reloadEnd - now) / dur, 0, 1);
  }

  startReload(now) {
    if (this.dead || this.reloading || this.ammo >= this.W.Mag) return;
    this.reloading = true;
    this.burstLeft = 0;
    this.reloadEnd = now + this.W.Reload;
  }

  tickWeapon(now) {
    const W = this.W;
    if (this.reloading && now >= this.reloadEnd) {
      this.reloading = false;
      this.ammo = W.Mag;
    }
    if (this.drawing || this.reloading) { this.burstLeft = 0; return; }
    const interval = 60 / Math.max(1, W.RPM);
    // A burst in progress keeps going even after the trigger is released.
    if (this.burstLeft > 0) {
      let shots = 0;
      while (this.burstLeft > 0 && now >= this.nextFireTime && this.ammo > 0 && shots < 3) {
        this.fireShot(now);
        this.burstLeft--;
        this.nextFireTime += interval;
        shots++;
      }
      if (this.burstLeft > 0 && this.ammo <= 0) this.burstLeft = 0;
      if (this.burstLeft === 0) this.nextFireTime = Math.max(this.nextFireTime, now) + W.BurstDelay;
      return;
    }
    if (!this.wantsFire) { this.trigger = false; return; }
    if (this.ammo <= 0) { this.startReload(now); return; }
    if (W.Mode === 'Auto') {
      if (this.nextFireTime < now - interval) this.nextFireTime = now; // first shot fires at once
      let shots = 0;
      while (now >= this.nextFireTime && this.ammo > 0 && shots < 3) {
        this.fireShot(now);
        this.nextFireTime += interval;
        shots++;
      }
      return;
    }
    // Semi and burst: one pull = one shot / one burst (bots may simply hold the trigger).
    if (!this.trigger && !this.autoTrigger) return;
    if (now < this.nextFireTime) return;
    this.trigger = false;
    this.nextFireTime = now;
    if (W.Mode === 'Burst') {
      this.burstLeft = Math.max(1, W.BurstCount);
      this.tickWeapon(now);
      return;
    }
    this.fireShot(now);
    this.nextFireTime = now + interval;
  }

  fireShot(now) {
    const W = this.W;
    const aimDir = randCone(this.aimDir(), this.spreadDeg() * Math.PI / 180);
    const dirs = [];
    if (W.Pellets > 1) {
      const cone = W.PelletSpread * (1 + (W.AdsSpread - 1) * this.aim);
      for (let i = 0; i < W.Pellets; i++) dirs.push(randCone(aimDir, cone * Math.PI / 180));
    } else dirs.push(aimDir);
    this.fireInDirections(dirs, true, now);
  }

  fireInDirections(dirs, applyRecoil, now) {
    const T = this.T, W = this.W;
    if (this.ammo <= 0) return;
    this.ammo--;
    this.lastShotTime = now;
    this.spawnProtEnd = -1; // firing ends spawn protection
    if (this.onShot) this.onShot(this.eye(), dirs);
    this.bloom = Math.min(this.bloom + T.SpreadBloomPerShot, T.SpreadBloomMax);
    if (applyRecoil) {
      const kick = W.Recoil * (1 - 0.3 * this.aim);
      const yk = frand(-W.RecoilYaw, W.RecoilYaw);
      this.pitch = clamp(this.pitch + kick, -T.PitchDownLimit, T.PitchUpLimit);
      this.yaw = normAxis(this.yaw + yk);
      this.recoil.p += kick;
      this.recoil.y += yk;
    }
  }

  /** One exact bullet (tests). */
  fireInDirection(dir, applyRecoil, now) { this.fireInDirections([dir], applyRecoil, now); }

  updateRecoilAndBloom(dt, now) {
    const T = this.T;
    if (now - this.lastShotTime > 60 / Math.max(1, this.W.RPM) + 0.02) {
      this.bloom = Math.max(0, this.bloom - T.SpreadBloomRecovery * dt);
    }
    if (this.drawing) return;
    const len = Math.hypot(this.recoil.p, this.recoil.y);
    if (len < 0.001) return;
    if (now - this.lastShotTime > T.RecoilRecoveryDelay) {
      const frac = Math.min(1, (T.RecoilRecoverySpeed * dt) / len);
      const sp = this.recoil.p * frac, sy = this.recoil.y * frac;
      this.recoil.p -= sp; this.recoil.y -= sy;
      this.pitch = clamp(this.pitch - sp, -T.PitchDownLimit, T.PitchUpLimit);
      this.yaw = normAxis(this.yaw - sy);
    }
  }

  // =========================================================================================
  // Wall drawing
  // =========================================================================================
  /** The point under the crosshair: the first surface within WallDrawDistance, else WallDrawDistance away. */
  aimPoint() {
    const o = this.eye(), d = this.aimDir(), D = this.drawDistance ?? this.T.WallDrawDistance;
    const end = vadd(o, vscale(d, D));
    // Your own current wall is skipped: it disappears the moment the new one is placed.
    const hit = this.world && this.world.raycast(o, end, (s) => s.kind === 'wall' && s.owner === this.id);
    return hit ? vadd(o, vscale(d, Math.max(0, hit.t * D - 2))) : end;
  }

  beginDraw() {
    // The first point stays fixed in the world where the crosshair was when the button went down;
    // the block faces the direction the player faced at that moment.
    const ax = rotAxes(0, this.yaw, 0);
    this.draw = { A: this.aimPoint(), F: ax.x, R: ax.y, yaw: this.yaw };
    this.drawing = true;
    this.wantsFire = false;
    this.recoil = { p: 0, y: 0 };
  }

  cancelDraw() {
    this.drawing = false;
    this.draw = null;
    this.drawDistance = null;
    if (this.crouchPending != null) { this.crouchHeld = this.crouchPending; this.crouchPending = null; }
  }

  /**
   * Current block (null when not drawing), user decision 2026-11-28: a box whose opposite corners are the
   * first point A (e.g. top-left, far) and the point B under the crosshair right now (e.g. bottom-right, near),
   * axis-aligned to the direction faced when drawing started. Width = left/right difference, height =
   * up/down difference, depth = front/back difference (at least WallThickness, so a flat drag is a thin wall).
   * Returns { c, sx (width), sy (height), thick (depth), yaw, valid, A, B }.
   */
  drawRect() {
    if (!this.drawing || !this.draw) return null;
    const { A, F, R, yaw } = this.draw, B = this.aimPoint();
    const d = vsub(B, A);
    const sx = Math.abs(vdot(d, R)), sy = Math.abs(d.z), depth = Math.abs(vdot(d, F));
    const thick = Math.max(depth, this.T.WallThickness);
    const c = v3((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return { c, sx, sy, thick, yaw, valid: sx * sy >= this.T.WallMinArea, A, B };
  }

  finishDraw() {
    const r = this.drawRect();
    this.cancelDraw();
    if (!r) { this.msg('無效位置，未生成牆', '#ff8066'); return 'invalid'; }
    if (!r.valid) { this.msg('牆太小，未生成', '#ff8066'); return 'small'; }
    if (this.onWall) this.onWall({ c: r.c, sx: r.sx, sy: r.sy, thick: r.thick, yaw: r.yaw });
    return 'spawned';
  }

  // =========================================================================================
  // Hit zones: head, body, arms, legs (shared/body.js), following the character model.
  // =========================================================================================
  /** World-space hit parts: [{ part: 'head'|'body'|'limb', name, sphere?: {c, r}, box? }]. */
  hitZones() {
    const ax = rotAxes(0, this.yaw, 0);
    const toW = (l) => v3(this.pos.x + ax.x.x * l[0] + ax.y.x * l[1], this.pos.y + ax.x.y * l[0] + ax.y.y * l[1], this.pos.z + l[2]);
    return bodyParts(this.crouched).map((p) => (p.r
      ? { part: p.part, name: p.name, sphere: { c: toW(p.c), r: p.r } }
      : { part: p.part, name: p.name, box: makeBox(toW(p.c), v3(p.size[0], p.size[1], p.size[2]), [p.pitch || 0, this.yaw + (p.yaw || 0), 0]) }));
  }

  /** Ray (o, dir with |dir| = segment length) vs this character: { t, part, name, head, n } or null. */
  rayHit(o, dir) {
    if (this.dead) return null;
    let best = null;
    for (const z of this.hitZones()) {
      const h = z.sphere ? raySphere(z.sphere.c, z.sphere.r, o, dir, 1) : rayBox(z.box, o, dir, 1);
      if (h && (!best || h.t < best.t)) best = { t: h.t, part: z.part, name: z.name, head: z.part === 'head', n: h.n };
    }
    return best;
  }
}

/** Damage of one bullet / pellet from weapon W hitting `part`. */
export function damageFor(W, part) {
  if (part === 'head') return W.Damage * W.HeadMult;
  if (part === 'limb') return W.Damage * W.LimbMult;
  return W.Damage;
}
