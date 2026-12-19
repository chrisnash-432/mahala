// Who else is here. Two kinds of company:
//   wanderers: the camp's own figures, walking their rounds so the world is never empty (they are not people);
//   peers: other people walking right now, drawn from what their browser sends about ten times a second.
// Peers share only where they stand, which way they face, their character and a gesture. No names unless someone types one, and no chat
// (Mahala OS decision, 15 Nov 2026: no members' chat until a moderator is named).
import { THREE, V3, clamp, damp, dampAng, yawTo, wayP, beside, ST, P, WAY_LEN, collide } from './core.js';
import { makeFigure, ROBES, HEADS, CHAR_BY } from './avatar.js';

/* ---------- wanderers ---------- */
const ROUNDS = [
  { title: 'A Seeker', arch: 'seeker', stops: [['walk', wayP(6)], ['walk', wayP(ST.portal - 3)], ['look', 3], ['walk', wayP(ST.drift - 6)], ['sit', 'fire', 26], ['walk', wayP(ST.mahal - 4)], ['walk', wayP(ST.camp)], ['look', 4], ['walk', wayP(ST.yard)], ['walk', wayP(WAY_LEN - 6)], ['walk', V3(2.4, 0, 0.6)], ['look', 14], ['walk', V3(13, 0, 1)]], loop: 'back' },
  { title: 'A Muse', arch: 'muse', stops: [['walk', wayP(ST.mahal + 2)], ['sit', 'mahal', 30], ['walk', wayP(ST.mahal + 2)], ['walk', wayP(ST.camp + 2)], ['emote', 'dance'], ['look', 5], ['sit', 'sail', 24], ['walk', wayP(ST.camp + 2)]], loop: 'ring' },
  { title: 'A Guardian', arch: 'guardian', stops: [['walk', V3(14, 0, 2.2)], ['look', 12], ['walk', V3(11, 0, 9)], ['look', 6], ['walk', V3(16, 0, -6)], ['look', 6]], loop: 'ring' },
  { title: 'A Sage', arch: 'sage', stops: [['walk', wayP(ST.drift - 4)], ['sit', 'fire', 60], ['walk', wayP(ST.drift + 3)], ['walk', beside(ST.portal - 10, 2.2, 1)], ['look', 10]], loop: 'ring' },
  { title: 'An Alchemist', arch: 'alchemist', stops: [['walk', beside(ST.yard, 4, -1)], ['walk', beside(ST.yard, 11, -1)], ['work', 16], ['walk', beside(ST.yard + 5, 10, -1)], ['work', 12], ['walk', beside(ST.yard, 4, -1)], ['look', 4]], loop: 'ring' },
  { title: 'A Conductor', arch: 'conductor', stops: [['walk', beside(ST.yard - 3, 11.5, -1)], ['work', 20], ['walk', wayP(ST.yard - 4)], ['walk', wayP(ST.camp + 6)], ['look', 6], ['walk', wayP(ST.yard - 4)]], loop: 'ring' },
  { title: 'A Trickster', arch: 'trickster', stops: [['walk', wayP(ST.gate3)], ['emote', 'dance'], ['walk', wayP(ST.gate2)], ['emote', 'wave'], ['walk', wayP(ST.gate1)], ['emote', 'bow'], ['walk', wayP(ST.gate2 + 9)]], loop: 'ring' },
  { title: 'A Mother', arch: 'mother', stops: [['walk', beside(ST.kitchen, 5, -1)], ['work', 18], ['walk', wayP(ST.camp - 2)], ['look', 5], ['sit', 'sail', 20], ['walk', wayP(ST.camp - 2)]], loop: 'ring' },
  { title: 'An Entertainer', arch: 'entertainer', stops: [['walk', beside(ST.camp - 4, 3.2, 1)], ['look', 22], ['emote', 'bow'], ['walk', beside(ST.drift + 2, 7.5, 1)], ['look', 18], ['emote', 'dance'], ['walk', beside(ST.camp + 5, 3, 1)], ['look', 14]], loop: 'ring' },
  { title: 'A Magician', arch: 'magician', stops: [['walk', beside(ST.portal + 4, 2.6, -1)], ['look', 20], ['walk', beside(ST.book + 3, 2.8, 1)], ['look', 16], ['emote', 'seed'], ['walk', beside(ST.portal - 6, 2.4, 1)], ['look', 10]], loop: 'ring' },
  { title: 'A Wild One', arch: 'wildone', stops: [['walk', beside(ST.gate2, 9, -1)], ['look', 5], ['walk', beside(ST.mahal, 14, -1)], ['walk', beside(ST.camp + 8, 12, 1)], ['look', 7], ['emote', 'dance'], ['walk', beside(ST.yard + 8, 13, 1)], ['walk', V3(15, 0, -11)], ['look', 6]], loop: 'ring' },
];

export function makePeople(world, me) {
  const { scene, seats, glowTex } = world, wanderers = [], peers = new Map(), tmp = V3();
  const takeSeat = (place, who) => { const free = seats.filter(s => s.place === place && !s.taken); if (!free.length) return null; const s = free[Math.floor(Math.random() * free.length)]; s.taken = who; return s; };

  (world.LOW ? ROUNDS.filter((r, i) => i % 2 === 0) : ROUNDS).forEach((r, i) => {
    const f = makeFigure({ arch: r.arch, name: r.title }, glowTex); scene.add(f.root);
    const first = r.stops.find(s => s[0] === 'walk')[1];
    const w = { f, r, i: 0, dir: 1, pos: first.clone(), yaw: 0, wait: 0, seat: null, mode: 'go', greet: 0, kind: 'wanderer', title: r.title };
    f.root.position.copy(w.pos); wanderers.push(w);
  });

  function next(w) { const n = w.r.stops.length; if (w.r.loop === 'back') { if (w.i + w.dir >= n || w.i + w.dir < 0) w.dir *= -1; w.i += w.dir; } else w.i = (w.i + 1) % n; w.mode = 'go'; }
  function stepWanderer(w, dt) {
    const f = w.f, st = w.r.stops[w.i]; f.night = world.W.night;
    w.greet = Math.max(0, w.greet - dt);
    const dMe = Math.hypot(me.pos.x - w.pos.x, me.pos.z - w.pos.z);
    // they notice you: turn their head as you pass, and answer a wave or a bow
    f.headYaw = dMe < 6 && w.mode !== 'sit' ? clamp(Math.atan2(Math.sin(yawTo(w.pos, me.pos) - w.yaw), Math.cos(yawTo(w.pos, me.pos) - w.yaw)), -1, 1) : 0;
    if (w.answer) { w.answer.t -= dt; if (w.answer.t <= 0) { f.play(w.answer.e); w.answer = null; } }
    if (w.mode === 'go') {
      if (st[0] === 'walk') {
        if (w.talking) w.hold = 1.5;                                             // someone is speaking with them: they stay and face you
        if (w.hold > 0) { w.hold -= dt; f.speed = 0; w.yaw = dampAng(w.yaw, yawTo(w.pos, me.pos), 5, dt); }
        else { tmp.copy(st[1]).sub(w.pos); tmp.y = 0; const d = tmp.length(); if (d < 0.35) { next(w); } else { const sp = 1.25 * f.move.pace; tmp.multiplyScalar(1 / d); w.pos.addScaledVector(tmp, Math.min(d, sp * dt)); /* they step around you, never through you */ if (dMe < 1 && dMe > 0.01) { const k = (1 - dMe) / dMe; w.pos.x += (w.pos.x - me.pos.x) * k; w.pos.z += (w.pos.z - me.pos.z) * k; } collide(w.pos, 0.3); w.yaw = dampAng(w.yaw, Math.atan2(tmp.x, tmp.z), 6, dt); f.speed = sp; f.anim = 'walk'; } }
      } else if (st[0] === 'sit') { const s = takeSeat(st[1], w); if (!s) { next(w); return; } w.seat = s; w.pos.set(s.at.x, 0, s.at.z); w.yaw = yawTo(s.at, s.face); w.mode = 'sit'; w.wait = st[2]; f.anim = 'sit'; f.speed = 0; }
      else if (st[0] === 'emote') { f.play(st[1]); w.mode = 'wait'; w.wait = 4.6; f.speed = 0; f.anim = 'idle'; }
      else { w.mode = 'wait'; w.wait = st[1]; f.speed = 0; f.anim = 'idle'; w.work = st[0] === 'work'; }
    } else {
      w.wait -= dt; if (w.work && !f.emote && Math.random() < dt * 0.25) f.play('bow');
      if (w.mode === 'wait' && dMe < 3.2 && !w.work) w.yaw = dampAng(w.yaw, yawTo(w.pos, me.pos), 4, dt);
      if (w.wait <= 0) { if (w.seat) { w.seat.taken = null; w.seat = null; } w.work = false; f.anim = 'idle'; next(w); }
    }
    f.root.position.set(w.pos.x, w.mode === 'sit' && w.seat ? w.seat.at.y - 0.19 : 0, w.pos.z); f.root.rotation.y = w.yaw; f.update(dt);
  }
  // a gesture of yours, seen by whoever is near enough and looking: they stop, turn and answer in kind
  function gesture(e) {
    let near = null, nd = 7;
    for (const w of wanderers) { const d = Math.hypot(me.pos.x - w.pos.x, me.pos.z - w.pos.z); if (d > 7 || w.greet > 0) continue; if (d < nd) { nd = d; near = w; } w.greet = 6; w.answer = { e: e === 'dance' ? 'dance' : e === 'seed' ? 'bow' : e, t: 0.5 + Math.random() * 0.6 }; if (w.mode === 'go') w.hold = 3.2; }
    return near;                                                                   // the nearest one who answers, so they can also offer their card's question
  }

  /* ---------- peers ---------- */
  const cleanLook = l => ({ arch: CHAR_BY[l && l.arch] ? l.arch : '', robe: ROBES.some(r => r.key === (l && l.robe)) ? l.robe : 'sand', head: HEADS.some(h => h.key === (l && l.head)) ? l.head : 'hood', name: String((l && l.name) || 'A temple builder').replace(/[^\p{L}\p{N} '\-]/gu, '').slice(0, 24) || 'A temple builder' });
  function hear(m) {
    if (!m || typeof m.id !== 'string' || m.id === me.id || !isFinite(m.x) || !isFinite(m.z)) return;
    if (m.bye) { const p = peers.get(m.id); if (p) { scene.remove(p.f.root); p.f.dispose(); peers.delete(m.id); } return; }
    let p = peers.get(m.id);
    if (!p) { if (peers.size >= 24) return; const f = makeFigure(cleanLook(m.look), glowTex); scene.add(f.root); p = { f, pos: V3(m.x, 0, m.z), yaw: +m.yaw || 0, to: V3(m.x, 0, m.z), toYaw: +m.yaw || 0, y: 0, kind: 'peer', key: '' }; f.root.position.copy(p.pos); peers.set(m.id, p); }
    const key = JSON.stringify(m.look || {}); if (key !== p.key) { p.key = key; p.f.setLook(cleanLook(m.look)); }
    p.to.set(clamp(+m.x, -400, 400), 0, clamp(+m.z, -400, 400)); p.toYaw = +m.yaw || 0; p.sit = !!m.sit; p.y = clamp(+m.y || 0, -1, 2); p.seen = performance.now();
    if (m.e && m.et !== p.et) { p.et = m.et; p.f.play(m.e); }
  }
  function stepPeers(dt) {
    const now = performance.now();
    for (const [id, p] of peers) {
      if (now - p.seen > 6000) { scene.remove(p.f.root); p.f.dispose(); peers.delete(id); continue; }
      const d = Math.hypot(p.to.x - p.pos.x, p.to.z - p.pos.z); p.f.speed = damp(p.f.speed, Math.min(3, d * 8), 8, dt);
      p.pos.x = damp(p.pos.x, p.to.x, 10, dt); p.pos.z = damp(p.pos.z, p.to.z, 10, dt); p.yaw = dampAng(p.yaw, p.toYaw, 10, dt);
      p.f.anim = p.sit ? 'sit' : 'walk'; p.f.night = world.W.night; p.f.root.position.set(p.pos.x, p.y, p.pos.z); p.f.root.rotation.y = p.yaw; p.f.update(dt);
    }
  }
  const all = () => [...wanderers, ...peers.values()];
  return { wanderers, peers, hear, gesture, all, takeSeat, update(dt) { for (const w of wanderers) stepWanderer(w, dt); stepPeers(dt); } };
}

/* ---------- the wire: how peers reach each other ----------
   Two carriers behind one small interface, { send(msg), close() }:
   - 'tabs': a BroadcastChannel, so two windows of this page on one device see each other. Always on; nothing leaves the device.
   - 'live': a Supabase Realtime broadcast channel on the camp's member project, so people on different devices see each other.
     Off unless the page is opened with ?live=1 AND the stewards have said yes to presence (see the design note). Nothing is stored:
     broadcast messages pass through and are gone. Written to the Supabase JS v2 API; not yet tried against the real project. */
export function openWire(onMsg, { live = false, site = null } = {}) {
  const carriers = []; let status = 'On this device only';
  try { const bc = new BroadcastChannel('mahala-walk-1'); bc.onmessage = e => onMsg(e.data); carriers.push({ send: m => bc.postMessage(m), close: () => bc.close() }); } catch (e) { status = 'Alone here (this browser has no shared channel)'; }
  const wire = { status: () => status, send(m) { for (const c of carriers) { try { c.send(m); } catch (e) { /* a closed carrier is skipped */ } } }, close() { carriers.forEach(c => c.close()); } };
  if (live && site && site.url && site.anonKey) {
    status = 'Connecting to the shared world';
    import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm').then(({ createClient }) => {
      const sb = createClient(site.url, site.anonKey, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 10 } } });
      const ch = sb.channel('walk:playa', { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'p' }, ({ payload }) => onMsg(payload)).subscribe(s => { status = s === 'SUBSCRIBED' ? 'In the shared world' : 'Shared world: ' + String(s).toLowerCase(); });
      carriers.push({ send: m => ch.send({ type: 'broadcast', event: 'p', payload: m }), close: () => sb.removeChannel(ch) });
    }).catch(() => { status = 'The shared world did not open; on this device only'; });
  }
  return wire;
}
