// Three.js view of a match. Game space is Unreal space (cm, X fwd, Y right, Z up); Three.js is metres,
// Y up, right-handed. The mapping is three = (ueX, ueZ, ueY) / 100 — exactly how the Blender props
// were exported, so prop meshes drop straight in.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { rotAxes, dirFromRot, v3 } from './shared/math.js';
import { moverTop, moverYaw } from './shared/maps.js';
import { SHAPE } from './shared/tuning.js';
import { PLAYER_COLORS, WEAPON_IDS } from './shared/weapons.js';
import { AvatarKit, Avatar, FPArms, gunHandInfo } from './avatar.js';

// Placeholder gun shapes until the Blender models (models/Guns.glb) exist: [length, height, width] in cm,
// plus barrel length and magazine height. Origin = hand (grip); +x = muzzle direction.
const GUN_SHAPES = {
  AR: [62, 9, 5, 18, 12], BR: [70, 10, 6, 20, 13], Burst: [64, 9, 5, 18, 11], SMG: [46, 9, 5, 10, 14],
  Vector: [44, 11, 6, 8, 12], LMG: [80, 12, 7, 24, 10], Shotgun: [72, 9, 6, 26, 4], DMR: [80, 9, 5, 26, 9],
  Sniper: [100, 9, 5, 34, 7], Pistol: [22, 12, 4, 5, 0], Revolver: [26, 12, 5, 9, 0],
};
const GUN_TINT = {
  AR: 0xff7fb6, BR: 0xb57a52, Burst: 0x9b7bff, SMG: 0x58c8ff, Vector: 0x63e0b0, LMG: 0xd9455e,
  Shotgun: 0xffd166, DMR: 0xf28c38, Sniper: 0xf2c94c, Pistol: 0xff9f43, Revolver: 0xc08457,
};

export const toThree = (p) => new THREE.Vector3(p.x / 100, p.z / 100, p.y / 100);
const conv = (v) => new THREE.Vector3(v.x, v.z, v.y);

/** Matrix for a UE transform (loc cm, rot [pitch, yaw, roll] deg, scale [x,y,z]) in Three space. */
export function ueMatrix(loc, rot = [0, 0, 0], scale = [1, 1, 1], out = new THREE.Matrix4()) {
  const a = rotAxes(rot[0], rot[1], rot[2]);
  const cx = conv(a.x).multiplyScalar(scale[0]);
  const cy = conv(a.z).multiplyScalar(scale[2]); // three local Y = UE local Z
  const cz = conv(a.y).multiplyScalar(scale[1]); // three local Z = UE local Y
  out.makeBasis(cx, cy, cz);
  out.setPosition(loc.x / 100, loc.z / 100, loc.y / 100);
  return out;
}

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
export const COLORS = {
  wall: lin(0.8, 0.9, 1.0),
  body: lin(0.95, 0.42, 0.12),
  head: lin(1.0, 0.85, 0.65),
  gun: lin(0.1, 0.1, 0.12),
  tracer: lin(1.0, 0.85, 0.4),
  invalid: lin(1.0, 0.15, 0.1),
};

const loader = new GLTFLoader();
const gltfCache = new Map();

/** Load a .glb. Hosts that cannot serve binary models get "<name>.glb.txt" (the same bytes in base64). */
function loadGlb(url, onProgress) {
  if (!window.BAS_B64_MODELS) {
    return new Promise((resolve, reject) => loader.load(url, resolve, (e) => onProgress && e.total && onProgress(e.loaded / e.total), reject));
  }
  return (async () => {
    const r = await fetch(url + '.txt');
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const total = +r.headers.get('content-length') || 0;
    let text;
    if (r.body && total && onProgress) {
      const rd = r.body.getReader();
      const chunks = [];
      let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onProgress(got / total); }
      text = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
    } else text = await r.text();
    const bin = atob(text.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Promise((resolve, reject) => loader.parse(bytes.buffer, '', resolve, reject));
  })();
}

export function loadTheme(theme, onProgress) {
  if (!gltfCache.has(theme)) gltfCache.set(theme, loadGlb(`models/${theme}.glb`, onProgress));
  return gltfCache.get(theme);
}

export class Renderer {
  constructor(canvas, mobile) {
    this.mobile = mobile;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1200);
    this.scene = null;
    this.chars = new Map();
    this.walls = new Map();
    this.fx = [];
    this.hfov = 90;
    this.zoom = 1;
    this.gunCache = new Map();
    this.gunModels = null; // glTF scene with SM_Gun_<id> nodes, when available
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.setFov(this.hfov);
    for (const m of [this.pvHalo, this.pvLine]) if (m) m.material.resolution.set(w, h);
  }

  /** UE uses a horizontal field of view. */
  setFov(hdeg) {
    this.hfov = hdeg;
    const t = Math.tan((hdeg * Math.PI) / 360) / this.camera.aspect / (this.zoom || 1);
    this.camera.fov = (2 * Math.atan(t) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  // -------------------------------------------------------------------------------------------
  // Map
  // -------------------------------------------------------------------------------------------
  async buildMap(map, onProgress) {
    const gltf = await loadTheme(map.theme, onProgress);
    const scene = new THREE.Scene();
    this.scene = scene;
    this.map = map;
    this.chars.clear();
    this.walls.clear();
    this.fx = [];
    const look = map.look;

    // Sky dome: zenith from the sky colour, horizon from the fog colour.
    const fog = new THREE.Color(look.fogColor);
    const sl = look.skyLuminance;
    const m = Math.max(...sl);
    const zenith = lin(0.35 * sl[0] / m, 0.62 * sl[1] / m, 1.0 * sl[2] / m);
    const skyGeo = new THREE.SphereGeometry(900, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: zenith }, bottom: { value: fog.clone() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0);\n#include <colorspace_fragment>\n}',
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    this.sky = sky;
    scene.add(sky);
    scene.fog = new THREE.Fog(fog, 35, 35 + 2.6 / look.fogDensity);

    // Lights.
    const hemi = new THREE.HemisphereLight(zenith.clone().lerp(new THREE.Color(1, 1, 1), 0.5), fog.clone().multiplyScalar(0.8), look.skyIntensity * 0.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(lin(...look.sunColor), look.sunIntensity * 0.32);
    const sd = dirFromRot(look.sun[0], look.sun[1]); // direction the light travels
    sun.position.copy(toThree(v3(-sd.x * 4000, -sd.y * 4000, -sd.z * 4000)));
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    const ss = this.mobile ? 1024 : 2048;
    sun.shadow.mapSize.set(ss, ss);
    const sc = sun.shadow.camera;
    sc.left = -32; sc.right = 32; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.gl.toneMappingExposure = Math.pow(2, look.exposureBias) * 0.95;

    // Props, instanced by (mesh, tint, shadow).
    const groups = new Map();
    for (const vis of map.visuals) {
      const key = `${vis.mesh}|${vis.tint}|${vis.shadow ? 1 : 0}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(vis);
    }
    const mats = new Map();
    const matFor = (mesh, tint) => {
      const k = mesh + '|' + tint;
      if (!mats.has(k)) {
        const p = map.matParams[k] || {};
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(tint), roughness: p.roughness ?? 0.55, metalness: 0 });
        if (p.selfLit) { mat.emissive = new THREE.Color(1, 1, 1); mat.emissiveIntensity = p.selfLit * 0.5; }
        mats.set(k, mat);
      }
      return mats.get(k);
    };
    const geoOf = (name) => {
      const node = gltf.scene.getObjectByName(name);
      if (!node) { console.warn('missing prop', name); return new THREE.BoxGeometry(1, 1, 1); }
      let g = null;
      node.traverse((o) => { if (!g && o.isMesh) g = o.geometry; });
      return g;
    };
    const mtx = new THREE.Matrix4();
    for (const [key, list] of groups) {
      const [mesh, tintS, sh] = key.split('|');
      const tint = +tintS;
      const inst = new THREE.InstancedMesh(geoOf(mesh), matFor(mesh, tint), list.length);
      list.forEach((v, i) => inst.setMatrixAt(i, ueMatrix(v.loc, v.rot, v.scale, mtx)));
      inst.castShadow = sh === '1';
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }
    for (const s of map.slabs) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(s.size.x / 100, s.size.z / 100, s.size.y / 100),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(s.color), roughness: s.rough }));
      box.position.copy(toThree(s.c));
      box.receiveShadow = s.shadow;
      scene.add(box);
    }
    // Moving platforms and turning decorations.
    this.movers = map.movers.map((mv) => {
      const mesh = new THREE.Mesh(geoOf(mv.mesh), matFor(mv.mesh, 0xffffff));
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
      return { mv, mesh };
    });
    this.spinners = map.spinners.map((sp) => {
      const mesh = new THREE.Mesh(geoOf(sp.mesh), matFor(sp.mesh, 0xffffff));
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = true;
      scene.add(mesh);
      return { sp, mesh };
    });

    // First-person gun, wall preview, corner marker.
    scene.add(this.camera);
    // First-person gun holder: gun local +x (muzzle) points along the camera's -z.
    const fpGun = new THREE.Group();
    fpGun.rotation.y = Math.PI / 2;
    this.camera.add(fpGun);
    this.fpGun = fpGun;
    this.fpGunId = null;
    this.avatarKit = this.avatarKit || new AvatarKit();
    this.fpArms = new FPArms(this.avatarKit, this.camera, fpGun);
    try {
      const g = await loadGlb('models/Guns.glb');
      this.gunModels = g.scene;
    } catch { this.gunModels = null; }
    // Wall preview while drawing: saturated translucent fill, thick outline with a dark halo, and a dot at the
    // first point A and a ring at the point B under the crosshair. Drawn on top of everything (no depth test),
    // not tone-mapped or fogged, so it reads on bright sky, sand and snow alike.
    const top = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false };
    this.preview = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), // the block: depth x width x height via ueMatrix
      new THREE.MeshBasicMaterial({ ...top, color: 0x29b6ff, opacity: 0.22, side: THREE.DoubleSide }));
    this.preview.matrixAutoUpdate = false;
    this.preview.renderOrder = 997;
    this.pvGeo = new LineSegmentsGeometry();
    this.pvHalo = new LineSegments2(this.pvGeo, new LineMaterial({ ...top, color: 0x00121f, linewidth: 7, opacity: 0.55 }));
    this.pvLine = new LineSegments2(this.pvGeo, new LineMaterial({ ...top, color: 0x7fe3ff, linewidth: 3.5 }));
    this.pvHalo.renderOrder = 998; this.pvLine.renderOrder = 999;
    this.pvHalo.frustumCulled = this.pvLine.frustumCulled = false;
    for (const m of [this.pvHalo, this.pvLine]) m.material.resolution.set(window.innerWidth, window.innerHeight);
    const dot = (ring) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      g.lineWidth = 10; g.strokeStyle = '#00121f'; g.fillStyle = '#fff';
      g.beginPath(); g.arc(32, 32, 24, 0, 7);
      if (ring) { g.stroke(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); } else { g.fill(); g.stroke(); }
      return new THREE.Sprite(new THREE.SpriteMaterial({ ...top, map: new THREE.CanvasTexture(cv), sizeAttenuation: false }));
    };
    this.markA = dot(false); this.markB = dot(true);
    this.markA.scale.setScalar(0.035); this.markB.scale.setScalar(0.03);
    this.markA.renderOrder = this.markB.renderOrder = 1000;
    for (const o of [this.preview, this.pvHalo, this.pvLine, this.markA, this.markB]) { o.visible = false; scene.add(o); }

    // Shared character parts.
    this.charGeo = { box: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.SphereGeometry(SHAPE.headRadius / 100, 20, 14) };
    this.charMat = {
      body: new THREE.MeshStandardMaterial({ color: COLORS.body, roughness: 0.6 }),
      head: new THREE.MeshStandardMaterial({ color: COLORS.head, roughness: 0.6 }),
      gun: new THREE.MeshStandardMaterial({ color: COLORS.gun, roughness: 0.5 }),
    };
    this.wallMat = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.35 });
    this.tracerMat = new THREE.MeshBasicMaterial({ color: COLORS.tracer, transparent: true, opacity: 0.9 });
    this.tracerGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true);
    this.tracerGeo.translate(0, 0.5, 0);
    this.tracerGeo.rotateX(Math.PI / 2); // along +Z, from 0 to 1
    this.puffGeo = new THREE.SphereGeometry(1, 10, 8);
    this.gl.compile(scene, this.camera);
  }

  updateMovers(t) {
    const m4 = new THREE.Matrix4();
    for (const { mv, mesh } of this.movers) {
      if (mv.kind === 'turntable') mesh.matrix.copy(ueMatrix(mv.bottom, [0, moverYaw(mv, t), 0], [1, 1, 1], m4));
      else mesh.matrix.copy(ueMatrix(moverTop(mv, t), [0, 0, 0], [1, 1, 1], m4));
    }
    const facing = new THREE.Matrix4(), spin = new THREE.Matrix4();
    for (const { sp, mesh } of this.spinners) {
      ueMatrix(sp.loc, sp.facing, [1, 1, 1], facing);
      ueMatrix(v3(), [0, (t * sp.spin) % 360, 0], [sp.scale, sp.scale, sp.scale], spin);
      mesh.matrix.multiplyMatrices(facing, spin);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Characters (other players and bots): low-poly soldier with a procedural rig (avatar.js)
  // -------------------------------------------------------------------------------------------
  charView(id) {
    let v = this.chars.get(id);
    if (!v) {
      const g = new THREE.Group();
      const avatar = new Avatar(this.avatarKit);
      g.add(avatar.root);
      this.scene.add(g);
      v = { g, avatar, gun: avatar.gun, gunId: null, prevPos: null, prevT: null, dead: true };
      this.chars.set(id, v);
    }
    return v;
  }

  removeChar(id) {
    const v = this.chars.get(id);
    if (v) { this.scene.remove(v.g); this.chars.delete(id); }
  }

  /** s: { pos, yaw, pitch, crouched, dead, prot, gun, col, vel?, g?, sl?, ad?, sp?, rl?, rlT? } (UE units). t: seconds. */
  placeChar(id, s, t) {
    const v = this.charView(id);
    v.g.visible = !s.dead;
    if (s.dead) { v.dead = true; return; }
    if (v.dead) { v.avatar.reset(); v.prevPos = null; v.dead = false; } // fresh life: no blending from the old one
    v.g.position.copy(toThree(s.pos));
    v.g.rotation.set(0, (-s.yaw * Math.PI) / 180, 0);
    if (s.gun && v.gunId !== s.gun) {
      v.avatar.setGun(s.gun, this.gunMesh(s.gun, false));
      v.gunId = s.gun;
    }
    v.avatar.setColor(s.col != null && s.col >= 0 ? PLAYER_COLORS[s.col % 8] : 0xf26b1f);
    // Velocity: sent by the server; otherwise from the interpolated motion.
    let vel = s.vel;
    if (!vel) {
      const dt = v.prevT != null ? t - v.prevT : 0;
      vel = v.prevPos && dt > 1e-3 ? v3((s.pos.x - v.prevPos.x) / dt, (s.pos.y - v.prevPos.y) / dt, (s.pos.z - v.prevPos.z) / dt) : v3();
    }
    v.prevPos = { x: s.pos.x, y: s.pos.y, z: s.pos.z };
    v.prevT = t;
    const half = s.crouched ? SHAPE.crouchHalf : SHAPE.standHalf;
    v.avatar.update({
      vel, yaw: s.yaw, pitch: s.pitch, cr: s.crouched, sl: s.sl, g: s.g, ad: s.ad, sp: s.sp, rl: s.rl, rlT: s.rlT,
      prot: s.prot, feetY: (s.pos.z - half) / 100,
    }, v.g.position.y, t);
  }

  /** A remote character fired (recoil kick). */
  charFired(id) {
    const v = this.chars.get(id);
    if (v) v.avatar.fired();
  }

  // -------------------------------------------------------------------------------------------
  // Walls
  // -------------------------------------------------------------------------------------------
  setWall(id, w) {
    const old = this.walls.get(id);
    if (old) { this.scene.remove(old); this.walls.delete(id); }
    if (!w) return;
    const mesh = new THREE.Mesh(this.charGeo.box, this.wallMat);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(ueMatrix(w.c, [0, w.yaw, 0], [w.thick / 100, w.sx / 100, w.sy / 100]));
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.walls.set(id, mesh);
  }
  clearWalls() { for (const id of [...this.walls.keys()]) this.setWall(id, null); }

  /** r: drawRect() of the local player ({ c, sx, sy, thick, yaw, valid, A, B }), or null when not drawing. */
  setPreview(r) {
    if (!this.preview) return; // map not built yet
    const on = !!(r && r.A && r.B);
    for (const o of [this.preview, this.pvHalo, this.pvLine, this.markA, this.markB]) o.visible = on;
    if (!on) return;
    const bad = !r.valid;
    this.pvLine.material.color.set(bad ? 0xff4a3d : 0x7fe3ff);
    this.preview.material.color.set(bad ? 0xff4a3d : 0x29b6ff);
    this.preview.visible = r.sx > 0.5 && r.sy > 0.5;
    this.preview.matrix.copy(ueMatrix(r.c, [0, r.yaw, 0], [Math.max(r.thick, 1) / 100, Math.max(r.sx, 0.01) / 100, Math.max(r.sy, 0.01) / 100]));
    // Outline: the 12 edges of the block (A and B are opposite corners).
    const { A, B } = r;
    const ax = rotAxes(0, r.yaw, 0), hf = r.thick / 2, hr = r.sx / 2, hu = r.sy / 2;
    const corner = (i, j, k) => toThree(v3(r.c.x + ax.x.x * hf * i + ax.y.x * hr * j, r.c.y + ax.x.y * hf * i + ax.y.y * hr * j, r.c.z + hu * k));
    const pos = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      pos.push(...corner(-1, a, b).toArray(), ...corner(1, a, b).toArray()); // depth edges
      pos.push(...corner(a, -1, b).toArray(), ...corner(a, 1, b).toArray()); // width edges
      pos.push(...corner(a, b, -1).toArray(), ...corner(a, b, 1).toArray()); // height edges
    }
    this.pvGeo.setPositions(pos);
    this.markA.position.copy(toThree(A));
    this.markB.position.copy(toThree(B));
  }

  // -------------------------------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------------------------------
  tracer(from, to, now) {
    const a = toThree(from), b = toThree(to);
    const len = a.distanceTo(b);
    if (len < 0.05) return;
    const m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    m.position.copy(a);
    m.lookAt(b);
    m.scale.set(1, 1, len);
    this.scene.add(m);
    this.fx.push({ m, end: now + 0.05 });
  }

  puff(at, color, sizeCm, life, now) {
    const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.copy(toThree(at));
    m.scale.setScalar(sizeCm / 200);
    this.scene.add(m);
    this.fx.push({ m, end: now + life, life, grow: sizeCm / 100 });
  }

  tickFx(now) {
    this.fx = this.fx.filter((f) => {
      if (now >= f.end) { this.scene.remove(f.m); if (f.grow) f.m.material.dispose(); return false; }
      if (f.grow) {
        const k = 1 - (f.end - now) / f.life;
        f.m.scale.setScalar((f.grow * (0.5 + k)) / 2);
        f.m.material.opacity = 0.9 * (1 - k);
      }
      return true;
    });
  }

  /** A gun object (from Guns.glb when present, else a placeholder), muzzle along local +x, metres. */
  gunMesh(id, firstPerson) {
    const key = id + (firstPerson ? '|fp' : '');
    if (!this.gunCache.has(key)) {
      let obj = null;
      const node = this.gunModels && this.gunModels.getObjectByName('SM_Gun_' + id);
      if (node) {
        obj = node.clone(true);
        obj.position.set(0, 0, 0);
        // Muzzle marker exported by Tools/Art/guns/build_guns.py (glTF Y-up: three y = Blender z).
        const mz = obj.getObjectByName('SM_Gun_' + id + '_Muzzle');
        if (mz) { obj.userData.length = mz.position.x; obj.userData.muzzleY = mz.position.y; }
        // Same flat vertex-colour material as the map props.
        let sight = 0;
        obj.traverse((o) => {
          if (!o.isMesh) return;
          o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
          // Sight height: top of the gun over the receiver (just behind to well in front of the hand).
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            if (x > -0.08 && x < 0.2) sight = Math.max(sight, pos.getY(i));
          }
        });
        obj.userData.sightY = sight;
        obj.userData.hands = gunHandInfo(id, obj);
      } else {
        const [L, H, W, barrel, mag] = GUN_SHAPES[id] || GUN_SHAPES.AR;
        obj = new THREE.Group();
        const tint = new THREE.Color(GUN_TINT[id] || 0xff7fb6);
        const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.5 });
        const dark = new THREE.MeshStandardMaterial({ color: COLORS.gun, roughness: 0.5 });
        const body = new THREE.Mesh(new THREE.BoxGeometry((L - barrel) / 100, H / 100, W / 100), mat);
        body.position.set((L - barrel) / 200 - 0.08, 0.02, 0);
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, barrel / 100, 10), dark);
        br.rotation.z = Math.PI / 2;
        br.position.set(L / 100 - barrel / 200 - 0.08, 0.035, 0);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, W / 100 * 0.8), dark);
        grip.position.set(0, -0.03, 0);
        obj.add(body, br, grip);
        if (mag > 0) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, mag / 100, W / 100 * 0.7), dark);
          m.position.set(0.1, -mag / 200, 0);
          obj.add(m);
        }
        obj.userData.length = L / 100 - 0.08;
        obj.userData.hands = gunHandInfo(id, obj);
      }
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = !firstPerson; } });
      if (obj.userData.length == null) {
        const b = new THREE.Box3().setFromObject(obj);
        obj.userData.length = b.max.x;
      }
      this.gunCache.set(key, obj);
    }
    const src = this.gunCache.get(key);
    const c = src.clone(true);
    c.userData = { ...src.userData };
    return c;
  }

  /**
   * First-person gun and arms: hip position, or centred under the eye while aiming, plus motion
   * (bob, sway, sprint, jump/land, recoil, reload). st: see FPArms.update (optional).
   */
  setFirstPerson(id, aim, col, st) {
    if (this.fpGunId !== id) {
      this.fpGun.clear();
      this.fpGunObj = this.gunMesh(id, true);
      this.fpGun.add(this.fpGunObj);
      this.fpGunId = id;
      this.fpArms.setGun(id, this.fpGunObj);
    }
    this.fpArms.setColor(PLAYER_COLORS[(col || 0) % 8]);
    // Models (Guns.glb) are life-size: hold them further out than the old placeholder blocks.
    // While aiming, the top of the gun (iron sights / scope) lines up with the eye.
    const real = this.fpGunObj && this.fpGunObj.userData.sightY != null;
    const hip = real ? new THREE.Vector3(0.14, -0.135, -0.36) : new THREE.Vector3(0.13, -0.13, -0.17);
    const ads = real ? new THREE.Vector3(0, -this.fpGunObj.userData.sightY + 0.004, -0.32) : new THREE.Vector3(0, -0.075, -0.15);
    this.fpArms.update({ hip, ads }, aim, st || {});
    // Sniper and marksman rifle: hide the gun and arms when fully scoped (the HUD draws the scope).
    const show = this.fpGunVisible && !((id === 'Sniper' || id === 'DMR') && aim > 0.95);
    this.fpGun.visible = show;
    this.fpArms.setVisible(show);
  }

  setZoom(hfov, zoom) {
    if (Math.abs(zoom - this.zoom) < 1e-3 && hfov === this.hfov) return;
    this.zoom = zoom;
    this.setFov(hfov);
  }

  /** World muzzle position of a remote character's gun (UE cm), or null. */
  muzzleOf(id) {
    const v = this.chars.get(id);
    if (!v || !v.g.visible || !v.gun.children[0]) return null;
    const g = v.gun.children[0].userData;
    const p = new THREE.Vector3(g.length || 0.5, g.muzzleY ?? 0.03, 0);
    v.gun.updateWorldMatrix(true, false);
    p.applyMatrix4(v.gun.matrixWorld);
    return v3(p.x * 100, p.z * 100, p.y * 100);
  }

  /** Camera at eye (UE cm) looking along pitch/yaw. */
  setView(eye, pitch, yaw, showGun) {
    const p = toThree(eye);
    this.camera.position.copy(p);
    const d = dirFromRot(pitch, yaw);
    this.camera.lookAt(p.x + d.x, p.y + d.z, p.z + d.y);
    this.fpGunVisible = showGun;
    this.fpGun.visible = showGun;
    if (this.fpArms) this.fpArms.setVisible(showGun);
    if (this.sky) this.sky.position.copy(p);
  }

  /** World position of the first-person muzzle (UE cm). */
  muzzleFP() {
    const g = (this.fpGunObj && this.fpGunObj.userData) || {};
    this.fpGun.updateWorldMatrix(true, false);
    const v = new THREE.Vector3(g.length || 0.5, g.muzzleY ?? 0.03, 0).applyMatrix4(this.fpGun.matrixWorld);
    return v3(v.x * 100, v.z * 100, v.y * 100);
  }

  render() { if (this.scene) this.gl.render(this.scene, this.camera); }
}

export { THREE };
