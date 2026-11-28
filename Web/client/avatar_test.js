// Debug viewer for the soldier rig (avatar.js) on a real map. Not part of the game.
//   avatar_test.html?view=tp&cam=30&dist=4&gun=AR&modes=idle,walk,run,sprint&hit=1&manual=1
//   avatar_test.html?view=fp&gun=AR&fp=walk   (fp = idle|walk|sprint|ads|adswalk|reload|jump|fire|crouch)
// manual=1: time only moves when window.advance(seconds) is called (for frame-by-frame screenshots).

import { Renderer, THREE, toThree } from './render.js';
import { getMap } from './shared/maps.js';
import { World } from './shared/physics.js';
import { v3 } from './shared/math.js';
import { WEAPON_IDS } from './shared/weapons.js';
import { DEFAULT_WEAPONS } from './shared/weapons.js';
import { bodyParts } from './shared/body.js';
import { SHAPE } from './shared/tuning.js';

const P = new URLSearchParams(location.search);
const view = P.get('view') || 'tp';
const gun = P.get('gun') || 'AR';
const camYaw = +(P.get('cam') ?? 35);
const camPitch = +(P.get('cpitch') ?? -12);
const dist = +(P.get('dist') ?? 5);
const manual = P.get('manual') === '1';
const ALL = ['idle', 'walk', 'run', 'sprint', 'strafe', 'back', 'crouch', 'crouchwalk', 'ads', 'reload', 'jump', 'slide', 'turn', 'fire'];
const modes = (P.get('modes') || 'idle,walk,run,sprint,crouchwalk,ads').split(',').filter((m) => ALL.includes(m));
const guns = (P.get('guns') || '').split(',').filter((g) => WEAPON_IDS.includes(g));

const R = new Renderer(document.getElementById('view'), false);
const map = getMap(P.get('map') || 'Candy');
const world = new World(map);
world.setTime(0);
await R.buildMap(map);
R.setFov(90);

// Stage: a free spot near spawn 0, characters in a row along UE +y.
const center = v3(+(P.get('x') ?? 1500), +(P.get('y') ?? 0), 0);
const floorAt = (x, y) => {
  const h = world.raycast(v3(x, y, 800), v3(x, y, -500));
  return h ? 800 - 1300 * h.t : 0;
};
const chars = modes.map((m, i) => {
  const y = center.y + (i - (modes.length - 1) / 2) * 130;
  return { id: 100 + i, mode: m, x: center.x, y, floor: floorAt(center.x, y), gun: guns[i % (guns.length || 1)] || gun, col: i % 8 };
});

let simT = 0;
const W = DEFAULT_WEAPONS;
function stateOf(c, t) {
  const s = { yaw: 0, pitch: 0, crouched: false, dead: false, prot: false, gun: c.gun, col: c.col, vel: v3(), g: 1, sl: 0, ad: 0, sp: 0, rl: 0, rlT: W[c.gun].Reload };
  let z = c.floor;
  switch (c.mode) {
    case 'walk': s.vel = v3(250, 0, 0); break;
    case 'run': s.vel = v3(450, 0, 0); break;
    case 'sprint': s.vel = v3(700, 0, 0); s.sp = 1; break;
    case 'strafe': s.vel = v3(0, 400, 0); break;
    case 'back': s.vel = v3(-350, 0, 0); break;
    case 'crouch': s.crouched = true; break;
    case 'crouchwalk': s.crouched = true; s.vel = v3(250, 0, 0); break;
    case 'ads': s.ad = 1; s.vel = v3(250 * (Math.sin(t * 0.7) > 0 ? 1 : 0), 0, 0); s.pitch = 10 * Math.sin(t * 0.8); break;
    case 'reload': s.rl = (t % 3) / W[c.gun].Reload; if (s.rl > 1) s.rl = 0; break;
    case 'jump': { const ph = t % 1.6; if (ph < 0.9) { const v0 = 440; z += v0 * ph - 490 * ph * ph; s.vel = v3(200, 0, v0 - 980 * ph); s.g = z > c.floor + 1 ? 0 : 1; if (z < c.floor) z = c.floor; } else s.vel = v3(200, 0, 0); break; }
    case 'slide': s.crouched = true; s.sl = (t % 2) < 1.2 ? 1 : 0; s.vel = v3(s.sl ? 900 - 500 * (t % 2) : 250, 0, 0); break;
    case 'turn': s.yaw = 70 * Math.sign(Math.sin(t * 0.8)); break;
    case 'fire': s.ad = (t % 4) < 2 ? 1 : 0; break;
    default: s.pitch = 0;
  }
  s.yaw += +(P.get('yaw') ?? 0);
  const half = s.crouched ? SHAPE.crouchHalf : SHAPE.standHalf;
  s.pos = v3(c.x, c.y, z + half);
  return s;
}

// Hit-part overlay (wireframe), to compare the model with what can be hit.
const hitShow = P.get('hit') === '1';
const hitGroup = new THREE.Group();
R.scene.add(hitGroup);
function drawHits(c, s) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 });
  for (const p of bodyParts(s.crouched)) {
    const geo = p.r ? new THREE.SphereGeometry(p.r / 100, 10, 8) : new THREE.BoxGeometry(p.size[0] / 100, p.size[2] / 100, p.size[1] / 100);
    const m = new THREE.Mesh(geo, mat);
    const yaw = ((s.yaw) * Math.PI) / 180;
    const lx = p.c[0], ly = p.c[1];
    const wx = s.pos.x + lx * Math.cos(yaw) - ly * Math.sin(yaw), wy = s.pos.y + lx * Math.sin(yaw) + ly * Math.cos(yaw);
    m.position.copy(toThree(v3(wx, wy, s.pos.z + p.c[2])));
    m.rotation.y = -yaw - ((p.yaw || 0) * Math.PI) / 180;
    hitGroup.add(m);
  }
}

let lastFire = 0;
function frame(dt) {
  simT += dt;
  const t = simT;
  hitGroup.clear();
  for (const c of chars) {
    const s = stateOf(c, t);
    if (c.mode === 'fire' && t - lastFire > 0.12 && (t % 4) % 2 < 1.2) { lastFire = t; R.charFired(c.id); }
    R.placeChar(c.id, s, t);
    if (hitShow) drawHits(c, s);
  }
  if (view === 'tp') {
    const tgt = v3(center.x, center.y, chars[0].floor + +(P.get('tz') ?? 100));
    const yr = (camYaw * Math.PI) / 180, pr = (camPitch * Math.PI) / 180;
    const eye = v3(tgt.x + Math.cos(yr) * Math.cos(pr) * dist * 100, tgt.y + Math.sin(yr) * Math.cos(pr) * dist * 100, tgt.z - Math.sin(pr) * dist * 100);
    R.setView(eye, camPitch, camYaw + 180, false);
  } else {
    const fp = P.get('fp') || 'idle';
    const eye = v3(center.x - 400, center.y, chars[0].floor + (fp === 'crouch' ? 95 : 160));
    const aim = fp === 'ads' || fp === 'adswalk' ? 1 : +(P.get('aim') || 0);
    const speed = { walk: 4.5, adswalk: 2.7, sprint: 7 }[fp] || 0;
    const yaw = +(P.get('yaw') ?? 0) + (fp === 'look' ? 20 * Math.sin(t * 2) : 0);
    R.setView(eye, 0, yaw, true);
    const rp = fp === 'reload' ? (t % 2.6) / W[gun].Reload : 0;
    const air = fp === 'jump' ? (t % 1.4) < 0.9 : false;
    R.setFirstPerson(gun, aim, +(P.get('col') || 0), {
      dt, t, speed, sprint: fp === 'sprint', grounded: !air, crouched: fp === 'crouch', sliding: false,
      vz: air ? 4.4 - 9.8 * (t % 1.4) : 0, reload: rp > 1 ? 0 : rp, shot: fp === 'fire' ? Math.floor(t / 0.1) * 0.1 : -1, yaw, pitch: 0,
    });
  }
  R.tickFx(t);
  R.render();
  document.getElementById('info').textContent = P.get('label') === '0' ? '' : `${view} ${view === 'tp' ? modes.join(' / ') : P.get('fp') || 'idle'}  gun ${gun}  t=${t.toFixed(2)}`;
}

window.advance = (sec, fps = 60) => { const n = Math.max(1, Math.round(sec * fps)); for (let i = 0; i < n; i++) frame(1 / fps); return simT; };
window.R = R;
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!manual) frame(dt);
}
frame(1 / 60);
requestAnimationFrame(loop);
window.ready = true;
