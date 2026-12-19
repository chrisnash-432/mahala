// The figures of the Mahalaverse: you, the camp's wanderers, and anyone else who is walking with you.
// Every figure is drawn in the browser from simple shapes (nothing to download, light enough for a phone, never mistaken for a
// real person). A character is a body, a cut of robe, and a kit: the headwear, the thing carried and the way of moving that
// make each of the eleven archetypes readable from across the playa by silhouette alone.
import { THREE, clamp, lerp, damp } from './core.js';

export const ROBES = [
  { key: 'sand', name: 'Desert sand', robe: 0xe8dcc6, accent: 0xb8743f },
  { key: 'protea', name: 'Protea pink', robe: 0xd8197f, accent: 0xffd81f },
  { key: 'sky', name: 'Tankwa sky', robe: 0x14a8e0, accent: 0xf6f1e8 },
  { key: 'sun', name: 'Lantern gold', robe: 0xffd81f, accent: 0xd8197f },
  { key: 'teal', name: 'Sea teal', robe: 0x2b8c8a, accent: 0xe3a33b },
  { key: 'ink', name: 'Night ink', robe: 0x2d2a3a, accent: 0x14a8e0 },
  { key: 'copper', name: 'Copper', robe: 0xb8743f, accent: 0xf6f1e8 },
  { key: 'pearl', name: 'Pearl', robe: 0xf6f1e8, accent: 0x2b8c8a },
];
export const HEADS = [{ key: 'hood', name: 'Hood' }, { key: 'hat', name: 'Wide hat' }, { key: 'crown', name: 'Leaf crown' }, { key: 'bare', name: 'Bare' }];
export const EMOTES = [{ key: 'wave', name: 'Wave', len: 2.2 }, { key: 'bow', name: 'Bow', len: 2.4 }, { key: 'seed', name: 'Offer a seed of light', len: 3.2 }, { key: 'dance', name: 'Dance', len: 4.5 }];
const EMOTE_LEN = Object.fromEntries(EMOTES.map(e => [e.key, e.len]));

// The eleven archetypes as characters, drawn from what their cards show.
// robe/accent: their own colours. cut: a 'long' robe, or a 'coat' that shows the legs.
// kit: what they wear and carry. move: how they carry themselves (pace of the stride, bounce, lean, sway when still).
// line: one sentence on the design, shown in the character maker.
export const CHARACTERS = [
  { key: 'alchemist', title: 'The Alchemist', robe: 0x5b3a78, accent: 0xe3a33b, cut: 'long', kit: ['cap', 'beardGrey', 'flask'], move: { pace: 0.9, bounce: 0.7, lean: 0.06, sway: 0.5 }, line: 'A pointed cap, a long beard, and a flask of light held out ahead.' },
  { key: 'conductor', title: 'The Conductor', robe: 0x2b8c8a, accent: 0xffd81f, cut: 'coat', kit: ['sunDisc', 'baton'], move: { pace: 1.05, bounce: 0.8, lean: -0.03, sway: 1.4 }, line: 'A sun behind the head and a baton in the hand, always keeping time.' },
  { key: 'entertainer', title: 'The Entertainer', robe: 0xffd81f, accent: 0xd8197f, cut: 'coat', kit: ['ruff', 'juggle'], move: { pace: 1.15, bounce: 1.6, lean: 0, sway: 1.2 }, line: 'A ruffled collar and three bright balls that never quite land.' },
  { key: 'guardian', title: 'The Guardian', robe: 0x2d2a3a, accent: 0xd4aa3c, cut: 'long', kit: ['halo', 'wings', 'staff'], move: { pace: 0.85, bounce: 0.4, lean: -0.04, sway: 0.2 }, line: 'Golden wings at rest, a halo, and a staff planted in the ground.' },
  { key: 'magician', title: 'The Magician', robe: 0x1f2d6b, accent: 0xf6f1e8, cut: 'long', kit: ['brimHat', 'cards'], move: { pace: 1.0, bounce: 0.9, lean: 0.02, sway: 0.8 }, line: 'A wide brimmed hat and a fan of cards that floats beside the hand.' },
  { key: 'muse', title: 'The Muse', robe: 0xd8197f, accent: 0xffc8de, cut: 'long', kit: ['hairRainbow', 'flowers', 'aura'], move: { pace: 1.0, bounce: 1.1, lean: -0.02, sway: 1.0 }, line: 'Flowing hair in every colour, flowers, and a soft glow all around.' },
  { key: 'mother', title: 'The Mother', robe: 0xe8dcc6, accent: 0xb4523f, cut: 'long', kit: ['hairRed', 'flowers', 'shawl', 'medals'], move: { pace: 0.9, bounce: 0.6, lean: 0, sway: 0.6 }, line: 'Long red hair, a wreath of flowers, a shawl, the sun and the moon.' },
  { key: 'sage', title: 'The Sage', robe: 0x3f7a54, accent: 0xf6f1e8, cut: 'long', kit: ['hood', 'beardWhite', 'staff', 'book'], move: { pace: 0.75, bounce: 0.4, lean: 0.1, sway: 0.3 }, line: 'A green hooded robe, a white beard, a staff and the great book.' },
  { key: 'seeker', title: 'The Seeker', robe: 0x14a8e0, accent: 0x7a4a2a, cut: 'coat', kit: ['tricorn', 'spyglass', 'satchel'], move: { pace: 1.2, bounce: 1.0, lean: 0.05, sway: 0.7 }, line: 'A three cornered hat, a long coat, a spyglass and a satchel.' },
  { key: 'trickster', title: 'The Trickster', robe: 0xc8281f, accent: 0x1c1a1c, cut: 'coat', kit: ['jester', 'mask'], move: { pace: 1.25, bounce: 2.0, lean: 0.03, sway: 1.8 }, line: 'Red and black, a two horned cap with bells, half a laughing mask.' },
  { key: 'wildone', title: 'The Wild One', robe: 0x2f6b3a, accent: 0xe3a33b, cut: 'long', kit: ['antlers', 'leafCape', 'wolf'], move: { pace: 1.15, bounce: 1.3, lean: 0.08, sway: 1.1 }, line: 'A crown of branches, a cloak of leaves, and a grey wolf alongside.' },
];
export const CHAR_BY = Object.fromEntries(CHARACTERS.map(c => [c.key, c]));
const PLAIN_MOVE = { pace: 1, bounce: 1, lean: 0, sway: 0.6 };

const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 18);
const G = {
  long: lathe([[0.31, -0.5], [0.29, -0.3], [0.25, 0], [0.2, 0.4], [0.185, 0.62], [0.215, 0.8], [0.2, 0.86], [0.1, 0.92], [0, 0.93]]),
  coat: lathe([[0.27, -0.12], [0.25, 0], [0.2, 0.4], [0.185, 0.62], [0.215, 0.8], [0.2, 0.86], [0.1, 0.92], [0, 0.93]]),
  head: new THREE.SphereGeometry(0.115, 16, 12), eye: new THREE.SphereGeometry(0.013, 8, 6), hood: new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(-0.85),
  brim: new THREE.CylinderGeometry(0.27, 0.29, 0.02, 20), crownHat: new THREE.CylinderGeometry(0.1, 0.125, 0.11, 16), leaf: new THREE.TorusGeometry(0.12, 0.022, 6, 18),
  upper: new THREE.CylinderGeometry(0.052, 0.058, 0.29, 10).translate(0, -0.145, 0), fore: new THREE.CylinderGeometry(0.058, 0.07, 0.27, 10).translate(0, -0.135, 0), hand: new THREE.SphereGeometry(0.048, 10, 8),
  leg: new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8).translate(0, -0.25, 0), foot: new THREE.BoxGeometry(0.09, 0.06, 0.2).translate(0, -0.5, 0.05),
  sash: new THREE.TorusGeometry(0.2, 0.03, 6, 20), lamp: new THREE.BoxGeometry(0.08, 0.11, 0.08),
  cone: new THREE.ConeGeometry(1, 1, 14), cyl: new THREE.CylinderGeometry(1, 1, 1, 12), sph: new THREE.SphereGeometry(1, 12, 9), box: new THREE.BoxGeometry(1, 1, 1),
  torus: new THREE.TorusGeometry(1, 0.1, 6, 24), disc: new THREE.CircleGeometry(1, 24), tri: new THREE.ConeGeometry(1, 1, 3),
  wing: (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.2, 0.5, 0.5, 0.62, 0.62, 0.5); s.bezierCurveTo(0.5, 0.3, 0.52, 0.1, 0.42, -0.14); s.bezierCurveTo(0.34, -0.36, 0.2, -0.5, 0.1, -0.66); s.bezierCurveTo(0.08, -0.4, 0.02, -0.2, 0, 0); return new THREE.ShapeGeometry(s, 8); })(),
};
const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, o));
const S = { clay: mat(0xcdb8a2, { roughness: 0.9 }), ink: mat(0x2d2a28, { roughness: 0.5 }), white: mat(0xf4f1ea), grey: mat(0x9a9a9e), gold: mat(0xe6bb45, { metalness: 0.15, roughness: 0.45, emissive: 0x6b4a10, emissiveIntensity: 0.5, side: THREE.DoubleSide }), wood: mat(0x7a5a3c),
  leafG: mat(0x4f8a3c, { side: THREE.DoubleSide }), red: mat(0xb4402a), page: mat(0xf6efe0), wolf: mat(0x8d9096), wing: mat(0xf0d27a, { metalness: 0.1, roughness: 0.6, emissive: 0x6b4a10, emissiveIntensity: 0.35, side: THREE.DoubleSide }),
  lamp: mat(0xffd9a0, { emissive: 0xffb860, emissiveIntensity: 2.2 }), flask: mat(0x9fe8ff, { emissive: 0x5fd0ff, emissiveIntensity: 1.6 }) };
const RAINBOW = [0xd8197f, 0xffd81f, 0x14a8e0, 0x2b8c8a, 0xe3a33b].map(c => mat(c));
const BALLS = [0xd8197f, 0x14a8e0, 0xffd81f].map(c => mat(c, { emissive: c, emissiveIntensity: 0.25 }));

function tagSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '40px Jost, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(490, g.measureText(text).width + 44); g.fillStyle = 'rgba(28,24,22,.62)'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 68, 34); g.fill(); g.fillStyle = '#fbf6ea'; g.fillText(text, 256, 50, 450);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(1.5, 0.28, 1); s.position.y = 2.2; s.renderOrder = 20; return s;
}

export function makeFigure(look = {}, glowTex) {
  const lk = Object.assign({ arch: '', robe: 'sand', head: 'hood', name: '' }, look);
  const root = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.55; root.add(body);
  const robeMat = mat(0xffffff, { roughness: 0.85 }), accMat = mat(0xffffff, { roughness: 0.7, side: THREE.DoubleSide });
  const add = (geo, m, p, to = body, s) => { const o = new THREE.Mesh(geo, m); if (p) o.position.set(...p); if (s) { if (s.length) o.scale.set(...s); else o.scale.setScalar(s); } o.castShadow = true; to.add(o); return o; };
  const robeLong = add(G.long, robeMat), robeCoat = add(G.coat, robeMat); const sash = add(G.sash, accMat, [0, 0.36, 0]); sash.rotation.x = Math.PI / 2;
  const headG = new THREE.Group(); headG.position.set(0, 1.03, 0); body.add(headG);
  add(G.head, S.clay, null, headG); for (const sd of [-1, 1]) add(G.eye, S.ink, [sd * 0.042, 0.012, 0.104], headG).castShadow = false;   // two small eyes, so you can tell who is looking at you
  // arms with an elbow, so a hand can hold something out, reach for a staff or wave properly
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(); a.position.set(sd * 0.215, 0.8, 0); body.add(a); add(G.upper, robeMat, null, a); const f = new THREE.Group(); f.position.y = -0.29; a.add(f); add(G.fore, robeMat, null, f); add(G.hand, S.clay, [0, -0.29, 0], f); a.userData.fore = f; return a; });
  const fore = arms.map(a => a.userData.fore);
  const legMats = [mat(0xffffff), mat(0xffffff)];
  const legs = [-1, 1].map((sd, i) => { const l = new THREE.Group(); l.position.set(sd * 0.1, 0.52, 0); root.add(l); add(G.leg, legMats[i], null, l); add(G.foot, accMat, null, l); return l; });
  const mkGlow = (col, size, o = 0) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(size); return s; };
  // the lantern in the left hand, lit after dark; the seed of light, offered from both hands
  const lamp = add(G.lamp, S.lamp, [0, -0.38, 0.02], fore[0]); lamp.castShadow = false;
  const lampGlow = mkGlow(0xffc070, 0.9); lampGlow.position.set(0, -0.38, 0.02); fore[0].add(lampGlow);
  const seedGlow = mkGlow(0xfff0b0, 0.7); root.add(seedGlow);
  let tag = null, kit = [], live = [];                       // kit: the pieces of the current character; live: their small per-frame movements
  const F = { root, look: lk, anim: 'idle', emote: null, emoteT: 0, speed: 0, phase: Math.random() * 6, sitK: 0, fp: false, night: 0, headYaw: 0, headPitch: 0, move: PLAIN_MOVE, hold: null, t: Math.random() * 9, conduct: 0, juggling: false };
  const rx = (m, a) => { m.rotation.x = a; return m; };

  /* ---------- the kits ---------- */
  const K = {
    hood: () => [add(G.hood, robeMat, [0, 0.012, -0.012], headG)],
    hat: () => [add(G.brim, accMat, [0, 0.08, 0], headG), add(G.crownHat, accMat, [0, 0.135, 0], headG)],
    crown: () => [rx(add(G.leaf, accMat, [0, 0.07, 0], headG), Math.PI / 2)],
    bare: () => [],
    cap: () => [rx(add(G.cone, accMat, [0, 0.21, -0.03], headG, [0.105, 0.32, 0.105]), -0.2), rx(add(G.torus, S.gold, [0, 0.07, 0], headG, [0.108, 0.108, 0.2]), Math.PI / 2)],
    beardGrey: () => [rx(add(G.cone, S.grey, [0, -0.25, 0.07], headG, [0.085, 0.36, 0.06]), Math.PI)],
    beardWhite: () => [rx(add(G.cone, S.white, [0, -0.29, 0.07], headG, [0.095, 0.42, 0.065]), Math.PI)],
    flask: () => { F.hold = 'out'; const a = add(G.sph, S.flask, [0, -0.39, 0.03], fore[1], 0.075), b = add(G.cyl, S.flask, [0, -0.39, 0.12], fore[1], [0.022, 0.08, 0.022]); b.rotation.x = Math.PI / 2; a.castShadow = false; const g = mkGlow(0x7fe0ff, 0.6, 0.7); g.position.copy(a.position); fore[1].add(g); return [a, b, g]; },
    baton: () => { F.hold = 'out'; const b = add(G.cyl, S.white, [0, -0.33, 0.2], fore[1], [0.008, 0.42, 0.008]); b.rotation.x = Math.PI / 2 - 0.3; live.push(() => { F.conduct = F.speed < 0.2 && !F.emote && F.anim !== 'sit' ? Math.sin(F.t * 3.1) : 0; }); return [b]; },
    sunDisc: () => { const out = [add(G.disc, S.gold, [0, 0.03, -0.13], headG, 0.23)]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = add(G.tri, S.gold, [Math.sin(a) * 0.27, 0.03 + Math.cos(a) * 0.27, -0.13], headG, [0.022, 0.09, 0.008]); r.rotation.z = -a; out.push(r); } return out; },
    ruff: () => { const out = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; out.push(add(G.sph, i % 2 ? S.white : accMat, [Math.sin(a) * 0.17, 0.9, Math.cos(a) * 0.17], body, [0.065, 0.03, 0.065])); } return out; },
    juggle: () => { const balls = BALLS.map(m => add(G.sph, m, [0, 0, 0], body, 0.045)); live.push(() => { const on = F.speed < 0.2 && F.anim !== 'sit' && !F.emote; F.juggling = on; balls.forEach((b, i) => { const u = (F.t * 1.5 + i / 3) % 1, h = (u % 0.5) * 2, x = (u < 0.5 ? -1 : 1) * 0.2 * (1 - 2 * h); b.visible = !F.fp; if (on) b.position.set(x, 0.62 + Math.sin(h * Math.PI) * 0.62, 0.3); else b.position.set(-0.24 + i * 0.03, 0.28, 0.12 + i * 0.03); }); }); return balls; },
    halo: () => [rx(add(G.torus, S.gold, [0, 0.2, -0.02], headG, [0.13, 0.13, 0.12]), Math.PI / 2)],
    wings: () => { const ws = [-1, 1].map(sd => { const w = add(G.wing, S.wing, [sd * 0.06, 0.74, -0.21], body, [sd * 1.1, 1.1, 1]); w.rotation.y = sd * 0.5; return w; }); live.push(() => { const o = 0.5 + Math.sin(F.t * 1.3) * 0.06 - clamp(F.speed / 5, 0, 0.3) - (F.emote === 'wave' || F.emote === 'dance' ? 0.45 : 0); ws[0].rotation.y = lerp(ws[0].rotation.y, -o, 0.1); ws[1].rotation.y = lerp(ws[1].rotation.y, o, 0.1); }); return ws; },
    staff: () => { F.hold = 'staff'; return [add(G.cyl, S.wood, [0.38, 0.42, 0.2], body, [0.018, 1.85, 0.018]), add(G.sph, S.gold, [0.38, 1.37, 0.2], body, 0.045)]; },
    book: () => [add(G.box, S.red, [-0.21, 0.3, 0.16], body, [0.05, 0.2, 0.15]), add(G.box, S.page, [-0.21, 0.3, 0.166], body, [0.036, 0.18, 0.15])],
    brimHat: () => [add(G.cyl, robeMat, [0, 0.085, 0], headG, [0.33, 0.016, 0.33]), add(G.cone, robeMat, [0, 0.2, 0], headG, [0.12, 0.24, 0.12]), rx(add(G.torus, accMat, [0, 0.1, 0], headG, [0.118, 0.118, 0.16]), Math.PI / 2)],
    cards: () => { const cs = [0, 1, 2].map(i => add(G.box, i === 1 ? S.red : S.white, [0, 0, 0], body, [0.1, 0.145, 0.005])); live.push(() => cs.forEach((c, i) => { const a = F.t * 0.9 + i * 2.094; c.visible = !F.fp; c.position.set(0.34 + Math.sin(a) * 0.11, 0.42 + Math.sin(F.t * 1.7 + i) * 0.04, 0.22 + Math.cos(a) * 0.11); c.rotation.set(0.2, a, 0.15); })); return cs; },
    hairRainbow: () => { const out = RAINBOW.map((m, i) => rx(add(G.sph, m, [(i - 2) * 0.05, -0.2, -0.115 + Math.abs(i - 2) * 0.014], headG, [0.034, 0.3, 0.034]), 0.1)); live.push(() => out.slice(0, 5).forEach((h, i) => { h.rotation.x = 0.1 + clamp(F.speed, 0, 4) * 0.05 + Math.sin(F.t * 2 + i) * 0.03; })); out.push(add(G.hood, RAINBOW[0], [0, 0.012, -0.014], headG)); return out; },
    hairRed: () => [rx(add(G.sph, S.red, [0, -0.2, -0.11], headG, [0.125, 0.32, 0.05]), 0.1), add(G.hood, S.red, [0, 0.012, -0.014], headG)],
    flowers: () => { const out = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; out.push(add(G.sph, [BALLS[0], BALLS[2], S.white][i % 3], [Math.sin(a) * 0.118, 0.085, Math.cos(a) * 0.118], headG, 0.028)); } return out; },
    aura: () => { const g = mkGlow(0xffd6ea, 1.4, 0.2); g.position.set(0, 1.0, 0); body.add(g); return [g]; },
    shawl: () => [rx(add(G.torus, accMat, [0, 0.78, 0], body, [0.2, 0.2, 0.5]), Math.PI / 2), rx(add(G.cone, accMat, [0, 0.52, -0.18], body, [0.2, 0.5, 0.05]), Math.PI)],
    medals: () => [add(G.disc, S.gold, [-0.07, 0.62, 0.2], body, 0.035), add(G.disc, S.white, [0.07, 0.62, 0.2], body, 0.035)],
    tricorn: () => { const b = add(G.tri, accMat, [0, 0.095, 0], headG, [0.3, 0.05, 0.3]); b.rotation.x = Math.PI; return [b, add(G.sph, accMat, [0, 0.1, 0], headG, [0.115, 0.08, 0.115]), add(G.sph, S.gold, [0, 0.1, 0.12], headG, 0.018)]; },
    spyglass: () => { F.hold = 'out'; const s = add(G.cyl, S.gold, [0, -0.34, 0.1], fore[1], [0.02, 0.26, 0.02]); s.rotation.x = Math.PI / 2; return [s]; },
    satchel: () => { const sp = add(G.box, accMat, [-0.02, 0.55, 0.19], body, [0.5, 0.025, 0.03]); sp.rotation.z = -0.9; return [add(G.box, accMat, [-0.25, 0.2, 0.02], body, [0.07, 0.18, 0.2]), sp]; },
    jester: () => { const out = [add(G.hood, accMat, [0, 0.012, -0.012], headG)]; for (const sd of [-1, 1]) { const h = add(G.cone, sd < 0 ? robeMat : accMat, [sd * 0.1, 0.14, 0], headG, [0.07, 0.3, 0.07]); h.rotation.z = -sd * 0.75; out.push(h, add(G.sph, S.gold, [sd * 0.215, 0.235, 0], headG, 0.025)); } return out; },
    mask: () => [add(G.sph, S.white, [0.04, 0, 0.06], headG, [0.07, 0.1, 0.07])],
    antlers: () => { const out = K.crown(); for (const sd of [-1, 1]) for (const [x, y, rz, L] of [[0.07, 0.17, 0.5, 0.3], [0.14, 0.24, 1.0, 0.16], [0.1, 0.27, 0.1, 0.16]]) { const b = add(G.cyl, S.wood, [sd * x, y, -0.01], headG, [0.011, L, 0.011]); b.rotation.z = -sd * rz; out.push(b); } return out; },
    leafCape: () => { const out = []; for (let i = 0; i < 7; i++) { const a = Math.PI * (0.62 + i / 6 * 0.76), l = add(G.cone, i % 2 ? S.leafG : accMat, [Math.sin(a) * 0.21, 0.44, Math.cos(a) * 0.21], body, [0.1, 0.8, 0.02]); l.rotation.set(Math.PI + 0.1, a, 0, 'YXZ'); out.push(l); } return out; },
    wolf: () => { const w = new THREE.Group(); w.position.set(-0.72, 0, -0.2); root.add(w); const part = (g, p, s, m = S.wolf) => add(g, m, p, w, s);
      part(G.box, [0, 0.42, 0], [0.2, 0.22, 0.56]); part(G.box, [0, 0.56, 0.36], [0.16, 0.18, 0.2]); part(G.box, [0, 0.52, 0.5], [0.08, 0.08, 0.14]); part(G.sph, [0, 0.53, 0.575], 0.018, S.ink);
      for (const sd of [-1, 1]) { part(G.tri, [sd * 0.055, 0.69, 0.33], [0.035, 0.09, 0.035]); part(G.sph, [sd * 0.05, 0.6, 0.46], 0.014, S.gold); }
      const tail = part(G.cone, [0, 0.42, -0.4], [0.05, 0.34, 0.05]); tail.rotation.x = -1.9;
      const wl = [[-0.07, 0.2], [0.07, 0.2], [-0.07, -0.2], [0.07, -0.2]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 0.34, z); w.add(l); add(G.box, S.wolf, [0, -0.17, 0], l, [0.05, 0.34, 0.06]); return l; });
      live.push(dt => { const sit = F.anim === 'sit', s = F.speed > 0.15 && !sit ? Math.sin(F.phase * 1.6) * 0.6 : 0; wl[0].rotation.x = wl[3].rotation.x = s; wl[1].rotation.x = wl[2].rotation.x = -s; tail.rotation.z = Math.sin(F.t * 3) * 0.25; w.rotation.x = damp(w.rotation.x, sit ? -0.3 : 0, 6, dt); w.position.y = damp(w.position.y, sit ? 0.2 : 0, 6, dt); });
      return [w]; },
  };

  F.setLook = (l) => {
    Object.assign(lk, l); const ch = CHAR_BY[lk.arch] || null, r = ROBES.find(x => x.key === lk.robe) || ROBES[0];
    for (const m of kit) { if (m.parent) m.parent.remove(m); if (m.isSprite) m.material.dispose(); }                 // out with the old kit
    kit = []; live = []; F.hold = null; F.conduct = 0; F.juggling = false;
    robeMat.color.set(ch ? ch.robe : r.robe); accMat.color.set(ch ? ch.accent : r.accent); F.move = ch ? ch.move : PLAIN_MOVE;
    const coat = !!ch && ch.cut === 'coat', motley = lk.arch === 'trickster'; robeLong.visible = !coat; robeCoat.visible = coat;
    legMats[0].color.set(coat ? (motley ? ch.accent : 0x3a3230) : 0xcdb8a2); legMats[1].color.set(coat ? (motley ? ch.robe : 0x3a3230) : 0xcdb8a2);
    for (const k of (ch ? ch.kit : [lk.head])) if (K[k]) kit.push(...K[k]());
    if (tag) { root.remove(tag); tag.material.map.dispose(); tag.material.dispose(); tag = null; }
    if (lk.name && !F.self) { tag = tagSprite(lk.name); root.add(tag); }
  };
  // in first person your own head is not drawn (you are looking out of it); the rest of you is, so you see your robe, hands and shadow
  F.setFirstPerson = (on) => { F.fp = on; headG.visible = !on; };
  F.play = (e) => { if (EMOTE_LEN[e]) { F.emote = e; F.emoteT = 0; } };
  F.update = (dt) => {
    const mv = F.move; F.t += dt;
    const sit = F.anim === 'sit'; F.sitK = damp(F.sitK, sit ? 1 : 0, 6, dt);
    const moving = F.speed > 0.15 && !sit; F.phase += dt * (moving ? (2.2 + F.speed * 3.3) * mv.pace : 1.2);
    const sw = moving ? Math.sin(F.phase) * clamp(F.speed / 1.6, 0.3, 1) : 0, br = Math.sin(F.t * 1.1) * 0.012;
    // shoulder (a), elbow (e) and sideways (z) for the left and right arm; then the whole body
    let aL = sw * 0.55, aR = -sw * 0.55, eL = -0.12 - Math.max(0, -sw) * 0.35, eR = -0.12 - Math.max(0, sw) * 0.35, zL = 0.07, zR = -0.07;
    let tilt = (moving ? 0.05 : 0) + mv.lean, bob = moving ? Math.abs(Math.cos(F.phase)) * 0.035 * mv.bounce : br, spin = moving || sit ? 0 : Math.sin(F.t * 0.7) * 0.05 * mv.sway, roll = moving ? Math.sin(F.phase) * 0.02 * mv.bounce : sit ? 0 : Math.sin(F.t * 0.9) * 0.012 * mv.sway, seedO = 0;
    // what the character carries shapes the right arm: held out ahead, or reaching for a staff planted at their side
    if (F.hold === 'out') { aR = -0.5 + sw * 0.08; eR = -1.05; zR = -0.05; if (F.conduct) { aR += F.conduct * 0.35; eR -= Math.cos(F.t * 3.1) * 0.3; } }
    else if (F.hold === 'staff') { aR = -0.6; eR = -0.85; zR = 0.3; }
    if (F.juggling) { aL = -0.5 + Math.sin(F.t * 9.4) * 0.12; aR = -0.5 - Math.sin(F.t * 9.4) * 0.12; eL = eR = -1.2; }
    if (F.night > 0.3 && !F.fp) { aL = -0.3 + sw * 0.1; eL = -0.75; }                    // the lantern is held out a little
    if (F.emote) {
      F.emoteT += dt; const T = EMOTE_LEN[F.emote], u = F.emoteT / T, env = Math.sin(Math.min(1, u) * Math.PI), up = Math.min(1, env * 2);
      if (F.emote === 'wave') { aR = lerp(aR, F.fp ? -1.7 : -2.5, up); eR = lerp(eR, -0.35, up); zR = lerp(zR, (F.fp ? -0.5 : -0.3) + Math.sin(F.emoteT * 9) * 0.34, up); }
      else if (F.emote === 'bow') { tilt = 0.62 * env; aL = lerp(aL, 0.1, env); eL = lerp(eL, -1.5, env); zL = lerp(zL, 0.5, env); }
      else if (F.emote === 'seed') { const a = F.fp ? -0.75 : -1.0; aL = lerp(aL, a, up); aR = lerp(aR, a, up); eL = eR = lerp(-0.2, -0.7, up); zL = F.fp ? 0.12 : -0.22; zR = -zL; seedO = env; }
      else if (F.emote === 'dance') { bob = Math.abs(Math.sin(F.emoteT * 6.2)) * 0.09; aL = -2.2 + Math.sin(F.emoteT * 6.2) * 0.6; aR = -2.2 - Math.sin(F.emoteT * 6.2) * 0.6; eL = eR = -0.5; zL = 0.5; zR = -0.5; spin = Math.sin(F.emoteT * 3.1) * 0.5; }
      if (u >= 1) F.emote = null;
    }
    const k = 1 - Math.exp(-14 * dt);
    arms[0].rotation.x = lerp(arms[0].rotation.x, aL, k); arms[1].rotation.x = lerp(arms[1].rotation.x, aR, k);
    arms[0].rotation.z = lerp(arms[0].rotation.z, zL, k); arms[1].rotation.z = lerp(arms[1].rotation.z, zR, k);
    fore[0].rotation.x = lerp(fore[0].rotation.x, eL, k); fore[1].rotation.x = lerp(fore[1].rotation.x, eR, k);
    body.rotation.x = lerp(body.rotation.x, tilt, k); body.rotation.y = lerp(body.rotation.y, spin, k); body.rotation.z = lerp(body.rotation.z, roll, k);
    body.position.y = 0.55 + bob - F.sitK * 0.36;
    legs[0].rotation.x = lerp(-sw * 0.6, -1.45, F.sitK); legs[1].rotation.x = lerp(sw * 0.6, -1.45, F.sitK);
    legs[0].position.y = legs[1].position.y = 0.52 - F.sitK * 0.36;
    headG.rotation.y = lerp(headG.rotation.y, clamp(F.headYaw, -1, 1), k); headG.rotation.x = lerp(headG.rotation.x, clamp(F.headPitch, -0.6, 0.6), k);
    const ln = F.night > 0.3 && !F.fp; lamp.visible = ln; lampGlow.visible = ln; lampGlow.material.opacity = ln ? 0.85 : 0;
    seedGlow.visible = seedO > 0.01; if (seedGlow.visible) { seedGlow.position.set(0, 1.35 + (F.emoteT / 3.2) * 1.1, 0.3); seedGlow.material.opacity = seedO; seedGlow.scale.setScalar(0.5 + seedO * 0.6); }
    for (const f of live) f(dt);
  };
  F.dispose = () => { for (const m of kit) if (m.isSprite) m.material.dispose(); robeMat.dispose(); accMat.dispose(); legMats.forEach(m => m.dispose()); if (tag) { tag.material.map.dispose(); tag.material.dispose(); } };
  F.setLook(lk);
  return F;
}
