// Every gameplay number. The server reads the same section the Unreal version uses
// (Config/DefaultGame.ini, [/Script/BuildAndShoot.BASTuning]) and sends it to every client,
// so both versions always play with the same values. These defaults are only a fallback.

import { DEFAULT_WEAPONS, parseWeaponsIni } from './weapons.js';

export const DEFAULT_TUNING = {
  // Player
  MaxHealth: 100, BodyDamage: 17, HeadDamage: 34, RespawnDelay: 2, SpawnProtectionTime: 2,
  PitchUpLimit: 80, PitchDownLimit: 70, FieldOfView: 90, MouseSensitivity: 1,
  TouchLookSensitivity: 0.15, TouchSprintThreshold: 0.9,
  // Rifle
  MagazineSize: 30, RoundsPerMinute: 600, ReloadTime: 2, Range: 20000,
  SpreadStill: 0.15, SpreadCrouchStill: 0.08, SpreadMoving: 1, SpreadSprintAirSlide: 3,
  SpreadBloomPerShot: 0.15, SpreadBloomMax: 1.5, SpreadBloomRecovery: 4,
  RecoilPitchPerShot: 0.45, RecoilYawRandom: 0.2, RecoilRecoveryDelay: 0.12, RecoilRecoverySpeed: 8,
  // Movement
  WalkSpeed: 450, SprintSpeed: 700, CrouchSpeed: 250, JumpHeight: 100, AirControl: 0.25,
  SlideStartSpeed: 1000, SlideDistance: 400, SlideCooldown: 1,
  // Wall
  WallDrawDistance: 150, WallMinArea: 1000, WallThickness: 3,
  // Bots
  BotCount: 7, BotReactionTime: 0.35, BotAimErrorDeg: 2, BotTurnSpeed: 300,
  BotBurstMin: 3, BotBurstMax: 8, BotBurstPauseMin: 0.25, BotBurstPauseMax: 0.6,
  BotSightRange: 4000, BotWallChance: 0.6, BotWallMinInterval: 3, BotWallDrawTime: 0.5, BotHeadAimChance: 0.2,
  // Both versions, section [BuildAndShoot.Common]: aiming down sights
  AdsMoveScale: 0.6, AdsTime: 0.15,
  // Web-only (section [BuildAndShoot.Web])
  KillsToWin: 20, ResultsSeconds: 10,
};

DEFAULT_TUNING.Weapons = DEFAULT_WEAPONS;

/** Parse the BASTuning section (and the web-only [BuildAndShoot.Web] section) of DefaultGame.ini. */
export function parseTuningIni(text) {
  const out = { ...DEFAULT_TUNING };
  let section = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) continue;
    const sec = line.match(/^\[(.+)\]$/);
    if (sec) { section = sec[1]; continue; }
    if (section !== '/Script/BuildAndShoot.BASTuning' && section !== 'BuildAndShoot.Web' && section !== 'BuildAndShoot.Common') continue;
    const kv = line.match(/^([A-Za-z0-9_]+)\s*=\s*([-+0-9.eE]+)/);
    if (kv && kv[1] in out) out[kv[1]] = parseFloat(kv[2]);
  }
  out.Weapons = parseWeaponsIni(text);
  return out;
}

// Character shape (same as ABASCharacter).
export const SHAPE = {
  radius: 35,
  standHalf: 90,
  crouchHalf: 55,
  headRadius: 15,
  eyeStand: 70,   // eye height above the capsule centre
  eyeCrouch: 40,
  maxStep: 45,    // UE MaxStepHeight
  walkableZ: 0.71, // cos(44.76 deg), UE default walkable floor angle
};

// UE CharacterMovementComponent defaults the Unreal version relies on.
export const CMC = {
  gravity: 980,
  maxAccel: 2048,
  groundFriction: 8,
  brakingDecel: 2048,
  brakingFrictionFactor: 2,
};
