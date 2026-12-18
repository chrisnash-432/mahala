// The figures of the Mahalaverse: you, the camp's wanderers, and anyone else who is walking with you.
// One simple robed builder, drawn from a few shapes, so it runs on a phone and nobody is mistaken for a real person.
import { THREE, V3, clamp, lerp, damp } from './core.js';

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

const G = {
  robe: new THREE.LatheGeometry([[0.31, -0.5], [0.29, -0.3], [0.25, 0], [0.2, 0.4], [0.185, 0.62], [0.215, 0.8], [0.2, 0.86], [0.1, 0.92], [0, 0.93]].map(([r, y]) => new THREE.Vector2(r, y)), 18),
  head: new THREE.SphereGeometry(0.115, 16, 12), hood: new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
  brim: new THREE.CylinderGeometry(0.27, 0.29, 0.02, 20), crownHat: new THREE.CylinderGeometry(0.1, 0.125, 0.11, 16), leaf: new THREE.TorusGeometry(0.12, 0.022, 6, 18),
  arm: new THREE.CylinderGeometry(0.05, 0.062, 0.54, 10).translate(0, -0.27, 0), hand: new THREE.SphereGeometry(0.048, 10, 8),
  leg: new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8).translate(0, -0.25, 0), foot: new THREE.BoxGeometry(0.09, 0.06, 0.2).translate(0, -0.5, 0.05),
  eye: new THREE.SphereGeometry(0.013, 8, 6),
  sash: new THREE.TorusGeometry(0.2, 0.03, 6, 20), lamp: new THREE.BoxGeometry(0.08, 0.11, 0.08),
};
const clay = new THREE.MeshStandardMaterial({ color: 0xcdb8a2, roughness: 0.9 });
const ink = new THREE.MeshStandardMaterial({ color: 0x2d2a28, roughness: 0.5 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb860, emissiveIntensity: 2.2 });

function tagSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.font = '40px Jost, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(490, g.measureText(text).width + 44); g.fillStyle = 'rgba(28,24,22,.62)'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 68, 34); g.fill(); g.fillStyle = '#fbf6ea'; g.fillText(text, 256, 50, 450);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(1.5, 0.28, 1); s.position.y = 2.0; s.renderOrder = 20; return s;
}

export function makeFigure(look = {}, glowTex) {
  const lk = Object.assign({ robe: 'sand', head: 'hood', name: '' }, look);
  const root = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.55; root.add(body);
  const robeMat = new THREE.MeshStandardMaterial({ roughness: 0.85 }), accMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const add = (geo, mat, p, to = body) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); m.castShadow = true; to.add(m); return m; };
  add(G.robe, robeMat); const sash = add(G.sash, accMat, [0, 0.36, 0]); sash.rotation.x = Math.PI / 2;
  const headG = new THREE.Group(); headG.position.set(0, 1.03, 0); body.add(headG);
  add(G.head, clay, null, headG);
  for (const sd of [-1, 1]) { const e = add(G.eye, ink, [sd * 0.042, 0.012, 0.104], headG); e.castShadow = false; }   // two small eyes, so you can tell who is looking at you
  const pieces = { hood: [add(G.hood, robeMat, [0, 0.012, -0.012], headG)], hat: [add(G.brim, accMat, [0, 0.08, 0], headG), add(G.crownHat, accMat, [0, 0.135, 0], headG)], crown: [add(G.leaf, accMat, [0, 0.07, 0], headG)], bare: [] };
  pieces.crown[0].rotation.x = Math.PI / 2;
  const arms = [-1, 1].map(sd => { const a = new THREE.Group(); a.position.set(sd * 0.215, 0.8, 0); body.add(a); add(G.arm, robeMat, null, a); add(G.hand, clay, [0, -0.57, 0], a); return a; });
  const legs = [-1, 1].map(sd => { const l = new THREE.Group(); l.position.set(sd * 0.1, 0.52, 0); root.add(l); add(G.leg, clay, null, l); add(G.foot, accMat, null, l); return l; });
  // the lantern in the left hand, lit after dark; the seed of light, offered from both hands
  const lamp = add(G.lamp, lampMat, [0, -0.68, 0.02], arms[0]); lamp.castShadow = false;
  const mkGlow = (col, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(size); return s; };
  const lampGlow = mkGlow(0xffc070, 0.9); lampGlow.position.set(0, -0.68, 0.02); arms[0].add(lampGlow);
  const seedGlow = mkGlow(0xfff0b0, 0.7); root.add(seedGlow);
  let tag = null;

  const F = { root, look: lk, anim: 'idle', emote: null, emoteT: 0, speed: 0, phase: Math.random() * 6, sitK: 0, fp: false, night: 0, headYaw: 0, headPitch: 0 };
  F.setLook = (l) => {
    Object.assign(lk, l); const r = ROBES.find(x => x.key === lk.robe) || ROBES[0];
    robeMat.color.set(r.robe); accMat.color.set(r.accent);
    for (const k in pieces) pieces[k].forEach(m => { m.visible = k === lk.head && !F.fp; });
    if (tag) { root.remove(tag); tag.material.map.dispose(); tag.material.dispose(); tag = null; }
    if (lk.name && !F.self) { tag = tagSprite(lk.name); root.add(tag); }
  };
  // in first person your own head is not drawn (you are looking out of it); the rest of you is, so you see your robe, hands and shadow
  F.setFirstPerson = (on) => { F.fp = on; headG.children.forEach(m => { m.visible = !on; }); for (const k in pieces) pieces[k].forEach(m => { m.visible = !on && k === lk.head; }); };
  F.play = (e) => { if (EMOTE_LEN[e]) { F.emote = e; F.emoteT = 0; } };
  F.update = (dt) => {
    const sit = F.anim === 'sit'; F.sitK = damp(F.sitK, sit ? 1 : 0, 6, dt);
    const moving = F.speed > 0.15 && !sit; F.phase += dt * (moving ? 2.2 + F.speed * 3.3 : 1.2);
    const sw = moving ? Math.sin(F.phase) * clamp(F.speed / 1.6, 0.3, 1) : 0, br = Math.sin(F.phase * 0.5) * 0.012;
    let aL = sw * 0.55, aR = -sw * 0.55, zL = 0.07, zR = -0.07, tilt = moving ? 0.05 : 0, bob = moving ? Math.abs(Math.cos(F.phase)) * 0.035 : br, spin = 0, seedO = 0;
    if (F.night > 0.3 && !F.fp) { aL = -0.5 + sw * 0.1; }                                            // the lantern is held out a little
    if (F.emote) {
      F.emoteT += dt; const T = EMOTE_LEN[F.emote], u = F.emoteT / T, env = Math.sin(Math.min(1, u) * Math.PI);
      if (F.emote === 'wave') { aR = (F.fp ? -1.9 : -2.75) * Math.min(1, env * 2); zR = (F.fp ? -0.55 : -0.25) + Math.sin(F.emoteT * 9) * 0.32 * env; }
      else if (F.emote === 'bow') { tilt = 0.62 * env; aL = aR = 0.15 * env; }
      else if (F.emote === 'seed') { aL = aR = (F.fp ? -1.05 : -1.35) * Math.min(1, env * 1.8); zL = F.fp ? 0.12 : -0.22; zR = -zL; seedO = env; }
      else if (F.emote === 'dance') { bob = Math.abs(Math.sin(F.emoteT * 6.2)) * 0.09; aL = -2.2 + Math.sin(F.emoteT * 6.2) * 0.6; aR = -2.2 - Math.sin(F.emoteT * 6.2) * 0.6; zL = 0.5; zR = -0.5; spin = Math.sin(F.emoteT * 3.1) * 0.5; }
      if (u >= 1) F.emote = null;
    }
    const k = 1 - Math.exp(-14 * dt);
    arms[0].rotation.x = lerp(arms[0].rotation.x, aL, k); arms[1].rotation.x = lerp(arms[1].rotation.x, aR, k);
    arms[0].rotation.z = lerp(arms[0].rotation.z, zL, k); arms[1].rotation.z = lerp(arms[1].rotation.z, zR, k);
    body.rotation.x = lerp(body.rotation.x, tilt, k); body.rotation.y = lerp(body.rotation.y, spin, k);
    body.position.y = 0.55 + bob - F.sitK * 0.36;
    legs[0].rotation.x = lerp(-sw * 0.6, -1.45, F.sitK); legs[1].rotation.x = lerp(sw * 0.6, -1.45, F.sitK);
    legs[0].position.y = legs[1].position.y = 0.52 - F.sitK * 0.36;
    headG.rotation.y = lerp(headG.rotation.y, clamp(F.headYaw, -1, 1), k); headG.rotation.x = lerp(headG.rotation.x, clamp(F.headPitch, -0.6, 0.6), k);
    const ln = F.night > 0.3 && !F.fp; lamp.visible = ln; lampGlow.visible = ln; lampGlow.material.opacity = ln ? 0.85 : 0;
    seedGlow.visible = seedO > 0.01; if (seedGlow.visible) { seedGlow.position.set(0, 1.35 + (F.emoteT / 3.2) * 1.1, 0.3); seedGlow.material.opacity = seedO; seedGlow.scale.setScalar(0.5 + seedO * 0.6); }
  };
  F.dispose = () => { robeMat.dispose(); accMat.dispose(); if (tag) { tag.material.map.dispose(); tag.material.dispose(); } };
  F.setLook(lk);
  return F;
}
