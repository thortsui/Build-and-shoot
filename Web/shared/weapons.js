// The 11 guns. Values are the initial table agreed in README (CoD-style class proportions, no range
// falloff). The server reads overrides from Config/DefaultGame.ini sections [BuildAndShoot.Weapon.<id>],
// the same file the Unreal version reads, and sends the final table to every client.

export const WEAPON_IDS = ['AR', 'BR', 'Burst', 'SMG', 'Vector', 'LMG', 'Shotgun', 'DMR', 'Sniper', 'Pistol', 'Revolver'];

// mode: Auto | Burst | Semi.  Damage = per bullet (per pellet for the shotgun).
// HeadMult: head multiplier; arms/legs use LimbMult.  Move: walk/sprint/crouch speed multiplier.
// HipSpread: multiplier on the shared spread table (SpreadStill...); AdsSpread: multiplier while aiming.
// Zoom: field of view divisor while aiming.  Recoil: view kick per shot (degrees).
export const DEFAULT_WEAPONS = {
  AR:       { Name: '步槍 1',   Class: '突擊步槍',     Mode: 'Auto',  RPM: 750,  Mag: 30,  Damage: 28,  Pellets: 1, Reload: 2.0, Move: 1.00, HeadMult: 1.4, LimbMult: 0.9, HipSpread: 1.0, AdsSpread: 0.30, PelletSpread: 0,   Recoil: 0.45, RecoilYaw: 0.20, Zoom: 1.30, BurstCount: 1, BurstDelay: 0 },
  BR:       { Name: '步槍 2', Class: '戰鬥步槍',     Mode: 'Auto',  RPM: 600,  Mag: 30,  Damage: 34,  Pellets: 1, Reload: 2.2, Move: 0.97, HeadMult: 1.4, LimbMult: 0.9, HipSpread: 1.1, AdsSpread: 0.30, PelletSpread: 0,   Recoil: 0.70, RecoilYaw: 0.25, Zoom: 1.35, BurstCount: 1, BurstDelay: 0 },
  Burst:    { Name: '步槍 3',   Class: '連發步槍',     Mode: 'Burst', RPM: 900,  Mag: 24,  Damage: 32,  Pellets: 1, Reload: 2.1, Move: 1.00, HeadMult: 1.5, LimbMult: 0.9, HipSpread: 1.0, AdsSpread: 0.25, PelletSpread: 0,   Recoil: 0.50, RecoilYaw: 0.15, Zoom: 1.35, BurstCount: 3, BurstDelay: 0.25 },
  SMG:      { Name: '衝鋒槍 1', Class: '衝鋒槍',       Mode: 'Auto',  RPM: 850,  Mag: 30,  Damage: 24,  Pellets: 1, Reload: 1.8, Move: 1.05, HeadMult: 1.25, LimbMult: 0.9, HipSpread: 0.8, AdsSpread: 0.40, PelletSpread: 0,  Recoil: 0.35, RecoilYaw: 0.25, Zoom: 1.20, BurstCount: 1, BurstDelay: 0 },
  Vector:   { Name: '衝鋒槍 2', Class: '高射速衝鋒槍', Mode: 'Auto',  RPM: 1000, Mag: 25,  Damage: 20,  Pellets: 1, Reload: 1.7, Move: 1.05, HeadMult: 1.2, LimbMult: 0.9, HipSpread: 0.8, AdsSpread: 0.40, PelletSpread: 0,   Recoil: 0.30, RecoilYaw: 0.30, Zoom: 1.20, BurstCount: 1, BurstDelay: 0 },
  LMG:      { Name: '機槍 1',   Class: '輕機槍',       Mode: 'Auto',  RPM: 650,  Mag: 100, Damage: 30,  Pellets: 1, Reload: 5.0, Move: 0.88, HeadMult: 1.4, LimbMult: 0.9, HipSpread: 1.4, AdsSpread: 0.30, PelletSpread: 0,   Recoil: 0.50, RecoilYaw: 0.30, Zoom: 1.30, BurstCount: 1, BurstDelay: 0 },
  Shotgun:  { Name: '霰彈槍 1', Class: '霰彈槍',       Mode: 'Semi',  RPM: 75,   Mag: 6,   Damage: 24,  Pellets: 8, Reload: 2.5, Move: 0.97, HeadMult: 1.0, LimbMult: 1.0, HipSpread: 1.0, AdsSpread: 0.75, PelletSpread: 4.5, Recoil: 3.00, RecoilYaw: 0.60, Zoom: 1.15, BurstCount: 1, BurstDelay: 0 },
  DMR:      { Name: '射手步槍 1', Class: '射手步槍',     Mode: 'Semi',  RPM: 300,  Mag: 15,  Damage: 50,  Pellets: 1, Reload: 2.3, Move: 0.95, HeadMult: 1.5, LimbMult: 0.9, HipSpread: 1.6, AdsSpread: 0.12, PelletSpread: 0,   Recoil: 1.50, RecoilYaw: 0.30, Zoom: 2.00, BurstCount: 1, BurstDelay: 0 },
  Sniper:   { Name: '狙擊槍 1', Class: '狙擊槍',       Mode: 'Semi',  RPM: 50,   Mag: 5,   Damage: 100, Pellets: 1, Reload: 3.0, Move: 0.90, HeadMult: 2.0, LimbMult: 0.9, HipSpread: 3.0, AdsSpread: 0.03, PelletSpread: 0,   Recoil: 4.00, RecoilYaw: 0.50, Zoom: 3.50, BurstCount: 1, BurstDelay: 0 },
  Pistol:   { Name: '手槍 1', Class: '手槍',         Mode: 'Semi',  RPM: 400,  Mag: 12,  Damage: 28,  Pellets: 1, Reload: 1.5, Move: 1.10, HeadMult: 1.3, LimbMult: 0.9, HipSpread: 0.9, AdsSpread: 0.40, PelletSpread: 0,   Recoil: 1.20, RecoilYaw: 0.30, Zoom: 1.15, BurstCount: 1, BurstDelay: 0 },
  Revolver: { Name: '手槍 2',   Class: '左輪',         Mode: 'Semi',  RPM: 120,  Mag: 6,   Damage: 60,  Pellets: 1, Reload: 2.8, Move: 1.10, HeadMult: 1.5, LimbMult: 0.9, HipSpread: 1.0, AdsSpread: 0.30, PelletSpread: 0,   Recoil: 3.00, RecoilYaw: 0.50, Zoom: 1.20, BurstCount: 1, BurstDelay: 0 },
};

/** Parse [BuildAndShoot.Weapon.<id>] sections (missing keys keep the defaults). */
export function parseWeaponsIni(text) {
  const out = {};
  for (const id of WEAPON_IDS) out[id] = { ...DEFAULT_WEAPONS[id] };
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) continue;
    const sec = line.match(/^\[(.+)\]$/);
    if (sec) {
      const m = sec[1].match(/^BuildAndShoot\.Weapon\.(\w+)$/);
      cur = m && out[m[1]] ? out[m[1]] : null;
      continue;
    }
    if (!cur) continue;
    const kv = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (!kv || !(kv[1] in cur)) continue;
    const v = kv[2].trim();
    cur[kv[1]] = typeof cur[kv[1]] === 'number' ? parseFloat(v) : v;
  }
  return out;
}

export const DEFAULT_WEAPON = 'AR';

/** Eight player colours (sRGB hex), handed out in order of joining. */
export const PLAYER_COLORS = [0xff7a2e, 0x3fa9ff, 0x5ad46a, 0xff5c9e, 0xffd23f, 0xa77bff, 0x30d5c8, 0xf2f2f2];
