// stage.js - three.js stage for @ricksclips3000-style Shorts (v2).
// Flat 2D puppet characters standing in a real 3D set: the sun casts their
// silhouettes on the ground, the set carries painted textures, GLB models and
// an ink outline, the light follows the story, and the camera glides from shot
// to shot. Driven headless by render.mjs:
//   await setup(spec) -> { frames, shots }      spec = short.json with times resolved
//   renderFrame(i)    -> PNG data URL            one finished frame, captions included
//   probeFrame(i)     -> { image, checks... }    a still plus sanity checks
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const W = 1080, H = 1920;             // output pixels; all camera math is in these units
const LINE = '#271925';               // measured line-art colour
const OUTLINE_PER_HEAD = 10 / 216;    // 10 px stroke on a 216 px (20% width) head
const ARRIVE_GAIN = 0.7;              // camera arrives fast, then settles
const GLIDE_S = 0.8, DISSOLVE_S = 8 / 30;
const CAPTION_Y = 1350, CAPTION_PX = 70;

let FPS = 30, SCALE = 1, S, curT = 0;
let renderer, scene, camera, setRoot, sun, hemi, skyMesh, backdrop, inkPass;
let out, octx;                        // 2D output canvas (render + captions)
const chars = {}, shots = [], anchors = [];
const texCache = new Map();

// ------------------------------------------------------------ small helpers
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const rad = (d) => d * Math.PI / 180;
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
const projectUrl = (p) => '/project/' + String(p).split('/').map(encodeURIComponent).join('/');

function loadImage(path) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('cannot load image ' + path)); im.src = projectUrl(path); });
}
async function loadJson(path) { const r = await fetch(projectUrl(path)); if (!r.ok) throw new Error('cannot load ' + path); return r.json(); }
async function texture(path, repeat) {
  const key = path + '|' + JSON.stringify(repeat || 1);
  if (texCache.has(key)) return texCache.get(key);
  const img = await loadImage(path), t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const r = Array.isArray(repeat) ? repeat : [repeat || 1, repeat || 1]; t.repeat.set(r[0], r[1]); t.needsUpdate = true;
  texCache.set(key, t); return t;
}
async function surface(color, texPath, repeat) {
  const m = new THREE.MeshStandardMaterial({ color: texPath ? '#ffffff' : (color || '#b8794a'), roughness: 0.85, metalness: 0 });
  if (texPath) m.map = await texture(texPath, repeat);
  return m;
}

// ------------------------------------------------------------ camera drift (measured)
function driftTable(n, speedGain = ARRIVE_GAIN) {
  const T = [0]; let acc = 0;
  for (let i = 1; i < n; i++) { const u = (i + 0.5) / n; acc += (1 + speedGain * (1 - smoothstep(0.15, 0.40, u))) / FPS; T.push(acc); }
  return T;
}
function driftAt(shot, tl) {                       // profile time at local seconds tl (extrapolates both ways)
  const T = shot.T, f = tl * FPS, n = T.length;
  let t;
  if (f <= 0) t = f / FPS * (1 + ARRIVE_GAIN);
  else if (f >= n - 1) t = T[n - 1] + (f - (n - 1)) / FPS;
  else { const i = Math.floor(f); t = lerp(T[i], T[i + 1], f - i); }
  return { dx: shot.pan[0] * t, dy: shot.pan[1] * t, scale: Math.exp(Math.log1p(shot.zoom / 100) * t) };
}

// ------------------------------------------------------------ puppets
function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

function placeholderRig(c) {
  // The built-in stand-in figure, drawn as separate layers so it animates like a real rig.
  const tw = 512, th = 1024, headD = 300, lw = Math.max(2, headD * OUTLINE_PER_HEAD);
  const cx = tw / 2, headCy = 30 + lw + headD / 2, hipY = 700, footY = th - lw - 6, neckY = headCy + headD / 2 - 14;
  const layer = (box, pivot, draw) => { const cv = canvasOf(box[2], box[3]), g = cv.getContext('2d'); g.translate(-box[0], -box[1]); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = LINE; g.fillStyle = LINE; draw(g); return { img: cv, box, pivot }; };
  const limb = (x0, y0, x1, y1, foot) => layer([Math.min(x0, x1) - 40, y0 - 20, Math.abs(x1 - x0) + 80, y1 - y0 + 44], [x0, y0], (g) => {
    g.lineWidth = lw * 1.25; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.beginPath(); if (foot) g.ellipse(x1 + Math.sign(x1 - x0) * 12, y1 - 4, 26, 12, 0, 0, Math.PI * 2); else g.arc(x1, y1, lw * 1.3, 0, Math.PI * 2); g.fill();
  });
  const layers = {
    legL: limb(cx - 34, hipY, cx - 58, footY, true), legR: limb(cx + 34, hipY, cx + 58, footY, true),
    armL: limb(cx - 78, 480, cx - 140, 640, false), armR: limb(cx + 78, 480, cx + 150, 600, false),
    body: layer([cx - 110, neckY - 30, 220, hipY - neckY + 70], [cx, hipY], (g) => {
      const tx = cx - 92, ty = neckY - 6, twd = 184, tht = hipY - ty + 20, r = 70;
      g.lineWidth = lw; g.fillStyle = c.shirt || '#e0603a';
      g.beginPath(); g.moveTo(tx + r, ty); g.arcTo(tx + twd, ty, tx + twd, ty + tht, r); g.arcTo(tx + twd, ty + tht, tx, ty + tht, 30);
      g.arcTo(tx, ty + tht, tx, ty, 30); g.arcTo(tx, ty, tx + twd, ty, r); g.closePath(); g.fill(); g.stroke();
    }),
    head: layer([cx - headD / 2 - lw, headCy - headD / 2 - lw, headD + 2 * lw, headD + 2 * lw], [cx, neckY], (g) => {
      g.lineWidth = lw; g.fillStyle = c.head || '#f4f1e8';
      g.beginPath(); g.arc(cx, headCy, headD / 2, 0, Math.PI * 2); g.fill(); g.stroke();
      if (c.hair) { g.fillStyle = c.hair; g.beginPath(); g.arc(cx, headCy, headD / 2, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill(); g.stroke(); }
      g.fillStyle = LINE; g.beginPath(); g.ellipse(cx - 46, headCy + 4, 13, 19, 0, 0, Math.PI * 2); g.ellipse(cx + 46, headCy + 4, 13, 19, 0, 0, Math.PI * 2); g.fill();
      g.lineWidth = lw * 0.8; g.beginPath(); g.moveTo(cx - 34, headCy + 72); g.quadraticCurveTo(cx, headCy + (c.smile ? 96 : 76), cx + 34, headCy + 72); g.stroke();
    }),
  };
  return { size: [tw, th], feetY: footY + 8, head: { center: [cx, headCy], diameter: headD }, skin: c.head || '#f4f1e8', layers,
    order: ['legL', 'legR', 'armL', 'armR', 'body', 'head'], eyes: [{ c: [cx - 46, headCy + 4], r: 19 }, { c: [cx + 46, headCy + 4], r: 19 }], faces: {} };
}

async function loadRig(c) {
  if (!c.puppet) return placeholderRig(c);
  const dir = String(c.puppet).replace(/\/+$/, ''), rig = await loadJson(dir + '/rig.json');
  for (const k of Object.keys(rig.layers || {})) rig.layers[k].img = await loadImage(dir + '/' + rig.layers[k].file);
  rig.faces = rig.faces || {};
  for (const k of Object.keys(rig.faces)) rig.faces[k].img = await loadImage(dir + '/' + rig.faces[k].file);
  rig.order = (rig.order || ['legL', 'legR', 'armL', 'armR', 'body', 'head']).filter(k => rig.layers[k]);
  if (!rig.layers.body || !rig.layers.head) throw new Error(dir + ': rig needs at least body and head layers');
  return rig;
}

// Channel = a value that actions move over time. from_i is the value the chain
// had when keyframe i began, so overlapping moves blend instead of popping.
function makeChannel(base, keys) {
  keys = keys.slice().sort((a, b) => a.t - b.t);
  const evalTo = (n, t) => { let v = base; for (let i = 0; i < n; i++) { const k = keys[i]; if (t < k.t) break; v = lerp(k.from, k.v, smoothstep(0, 1, (t - k.t) / Math.max(1e-3, k.ease))); } return v; };
  keys.forEach((k, i) => { k.from = evalTo(i, k.t); });
  return (t) => evalTo(keys.length, t);
}

// weapons and things held in a hand, drawn flat in the puppet's own canvas; local frame: hand at 0,0, up is -y; s = rig px per metre
function drawHold(g, type, s, t) {
  const lw = Math.max(6, s * 0.022);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const outlineFill = (path, fill) => { g.fillStyle = fill; g.strokeStyle = LINE; g.lineWidth = lw; path(); g.fill(); g.stroke(); };
  if (type === 'spear') {
    const L = 2.4 * s, w = 0.045 * s;
    outlineFill(() => { g.beginPath(); g.rect(-w / 2, -0.68 * L, w, 0.95 * L); }, '#8a5a32');
    outlineFill(() => { g.beginPath(); g.moveTo(0, -0.68 * L - 0.32 * s); g.quadraticCurveTo(0.07 * s, -0.68 * L - 0.12 * s, 0.035 * s, -0.68 * L + 0.02 * s); g.lineTo(-0.035 * s, -0.68 * L + 0.02 * s); g.quadraticCurveTo(-0.07 * s, -0.68 * L - 0.12 * s, 0, -0.68 * L - 0.32 * s); g.closePath(); }, '#d8dde3');
    g.fillStyle = '#c0392b'; g.strokeStyle = LINE; g.lineWidth = lw * 0.6;
    for (const dx of [-1, 1]) { g.beginPath(); g.moveTo(0, -0.66 * L); g.quadraticCurveTo(dx * 0.09 * s, -0.6 * L, dx * 0.05 * s + 0.01 * s * Math.sin(t * 9), -0.55 * L); g.lineTo(0, -0.62 * L); g.closePath(); g.fill(); g.stroke(); }
  } else if (type === 'bow') {
    const H = 1.25 * s, b = 0.3 * s;
    g.strokeStyle = LINE; g.lineWidth = lw * 2.4; g.beginPath(); g.moveTo(0, -H / 2); g.quadraticCurveTo(b * 1.6, 0, 0, H / 2); g.stroke();
    g.strokeStyle = '#7a3b22'; g.lineWidth = lw * 1.2; g.beginPath(); g.moveTo(0, -H / 2); g.quadraticCurveTo(b * 1.6, 0, 0, H / 2); g.stroke();
    g.strokeStyle = '#efe6d2'; g.lineWidth = Math.max(2, lw * 0.35); g.beginPath(); g.moveTo(0, -H / 2); g.lineTo(0, H / 2); g.stroke();
  } else if (type === 'torch') {
    outlineFill(() => { g.beginPath(); g.rect(-0.03 * s, -0.6 * s, 0.06 * s, 0.75 * s); }, '#6b4429');
    const f = 1 + 0.12 * Math.sin(t * 23) + 0.08 * Math.sin(t * 41), fh = 0.34 * s * f, fw = 0.16 * s * (2 - f);
    const gr = g.createRadialGradient(0, -0.75 * s, 0, 0, -0.75 * s, 0.6 * s); gr.addColorStop(0, 'rgba(255,200,90,0.55)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, -0.75 * s, 0.6 * s, 0, 6.283); g.fill();
    outlineFill(() => { g.beginPath(); g.moveTo(0, -0.6 * s - fh); g.quadraticCurveTo(fw, -0.65 * s, 0, -0.58 * s); g.quadraticCurveTo(-fw, -0.65 * s, 0, -0.6 * s - fh); }, '#ff9a2e');
    g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(0, -0.66 * s, fw * 0.4, fh * 0.35, 0, 0, 6.283); g.fill();
  } else if (type === 'paddle') {                 // gonjang: long flat wooden punishment paddle
    outlineFill(() => { g.beginPath(); g.rect(-0.03 * s, -0.5 * s, 0.06 * s, 0.6 * s); }, '#6b4429');
    outlineFill(() => { g.beginPath(); g.roundRect(-0.09 * s, -1.6 * s, 0.18 * s, 1.15 * s, 0.05 * s); }, '#b07a45');
  } else if (type === 'stone') {
    outlineFill(() => { g.beginPath(); g.ellipse(0, -0.2 * s, 0.42 * s, 0.3 * s, 0.1, 0, 6.283); }, '#9a929c');
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-0.14 * s, -0.32 * s, 0.12 * s, 0.06 * s, -0.3, 0, 6.283); g.fill();
  }
}

function makeCharacter(c, rig, actions) {
  const figH = rig.feetY, upp = (c.height || 1.8) / figH;                       // world units per rig pixel
  const holdsAny = !!c.hold || actions.some(a => a.hold), quad = rig.kind === 'quad';
  const padX = holdsAny ? rig.size[1] * 1.25 : rig.size[0] * (quad ? 0.15 : 0.45), padTop = holdsAny ? rig.size[1] * 0.75 : rig.size[1] * 0.12, padBot = rig.size[1] * 0.04;
  const k = Math.min(1, (quad ? 1400 : 900) / Math.max(rig.size[1], quad ? rig.size[0] : 0));                                     // canvas pixels per rig pixel
  const cw = (rig.size[0] + 2 * padX) * k, ch = (rig.size[1] + padTop + padBot) * k;
  const cv = canvasOf(cw, ch), g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pw = (rig.size[0] + 2 * padX) * upp, ph = (rig.size[1] + padTop + padBot) * upp;
  const geo = new THREE.PlaneGeometry(pw, ph);
  geo.translate(0, ph / 2 - (rig.size[1] + padBot - rig.feetY) * upp, 0);      // feet row sits on y = 0
  // alphaTest is switched per pass (see drawScene): three copies it onto the shadow material, so 0.5 gives a clean silhouette shadow
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, alphaTest: 0.02 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.renderOrder = 10;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  // soft contact shadow that pins the feet to the ground
  const sc = canvasOf(128, 128), sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(39,25,37,1)'); gr.addColorStop(0.55, 'rgba(39,25,37,0.45)'); gr.addColorStop(1, 'rgba(39,25,37,0)');
  sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false, opacity: S.contactShadow ?? 0.55 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2;
  const bodyW = rig.layers.body.box[2] * upp; blob.scale.set(bodyW * 1.9, bodyW * 0.8, 1);

  // channels
  const pose = {}, keys = {}, faceKeys = [], posKeys = [], flips = [], hops = [], shakes = [], holdKeys = [];
  for (const n of ['armL', 'armR', 'legL', 'legR', 'head', 'body', 'rot', 'lift', 'grip', ...rig.order]) keys[n] = [];
  for (const a of actions) {
    const ease = a.ease ?? 0.3;
    for (const ch of Object.keys(a.pose || {})) if (keys[ch]) keys[ch].push({ t: a.t, v: a.pose[ch], ease });
    if (a.face) faceKeys.push({ t: a.t, face: a.face });
    if (a.to) posKeys.push({ t: a.t, to: a.to, over: a.over ?? 1.0, walk: !!a.walk });
    if (a.flip !== undefined) flips.push({ t: a.t, v: !!a.flip });
    if (a.hop) hops.push({ t: a.t, h: a.hop, d: a.hopDur ?? 0.36 });
    if (a.hold !== undefined) holdKeys.push({ t: a.t, v: a.hold });
    if (a.shake) shakes.push({ t: a.t, d: a.shake });
  }
  for (const ch of Object.keys(keys)) pose[ch] = makeChannel((c.pose && c.pose[ch]) || 0, keys[ch]);
  faceKeys.sort((a, b) => a.t - b.t); posKeys.sort((a, b) => a.t - b.t);
  { let p = (c.pos || [0, 0, 0]).slice(); for (const pk of posKeys) { pk.from = p.slice(); p = pk.to.slice(); } }
  const seed = hash(c.id), blinkP = 3.1 + 1.3 * seed;

  const state = (t) => {
    let p = (c.pos || [0, 0, 0]).slice(), walking = 0;
    for (const pk of posKeys) { if (t < pk.t) break; const u = clamp((t - pk.t) / pk.over, 0, 1), e = smoothstep(0, 1, u); p = pk.from.map((v, i) => lerp(v, pk.to[i], e)); walking = pk.walk && u < 1 ? Math.sin(Math.PI * u) : 0; }
    let face = c.face || 'default', faceT = -9; for (const f of faceKeys) { if (t < f.t) break; face = f.face; faceT = f.t; }
    let flip = !!c.flip; for (const f of flips) { if (t >= f.t) flip = f.v; }
    let hop = 0; for (const hp of hops) { const u = (t - hp.t) / hp.d; if (u > 0 && u < 1) hop = Math.max(hop, 4 * u * (1 - u) * hp.h); }
    let shake = 0; for (const sh of shakes) { if (t >= sh.t && t < sh.t + sh.d) shake = 1; }
    let hold = c.hold || null; for (const h of holdKeys) { if (t >= h.t) hold = h.v; }
    return { p, walking, face, faceT, flip, hop, shake, hold };
  };

  const draw = (t) => {
    const st = state(t), idle = c.idle === false ? 0 : 1, ph0 = seed * 6.283;
    const breath = Math.sin(6.283 * t / 3.4 + ph0), sy = 1 + 0.012 * breath * idle;
    const walk = st.walking, wph = Math.sin(6.283 * t * 2.2);
    const ang = {
      armL: pose.armL(t) + idle * 1.6 * Math.sin(6.283 * t / 3.4 + ph0 + 0.6) + walk * 14 * wph + st.shake * 3 * Math.sin(t * 55),
      armR: pose.armR(t) - idle * 1.6 * Math.sin(6.283 * t / 3.4 + ph0 + 0.6) - walk * 14 * wph - st.shake * 3 * Math.sin(t * 55 + 1),
      legL: pose.legL(t) - walk * 22 * wph, legR: pose.legR(t) + walk * 22 * wph,
      head: pose.head(t) + idle * 1.2 * Math.sin(6.283 * t / 5.1 + ph0 * 1.7) + st.shake * 1.5 * Math.sin(t * 61),
      body: pose.body(t),
    };
    if (quad) {
      const gq = walk * 28 * Math.sin(6.283 * t * 3.0);
      for (const n of rig.order) if (!(n in ang)) ang[n] = pose[n](t);
      ang.legF1 += gq; ang.legB2 += gq; ang.legF2 -= gq; ang.legB1 -= gq;
      ang.tail = (ang.tail || 0) + idle * 7 * Math.sin(6.283 * t / 1.6 + ph0) + walk * 12 * Math.sin(6.283 * t * 3.0 + 1);
    }
    const hold = st.hold ? (typeof st.hold === 'string' ? { type: st.hold } : st.hold) : null, holdArm = hold ? (hold.arm || 'armR') : null;
    const pop = 1 + 0.07 * (1 - smoothstep(0, 0.14, t - st.faceT));           // a face change lands with a small pop
    const blink = idle && rig.eyes && st.face === 'default' && ((t + seed * 7) % blinkP) < 0.12;
    const bp = rig.layers.body.pivot;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    for (const name of rig.order) {
      const L = rig.layers[name], isLeg = !quad && name.startsWith('leg');
      g.setTransform(k, 0, 0, k, padX * k, padTop * k);
      if (!isLeg) { g.translate(bp[0], bp[1]); g.rotate(rad(ang.body)); g.translate(-bp[0], -bp[1]); }
      if (name === 'body') { g.translate(bp[0], bp[1]); g.scale(1, sy); g.translate(-bp[0], -bp[1]); g.drawImage(L.img, L.box[0], L.box[1]); continue; }
      const lift = isLeg ? 0 : (L.pivot[1] - bp[1]) * (sy - 1);                 // ride the breathing torso
      g.translate(L.pivot[0], L.pivot[1] + lift); g.rotate(rad(ang[name] || 0));
      if (name === 'head') {
        const F = rig.faces[st.face];
        g.scale(pop, pop);
        if (F) { const fk = rig.head.diameter / F.diameter; g.scale(fk, fk); g.drawImage(F.img, -F.pivot[0], -F.pivot[1]); }
        else {
          g.drawImage(L.img, L.box[0] - L.pivot[0], L.box[1] - L.pivot[1]);
          if (blink) for (const e of rig.eyes) {
            const ex = e.c[0] - L.pivot[0], ey = e.c[1] - L.pivot[1];
            g.fillStyle = rig.skin || '#f4f1e8'; g.beginPath(); g.ellipse(ex, ey, e.r * 1.45, e.r * 1.55, 0, 0, 6.283); g.fill();
            g.strokeStyle = LINE; g.lineWidth = Math.max(2, e.r * 0.55); g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - e.r * 1.1, ey + e.r * 0.2); g.lineTo(ex + e.r * 1.1, ey + e.r * 0.2); g.stroke();
          }
        }
      } else {
        g.drawImage(L.img, L.box[0] - L.pivot[0], L.box[1] - L.pivot[1]);
        if (hold && name === holdArm && L.hand) { g.translate(L.hand[0] - L.pivot[0], L.hand[1] - L.pivot[1]); g.rotate(rad(pose.grip(t) + (hold.grip || 0) - (ang[name] || 0))); drawHold(g, hold.type, figH / (c.height || 1.8), t); }
      }
    }
    tex.needsUpdate = true;
    const bob = walk * Math.abs(wph) * 0.02 * (c.height || 1.8), jx = st.shake * 0.012 * (c.height || 1.8) * Math.sin(t * 80);
    mesh.position.set(st.p[0] + jx, st.p[1] + st.hop + bob + pose.lift(t), st.p[2]);
    mesh.scale.x = st.flip ? -1 : 1; mesh.rotation.z = rad(pose.rot(t)) * (st.flip ? -1 : 1);
    blob.position.set(st.p[0], st.p[1] + 0.012, st.p[2]);
    blob.material.opacity = (S.contactShadow ?? 0.55) * (1 - clamp(st.hop * 1.5, 0, 0.7));
  };
  const headAt = (t) => { const st = state(t); return new THREE.Vector3(st.p[0] + (rig.head.center[0] - rig.size[0] / 2) * upp * (st.flip ? -1 : 1), st.p[1] + (rig.feetY - rig.head.center[1]) * upp, st.p[2]); };
  return { id: c.id, mesh, blob, draw, headAt, headD: rig.head.diameter * upp };
}

// ------------------------------------------------------------ set pieces
async function makeProp(p) {
  const grp = new THREE.Group(), add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; grp.add(m); return m; };
  const size3 = (s, d) => Array.isArray(s) ? s : (s ? [s, s, s] : d);
  if (p.type === 'house') {
    const [w, h, d] = size3(p.size, [3, 2.5, 3]);
    add(new THREE.BoxGeometry(w, h, d), await surface(p.color || '#d9c3a0', p.wall, p.repeat || [Math.max(1, w / 2.5), Math.max(1, h / 2.5)]), h / 2);
    const roof = add(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.6, 4), await surface(p.roof || '#7a2f2f', p.roofTexture, p.roofRepeat || [3, 2]), h + h * 0.3); roof.rotation.y = Math.PI / 4;
    const door = add(new THREE.BoxGeometry(w * 0.22, h * 0.45, 0.05), await surface(p.door || '#3b2a4a'), h * 0.225); door.position.z = d / 2 + 0.03;
  } else if (p.type === 'box' || p.type === 'crate' || p.type === 'wall') {
    const [w, h, d] = size3(p.size, p.type === 'wall' ? [4, 2.5, 0.3] : [0.7, 0.7, 0.7]);
    add(new THREE.BoxGeometry(w, h, d), await surface(p.color || (p.type === 'crate' ? '#a8743c' : '#b8794a'), p.texture, p.repeat), h / 2);
    if (p.type === 'crate' && !p.texture) { const e = await surface('#7c5228'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = add(new THREE.BoxGeometry(w * 0.09, h * 1.02, d * 0.09), e, h / 2); b.position.x = sx * w * 0.47; b.position.z = sz * d * 0.47; } }
  } else if (p.type === 'barrel') {
    const r = p.r || 0.32, h = p.h || 0.85, wood = await surface(p.color || '#9a6534', p.texture, p.repeat), hoop = await surface('#4a3a3f');
    add(new THREE.CylinderGeometry(r * 0.86, r, h * 0.34, 16), wood, h * 0.17); add(new THREE.CylinderGeometry(r, r, h * 0.32, 16), wood, h * 0.5); add(new THREE.CylinderGeometry(r, r * 0.86, h * 0.34, 16), wood, h * 0.83);
    for (const y of [0.3, 0.7]) add(new THREE.CylinderGeometry(r * 1.03, r * 1.03, h * 0.05, 16), hoop, h * y);
  } else if (p.type === 'tree') {
    const s = p.scale || 1;
    add(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 1.2 * s, 10), await surface('#6b4429'), 0.6 * s); add(new THREE.IcosahedronGeometry(0.9 * s, 1), await surface(p.color || '#4f8f4a'), 1.7 * s);
  } else if (p.type === 'post') {
    const h = p.h || 2.6; add(new THREE.CylinderGeometry(0.06, 0.06, h, 8), await surface(p.color || '#5a3a2a'), h / 2);
  } else if (p.type === 'plane') {
    const [w, h] = p.size || [2, 2], t = await texture(p.image);
    const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, toneMapped: false }), h / 2); m.userData.noInk = true; m.userData.tint = true;
  } else if (p.type === 'model') {
    const gl = await new Promise((res, rej) => gltf.load(projectUrl(p.file), res, undefined, () => rej(new Error('cannot load model ' + p.file))));
    const obj = gl.scene, box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3());
    const sc = p.height ? p.height / Math.max(1e-6, sz.y) : (p.scale || 1);
    obj.scale.setScalar(sc); box.setFromObject(obj); const ctr = box.getCenter(new THREE.Vector3());
    obj.position.set(-ctr.x, -box.min.y, -ctr.z);
    if (p.matte !== false) obj.traverse(o => { if (o.isMesh && o.material && 'roughness' in o.material) { o.material.metalness = 0; o.material.roughness = Math.max(0.8, o.material.roughness); } });
    grp.add(obj);
  } else if (p.type === 'cannon') {               // short bronze mortar (daewangu) on a wooden bed
    const s = p.scale || 1, wood = await surface('#7a4e2c', p.texture, [1, 1]), bronze = await surface('#8a6a3a');
    add(new THREE.BoxGeometry(1.3 * s, 0.35 * s, 0.9 * s), wood, 0.175 * s);
    for (const z of [-0.38, 0.38]) { const w = add(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 0.08 * s, 14), wood, 0.28 * s); w.rotation.x = Math.PI / 2; w.position.z = z * s * 1.15; }
    const tube = new THREE.Group(); tube.position.y = 0.55 * s; tube.rotation.z = rad(p.elev ?? 45); grp.add(tube);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * s, 0.3 * s, 0.85 * s, 18, 1, true), bronze); body.position.y = 0.3 * s; tube.add(body);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bronze); cap.position.y = -0.12 * s; tube.add(cap);
    for (const y of [0.05, 0.35, 0.68]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.34 * s, 0.045 * s, 8, 24), bronze); r.rotation.x = Math.PI / 2; r.position.y = y * s; tube.add(r); }
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.29 * s, 18), await surface('#2a1f24')); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.7 * s; tube.add(inner);
  } else if (p.type === 'ball') {                 // a resting iron bomb with a fuse stub
    const r = p.r || 0.28; add(new THREE.SphereGeometry(r, 24, 16), await surface('#6b6370'), r);
    const f = add(new THREE.CylinderGeometry(r * 0.12, r * 0.12, r * 0.35, 8), await surface('#6b4429'), r * 2.1);
  } else if (p.type === 'ballcut') {              // giant cutaway of the bomb: shell, powder, iron shards, wooden core, wound fuse
    const r = p.r || 1.4, iron = await surface('#6b6370'), powder = await surface('#9a949a'), shard = await surface('#9aa0a8'), core = await surface('#b07a45'), fuse = await surface('#c0392b');
    const shell = add(new THREE.SphereGeometry(r, 40, 24, 0, Math.PI), iron, r); shell.rotation.y = Math.PI;
    const inside = new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 40, 24, 0, Math.PI), powder); inside.material = powder.clone(); inside.material.side = THREE.BackSide; inside.position.y = r; inside.rotation.y = Math.PI; grp.add(inside);
    const face = add(new THREE.CircleGeometry(r * 0.97, 48), powder, r); face.position.z = 0.002;
    const rnd = (i) => hash('shard' + i);
    for (let i = 0; i < 26; i++) { const a = rnd(i) * 6.283, d = Math.sqrt(rnd(i + 99)) * r * 0.82; if (Math.abs(Math.cos(a) * d) < r * 0.2) continue;
      const m = add(new THREE.TetrahedronGeometry(r * 0.07 * (0.7 + rnd(i + 7))), shard, r + Math.sin(a) * d); m.position.x = Math.cos(a) * d; m.position.z = 0.03; m.rotation.set(rnd(i + 3) * 6, rnd(i + 5) * 6, 0); }
    const c = add(new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 1.5, 16), core, r); c.position.z = 0.0;
    for (let i = 0; i < 9; i++) { const t = add(new THREE.TorusGeometry(r * 0.19, r * 0.035, 8, 20), fuse, r - r * 0.55 + i * r * 0.13); t.rotation.x = Math.PI / 2; }
    const stub = add(new THREE.CylinderGeometry(r * 0.08, r * 0.08, r * 0.5, 8), await surface('#6b4429'), r * 2.15);
  } else if (p.type === 'pavilion') {             // gate pavilion: red posts, deck and a wide low tiled roof
    const [w, h, d] = size3(p.size, [6, 2.4, 4]), post = await surface('#9c3b2e'), deck = await surface('#6b4429');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = add(new THREE.CylinderGeometry(0.14, 0.14, h, 10), post, h / 2); m.position.x = sx * (w / 2 - 0.3); m.position.z = sz * (d / 2 - 0.3); }
    add(new THREE.BoxGeometry(w + 0.2, 0.25, d + 0.2), deck, h);
    const roof = add(new THREE.ConeGeometry(1, 1, 4, 1), await surface(p.roof || '#4a4650', p.roofTexture, [4, 2]), h + 0.25 + (p.roofH || 1.4) / 2);
    roof.rotation.y = Math.PI / 4; roof.scale.set((w + 2.2) * 0.72, p.roofH || 1.4, (d + 2.2) * 0.72);
  } else if (p.type === 'flag') {                 // pole with a vertical banner
    const h = p.h || 3.2; add(new THREE.CylinderGeometry(0.04, 0.04, h, 8), await surface('#4a3a3f'), h / 2);
    const fl = add(new THREE.BoxGeometry(0.03, h * 0.5, h * 0.28), await surface(p.color || '#c0392b'), h * 0.7); fl.position.z = h * 0.14 + 0.04;
    if (p.stripe) { const st = add(new THREE.BoxGeometry(0.035, h * 0.5, h * 0.06), await surface(p.stripe), h * 0.7); st.position.z = h * 0.14 + 0.04; }
  } else if (p.type === 'tent') {                 // A-frame canvas tent
    const [w, h, d] = size3(p.size, [3, 2.2, 3.4]), cloth = await surface(p.color || '#e6dcc4', p.texture, [2, 2]);
    const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, h); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); add(g, cloth, 0);
    const door = add(new THREE.PlaneGeometry(w * 0.3, h * 0.55), await surface('#3b2a32'), h * 0.275); door.position.z = d / 2 + 0.02;
    if (p.stripe) { const st = add(new THREE.BoxGeometry(w * 0.06, h * 0.02, d * 1.01), await surface(p.stripe), h); }
  } else if (p.type === 'rack') {                 // spear rack: two posts, a rail, leaning spears
    const w = p.w || 2.2, wood = await surface('#6b4429'), shaft = await surface('#8a5a32'), tip = await surface('#c9ccd4');
    for (const sx of [-1, 1]) { const m = add(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), wood, 0.65); m.position.x = sx * w / 2; }
    const rail = add(new THREE.CylinderGeometry(0.05, 0.05, w + 0.2, 8), wood, 1.15); rail.rotation.z = Math.PI / 2;
    const n = p.n || 6;
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + i * (w - 0.4) / Math.max(1, n - 1), sp = new THREE.Group(); sp.position.set(x, 0, 0.15); sp.rotation.x = -0.22; grp.add(sp);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), shaft); sh.position.y = 1.2; sp.add(sh);
      const tp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), tip); tp.position.y = 2.52; sp.add(tp); }
  } else if (p.type === 'bale') {                 // straw bale / sack pile
    const n = p.n || 3, straw = await surface(p.color || '#d9b25e', p.texture, [1, 1]);
    for (let i = 0; i < n; i++) { const m = add(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 14), straw, 0.32 + (i >= 2 ? 0.55 : 0)); m.rotation.z = Math.PI / 2; m.position.z = (i % 2) * 0.62 - (i >= 2 ? -0.31 : 0) - 0.3; }
  } else if (p.type === 'logs') {                 // firewood pile
    const bark = await surface('#7a4e2c'), end = await surface('#d8b07a');
    const rows = [[-0.42, 0, 0.42], [-0.21, 0.21], [0]];
    rows.forEach((row, ri) => row.forEach((x, j) => { const m = add(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 10), bark, 0.2 + ri * 0.36); m.rotation.x = Math.PI / 2; m.position.x = x; }));
  } else if (p.type === 'torch') {                // pole torch with a warm glow and light
    const h = p.h || 2.2; add(new THREE.CylinderGeometry(0.05, 0.06, h, 8), await surface('#4a3a3f'), h / 2);
    add(new THREE.CylinderGeometry(0.14, 0.08, 0.25, 8), await surface('#3b2a32'), h + 0.1);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,250,210,1)', 'rgba(255,130,30,0.85)'), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    fl.scale.set(0.9, 1.2, 1); fl.position.y = h + 0.45; fl.userData.noInk = true; fl.userData.flame = true; grp.add(fl);
    const L = new THREE.PointLight('#ff9a45', p.light ?? 6, 9, 1.6); L.position.y = h + 0.5; grp.add(L);
  } else if (p.type === 'fence') {                // wooden rail fence along x
    const w = p.w || 4, wood = await surface('#8a5a32'), n = Math.max(2, Math.round(w / 1.1) + 1);
    for (let i = 0; i < n; i++) { const m = add(new THREE.CylinderGeometry(0.07, 0.08, 1.1, 7), wood, 0.55); m.position.x = -w / 2 + i * w / (n - 1); }
    for (const y of [0.45, 0.85]) { const r = add(new THREE.BoxGeometry(w, 0.09, 0.07), wood, y); }
  } else if (p.type === 'rock') {
    const s = p.scale || 0.5, m = add(new THREE.DodecahedronGeometry(s, 0), await surface(p.color || '#8f8790'), s * 0.55); m.scale.y = 0.65; m.rotation.y = hash(JSON.stringify(p.pos)) * 6;
  } else if (p.type === 'grass') {                // a tuft of grass blades
    const s = p.scale || 0.5, gm = await surface(p.color || '#6f9a45');
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + hash(JSON.stringify(p.pos) + i), b = add(new THREE.ConeGeometry(0.05 * s * 2, s * (0.7 + 0.6 * hash('g' + i + p.pos)), 4), gm, s * 0.45); b.position.x = Math.cos(a) * 0.12 * s * 2; b.position.z = Math.sin(a) * 0.12 * s * 2; b.rotation.z = Math.cos(a) * 0.35; b.rotation.x = Math.sin(a) * 0.35; }
  } else if (p.type === 'patch') {                // flat textured patch on the ground (path, courtyard paving)
    const [w, d] = p.size || [4, 4], m = add(new THREE.PlaneGeometry(w, d), await surface(p.color || '#ffffff', p.texture, p.repeat || [w / 2, d / 2]), 0.015); m.rotation.x = -Math.PI / 2; m.userData.noInk = false;
    if (p.tint) m.material.color.set(p.tint);
  } else if (p.type === 'shield') {               // round wooden shield leaning
    const r = p.r || 0.45, m = add(new THREE.CylinderGeometry(r, r, 0.08, 20), await surface(p.color || '#9c3b2e'), r); m.rotation.x = Math.PI / 2 - 0.25;
    const b = add(new THREE.CylinderGeometry(r * 0.25, r * 0.25, 0.12, 12), await surface('#c9a24a'), r); b.rotation.x = Math.PI / 2 - 0.25; b.position.z = 0.04;
  } else if (p.type === 'pine') {                // Korean pine: bark trunk and stacked dark needle tiers
    const s = p.scale || 1, bark = await surface('#7a4a2e', p.texture, [1, 3]), nd = await surface(p.color || '#2f5a3a');
    const tr = add(new THREE.CylinderGeometry(0.16 * s, 0.28 * s, 4.2 * s, 10), bark, 2.1 * s); tr.rotation.z = (hash('pz' + p.pos) - 0.5) * 0.12;
    const tiers = p.tiers || 4;
    for (let i = 0; i < tiers; i++) { const r = (1.7 - i * 0.32) * s, c = add(new THREE.ConeGeometry(r, 1.4 * s, 9), nd, (2.6 + i * 0.85) * s); c.rotation.y = hash('pt' + i + p.pos) * 3; c.scale.y = 0.75; }
  } else if (p.type === 'bush') {                 // a round clump of leaves
    const s = p.scale || 1, lm = await surface(p.color || '#3f6b3a');
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + hash('b' + i + p.pos), r = (0.45 + 0.25 * hash('br' + i + p.pos)) * s, m = add(new THREE.IcosahedronGeometry(r, 1), lm, r * 0.8); m.position.x = Math.cos(a) * 0.45 * s; m.position.z = Math.sin(a) * 0.35 * s; }
    add(new THREE.IcosahedronGeometry(0.6 * s, 1), lm, 0.75 * s);
  } else if (p.type === 'choga') {                // thatched farmhouse: plaster walls, wooden posts, a round straw roof
    const [w, h, d] = size3(p.size, [4, 2.2, 3]), wall = await surface('#eadcc0'), wood = await surface('#6b4429');
    add(new THREE.BoxGeometry(w, h, d), wall, h / 2);
    for (const sx of [-0.5, -0.17, 0.17, 0.5]) for (const sz of [-1, 1]) { const m = add(new THREE.BoxGeometry(0.16, h, 0.16), wood, h / 2); m.position.set(sx * w, 0, sz * d / 2); }
    const beam = add(new THREE.BoxGeometry(w + 0.1, 0.16, d + 0.1), wood, h - 0.08);
    const roof = add(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), await surface('#d9a441', p.roofTexture, [4, 2]), h - 0.1); roof.scale.set(w * 0.72, h * 0.62, d * 0.8);
    const door = add(new THREE.BoxGeometry(w * 0.2, h * 0.62, 0.06), await surface('#5a3a2a'), h * 0.31); door.position.z = d / 2 + 0.04;
    for (const sx of [-0.3, 0.3]) { const win = add(new THREE.BoxGeometry(w * 0.13, h * 0.24, 0.05), await surface('#f3ead6'), h * 0.6); win.position.set(sx * w, 0, d / 2 + 0.04); }
    if (p.closed) { const bar = add(new THREE.BoxGeometry(w * 0.3, 0.1, 0.08), wood, h * 0.35); bar.position.z = d / 2 + 0.09; bar.rotation.z = 0.08; }
  } else if (p.type === 'footprint') {            // a big paw print pressed into the ground
    const c = canvasOf(256, 256), q = c.getContext('2d'); q.fillStyle = p.color || 'rgba(60,40,30,0.85)';
    q.beginPath(); q.ellipse(128, 160, 62, 52, 0, 0, 6.283); q.fill();
    for (const [x, y, r] of [[58, 88, 24], [100, 58, 26], [156, 58, 26], [198, 88, 24]]) { q.beginPath(); q.ellipse(x, y, r, r * 1.15, 0, 0, 6.283); q.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const s = p.size || 0.8, m = add(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 1 }), 0.02); m.rotation.x = -Math.PI / 2; m.rotation.z = rad(p.angle || 0); m.userData.noInk = true; m.receiveShadow = true;
  } else if (p.type === 'gama') {                 // royal palanquin; side -1/1 builds one broken half (pivot at the break), 0 the whole
    const side = p.side || 0, w = 1.5, h = 1.25, d = 1.1, L = 4.4, half = side ? 0.5 : 1, cx = side * w / 4;
    const lac = await surface('#8e2b23'), gold = await surface('#e0b13a'), wood = await surface('#6b4429'), roofM = await surface('#3d3540', p.roofTexture, [2, 1]);
    const body = add(new THREE.BoxGeometry(w * half, h, d), lac, 0.55 + h / 2); body.position.x = cx;
    if (p.band) { const b = add(new THREE.BoxGeometry(w * half + 0.02, 0.22, d + 0.02), await surface('#ffffff', p.band, [1, 0.3]), 0.55 + h - 0.15); b.position.x = cx; }
    const win = add(new THREE.BoxGeometry(w * half * 0.55, h * 0.4, 0.04), await surface('#f0e2b8'), 0.55 + h * 0.6); win.position.set(cx, 0, d / 2 + 0.02);
    const sh = new THREE.Shape(); sh.moveTo(-d / 2 - 0.3, 0); sh.lineTo(d / 2 + 0.3, 0); sh.lineTo(0, 0.6); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: w * half + 0.3, bevelEnabled: false }); rg.translate(0, 0, -(w * half + 0.3) / 2);
    const roof = add(rg, roofM, 0.55 + h); roof.rotation.y = Math.PI / 2; roof.position.x = cx;
    const knob = add(new THREE.SphereGeometry(0.1, 10, 8), gold, 0.55 + h + 0.62); knob.position.x = side ? side * 0.05 : 0; if (side) knob.visible = side < 0;
    for (const z of [-d / 2 - 0.08, d / 2 + 0.08]) { const pole = add(new THREE.CylinderGeometry(0.05, 0.05, L * half, 8), wood, 0.95); pole.rotation.z = Math.PI / 2; pole.position.set(side * L / 4, 0.95, z); }
  } else if (p.type === 'clocktower') {           // jagyeokru: stepped bronze water jars, a tall tank, a wooden cabinet with a doll and a bell
    const wood = await surface('#7a4e2c', p.texture, [1, 1]), bronze = await surface('#a8823e'), red = await surface('#9c3b2e');
    add(new THREE.BoxGeometry(5.2, 0.4, 1.8), await surface('#9a929c'), 0.2);
    [[-2.1, 2.6, 0.48], [-1.2, 1.9, 0.42], [-0.4, 1.3, 0.36]].forEach(([x, y, r]) => { const j = add(new THREE.CylinderGeometry(r, r * 0.8, 0.8, 18), bronze, y); j.position.x = x; const st = add(new THREE.CylinderGeometry(0.06, 0.06, y - 0.4, 8), wood, (y - 0.4) / 2 + 0.4); st.position.x = x; });
    const tank = add(new THREE.CylinderGeometry(0.32, 0.32, 2.6, 16), bronze, 1.7); tank.position.x = 0.6;
    const cab = add(new THREE.BoxGeometry(1.8, 3.2, 1.3), red, 2.0); cab.position.x = 1.9;
    const top = add(new THREE.BoxGeometry(2.1, 0.25, 1.6), wood, 3.7); top.position.x = 1.9;
    const shelf = add(new THREE.BoxGeometry(1.6, 0.08, 0.5), wood, 2.55); shelf.position.set(1.9, 0, 0.85);
  } else if (p.type === 'bell') {                 // a small bronze bell hanging from a post
    const bronze = await surface('#c99a3e'), wood = await surface('#6b4429'), s = p.scale || 1;
    const b = add(new THREE.CylinderGeometry(0.12 * s, 0.22 * s, 0.32 * s, 16), bronze, -0.18 * s); const cap = add(new THREE.SphereGeometry(0.12 * s, 12, 8, 0, 6.283, 0, Math.PI / 2), bronze, -0.02 * s);
  } else if (p.type === 'doll') {                 // tiny wooden striker doll; the group pivots at its shoulder
    const s = p.scale || 1, skin = await surface('#f3e6d0'), robe = await surface(p.color || '#2c4a7a'), stick = await surface('#6b4429');
    add(new THREE.SphereGeometry(0.13 * s, 14, 10), skin, 0.12 * s); add(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 0.32 * s, 12), robe, -0.12 * s);
    const hat = add(new THREE.CylinderGeometry(0.1 * s, 0.12 * s, 0.08 * s, 12), await surface('#271925'), 0.25 * s);
    const arm = add(new THREE.BoxGeometry(0.42 * s, 0.035 * s, 0.035 * s), stick, 0); arm.position.x = 0.21 * s;
  } else if (p.type === 'armillary') {            // ganui / honcheonui: rings on a stand
    const s = p.scale || 1, bronze = await surface('#b98d3e'), wood = await surface('#6b4429');
    add(new THREE.CylinderGeometry(0.5 * s, 0.6 * s, 0.3 * s, 16), wood, 0.15 * s); add(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 0.9 * s, 8), wood, 0.6 * s);
    for (const [rx, rz, r] of [[90, 0, 0.9], [90, 60, 0.82], [0, 0, 0.74], [90, -60, 0.66]]) { const t = add(new THREE.TorusGeometry(r * s, 0.035 * s, 8, 40), bronze, 1.5 * s); t.rotation.set(rad(rx), 0, rad(rz)); }
    add(new THREE.SphereGeometry(0.1 * s, 12, 8), await surface('#d9534f'), 1.5 * s);
  } else if (p.type === 'jail') {                 // wooden bar cell, open front (use jaildoor for the door)
    const [w, h, d] = size3(p.size, [2.6, 2.4, 2]), wood = await surface('#5a3a24', p.texture, [1, 1]);
    add(new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3), wood, h + 0.11); add(new THREE.BoxGeometry(w + 0.3, 0.15, d + 0.3), wood, 0.075);
    for (let i = 0; i <= 10; i++) { const x = -w / 2 + i * w / 10; for (const z of [-d / 2]) { const b = add(new THREE.CylinderGeometry(0.05, 0.05, h, 8), wood, h / 2); b.position.set(x, 0, z); } }
    for (let i = 0; i <= 7; i++) for (const x of [-w / 2, w / 2]) { const b = add(new THREE.CylinderGeometry(0.05, 0.05, h, 8), wood, h / 2); b.position.set(x, 0, -d / 2 + i * d / 7); }
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) { const b = add(new THREE.CylinderGeometry(0.07, 0.07, h, 8), wood, h / 2); b.position.set(x, 0, d / 2); }
  } else if (p.type === 'jaildoor') {             // bar door; the group pivots at its left hinge
    const w = p.w || 2.1, h = p.h || 2.3, wood = await surface('#5a3a24');
    for (let i = 0; i <= 8; i++) { const b = add(new THREE.CylinderGeometry(0.045, 0.045, h, 8), wood, h / 2); b.position.x = i * w / 8; }
    for (const y of [0.25, h - 0.25, h / 2]) { const r = add(new THREE.BoxGeometry(w, 0.1, 0.1), wood, y); r.position.x = w / 2; }
  } else if (p.type === 'gear') {                 // wooden cog wheel standing upright (spins about z)
    const r = p.r || 0.3, wood = await surface(p.color || '#b07a45');
    const disc = add(new THREE.CylinderGeometry(r, r, 0.08, 24), wood, 0); disc.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, tth = add(new THREE.BoxGeometry(r * 0.28, r * 0.28, 0.08), wood, Math.sin(a) * r * 1.08); tth.position.x = Math.cos(a) * r * 1.08; tth.rotation.z = a; }
    add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.14, 10), await surface('#4a3a3f'), 0).rotation.x = Math.PI / 2;
  } else if (p.type === 'bench') {                // a work table
    const [w, h, d] = size3(p.size, [2, 0.85, 0.8]), wood = await surface('#8a5a32', p.texture, [1, 1]);
    add(new THREE.BoxGeometry(w, 0.1, d), wood, h); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = add(new THREE.BoxGeometry(0.08, h, 0.08), wood, h / 2); l.position.set(sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1)); }
  } else if (p.type === 'hall') {                 // palace hall: stone platform, red pillars, dancheong beam, latticed walls, big tiled roof
    const [w, h, d] = size3(p.size, [10, 3.4, 5]), stone = await surface('#b9b2a8', p.base, [w / 2, 1]), post = await surface('#9c3b2e'), wall = await surface('#efe2c4');
    add(new THREE.BoxGeometry(w + 1.2, 0.7, d + 1.2), stone, 0.35);
    const n = Math.max(4, Math.round(w / 2)); for (let i = 0; i <= n; i++) { const m = add(new THREE.CylinderGeometry(0.16, 0.18, h, 10), post, 0.7 + h / 2); m.position.set(-w / 2 + i * w / n, 0, d / 2 - 0.2); }
    add(new THREE.BoxGeometry(w - 0.2, h - 0.6, 0.15), wall, 0.7 + (h - 0.6) / 2).position.z = -0.2;
    for (let i = 0; i < n; i++) { const lat = add(new THREE.BoxGeometry(w / n * 0.7, (h - 0.6) * 0.6, 0.05), await surface('#c8a96a'), 0.7 + (h - 0.6) * 0.45); lat.position.set(-w / 2 + (i + 0.5) * w / n, 0, -0.1); }
    const beam = add(new THREE.BoxGeometry(w + 0.4, 0.5, d), await surface('#ffffff', p.band, [w / 3, 0.5]), 0.7 + h + 0.25);
    const roof = add(new THREE.ConeGeometry(1, 1, 4, 1), await surface(p.roof || '#4a4650', p.roofTexture, [6, 2]), 0.7 + h + 0.5 + (p.roofH || 2.2) / 2);
    roof.rotation.y = Math.PI / 4; roof.scale.set((w + 3) * 0.72, p.roofH || 2.2, (d + 3) * 0.72);
    add(new THREE.BoxGeometry(w * 0.5, 0.25, 0.3), await surface('#3d3540'), 0.7 + h + 0.5 + (p.roofH || 2.2) * 0.98);
  } else if (p.type === 'target') {               // archery target on a wooden stand
    const r = p.r || 0.6, c = canvasOf(256, 256), q = c.getContext('2d');
    for (const [rr, col] of [[128, '#f3ead6'], [104, '#c0392b'], [78, '#f3ead6'], [54, '#2c4a7a'], [28, '#f1c40f']]) { q.fillStyle = col; q.beginPath(); q.arc(128, 128, rr, 0, 6.283); q.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const face = add(new THREE.CylinderGeometry(r, r, 0.12, 28), [await surface('#8a5a32'), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }), await surface('#8a5a32')], r + 0.5); face.rotation.x = Math.PI / 2;
    for (const sx of [-0.6, 0.6]) { const l = add(new THREE.CylinderGeometry(0.05, 0.06, r * 2 + 0.6, 6), await surface('#6b4429'), (r * 2 + 0.6) / 2); l.position.set(sx * r, 0, -0.15); l.rotation.z = sx * 0.25; }
  } else throw new Error('unknown prop type "' + p.type + '"');
  grp.position.set(...(p.pos || [0, 0, 0])); grp.rotation.set(rad(p.rotX || 0), rad(p.rotY || 0), rad(p.rotZ || 0));
  grp.traverse(o => { if (o.isMesh) { if (!o.userData.noInk) { o.castShadow = true; o.receiveShadow = true; o.layers.enable(1); } } });
  grp.userData.prop = p;
  return grp;
}
let gltf;

// ------------------------------------------------------------ lighting moods
const MOOD0 = { sun: { azimuth: 35, elevation: 50, color: '#ffe0b5', intensity: 2.4 }, sky: { top: '#5f86d8', horizon: '#f2b98a' }, fill: { sky: '#8ea2ff', ground: '#6a3b6e', intensity: 1.1 }, exposure: 1 };
function moodParams(m) {
  m = m || {}; const sn = { ...MOOD0.sun, ...(m.sun || {}) }, sk = { ...MOOD0.sky, ...(m.sky || {}) }, fl = { ...MOOD0.fill, ...(m.fill || {}) };
  const P = { az: sn.azimuth, el: sn.elevation, sunI: sn.intensity, fillI: fl.intensity, exposure: m.exposure ?? 1,
    sunC: new THREE.Color(sn.color), top: new THREE.Color(sk.top), hor: new THREE.Color(sk.horizon), fSky: new THREE.Color(fl.sky), fGnd: new THREE.Color(fl.ground) };
  if (m.cutoutTint) P.tint = new THREE.Color(m.cutoutTint);
  else {                                     // flat characters still take the colour of the light they stand in
    const l = P.sunC.clone().multiplyScalar(P.sunI * 0.6).add(P.fSky.clone().multiplyScalar(P.fillI * 0.5)), mx = Math.max(l.r, l.g, l.b, 1e-3);
    l.multiplyScalar(1 / mx); P.tint = new THREE.Color(1, 1, 1).lerp(l, 0.55).multiplyScalar(clamp(0.55 + 0.2 * P.sunI, 0.6, 1));
  }
  return P;
}
function blendMood(a, b, t) {
  const o = {}; for (const k of ['az', 'el', 'sunI', 'fillI', 'exposure']) o[k] = lerp(a[k], b[k], t);
  for (const k of ['sunC', 'top', 'hor', 'fSky', 'fGnd', 'tint']) o[k] = a[k].clone().lerp(b[k], t);
  return o;
}
let lightKeys = [];
function moodAt(t) {
  let cur = lightKeys[0].P;
  for (let i = 1; i < lightKeys.length; i++) { const k = lightKeys[i]; if (t < k.t) break; cur = blendMood(cur, k.P, smoother((t - k.t) / Math.max(1e-3, k.fade))); }
  return cur;
}
function applyMood(P, focus) {
  const el = rad(P.el), az = rad(P.az), dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  sun.color.copy(P.sunC); sun.intensity = P.sunI; sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(dir, 40); sun.target.updateMatrixWorld();
  hemi.color.copy(P.fSky); hemi.groundColor.copy(P.fGnd); hemi.intensity = P.fillI;
  renderer.toneMappingExposure = (S.exposure ?? 1) * P.exposure;
  const pos = skyMesh.geometry.attributes.position, col = skyMesh.geometry.attributes.color, c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { c.copy(P.hor).lerp(P.top, Math.pow(Math.max(0, pos.getY(i) / 400), 0.6)); col.setXYZ(i, c.r, c.g, c.b); }
  col.needsUpdate = true; scene.fog.color.copy(P.hor);
  for (const ch of Object.values(chars)) ch.mesh.material.color.copy(P.tint);
  setRoot.traverse(o => { if (o.userData.tint) o.material.color.copy(P.tint); });
  if (backdrop) backdrop.material.color.copy(P.tint);
}

// ------------------------------------------------------------ ink outline on the 3D set
function makeInk(width, color) {
  const rt = new THREE.WebGLRenderTarget(Math.round(W * SCALE), Math.round(H * SCALE), { depthTexture: new THREE.DepthTexture(), samples: 0 });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tN: { value: rt.texture }, tD: { value: rt.depthTexture }, px: { value: new THREE.Vector2(1 / (W * SCALE), 1 / (H * SCALE)) }, w: { value: width * SCALE }, ink: { value: new THREE.Color(color).convertLinearToSRGB() }, near: { value: 0.1 }, far: { value: 1000 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tN, tD; uniform vec2 px; uniform float w, near, far; uniform vec3 ink; varying vec2 vUv;
      float lin(vec2 uv){ float z = texture2D(tD, uv).r * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      void main(){
        vec2 o = px * max(1.0, w * 0.5);
        vec3 n0 = texture2D(tN, vUv).rgb; float d0 = lin(vUv), e = 0.0;
        vec2 dirs[4]; dirs[0] = vec2(1.0, 0.0); dirs[1] = vec2(0.0, 1.0); dirs[2] = vec2(0.7071, 0.7071); dirs[3] = vec2(0.7071, -0.7071);
        for (int i = 0; i < 4; i++) {
          vec2 a = vUv + dirs[i] * o, b = vUv - dirs[i] * o;
          e = max(e, smoothstep(0.18, 0.34, max(distance(texture2D(tN, a).rgb, n0), distance(texture2D(tN, b).rgb, n0))));
          e = max(e, smoothstep(0.012, 0.03, abs(lin(a) + lin(b) - 2.0 * d0) / d0));
        }
        e *= 1.0 - smoothstep(45.0, 110.0, d0);
        gl_FragColor = vec4(ink, e);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const sc = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; sc.add(quad);
  return { rt, mat, scene: sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), normal: new THREE.MeshNormalMaterial() };
}


// ------------------------------------------------------------ fx: moving bomb, fuse spark, explosion, camera shake, overlays
const propAnims = [];
const fxBalls = {}, fxBooms = [], fxShakes = [], fxFlashes = [], fxArrows = [], fxEyes = [], fxStars = [];
function starTex() { const c = canvasOf(128, 128), q = c.getContext('2d'); q.translate(64, 64); q.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 54, a = i * Math.PI / 5 - Math.PI / 2; q.lineTo(Math.cos(a) * r, Math.sin(a) * r); } q.closePath(); q.fillStyle = '#ffd84a'; q.fill(); q.lineWidth = 9; q.strokeStyle = '#271925'; q.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function glowTex(inner, outer) { const c = canvasOf(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62); gr.addColorStop(0, inner); gr.addColorStop(0.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
async function buildFx(spec) {
  for (const f of (spec._fx || [])) {
    if (f.type === 'ball') {
      const r = f.r || 0.28, grp = new THREE.Group(), body = new THREE.Group(); grp.add(body);
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), await surface('#6b6370')); body.add(m);
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, r * 0.4, 8), await surface('#6b4429')); stub.position.y = r * 1.1; body.add(stub);
      grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.layers.enable(1); } });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,220,1)', 'rgba(255,150,40,0.8)'), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(r * 1.6); sp.visible = false; sp.renderOrder = 20; scene.add(sp);
      setRoot.add(grp); fxBalls[f.id] = { f, r, grp, body, sp, keys: f.keys.slice().sort((a, b) => a.t - b.t) };
    } else if (f.type === 'boom') {
      const s = f.size || 1, grp = new THREE.Group(); grp.position.set(...f.pos); scene.add(grp);
      const fire = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, toneMapped: false, depthWrite: false })); grp.add(fire);
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,235,1)', 'rgba(255,140,40,0.9)'), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); grp.add(core);
      const light = new THREE.PointLight('#ffb35c', 0, 30 * s, 1.5); light.position.y = 0.6 * s; grp.add(light);
      const debris = [], smoke = [], dm = await surface('#2e2a2e'), sm = new THREE.MeshStandardMaterial({ color: '#8a8290', roughness: 1, transparent: true, depthWrite: false });
      const n = f.debris ?? 46;
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.06 * s * (0.6 + hash('d' + i))), dm); const a = hash('a' + i) * 6.283, up = 0.3 + hash('u' + i);
        m.userData.v = new THREE.Vector3(Math.cos(a) * (3 + 5 * hash('v' + i)) * s, (3 + 6 * up) * s, Math.sin(a) * (3 + 5 * hash('w' + i)) * s); m.visible = false; grp.add(m); debris.push(m); }
      for (let i = 0; i < (f.smoke ?? 14); i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), sm.clone()); const a = hash('s' + i) * 6.283;
        m.userData.o = new THREE.Vector3(Math.cos(a) * 0.9 * s * hash('r' + i), 0.3 * s + hash('h' + i) * 0.8 * s, Math.sin(a) * 0.9 * s * hash('q' + i)); m.userData.k = 0.6 + hash('k' + i); m.visible = false; grp.add(m); smoke.push(m); }
      if (f.smokeColor) smoke.forEach(m => m.material.color.set(f.smokeColor));
      if (f.debrisColor) { const dmc = await surface(f.debrisColor); debris.forEach(m => { m.material = dmc; }); }
      fxBooms.push({ f, s, grp, fire, core, light, debris, smoke });
      if (f.flash !== false) fxFlashes.push({ t: f.t, a: f.flashA ?? (s > 0.6 ? 0.85 : 0.35) });
      if (f.shake !== false) fxShakes.push({ t: f.t, dur: f.shakeDur ?? 0.9, amp: f.shakeAmp ?? 0.12 * s });
    } else if (f.type === 'shake') fxShakes.push({ t: f.t, dur: f.dur ?? 0.6, amp: f.amp ?? 0.08 });
    else if (f.type === 'arrows') {               // a volley: n arrows from an area to a target, each on its own arc
      const n = f.n || 6, shaft = await surface('#8a5a32'), tip = await surface('#cfd5db'), fl = await surface(f.fletch || '#c0392b');
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
        const L = f.len || 1.0, sh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, L, 6), shaft); sh.rotation.x = Math.PI / 2; body.add(sh);
        const tp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), tip); tp.rotation.x = Math.PI / 2; tp.position.z = L / 2 + 0.06; body.add(tp);
        for (const a of [0, Math.PI / 2]) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.2), fl); v.rotation.z = a; v.position.z = -L / 2 + 0.1; body.add(v); }
        body.scale.setScalar(f.scale || 1.6);
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.enable(1); } }); g.visible = false; scene.add(g);
        const sp = f.spread || [1.5, 1, 1.5], j = (k) => (hash('ar' + k + i + f.t) - 0.5) * 2;
        const from = new THREE.Vector3(...f.from).add(new THREE.Vector3(j('x') * sp[0], j('y') * sp[1] * 0.5, j('z') * sp[2]));
        const to = new THREE.Vector3(...f.to).add(new THREE.Vector3(j('tx') * (f.hitSpread || 0.6), j('ty') * (f.hitSpread || 0.6) * 0.5, j('tz') * (f.hitSpread || 0.6)));
        fxArrows.push({ g, from, to, t0: f.t + i * (f.stagger ?? 0.06), dur: f.dur || 0.55, arc: f.arc ?? 1.2, stick: f.stick ?? 0 });
      }
    } else if (f.type === 'eyes') {               // two glowing eyes in the dark
      const mk = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,200,1)', f.color || 'rgba(255,200,40,0.9)'), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); s.renderOrder = 30; s.visible = false; scene.add(s); return s; };
      fxEyes.push({ f, a: mk(), b: mk() });
    } else if (f.type === 'stars') {              // cartoon dizzy stars circling a character's head
      const tx = starTex(), list = [];
      for (let i = 0; i < (f.n || 5); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); s.renderOrder = 31; s.visible = false; scene.add(s); list.push(s); }
      fxStars.push({ f, list });
    }
  }
}
function ballState(B, t) {
  const K = B.keys; let p = new THREE.Vector3(...K[0].pos), dist = 0, vis = t >= (B.f.t0 ?? -1e9) && t < (B.f.t1 ?? 1e9);
  for (let i = 0; i < K.length; i++) {
    const a = K[i], b = K[i + 1], pa = new THREE.Vector3(...a.pos);
    if (!b || t < a.t) { if (t < a.t && i === 0) p = pa; else if (!b) { p = pa; dist += 0; } break; }
    const pb = new THREE.Vector3(...b.pos), seg = pa.distanceTo(pb);
    if (t >= b.t) { dist += b.arc ? 0 : seg; continue; }
    let u = (t - a.t) / Math.max(1e-3, b.t - a.t); const e = b.ease === 'out' ? 1 - (1 - u) * (1 - u) : b.ease === 'inout' ? smoothstep(0, 1, u) : u;
    p = pa.clone().lerp(pb, b.arc ? u : e); if (b.arc) p.y += 4 * b.arc * u * (1 - u); dist += b.arc ? 0 : seg * e; break;
  }
  return { p, dist, vis };
}
function propAt(P, t) {                       // keys start at t and ease over `over` s: pos offset, rot [x,y,z] deg, scale
  let prev = { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 };
  for (const k of P.keys) {
    const cur = { pos: k.pos ?? prev.pos, rot: k.rot ?? prev.rot, scale: k.scale ?? prev.scale }, ov = k.over ?? 0.3;
    if (t < k.t) break;
    if (t < k.t + ov) { const u = (t - k.t) / ov, e = k.ease === 'linear' ? u : k.ease === 'in' ? u * u : k.ease === 'out' ? 1 - (1 - u) * (1 - u) : smoothstep(0, 1, u);
      return { pos: prev.pos.map((v, i) => lerp(v, cur.pos[i], e)), rot: prev.rot.map((v, i) => lerp(v, cur.rot[i], e)), sc: lerp(prev.scale, cur.scale, e) }; }
    prev = cur;
  }
  return { pos: prev.pos, rot: prev.rot, sc: prev.scale };
}
function updateFx(t) {
  for (const P of propAnims) {
    const vis = t >= (P.p.t0 ?? -1e9) && t < (P.p.t1 ?? 1e9); P.g.visible = vis; if (!vis) continue;
    const a = propAt(P, t); P.g.position.set(P.base.x + a.pos[0], P.base.y + a.pos[1], P.base.z + a.pos[2]);
    P.g.rotation.set(P.rot0[0] + rad(a.rot[0]), P.rot0[1] + rad(a.rot[1]), P.rot0[2] + rad(a.rot[2]) + (P.p.spin ? t * P.p.spin : 0)); P.g.scale.setScalar(a.sc);
  }
  setRoot.traverse(o => { if (o.userData.flame) { const f = 1 + 0.12 * Math.sin(t * 23 + o.id) + 0.08 * Math.sin(t * 41 + o.id * 3); o.scale.set(0.9 * f, 1.2 * (2 - f), 1); } });
  for (const B of Object.values(fxBalls)) {
    const st = ballState(B, t); B.grp.visible = st.vis; B.grp.position.copy(st.p).add(new THREE.Vector3(0, B.r, 0));
    B.body.rotation.z = -st.dist / B.r; B.body.rotation.x = t * (B.f.spin || 0);
    const spark = st.vis && t >= (B.f.sparkFrom ?? 1e9) && t < (B.f.sparkTo ?? B.f.t1 ?? 1e9);
    B.sp.visible = spark; if (spark) { const tip = new THREE.Vector3(0, B.r * 1.35, 0); B.body.localToWorld(tip); B.sp.position.copy(tip); B.sp.scale.setScalar(B.r * (1.3 + 0.5 * Math.abs(Math.sin(t * 37)) + 0.3 * Math.sin(t * 13))); }
  }
  for (const X of fxBooms) {
    const u = t - X.f.t, s = X.s, on = u >= 0 && u < 4;
    X.grp.visible = on; if (!on) { X.light.intensity = 0; continue; }
    const fu = clamp(u / 0.16, 0, 1), fade = 1 - smoothstep(0.12, 0.7, u);
    if (X.f.fire === false) { X.fire.visible = false; X.core.visible = false; X.light.intensity = 0; }
    else {
    X.fire.scale.setScalar(Math.max(0.01, (0.3 + 1.9 * fu) * s)); X.fire.position.y = 0.6 * s; X.fire.material.opacity = fade; X.fire.material.color.set(u < 0.08 ? '#fff6d8' : '#ffb347'); X.fire.visible = fade > 0.01;
    X.core.scale.setScalar((2 + 5 * fu) * s * fade + 0.01); X.core.position.y = 0.6 * s; X.core.visible = fade > 0.01;
    X.light.intensity = 60 * s * fade; }
    for (const d of X.debris) { const tt = Math.min(u, 1.4); d.visible = u < 1.4; d.position.set(d.userData.v.x * tt, Math.max(0.05, 0.6 * s + d.userData.v.y * tt - 9.8 * tt * tt / 2), d.userData.v.z * tt); d.rotation.set(u * 9, u * 7, 0); }
    const life = X.f.life || 4;
    for (const m of X.smoke) { const k = m.userData.k, g = smoothstep(0.05, life * 0.7, u); m.visible = u > 0.06; m.position.copy(m.userData.o).add(new THREE.Vector3(0, g * 1.8 * s * k, 0)); m.scale.setScalar((0.3 + 0.85 * g) * s * k); m.material.opacity = (X.f.smokeA ?? 0.85) * (1 - smoothstep(life * 0.3, life, u)); }
  }
  for (const A of fxArrows) {
    const u = (t - A.t0) / A.dur, on = u >= 0 && (u < 1 || (A.stick && t < A.t0 + A.dur + A.stick));
    A.g.visible = on; if (!on) continue;
    const uu = Math.min(u, 1), pos = A.from.clone().lerp(A.to, uu); pos.y += 4 * A.arc * uu * (1 - uu);
    const u2 = Math.min(uu + 0.02, 1), nxt = A.from.clone().lerp(A.to, u2); nxt.y += 4 * A.arc * u2 * (1 - u2);
    A.g.position.copy(pos); if (uu < 1) A.g.lookAt(nxt);
  }
  for (const E of fxEyes) {
    const f = E.f, on = t >= f.t0 && t < f.t1; E.a.visible = E.b.visible = on; if (!on) continue;
    const gap = f.gap || 0.35, sz = (f.size || 0.32) * Math.min(1, (t - f.t0) / 0.15), bl = f.blink && ((t - f.t0) % 1.7) > 1.55 ? 0.15 : 1;
    const p = new THREE.Vector3(...f.pos); if (f.move) p.add(new THREE.Vector3(...f.move).multiplyScalar(clamp((t - f.t0) / (f.t1 - f.t0), 0, 1)));
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    E.a.position.copy(p).addScaledVector(right, -gap / 2); E.b.position.copy(p).addScaledVector(right, gap / 2);
    for (const s of [E.a, E.b]) s.scale.set(sz * 1.4, sz * bl, 1);
  }
  for (const S2 of fxStars) {
    const f = S2.f, on = t >= f.t0 && t < f.t1; S2.list.forEach(s => { s.visible = on; }); if (!on) continue;
    const ch = chars[f.who], c = ch ? ch.headAt(t).add(new THREE.Vector3(0, (f.up ?? 0.45) * ch.headD, 0)) : new THREE.Vector3(...f.pos), R = f.r || (ch ? ch.headD * 0.7 : 0.5);
    S2.list.forEach((s, i) => { const a = t * 4 + i * 6.283 / S2.list.length; s.position.set(c.x + Math.cos(a) * R, c.y + Math.sin(a * 2) * R * 0.12, c.z + Math.sin(a) * R * 0.5); s.scale.setScalar((f.size || 0.22) * (0.85 + 0.15 * Math.sin(t * 9 + i))); });
  }
}
function shakeOffset(t) { let a = 0; for (const k of fxShakes) { const u = t - k.t; if (u >= 0 && u < k.dur) a += k.amp * (1 - u / k.dur); } return a ? new THREE.Vector3(Math.sin(t * 91) * a, Math.sin(t * 77 + 1) * a, Math.sin(t * 63 + 2) * a * 0.5) : null; }
function drawBook(o, t) {                      // an open record book; pages flip at o.flips (seconds from t0); the last spread is blank with a big '?'
  const u = t - o.t0, a = Math.min(1, u / 0.25, (o.t1 - t) / 0.25), cx = W / 2, cy = o.y || 820, bw = 920, bh = 620;
  octx.save(); octx.globalAlpha = a; octx.lineJoin = 'round';
  octx.fillStyle = '#5a2f24'; octx.strokeStyle = LINE; octx.lineWidth = 10; octx.beginPath(); octx.roundRect(cx - bw / 2 - 26, cy - bh / 2 - 22, bw + 52, bh + 44, 24); octx.fill(); octx.stroke();
  const flips = o.flips || [0.5, 1.0, 1.5], done = flips.filter(f => u >= f + 0.35).length, last = done >= flips.length;
  const page = (x0, k, blank) => { octx.fillStyle = '#f4ead2'; octx.strokeStyle = LINE; octx.lineWidth = 7; octx.beginPath(); octx.rect(x0, cy - bh / 2, bw / 2, bh); octx.fill(); octx.stroke();
    if (blank) return; octx.strokeStyle = '#3a2a30'; octx.lineWidth = 9; for (let c = 0; c < 6; c++) { const x = x0 + bw / 2 - 60 - c * 70; let y = cy - bh / 2 + 50; while (y < cy + bh / 2 - 60) { const l = 30 + 60 * hash('bk' + k + c + y); octx.beginPath(); octx.moveTo(x, y); octx.lineTo(x, Math.min(y + l, cy + bh / 2 - 50)); octx.stroke(); y += l + 26; } } };
  page(cx - bw / 2, done * 2, last); page(cx, done * 2 + 1, last);
  for (const f of flips) { const v = (u - f) / 0.35; if (v > 0 && v < 1) { const wv = bw / 2 * Math.cos(v * Math.PI); octx.fillStyle = '#fbf3df'; octx.strokeStyle = LINE; octx.lineWidth = 7; octx.beginPath(); octx.rect(cx + Math.min(0, wv), cy - bh / 2 - 10 * Math.sin(v * Math.PI), Math.abs(wv), bh); octx.fill(); octx.stroke(); } }
  if (last) { const q = Math.min(1, (u - flips[flips.length - 1] - 0.35) / 0.2); octx.font = `800 ${Math.round(260 * (0.6 + 0.4 * q))}px ShortCaption, sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.lineWidth = 26; octx.strokeStyle = LINE; octx.strokeText('?', cx, cy); octx.fillStyle = '#ff7b5c'; octx.fillText('?', cx, cy); }
  octx.restore();
}
function drawOverlays(t) {
  let fl = 0; for (const f of fxFlashes) { const u = t - f.t; if (u >= 0 && u < 0.35) fl = Math.max(fl, f.a * (1 - u / 0.35)); }
  octx.save(); octx.scale(SCALE, SCALE);
  if (fl > 0) { octx.fillStyle = `rgba(255,246,220,${fl})`; octx.fillRect(0, 0, W, H); }
  for (const o of (S._overlays || [])) { if (t < o.t0 || t >= o.t1) continue;
    if (o.type === 'lines') {                     // manga speed lines from the frame edge toward a centre
      const a = Math.min(1, (t - o.t0) / 0.08, (o.t1 - t) / 0.15), cx = (o.cx ?? 0.5) * W, cy = (o.cy ?? 0.5) * H, n = o.n || 70, R = Math.hypot(W, H);
      octx.fillStyle = o.color || 'rgba(255,255,255,0.75)'; octx.globalAlpha = a;
      for (let i = 0; i < n; i++) { const ang = i / n * 6.283 + hash('ln' + i + Math.floor(t * 12)) * 0.08, r0 = R * (o.inner ?? 0.3) * (0.8 + 0.5 * hash('lr' + i + Math.floor(t * 12))), wd = 0.012 + 0.012 * hash('lw' + i);
        octx.beginPath(); octx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); octx.lineTo(cx + Math.cos(ang - wd) * R, cy + Math.sin(ang - wd) * R); octx.lineTo(cx + Math.cos(ang + wd) * R, cy + Math.sin(ang + wd) * R); octx.closePath(); octx.fill(); }
      octx.globalAlpha = 1; continue;
    }
    if (o.type === 'vignette') { const a = Math.min(1, (t - o.t0) / 0.3, (o.t1 - t) / 0.3), gr = octx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75); gr.addColorStop(0, 'rgba(10,5,20,0)'); gr.addColorStop(1, `rgba(10,5,20,${(o.a ?? 0.7) * a})`); octx.fillStyle = gr; octx.fillRect(0, 0, W, H); continue; }
    if (o.type === 'book') { drawBook(o, t); continue; }
    const a = Math.min(1, (t - o.t0) / 0.12, (o.t1 - t) / 0.2), px = o.size || 64, pop = o.pop === false ? 1 : 1 + 0.35 * Math.max(0, 1 - (t - o.t0) / 0.18); octx.globalAlpha = a;
    octx.save(); octx.translate((o.x ?? 0.5) * W, o.y || 260); octx.rotate(rad(o.rot || 0)); octx.scale(pop, pop);
    octx.font = `800 ${px}px ShortCaption, sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.lineJoin = 'round';
    octx.strokeStyle = LINE; octx.lineWidth = px * 0.22; octx.strokeText(o.text, 0, 0); octx.fillStyle = o.color || '#ffd75e'; octx.fillText(o.text, 0, 0); octx.restore(); octx.globalAlpha = 1; }
  octx.restore();
}

// ------------------------------------------------------------ setup
window.setup = async (spec) => {
  S = spec; FPS = spec.fps || 30; SCALE = spec._scale || 1;
  const rw = Math.round(W * SCALE), rh = Math.round(H * SCALE);
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1); renderer.setSize(rw, rh);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  out = canvasOf(rw, rh); octx = out.getContext('2d'); document.body.appendChild(out);
  gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
  const draco = new DRACOLoader(); draco.setDecoderPath('./node_modules/three/examples/jsm/libs/draco/gltf/'); gltf.setDRACOLoader(draco);
  if (spec.font) { try { const ff = new FontFace('ShortCaption', `url(${projectUrl(spec.font)})`); await ff.load(); document.fonts.add(ff); } catch { /* fall back to system heavy sans */ } }

  scene = new THREE.Scene(); setRoot = new THREE.Group(); scene.add(setRoot);
  const skyGeo = new THREE.SphereGeometry(400, 32, 16);
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  skyMesh = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); skyMesh.renderOrder = -10; setRoot.add(skyMesh);
  scene.fog = new THREE.Fog('#f2b98a', 40, 160);
  sun = new THREE.DirectionalLight('#ffe0b5', 2.4); sun.castShadow = true;
  const sm = spec.shadowMap || (SCALE < 1 ? 2048 : 4096); sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  const sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 120;
  scene.add(sun); scene.add(sun.target);
  hemi = new THREE.HemisphereLight('#8ea2ff', '#6a3b6e', 1.1); scene.add(hemi);

  const gr = spec.ground || {};
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gr.size || 400, gr.size || 400), await surface(gr.color || '#c98a55', gr.texture, gr.repeat || [60, 60]));
  if (gr.tint) ground.material.color.set(gr.tint);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.layers.enable(1); setRoot.add(ground);
  const scat = [];
  for (const sc of (spec.scatter || [])) { const [x0, z0, x1, z1] = sc.area;
    for (let i = 0; i < (sc.n || 20); i++) { const u = hash((sc.seed || 's') + 'x' + i), v = hash((sc.seed || 's') + 'z' + i), k = hash((sc.seed || 's') + 'k' + i);
      const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v;
      if ((sc.avoid || []).some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3])) continue;
      scat.push({ type: sc.type, pos: [x, 0, z], scale: (sc.scale || 0.5) * (0.6 + 0.8 * k), color: sc.color }); } }
  for (const p of [...(spec.props || []), ...scat]) { const g = await makeProp(p); setRoot.add(g); if (p.anim || p.t0 !== undefined || p.t1 !== undefined || p.spin) propAnims.push({ g, p, base: g.position.clone(), rot0: [rad(p.rotX || 0), rad(p.rotY || 0), rad(p.rotZ || 0)], keys: (p.anim || []).slice().sort((a, b) => a.t - b.t) }); }
  await buildFx(spec);

  if (spec.backdrop && spec.backdrop.image) {                // flat painting far behind the set, blurred, wrapped around the world
    const b = spec.backdrop, img = await loadImage(b.image), bw = 2048, bh = Math.round(2048 * img.height / img.width);
    const cv = canvasOf(bw, bh), g = cv.getContext('2d'); g.filter = `blur(${b.blur ?? 5}px)`; g.drawImage(img, 0, 0, bw, bh); g.filter = 'none';
    g.globalCompositeOperation = 'destination-out'; const fade = g.createLinearGradient(0, 0, 0, bh * 0.22); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = fade; g.fillRect(0, 0, bw, bh * 0.22);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(b.repeat || 4, 1);
    const R = b.distance || 170, hgt = b.height || (2 * Math.PI * R / (b.repeat || 4)) * (img.height / img.width);
    backdrop = new THREE.Mesh(new THREE.CylinderGeometry(R, R, hgt, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
    backdrop.userData.y = (b.y ?? -hgt * 0.03) + hgt / 2; backdrop.renderOrder = -5; setRoot.add(backdrop);
  }

  // characters and their actions (times already absolute)
  const acts = {}; for (const a of (spec._actions || [])) (acts[a.who] = acts[a.who] || []).push(a);
  for (const c of (spec.characters || [])) { const ch = makeCharacter(c, await loadRig(c), acts[c.id] || []); chars[c.id] = ch; scene.add(ch.mesh); setRoot.add(ch.blob); }

  // lighting keyframes
  const moods = spec.moods || { default: { sun: spec.sun, sky: spec.sky, fill: spec.fill, exposure: 1 } }, first = Object.keys(moods)[0];
  const lk = (spec._lighting && spec._lighting.length) ? spec._lighting : [{ t: 0, mood: first }];
  lightKeys = lk.map(k => { if (!moods[k.mood]) throw new Error('unknown mood "' + k.mood + '"'); return { t: k.t, fade: k.fade ?? 0.8, P: moodParams(moods[k.mood]) }; });

  camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 1000);
  const ink = spec.ink || {}; if ((ink.set ?? 4) > 0) inkPass = makeInk(ink.set ?? 4, ink.color || LINE);

  for (const s of spec._shots) {
    const n = Math.max(2, Math.round(s.dur * FPS)), yaw = rad(s.yaw || 0), pitch = rad(s.pitch ?? 6);
    if (!s.anchor && !chars[s.target]) throw new Error('shot target "' + s.target + '" is not a character id (or give "anchor")');
    shots.push({ followHold: s.followHold, start: s.start, dur: s.dur, n, T: driftTable(n), pan: s.pan || [0, 0], zoom: s.zoom ?? 6, fov: s.fov || 40, glide: s.glide || 'lens',
      out: s.out === 'whip' ? 'glide' : (s.out || 'glide'), outDur: s.outDur, target: s.target, anchor: s.anchor ? new THREE.Vector3(...s.anchor) : null, follow: s.follow || null,
      headWidth: s.headWidth || 0.20, distance: s.distance, ox: s.frameX ?? 0, oy: s.frameY ?? 0.12,
      dir: new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) });
  }
  window.totalFrames = spec._frames;
  return { frames: spec._frames, shots: shots.map(s => ({ start: s.start, dur: s.dur })) };
};

// ------------------------------------------------------------ camera
const tmpCam = new THREE.PerspectiveCamera();
function shotPose(k, t) {                                       // camera of shot k at absolute time t
  const s = shots[k], p = driftAt(s, t - s.start), ch = chars[s.target];
  const anchor = s.follow && fxBalls[s.follow] ? ballState(fxBalls[s.follow], s.followHold ? Math.min(t, s.start + s.followHold) : t).p.add(new THREE.Vector3(0, fxBalls[s.follow].r, 0)) : s.anchor ? s.anchor.clone() : ch.headAt(t);
  const t0 = Math.tan(rad(s.fov) / 2);
  const d0 = s.distance || (ch ? ch.headD / (s.headWidth * 2 * t0 * (W / H)) : 6);
  const fwd = s.dir.clone().negate(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd).normalize();
  let fov = s.fov;
  if (s.glide === 'dolly') {
    const d = d0 / p.scale, wpp = 2 * d * t0 / H;
    const look = anchor.clone().addScaledVector(right, -p.dx * wpp - s.ox * W * wpp).addScaledVector(up, p.dy * wpp - s.oy * H * wpp);
    tmpCam.position.copy(look).addScaledVector(s.dir, d); tmpCam.lookAt(look);
  } else {
    const tz = t0 / p.scale, wpp0 = 2 * d0 * t0 / H; fov = 2 * Math.atan(tz) * 180 / Math.PI;
    const look = anchor.clone().addScaledVector(right, -s.ox * W * wpp0).addScaledVector(up, -s.oy * H * wpp0);
    tmpCam.position.copy(look).addScaledVector(s.dir, d0); tmpCam.lookAt(look);
    const pxAng = 2 * tz / H; tmpCam.rotateY(Math.atan(p.dx * pxAng)); tmpCam.rotateX(Math.atan(p.dy * pxAng));
  }
  return { pos: tmpCam.position.clone(), quat: tmpCam.quaternion.clone(), fov, anchor };
}
const shotIndex = (t) => { let k = 0; for (let i = 0; i < shots.length; i++) if (t >= shots[i].start - 1e-6) k = i; return k; };
const handover = (k) => {                                      // transition from shot k to k+1
  const a = shots[k], b = shots[k + 1]; if (!b || a.out === 'cut') return null;
  const want = a.outDur ?? (a.out === 'dissolve' ? DISSOLVE_S : GLIDE_S);
  return { kind: a.out, at: b.start, dur: Math.min(want, 0.9 * a.dur, 0.9 * b.dur) };
};
function cameraPlan(t) {                                        // -> one pose, or two poses with a mix
  const k = shotIndex(t), hin = k > 0 ? handover(k - 1) : null, hout = handover(k);
  if (hin && t < hin.at + hin.dur / 2) return { a: shotPose(k - 1, t), b: shotPose(k, t), mix: (t - (hin.at - hin.dur / 2)) / hin.dur, kind: hin.kind };
  if (hout && t > hout.at - hout.dur / 2) return { a: shotPose(k, t), b: shotPose(k + 1, t), mix: (t - (hout.at - hout.dur / 2)) / hout.dur, kind: hout.kind };
  return { a: shotPose(k, t), mix: 0, kind: 'none' };
}
function setCamera(p) { camera.position.copy(p.pos); { const sk = shakeOffset(curT); if (sk) camera.position.add(sk); } camera.quaternion.copy(p.quat); camera.fov = p.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }

// ------------------------------------------------------------ drawing one frame
function drawScene() {
  for (const ch of Object.values(chars)) ch.mesh.rotation.y = Math.atan2(camera.position.x - ch.mesh.position.x, camera.position.z - ch.mesh.position.z);
  skyMesh.position.copy(camera.position);
  if (backdrop) backdrop.position.set(camera.position.x, backdrop.userData.y, camera.position.z);
  const cut = Object.values(chars).map(c => c.mesh);
  if (inkPass) {                                               // normals + depth of the set only
    inkPass.mat.uniforms.near.value = camera.near; inkPass.mat.uniforms.far.value = camera.far;
    camera.layers.set(1); scene.overrideMaterial = inkPass.normal; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(inkPass.rt); renderer.setClearColor(0x8080ff, 1); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); scene.overrideMaterial = null; camera.layers.set(0);
  }
  // the set, with the characters present only as shadow casters
  cut.forEach(m => { m.material.colorWrite = false; m.material.alphaTest = 0.5; });
  renderer.shadowMap.autoUpdate = true; renderer.shadowMap.needsUpdate = true; renderer.autoClear = true; renderer.render(scene, camera);
  renderer.autoClear = false;
  if (inkPass) renderer.render(inkPass.scene, inkPass.cam);
  // the characters on top, depth-tested against the set, with soft edges
  cut.forEach(m => { m.material.colorWrite = true; m.material.alphaTest = 0.02; }); setRoot.visible = false; renderer.shadowMap.autoUpdate = false;
  renderer.render(scene, camera); setRoot.visible = true; renderer.autoClear = true;
}
function drawCaption(t) {
  const caps = S._captions || []; let text = null;
  for (const c of caps) { if (t >= c.t0 && t < c.t1) { text = c.text; break; } }
  if (!text) return;
  octx.save(); octx.scale(SCALE, SCALE);
  octx.font = `800 ${CAPTION_PX}px ShortCaption, "Montserrat ExtraBold", Montserrat, "Arial Black", "Helvetica Neue", "DejaVu Sans", sans-serif`;
  octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.lineJoin = 'round';
  octx.strokeStyle = LINE; octx.lineWidth = 16; octx.strokeText(text, W / 2, CAPTION_Y);
  octx.fillStyle = '#ffffff'; octx.fillText(text, W / 2, CAPTION_Y);
  octx.restore();
}
function compose(i, withCaption = true) {
  const t = i / FPS, plan = cameraPlan(t); curT = t;
  for (const ch of Object.values(chars)) ch.draw(t);
  updateFx(t);
  const mix = smoother(plan.mix), focusOf = (p) => p.anchor;
  if (plan.kind === 'dissolve') {
    applyMood(moodAt(t), focusOf(plan.a)); setCamera(plan.a); drawScene(); octx.globalAlpha = 1; octx.drawImage(renderer.domElement, 0, 0);
    applyMood(moodAt(t), focusOf(plan.b)); setCamera(plan.b); drawScene(); octx.globalAlpha = clamp(plan.mix, 0, 1); octx.drawImage(renderer.domElement, 0, 0); octx.globalAlpha = 1;
  } else {
    const p = plan.kind === 'glide' ? { pos: plan.a.pos.clone().lerp(plan.b.pos, mix), quat: plan.a.quat.clone().slerp(plan.b.quat, mix), fov: lerp(plan.a.fov, plan.b.fov, mix), anchor: plan.a.anchor.clone().lerp(plan.b.anchor, mix) } : plan.a;
    applyMood(moodAt(t), p.anchor); setCamera(p); drawScene(); octx.drawImage(renderer.domElement, 0, 0);
  }
  drawOverlays(t);
  if (withCaption) drawCaption(t);
  return plan;
}
window.renderFrame = (i) => { compose(i); return out.toDataURL('image/png'); };

// ------------------------------------------------------------ stills + sanity checks
window.probeFrame = (i, quality = 0.9) => {
  const t = i / FPS, plan = compose(i), k = shotIndex(t), s = shots[k], flags = [];
  const cp = camera.position, boxes = [];
  setRoot.children.forEach(o => { if (o.userData.prop && o.userData.prop.type !== 'plane') boxes.push({ p: o.userData.prop, box: new THREE.Box3().setFromObject(o) }); });
  const inside = boxes.filter(b => b.box.clone().expandByScalar(0.12).containsPoint(cp)).map(b => b.p.type + '@' + (b.p.pos || [0, 0, 0]).join(','));
  if (inside.length) flags.push('CAMERA_INSIDE_PROP');
  if (cp.y < 0.05) flags.push('CAMERA_UNDER_GROUND');
  let head = null;
  if (chars[s.target]) {
    const hw = chars[s.target].headAt(t), ndc = hw.clone().project(camera);
    const onScreen = Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z < 1;
    const ray = new THREE.Raycaster(cp.clone(), hw.clone().sub(cp).normalize(), 0.05, cp.distanceTo(hw) - 0.05); ray.layers.set(1);
    const hit = ray.intersectObjects(setRoot.children, true).find(h => h.object !== skyMesh && h.object !== backdrop);
    if (plan.kind === 'none') { if (!onScreen) flags.push('TARGET_OFF_SCREEN'); else if (hit) flags.push('TARGET_HIDDEN_BEHIND_SET'); }
    head = { x: +(ndc.x * 0.5 + 0.5).toFixed(3), y: +(0.5 - ndc.y * 0.5).toFixed(3), onScreen };
  }
  // picture statistics on a small copy
  const sw = 54, sh = 96, sc = canvasOf(sw, sh), sg = sc.getContext('2d', { willReadFrequently: true }); sg.drawImage(out, 0, 0, sw, sh);
  const d = sg.getImageData(0, 0, sw, sh).data, n = sw * sh, bins = new Map(); let sum = 0, sum2 = 0, black = 0;
  for (let j = 0; j < d.length; j += 4) { const l = 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]; sum += l; sum2 += l * l; if (d[j] < 10 && d[j + 1] < 10 && d[j + 2] < 10) black++; const key = (d[j] >> 4) << 8 | (d[j + 1] >> 4) << 4 | (d[j + 2] >> 4); bins.set(key, (bins.get(key) || 0) + 1); }
  const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean)), dominant = Math.max(...bins.values()) / n;
  if (std < 10 || dominant > 0.85) flags.push('FLAT_FRAME');
  if (mean < 50) flags.push('TOO_DARK'); if (mean > 215) flags.push('TOO_BRIGHT');
  if (black / n > 0.03) flags.push('PURE_BLACK');
  return { frame: i, t: +t.toFixed(3), shot: k, flags, inside, head, luma: +mean.toFixed(1), contrast: +std.toFixed(1), dominant: +dominant.toFixed(2), image: out.toDataURL('image/jpeg', quality) };
};
window.makeSheet = async (cells, cols = 6) => {                 // cells: [{ image, label, bad }]
  const cw = 270, chh = 480, pad = 6, rows = Math.ceil(cells.length / cols);
  const cv = canvasOf(cols * (cw + pad) + pad, rows * (chh + 34 + pad) + pad), g = cv.getContext('2d');
  g.fillStyle = '#1b1820'; g.fillRect(0, 0, cv.width, cv.height); g.font = '600 16px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle';
  for (let j = 0; j < cells.length; j++) {
    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = cells[j].image; });
    const x = pad + (j % cols) * (cw + pad), y = pad + Math.floor(j / cols) * (chh + 34 + pad);
    g.drawImage(im, x, y, cw, chh);
    if (cells[j].bad) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, cw - 6, chh - 6); }
    g.fillStyle = cells[j].bad ? '#ff8080' : '#e8e4ee'; g.fillText(cells[j].label, x + 4, y + chh + 17, cw - 8);
  }
  return cv.toDataURL('image/jpeg', 0.88);
};
window.ready = true;
