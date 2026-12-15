// 드론 풍선 맞히기 — 60초 점수 대결 (three.js)
import * as THREE from 'three';
import { Sky } from '../golf/lib/Sky.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const GAME_TIME = 60;
const MATCH = window.Match && window.Match.active ? window.Match : null;
const FIELD_R = 95;

/* ------------------------------------------------------------------ 기종 */
// 실제 기종을 본뜬 게임용 드론. 능력치는 게임 밸런스용 값
const DRONES = [
  { id: 'kr', country: '한국', name: '동문호 K-6', desc: '동문회 이름을 붙인 육각 드론 (가상 기종)', kind: 'hex', body: 0x1b2c52, accent: 0xb39256, spd: 17, turn: 2.1, climb: 7, rate: 4.5 },
  { id: 'cn', country: '중국', name: 'DJI 매빅 4 프로형', desc: '접이식 촬영 드론 모티브', kind: 'fold', body: 0x6a6e74, accent: 0x2a2d31, spd: 18, turn: 2.0, climb: 6, rate: 4 },
  { id: 'us', country: '미국', name: '스카이디오 X10형', desc: '자율비행 점검 드론 모티브', kind: 'x10', body: 0x2b2f36, accent: 0xdedcd6, spd: 17, turn: 2.4, climb: 7, rate: 4 },
  { id: 'fr', country: '프랑스', name: '패럿 아나피 Ai형', desc: '가볍고 날렵한 촬영 드론 모티브', kind: 'slim', body: 0x4a5048, accent: 0xc6c2b6, spd: 15, turn: 2.7, climb: 6, rate: 4.5 },
  { id: 'jp', country: '일본', name: '소니 에어픽 S1형', desc: '대형 영화 촬영 드론 모티브', kind: 'big', body: 0x1f2125, accent: 0x8a8d92, spd: 21, turn: 1.7, climb: 8, rate: 3.5 },
  { id: 'de', country: '독일', name: '트리니티 프로형', desc: '수직이착륙 고정익 측량기 모티브', kind: 'vtol', body: 0xe9e7e1, accent: 0x2f4a6a, spd: 25, turn: 1.4, climb: 5, rate: 3 },
];
const MAX = { spd: 25, turn: 2.7, climb: 8, rate: 5 };

let pick = 0;
try { pick = clamp(parseInt(localStorage.getItem('drone-pick') || '0', 10) || 0, 0, DRONES.length - 1); } catch (e) {}
let pilot = '';
try { pilot = localStorage.getItem('drone-pilot') || ''; } catch (e) {}

/* ------------------------------------------------------------------ 렌더러 */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.6;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 6000);

const sunDir = new THREE.Vector3().setFromSphericalCoords(1, (90 - 32) * DEG, 140 * DEG);
const sky = new Sky();
sky.scale.setScalar(5000);
const su = sky.material.uniforms;
su.turbidity.value = 4; su.rayleigh.value = 1.8; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8;
su.sunPosition.value.copy(sunDir);
scene.add(sky);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const s2 = new Sky(); s2.scale.setScalar(1000); s2.material.uniforms.sunPosition.value.copy(sunDir);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) s2.material.uniforms[k].value = su[k].value;
  env.add(s2);
  const g = new THREE.Mesh(new THREE.CircleGeometry(900, 32), new THREE.MeshBasicMaterial({ color: 0x2c3a1c }));
  g.rotation.x = -Math.PI / 2; g.position.y = -10; env.add(g);
  scene.environment = pm.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.5;
}
scene.fog = new THREE.Fog(0xbac6cf, 160, 900);

const sun = new THREE.DirectionalLight(0xfff1dc, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const SH = 26;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 300 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xc6d8f0, 0x3b4a22, 0.6));
function shadowFocus(p) {
  sun.target.position.set(p.x, 0, p.z);
  sun.position.set(p.x + sunDir.x * 150, sunDir.y * 150, p.z + sunDir.z * 150);
}

/* ---------- 텍스처 */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(repeat, repeat);
  return t;
}
const grass = canvasTex(512, (g, S) => {
  const r = rng(5);
  g.fillStyle = '#4f7029'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 30000; i++) {
    const x = r() * S, y = r() * S, len = 5 * (0.4 + r()), a = -Math.PI / 2 + (r() - 0.5) * 0.9;
    g.strokeStyle = `hsl(${86 + (r() - 0.5) * 14},${44 + (r() - 0.5) * 14}%,${30 + (r() - 0.5) * 16}%)`;
    g.globalAlpha = 0.35 + r() * 0.5; g.lineWidth = 0.6 + r() * 0.9;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  g.globalAlpha = 1;
}, 90);
// 잔디 깎은 줄무늬
const stripes = canvasTex(256, (g, S) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#dfe6d2'; g.fillRect(i * S / 8, 0, S / 8, S); }
}, 1);
stripes.repeat.set(12, 1);

/* ---------- 지형 */
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // 경기장 (줄무늬 잔디 원)
  const field = new THREE.Mesh(new THREE.CircleGeometry(FIELD_R + 8, 64),
    new THREE.MeshStandardMaterial({ map: grass, color: 0xffffff, roughness: 0.95 }));
  field.rotation.x = -Math.PI / 2; field.position.y = 0.01; field.receiveShadow = true;
  const fm = new THREE.Mesh(new THREE.CircleGeometry(FIELD_R + 8, 64),
    new THREE.MeshBasicMaterial({ map: stripes, transparent: true, opacity: 0.08, depthWrite: false }));
  fm.rotation.x = -Math.PI / 2; fm.position.y = 0.02;
  scene.add(field, fm);
  // 경계선 (흰 줄 + 깃대)
  const ring = new THREE.Mesh(new THREE.RingGeometry(FIELD_R + 7.7, FIELD_R + 8, 128),
    new THREE.MeshBasicMaterial({ color: 0xf2efe6 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
  const poleM = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 });
  const flagM = [new THREE.MeshStandardMaterial({ color: 0x1b2c52, roughness: 0.9, side: THREE.DoubleSide }),
                 new THREE.MeshStandardMaterial({ color: 0xb39256, roughness: 0.9, side: THREE.DoubleSide })];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, x = Math.sin(a) * (FIELD_R + 8), z = Math.cos(a) * (FIELD_R + 8);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 6), poleM); p.position.set(x, 3, z); p.castShadow = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), flagM[i % 2]); f.position.set(x + 0.7 * Math.cos(a), 5.5, z - 0.7 * Math.sin(a)); f.rotation.y = a + Math.PI / 2;
    scene.add(p, f);
  }
  // 이륙장
  const pad = canvasTex(256, (g, S) => {
    g.fillStyle = '#1b2c52'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#b39256'; g.lineWidth = 8; g.beginPath(); g.arc(S / 2, S / 2, S * 0.38, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d6c095'; g.font = `900 ${S * 0.42}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', S / 2, S / 2 + 6);
  });
  pad.wrapS = pad.wrapT = THREE.ClampToEdgeWrapping;
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ map: pad, roughness: 0.9 }));
  pm.rotation.x = -Math.PI / 2; pm.position.y = 0.04; pm.receiveShadow = true; scene.add(pm);
  // 숲
  const r = rng(9);
  const trunk = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 });
  const leafM = [0x2f4a22, 0x3a5527, 0x284020].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
  const tGeo = new THREE.CylinderGeometry(0.25, 0.35, 3, 6), cGeo = new THREE.ConeGeometry(2.6, 7, 7), sGeo = new THREE.IcosahedronGeometry(3, 0);
  for (let i = 0; i < 180; i++) {
    const a = r() * Math.PI * 2, d = FIELD_R + 22 + r() * 80, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.8 + r() * 0.9;
    const t = new THREE.Mesh(tGeo, trunk); t.position.set(x, 1.5 * s, z); t.scale.setScalar(s);
    const c = new THREE.Mesh(r() < 0.6 ? cGeo : sGeo, leafM[i % 3]); c.position.set(x, (r() < 0.6 ? 6 : 5.5) * s, z); c.scale.setScalar(s); c.rotation.y = r() * 6;
    c.castShadow = true; scene.add(t, c);
  }
  // 먼 산
  const hillM = new THREE.MeshStandardMaterial({ color: 0x5d6f5a, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + r(), d = 520 + r() * 120;
    const h = new THREE.Mesh(new THREE.ConeGeometry(120 + r() * 80, 60 + r() * 70, 8), hillM);
    h.position.set(Math.sin(a) * d, 20, Math.cos(a) * d); scene.add(h);
  }
}

/* ------------------------------------------------------------------ 드론 모델 */
const mStd = (c, r = 0.55, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const bladeM = mStd(0x1a1a1a, 0.6), discM = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
function rotor(r, dark) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(cyl(0.035, 0.035, 0.05, dark, 10));
  const b = box(r * 2, 0.008, 0.045, bladeM); spin.add(b);
  const b2 = b.clone(); b2.rotation.y = Math.PI / 2; spin.add(b2);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 24), discM); disc.rotation.x = -Math.PI / 2;
  g.add(spin, disc); g.userData.spin = spin;
  return g;
}
function arm(g, ang, len, y, r, armM, dark, motorH = 0.07) {
  // ang: 0 = 앞(-z), 시계방향
  const x = Math.sin(ang) * len, z = -Math.cos(ang) * len;
  const a = box(0.05, 0.04, len, armM); a.position.set(x / 2, y, z / 2); a.rotation.y = -ang; g.add(a);
  const m = cyl(0.05, 0.055, motorH, dark, 12); m.position.set(x, y + motorH / 2, z); g.add(m);
  const ro = rotor(r, dark); ro.position.set(x, y + motorH + 0.02, z); g.add(ro);
  g.userData.rotors.push(ro.userData.spin);
}
function camPod(g, z, y, m) {
  const c = box(0.12, 0.1, 0.1, m); c.position.set(0, y, z); g.add(c);
  const l = cyl(0.035, 0.035, 0.03, mStd(0x0c0c0c, 0.2, 0.4)); l.rotation.x = Math.PI / 2; l.position.set(0, y, z - 0.065); g.add(l);
}
function buildDrone(d) {
  const g = new THREE.Group(); g.userData.rotors = [];
  const B = mStd(d.body), A = mStd(d.accent), dark = mStd(0x1c1d20, 0.5, 0.3);
  switch (d.kind) {
    case 'hex': {
      const b = cyl(0.26, 0.26, 0.14, B, 6); b.position.y = 0.1; g.add(b);
      const band = cyl(0.27, 0.27, 0.03, A, 6); band.position.y = 0.1; g.add(band);
      const top = cyl(0.12, 0.18, 0.06, A, 6); top.position.y = 0.2; g.add(top);
      for (let i = 0; i < 6; i++) arm(g, i * Math.PI / 3 + Math.PI / 6, 0.62, 0.12, 0.22, B, dark);
      camPod(g, -0.22, 0.0, dark);
      for (const s of [-1, 1]) { const k = box(0.03, 0.03, 0.5, A); k.position.set(s * 0.2, -0.12, 0); g.add(k); const l = box(0.025, 0.2, 0.025, A); l.position.set(s * 0.2, -0.03, 0); g.add(l); }
      break;
    }
    case 'fold': {
      const b = box(0.26, 0.13, 0.5, B); b.position.y = 0.1; g.add(b);
      const t = box(0.2, 0.04, 0.3, A); t.position.set(0, 0.18, 0.04); g.add(t);
      arm(g, 40 * DEG, 0.42, 0.13, 0.21, B, dark); arm(g, -40 * DEG, 0.42, 0.13, 0.21, B, dark);
      arm(g, 140 * DEG, 0.4, 0.06, 0.21, B, dark); arm(g, -140 * DEG, 0.4, 0.06, 0.21, B, dark);
      camPod(g, -0.3, 0.06, dark);
      break;
    }
    case 'x10': {
      const b = box(0.3, 0.12, 0.46, B); b.position.y = 0.1; g.add(b);
      for (const [x, z] of [[0, -0.2], [0, 0.2], [0.13, 0], [-0.13, 0]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), A); s.position.set(x, 0.18, z); g.add(s); }
      for (const a of [45, -45, 135, -135]) arm(g, a * DEG, 0.45, 0.1, 0.21, B, dark);
      camPod(g, -0.28, 0.04, A);
      break;
    }
    case 'slim': {
      const b = box(0.16, 0.1, 0.56, B); b.position.y = 0.1; g.add(b);
      const s = box(0.12, 0.03, 0.3, A); s.position.set(0, 0.16, 0.05); g.add(s);
      arm(g, 32 * DEG, 0.38, 0.11, 0.19, B, dark); arm(g, -32 * DEG, 0.38, 0.11, 0.19, B, dark);
      arm(g, 148 * DEG, 0.38, 0.11, 0.19, B, dark); arm(g, -148 * DEG, 0.38, 0.11, 0.19, B, dark);
      camPod(g, -0.32, 0.1, dark);
      break;
    }
    case 'big': {
      const b = box(0.4, 0.16, 0.52, B); b.position.y = 0.12; g.add(b);
      const t = box(0.32, 0.05, 0.4, A); t.position.set(0, 0.22, 0); g.add(t);
      for (const a of [45, -45, 135, -135]) arm(g, a * DEG, 0.66, 0.16, 0.32, B, dark, 0.09);
      camPod(g, -0.2, -0.06, dark);
      for (const s of [-1, 1]) { const l = box(0.03, 0.3, 0.03, A); l.position.set(s * 0.18, -0.06, 0); l.rotation.z = s * 0.25; g.add(l); const k = box(0.04, 0.03, 0.46, A); k.position.set(s * 0.22, -0.2, 0); g.add(k); }
      break;
    }
    case 'vtol': {
      const f = box(0.18, 0.14, 0.95, B); f.position.y = 0.1; g.add(f);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), B); nose.scale.set(0.9, 0.7, 1.4); nose.position.set(0, 0.1, -0.48); g.add(nose);
      const w = box(2.2, 0.035, 0.36, B); w.position.set(0, 0.15, 0.02); g.add(w);
      for (const s of [-1, 1]) {
        const tip = box(0.32, 0.036, 0.37, A); tip.position.set(s * 0.95, 0.152, 0.02); g.add(tip);
        const bm = box(0.05, 0.05, 1.15, A); bm.position.set(s * 0.45, 0.12, 0.02); g.add(bm);
        const fin = box(0.02, 0.2, 0.16, B); fin.position.set(s * 0.45, 0.22, 0.55); g.add(fin);
        for (const z of [-0.55, 0.59]) { const ro = rotor(0.2, dark); ro.position.set(s * 0.45, 0.2, z); g.add(ro); g.userData.rotors.push(ro.userData.spin); }
      }
      const tail = box(0.95, 0.02, 0.12, B); tail.position.set(0, 0.32, 0.55); g.add(tail);
      break;
    }
  }
  g.traverse(o => { if (o.isMesh && o.material !== discM) o.castShadow = true; });
  g.scale.setScalar(1.5);
  return g;
}

/* ------------------------------------------------------------------ 표적 */
const BAL_COLORS = [0xb8433a, 0x2e5a8f, 0xece8df, 0x3f7a56, 0x7a4f8f];
const balGeo = new THREE.SphereGeometry(1, 20, 16);
const knotGeo = new THREE.ConeGeometry(0.14, 0.22, 8);
const strM = new THREE.LineBasicMaterial({ color: 0xe8e4da });
const boardTex = canvasTex(256, (g, S) => {
  const c = S / 2, cols = ['#1b2c52', '#f3efe6', '#b8433a', '#f3efe6', '#b8433a'];
  g.fillStyle = '#f3efe6'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.beginPath(); g.arc(c, c, c * (1 - i * 0.18), 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#0b172f'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.stroke();
});
boardTex.wrapS = boardTex.wrapT = THREE.ClampToEdgeWrapping;
const BOARD_R = 1.7, BULL_R = BOARD_R * 0.28;

const targets = [];
function spawnPos(minY, maxY) {
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * Math.PI * 2, d = rand(14, FIELD_R - 4);
    const p = new THREE.Vector3(Math.sin(a) * d, rand(minY, maxY), Math.cos(a) * d);
    if (drone && p.distanceTo(drone.pos) < 16) continue;
    if (targets.some(t => t.alive && t.home.distanceTo(p) < 5)) continue;
    return p;
  }
  return new THREE.Vector3(rand(-60, 60), rand(minY, maxY), rand(-60, 60));
}
function makeBalloon(gold) {
  const col = gold ? 0xc9a55a : BAL_COLORS[(Math.random() * BAL_COLORS.length) | 0];
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: gold ? 0.35 : 0.5, metalness: gold ? 0.35 : 0 });
  const g = new THREE.Group();
  const r = gold ? 0.85 : 1.1;
  const s = new THREE.Mesh(balGeo, m); s.scale.set(r, r * 1.18, r); s.castShadow = true; g.add(s);
  const k = new THREE.Mesh(knotGeo, m); k.position.y = -r * 1.18 - 0.05; g.add(k);
  const pts = []; for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.9) * 0.08, -r * 1.2 - i * 0.28, 0));
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), strM));
  const home = spawnPos(gold ? 6 : 3, gold ? 24 : 20);
  g.position.copy(home);
  scene.add(g);
  return { type: gold ? 'gold' : 'bal', obj: g, home, r: r * 1.12, color: col, alive: true, ph: Math.random() * 6, orbit: gold ? rand(5, 9) : 0, dir: Math.random() < 0.5 ? 1 : -1, pts: gold ? 30 : 10 };
}
function makeBoard() {
  const g = new THREE.Group();
  const home = spawnPos(3, 9);
  const pole = cyl(0.08, 0.1, home.y, mStd(0xd8d2c4, 0.7), 8); pole.position.y = -home.y / 2; pole.castShadow = true; g.add(pole);
  const back = cyl(BOARD_R + 0.06, BOARD_R + 0.06, 0.08, mStd(0x3a2e22, 0.9), 32); back.rotation.x = Math.PI / 2; back.position.z = -0.05; g.add(back);
  const face = new THREE.Mesh(new THREE.CircleGeometry(BOARD_R, 40), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.9 }));
  face.position.z = 0.0; g.add(face);
  g.position.copy(home);
  // 경기장 가운데 쪽을 보게
  g.lookAt(new THREE.Vector3(0, home.y, 0));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
  return { type: 'board', obj: g, home, r: BOARD_R, n, alive: true, pts: 20 };
}
function clearTargets() { for (const t of targets) scene.remove(t.obj); targets.length = 0; }
function fillTargets() {
  const cnt = { bal: 0, gold: 0, board: 0 };
  for (const t of targets) if (t.alive) cnt[t.type]++;
  while (cnt.bal++ < 14) targets.push(makeBalloon(false));
  while (cnt.gold++ < 3) targets.push(makeBalloon(true));
  while (cnt.board++ < 4) targets.push(makeBoard());
}

/* ------------------------------------------------------------------ 효과 */
const confetti = [];
const cGeo = new THREE.PlaneGeometry(0.18, 0.12);
function burst(p, color, n = 16) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    const c = new THREE.Mesh(cGeo, m);
    c.position.copy(p);
    c.userData.v = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(3, 7));
    c.userData.w = new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8));
    c.userData.life = rand(0.9, 1.4);
    scene.add(c); confetti.push(c);
  }
}
const splatM = new THREE.MeshBasicMaterial({ color: 0xd6a73e });
const splatGeo = new THREE.CircleGeometry(0.22, 12);
function popText(worldP, txt, sub) {
  const v = worldP.clone().project(camera);
  if (v.z > 1) return;
  const el = document.createElement('div'); el.className = 'pop';
  el.style.left = ((v.x + 1) / 2 * 100) + '%'; el.style.top = ((1 - v.y) / 2 * 100) + '%';
  el.innerHTML = txt + (sub ? `<small>${sub}</small>` : '');
  $('pops').appendChild(el); setTimeout(() => el.remove(), 950);
}

/* ---------- 소리 (짧은 효과음, 합성) */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); }
function noise(dur, freq, vol, q = 1) {
  if (!AC) return;
  const n = AC.sampleRate * dur | 0, buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = AC.createBufferSource(); s.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
}
function tone(freq, dur, vol) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
}
const sShot = () => noise(0.08, 900, 0.18, 0.8);
const sPop = () => noise(0.16, 2400, 0.5, 0.6);
const sThud = () => noise(0.12, 300, 0.5, 1.2);

/* ------------------------------------------------------------------ 상태 */
let drone = null;           // { def, obj, pos, vel, yaw, vy, rotors }
const shots = [];
let state = 'menu';         // menu | count | play | end
let tLeft = GAME_TIME, score = 0, combo = 0, lastHit = -9, fired = 0, hits = 0, clock = 0, fireCd = 0, countT = 0;
const shotGeo = new THREE.SphereGeometry(0.13, 10, 8);
const shotM = new THREE.MeshStandardMaterial({ color: 0xd6a73e, roughness: 0.5 });

function setDrone(i) {
  if (drone) scene.remove(drone.obj);
  const def = DRONES[i];
  const obj = buildDrone(def);
  scene.add(obj);
  drone = { def, obj, pos: new THREE.Vector3(0, 0.3, 6), vel: new THREE.Vector3(), yaw: 0, vy: 0, tilt: 0, roll: 0 };
  obj.position.copy(drone.pos);
}

/* ---------- 입력 */
const input = { sx: 0, sy: 0, up: 0, dn: 0, fire: false, key: {} };
{
  const zone = $('stickZone'), stick = $('stick'), knob = $('knob');
  let pid = null, cx = 0, cy = 0;
  const R = () => stick.clientWidth / 2;
  const home = () => { stick.style.left = ''; stick.style.top = ''; stick.style.bottom = ''; };
  zone.addEventListener('pointerdown', e => {
    if (pid !== null) return; pid = e.pointerId; zone.setPointerCapture(pid); audio();
    const zr = zone.getBoundingClientRect(), r = R();
    cx = e.clientX; cy = e.clientY;
    stick.style.left = (cx - zr.left - r) + 'px'; stick.style.top = (cy - zr.top - r) + 'px'; stick.style.bottom = 'auto';
    move(e);
  });
  const move = e => {
    if (e.pointerId !== pid) return;
    const r = R() * 0.8; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy);
    if (l > r) { dx *= r / l; dy *= r / l; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    input.sx = dx / r; input.sy = -dy / r;
  };
  const end = e => { if (e.pointerId !== pid) return; pid = null; input.sx = input.sy = 0; knob.style.transform = ''; home(); };
  zone.addEventListener('pointermove', move);
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  const hold = (el, k) => {
    const on = e => { e.preventDefault(); audio(); el.setPointerCapture(e.pointerId); input[k] = 1; el.classList.add('on'); };
    const off = () => { input[k] = 0; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  hold($('upBtn'), 'up'); hold($('dnBtn'), 'dn'); hold($('fireBtn'), 'fire');
  addEventListener('keydown', e => { input.key[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && state !== 'menu') e.preventDefault(); audio(); });
  addEventListener('keyup', e => { input.key[e.code] = false; });
  addEventListener('blur', () => { input.key = {}; input.fire = input.up = input.dn = 0; });
}
function readInput() {
  const k = input.key;
  let sx = input.sx, sy = input.sy, up = input.up, dn = input.dn, fire = !!input.fire;
  if (k.ArrowLeft || k.KeyA) sx = -1; if (k.ArrowRight || k.KeyD) sx = 1;
  if (k.ArrowUp || k.KeyW) sy = 1; if (k.ArrowDown || k.KeyS) sy = -1;
  if (k.KeyR || k.KeyE || k.PageUp) up = 1; if (k.KeyF || k.KeyQ || k.PageDown) dn = 1;
  if (k.Space || k.Enter) fire = true;
  return { sx, sy, up, dn, fire };
}

/* ---------- 조준 보조: 앞쪽 원뿔 안에서 가장 가까운 표적 쪽으로 */
const _fwd = new THREE.Vector3(), _to = new THREE.Vector3();
function forward(out = _fwd) { return out.set(-Math.sin(drone.yaw), 0, -Math.cos(drone.yaw)); }
function muzzle() { return drone.pos.clone().addScaledVector(forward(new THREE.Vector3()), 0.9).add(new THREE.Vector3(0, -0.05, 0)); }
function aimTarget() {
  const f = forward(), m = muzzle();
  let best = null, bs = Infinity;
  for (const t of targets) {
    if (!t.alive) continue;
    _to.copy(t.obj.position).sub(m);
    const d = _to.length(); if (d > 75 || d < 2) continue;
    const hd = Math.hypot(_to.x, _to.z);
    const cosH = (_to.x * f.x + _to.z * f.z) / (hd || 1);
    if (cosH < Math.cos(9 * DEG)) continue;
    if (Math.abs(Math.atan2(_to.y, hd)) > 40 * DEG) continue;
    if (t.type === 'board' && t.n.dot(_to) > 0) continue; // 과녁 뒷면
    const s = d * (2 - cosH);
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}
const SHOT_V = 70, SHOT_G = 4;
function aimDir(t) {
  const m = muzzle(), f = forward(new THREE.Vector3());
  if (!t) return f;
  const p = t.obj.position.clone();
  const d = p.distanceTo(m), tf = d / SHOT_V;
  p.y += 0.5 * SHOT_G * tf * tf;   // 낙차 보정
  const dir = p.sub(m).normalize();
  // 좌우는 기체 방향 + 약간만 보정
  const blend = 0.85;
  const hx = dir.x * blend + f.x * (1 - blend), hz = dir.z * blend + f.z * (1 - blend);
  return new THREE.Vector3(hx, dir.y, hz).normalize();
}
function fire() {
  const t = aimTarget(), dir = aimDir(t), m = muzzle();
  const s = new THREE.Mesh(shotGeo, shotM); s.position.copy(m); scene.add(s);
  shots.push({ obj: s, v: dir.multiplyScalar(SHOT_V).add(drone.vel.clone().multiplyScalar(0.5)), life: 1.6, prev: m.clone() });
  fired++; sShot();
}

/* ---------- 명중 처리 */
function addScore(t, base, where, sub) {
  combo = (clock - lastHit < 2) ? combo + 1 : 1; lastHit = clock;
  const bonus = Math.min(combo - 1, 4) * 5;
  score += base + bonus; hits++;
  popText(where, '+' + (base + bonus), combo > 1 ? `연속 ${combo}` : sub);
}
const _seg = new THREE.Vector3(), _w = new THREE.Vector3();
function segSphere(a, b, c, r) {
  _seg.subVectors(b, a); _w.subVectors(c, a);
  const L = _seg.lengthSq(); let t = L ? clamp(_w.dot(_seg) / L, 0, 1) : 0;
  return a.clone().addScaledVector(_seg, t).distanceTo(c) <= r;
}
function hitTest(s) {
  const a = s.prev, b = s.obj.position;
  for (const t of targets) {
    if (!t.alive) continue;
    if (t.type === 'board') {
      const c = t.obj.position, n = t.n;
      const da = _w.subVectors(a, c).dot(n), db = _w.subVectors(b, c).dot(n);
      if (da >= 0 && db < 0) {
        const k = da / (da - db), p = a.clone().lerp(b, k), off = p.distanceTo(c);
        if (off <= BOARD_R) {
          const bull = off <= BULL_R;
          const sp = new THREE.Mesh(splatGeo, splatM); sp.position.copy(t.obj.worldToLocal(p.clone())); sp.position.z = 0.02; t.obj.add(sp);
          t.alive = false; t.dieT = 0.7; sThud(); if (bull) tone(880, 0.25, 0.15);
          addScore(t, bull ? 50 : 20, p, bull ? '가운데' : '');
          return true;
        }
      }
    } else if (segSphere(a, b, t.obj.position, t.r + 0.13)) {
      t.alive = false; scene.remove(t.obj); burst(t.obj.position, t.color); sPop();
      if (t.type === 'gold') tone(1046, 0.3, 0.12);
      addScore(t, t.pts, t.obj.position.clone(), t.type === 'gold' ? '금색' : '');
      return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ 화면 */
const screens = ['scrMenu', 'scrSelect', 'scrResult', 'scrRank'];
function show(id) { for (const s of screens) $(s).classList.toggle('show', s === id); }
function playUI(on) { for (const id of ['hud', 'cross', 'ctl', 'quitBtn']) $(id).hidden = !on; }

function renderDrones() {
  const box = $('drones'); box.innerHTML = '';
  DRONES.forEach((d, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dr' + (i === pick ? ' on' : '');
    const bar = (lab, v, m) => `<span>${lab}</span><i><em style="width:${Math.round(v / m * 100)}%"></em></i>`;
    b.innerHTML = `<span class="chk"></span><div class="ct">${d.country}</div><b>${d.name}</b><div class="ds">${d.desc}</div>
      <div class="st">${bar('속도', d.spd, MAX.spd)}${bar('선회', d.turn, MAX.turn)}${bar('상승', d.climb, MAX.climb)}${bar('연사', d.rate, MAX.rate)}</div>`;
    b.onclick = () => { pick = i; try { localStorage.setItem('drone-pick', i); } catch (e) {} renderDrones(); setDrone(i); };
    box.appendChild(b);
  });
}
function getRank() { try { const r = JSON.parse(localStorage.getItem('drone-rank') || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
function renderRank(el, meT) {
  const r = getRank();
  el.innerHTML = r.length ? '' : '<li class="empty">아직 기록이 없습니다</li>';
  r.slice(0, 10).forEach((x, i) => {
    const li = document.createElement('li'); if (x.t === meT) li.className = 'me';
    li.innerHTML = `<span class="n">${i + 1}</span><span class="nm"></span><span class="v">${x.score}</span>`;
    const nm = li.querySelector('.nm'); nm.textContent = x.name; const sm = document.createElement('small'); sm.textContent = `${x.drone} · 명중 ${x.hits}`; nm.appendChild(sm);
    el.appendChild(li);
  });
}

$('toSelect').onclick = () => { audio(); renderDrones(); $('pilot').value = pilot; show('scrSelect'); };
$('toRank').onclick = () => { renderRank($('rankList')); show('scrRank'); };
$('rankClose').onclick = () => show('scrMenu');
$('rankClear').onclick = () => { if (confirm('이 기기의 순위 기록을 모두 지울까요?')) { try { localStorage.removeItem('drone-rank'); } catch (e) {} renderRank($('rankList')); } };
$('selBack').onclick = () => show('scrMenu');
$('selStart').onclick = () => {
  pilot = $('pilot').value.trim(); try { localStorage.setItem('drone-pilot', pilot); } catch (e) {}
  audio(); start();
};
$('resAgain').onclick = () => { audio(); start(); };
$('resMenu').onclick = () => { renderDrones(); $('pilot').value = pilot; show('scrSelect'); };
$('quitBtn').onclick = () => { state = 'menu'; playUI(false); $('count').hidden = true; renderDrones(); show('scrSelect'); resetDrone(); };

function resetDrone() {
  drone.pos.set(0, 0.3, 6); drone.vel.set(0, 0, 0); drone.yaw = 0; drone.vy = 0;
  for (const s of shots) scene.remove(s.obj); shots.length = 0;
}
function start() {
  setDrone(pick); resetDrone();
  clearTargets(); fillTargets();
  tLeft = GAME_TIME; score = 0; combo = 0; lastHit = -9; fired = 0; hits = 0; fireCd = 0;
  show(null); playUI(true); updateHud();
  state = 'count'; countT = 3.2; $('count').hidden = false;
}
function finish() {
  state = 'end'; playUI(false); input.sx = input.sy = 0;
  const name = pilot || '무명 조종사';
  const rec = { name, drone: drone.def.name, score, hits, t: Date.now() };
  const r = getRank(); r.push(rec); r.sort((a, b) => b.score - a.score || a.t - b.t);
  try { localStorage.setItem('drone-rank', JSON.stringify(r.slice(0, 30))); } catch (e) {}
  $('resWho').textContent = `${name} · ${drone.def.country} ${drone.def.name}`;
  $('resScore').innerHTML = `${score}<small>점</small>`;
  const acc = fired ? Math.round(hits / fired * 100) : 0;
  const place = r.indexOf(rec) + 1;
  $('resLine').textContent = `명중 ${hits}회 · 발사 ${fired}발 · 명중률 ${acc}% · 이 기기 ${place}위`;
  renderRank($('resList'), rec.t);
  setTimeout(() => show('scrResult'), 600);
}
let hudCache = '';
function updateHud() {
  const tt = Math.ceil(tLeft), h = `${tt}|${score}|${combo}|${Math.round(drone.pos.y)}`;
  if (h === hudCache) return; hudCache = h;
  $('hTime').textContent = MATCH ? `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}` : tt; $('hTime').classList.toggle('warn', tLeft <= (MATCH ? 20 : 10));
  $('hScore').textContent = score;
  $('hCombo').textContent = (clock - lastHit < 2 && combo > 1) ? combo : '-';
  $('hAlt').textContent = Math.round(Math.max(0, drone.pos.y - 0.3)) + 'm';
}

/* ------------------------------------------------------------------ 루프 */
const camPos = new THREE.Vector3(0, 4, 16), camLook = new THREE.Vector3();
function step(dt) {
  clock += dt;
  const flying = state === 'play';
  const inp = flying ? readInput() : { sx: 0, sy: 0, up: 0, dn: 0, fire: false };
  const d = drone, def = d.def;

  if (state === 'count') {
    countT -= dt;
    const n = Math.ceil(countT);
    $('count').textContent = countT > 0.2 ? Math.min(3, n) : '시작';
    if (countT <= -0.4) { $('count').hidden = true; state = 'play'; }
    // 이륙
    d.pos.y += (2.5 - d.pos.y) * (1 - Math.exp(-2 * dt));
  }

  if (flying) {
    if (MATCH) tLeft = MATCH.remaining() / 1000; // 대회: 진행자 시계에 맞춰 끝남
    else { tLeft -= dt; if (tLeft <= 0) { tLeft = 0; finish(); } }
  }

  // 비행
  d.yaw -= inp.sx * def.turn * dt * (Math.abs(inp.sx) > 0.12 ? 1 : 0);
  const f = forward();
  const want = Math.abs(inp.sy) > 0.12 ? inp.sy * def.spd : 0;
  const tv = f.clone().multiplyScalar(want);
  const k = 1 - Math.exp(-(want ? 2.2 : 1.6) * dt);
  d.vel.x += (tv.x - d.vel.x) * k; d.vel.z += (tv.z - d.vel.z) * k;
  const vyT = (inp.up - inp.dn) * def.climb;
  d.vy += (vyT - d.vy) * (1 - Math.exp(-4 * dt));
  if (state === 'play' || state === 'end') {
    d.pos.x += d.vel.x * dt; d.pos.z += d.vel.z * dt; d.pos.y += d.vy * dt;
  }
  if (state === 'play') d.pos.y = clamp(d.pos.y, 1.2, 40);
  const hr = Math.hypot(d.pos.x, d.pos.z);
  if (hr > FIELD_R) { const s = FIELD_R / hr; d.pos.x *= s; d.pos.z *= s; d.vel.multiplyScalar(0.5); }

  // 자세
  const fwdSpd = d.vel.dot(f) / def.spd;
  d.tilt += (-fwdSpd * 0.32 - d.tilt) * (1 - Math.exp(-5 * dt));
  d.roll += (-inp.sx * 0.3 * (def.kind === 'vtol' ? 1.4 : 1) - d.roll) * (1 - Math.exp(-5 * dt));
  const hover = state === 'menu' ? 0 : Math.sin(clock * 2.1) * 0.04;
  d.obj.position.set(d.pos.x, d.pos.y + hover, d.pos.z);
  d.obj.rotation.set(0, 0, 0); d.obj.rotation.order = 'YXZ';
  d.obj.rotation.y = d.yaw; d.obj.rotation.x = d.tilt; d.obj.rotation.z = d.roll;
  const rs = state === 'menu' && d.pos.y < 0.5 ? 0 : 40;
  for (const r of d.obj.userData.rotors) r.rotation.y += rs * dt;

  // 사격
  fireCd -= dt;
  if (flying && inp.fire && fireCd <= 0) { fire(); fireCd = 1 / def.rate; }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.prev.copy(s.obj.position);
    s.v.y -= SHOT_G * dt;
    s.obj.position.addScaledVector(s.v, dt);
    s.life -= dt;
    let dead = s.life <= 0 || s.obj.position.y < 0;
    if (!dead && hitTest(s)) dead = true;
    if (dead) { scene.remove(s.obj); shots.splice(i, 1); }
  }

  // 표적 움직임
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    if (!t.alive) {
      if (t.type === 'board') { t.dieT -= dt; t.obj.scale.y = Math.max(0.01, t.dieT / 0.7); if (t.dieT <= 0) { scene.remove(t.obj); targets.splice(i, 1); } }
      else targets.splice(i, 1);
      continue;
    }
    if (t.type === 'bal') { t.obj.position.y = t.home.y + Math.sin(clock * 1.2 + t.ph) * 0.5; t.obj.rotation.z = Math.sin(clock * 0.9 + t.ph) * 0.08; }
    if (t.type === 'gold') {
      t.ph += dt * 0.55 * t.dir;
      t.obj.position.set(t.home.x + Math.cos(t.ph) * t.orbit, t.home.y + Math.sin(clock * 1.5 + t.ph) * 1.5, t.home.z + Math.sin(t.ph) * t.orbit);
    }
  }
  if (state === 'play') fillTargets();

  // 종이 조각
  for (let i = confetti.length - 1; i >= 0; i--) {
    const c = confetti[i], u = c.userData;
    u.v.y -= 6 * dt; u.v.multiplyScalar(1 - 1.8 * dt);
    c.position.addScaledVector(u.v, dt);
    c.rotation.x += u.w.x * dt; c.rotation.y += u.w.y * dt; c.rotation.z += u.w.z * dt;
    u.life -= dt;
    if (u.life <= 0 || c.position.y < 0) { scene.remove(c); confetti.splice(i, 1); }
  }

  // 카메라
  let want2, look;
  if (state === 'menu') {
    const a = clock * 0.25;
    want2 = new THREE.Vector3(Math.sin(a) * 5, 2.2, 6 + Math.cos(a) * 5);
    look = d.pos.clone().add(new THREE.Vector3(0, 0.4, 0));
  } else {
    const back = d.def.kind === 'vtol' ? 7.5 : 6.2;
    want2 = d.pos.clone().addScaledVector(f, -back).add(new THREE.Vector3(0, 2.3, 0));
    want2.y = Math.max(want2.y, 0.8);
    look = d.pos.clone().addScaledVector(f, 10).add(new THREE.Vector3(0, 0.6, 0));
  }
  const ck = 1 - Math.exp(-(state === 'menu' ? 2 : 6) * dt);
  camPos.lerp(want2, ck); camLook.lerp(look, ck);
  camera.position.copy(camPos); camera.lookAt(camLook);
  shadowFocus(d.pos);

  // 조준점
  if (state === 'play' || state === 'count') {
    const t = aimTarget(), dir = aimDir(t);
    const ap = muzzle().addScaledVector(dir, t ? t.obj.position.distanceTo(d.pos) : 40).project(camera);
    const c = $('cross');
    c.style.left = ((ap.x + 1) / 2 * 100) + '%'; c.style.top = ((1 - ap.y) / 2 * 100) + '%';
    c.classList.toggle('lock', !!t);
    updateHud();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  step(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 68 : 58;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
setDrone(pick);
fillTargets();

/* ------------------------------------------------------------------ 다 함께 게임 대회 (?live=drone) */
if (MATCH) {
  renderDrones(); show(null);
  MATCH.init({
    extra: $('drones'), extraLabel: '내 드론',
    extraValue: () => DRONES[pick].name,
    onStart: (info) => {
      pilot = info.name || pilot;
      setDrone(pick); resetDrone();
      clearTargets(); fillTargets();
      score = 0; combo = 0; lastHit = -9; fired = 0; hits = 0; fireCd = 0;
      tLeft = MATCH.remaining() / 1000;
      drone.pos.y = 2.5;
      show(null); playUI(true); $('quitBtn').hidden = true; $('count').hidden = true; updateHud();
      state = 'play';
    },
    onEnd: () => {
      state = 'end'; playUI(false); input.sx = input.sy = 0;
      for (const s of shots) scene.remove(s.obj); shots.length = 0;
      return { k: score, txt: `${score}점`, sub: `${drone.def.name} · 명중 ${hits}회` };
    },
  });
}
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); $('loading').classList.add('hide'); });
