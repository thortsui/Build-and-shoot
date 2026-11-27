// Bot brain, ported from ABASBotController (medium difficulty): picks the nearest visible enemy,
// aims with reaction time and error, fires bursts, strafes, sometimes jumps, and draws a wall
// when shot. Runs on the server.

import { v3, vadd, vsub, vscale, vdot, vlen, vnorm2d, vdist, vdist2d, rotFromDir, rotAxes, clamp, normAxis, frand, irand, dirFromRot } from './math.js';

const randGoal = () => v3(frand(-2000, 2000), frand(-2000, 2000), 0);

export class BotBrain {
  constructor(ch, tuning) {
    this.c = ch;
    this.T = tuning;
    this.reset();
    this.lastWallTime = -100;
    this.nextTargetCheck = 0;
    this.nextAimErrorTime = 0;
    this.aimError = { p: 0, y: 0 };
    this.nextStrafeSwitch = 0;
    this.strafeSign = 1;
    this.nextJumpRoll = 0;
    this.nextBurstTime = 0;
    this.ammoAtLastTick = ch.ammo;
  }

  reset() {
    this.target = null;
    this.targetAcquired = 0;
    this.aimHead = false;
    this.bursting = false;
    this.burstLeft = 0;
    this.drawStage = 0;
    this.hideUntil = 0;
    this.wanderGoal = randGoal();
  }

  /** Called by the room when this bot takes damage. */
  onDamaged(attacker, now) {
    const T = this.T, C = this.c;
    if (!attacker || C.dead || this.drawStage !== 0 || C.drawing || C.reloading) return;
    if (!this.target) { this.target = attacker; this.targetAcquired = now; }
    if (now - this.lastWallTime < T.BotWallMinInterval || Math.random() > T.BotWallChance) return;
    const side = Math.random() < 0.5 ? 1 : -1;
    const to = rotFromDir(vsub(attacker.eye(), C.eye()));
    // A wall about 3 m wide from 0.6 m above the eye down to near the floor, centred on the attacker.
    // The two corners are aimed at WallDrawDistance away, so the angles depend on that distance.
    // Draw closer than the attacker (a capsule is not a surface the points snap to), never beyond the reach.
    const D = Math.max(120, Math.min(T.WallDrawDistance, 0.6 * vdist(attacker.eye(), C.eye())));
    C.drawDistance = D;
    const top = Math.min(60, D * 0.4), bottom = -Math.min(150, D * 0.6);
    const W = Math.min(300, Math.sqrt(Math.max(0, D * D - bottom * bottom)) * 0.9);
    const f2 = Math.sqrt(Math.max(1, D * D - W * W - bottom * bottom));
    const deg = 180 / Math.PI;
    const y0 = to.yaw - side * Math.atan2(W / 2, D) * deg;
    this.drawFirst = { p: Math.asin(top / D) * deg, y: y0 };
    this.drawSecond = { p: Math.atan2(bottom, Math.hypot(f2, W)) * deg, y: y0 + side * Math.atan2(W, f2) * deg };
    this.drawStage = 1;
    this.drawStageStart = now;
    C.inputStopFire();
    this.bursting = false;
  }

  canSee(other, world, head) {
    const C = this.c;
    if (!other || other.dead) return null;
    const eye = C.eye();
    const pt = head ? v3(other.pos.x, other.pos.y, other.eye().z + 3) : v3(other.pos.x, other.pos.y, other.pos.z + 20);
    if (vdist(eye, pt) > this.T.BotSightRange) return null;
    if (world.raycast(eye, pt)) return null; // map or a drawn wall in the way
    return pt;
  }

  turnTowards(des, dt, speed) {
    const T = this.T, C = this.c;
    const step = speed * dt;
    const dy = normAxis(des.y - C.yaw), dp = des.p - C.pitch;
    C.yaw = normAxis(C.yaw + clamp(dy, -step, step));
    C.pitch = clamp(C.pitch + clamp(dp, -step, step), -T.PitchDownLimit, T.PitchUpLimit);
  }

  updateTarget(now, others, world) {
    if (now < this.nextTargetCheck) return;
    this.nextTargetCheck = now + 0.2;
    const C = this.c;
    let best = null, bestD = Infinity;
    for (const o of others) {
      if (o === C || o.dead) continue;
      if (!this.canSee(o, world, false) && !this.canSee(o, world, true)) continue;
      const d = vdist(C.pos, o.pos);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (best !== this.target) {
      this.target = best;
      this.targetAcquired = now;
      this.aimHead = Math.random() < this.T.BotHeadAimChance;
    }
  }

  tickAim(dt, now, world) {
    const T = this.T, C = this.c, tg = this.target;
    let des;
    if (tg && !tg.dead) {
      let aim = this.canSee(tg, world, this.aimHead) || this.canSee(tg, world, !this.aimHead) || tg.pos;
      if (now >= this.nextAimErrorTime) {
        this.nextAimErrorTime = now + frand(0.4, 0.8);
        this.aimError = { p: frand(-1, 1) * T.BotAimErrorDeg, y: frand(-1, 1) * T.BotAimErrorDeg };
      }
      const r = rotFromDir(vsub(aim, C.eye()));
      des = { p: r.pitch + this.aimError.p, y: r.yaw + this.aimError.y };
    } else {
      const r = rotFromDir(vsub(this.wanderGoal, C.pos));
      des = { p: 0, y: r.yaw };
    }
    this.turnTowards(des, dt, T.BotTurnSpeed);
  }

  tickFire(now, world) {
    const T = this.T, C = this.c;
    let tg = this.target;
    if (tg && tg.dead) { this.target = tg = null; }
    if (this.bursting) this.burstLeft -= Math.max(0, this.ammoAtLastTick - C.ammo);
    this.ammoAtLastTick = C.ammo;

    const aim = tg ? (this.canSee(tg, world, false) || this.canSee(tg, world, true)) : null;
    if (!aim || C.reloading) {
      if (this.bursting) { C.inputStopFire(); this.bursting = false; }
      if (!tg && C.ammo < C.W.Mag / 2) C.inputReload(now);
      return;
    }
    const ad = vsub(aim, C.eye());
    const al = vlen(ad);
    const cosA = al > 0 ? clamp(vdot(vscale(ad, 1 / al), C.aimDir()), -1, 1) : 1;
    const angErr = Math.acos(cosA) * 180 / Math.PI;
    const ready = now - this.targetAcquired >= T.BotReactionTime && angErr < 6;
    if (this.bursting) {
      if (this.burstLeft <= 0) {
        C.inputStopFire();
        this.bursting = false;
        this.nextBurstTime = now + frand(T.BotBurstPauseMin, T.BotBurstPauseMax);
        this.aimHead = Math.random() < T.BotHeadAimChance;
      }
    } else if (ready && now >= this.nextBurstTime) {
      this.bursting = true;
      this.burstLeft = irand(T.BotBurstMin, T.BotBurstMax);
      C.inputStartFire();
    }
  }

  tickMove(now, world) {
    const C = this.c, tg = this.target;
    const ax = rotAxes(0, C.yaw, 0);
    if (now < this.hideUntil) { C.inputSprint(false); C.inputMove(0, 0); return; }
    let ix = 0, iy = 0;
    if (tg) {
      if (now >= this.nextStrafeSwitch) {
        this.nextStrafeSwitch = now + frand(0.6, 1.5);
        this.strafeSign = Math.random() < 0.5 ? 1 : -1;
      }
      const d = vdist2d(C.pos, tg.pos);
      ix = this.strafeSign;
      iy = d > 2500 ? 1 : d < 700 ? -0.7 : 0;
      C.inputSprint(false);
    } else {
      if (vdist2d(C.pos, this.wanderGoal) < 250) this.wanderGoal = randGoal();
      const to = vnorm2d(vsub(this.wanderGoal, C.pos));
      ix = vdot(to, ax.y); iy = vdot(to, ax.x);
      C.inputSprint(iy > 0.7);
    }
    // Obstacle check at knee height.
    const wd = vnorm2d(vadd(vscale(ax.x, iy), vscale(ax.y, ix)));
    if (wd.x || wd.y) {
      const s = v3(C.pos.x, C.pos.y, C.pos.z - 40);
      if (world.raycast(s, vadd(s, vscale(wd, 150)))) {
        if (tg) { this.strafeSign = -this.strafeSign; this.nextStrafeSwitch = now + 1; }
        else this.wanderGoal = randGoal();
      }
    }
    if (tg && now >= this.nextJumpRoll) {
      this.nextJumpRoll = now + 1;
      if (Math.random() < 0.12) C.inputJump(now);
    }
    C.inputMove(ix, iy);
  }

  tickWallDraw(dt, now) {
    const T = this.T, C = this.c;
    C.inputMove(0, 0);
    C.inputSprint(false);
    const err = (d) => Math.abs(normAxis(C.yaw - d.y)) + Math.abs(C.pitch - d.p);
    if (this.drawStage === 1) {
      this.turnTowards(this.drawFirst, dt, T.BotTurnSpeed * 3);
      if (err(this.drawFirst) < 2 || now - this.drawStageStart > 0.4) {
        if (C.reloading) { this.drawStage = 0; return; }
        C.inputDrawWall(now);
        this.drawStage = 2;
        this.drawStageStart = now;
      }
    } else if (this.drawStage === 2) {
      const speed = 150 / Math.max(0.05, T.BotWallDrawTime);
      this.turnTowards(this.drawSecond, dt, speed);
      if (err(this.drawSecond) < 2 || now - this.drawStageStart > T.BotWallDrawTime + 0.4) {
        if (C.drawing) C.inputDrawWall(now);
        this.drawStage = 0;
        this.lastWallTime = now;
        this.hideUntil = now + frand(0.8, 1.8);
        if (C.ammo < (C.W.Mag * 2) / 3) C.inputReload(now);
      }
    }
  }

  /** Decide inputs for this frame (call before Character.tick). */
  think(dt, now, others, world) {
    const C = this.c;
    if (C.dead) {
      if (this.drawStage !== 0 || this.bursting) this.reset();
      return;
    }
    if (this.drawStage !== 0) {
      if (!C.drawing && this.drawStage === 2) this.drawStage = 0;
      else { this.tickWallDraw(dt, now); return; }
    }
    this.updateTarget(now, others, world);
    this.tickAim(dt, now, world);
    this.tickFire(now, world);
    this.tickMove(now, world);
  }
}

export { dirFromRot };
