// 서초 CEO20 골프 챌린지 — 롱기스트 · 니어리스트 · 최장 퍼트 (three.js, golf/ 게임 복제본)
import * as THREE from 'three';
import { Sky } from '../../golf/lib/Sky.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ 데이터 */
const CLUBS = [
  { id: 'D',  name: '드라이버',  len: 1.12, hs: 1.00, smash: 1.48, launch: 12,  spin: 2700, tee: true },
  { id: '3W', name: '3번 우드',  len: 1.07, hs: 0.95, smash: 1.44, launch: 13.5, spin: 3600 },
  { id: '5I', name: '5번 아이언', len: 0.98, hs: 0.90, smash: 1.37, launch: 15,  spin: 5000 },
  { id: '7I', name: '7번 아이언', len: 0.95, hs: 0.87, smash: 1.33, launch: 18,  spin: 6500 },
  { id: '9I', name: '9번 아이언', len: 0.92, hs: 0.83, smash: 1.28, launch: 23,  spin: 8000 },
  { id: 'PW', name: '피칭 웨지', len: 0.90, hs: 0.80, smash: 1.24, launch: 27,  spin: 9000 },
  { id: 'SW', name: '샌드 웨지', len: 0.89, hs: 0.76, smash: 1.18, launch: 31,  spin: 10000 },
];
const PUTTER = { id: 'PT', name: '퍼터', len: 0.88, hs: 0, smash: 0, launch: 0, spin: 0, putter: true };
const SWINGS = [
  { id: 'full',    name: '풀 스윙', pow: 1.00, err: 1.0, tilt: 0,  dir: 0,    launch: 0,  spin: 1.0 },
  { id: 'control', name: '컨트롤',  pow: 0.88, err: 0.6, tilt: 0,  dir: 0,    launch: -1, spin: 0.92 },
  { id: 'draw',    name: '드로우',  pow: 1.00, err: 1.0, tilt: -8, dir: 2.2,  launch: -1, spin: 0.9 },
  { id: 'fade',    name: '페이드',  pow: 0.97, err: 0.9, tilt: 8,  dir: -2.2, launch: 1,  spin: 1.1 },
];
const DEFAULT_PLAYERS = [
  { name: '김현우', g: 'm', type: '장타형', hs: 47, acc: 0.13, h: 1.80, look: { shirt: '#f2f1ec', pants: '#2a303c', skin: '#d9a982', hair: '#17130f', cap: '#18284a', shoe: '#f4f4f4' } },
  { name: '이준호', g: 'm', type: '정확형', hs: 42, acc: 0.24, h: 1.74, look: { shirt: '#1d2c4d', pants: '#c9b99a', skin: '#cf9e78', hair: '#1a1612', cap: '#f0eee8', shoe: '#3a2a1e' } },
  { name: '박성민', g: 'm', type: '균형형', hs: 44, acc: 0.18, h: 1.77, look: { shirt: '#8fa9c4', pants: '#3d3f44', skin: '#d4a47e', hair: '#221b15', cap: null,     shoe: '#f4f4f4' } },
  { name: '최지은', g: 'f', type: '장타형', hs: 48, acc: 0.14, h: 1.68, look: { shirt: '#f4f2ee', pants: '#1c2a48', skin: '#e3b997', hair: '#2a1e16', cap: '#1c2a48', shoe: '#f4f4f4', skirt: true } },
  { name: '정수아', g: 'f', type: '정확형', hs: 43, acc: 0.26, h: 1.62, look: { shirt: '#c98f97', pants: '#f2f0ea', skin: '#e6bf9f', hair: '#1d1612', cap: null,     shoe: '#f4f4f4', skirt: true } },
  { name: '한예린', g: 'f', type: '균형형', hs: 45, acc: 0.19, h: 1.65, look: { shirt: '#2f4a3a', pants: '#e9e4d8', skin: '#e0b592', hair: '#3a2a1f', cap: '#f0eee8', shoe: '#f4f4f4' } },
];
const MARK_COLORS = ['#b8975a', '#c0392b', '#2e6fb5', '#e3e1da', '#7a4fa3', '#1f8a70'];

const names = DEFAULT_PLAYERS.map(p => p.name);
const MATCH = null;
let meName = '';
try { meName = localStorage.getItem('ceo20-golf-me') || ''; } catch (e) {}
const PLAYERS = DEFAULT_PLAYERS.map((p, i) => ({ ...p, id: i, get name() { return names[i]; } }));

/* ------------------------------------------------------------------ 물리 */
const G = 9.81, RHO = 1.2, BR = 0.02135, AREA = Math.PI * BR * BR, MASS = 0.0459;
const SURF = {
  tee:     { rest: 0.30, fric: 0.72, roll: 1.6 },
  fairway: { rest: 0.30, fric: 0.72, roll: 1.6 },
  rough:   { rest: 0.18, fric: 0.45, roll: 5.0 },
  fringe:  { rest: 0.26, fric: 0.66, roll: 1.2 },
  green:   { rest: 0.22, fric: 0.70, roll: 0.62 },
  sand:    { rest: 0.04, fric: 0.10, roll: 30 },
  water:   { rest: 0, fric: 0, roll: 99 },
  ob:      { rest: 0.18, fric: 0.45, roll: 5.0 },
};

// 공 궤적 전체를 미리 계산 (재생은 시간 보간)
function simulate(launch) {
  const { speed, launchDeg, spinRpm, tiltDeg, dirDeg, wind } = launch;
  const la = launchDeg * DEG, d = dirDeg * DEG;
  const f = new THREE.Vector3(Math.sin(d), 0, -Math.cos(d));
  const p = new THREE.Vector3(0, launch.teeH || BR, 0);
  const v = new THREE.Vector3(f.x * speed * Math.cos(la), speed * Math.sin(la), f.z * speed * Math.cos(la));
  const ax = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(f, tiltDeg * DEG);
  let w = spinRpm * 2 * Math.PI / 60;
  const dt = 1 / 240, pts = [{ t: 0, x: p.x, y: p.y, z: p.z }];
  let t = 0, phase = launch.putt ? 'roll' : 'air', landT = null, landP = null, status = 'ok', bounces = 0, apex = 0, carry = 0, holed = false;
  const rv = new THREE.Vector3(), cr = new THREE.Vector3();
  let rec = 0;
  while (t < 30) {
    t += dt;
    if (phase === 'air') {
      rv.set(v.x - wind.x, v.y, v.z - wind.z);
      const s = rv.length();
      const S = BR * w / Math.max(s, 0.1);
      const Cd = 0.19 + 0.22 * S, Cl = Math.min(0.30, 0.06 + 0.95 * S) * (w > 50 ? 1 : w / 50);
      const k = 0.5 * RHO * AREA / MASS * s;
      cr.crossVectors(ax, rv);
      v.x += (-k * Cd * rv.x + k * Cl * cr.x) * dt;
      v.y += (-k * Cd * rv.y + k * Cl * cr.y - G) * dt;
      v.z += (-k * Cd * rv.z + k * Cl * cr.z) * dt;
      p.addScaledVector(v, dt);
      w *= Math.exp(-dt / 8);
      apex = Math.max(apex, p.y);
      if (p.y <= BR && v.y < 0) {
        p.y = BR;
        const sf = surfaceAt(p.x, p.z);
        if (!landP) { landT = t; landP = p.clone(); carry = Math.hypot(p.x, p.z); }
        if (sf === 'water') { status = 'water'; pts.push({ t, x: p.x, y: p.y, z: p.z }); break; }
        const S2 = SURF[sf];
        const spinK = (sf === 'green' || sf === 'fringe') ? clamp(w * 60 / (2 * Math.PI) / 10000, 0, 1) : clamp(w * 60 / (2 * Math.PI) / 16000, 0, 0.5);
        const vy = -v.y * S2.rest * (bounces ? 0.8 : 1);
        let hf = S2.fric - spinK * (sf === 'green' ? 0.62 : 0.3);
        if (bounces) hf = S2.fric + 0.12;
        hf = clamp(hf, -0.08, 0.95);
        v.x *= hf; v.z *= hf; v.y = vy;
        w *= 0.3; bounces++;
        if (vy < 1.0) { phase = 'roll'; v.y = 0; }
      }
    } else {
      const sf = surfaceAt(p.x, p.z);
      if (sf === 'water') { status = 'water'; pts.push({ t, x: p.x, y: p.y, z: p.z }); break; }
      if (HOLE.slope && (sf === 'green' || sf === 'fringe')) { v.x += HOLE.slope.x * dt; v.z += HOLE.slope.z * dt; }
      const sp = Math.hypot(v.x, v.z);
      // 홀컵
      if (HOLE.pin) {
        const dx = p.x - HOLE.pin.x, dz = p.z - HOLE.pin.z;
        if (dx * dx + dz * dz < 0.054 * 0.054 && sp < 1.35) { holed = true; p.x = HOLE.pin.x; p.z = HOLE.pin.z; p.y = -0.03; pts.push({ t, x: p.x, y: p.y, z: p.z }); break; }
      }
      const dec = SURF[sf].roll * dt;
      const slopeA = HOLE.slope ? HOLE.slope.length() : 0;
      if ((sp <= dec || sp < 0.03) && slopeA * dt < dec) { v.set(0, 0, 0); pts.push({ t, x: p.x, y: p.y, z: p.z }); break; }
      const ns = sp - dec;
      v.x *= ns / sp; v.z *= ns / sp;
      p.x += v.x * dt; p.z += v.z * dt; p.y = BR;
    }
    if (++rec % 4 === 0) pts.push({ t, x: p.x, y: p.y, z: p.z });
  }
  const restP = new THREE.Vector3(p.x, Math.max(p.y, BR), p.z);
  if (!landP) { landT = t; landP = restP.clone(); }
  return { pts, landT, landP, restP, endT: t, status, apex, carry, holed };
}

/* ------------------------------------------------------------------ 코스 */
const MODE = { long: { name: '롱기스트' }, near: { name: '니어리스트' }, putt: { name: '최장 퍼트' } };
const HOLE = { mode: 'long', pin: null };

function wobble(th, w, ph) { return 1 + w * Math.sin(3 * th + ph) + 0.05 * Math.sin(5 * th + ph * 1.7) + 0.03 * Math.sin(8 * th + ph * 0.6); }
function ellIn(e, x, z, grow = 0) {
  const c = Math.cos(-e.rot), s = Math.sin(-e.rot);
  const dx = x - e.x, dz = z - e.z;
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const rx = e.rx + grow, rz = e.rz + grow;
  const r = Math.hypot(lx / rx, lz / rz), th = Math.atan2(lz / rz, lx / rx);
  return r < wobble(th, e.w, e.ph);
}
function ellPts(e, grow = 0, n = 72) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const th = i / n * Math.PI * 2, b = wobble(th, e.w, e.ph);
    const lx = Math.cos(th) * (e.rx + grow) * b, lz = Math.sin(th) * (e.rz + grow) * b;
    const c = Math.cos(e.rot), s = Math.sin(e.rot);
    out.push([e.x + lx * c - lz * s, e.z + lx * s + lz * c]);
  }
  return out;
}

// 롱기스트 홀
const LONG = {
  fwStart: -28, fwEnd: -400, ob: 38,
  hw(z) {
    if (z > this.fwStart || z < this.fwEnd) return 0;
    const base = 19 + 3 * Math.sin(z * 0.023 + 1) + 2 * Math.sin(z * 0.061);
    const e = Math.min(this.fwStart - z, z - this.fwEnd);
    const t = clamp(e / 14, 0, 1);
    return base * Math.sqrt(t * (2 - t));
  },
  cx(z) { return 2.5 * Math.sin(z * 0.011); },
  bunkers: [
    { x: -27, z: -238, rx: 7, rz: 15, rot: 0.15, w: 0.08, ph: 1 },
    { x: 26, z: -282, rx: 6.5, rz: 13, rot: -0.2, w: 0.1, ph: 2.4 },
    { x: -24, z: -330, rx: 6, rz: 10, rot: 0.3, w: 0.09, ph: 4 },
  ],
};
// 니어리스트 홀 (135m 파3)
const NEAR = {
  green: { x: 0, z: -132, rx: 15, rz: 12.5, rot: 0.25, w: 0.06, ph: 0.7 },
  pin: new THREE.Vector3(3.2, 0, -134.5),
  approach: { x: -1, z: -104, rx: 9, rz: 16, rot: 0.05, w: 0.07, ph: 2 },
  bunkers: [
    { x: -18.5, z: -128, rx: 5.5, rz: 10, rot: 0.2, w: 0.09, ph: 0.4 },
    { x: 14, z: -148, rx: 9, rz: 4.8, rot: 0.3, w: 0.1, ph: 3.1 },
  ],
  pond: { x: 15, z: -110, rx: 12, rz: 9, rot: -0.3, w: 0.07, ph: 5 },
  ob: 70,
};

// 최장 퍼트 그린
const PUTT = {
  green: { x: 0, z: -11, rx: 16, rz: 17, rot: 0.12, w: 0.05, ph: 1.3 },
  bunkers: [{ x: -19, z: -16, rx: 3.5, rz: 7, rot: 0.2, w: 0.1, ph: 2 }, { x: 15, z: -30, rx: 6, rz: 3, rot: -0.3, w: 0.1, ph: 4 }],
  pin: new THREE.Vector3(0, 0, -15), slope: new THREE.Vector3(), dist: 15,
};
function surfaceAt(x, z) {
  if (HOLE.mode === 'calc') return 'fairway';
  if (HOLE.mode === 'putt') {
    for (const b of PUTT.bunkers) if (ellIn(b, x, z)) return 'sand';
    if (ellIn(PUTT.green, x, z)) return 'green';
    if (ellIn(PUTT.green, x, z, 1.4)) return 'fringe';
    return 'rough';
  }
  if (Math.abs(x) < 4 && z < 4 && z > -6) return 'tee';
  if (HOLE.mode === 'long') {
    if (Math.abs(x) > LONG.ob || z < -460) return 'ob';
    for (const b of LONG.bunkers) if (ellIn(b, x, z)) return 'sand';
    const hw = LONG.hw(z);
    if (hw > 0 && Math.abs(x - LONG.cx(z)) < hw) return 'fairway';
    return 'rough';
  } else {
    if (Math.abs(x) > NEAR.ob || z < -230 || z > 10) return 'ob';
    if (ellIn(NEAR.pond, x, z)) return 'water';
    for (const b of NEAR.bunkers) if (ellIn(b, x, z)) return 'sand';
    if (ellIn(NEAR.green, x, z)) return 'green';
    if (ellIn(NEAR.green, x, z, 1.6)) return 'fringe';
    if (ellIn(NEAR.approach, x, z)) return 'fairway';
    return 'rough';
  }
}

/* ------------------------------------------------------------------ 렌더러 */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 9000);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

// 하늘
const sunDir = new THREE.Vector3();
{
  const elev = 24, az = 150; // 태양: 카메라 뒤쪽 오른편
  const phi = (90 - elev) * DEG, th = az * DEG;
  sunDir.setFromSphericalCoords(1, phi, th);
}
const sky = new Sky();
sky.scale.setScalar(8000);
const su = sky.material.uniforms;
su.turbidity.value = 4.2; su.rayleigh.value = 2.0; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
su.sunPosition.value.copy(sunDir);
scene.add(sky);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const s2 = new Sky(); s2.scale.setScalar(1000); s2.material.uniforms.sunPosition.value.copy(sunDir);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) s2.material.uniforms[k].value = su[k].value;
  envScene.add(s2);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: 0x2c3a1c }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -10; envScene.add(ground);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.55;
}
scene.fog = new THREE.Fog(0xb9c6cf, 420, 3200);

const sun = new THREE.DirectionalLight(0xfff1dc, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16; sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xc6d8f0, 0x3b4a22, 0.55));
function shadowFocus(x, z, size = 16) {
  const c = sun.shadow.camera;
  if (c.right !== size) { c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.updateProjectionMatrix(); }
  sun.target.position.set(x, 0, z);
  sun.position.set(x + sunDir.x * 200, sunDir.y * 200, z + sunDir.z * 200);
}

/* ---------- 텍스처 (캔버스로 생성) */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(repeat, repeat);
  return t;
}
function grassTex(base, vary, blade, seed, count = 26000) {
  return canvasTex(512, (g, S) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    const [h, s, l] = vary;
    for (let i = 0; i < count; i++) {
      const x = r() * S, y = r() * S, len = blade * (0.4 + r());
      const a = -Math.PI / 2 + (r() - 0.5) * 0.9;
      g.strokeStyle = `hsl(${h + (r() - 0.5) * 14},${s + (r() - 0.5) * 14}%,${l + (r() - 0.5) * 16}%)`;
      g.globalAlpha = 0.35 + r() * 0.5; g.lineWidth = 0.6 + r() * 0.9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    g.globalAlpha = 1;
  });
}
function sandTex() {
  return canvasTex(512, (g, S) => {
    const r = rng(77); g.fillStyle = '#d8c7a0'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60000; i++) { const v = 170 + r() * 70; g.fillStyle = `rgba(${v + 18},${v + 4},${v - 30},${0.25 + r() * 0.4})`; g.fillRect(r() * S, r() * S, 1 + r(), 1 + r()); }
    g.strokeStyle = 'rgba(120,100,70,.10)'; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) { g.beginPath(); const y = r() * S; g.moveTo(0, y); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 6); g.stroke(); }
  });
}
const TEX = {
  rough: grassTex('#3f5a24', [88, 42, 26], 9, 11, 30000),
  fairway: grassTex('#557a2c', [86, 46, 33], 4, 21, 34000),
  green: grassTex('#5c8a35', [90, 44, 36], 2.2, 31, 40000),
  sand: sandTex(),
};

// 넓은 면 반복 무늬를 지우는 큰 얼룩 + 잔디 깎은 줄무늬 (셰이더 주입)
function groundMat(tex, tile, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: opts.rough ?? 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: opts.po ?? 0, polygonOffsetUnits: (opts.po ?? 0) * 4 });
  tex.repeat.set(1 / tile, 1 / tile);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+1.),f.x),f.y);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 q=vWP.xz;
  float m=gn(q*0.018)*0.55+gn(q*0.07)*0.3+gn(q*0.35)*0.15;
  diffuseColor.rgb*=0.80+0.38*m;
  ${opts.stripe === 'rows' ? 'diffuseColor.rgb*= mod(floor((q.y)/9.0),2.0)<1.0 ? 1.10 : 0.90;' : ''}
  ${opts.stripe === 'check' ? 'float a=mod(floor((q.x+q.y)/2.6),2.0), b=mod(floor((q.x-q.y)/2.6),2.0); diffuseColor.rgb*= (a==b)? 1.08 : 0.93;' : ''}
  ${opts.stripe === 'tee' ? 'diffuseColor.rgb*= mod(floor(q.x/1.6),2.0)<1.0 ? 1.08 : 0.93;' : ''}
}`);
  };
  return m;
}
function flatShape(pts2d, mat, y) {
  const sh = new THREE.Shape(pts2d.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(sh, 4);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y; m.receiveShadow = true;
  return m;
}

/* ---------- 지형 (멀리 언덕) */
function noise2(x, y) {
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(ix, iy), h(ix + 1, iy), ux), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), ux), uy);
}
function terrainH(x, z) {
  // 경기 구역(가운데 길쭉한 띠)은 평평하게, 바깥으로 갈수록 언덕
  const dx = Math.max(0, Math.abs(x) - 90), dz = Math.max(0, -z - 520) + Math.max(0, z - 60);
  const d = Math.hypot(dx, dz);
  const k = smooth(0, 260, d);
  const n = noise2(x * 0.004, z * 0.004) * 0.6 + noise2(x * 0.011, z * 0.011) * 0.3 + noise2(x * 0.03, z * 0.03) * 0.1;
  return k * (20 + 150 * n * smooth(0, 900, d + 200));
}
const terrain = (() => {
  const g = new THREE.PlaneGeometry(6000, 6000, 180, 180);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - 200; p.setY(i, terrainH(x, z) - 0.02); p.setZ(i, z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, groundMat(TEX.rough, 5));
  m.receiveShadow = true;
  scene.add(m);
  return m;
})();

/* ---------- 나무 */
function blobGeo(seed, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, v = new THREE.Vector3();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise2(v.x * 2.1 + seed, v.y * 2.1 + v.z * 1.7) * 0.35 + noise2(v.x * 5 + v.z * 4, v.y * 5 + seed) * 0.18;
    v.multiplyScalar(0.82 + n);
    p.setXYZ(i, v.x, v.y, v.z);
    const ao = 0.45 + 0.55 * smooth(-1, 0.8, v.y);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function pineGeo() {
  const pts = [];
  const tiers = 6;
  for (let i = 0; i <= tiers; i++) {
    const y = i / tiers; const r = (1 - y) * 0.9 + 0.02;
    pts.push(new THREE.Vector2(r, y * 1.0 - 0.02), new THREE.Vector2(r * 0.55, y + 0.10));
  }
  pts.push(new THREE.Vector2(0, 1.12));
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + (noise2(v.x * 6, v.z * 6 + v.y * 4) - 0.5) * 0.35;
    p.setXYZ(i, v.x * n, v.y, v.z * n);
    const ao = 0.5 + 0.5 * v.y; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const leafTex = canvasTex(256, (g, S) => {
  const r = rng(41); g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 60 + r() * 190; g.fillStyle = `rgb(${v},${v},${v})`; const x = r() * S, y = r() * S, w = 2 + r() * 4;
    g.beginPath(); g.ellipse(x, y, w, w * 0.55, r() * 3.14, 0, 6.28); g.fill(); }
});
leafTex.colorSpace = THREE.NoColorSpace; leafTex.repeat.set(4, 3);
const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, map: leafTex, bumpMap: leafTex, bumpScale: 2.5 });
const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 });
function makeForest(list) {
  // list: [{x,z,s,type}]
  const group = new THREE.Group();
  const blobs = [blobGeo(1), blobGeo(7), blobGeo(13)];
  const pine = pineGeo();
  const trunkG = new THREE.CylinderGeometry(0.12, 0.2, 1, 7); trunkG.translate(0, 0.5, 0);
  const byKind = [[], [], [], []];
  list.forEach((t, i) => byKind[t.type === 'pine' ? 3 : i % 3].push(t));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  const r = rng(99);
  const trunks = new THREE.InstancedMesh(trunkG, barkMat, list.length);
  let ti = 0;
  byKind.forEach((arr, k) => {
    if (!arr.length) return;
    const im = new THREE.InstancedMesh(k === 3 ? pine : blobs[k], leafMat, arr.length * (k === 3 ? 1 : 4));
    let ii = 0;
    arr.forEach(t => {
      const y0 = terrainH(t.x, t.z);
      if (k === 3) {
        const h = 13 * t.s, w = 4.2 * t.s;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
        m4.compose(pos.set(t.x, y0 + h * 0.16, t.z), q, sc.set(w, h, w)); im.setMatrixAt(ii, m4);
        col.setHSL(0.30 + r() * 0.05, 0.35 + r() * 0.15, 0.13 + r() * 0.05); im.setColorAt(ii++, col);
        m4.compose(pos.set(t.x, y0, t.z), q, sc.set(t.s * 1.2, h * 0.3, t.s * 1.2)); trunks.setMatrixAt(ti++, m4);
      } else {
        const h = 9 * t.s;
        for (let j = 0; j < 4; j++) {
          q.setFromEuler(new THREE.Euler(r() * 0.4, r() * 6.28, r() * 0.4));
          const R = (j ? 2.1 + r() * 0.6 : 3.4) * t.s;
          const ox = j ? Math.cos(j * 2.1 + r()) * 2.2 : 0, oz = j ? Math.sin(j * 2.1 + r()) * 2.2 : 0;
          m4.compose(pos.set(t.x + ox * t.s, y0 + h * (j ? 0.6 + r() * 0.35 : 0.62), t.z + oz * t.s), q, sc.set(R * (0.9 + r() * 0.3), R * (0.8 + r() * 0.25), R * (0.9 + r() * 0.3)));
          im.setMatrixAt(ii, m4);
          col.setHSL(0.22 + r() * 0.08, 0.38 + r() * 0.18, 0.16 + r() * 0.07); im.setColorAt(ii++, col);
        }
        m4.compose(pos.set(t.x, y0, t.z), q.identity(), sc.set(t.s * 1.3, h * 0.62, t.s * 1.3)); trunks.setMatrixAt(ti++, m4);
      }
    });
    im.count = ii; im.castShadow = true; im.receiveShadow = true;
    group.add(im);
  });
  trunks.count = ti; trunks.castShadow = true;
  group.add(trunks);
  return group;
}
function treeLine(r, x0, x1, z0, z1, n, rows = 1, pineRatio = 0.35) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    for (let k = 0; k < rows; k++) {
      out.push({ x: lerp(x0, x1, t) + (r() - 0.5) * 7 + Math.sign(x0 || 1) * k * 9, z: lerp(z0, z1, t) + (r() - 0.5) * 9, s: 0.75 + r() * 0.55, type: r() < pineRatio ? 'pine' : 'leaf' });
    }
  }
  return out;
}

/* ---------- 홀 만들기 */
const mats = {
  fairway: groundMat(TEX.fairway, 3.2, { stripe: 'rows', po: -1 }),
  tee: groundMat(TEX.fairway, 3.2, { stripe: 'tee', po: -2 }),
  fringe: groundMat(TEX.fairway, 2.4, { po: -2 }),
  green: groundMat(TEX.green, 1.6, { stripe: 'check', po: -3, rough: 0.8 }),
  sand: groundMat(TEX.sand, 3, { po: -4, rough: 1 }),
  water: new THREE.MeshStandardMaterial({ color: 0x1c3340, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }),
  lip: new THREE.MeshStandardMaterial({ color: 0x3b4b23, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }),
};
function textPlate(lines, w = 256, h = 128, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = opts.bg || '#f3f1ea'; g.fillRect(0, 0, w, h);
  g.strokeStyle = opts.line || '#173a2e'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = opts.fg || '#173a2e'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { g.font = l.font; g.fillText(l.t, w / 2, l.y); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}
function teeBox(group) {
  group.add(flatShape([[-4, 4], [4, 4], [4, -6], [-4, -6]], mats.tee, 0.03));
  const mk = new THREE.MeshStandardMaterial({ color: 0x1d4636, roughness: 0.4 });
  for (const x of [-3, 3]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), mk); s.position.set(x, 0.1, -1.2); s.castShadow = true; group.add(s); }
}
function stake(x, z, color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  m.position.set(x, 0.45, z); m.castShadow = true; return m;
}

const holeLong = new THREE.Group();
{
  const pts = [];
  for (let z = LONG.fwStart; z >= LONG.fwEnd; z -= 4) pts.push([LONG.cx(z) - LONG.hw(z), z]);
  for (let z = LONG.fwEnd; z <= LONG.fwStart; z += 4) pts.push([LONG.cx(z) + LONG.hw(z), z]);
  holeLong.add(flatShape(pts, mats.fairway, 0.02));
  for (const b of LONG.bunkers) { holeLong.add(flatShape(ellPts(b, 0.7), mats.lip, 0.035)); holeLong.add(flatShape(ellPts(b), mats.sand, 0.04)); }
  teeBox(holeLong);
  for (let z = -10; z >= -440; z -= 20) { holeLong.add(stake(-LONG.ob, z, 0xf4f4f0), stake(LONG.ob, z, 0xf4f4f0)); }
  for (const d of [100, 150, 200, 250, 300, 350]) {
    const tex = textPlate([{ t: String(d), font: '700 70px "Cormorant Garamond", serif', y: 58 }, { t: 'm', font: '500 26px serif', y: 104 }], 160, 128);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), new THREE.MeshStandardMaterial({ color: 0x173a2e }));
    const x = -(LONG.ob - 4);
    board.position.set(x, 1.3, -d); board.rotation.y = 0.5; post.position.set(x, 0.55, -d - 0.05);
    board.castShadow = post.castShadow = true;
    holeLong.add(board, post);
  }
  const r = rng(5);
  holeLong.add(makeForest([
    ...treeLine(r, -52, -58, 10, -470, 34, 2), ...treeLine(r, 54, 60, 10, -470, 34, 2),
    ...treeLine(r, -80, 80, -520, -540, 26, 2, 0.5),
  ]));
  scene.add(holeLong);
}

const holeNear = new THREE.Group();
const pinGroup = new THREE.Group(); scene.add(pinGroup);
let flagMesh = null;
{
  holeNear.add(flatShape(ellPts(NEAR.approach), mats.fairway, 0.02));
  holeNear.add(flatShape(ellPts(NEAR.green, 1.6), mats.fringe, 0.03));
  holeNear.add(flatShape(ellPts(NEAR.green), mats.green, 0.04));
  for (const b of NEAR.bunkers) { holeNear.add(flatShape(ellPts(b, 0.7), mats.lip, 0.045)); holeNear.add(flatShape(ellPts(b), mats.sand, 0.05)); }
  holeNear.add(flatShape(ellPts(NEAR.pond, 1.2), mats.lip, 0.03));
  holeNear.add(flatShape(ellPts(NEAR.pond), mats.water, 0.035));
  teeBox(holeNear);
  // 핀
  const pin = new THREE.Vector3();
  const cup = new THREE.Mesh(new THREE.CircleGeometry(0.054, 24), new THREE.MeshBasicMaterial({ color: 0x050505, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 }));
  cup.rotation.x = -Math.PI / 2; cup.position.set(pin.x, 0.045, pin.z); pinGroup.add(cup);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.35 }));
  pole.position.set(pin.x, 1.1, pin.z); pole.castShadow = true; pinGroup.add(pole);
  const fg = new THREE.PlaneGeometry(0.55, 0.36, 12, 4); fg.translate(0.275, 0, 0);
  const flagTex = textPlate([{ t: 'CEO20', font: '600 60px "Cormorant Garamond", serif', y: 66 }], 256, 128, { bg: '#173a2e', fg: '#cdb27a', line: '#b8975a' });
  flagMesh = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.85 }));
  flagMesh.position.set(pin.x, 2.0, pin.z); flagMesh.castShadow = true; flagMesh.userData.base = fg.attributes.position.array.slice();
  pinGroup.add(flagMesh);
  for (let z = -10; z >= -220; z -= 20) holeNear.add(stake(-NEAR.ob, z, 0xf4f4f0), stake(NEAR.ob, z, 0xf4f4f0));
  // 연못 가장자리 빨간 말뚝
  ellPts(NEAR.pond, 1.6, 14).forEach(([x, z]) => holeNear.add(stake(x, z, 0xb3332b)));
  const r = rng(8);
  holeNear.add(makeForest([
    ...treeLine(r, -38, -44, 8, -200, 22, 2), ...treeLine(r, 40, 46, 8, -200, 22, 2),
    ...treeLine(r, -60, 60, -175, -185, 24, 3, 0.45),
  ]));
  holeNear.visible = false;
  scene.add(holeNear);
}
const holePutt = new THREE.Group();
{
  holePutt.add(flatShape(ellPts(PUTT.green, 1.4), mats.fringe, 0.03));
  holePutt.add(flatShape(ellPts(PUTT.green, 0, 120), mats.green, 0.04));
  for (const b of PUTT.bunkers) { holePutt.add(flatShape(ellPts(b, 0.6), mats.lip, 0.045)); holePutt.add(flatShape(ellPts(b), mats.sand, 0.05)); }
  const r = rng(12);
  const list = [];
  for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2 + r() * 0.1, d = 34 + r() * 18; const x = Math.cos(a) * d, z = -11 + Math.sin(a) * d; if (z > 8 && Math.abs(x) < 16) continue; list.push({ x, z, s: 0.8 + r() * 0.5, type: r() < 0.4 ? 'pine' : 'leaf' }); }
  holePutt.add(makeForest(list));
  holePutt.visible = false;
  scene.add(holePutt);
}
// 먼 숲 (공통)
{
  const r = rng(3), list = [];
  for (let i = 0; i < 360; i++) {
    const ang = r() * Math.PI * 2, d = 650 + r() * 1300;
    const x = Math.cos(ang) * d * 0.7, z = -200 + Math.sin(ang) * d;
    if (terrainH(x, z) < 6) continue;
    list.push({ x, z, s: 1.4 + r() * 1.4, type: r() < 0.5 ? 'pine' : 'leaf' });
  }
  scene.add(makeForest(list));
}

/* ------------------------------------------------------------------ 선수 모델 */
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function stdMat(color, rough = 0.75) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }); }
function placeLimb(mesh, a, b) {
  tmpV.subVectors(b, a); const len = tmpV.length();
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(UP, tmpV.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
}
function limbMesh(r0, r1, mat) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 14, 1, true); g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}
function ball(r, mat, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat); m.scale.set(sx, sy, sz); m.castShadow = true; return m; }

function makeGolfer(P) {
  const L = P.look, s = P.h / 1.75, fem = P.g === 'f';
  const root = new THREE.Group();          // 서 있는 기준 (지면)
  const body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
  const M = { shirt: stdMat(L.shirt, 0.8), pants: stdMat(L.pants, 0.85), skin: stdMat(L.skin, 0.6), hair: stdMat(L.hair, 0.55), shoe: stdMat(L.shoe, 0.5), glove: stdMat('#f6f5f0', 0.7), cap: L.cap ? stdMat(L.cap, 0.7) : null, belt: stdMat('#1a1a1a', 0.5) };

  // 다리 (고정 자세)
  const hipY = 0.9, hipZ = -0.1;
  const legs = [];
  for (const sd of [1, -1]) {
    const hip = new THREE.Vector3(0.1 * sd, hipY, hipZ), knee = new THREE.Vector3(0.17 * sd, 0.5, 0.05), ank = new THREE.Vector3(0.23 * sd, 0.085, -0.01);
    const th = limbMesh(fem ? 0.068 : 0.075, 0.058, M.pants); placeLimb(th, hip, knee); body.add(th);
    const shinMat = (L.skirt) ? M.skin : M.pants;
    const sh = limbMesh(0.055, 0.04, shinMat); placeLimb(sh, knee, ank); body.add(sh);
    const kn = ball(0.058, (L.skirt) ? M.skin : M.pants); kn.position.copy(knee); body.add(kn);
    const foot = ball(0.05, M.shoe, 0.9, 0.75, 2.1); foot.position.set(ank.x + 0.01 * sd, 0.045, ank.z + 0.06); foot.rotation.y = -0.25 * sd; body.add(foot);
    if (L.skirt) { const sock = limbMesh(0.042, 0.04, stdMat('#f4f4f4')); placeLimb(sock, ank, new THREE.Vector3(ank.x, 0.16, ank.z)); body.add(sock); }
    legs.push({ hip, knee, ank, th, sh });
  }
  // 골반
  const pelvis = new THREE.Group(); pelvis.position.set(0, hipY, hipZ); body.add(pelvis);
  const hips = ball(0.17, M.pants, fem ? 1.08 : 1.0, 0.7, 0.72); hips.position.y = 0.04; pelvis.add(hips);
  if (L.skirt) {
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.25, 0.34, 20, 1, true), M.pants); sk.position.y = -0.12; sk.rotation.x = 0.25; sk.scale.z = 0.8; sk.castShadow = true; pelvis.add(sk);
  }
  // 상체 (앞으로 숙임)
  const spine = new THREE.Group(); spine.rotation.x = 0.62; spine.position.y = 0.05; pelvis.add(spine);
  const turn = new THREE.Group(); spine.add(turn);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.04, 20), M.belt); belt.scale.z = 0.72; belt.position.y = 0.04; turn.add(belt);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.24, 8, 20), M.shirt); torso.scale.set(fem ? 0.98 : 1.1, 1, 0.6); torso.position.y = 0.27; torso.castShadow = true; turn.add(torso);
  const chest = ball(0.17, M.shirt, fem ? 0.92 : 1.06, 0.7, 0.56); chest.position.set(0, 0.38, 0.0); turn.add(chest);
  const shoulderBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, fem ? 0.26 : 0.3, 6, 14), M.shirt); shoulderBar.rotation.z = Math.PI / 2; shoulderBar.position.set(0, 0.47, -0.01); shoulderBar.castShadow = true; turn.add(shoulderBar);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.05, 16, 1, true), M.shirt); collar.position.y = 0.535; turn.add(collar);
  const neck = limbMesh(0.05, 0.05, M.skin); placeLimb(neck, new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 0.62, 0.03)); turn.add(neck);
  const headG = new THREE.Group(); headG.position.set(0, 0.66, 0.05); turn.add(headG);
  const head = ball(0.105, M.skin, 0.9, 1.08, 1.0); head.position.y = 0.04; headG.add(head);
  const hairM = ball(0.11, M.hair, 0.93, 1.03, 1.03); hairM.position.set(0, 0.06, -0.015); headG.add(hairM);
  const nose = ball(0.02, M.skin, 0.8, 1, 1.3); nose.position.set(0, 0.03, 0.1); headG.add(nose);
  for (const sd of [1, -1]) { const ear = ball(0.022, M.skin, 0.5, 1, 0.8); ear.position.set(0.095 * sd, 0.035, -0.005); headG.add(ear); }
  if (fem) { const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 10), M.hair); tail.position.set(0, 0.0, -0.13); tail.rotation.x = 0.5; tail.castShadow = true; headG.add(tail); }
  if (M.cap) {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.cap); crown.position.set(0, 0.07, -0.005); crown.scale.set(0.95, 0.85, 1.02); crown.castShadow = true; headG.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), M.cap); brim.position.set(0, 0.075, 0.07); brim.scale.set(1, 1, 0.9); brim.rotation.x = 0.12; headG.add(brim);
  }
  // 팔: 매 프레임 갱신
  const arms = [];
  for (const sd of [1, -1]) { // 1 = 왼팔(목표 쪽)
    const up = limbMesh(0.05, 0.042, sd > 0 ? M.shirt : M.shirt);
    const sleeve = limbMesh(0.058, 0.055, M.shirt);
    const fore = limbMesh(0.04, 0.032, M.skin);
    const elbow = ball(0.04, M.skin);
    const hand = ball(0.04, sd > 0 ? M.glove : M.skin, 1, 1.25, 0.9);
    root.add(up, sleeve, fore, elbow, hand);
    arms.push({ sd, up, sleeve, fore, elbow, hand, sh: new THREE.Object3D() });
  }
  arms[0].sh.position.set(0.19, 0.47, 0.0); arms[1].sh.position.set(-0.19, 0.47, 0.0);
  arms.forEach(a => turn.add(a.sh));
  // 클럽
  const club = new THREE.Group(); root.add(club);
  const shaftM = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.25, metalness: 0.9 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0085, 1, 8), shaftM); shaft.castShadow = true; club.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 10), stdMat('#151515', 0.9)); club.add(grip);
  const headWood = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 12), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.25, metalness: 0.6 }));
  headWood.scale.set(1.0, 0.62, 1.1); headWood.castShadow = true;
  const headIron = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.012), new THREE.MeshStandardMaterial({ color: 0xc7ccd1, roughness: 0.3, metalness: 0.95 }));
  headIron.castShadow = true;
  club.add(headWood, headIron);

  const g = { root, body, pelvis, spine, turn, headG, arms, club, shaft, grip, headWood, headIron, s, P, clubDef: CLUBS[0] };
  return g;
}

// 스윙 자세 계산 (theta: 백스윙 음수 → 임팩트 0 → 피니시 양수)
const SW_PIVOT = new THREE.Vector3(0, 1.36, 0.17);
function golferSetup(g, club) {
  g.clubDef = club;
  const s = g.s;
  const hands0 = new THREE.Vector3(0.04, 0.80 * s, 0.42 * s);
  const dy = hands0.y - 0.025, horiz = Math.sqrt(Math.max(0.05, club.len * club.len - dy * dy));
  const c0 = new THREE.Vector3(0, -dy, horiz).normalize();
  const ballL = hands0.clone().addScaledVector(c0, club.len);
  const pivot = SW_PIVOT.clone().multiplyScalar(s);
  const d = pivot.clone().sub(ballL).normalize();
  const n = new THREE.Vector3(1, 0, 0).cross(d).normalize();
  g.sw = { hands0, c0, ballL, pivot, n };
  // 클럽 모양
  const isWood = club.id === 'D' || club.id === '3W';
  g.headWood.visible = isWood; g.headIron.visible = !isWood;
  if (club.putter) g.headIron.scale.set(1.45, 0.55, 2.4); else g.headIron.scale.set(1, 1, 1);
  g.headWood.scale.set(club.id === 'D' ? 1.0 : 0.8, 0.62 * (club.id === 'D' ? 1 : 0.8), 1.1 * (club.id === 'D' ? 1 : 0.8));
  // 선수를 공 뒤에 세우기: 로컬 +Z(정면) → 월드 +X, 로컬 +X(목표) → 월드 -Z
  g.root.rotation.y = Math.PI / 2;
  g.root.position.set(-ballL.z, 0, ballL.x);
  poseGolfer(g, 0);
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function poseGolfer(g, theta) {
  const { hands0, c0, pivot, n } = g.sw;
  const len = g.clubDef.len;
  // 몸통 회전
  const tdeg = theta / DEG;
  const shoulderTurn = (tdeg < 0 ? clamp(tdeg * 0.72, -92, 0) : clamp(tdeg * 0.6, 0, 95)) * DEG;
  g.turn.rotation.y = shoulderTurn;
  g.pelvis.rotation.y = shoulderTurn * 0.45 + (tdeg > 0 ? smooth(0, 120, tdeg) * 0.4 : 0);
  g.headG.rotation.y = -shoulderTurn * (tdeg > 40 ? lerp(0.85, 0.2, smooth(40, 140, tdeg)) : 0.85);
  g.spine.rotation.x = 0.62 - (tdeg > 0 ? smooth(30, 150, tdeg) * 0.5 : 0);
  // 손 위치
  qa.setFromAxisAngle(n, theta);
  const hands = hands0.clone().sub(pivot).applyQuaternion(qa).add(pivot);
  if (tdeg > 0) hands.y += smooth(60, 150, tdeg) * 0.08;
  // 코킹
  const cock = g.clubDef.putter ? 0 : (tdeg < 0 ? -95 * smooth(-15, -100, tdeg) : 100 * smooth(35, 130, tdeg)) * DEG;
  qb.setFromAxisAngle(n, theta + cock);
  const cdir = c0.clone().applyQuaternion(qb);
  // 클럽 배치 (루트 로컬)
  const head = hands.clone().addScaledVector(cdir, len);
  const top = hands.clone().addScaledVector(cdir, -0.05);
  placeLimb(g.shaft, top, head); g.shaft.scale.x = g.shaft.scale.z = 1;
  g.grip.position.copy(hands).addScaledVector(cdir, 0.07); g.grip.quaternion.setFromUnitVectors(UP, cdir);
  for (const h of [g.headWood, g.headIron]) {
    h.position.copy(head).addScaledVector(cdir, 0.01);
    // 헤드 면 방향: 스윙 평면 법선 기준
    const fwd = new THREE.Vector3().crossVectors(n, cdir).normalize();
    const m = new THREE.Matrix4().makeBasis(fwd, cdir.clone().negate(), n.clone().negate());
    h.quaternion.setFromRotationMatrix(m);
    if (h === g.headWood) h.position.addScaledVector(fwd, -0.03).addScaledVector(cdir, 0.02);
    else h.position.addScaledVector(fwd, -0.03);
  }
  // 팔 (2관절 IK)
  g.root.updateMatrixWorld(true);
  const hand = [hands.clone().addScaledVector(cdir, 0.02), hands.clone().addScaledVector(cdir, 0.11)];
  g.arms.forEach((a, i) => {
    const S = a.sh.getWorldPosition(new THREE.Vector3()); g.root.worldToLocal(S);
    const H = hand[i];
    const A = 0.29 * g.s, B = 0.27 * g.s;
    tmpV.subVectors(H, S); let dist = tmpV.length(); const u = tmpV.clone().divideScalar(dist || 1);
    const dc = Math.min(dist, A + B - 0.002);
    const cosA = clamp((A * A + dc * dc - B * B) / (2 * A * dc), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pole = new THREE.Vector3(a.sd * 0.4, -1, -0.3).normalize();
    const perp = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const E = S.clone().addScaledVector(u, A * cosA).addScaledVector(perp, A * sinA);
    placeLimb(a.up, S, E); placeLimb(a.sleeve, S, S.clone().lerp(E, 0.45));
    placeLimb(a.fore, E, H); a.elbow.position.copy(E);
    a.hand.position.copy(H); a.hand.quaternion.setFromUnitVectors(UP, cdir);
  });
}
function clubHeadWorld(g) { return g.headIron.visible ? g.headIron.getWorldPosition(new THREE.Vector3()) : g.headWood.getWorldPosition(new THREE.Vector3()); }

const golfers = PLAYERS.map(p => { const g = makeGolfer(p); g.root.visible = false; scene.add(g.root); return g; });

/* ------------------------------------------------------------------ 공, 궤적, 표시 */
const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BR, 20, 14), ballMat); ballMesh.castShadow = true; scene.add(ballMesh);
const teePeg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 0.06, 8), stdMat('#e9e2cf')); teePeg.position.y = 0.012; scene.add(teePeg);
const tracerMax = 3000;
const tracerGeo = new THREE.BufferGeometry(); tracerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tracerMax * 3), 3)); tracerGeo.setDrawRange(0, 0);
const tracer = new THREE.Line(tracerGeo, new THREE.LineBasicMaterial({ color: 0xfaf3df, transparent: true, opacity: 0.9 })); tracer.frustumCulled = false; scene.add(tracer);
const aimGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.06, -0.5), new THREE.Vector3(0, 0.06, -60)]);
const aimLine = new THREE.Line(aimGeo, new THREE.LineDashedMaterial({ color: 0xd6c095, dashSize: 1.2, gapSize: 1.0, transparent: true, opacity: 0.85 })); aimLine.computeLineDistances(); scene.add(aimLine);
const markers = new THREE.Group(); scene.add(markers);
const pinLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xd6c095 })); pinLine.visible = false; scene.add(pinLine);

function labelSprite(name, value, color) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(15,42,33,0.92)'; g.fillRect(0, 0, 320, 112);
  g.fillStyle = color; g.fillRect(0, 0, 10, 112);
  g.strokeStyle = '#b8975a'; g.lineWidth = 2; g.strokeRect(1, 1, 318, 110);
  g.fillStyle = '#fbfaf7'; g.font = '700 34px "Noto Serif KR", serif'; g.textBaseline = 'middle'; g.fillText(name, 26, 36);
  g.fillStyle = '#d6c095'; g.font = '600 44px "Cormorant Garamond", serif'; g.fillText(value, 26, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false }));
  sp.center.set(0, 0); sp.renderOrder = 10; sp.scale.set(0.2, 0.07, 1);
  return sp;
}
function addMarker(pos, name, value, color) {
  const grp = new THREE.Group(); grp.position.copy(pos); grp.position.y = 0;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 8), stdMat('#f2efe6', 0.4)); pole.position.y = 0.55; pole.castShadow = true;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 })); fl.position.set(0.17, 0.98, 0);
  const b = new THREE.Mesh(new THREE.SphereGeometry(BR, 16, 10), ballMat); b.position.set(pos.x - grp.position.x, BR, 0); b.castShadow = true;
  const sp = labelSprite(name, value, color); sp.position.y = 1.15;
  grp.add(pole, fl, b, sp); grp.userData.sprite = sp; grp.userData.ball = b;
  markers.add(grp);
  return grp;
}

/* ------------------------------------------------------------------ 소리 */
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); return actx; }
function sndHit(strength, wood) {
  const a = audio(); if (!a) return;
  const t = a.currentTime, len = 0.12;
  const buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (a.sampleRate * (wood ? 0.018 : 0.010)));
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = wood ? 1900 : 3200; bp.Q.value = 1.1;
  const gn = a.createGain(); gn.gain.value = 0.9 * strength;
  src.connect(bp).connect(gn).connect(a.destination); src.start(t);
  const o = a.createOscillator(); o.frequency.setValueAtTime(wood ? 210 : 330, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.08);
  const og = a.createGain(); og.gain.setValueAtTime(0.35 * strength, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.12);
}
function sndThud(v = 0.4) {
  const a = audio(); if (!a) return; const t = a.currentTime;
  const o = a.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.08);
  const g = a.createGain(); g.gain.setValueAtTime(v * 0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.15);
}
function sndCup() {
  const a = audio(); if (!a) return; const t = a.currentTime;
  [0, 0.09, 0.16].forEach((dt, i) => { const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = 900 - i * 120; const g = a.createGain(); g.gain.setValueAtTime(0.25, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.08); o.connect(g).connect(a.destination); o.start(t + dt); o.stop(t + dt + 0.1); });
}

/* ------------------------------------------------------------------ 게임 상태 */
const S = {
  mode: 'long', pick: 0, shots: 3,
  order: [], turn: 0, results: {}, wind: new THREE.Vector3(),
  club: 0, swing: 0, speed: 95, aim: 0,
  phase: 'menu', // menu | address | timing | swing | flight | rest
};
let GF = null; // 현재 선수 모델
let shot = null; // 진행 중인 샷

function setHole(mode) {
  S.mode = mode; HOLE.mode = mode;
  HOLE.pin = mode === 'near' ? NEAR.pin : mode === 'putt' ? PUTT.pin : null;
  HOLE.slope = mode === 'putt' ? PUTT.slope : null;
  holeLong.visible = mode === 'long'; holeNear.visible = mode === 'near'; holePutt.visible = mode === 'putt';
  pinGroup.visible = !!HOLE.pin;
  if (HOLE.pin) pinGroup.position.set(HOLE.pin.x, 0, HOLE.pin.z);
}
function newPutt() {
  const d = 12 + Math.random() * 8, a = (Math.random() - 0.5) * 0.5;
  PUTT.dist = d; PUTT.pin.set(Math.sin(a) * d, 0, -Math.cos(a) * d);
  const grade = 0.6 + Math.random() * 1.6, sa = Math.random() * Math.PI * 2; // 경사 %
  PUTT.grade = grade; PUTT.slope.set(Math.sin(sa), 0, Math.cos(sa)).multiplyScalar(G * grade / 100);
  pinGroup.position.set(PUTT.pin.x, 0, PUTT.pin.z);
}
function newWind() {
  if (S.mode === 'putt') { S.wind.set(0, 0, 0); return; }
  const sp = S.mode === 'long' ? 1 + Math.random() * 4.5 : 0.5 + Math.random() * 4;
  const a = Math.random() * Math.PI * 2;
  S.wind.set(Math.sin(a) * sp, 0, -Math.cos(a) * sp);
}
function windUI() {
  if (S.mode === 'putt') {
    const pa = Math.atan2(PUTT.pin.x, -PUTT.pin.z) / DEG;
    const a = Math.atan2(PUTT.slope.x, -PUTT.slope.z) / DEG - pa; // 0 = 홀 쪽으로 내리막
    $('windArrow').style.transform = `rotate(${a}deg)`;
    const r = ((a % 360) + 360) % 360;
    const kind = r < 35 || r > 325 ? '내리막' : (r > 145 && r < 215) ? '오르막' : (r < 180 ? '오른쪽으로 휨' : '왼쪽으로 휨');
    $('windText').textContent = `경사 ${kind} ${PUTT.grade.toFixed(1)}%`;
    return;
  }
  const sp = S.wind.length();
  const a = Math.atan2(S.wind.x, -S.wind.z) / DEG; // 0 = 목표 방향(뒤바람)
  $('windArrow').style.transform = `rotate(${a}deg)`;
  let txt = '바람 없음';
  if (sp > 0.3) {
    const r = ((a % 360) + 360) % 360;
    const kind = r < 30 || r > 330 ? '뒤바람' : (r > 150 && r < 210) ? '맞바람' : (r < 180 ? '오른쪽으로' : '왼쪽으로');
    txt = `${kind} ${sp.toFixed(1)}m/s`;
  }
  $('windText').textContent = txt;
}

function expectedCarry(pl, club, swing, speed) {
  const sp = pl.hs * club.hs * (speed / 100) * swing.pow * club.smash;
  const r = simulateQuiet({ speed: sp, launchDeg: club.launch + swing.launch, spinRpm: club.spin * swing.spin, tiltDeg: swing.tilt, dirDeg: 0, wind: new THREE.Vector3() });
  return r.carry;
}
function simulateQuiet(l) { const m = HOLE.mode, p = HOLE.pin; HOLE.mode = 'calc'; HOLE.pin = null; const r = simulate(l); HOLE.mode = m; HOLE.pin = p; return r; }
// 계산용 모드: 모두 페어웨이
const _surf = surfaceAt;

/* ---------- 화면 전환 */
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id); }
function buildPlayers() {
  const box = $('players'); box.innerHTML = '';
  try { S.pick = clamp(parseInt(localStorage.getItem('ceo20-golf-pick') || '0', 10) || 0, 0, 5); } catch (e) {}
  $('meName').value = meName;
  PLAYERS.forEach((p, i) => {
    const d = document.createElement('div'); d.className = 'pl' + (S.pick === i ? ' on' : '');
    d.innerHTML = `<i class="chk"></i><span class="nm">${p.name}</span>
      <div class="tag">${p.g === 'm' ? '남' : '여'} · ${p.type}</div>
      <div class="st"><span>파워</span><i><em style="width:${Math.round((p.hs - 28) / 22 * 100)}%"></em></i><span>정확</span><i><em style="width:${Math.round(p.acc / 0.28 * 100)}%"></em></i></div>
      <span class="sw" style="background:${p.look.shirt}"></span>`;
    d.addEventListener('click', () => { S.pick = i; try { localStorage.setItem('ceo20-golf-pick', i); } catch (e) {} box.querySelectorAll('.pl').forEach((x, k) => x.classList.toggle('on', k === i)); });
    box.appendChild(d);
  });
}
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => {
  audio();
  setHole(b.dataset.mode);
  $('selMode').textContent = MODE[S.mode].name;
  buildPlayers(); show('scrSelect');
  idleView();
}));
$('shotSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.shots = +b.dataset.n; $('shotSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
$('selBack').addEventListener('click', () => { show('scrMenu'); });
$('selStart').addEventListener('click', startRound);
$('resMenu').addEventListener('click', () => { clearRound(); $('modeName').textContent = 'CEO20 골프 챌린지'; show('scrMenu'); idleView(); });
$('resAgain').addEventListener('click', () => { show('scrSelect'); buildPlayers(); });
$('meName').addEventListener('change', () => { meName = $('meName').value.trim(); try { localStorage.setItem('ceo20-golf-me', meName); } catch (e) {} });
let boardMode = 'long', boardFrom = null;
function openBoard(m, from) { boardMode = m; boardFrom = from; $('boardTabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); renderBoard($('boardList'), m); show('scrBoard'); }
$('boardBtn').addEventListener('click', () => openBoard(S.mode, null));
$('toRank').addEventListener('click', () => openBoard(boardMode, 'scrMenu'));
$('boardTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) openBoard(b.dataset.m, boardFrom); });
$('boardClose').addEventListener('click', () => show(boardFrom));
$('boardClear').addEventListener('click', () => { if (confirm(`이 기기의 ${MODE[boardMode].name} 순위 기록을 모두 지울까요?`)) { try { localStorage.removeItem('ceo20-golf-rank-' + boardMode); } catch (e) {} renderBoard($('boardList'), boardMode); } });

function clearRound() {
  while (markers.children.length) markers.remove(markers.children[0]);
  pinLine.visible = false; tracerGeo.setDrawRange(0, 0);
  $('panel').hidden = true; $('info').hidden = true; $('shotData').hidden = true; $('banner').hidden = true; $('boardBtn').hidden = true;
  golfers.forEach(g => g.root.visible = false);
  S.phase = 'menu';
}
function startRound() {
  clearRound();
  meName = $('meName').value.trim(); try { localStorage.setItem('ceo20-golf-me', meName); } catch (e) {}
  S.order = []; for (let k = 0; k < S.shots; k++) S.order.push(S.pick);
  S.turn = 0; S.results = {}; S.results[S.pick] = [];
  if (S.mode === 'putt') newPutt();
  newWind(); windUI();
  show(null);
  $('info').hidden = false; $('panel').hidden = false; $('boardBtn').hidden = false;
  S.club = 0; S.aim = 0; S.swing = 0;
  $('modeName').textContent = MODE[S.mode].name;
  beginTurn();
}
function curClub() { return S.mode === 'putt' ? PUTTER : CLUBS[S.club]; }
function curPlayer() { return PLAYERS[S.order[S.turn]]; }
function beginTurn() {
  const p = curPlayer();
  golfers.forEach(g => g.root.visible = false);
  GF = golfers[p.id]; GF.root.visible = true;
  const n = S.turn + 1;
  $('pName').textContent = meName || p.name;
  $('pMeta').textContent = MATCH ? `${p.name} · ${n}번째 샷` : `${meName ? p.name : p.type} · ${n}/${S.shots}샷`;
  $('banner').hidden = true; $('shotData').hidden = true; pinLine.visible = false;
  tracerGeo.setDrawRange(0, 0);
  $('setup').hidden = false; $('timing').hidden = true; $('after').hidden = true;
  if (S.mode === 'near') { // 135m에 가장 가까운 클럽을 골라 둔다
    let bi = 0, bd = 1e9; CLUBS.forEach((c, i) => { const d = Math.abs(expectedCarry(p, c, SWINGS[0], 95) - 134); if (d < bd) { bd = d; bi = i; } });
    S.club = bi; S.swing = 0;
  } else { S.club = 0; }
  const putt = S.mode === 'putt';
  $('grpSwing').hidden = putt;
  $('speedLab').textContent = putt ? '세기' : '스피드';
  if (putt) {
    S.aimBase = Math.round(Math.atan2(PUTT.pin.x, -PUTT.pin.z) / DEG * 2) / 2; S.aim = S.aimBase;
    S.puttLen = Math.round(PUTT.dist);
    Object.assign($('speed'), { min: 2, max: 30, step: 0.5 }); $('speed').value = S.puttLen; $('speedVal').textContent = S.puttLen.toFixed(1) + 'm';
  } else {
    S.aimBase = 0; S.aim = clamp(S.aim, -12, 12);
    Object.assign($('speed'), { min: 70, max: 110, step: 5 }); $('speed').value = S.speed; $('speedVal').textContent = S.speed + '%';
  }
  buildClubChips(); buildSwingChips(); updateAim();
  setupAddress(); cutNext = true;
  S.phase = 'address';
}
function setupAddress() {
  const club = curClub();
  golferSetup(GF, club);
  // 조준: 공(원점)을 중심으로 회전
  GF.root.position.applyAxisAngle(UP, -S.aim * DEG);
  GF.root.rotation.y = Math.PI / 2 - S.aim * DEG;
  const teeH = club.tee ? 0.035 + BR : BR;
  ballMesh.position.set(0, teeH, 0); ballMesh.scale.setScalar(1); ballMesh.visible = true;
  teePeg.visible = !!club.tee;
  aimLine.visible = true; aimLine.rotation.y = -S.aim * DEG;
  shadowFocus(-0.6, 0, 6);
  camMode = 'address'; camT = 0;
}
function buildClubChips() {
  const box = $('clubs'); box.innerHTML = '';
  const p = curPlayer();
  if (S.mode === 'putt') { box.innerHTML = `<button type="button" class="chip on">퍼터<small>평지 기준 세기</small></button>`; return; }
  CLUBS.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === S.club ? ' on' : '');
    b.innerHTML = `${c.name}<small>약 ${Math.round(expectedCarry(p, c, SWINGS[S.swing], S.speed))}m</small>`;
    b.addEventListener('click', () => { if (S.phase !== 'address') return; S.club = i; buildClubChips(); setupAddress(); });
    box.appendChild(b);
  });
  const on = box.children[S.club]; if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function buildSwingChips() {
  const box = $('swings'); box.innerHTML = '';
  SWINGS.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === S.swing ? ' on' : '');
    b.textContent = s.name;
    b.addEventListener('click', () => { if (S.phase !== 'address') return; S.swing = i; buildSwingChips(); buildClubChips(); });
    box.appendChild(b);
  });
}
$('speed').addEventListener('input', () => {
  if (S.mode === 'putt') { S.puttLen = +$('speed').value; $('speedVal').textContent = S.puttLen.toFixed(1) + 'm'; return; }
  S.speed = +$('speed').value; $('speedVal').textContent = S.speed + '%';
});
$('speed').addEventListener('change', () => { if (S.mode !== 'putt') buildClubChips(); });
function updateAim() {
  const r = Math.round((S.aim - (S.aimBase || 0)) * 10) / 10;
  $('aimVal').textContent = r === 0 ? (S.mode === 'putt' ? '홀 방향' : '정면') : (r < 0 ? `왼쪽 ${-r}°` : `오른쪽 ${r}°`);
}
function aimStep(dir) {
  if (S.phase !== 'address') return;
  const st = S.mode === 'putt' ? 0.5 : 1, b = S.aimBase || 0;
  S.aim = clamp(S.aim + dir * st, b - 12, b + 12); updateAim(); setupAddress();
}
$('aimL').addEventListener('click', () => aimStep(-1));
$('aimR').addEventListener('click', () => aimStep(1));

/* ---------- 타이밍 바 */
let tm = null;
$('swingBtn').addEventListener('click', () => {
  if (S.phase !== 'address') return;
  audio();
  const p = curPlayer(), sw = SWINGS[S.swing], putt = S.mode === 'putt';
  const zone = putt ? clamp(p.acc * 1.5 + 0.06, 0.1, 0.5) : clamp(p.acc * (1 / sw.err) ** 0.5 * (S.speed > 100 ? 1 - (S.speed - 100) * 0.03 : 1 + (100 - S.speed) * 0.008), 0.06, 0.45);
  const period = putt ? 1.9 : 1.5 / (0.55 + S.speed / 100 * 0.6);
  tm = { t0: performance.now(), zone, period, pos: 0, stage: 1, errH: 0 };
  $('zone').style.left = (50 - zone * 50) + '%'; $('zone').style.width = (zone * 100) + '%';
  $('vzone').style.top = (50 - zone * 50) + '%'; $('vzone').style.height = (zone * 100) + '%';
  $('tmMsg').textContent = '① 좌우 — 표시가 가운데 금색 칸에 올 때 누르세요';
  $('bar').hidden = false; $('vwrap').hidden = true;
  $('setup').hidden = true; $('timing').hidden = false;
  S.phase = 'timing';
  aimLine.visible = false;
});
function timingTick(now) {
  if (S.phase !== 'timing' || !tm) return;
  const t = (now - tm.t0) / 1000;
  tm.pos = -Math.cos((t / tm.period) * Math.PI * 2); // 끝에서 출발
  if (tm.stage === 1) $('mark').style.left = (50 + tm.pos * 50) + '%';
  else $('vmark').style.top = (50 + tm.pos * 50) + '%';
  if (t > 6) doHit(); // 너무 오래 안 누르면 자동
}
function doHit() {
  if (S.phase !== 'timing') return;
  const e = tm.pos, z = tm.zone;
  let err = Math.abs(e) <= z ? (e / z) * 0.12 : Math.sign(e) * (0.12 + (Math.abs(e) - z) / (1 - z) * 0.88);
  const sw = SWINGS[S.swing];
  if (S.mode !== 'putt') err *= sw.err * (S.speed > 100 ? 1 + (S.speed - 100) * 0.05 : 1);
  err = clamp(err, -1.2, 1.2);
  if (tm.stage === 1) {
    // 2단계: 위아래 (클럽 면의 맞는 높이)
    tm.errH = err; tm.stage = 2; tm.t0 = performance.now(); tm.period *= 0.9;
    $('bar').hidden = true; $('vwrap').hidden = false;
    $('tmMsg').textContent = '② 위아래 — 한 번 더 가운데 금색 칸에서 누르세요';
    return;
  }
  $('timing').hidden = true;
  startSwing(tm.errH, -err); // 화면 위쪽 = 얇게(토핑) → 양수
}
$('hitBtn').addEventListener('pointerdown', e => { e.preventDefault(); doHit(); });
$('bar').addEventListener('pointerdown', e => { e.preventDefault(); doHit(); });
$('vwrap').addEventListener('pointerdown', e => { e.preventDefault(); doHit(); });
window.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code === 'Enter') {
    if (S.phase === 'timing') { e.preventDefault(); doHit(); }
    else if (S.phase === 'address' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('swingBtn').click(); }
    else if (S.phase === 'rest' && !$('after').hidden) { e.preventDefault(); $('nextBtn').click(); }
  }
});

/* ---------- 스윙과 샷 */
function contactName(ev, err) {
  const a = Math.abs(ev);
  if (a < 0.2 && Math.abs(err) < 0.2) return '정타';
  if (a >= 0.2) return ev > 0 ? (a > 0.6 ? '토핑' : '얇게 맞음') : (a > 0.6 ? '뒤땅' : '두껍게 맞음');
  return err < 0 ? '훅성' : '슬라이스성';
}
function puttProfile(len) { return { top: -(5 + len * 0.9), fin: 6 + len * 0.9, back: 0.55, pause: 0.06, down: 0.42, follow: 0.5, lead: 0.25 }; }
const FULL_PROF = { top: -125, fin: 150, back: 0.95, pause: 0.12, down: 0.26, follow: 0.5, lead: 0.25 };
function startPutt(err, ev) {
  const len = S.puttLen;
  const v0 = Math.sqrt(2 * SURF.green.roll * len) * (1 - 0.14 * Math.min(1, Math.abs(ev)) - (ev < 0 ? 0.08 * Math.min(1, -ev) : 0)) * (0.985 + Math.random() * 0.03);
  const launch = { putt: true, speed: v0, launchDeg: 0, spinRpm: 0, tiltDeg: 0, dirDeg: S.aim + err * 2.2 + (Math.random() - 0.5) * 0.25, wind: new THREE.Vector3(), teeH: BR };
  const sim = simulate(launch);
  const prof = puttProfile(len);
  shot = { launch, sim, err, ev, contact: contactName(ev, err), prof, impactT: impactTime(prof), t: 0, swingT: 0, hitDone: false, landed: true, clubSpeed: v0 };
  S.phase = 'swing';
}
function startSwing(err, ev = 0) {
  if (S.mode === 'putt') return startPutt(err, ev);
  const p = curPlayer(), club = CLUBS[S.club], sw = SWINGS[S.swing];
  const evc = clamp(ev, -1.2, 1.2), thin = Math.max(0, evc), fat = Math.max(0, -evc);
  const spd = S.speed / 100;
  const clubSpeed = p.hs * club.hs * spd * sw.pow * (1 - 0.06 * err * err) * (1 - 0.28 * fat * fat) * (0.985 + Math.random() * 0.03);
  const smash = club.smash * (1 - 0.07 * Math.min(1, err * err)) * (1 - 0.08 * thin * thin);
  const launch = {
    speed: clubSpeed * smash,
    launchDeg: Math.max(1.5, club.launch + sw.launch + (Math.random() - 0.5) * 1.2 - Math.max(0, Math.abs(err) - 0.6) * 4 - thin * 8 + fat * 3),
    spinRpm: club.spin * sw.spin * (0.92 + Math.random() * 0.16) * (1 + Math.abs(err) * 0.15) * (1 - 0.45 * Math.min(1, thin)) * (1 + 0.1 * fat),
    tiltDeg: sw.tilt + err * 20 + (Math.random() - 0.5) * 2,
    dirDeg: S.aim + sw.dir + err * 5 + (Math.random() - 0.5) * 0.8,
    wind: S.wind.clone(),
    teeH: club.tee ? 0.035 + BR : BR,
  };
  const sim = simulate(launch);
  shot = { launch, sim, err, ev, contact: contactName(ev, err), prof: FULL_PROF, impactT: impactTime(FULL_PROF), t: 0, swingT: 0, hitDone: false, landed: false, clubSpeed };
  S.phase = 'swing';
}
// 스윙 시간표 (초)
function impactTime(P) { return P.lead + P.back + P.pause + P.down; }
function swingTheta(t, P = FULL_PROF) {
  const top = P.top, fin = P.fin;
  if (t < P.lead) return 0;
  t -= P.lead;
  if (t < P.back) { const k = t / P.back; return top * DEG * (k * k * (3 - 2 * k)); }
  t -= P.back;
  if (t < P.pause) return top * DEG;
  t -= P.pause;
  if (t < P.down) { const k = t / P.down; return top * DEG * (1 - (P.top < -60 ? k * k * k : k * k)); }
  t -= P.down;
  if (t < P.follow) { const k = t / P.follow; return fin * DEG * (1 - (1 - k) * (1 - k) * (1 - k)); }
  return fin * DEG;
}

function ballAt(sim, t, out) {
  const pts = sim.pts;
  if (t >= pts[pts.length - 1].t) { const q = pts[pts.length - 1]; return out.set(q.x, q.y, q.z); }
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].t <= t) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], k = (t - a.t) / (b.t - a.t || 1);
  return out.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
}

function fmtDist(d) { return d.toFixed(1); }
function finishShot() {
  if (S.phase === 'matchend') return; // 대회 시간이 끝난 뒤 멈춘 공은 기록하지 않음
  const p = curPlayer(), sim = shot.sim, R = sim.restP;
  const surf = sim.status === 'water' ? 'water' : surfaceAt(R.x, R.z);
  let rec;
  if (S.mode === 'long') {
    const d = Math.hypot(R.x, R.z);
    if (surf === 'ob' || surf === 'water') rec = { v: null, note: 'OB · 기록 없음', surf };
    else rec = { v: d, note: ({ fairway: '페어웨이', rough: '러프', sand: '벙커', tee: '티 구역' })[surf] + ` · 캐리 ${Math.round(sim.carry)}m`, surf };
  } else {
    const d = sim.holed ? 0 : Math.hypot(R.x - HOLE.pin.x, R.z - HOLE.pin.z);
    if (S.mode === 'putt') rec = { v: d, onGreen: true, note: sim.holed ? '홀인 성공!' : (surf === 'green' ? `${PUTT.dist.toFixed(1)}m 퍼트` : '그린 밖으로 나감'), surf };
    else if (surf === 'water') rec = { v: null, note: '해저드 · 기록 없음', surf };
    else if (surf === 'ob') rec = { v: null, note: 'OB · 기록 없음', surf };
    else rec = { v: d, onGreen: surf === 'green' || sim.holed, note: sim.holed ? '홀인원!' : (surf === 'green' ? '온그린' : ({ fringe: '그린 가장자리', fairway: '페어웨이', rough: '러프', sand: '벙커', tee: '티 구역' })[surf] + ' · 그린 밖'), surf };
  }
  S.results[p.id].push(rec);
  // 배너
  $('bnName').textContent = `${meName || p.name} · ${S.turn + 1}번째 샷`;
  $('bnNum').innerHTML = rec.v == null ? '기록 없음' : (sim.holed ? (S.mode === 'putt' ? '홀인' : '홀인원') : `${S.mode === 'long' ? fmtDist(rec.v) : rec.v.toFixed(2)}<small>m</small>`);
  $('bnNote').textContent = `${rec.note} · ${shot.contact}`;
  $('banner').hidden = false;
  // 표식
  if (rec.v != null && !sim.holed) {
    const col = MARK_COLORS[S.turn % MARK_COLORS.length];
    const mk = addMarker(R, `${S.turn + 1}번째`, S.mode === 'long' ? `${fmtDist(rec.v)}m` : `${rec.v.toFixed(2)}m`, col);
    mk.position.set(R.x, 0, R.z); mk.userData.ball.position.set(0, BR, 0);
    mk.position.x += 0.0;
  }
  if (S.mode !== 'long' && rec.v != null && !sim.holed) {
    const a = pinLine.geometry.attributes.position;
    a.setXYZ(0, R.x, 0.06, R.z); a.setXYZ(1, HOLE.pin.x, 0.06, HOLE.pin.z); a.needsUpdate = true; pinLine.visible = true;
  }
  if (sim.holed) sndCup();
  $('after').hidden = false;
  $('nextBtn').textContent = S.turn + 1 >= S.order.length ? '결과 보기' : '다음 샷';
  S.phase = 'rest';
}
$('nextBtn').addEventListener('click', () => {
  if (S.phase !== 'rest') return;
  S.turn++;
  if (S.turn >= S.order.length) return showResults();
  ballMesh.visible = false;
  beginTurn();
});
function bestOf(id) {
  const arr = S.results[id] || [];
  let best = null;
  for (const r of arr) {
    if (r.v == null) continue;
    if (S.mode === 'long') { if (!best || r.v > best.v) best = r; }
    else {
      if (!best) best = r;
      else if ((r.onGreen && !best.onGreen) || (r.onGreen === best.onGreen && r.v < best.v)) best = r;
    }
  }
  return best;
}
function better(m, a, b) { // a가 b보다 좋은가
  if (!b) return true; if (!a) return false;
  if (m === 'long') return a.v > b.v;
  if (!!a.onGreen !== !!b.onGreen) return !!a.onGreen;
  return a.v < b.v;
}
function fmtRec(m, r) {
  if (!r || r.v == null) return '기록 없음';
  if (r.v === 0 && m !== 'long') return m === 'putt' ? '홀인' : '홀인원';
  return m === 'long' ? `${fmtDist(r.v)}m` : `${r.v.toFixed(2)}m`;
}
function getBoard(m) { try { const r = JSON.parse(localStorage.getItem('ceo20-golf-rank-' + m) || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
function renderBoard(ol, m, hiAt) {
  ol.innerHTML = '';
  const rows = getBoard(m);
  if (!rows.length) { ol.innerHTML = '<li><span class="n"></span><span class="nm"><small>아직 기록이 없습니다</small></span><span></span></li>'; return; }
  rows.slice(0, 20).forEach((r, i) => {
    const li = document.createElement('li'); if (hiAt && r.at === hiAt) li.className = 'me';
    const d = new Date(r.at), when = `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sub = `${r.golfer} · ${m === 'near' && !r.onGreen ? '그린 밖 · ' : ''}${when}`;
    li.innerHTML = `<span class="n">${i + 1}</span><span class="nm"></span><span class="v">${fmtRec(m, r)}</span>`;
    li.querySelector('.nm').textContent = r.name; const sm = document.createElement('small'); sm.textContent = sub; li.querySelector('.nm').appendChild(sm);
    ol.appendChild(li);
  });
}
function renderRank(ol) { renderBoard(ol, S.mode); }
function showResults() {
  $('panel').hidden = true; $('banner').hidden = true; $('shotData').hidden = true;
  const p = PLAYERS[S.pick], arr = S.results[S.pick] || [], best = bestOf(S.pick);
  $('resMode').textContent = MODE[S.mode].name + ' 결과';
  $('resTitle').textContent = best ? `최고 기록 ${fmtRec(S.mode, best)}` : '기록 없음';
  $('resSub').textContent = `${meName || '이름 없음'} · ${p.name}(${p.type})`;
  const sh = $('resShots'); sh.innerHTML = '';
  arr.forEach((r, i) => { const li = document.createElement('li'); if (best && r === best) li.className = 'best'; li.textContent = `${i + 1}번째 ${fmtRec(S.mode, r)}`; sh.appendChild(li); });
  let at = null;
  if (best) {
    at = Date.now();
    const rows = getBoard(S.mode);
    rows.push({ name: meName || '이름 없음', golfer: p.name, v: best.v, onGreen: !!best.onGreen, at });
    rows.sort((a, b) => better(S.mode, a, b) ? -1 : better(S.mode, b, a) ? 1 : a.at - b.at);
    try { localStorage.setItem('ceo20-golf-rank-' + S.mode, JSON.stringify(rows.slice(0, 50))); } catch (e) {}
    const pos = rows.findIndex(r => r.at === at) + 1;
    $('resSub').textContent += ` · 이 기기 ${pos}위`;
  }
  renderBoard($('resList'), S.mode, at);
  boardMode = S.mode;
  show('scrResult');
  S.phase = 'result';
}

/* ------------------------------------------------------------------ 카메라 */
let camMode = 'idle', camT = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
let cutNext = true;
function idleView() { camMode = 'idle'; camT = 0; cutNext = true; ballMesh.visible = false; teePeg.visible = false; aimLine.visible = false; }
function fwdVec() { const d = (shot ? shot.launch.dirDeg : S.aim) * DEG; return new THREE.Vector3(Math.sin(d), 0, -Math.cos(d)); }
function rightVec(f) { return new THREE.Vector3(-f.z, 0, f.x); }

function updateCamera(dt) {
  camT += dt;
  const aspect = camera.aspect;
  const portrait = aspect < 0.9;
  let k = 1 - Math.exp(-dt * 3.2);
  const a = S.aim * DEG, f = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), rt = rightVec(f);
  if (camMode === 'idle') {
    const ang = camT * 0.05;
    const c = S.mode === 'near' ? new THREE.Vector3(0, 0, -95) : S.mode === 'putt' ? new THREE.Vector3(0, 0, -11) : new THREE.Vector3(0, 0, -160);
    if (S.mode === 'putt') wantPos.set(c.x + Math.sin(ang) * 38, 14, c.z + Math.cos(ang) * 38);
    else wantPos.set(c.x + Math.sin(ang) * 120, 38, c.z + Math.cos(ang) * 160 + 60);
    wantLook.copy(c);
    k = 1 - Math.exp(-dt * 1.2);
  } else if (camMode === 'address' || camMode === 'swing') {
    // 공 뒤쪽 (목표 반대편), 선수 오른쪽에서 보는 장면
    const back = portrait ? 6.2 : 4.6, h = portrait ? 1.75 : 1.55;
    wantPos.copy(f).multiplyScalar(-back).addScaledVector(rt, portrait ? 0.15 : 0.5); wantPos.y = h;
    wantLook.copy(f).multiplyScalar(S.mode === 'near' ? 135 : 120).addScaledVector(rt, -2); wantLook.y = -12;
    if (S.mode === 'putt') {
      wantPos.copy(f).multiplyScalar(portrait ? -5.4 : -4.2).addScaledVector(rt, 0.7); wantPos.y = portrait ? 2.9 : 2.3;
      wantLook.copy(f).multiplyScalar(PUTT.dist * 0.75); wantLook.y = -0.6;
    }
    if (camMode === 'swing') k = 1 - Math.exp(-dt * 6);
  } else if (camMode === 'flight') {
    const sim = shot.sim; const b = ballMesh.position; const t = shot.t;
    const sf = fwdVec(), sr = rightVec(sf);
    if (S.mode === 'putt') {
      const P = HOLE.pin, toP = new THREE.Vector3(P.x - b.x, 0, P.z - b.z), dP = toP.length();
      const g0 = clamp((t - 0.4) / 2.5, 0, 1);
      wantPos.copy(b).addScaledVector(sf, -lerp(4.6, 3.2, g0)); wantPos.y = lerp(2.3, 1.6, g0);
      wantLook.set(lerp(b.x, P.x, 0.5), 0, lerp(b.z, P.z, 0.5));
      if (dP < 3) wantLook.set(P.x, 0, P.z);
      k = 1 - Math.exp(-dt * 2.2);
    } else if (t < 1.5) {
      // 티 카메라에서 공을 따라 고개를 든다
      wantPos.copy(camPos);
      wantLook.lerpVectors(camLook, b, clamp(t / 1.2, 0, 1) * 0.5);
      k = 1 - Math.exp(-dt * 4);
    } else {
      const L = sim.landP;
      if (S.mode === 'near') {
        const P = NEAR.pin;
        wantPos.set(P.x, 0, P.z).addScaledVector(sf, 24).addScaledVector(sr, 9); wantPos.y = 6.5;
        wantLook.lerpVectors(new THREE.Vector3(P.x, 0.5, P.z), b, 0.5);
      } else {
        wantPos.set(clamp(L.x * 0.35, -14, 14) + (L.x > 0 ? -8 : 8), 6.5, L.z - 38);
        wantLook.lerpVectors(L, b, 0.6); wantLook.y = Math.min(wantLook.y, 25);
      }
      if (cutNext) { camPos.copy(wantPos); camLook.copy(wantLook); cutNext = false; }
      k = 1 - Math.exp(-dt * 5);
    }
  } else if (camMode === 'rest') {
    const R = shot.sim.restP, sf = fwdVec(), sr = rightVec(sf);
    if (S.mode !== 'long') {
      const P = HOLE.pin, mid = new THREE.Vector3().addVectors(R, P).multiplyScalar(0.5);
      const d = Math.max(3, R.distanceTo(new THREE.Vector3(P.x, BR, P.z)));
      wantPos.copy(mid).addScaledVector(sf, -(d * 0.7 + 3)).addScaledVector(sr, d * 0.3 + 1.5); wantPos.y = d * 1.0 + 3.5;
      wantLook.copy(mid);
    } else {
      wantPos.copy(R).addScaledVector(sf, -11).addScaledVector(sr, R.x > 0 ? -4 : 4); wantPos.y = 4.5;
      wantLook.copy(R).addScaledVector(sf, 2); wantLook.y = 0.8;
    }
    k = 1 - Math.exp(-dt * 1.8);
  }
  if (cutNext && camMode !== 'flight') { camPos.copy(wantPos); camLook.copy(wantLook); cutNext = false; }
  camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  const tf = portrait ? 58 : 46;
  if (Math.abs(camera.fov - tf) > 0.1) { camera.fov = tf; camera.updateProjectionMatrix(); }
}

/* ------------------------------------------------------------------ 루프 */
const tracerArr = tracerGeo.attributes.position.array;
const tmpB = new THREE.Vector3();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  timingTick(now);
  if (S.phase === 'swing' && shot) {
    shot.swingT += dt;
    poseGolfer(GF, swingTheta(shot.swingT, shot.prof));
    camMode = 'swing';
    if (!shot.hitDone && shot.swingT >= shot.impactT) {
      shot.hitDone = true; sndHit(S.mode === 'putt' ? 0.25 : clamp(shot.clubSpeed / 45, 0.4, 1.1), curClub().tee || (S.mode !== 'putt' && S.club === 1));
      teePeg.visible = !!curClub().tee; // 티는 남김
      const L = shot.launch;
      const labs = document.querySelectorAll('.shotdata span'), putt = S.mode === 'putt';
      labs[1].textContent = putt ? '세기' : '발사각'; labs[2].textContent = putt ? '맞은 곳' : '스핀';
      $('dSpeed').textContent = putt ? `${L.speed.toFixed(2)}m/s` : `${(L.speed * 3.6).toFixed(0)}km/h`;
      $('dLaunch').textContent = putt ? `${S.puttLen.toFixed(1)}m` : `${L.launchDeg.toFixed(1)}°`;
      $('dSpin').textContent = putt ? shot.contact : `${Math.round(L.spinRpm)}`;
      $('dLabel').textContent = S.mode === 'long' ? '비거리' : '홀까지';
      $('dDist').textContent = '-';
      $('shotData').hidden = false;
      S.phase = 'flight'; camMode = 'flight'; cutNext = true; shot.t = 0;
    }
  } else if (S.phase === 'flight' && shot) {
    shot.swingT += dt; shot.t += dt;
    poseGolfer(GF, swingTheta(shot.swingT, shot.prof));
    const sim = shot.sim;
    ballAt(sim, shot.t, tmpB); ballMesh.position.copy(tmpB);
    // 궤적 선
    let n = 0;
    for (const q of sim.pts) { if (q.t > shot.t || n >= tracerMax - 1) break; tracerArr[n * 3] = q.x; tracerArr[n * 3 + 1] = q.y; tracerArr[n * 3 + 2] = q.z; n++; }
    tracerArr[n * 3] = tmpB.x; tracerArr[n * 3 + 1] = tmpB.y; tracerArr[n * 3 + 2] = tmpB.z; n++;
    tracerGeo.setDrawRange(0, n); tracerGeo.attributes.position.needsUpdate = true;
    if (!shot.landed && shot.t >= sim.landT) { shot.landed = true; sndThud(0.6); }
    $('dDist').textContent = S.mode === 'long' ? `${Math.hypot(tmpB.x, tmpB.z).toFixed(0)}m` : `${Math.hypot(tmpB.x - HOLE.pin.x, tmpB.z - HOLE.pin.z).toFixed(1)}m`;
    shadowFocus(tmpB.x, tmpB.z, shot.t < 1 ? 10 : 22);
    if (shot.t >= sim.endT + 0.3) { camMode = 'rest'; finishShot(); }
  } else if (S.phase === 'rest' && shot) {
    shot.swingT += dt; poseGolfer(GF, swingTheta(shot.swingT, shot.prof));
  }
  // 공이 너무 작아 안 보이지 않게
  if (ballMesh.visible) { const d = camera.position.distanceTo(ballMesh.position); ballMesh.scale.setScalar(Math.max(1, d * 0.0032 / BR)); }
  for (const m of markers.children) { const b = m.userData.ball; const d = camera.position.distanceTo(m.position); b.scale.setScalar(Math.max(1, d * 0.0028 / BR)); }
  // 깃발 펄럭임
  if (flagMesh && pinGroup.visible) {
    const pa = flagMesh.geometry.attributes.position, base = flagMesh.userData.base, tt = now / 1000;
    for (let i = 0; i < pa.count; i++) { const x = base[i * 3]; pa.setZ(i, Math.sin(x * 9 - tt * 6) * 0.04 * (x / 0.55)); }
    pa.needsUpdate = true; flagMesh.geometry.computeVertexNormals();
    const wa = Math.atan2(S.wind.x, S.wind.z); flagMesh.rotation.y = wa - Math.PI / 2;
  }
  if (S.phase === 'menu' || S.phase === 'result') shadowFocus(0, -40, 30);
  updateCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
setHole('long');
idleView();

/* ------------------------------------------------------------------ 다 함께 게임 대회 (?live=long|near|putt) */
function startMatchRound(info) {
  clearRound();
  meName = info.name || meName;
  S.shots = 9999; S.order = []; for (let k = 0; k < S.shots; k++) S.order.push(S.pick);
  S.turn = 0; S.results = {}; S.results[S.pick] = [];
  // 같은 대회 참가자는 같은 퍼트 거리·경사·바람으로 겨룸
  const r = rng(MATCH.seed(info.seed + S.mode)), orig = Math.random;
  Math.random = r;
  try { if (S.mode === 'putt') newPutt(); newWind(); } finally { Math.random = orig; }
  windUI();
  show(null);
  $('info').hidden = false; $('panel').hidden = false;
  S.club = 0; S.aim = 0; S.swing = 0;
  $('modeName').textContent = MODE[S.mode].name;
  beginTurn();
}
function endMatchRound() {
  const best = bestOf(S.pick), p = PLAYERS[S.pick];
  const n = (S.results[S.pick] || []).length;
  S.phase = 'matchend';
  $('panel').hidden = true; $('banner').hidden = true; $('shotData').hidden = true;
  if (!best) return { k: null, txt: '기록 없음', sub: `${p.name} · ${n}샷` };
  let k;
  if (S.mode === 'long') k = best.v;
  else k = (best.onGreen ? 10000 : 0) + (1000 - best.v);
  const sub = `${p.name} · ${n}샷 중 최고` + (S.mode === 'near' && !best.onGreen ? ' · 그린 밖' : '');
  return { k, txt: fmtRec(S.mode, best), sub };
}
if (MATCH && ['long', 'near', 'putt'].includes(MATCH.game)) {
  setHole(MATCH.game);
  buildPlayers();
  show(null);
  MATCH.init({
    extra: $('players'), extraLabel: '내가 칠 선수',
    extraValue: () => PLAYERS[S.pick].name,
    onStart: startMatchRound,
    onEnd: endMatchRound,
  });
}
requestAnimationFrame((t) => { last = t; $('loading').classList.add('hide'); frame(t); });
window.__golf = { S, simulate, CLUBS, PLAYERS, expectedCarry, surfaceAt };
