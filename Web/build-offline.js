// Build a static copy of the web game that needs no game server (single-player against bots).
// Put the output folder on any static web host (or the Artifact link) and open index.html.
// Run:  node build-offline.js        -> Web/dist-offline/
//
// Copies client/, shared/, server/room.js, the three.js files actually imported, the map models,
// and writes tuning.json from Config/DefaultGame.ini (same tuning as the Unreal version).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTuningIni } from './shared/tuning.js';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(WEB, 'dist-offline');
const THREE = path.join(WEB, 'node_modules', 'three');

// Empty the folder (not remove it: a test web server may be running inside it).
fs.mkdirSync(OUT, { recursive: true });
for (const n of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, n), { recursive: true, force: true });
const copy = (src, dst) => { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); };
const copyDir = (src, dst, filter = () => true) => {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d, filter);
    else if (filter(e.name)) copy(s, d);
  }
};

copyDir(path.join(WEB, 'client'), OUT, (n) => n !== 'props_report.json');
copyDir(path.join(WEB, 'shared'), path.join(OUT, 'shared'));
copy(path.join(WEB, 'server', 'room.js'), path.join(OUT, 'server', 'room.js'));

// three.js: the core build plus every addon file reachable from the addons we import.
copy(path.join(THREE, 'build', 'three.module.js'), path.join(OUT, 'vendor/three/build/three.module.js'));
const core = path.join(THREE, 'build', 'three.core.js');
if (fs.existsSync(core)) copy(core, path.join(OUT, 'vendor/three/build/three.core.js'));
const seen = new Set();
const walk = (file) => {
  if (seen.has(file)) return;
  seen.add(file);
  copy(file, path.join(OUT, 'vendor/three', path.relative(THREE, file)));
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]/g)) walk(path.resolve(path.dirname(file), m[1]));
};
const used = new Set();
for (const f of fs.readdirSync(path.join(WEB, 'client')).filter((n) => n.endsWith('.js'))) {
  for (const m of fs.readFileSync(path.join(WEB, 'client', f), 'utf8').matchAll(/['"]three\/addons\/([^'"]+)['"]/g)) used.add(m[1]);
}
for (const a of used) walk(path.join(THREE, 'examples', 'jsm', a));

// Tuning from the shared ini.
const ini = fs.readFileSync(path.join(WEB, '..', 'Config', 'DefaultGame.ini'), 'utf8');
fs.writeFileSync(path.join(OUT, 'tuning.json'), JSON.stringify(parseTuningIni(ini)));

// This copy has no game server: mark it so the page shows only single-player.
const flag = '<script>window.BAS_OFFLINE_ONLY = true;</script>';
const idx = path.join(OUT, 'index.html');
let html = fs.readFileSync(idx, 'utf8').replace('<script type="importmap">', flag + '\n<script type="importmap">');
fs.writeFileSync(idx, html);
// page.html: the same page as a fragment with the stylesheet inlined, for the Artifact host
// (it wraps the page in its own <html>/<head> and allows only inline CSS).
const css = fs.readFileSync(path.join(OUT, 'style.css'), 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
  .replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '')
  .replace('<link rel="stylesheet" href="style.css">', `<style>
${css}
</style>`);
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
// The Artifact host serves no .glb: give it the models as base64 text (decoded in render.js).
for (const f of fs.readdirSync(path.join(OUT, 'models')).filter((n) => n.endsWith('.glb'))) {
  fs.writeFileSync(path.join(OUT, 'models', f + '.txt'), fs.readFileSync(path.join(OUT, 'models', f)).toString('base64'));
}
fs.writeFileSync(path.join(OUT, 'page.html'), '<script>window.BAS_B64_MODELS = true;</script>\n' + head.trim() + '\n' + body.trim() + '\n');

let files = 0, bytes = 0;
const count = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) count(p); else { files++; bytes += fs.statSync(p).size; } } };
count(OUT);
console.log(`dist-offline: ${files} files, ${(bytes / 1048576).toFixed(1)} MB  ->  ${OUT}`);
