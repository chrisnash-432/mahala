// The world you walk through: sky and time of day, the playa, the way, the camp's places and The Seed itself.
import { THREE, V3, clamp, lerp, smooth, mulberry, Bucket, solid, wall, ringWall, TOUCH,
  WAYC, WAY_LEN, wayP, wayT, wayN, beside, ST, GATE_S, P, TENTS, VERSE_AT } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const C = h => new THREE.Color(h);

export function makeWorld(canvas, opt = {}) {
  const LOW = !!opt.low;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.08, 4200);
  scene.add(camera);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.fog = new THREE.Fog(0xf2e6d4, 90, 1500);

  const sun = new THREE.DirectionalLight(0xfff2e0, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const sc = sun.shadow.camera; sc.near = 1; sc.far = 260; sc.left = sc.bottom = -34; sc.right = sc.top = 34; sc.updateProjectionMatrix();
  const hemi = new THREE.HemisphereLight(0xcfdcea, 0xe6d8c3, 1.0);
  scene.add(sun, sun.target, hemi);
  const lantern = new THREE.PointLight(0xffdcae, 0, 30, 1.5); lantern.position.set(0, 3.0, 0);
  const campLight = new THREE.PointLight(0xffc98a, 0, 40, 1.6); campLight.position.copy(P.heart).setY(5);
  const mahalLight = new THREE.PointLight(0xffb48a, 0, 12, 1.6); mahalLight.position.copy(P.mahal).setY(2.6);
  const fireLight = new THREE.PointLight(0xff9a52, 0, 16, 2); fireLight.position.copy(P.fire).setY(1.0);
  const yardLight = new THREE.PointLight(0xfff0d8, 0, 34, 1.6); yardLight.position.copy(P.yard).setY(5.5);
  scene.add(lantern, mahalLight, fireLight); if (!LOW) scene.add(campLight, yardLight);

  /* ---------- sky, stars and the far hills ---------- */
  const skyU = { top: { value: C(0x8fb2d4) }, hor: { value: C(0xf2e6d4) }, sunDir: { value: V3(0, 1, 0) }, sunCol: { value: C(0xfff0d0) }, glow: { value: 1 }, night: { value: 0 }, uT: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3800, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float glow; uniform float night; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(hor, top, pow(smoothstep(0.0, 0.62, h), 0.7));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.35 * glow + pow(s, 3.0) * 0.12 * glow);
        // the band of the Milky Way, faint, only at night
        float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.5, 0.8))) * 4.2, 2.0));
        col += vec3(0.10, 0.11, 0.17) * band * night * smoothstep(0.02, 0.4, h);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10; scene.add(sky);
  const starGeo = new THREE.BufferGeometry(); {
    const p = [], rnd = mulberry(11);
    for (let i = 0; i < (LOW ? 1200 : 2600); i++) { const u = rnd(), v = rnd() * 0.94 + 0.06, th = u * Math.PI * 2, ph = Math.acos(v); p.push(Math.sin(ph) * Math.cos(th) * 3400, Math.cos(ph) * 3400, Math.sin(ph) * Math.sin(th) * 3400); }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.1, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(stars);
  // the hills on the horizon: a low ragged ring, the colour of the haze
  const hillMat = new THREE.MeshBasicMaterial({ color: 0xb9b3b8, fog: false });
  { const N = 220, pos = [], idx = [], rnd = mulberry(5), R = 2600; let h1 = 0, h2 = 0;
    const hs = []; for (let i = 0; i < N; i++) { h1 = h1 * 0.86 + (rnd() - 0.5) * 60; h2 = h2 * 0.5 + (rnd() - 0.5) * 26; hs.push(70 + h1 + h2 + 70 * Math.sin(i / N * Math.PI * 6) ** 2); }
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, h = Math.max(18, (hs[i % N] + hs[(i + 1) % N]) / 2); pos.push(Math.cos(a) * R, -4, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const hills = new THREE.Mesh(g, hillMat); hillMat.side = THREE.DoubleSide; hills.renderOrder = -9; scene.add(hills); }

  /* ---------- the playa ---------- */
  function crackTexture(size = 512, cells = 9, seed = 7) {
    const rnd = mulberry(seed), pts = [];
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.12 + 0.76 * rnd()) / cells, (j + 0.12 + 0.76 * rnd()) / cells]);
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), img = g.createImageData(size, size), D = img.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, ci = Math.floor(u * cells), cj = Math.floor(v * cells); let d1 = 9, d2 = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        let ii = ci + di, jj = cj + dj, ox = 0, oy = 0;
        if (ii < 0) { ii += cells; ox = -1; } else if (ii >= cells) { ii -= cells; ox = 1; }
        if (jj < 0) { jj += cells; oy = -1; } else if (jj >= cells) { jj -= cells; oy = 1; }
        const p = pts[jj * cells + ii], dx = p[0] + ox - u, dy = p[1] + oy - v, dd = dx * dx + dy * dy;
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      const e = Math.sqrt(d2) - Math.sqrt(d1), crack = 1 - Math.min(1, e / 0.006);
      const val = clamp(1 - crack * 0.26 - Math.sqrt(d1) * 0.09 + (rnd() - 0.5) * 0.04, 0, 1) * 255, i4 = (y * size + x) * 4;
      D[i4] = val; D[i4 + 1] = val * 0.985; D[i4 + 2] = val * 0.962; D[i4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  const crack = crackTexture(LOW ? 256 : 512); crack.repeat.set(3000 / 5.5, 3000 / 5.5);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc8, map: crack, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), groundMat); ground.receiveShadow = true; scene.add(ground);

  /* ---------- materials ---------- */
  const ENV = [];
  const std = (color, o = {}) => { const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0, envMapIntensity: 0.55 }, o)); ENV.push(m); return m; };
  const off = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const M = {
    pine: std(0xc9a17a, { roughness: 0.72 }), pineDark: std(0xa7845f), rim: std(0xb98a5d, { roughness: 0.7 }),
    fillA: std(0xe3cba7, { roughness: 0.75, side: THREE.DoubleSide }), fillB: std(0xdcbd9a, { roughness: 0.75, side: THREE.DoubleSide }),
    steel: std(0x8d9096, { metalness: 0.6, roughness: 0.4 }), capSkin: std(0xd8b48a), capRing: std(0xc49b6f), gold: std(0xd4aa3c, { metalness: 0.75, roughness: 0.3 }),
    fgCopper: std(0xb8743f, { side: THREE.DoubleSide, ...off }), fgTeal: std(0x2b8c8a, { side: THREE.DoubleSide, ...off }), fgAmber: std(0xe3a33b, { side: THREE.DoubleSide, ...off }), fgPearl: std(0xf6f1e8, { side: THREE.DoubleSide, ...off }),
    canvas: std(0xf4eee3, { roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0 }),
    lotus: std(0xecc8d5, { roughness: 0.85, side: THREE.DoubleSide, emissive: 0xff9a8a, emissiveIntensity: 0 }), lotusIn: std(0xf6e6ec, { roughness: 0.9, side: THREE.DoubleSide }),
    stone: std(0x9b958d, { roughness: 0.95 }), pole: std(0x8d7a66), dark: std(0x2d2a28, { roughness: 0.6 }), ember: std(0x2a1c16, { emissive: 0xff5a1e, emissiveIntensity: 1.2 }),
    container: std(0x2b7f98, { roughness: 0.55, metalness: 0.2 }), ply: std(0xdcc19d), path: std(0xf4eee4, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rugA: std(0xb4523f, { roughness: 1, ...off }), rugB: std(0x2b8c8a, { roughness: 1, ...off }), rugC: std(0xe3a33b, { roughness: 1, ...off }),
    cushA: std(0xd8197f, { roughness: 0.9 }), cushB: std(0x14a8e0, { roughness: 0.9 }), cushC: std(0xffd81f, { roughness: 0.9 }),
    copper: std(0xc07a45, { metalness: 0.7, roughness: 0.35 }), page: std(0xf6efe0, { roughness: 0.9 }), leather: std(0x7a2a22, { roughness: 0.6 }),
    lamp: std(0xffd9a0, { emissive: 0xffc070, emissiveIntensity: 0.3, roughness: 0.4 }),
  };
  const GLASS = {};
  for (const [k, hex] of [['yellow', 0xffd81f], ['cyan', 0x14a8e0], ['magenta', 0xd8197f]]) GLASS[k] = std(hex, { transparent: true, opacity: 0.58, roughness: 0.12, side: THREE.DoubleSide, depthWrite: false, emissive: hex, emissiveIntensity: 0.12, envMapIntensity: 1.1 });
  const MATS_BY_NAME = {
    'Pine 38x76': M.pine, 'Pine sill': M.pineDark, 'Acrylic #FFD81F': GLASS.yellow, 'Acrylic #14A8E0': GLASS.cyan, 'Acrylic #D8197F': GLASS.magenta,
    'PET_rim_timber': M.rim, 'Cap ply skin': M.capSkin, 'Cap ply structure': M.capRing, 'Gold paint': M.gold, 'PET_hinge_steel': M.steel,
    'FG_copper': M.fgCopper, 'FG_sea_teal': M.fgTeal, 'FG_amber': M.fgAmber, 'FG_pearl': M.fgPearl,
  };
  const matFor = name => MATS_BY_NAME[name] || (/PET_fill_A/.test(name) ? M.fillA : /PET_fill_B/.test(name) ? M.fillB : M.pine);

  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const GLOWS = [];
  function glow(pos, color, size, strength = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.position.copy(pos); s.scale.set(size, size, 1); s.userData.k = strength; s.userData.lit = 1; scene.add(s); GLOWS.push(s); return s; }

  const B = new Bucket(), spots = [], seats = [];
  const spot = (id, at, r, label, extra = {}) => { const s = Object.assign({ id, at, r, label }, extra); spots.push(s); return s; };
  const seat = (at, face, place) => { const s = { at, face, place, taken: null }; seats.push(s); return s; };

  /* ---------- the way: a pale ribbon, with a lantern post every dozen metres ---------- */
  { const pos = [], idx = [], n = 460, W = 1.25;
    for (let i = 0; i <= n; i++) { const s = i / n * WAY_LEN, p = wayP(s), nn = wayN(s); pos.push(p.x - nn.x * W, 0.012, p.z - nn.z * W, p.x + nn.x * W, 0.012, p.z + nn.z * W); if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.path); m.receiveShadow = true; scene.add(m); }
  const posts = [];
  for (let s = 8, k = 0; s < WAY_LEN - 16; s += 11.5, k++) { const side = k % 2 ? 1 : -1, p = beside(s, 2.1, side); posts.push(p); B.cyl(M.pole, p.x, 0.75, p.z, 0.035, 1.5); B.box(M.lamp, p.x, 1.58, p.z, 0.16, 0.2, 0.16); B.cone(M.pineDark, p.x, 1.74, p.z, 0.16, 0.12, Math.PI / 4); solid(p.x, p.z, 0.06); }
  const postGlow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(posts.flatMap(p => [p.x, 1.58, p.z]), 3)),
    new THREE.PointsMaterial({ map: glowTex, color: 0xffc070, size: 1.5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(postGlow);

  /* ---------- the Book of Mahala, on its plinth at the way in ---------- */
  { const p = P.book, ry = Math.atan2(wayP(ST.book + 3).x - p.x, wayP(ST.book + 3).z - p.z), b = B.at(p.x, p.z, ry);
    b.box(M.stone, 0, 0.08, 0, 1.1, 0.16, 1.1); b.box(M.stone, 0, 0.56, 0, 0.62, 0.84, 0.62); b.box(M.stone, 0, 1.0, 0.03, 0.86, 0.08, 0.7, 0, -0.32);
    b.box(M.leather, 0, 1.07, 0.05, 0.66, 0.03, 0.46, 0, -0.32); b.box(M.page, -0.16, 1.095, 0.05, 0.3, 0.03, 0.42, 0, -0.32, 0.05); b.box(M.page, 0.16, 1.095, 0.05, 0.3, 0.03, 0.42, 0, -0.32, -0.05);
    b.cyl(M.page, 0.42, 1.2, -0.2, 0.025, 0.16); solid(p.x, p.z, 0.5);
    glow(b.world(0.42, 1.33, -0.2), 0xffc070, 0.9, 1);
    spot('book', p.clone().setY(1.1), 3.4, 'Open the Book of Mahala'); }

  /* ---------- the camp portal: a great timber ring across the way ---------- */
  { const p = P.portal, t = wayT(ST.portal), ry = Math.atan2(t.x, t.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.14, 10, 56), M.pineDark); ring.position.set(p.x, 2.55, p.z); ring.rotation.y = ry; ring.castShadow = true; scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.05, 6, 56), M.gold); ring2.position.copy(ring.position); ring2.rotation.y = ry; scene.add(ring2);
    const n = wayN(ST.portal);
    for (const sd of [-1, 1]) { const q = p.clone().addScaledVector(n, sd * 2.75); B.box(M.pineDark, q.x, 0.25, q.z, 0.5, 0.5, 0.9, ry); solid(q.x, q.z, 0.4); }
    for (let i = 0; i < 14; i++) { const a = -0.5 + i / 13 * (Math.PI + 1.0), q = p.clone().addScaledVector(n, Math.cos(a) * 2.9); q.y = 2.55 + Math.sin(a) * 2.9; if (q.y > 0.3) glow(q, [0xffd81f, 0x14a8e0, 0xd8197f][i % 3], 0.8, 0.9); } }

  /* ---------- the seven gates, each with its lantern ---------- */
  const gates = [];
  GATE_S.forEach((s, i) => {
    const p = wayP(s), t = wayT(s), ry = Math.atan2(-t.x, -t.z), W = 2.05, b = B.at(p.x, p.z, ry), hex = [0xffd81f, 0x14a8e0, 0xd8197f][i % 3];
    for (const sd of [-1, 1]) { b.box(M.pineDark, sd * W, 1.6, 0, 0.18, 3.2, 0.18); b.box(M.pineDark, sd * W, 0.06, 0, 0.42, 0.12, 0.42); const q = b.world(sd * W, 0, 0); solid(q.x, q.z, 0.14); }
    b.box(M.pineDark, 0, 3.24, 0, 2 * W + 0.62, 0.17, 0.22); b.box(M.rim, 0, 2.95, 0, 2 * W - 0.2, 0.08, 0.12);
    b.box(M.rim, 0, 2.62, 0, 0.46, 0.05, 0.46); b.box(M.rim, 0, 2.15, 0, 0.46, 0.05, 0.46); b.cone(M.rim, 0, 2.76, 0, 0.34, 0.24, Math.PI / 4);
    const lampMat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, roughness: 0.4 });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.32), lampMat); lamp.position.set(p.x, 2.38, p.z); lamp.rotation.y = ry; scene.add(lamp);
    gates.push({ i, s, p, lampMat, hex, glow: glow(p.clone().setY(2.38), hex, 3.6, 0.9), lit: 0, walked: false });
  });

  /* ---------- Blissfull Drift, and the fire beside it ---------- */
  const fire = { at: P.fire.clone(), flames: [], embers: null, flare: 0 };
  { const p = P.drift, t = wayT(ST.drift), ry = Math.atan2(-t.z, t.x);
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.pine); hull.scale.set(6.2, 1.7, 2.1); hull.position.set(p.x, 1.7, p.z); hull.rotation.y = ry; hull.castShadow = hull.receiveShadow = true; M.pine.side = THREE.DoubleSide; scene.add(hull);
    const b = B.at(p.x, p.z, ry); b.box(M.pineDark, 0, 1.72, 0, 12.5, 0.08, 0.14); b.cyl(M.pole, 0.6, 4.4, 0, 0.09, 7.4); b.box(M.pole, 0.6, 6.4, 0, 4.4, 0.07, 0.07);
    const sail = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1.6, 6.4, 0, 2.8, 6.4, 0, 0.6, 2.3, 0.5, -1.6, 6.4, 0, 0.6, 2.3, 0.5, -2.4, 2.6, 0.3], 3)), M.canvas); sail.geometry.computeVertexNormals(); sail.position.set(p.x, 0, p.z); sail.rotation.y = ry; sail.castShadow = true; scene.add(sail);
    const a = b.world(-4.2, 0, 0), c = b.world(4.2, 0, 0); wall(a.x, a.z, c.x, c.z, 1.75);
    // the fire: a ring of stones, a bed of logs, seats of timber rounds
    const f = fire.at;
    for (let i = 0; i < 11; i++) { const an = i / 11 * Math.PI * 2; B.sph(M.stone, f.x + Math.cos(an) * 0.72, 0.1, f.z + Math.sin(an) * 0.72, 0.17, 0.13, 0.15); }
    for (let i = 0; i < 4; i++) B.cyl(M.ember, f.x, 0.14 + (i % 2) * 0.1, f.z, 0.07, 0.95, i * 0.8, Math.PI / 2 - 0.2);
    solid(f.x, f.z, 0.62);
    const toWay = Math.atan2(wayP(ST.drift).z - f.z, wayP(ST.drift).x - f.x);
    for (let i = 0; i < 7; i++) { const an = toWay + 0.75 + i / 6 * (Math.PI * 2 - 1.5), q = V3(f.x + Math.cos(an) * 2.35, 0, f.z + Math.sin(an) * 2.35); B.cyl(M.pineDark, q.x, 0.21, q.z, 0.3, 0.42); seat(q.clone().setY(0.42), f, 'fire'); }
    spot('fire', f.clone().setY(0.6), 6.2, 'Sit by the fire');
    const flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uT: skyU.uT, uK: { value: 1 }, uS: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; uniform float uK; uniform float uS; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 u = vUv; float t = uT * 1.7 + uS;
          float w = n(vec2(u.x * 3.0 + uS, u.y * 2.2 - t)) * 0.6 + n(vec2(u.x * 7.0, u.y * 5.0 - t * 1.8)) * 0.4;
          float x = (u.x - 0.5) * 2.0 + (w - 0.5) * 0.7 * u.y; float shape = 1.0 - smoothstep(0.0, 1.0, abs(x) / (1.0 - u.y * 0.92 + 0.02));
          float a = shape * smoothstep(1.0, 0.25, u.y + (w - 0.5) * 0.5) * smoothstep(0.0, 0.12, u.y) * uK;
          vec3 col = mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.86, 0.45), clamp(shape * 1.4 - u.y * 0.8, 0.0, 1.0));
          gl_FragColor = vec4(col * a * 1.6, a); }` });
    for (let i = 0; i < 3; i++) { const m = flameMat.clone(); m.uniforms.uT = skyU.uT; m.uniforms.uS.value = i * 3.7; const q = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.7).translate(0, 0.85, 0), m); q.position.set(f.x, 0.12, f.z); q.rotation.y = i * Math.PI / 3; q.renderOrder = 5; scene.add(q); fire.flames.push(q); }
    const eN = 46, ep = new Float32Array(eN * 3), ev = []; for (let i = 0; i < eN; i++) ev.push({ t: Math.random() * 3, x: 0, z: 0 });
    fire.embers = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ep, 3)), new THREE.PointsMaterial({ map: glowTex, color: 0xff9a40, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); fire.embers.frustumCulled = false; fire.embers.userData.v = ev; scene.add(fire.embers);
    fire.glow = glow(f.clone().setY(0.8), 0xff8a40, 6, 1); }

  /* ---------- the Lotus Mahal: the camp's tent of cushions and cards (a simple stand-in for the three-bell tent) ---------- */
  const mahal = { R: 5.2 };
  { const c = P.mahal, w = wayP(ST.mahal), thD = Math.atan2(w.x - c.x, w.z - c.z), gap = 0.27, R = mahal.R;
    const wallG = new THREE.CylinderGeometry(R, R, 1.9, 48, 1, true, thD + gap, Math.PI * 2 - gap * 2); const wl = new THREE.Mesh(wallG, M.lotus); wl.position.set(c.x, 0.95, c.z); wl.castShadow = wl.receiveShadow = true; scene.add(wl);
    // the roof: twelve scalloped petals rising to the centre pole
    const rp = [], ri = [], n = 48; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, sc = 1 + 0.07 * Math.cos(a * 12); rp.push(Math.sin(a) * (R + 0.45) * sc, 1.9 - 0.12 * Math.cos(a * 12), Math.cos(a) * (R + 0.45) * sc, Math.sin(a) * 0.12, 5.0, Math.cos(a) * 0.12); if (i < n) ri.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals(); const roof = new THREE.Mesh(rg, M.lotus); roof.position.set(c.x, 0, c.z); roof.castShadow = true; scene.add(roof);
    B.cyl(M.pole, c.x, 2.6, c.z, 0.07, 5.2); B.sph(M.gold, c.x, 5.25, c.z, 0.16); solid(c.x, c.z, 0.12);
    for (const [m, r, y] of [[M.rugA, R - 0.3, 0.012], [M.rugB, 3.3, 0.02], [M.rugC, 1.5, 0.028]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2), m); d.position.set(c.x, y, c.z); d.receiveShadow = true; scene.add(d); }
    const aD = Math.atan2(w.z - c.z, w.x - c.x); ringWall(c.x, c.z, R, 0.12, [[aD, gap + 0.02]]);
    const cm = [M.cushA, M.cushB, M.cushC];
    for (let i = 0; i < 9; i++) { const a = aD + 0.7 + i / 8 * (Math.PI * 2 - 1.4), q = V3(c.x + Math.cos(a) * 3.7, 0, c.z + Math.sin(a) * 3.7); B.sph(cm[i % 3], q.x, 0.13, q.z, 0.42, 0.13, 0.42); seat(q.clone().setY(0.2), c, 'mahal'); }
    // the low table with the deck of archetype cards, across from the door
    const tb = V3(c.x - Math.cos(aD) * 1.9, 0, c.z - Math.sin(aD) * 1.9); B.cyl(M.pineDark, tb.x, 0.2, tb.z, 0.55, 0.4); B.cyl(M.gold, tb.x, 0.41, tb.z, 0.57, 0.02); B.box(M.leather, tb.x, 0.47, tb.z, 0.22, 0.09, 0.32, 0.4); solid(tb.x, tb.z, 0.55);
    mahal.deck = tb.clone().setY(0.55); mahal.door = V3(c.x + Math.cos(aD) * R, 0, c.z + Math.sin(aD) * R);
    spot('deck', mahal.deck, 2.3, 'Draw a card from the deck');
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; glow(V3(c.x + Math.cos(a) * 2.6, 2.9 - 0.2 * (i % 2), c.z + Math.sin(a) * 2.6), [0xffd81f, 0xd8197f, 0x14a8e0][i % 3], 0.9, 0.8); } }

  /* ---------- the theme camp: flag, kitchen, shade sail, bell tents, and the board of build quests ---------- */
  { const f = P.flag; B.cyl(M.pole, f.x, 3.6, f.z, 0.05, 7.2); solid(f.x, f.z, 0.08);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1, 10, 1).translate(0.95, 0, 0), std(0xd8197f, { side: THREE.DoubleSide, roughness: 0.9 })); fl.position.set(f.x, 6.5, f.z); fl.castShadow = true; scene.add(fl); fire.flag = fl;
    const k = P.kitchen, ry = Math.atan2(-wayT(ST.kitchen).z, wayT(ST.kitchen).x), b = B.at(k.x, k.z, ry);
    b.box(M.container, 0, 1.3, 0, 6.06, 2.6, 2.44); b.box(M.canvas, 0, 2.75, 2.4, 6.4, 0.05, 2.6, 0, 0.12); b.cyl(M.pole, -3, 1.3, 3.6, 0.04, 2.6); b.cyl(M.pole, 3, 1.3, 3.6, 0.04, 2.6); b.box(M.ply, 0, 0.9, 1.7, 4.2, 0.06, 0.7); b.box(M.pineDark, -1.9, 0.45, 1.7, 0.08, 0.9, 0.6); b.box(M.pineDark, 1.9, 0.45, 1.7, 0.08, 0.9, 0.6);
    const a = b.world(-2, 0, 0.3), c = b.world(2, 0, 0.3); wall(a.x, a.z, c.x, c.z, 1.55);
    const s = P.sail, sry = Math.atan2(-wayT(ST.sail).z, wayT(ST.sail).x), sb = B.at(s.x, s.z, sry);
    for (const [x, z, h] of [[-4, -3, 3.4], [4, -3, 2.6], [4, 3, 3.4], [-4, 3, 2.6]]) { sb.cyl(M.pole, x, h / 2, z, 0.05, h); const q = sb.world(x, 0, z); solid(q.x, q.z, 0.08); }
    const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-4, 3.4, -3, 4, 2.6, -3, 4, 3.4, 3, -4, 3.4, -3, 4, 3.4, 3, -4, 2.6, 3], 3)); sg.computeVertexNormals();
    const sm = new THREE.Mesh(sg, M.canvas); sm.position.set(s.x, 0, s.z); sm.rotation.y = sry; sm.castShadow = true; scene.add(sm);
    sb.box(M.rugB, 0, 0.012, 0, 5.4, 0.02, 3.6);
    [[-1.6, -0.9], [0, -1.1], [1.6, -0.9], [-1.6, 0.9], [1.6, 0.9]].forEach(([x, z], i) => { sb.sph([M.cushA, M.cushC, M.cushB][i % 3], x, 0.13, z, 0.42, 0.13, 0.42); seat(sb.world(x, 0.2, z), sb.world(0, 0, 0), 'sail'); });
    for (const t of TENTS) { B.cyl(M.canvas, t.x, 0.4, t.z, 2.1, 0.8); B.cone(M.canvas, t.x, 2.0, t.z, 2.3, 2.4); B.sph(M.gold, t.x, 3.25, t.z, 0.07); solid(t.x, t.z, 2.15); }
    // the board
    const bp = P.board, bry = Math.atan2(wayP(ST.camp + 4).x - bp.x, wayP(ST.camp + 4).z - bp.z), bb = B.at(bp.x, bp.z, bry);
    bb.box(M.pineDark, -1.05, 1.15, 0, 0.1, 2.3, 0.1); bb.box(M.pineDark, 1.05, 1.15, 0, 0.1, 2.3, 0.1); bb.box(M.pineDark, 0, 2.34, 0, 2.5, 0.1, 0.24);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 360; const g = cv.getContext('2d'); g.fillStyle = '#efe4d0'; g.fillRect(0, 0, 512, 360); g.fillStyle = '#2d2a28'; g.textAlign = 'center'; g.font = '34px Marcellus, Georgia, serif'; g.fillText('THE BUILD QUESTS', 256, 62);
    g.strokeStyle = '#b98a5d'; g.lineWidth = 2; g.strokeRect(14, 14, 484, 332); ['#ffd81f', '#14a8e0', '#d8197f', '#e3a33b', '#2b8c8a', '#ffd81f', '#d8197f'].forEach((col, i) => { g.fillStyle = '#fbf6ea'; g.fillRect(40 + (i % 4) * 112, 96 + Math.floor(i / 4) * 124, 96, 104); g.fillStyle = col; g.fillRect(40 + (i % 4) * 112, 96 + Math.floor(i / 4) * 124, 96, 12); });
    const bt = new THREE.CanvasTexture(cv); bt.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.4), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9, side: THREE.DoubleSide })); bm.position.set(bp.x, 1.5, bp.z); bm.rotation.y = bry; scene.add(bm);
    const q1 = bb.world(-1.05, 0, 0), q2 = bb.world(1.05, 0, 0); wall(q1.x, q1.z, q2.x, q2.z, 0.08);
    spot('board', bp.clone().setY(1.5), 3.0, 'Read the build quests'); }

  /* ---------- the build yard: container, timber, benches, and the frames you help to raise ---------- */
  const yard = { frames: [], raised: 0 };
  { const y = P.yard, d = wayP(ST.yard).sub(y), ry = Math.atan2(-d.x, -d.z), b = B.at(y.x, y.z, ry);
    b.box(M.container, 0, 1.3, 7, 6.06, 2.6, 2.44); { const a = b.world(-2, 0, 7), c = b.world(2, 0, 7); wall(a.x, a.z, c.x, c.z, 1.5); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) b.box(i % 2 ? M.pine : M.pineDark, -7 + (j % 2) * 0.02, 0.1 + i * 0.16, 1 + j * 0.32, 4.8, 0.15, 0.3); { const a = b.world(-9, 0, 1.5), c = b.world(-5, 0, 1.5); wall(a.x, a.z, c.x, c.z, 0.7); }
    for (const x of [6, 9.4]) { b.box(M.ply, x, 0.92, 2, 2.4, 0.06, 1.2); for (const [dx, dz] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) b.box(M.pineDark, x + dx, 0.45, 2 + dz, 0.08, 0.9, 0.08); const a = b.world(x - 0.9, 0, 2), c = b.world(x + 0.9, 0, 2); wall(a.x, a.z, c.x, c.z, 0.62); }
    b.box(M.ply, 6, 0.99, 2, 1.2, 0.02, 0.9, 0.2);
    // a part ring of the zome's kite frames on the setting-out circle: three stand already, the rest lie waiting for hands
    const kiteG = (() => { const g = [], V = [[0, 0.04], [-0.52, 0.82], [0, 1.72], [0.52, 0.82]];
      for (let i = 0; i < 4; i++) { const [x1, y1] = V[i], [x2, y2] = V[(i + 1) % 4], L = Math.hypot(x2 - x1, y2 - y1), k = new THREE.BoxGeometry(L + 0.05, 0.076, 0.038); k.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.atan2(y2 - y1, x2 - x1)).setPosition((x1 + x2) / 2, (y1 + y2) / 2, 0)); g.push(k); }
      const brace = new THREE.BoxGeometry(1.0, 0.05, 0.03); brace.translate(0, 0.82, 0); g.push(brace); return g; })();
    const centre = b.world(0, 0, -3.2); yard.centre = centre;
    for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.36, grp = new THREE.Group(); for (const k of kiteG) { const m = new THREE.Mesh(k, i % 2 ? M.pine : M.rim); m.castShadow = true; grp.add(m); }
      const q = b.world(Math.sin(a) * 3.4, 0, -3.2 + Math.cos(a) * 3.4); grp.position.copy(q); grp.rotation.order = 'YXZ'; grp.rotation.y = Math.atan2(q.x - centre.x, q.z - centre.z); grp.userData.up = -0.14; grp.userData.down = Math.PI / 2 - 0.03; grp.rotation.x = i < 3 ? grp.userData.up : grp.userData.down; scene.add(grp); yard.frames.push(grp); }
    yard.raised = 3; b.cyl(M.gold, 0, 0.05, -3.2, 0.06, 0.1);
    yard.spot = spot('raise', centre.clone().setY(1), 4.6, 'Lend a hand: raise a frame');
    glow(b.world(6, 2.6, 2), 0xffe2b0, 2.2, 0.8); glow(b.world(0, 3.2, 7), 0xffe2b0, 2.6, 0.7); }

  /* ---------- verses on stones ---------- */
  VERSE_AT.forEach((p, i) => { B.sph(M.stone, p.x, 0.32, p.z, 0.62, 0.42, 0.5); B.box(M.gold, p.x, 0.66, p.z, 0.34, 0.02, 0.24, i); solid(p.x, p.z, 0.55); spot('verse' + i, p.clone().setY(0.7), 2.4, 'Read the verse on the stone'); });

  B.build(scene);

  /* ---------- The Seed: the real model, at its real size ---------- */
  const seed = { group: new THREE.Group(), glass: Object.values(GLASS), pulse: 0, loaded: false, spin: [] };
  scene.add(seed.group);
  // the timber wall at the ground, with the doorway to the east; the centrepiece; the copper forms on the floor pattern
  ringWall(0, 0, 4.5, 0.5, [[0, 0.27]]); solid(0, 0, 0.62);
  for (const [x, z, r] of [[9.802, -5.659, 0.8], [0, -11.319, 0.9], [0, 11.319, 0.9], [-9.802, 5.659, 1.0], [-9.802, -5.659, 1.1], [9.802, 5.659, 1.1]]) solid(x, z, r);
  for (let i = 0; i < 5; i++) { const a = Math.PI * 0.5 + i / 4 * Math.PI, q = V3(Math.cos(a) * 2.5, 0.16, Math.sin(a) * 2.5); const cu = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), [M.cushA, M.cushC, M.cushB][i % 3]); cu.scale.set(0.4, 0.12, 0.4); cu.position.copy(q).setY(0.12); cu.receiveShadow = true; scene.add(cu); seat(q, V3(0, 0, 0), 'seed'); }
  spot('bowl', V3(0, 1.3, 0), 2.6, 'Touch the water: sound The Seed');
  const draco = new DRACOLoader(); draco.setDecoderPath(new URL('../assets/draco/', import.meta.url).href); draco.setDecoderConfig({ type: 'js' });
  const gltfLoader = new GLTFLoader(); gltfLoader.setDRACOLoader(draco);
  const loadGLB = path => import(path).then(m => new Promise((res, rej) => { const raw = atob(m.default), bin = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i); gltfLoader.parse(bin.buffer, '', res, rej); }));
  const partOf = o => { for (let n = o; n; n = n.parent) { const m = /^(FRAME|RING_[A-J]|ENTRANCE|CAP|PETAL_[AB]\d\d|FLOOR_GRID|PERSON)/.exec(n.name || ''); if (m) return m[1]; } return null; };
  const CM = {
    IN_Timber_hardwood: std(0xa0703f, { roughness: 0.55 }), IN_Timber_dark_stain: std(0x3b2a20, { roughness: 0.6 }), IN_Steel_dark: std(0x2a2c30, { metalness: 0.8, roughness: 0.4 }),
    IN_Magnet_N_red: std(0xb8322a, { roughness: 0.5 }), IN_Magnet_S_blue: std(0x2a4fb8, { roughness: 0.5 }), IN_LED_warm_2700K: std(0xffd6a0, { emissive: 0xffb060, emissiveIntensity: 2.2 }),
    IN_Coil_former_pale: std(0xe9e1d2, { roughness: 0.7 }), IN_Coil_former_black: std(0x18171a, { roughness: 0.5 }), IN_Copper_wire: std(0xc07a45, { metalness: 1, roughness: 0.32 }),
    IN_Glass_egg: std(0xeef6f8, { transparent: true, opacity: 0.2, roughness: 0.04, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }),
    IN_Water: std(0x6fb3cc, { transparent: true, opacity: 0.3, roughness: 0.08, depthWrite: false, emissive: 0x6fd0ff, emissiveIntensity: 0 }), IN_PTFE_white: std(0xf4f4f0),
  };
  const podMat = std(0xc97a52, { metalness: 0.6, roughness: 0.34, envMapIntensity: 1.1 });
  seed.ready = Promise.allSettled([
    loadGLB(new URL('../assets/mahala_temple_glb.js', import.meta.url).href).then(g => {
      g.scene.traverse(o => { if (!o.isMesh) return; const part = partOf(o); o.material = matFor(o.material && o.material.name);
        if (part === 'PERSON') { o.visible = false; return; }
        const isGlass = /^RING_/.test(part), isGrid = part === 'FLOOR_GRID'; o.castShadow = !isGlass && !isGrid; o.receiveShadow = true; if (isGlass) o.renderOrder = 1; });
      seed.group.add(g.scene); seed.loaded = true; opt.onProgress && opt.onProgress('seed');
    }),
    loadGLB(new URL('../assets/centre_glb.js', import.meta.url).href).then(g => {
      g.scene.traverse(o => { if ((o.name === 'IN_MAGNET' || o.name === 'IN_STIRBAR')) seed.spin.push(o); if (!o.isMesh) return; let part = null; for (let n = o; n && !part; n = n.parent) { const m = /^IN_(EGG|WATER)/.exec(n.name || ''); if (m) part = m[1]; }
        o.material = CM[o.material && o.material.name] || CM.IN_Timber_hardwood; o.castShadow = !part; o.receiveShadow = true; if (part === 'WATER') o.renderOrder = 3; if (part === 'EGG') o.renderOrder = 4; });
      seed.group.add(g.scene); opt.onProgress && opt.onProgress('centre');
    }),
    loadGLB(new URL('../assets/pods_glb.js', import.meta.url).href).then(g => { g.scene.traverse(o => { if (o.isMesh) { o.material = podMat; o.castShadow = o.receiveShadow = true; } }); scene.add(g.scene); opt.onProgress && opt.onProgress('pods'); }),
  ]);
  seed.water = CM.IN_Water; seed.glowIn = glow(V3(0, 1.5, 0), 0x9fe0ff, 2.4, 0); seed.glowIn.userData.free = true;
  seed.crown = glow(V3(0, 6.6, 0), 0xffe2b0, 9, 0.55);

  /* ---------- dust in the air around you ---------- */
  const dustN = LOW ? 90 : 220, dustP = new Float32Array(dustN * 3); { const r = mulberry(3); for (let i = 0; i < dustN; i++) { dustP[i * 3] = (r() - 0.5) * 30; dustP[i * 3 + 1] = r() * 5; dustP[i * 3 + 2] = (r() - 0.5) * 30; } }
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustP, 3)), new THREE.PointsMaterial({ map: glowTex, color: 0xfff2dc, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false, fog: false })); dust.frustumCulled = false; scene.add(dust);

  /* ---------- time of day: the real sun over the Tankwa on 29 April 2027 ---------- */
  function sunPos(mins) {
    const LAT = -32.65, LON = 20.05, TZ = 2, R = Math.PI / 180;
    const utcMin = mins - TZ * 60, jd = Date.UTC(2027, 3, 29) / 86400000 + 2440587.5 + utcMin / 1440, t = (jd - 2451545) / 36525;
    const l0 = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360, m = 357.52911 + t * (35999.05029 - 0.0001537 * t), e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const mr = m * R, c = Math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * mr) * (0.019993 - 0.000101 * t) + Math.sin(3 * mr) * 0.000289;
    const omega = 125.04 - 1934.136 * t, lam = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * R);
    const eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega * R);
    const decl = Math.asin(Math.sin(eps * R) * Math.sin(lam * R)), y = Math.tan(eps * R / 2) ** 2, l0r = l0 * R;
    const eqt = 4 / R * (y * Math.sin(2 * l0r) - 2 * e * Math.sin(mr) + 4 * e * y * Math.sin(mr) * Math.cos(2 * l0r) - 0.5 * y * y * Math.sin(4 * l0r) - 1.25 * e * e * Math.sin(2 * mr));
    const tst = (((utcMin + eqt + 4 * LON) % 1440) + 1440) % 1440, ha = (tst / 4 - 180) * R, la = LAT * R;
    const cz = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha), el = 90 - Math.acos(clamp(cz, -1, 1)) / R;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(decl) * Math.cos(la)) / R + 180 + 360) % 360;
    return { az, el };
  }
  const SKY = { dayTop: C(0x86aed6), dayHor: C(0xf1e6d6), goldTop: C(0x6f8cb6), goldHor: C(0xf4bd8a), nightTop: C(0x050916), nightHor: C(0x1b2240), dusk: C(0x3b3a63) };
  const W = { clock: 17 * 60 + 2, night: 0, day: 1, sunDir: V3(0, 1, 0), el: 0 };
  function applyTime(mins) {
    W.clock = ((mins % 1440) + 1440) % 1440;
    const { az, el } = sunPos(W.clock), R = Math.PI / 180; W.el = el;
    W.sunDir.set(Math.sin(az * R) * Math.cos(el * R), Math.sin(el * R), -Math.cos(az * R) * Math.cos(el * R));
    const day = smooth(-5, 8, el), high = smooth(4, 28, el), night = 1 - smooth(-11, -3, el), gold = smooth(-5, 1, el) * (1 - smooth(3, 18, el));
    W.night = night; W.day = day;
    // by night the moon stands in for the sun, so the playa keeps soft shadows and a silver light
    const moon = night > 0.5;
    if (moon) { sun.color.set(0x8fa6d8); sun.intensity = 0.42 * night; W.lightDir = V3(-0.45, 0.72, 0.5).normalize(); }
    else { sun.intensity = 3.3 * smooth(-1.5, 6, el); sun.color.copy(C(0xff9550)).lerp(C(0xfff3e2), smooth(1, 26, el)); W.lightDir = W.sunDir.clone(); if (W.lightDir.y < 0.03) { W.lightDir.y = 0.03; W.lightDir.normalize(); } }
    sun.castShadow = moon || el > -1.5;
    hemi.color.copy(SKY.nightTop).lerp(C(0x3c4878), 0.7).lerp(C(0xf0b48a), gold * 0.5).lerp(C(0xcfdcea), high);
    hemi.groundColor.copy(C(0x15151d)).lerp(C(0xe6d4bf), day); hemi.intensity = 0.55 + 0.45 * day + 0.3 * night + 0.45 * smooth(-12, -2, el) * (1 - day);
    const top = SKY.nightTop.clone().lerp(SKY.dusk, smooth(-14, -4, el) * 0.6).lerp(SKY.goldTop, day).lerp(SKY.dayTop, high);
    const hor = SKY.nightHor.clone().lerp(C(0x8a6a7a), smooth(-12, -4, el) * 0.7).lerp(SKY.goldHor, day).lerp(SKY.dayHor, high);
    skyU.top.value.copy(top); skyU.hor.value.copy(hor); skyU.sunDir.value.copy(W.sunDir); skyU.glow.value = 0.4 + gold * 1.6; skyU.sunCol.value.copy(C(0xff9550).lerp(C(0xfff3e2), smooth(1, 26, el))).multiplyScalar(day); skyU.night.value = night;
    scene.fog.color.copy(hor); scene.fog.near = lerp(90, 50, night); scene.fog.far = lerp(1500, 900, night);
    hillMat.color.copy(hor).lerp(top, 0.35).multiplyScalar(lerp(0.86, 0.6, night));
    groundMat.color.copy(C(0x343647)).lerp(C(0xeac9a6), smooth(-10, 3, el)).lerp(C(0xd8c09b), high);
    stars.material.opacity = night * 0.95;
    renderer.toneMappingExposure = 1.0 + 0.25 * night - 0.07 * high;
    for (const g of seed.glass) { g.userData.base = 0.1 + 1.15 * night; g.opacity = 0.58 + 0.22 * night; }
    M.lamp.emissiveIntensity = 0.3 + 2.8 * night; M.canvas.emissiveIntensity = 0.42 * night; M.lotus.emissiveIntensity = 0.5 * night;
    ENV.forEach(m => { if (m.userData.envBase == null) m.userData.envBase = m.envMapIntensity; m.envMapIntensity = m.userData.envBase * (0.25 + 0.75 * day); });
    lantern.intensity = 80 * night; campLight.intensity = 70 * night; yardLight.intensity = 45 * night; mahalLight.intensity = 22 * night;
    postGlow.material.opacity = night * 0.9; postGlow.visible = night > 0.01;
    dust.material.opacity = 0.16 + 0.34 * gold + 0.1 * night;
    GLOWS.forEach(s => { if (s.userData.free) return; s.material.opacity = night * s.userData.k * s.userData.lit; s.visible = s.material.opacity > 0.004; });
    for (const g of gates) g.lampMat.emissiveIntensity = 0.25 + 2.4 * night + g.lit * 3;
  }
  applyTime(W.clock);

  const tmp = V3();
  /* ---------- the big coil on the Lotus Mahal's centre pole, and its field (carried over from the first build) ---------- */
  const coil = { boost: false, k: 0, at: V3(P.mahal.x, 1.3, P.mahal.z), mats: [] };
  { const g = new THREE.Group(); g.position.copy(coil.at); scene.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 14, 48).rotateX(Math.PI / 2), std(0x18171a, { roughness: 0.5 })); ring.castShadow = true; g.add(ring);
    const copper = std(0xc07a45, { metalness: 0.8, roughness: 0.32, emissive: 0x7a3c12, emissiveIntensity: 0.35 });
    // two windings that cross, each eight times round the ring and seven times through its hole
    for (const sg of [1, -1]) { class Wind extends THREE.Curve { getPoint(u, o = V3()) { const a = u * Math.PI * 16, b = sg * u * Math.PI * 14 + (sg < 0 ? 0.6 : 0), rr = 0.2 + 0.054 * Math.cos(b); return o.set(Math.cos(a) * rr, 0.054 * Math.sin(b), Math.sin(a) * rr); } }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new Wind(), LOW ? 220 : 420, 0.0055, 5, true), copper)); }
    // the toroidal field: light flowing up through the coil's heart and out round the tent
    const fg = new THREE.Group(), LOOPS = 20, PTS = 96, R = 0.42, A = 0.42, cols = [0xff9a4a, 0x3fd6e0, 0xffd84a];
    const loopPt = (phi, t, out = V3()) => { const rr = R + A * Math.cos(t); return out.set(Math.cos(phi) * rr, A * 1.25 * Math.sin(t), Math.sin(phi) * rr); };
    for (let i = 0; i < LOOPS; i++) { const phi = i / LOOPS * Math.PI * 2, pts = []; for (let j = 0; j <= PTS; j++) pts.push(loopPt(phi, j / PTS * Math.PI * 2));
      const m = new THREE.LineBasicMaterial({ color: cols[i % 3], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); coil.mats.push(m); fg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m)); }
    const N = LOOPS * 6, pos = new Float32Array(N * 3); coil.dotT = Array.from({ length: N }, (_, i) => ({ phi: (i % LOOPS) / LOOPS * Math.PI * 2, t: Math.random() * Math.PI * 2 }));
    coil.dotMat = new THREE.PointsMaterial({ map: glowTex, color: 0xfff1c8, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    coil.dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), coil.dotMat); coil.dots.frustumCulled = false; fg.add(coil.dots);
    fg.visible = false; fg.renderOrder = 7; g.add(fg); coil.field = fg; coil.loopPt = loopPt;
    spot('coil', coil.at, 1.7, 'The big coil', { pad: 0.5 }); }

  /* ---------- things to play: the three bells of the Lotus Mahal, the drums under the shade sail, the copper forms around The Seed ---------- */
  const play = { bells: [], drums: [], pods: [], hum: 0 };
  { const c = P.mahal, bellG = new THREE.CylinderGeometry(0.045, 0.13, 0.2, 16, 1, true), bm = std(0xe6bb45, { metalness: 0.3, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x6b4a10, emissiveIntensity: 0.5 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, at = V3(c.x + Math.cos(a) * 1.3, 0, c.z + Math.sin(a) * 1.3), g = new THREE.Group(), sc = 1.3 - i * 0.24; g.position.set(at.x, 4.25, at.z);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 2.5, 4).translate(0, -1.25, 0), M.pole), bell = new THREE.Mesh(bellG, bm), clap = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), bm);
      bell.position.y = -2.58; bell.scale.setScalar(sc); clap.position.y = -2.58 - 0.1 * sc; g.add(cord, bell, clap); scene.add(g);
      play.bells.push({ g, swing: 0, t: 0 }); spot('bell' + i, at.clone().setY(1.6), 1.15, ['Ring the low bell', 'Ring the middle bell', 'Ring the high bell'][i]); } }
  { const s = P.sail, sry = Math.atan2(-wayT(ST.sail).z, wayT(ST.sail).x), sb = B.at(s.x, s.z, sry), skin = std(0xf3e6cc, { roughness: 0.7 });
    [[-0.62, 0.1, 0.24, 0.5], [0, 0.45, 0.29, 0.42], [0.62, 0.1, 0.2, 0.58]].forEach(([x, z, rad, h], i) => { const at = sb.world(x, 0, z), g = new THREE.Group(); g.position.set(at.x, 0, at.z);
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.78, h, 20).translate(0, h / 2, 0), M.pineDark), top = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.04, rad * 1.04, 0.035, 20).translate(0, h, 0), skin); shell.castShadow = top.castShadow = true; g.add(shell, top); scene.add(g); solid(at.x, at.z, rad);
      play.drums.push({ g, hit: 0 }); spot('drum' + i, V3(at.x, h, at.z), 1.25, ['Play the low drum', 'Play the wide drum', 'Play the tall drum'][i]); }); }
  [[9.802, -5.659], [0, -11.319], [0, 11.319], [-9.802, 5.659], [-9.802, -5.659], [9.802, 5.659]].forEach(([x, z], i) => { const gl = glow(V3(x, 1.1, z), 0xffb070, 3.4, 0); gl.userData.free = true; play.pods.push({ gl, lit: 0 }); spot('pod' + i, V3(x, 0.8, z), 2.7, 'Touch the copper form'); });

  function update(dt, t, at) {
    { const inM = Math.hypot(at.x - P.mahal.x, at.z - P.mahal.z) < mahal.R, want = inM ? (coil.boost ? 1 : 0.55) : 0; coil.k += (want - coil.k) * Math.min(1, dt * 2.2); coil.field.visible = coil.k > 0.01;
      if (coil.field.visible) { const pulse = 0.8 + 0.2 * Math.sin(t * 1.6); coil.mats.forEach((m, i) => { m.opacity = coil.k * pulse * (0.32 + 0.18 * Math.sin(t * 0.9 + i)); }); coil.dotMat.opacity = coil.k * 0.95; coil.field.rotation.y += dt * 0.12;
        const dp = coil.dots.geometry.attributes.position, q = V3(); coil.dotT.forEach((d, i) => { d.t += dt * (0.7 + coil.k * 0.9); coil.loopPt(d.phi, d.t, q); dp.setXYZ(i, q.x, q.y, q.z); }); dp.needsUpdate = true; } }
    for (const b of play.bells) { b.swing = Math.max(0, b.swing - dt * 0.3); b.t += dt; b.g.rotation.z = Math.sin(b.t * 3.4) * 0.13 * b.swing; b.g.rotation.x = Math.cos(b.t * 2.9) * 0.04 * b.swing; }
    for (const d of play.drums) { d.hit = Math.max(0, d.hit - dt * 5); d.g.scale.y = 1 - 0.07 * d.hit; }
    for (const p of play.pods) { p.lit = Math.max(0, p.lit - dt * 0.3); p.gl.material.opacity = p.lit * 0.8; p.gl.visible = p.lit > 0.01; }
    play.hum = Math.max(0, play.hum - dt * 0.12); M.lotus.emissiveIntensity = 0.5 * W.night + play.hum * (0.55 + 0.2 * Math.sin(t * 6));
    skyU.uT.value = t;
    // the shadow box and the sky follow the walker
    sun.target.position.set(at.x, 0, at.z); sun.position.copy(sun.target.position).addScaledVector(W.lightDir, 120);
    sky.position.set(at.x, 0, at.z); stars.position.set(at.x, 0, at.z);
    // dust drifts on the wind and wraps around you
    const dp = dust.geometry.attributes.position; for (let i = 0; i < dustN; i++) { let x = dp.getX(i) + dt * 0.35, y = dp.getY(i) + Math.sin(t * 0.5 + i) * dt * 0.05, z = dp.getZ(i) + dt * 0.12; if (x - at.x > 15) x -= 30; if (x - at.x < -15) x += 30; if (z - at.z > 15) z -= 30; if (z - at.z < -15) z += 30; dp.setXYZ(i, x, y, z); } dp.needsUpdate = true;
    // the fire
    fire.flare = Math.max(0, fire.flare - dt * 0.4); const fk = 0.85 + 0.15 * Math.sin(t * 9.3) * Math.sin(t * 4.1) + fire.flare;
    fireLight.intensity = (4 + 9 * W.night + 16 * fire.flare) * fk; fire.glow.material.opacity = (0.25 + 0.55 * W.night) * fk; fire.glow.visible = true;
    for (const f of fire.flames) { f.material.uniforms.uK.value = fk; f.scale.setScalar(1 + fire.flare * 0.8); }
    const ep = fire.embers.geometry.attributes.position, ev = fire.embers.userData.v; for (let i = 0; i < ev.length; i++) { const e = ev[i]; e.t += dt; if (e.t > 3) { e.t = 0; e.x = (Math.random() - 0.5) * 0.5; e.z = (Math.random() - 0.5) * 0.5; } ep.setXYZ(i, fire.at.x + e.x + Math.sin(e.t * 2 + i) * 0.12 * e.t, 0.5 + e.t * (0.9 + (i % 5) * 0.12), fire.at.z + e.z + Math.cos(e.t * 1.7 + i) * 0.12 * e.t); } ep.needsUpdate = true;
    if (fire.flag) { const fp = fire.flag.geometry.attributes.position; for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(fp.getX(i) * 2.6 - t * 3.2) * 0.12 * fp.getX(i)); fp.needsUpdate = true; }
    // The Seed: the glass breathes when it is sounded; the stirrer turns in the water
    seed.pulse = Math.max(0, seed.pulse - dt * 0.22);
    const wave = seed.pulse * (0.6 + 0.4 * Math.sin(t * 5.2));
    seed.glass.forEach((g, i) => { g.emissiveIntensity = (g.userData.base || 0.1) + wave * (0.7 + 0.35 * Math.sin(t * 3 + i * 2.1)); });
    seed.water.emissiveIntensity = wave * 2.5; seed.glowIn.material.opacity = Math.min(1, wave * 1.2); seed.glowIn.visible = wave > 0.01; seed.glowIn.scale.setScalar(2.4 + seed.pulse * 3);
    for (const o of seed.spin) o.rotation.y += dt * (1.5 + seed.pulse * 10);
    // gates fade after you pass; frames in the yard ease up
    for (const g of gates) if (g.lit > 0) { g.lit = Math.max(0, g.lit - dt * 0.25); g.lampMat.emissiveIntensity = 0.25 + 2.4 * W.night + g.lit * 3; g.glow.material.opacity = Math.min(1, W.night * 0.9 + g.lit); g.glow.visible = true; }
    yard.frames.forEach((f, i) => { const want = i < yard.raised ? f.userData.up : f.userData.down; if (Math.abs(f.rotation.x - want) > 0.001) f.rotation.x = lerp(f.rotation.x, want, 1 - Math.exp(-1.6 * dt)); });
  }
  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 68; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  return { renderer, scene, camera, W, applyTime, update, resize, spots, seats, gates, fire, seed, yard, mahal, play, coil, glow, glowTex, std, M, LOW };
}
