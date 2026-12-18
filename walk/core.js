// The Mahalaverse on foot: shared helpers, the way and where every place stands.
// Coordinates match the first build (mahalaverse.js): metres, Y up, The Seed at the origin with its door facing +X (east).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: the walk still works */ } },
};
export const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the way: one winding path across the playa, from the Book of Mahala in the east to the door of The Seed ---------- */
const WAY_PTS = [[212, -16], [198, -5], [184, 9], [168, 15], [152, 9], [138, -3], [124, -14], [108, -18], [92, -12], [80, -1], [70, 9], [58, 13], [47, 8], [37, 2], [27, 0], [18, 0], [9.5, 0]];
export const WAYC = new THREE.CatmullRomCurve3(WAY_PTS.map(([x, z]) => V3(x, 0, z)), false, 'centripetal'); WAYC.arcLengthDivisions = 2000;
export const WAY_LEN = WAYC.getLength();
export const wayP = s => WAYC.getPointAt(clamp(s / WAY_LEN, 0, 1));
export const wayT = s => WAYC.getTangentAt(clamp(s / WAY_LEN, 0, 1));
export const wayN = s => { const t = wayT(s); return V3(-t.z, 0, t.x); };
export const beside = (s, off, side = 1) => wayP(s).addScaledVector(wayN(s), side * off);   // side 1 is on your right as you walk in
export const WAY_S = Array.from({ length: Math.floor(WAY_LEN) + 1 }, (_, i) => wayP(i));
export const nearestS = p => { let best = 0, bd = Infinity; for (let i = 0; i < WAY_S.length; i++) { const q = WAY_S[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
export const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);              // the yaw that turns +z towards a point
export const yawAlong = s => { const t = wayT(s); return Math.atan2(t.x, t.z); };

export const ST = { book: 2.5, portal: 26, gate1: 41, drift: 57, gate2: 75, mahal: 94, gate3: 113, flag: 117, kitchen: 128, camp: 131, sail: 134, gate4: 163, yard: 184,
  gate5: WAY_LEN - 31, gate6: WAY_LEN - 22, gate7: WAY_LEN - 13 };
export const GATE_S = [ST.gate1, ST.gate2, ST.gate3, ST.gate4, ST.gate5, ST.gate6, ST.gate7];
export const P = {
  start: wayP(0.5), book: beside(ST.book + 3, 2.6, 1), portal: wayP(ST.portal),
  drift: beside(ST.drift, 10, -1), fire: beside(ST.drift, 5.2, -1),
  mahal: beside(ST.mahal, 11.5, -1), heart: wayP(ST.camp), flag: beside(ST.flag, 4.2, -1), kitchen: beside(ST.kitchen, 9.5, -1), sail: beside(ST.sail, 11, 1),
  board: beside(ST.camp + 4, 3.2, 1), yard: beside(ST.yard, 16.5, -1), door: V3(9.5, 0, 0), seed: V3(0, 0, 0),
};
export const TENTS = [[119, 17, -1], [135, 17, -1], [143, 11, -1], [120, 11, 1], [147, 11, 1], [127, 22, 1], [141, 21, 1]].map(([s, o, k]) => beside(s, o, k));
export const VERSE_AT = [beside(ST.portal - 10, 3.6, 1), V3(15.2, 0, -5.6), beside(ST.yard - 8, 4, 1)];
// the places you can travel to from the menu, in the order you meet them: where you land and which way you face
export const TRAVEL = [
  { id: 'start', name: 'The way in', at: wayP(0.5), face: wayP(8) },
  { id: 'fire', name: 'The fireside', at: wayP(ST.drift - 2), face: P.fire },
  { id: 'mahal', name: 'The Lotus Mahal', at: wayP(ST.mahal), face: P.mahal },
  { id: 'camp', name: 'The theme camp', at: wayP(ST.camp - 6), face: P.board },
  { id: 'yard', name: 'The build yard', at: beside(ST.yard, 6, -1), face: P.yard },
  { id: 'seed', name: 'The Seed', at: V3(17, 0, 0), face: V3(0, 0, 0) },
  { id: 'inside', name: 'Inside The Seed', at: V3(2.6, 0, 0), face: V3(0, 1.5, 0) },
];

/* ---------- geometry buckets: everything built from boxes and cylinders is merged into one mesh per material ---------- */
const UNIT = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 14), sph: new THREE.SphereGeometry(1, 14, 10) };
export class Bucket {
  constructor() { this.by = new Map(); }
  add(mat, geo, m4) { const g = geo.clone(); g.applyMatrix4(m4); if (g.index) { const n = g.toNonIndexed(); g.dispose(); this._push(mat, n); } else this._push(mat, g); return this; }
  _push(mat, g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!this.by.has(mat)) this.by.set(mat, []); this.by.get(mat).push(g); }
  shape(kind, mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(sx, sy, sz));
    return this.add(mat, UNIT[kind], m);
  }
  box(mat, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { return this.shape('box', mat, x, y, z, sx, sy, sz, ry, rx, rz); }
  cyl(mat, x, y, z, r, h, ry = 0, rx = 0, rz = 0) { return this.shape('cyl', mat, x, y, z, r, h, r, ry, rx, rz); }
  cone(mat, x, y, z, r, h, ry = 0) { return this.shape('cone', mat, x, y, z, r, h, r, ry); }
  sph(mat, x, y, z, sx, sy = sx, sz = sx) { return this.shape('sph', mat, x, y, z, sx, sy, sz); }
  // local frame: everything added through the returned bucket is placed at (x, 0, z) and turned by ry
  at(x, z, ry = 0) {
    const base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), self = this;
    const b = Object.create(this);
    b.add = (mat, geo, m4) => self.add(mat, geo, new THREE.Matrix4().multiplyMatrices(base, m4));
    b.world = (lx, ly, lz) => V3(lx, ly, lz).applyMatrix4(base);
    return b;
  }
  build(scene, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, list] of this.by) { const g = mergeGeometries(list, false); list.forEach(x => x.dispose()); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; scene.add(m); out.push(m); }
    this.by.clear(); return out;
  }
}

/* ---------- colliders: the walker is a circle on the ground; solids push it out ---------- */
export const COLLIDERS = [];
export const solid = (x, z, r) => COLLIDERS.push({ k: 'c', x, z, r });
export const wall = (ax, az, bx, bz, t = 0.2) => COLLIDERS.push({ k: 's', ax, az, bx, bz, t });
// a round wall with doorways: gaps are [angle, half-width in radians], angle measured as atan2(z, x) from the centre
export const ringWall = (x, z, r, t, gaps = []) => COLLIDERS.push({ k: 'r', x, z, r, t, gaps });
export function collide(p, pr = 0.34) {
  for (let pass = 0; pass < 2; pass++) for (const c of COLLIDERS) {
    if (c.k === 'c') {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + pr;
      if (d < m) { if (d < 1e-4) { p.x += m; continue; } p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    } else if (c.k === 's') {
      const ex = c.bx - c.ax, ez = c.bz - c.az, L2 = ex * ex + ez * ez, t = clamp(((p.x - c.ax) * ex + (p.z - c.az) * ez) / L2, 0, 1);
      const qx = c.ax + ex * t, qz = c.az + ez * t, dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz), m = c.t + pr;
      if (d < m && d > 1e-4) { p.x = qx + dx / d * m; p.z = qz + dz / d * m; }
    } else {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.t + pr;
      if (Math.abs(d - c.r) >= m || d < 1e-4) continue;
      const a = Math.atan2(dz, dx); let open = false;
      for (const [ga, gh] of c.gaps) if (Math.abs(angDiff(a, ga)) < gh - pr / c.r) { open = true; break; }
      if (open) continue;
      const to = d < c.r ? c.r - m : c.r + m; p.x = c.x + dx / d * to; p.z = c.z + dz / d * to;
    }
  }
  return p;
}
