// First person inside the Mahalaverse itself. One switch changes the view: the original view stays as it was, and on foot
// you walk the same world as your own character. Nothing is rebuilt here: the cards, the way, the places, the fire, the
// Book and the music are the Mahalaverse's own, reached through window.__mahala.
// The rule that keeps the two views in step: when the Mahalaverse moves the view itself (a button on a card, a stop on the
// way bar, a place you tap), it shows that view as it always did, and you walk on from where it took you.
import { THREE, V3, clamp, lerp, damp, store, TOUCH, REDUCED, solid, ringWall, collide, nearestS, wayP, beside, ST, P, TENTS } from './core.js';
import { makeFigure, CHAR_BY } from './avatar.js';

const EYE = 1.62, NEAR = 0.12;
const FOV0 = () => (innerWidth <= 760 ? 40 : 28), FOV = () => (innerWidth < innerHeight ? 76 : 62);   // the original looks through a long lens; on foot you see as wide as a walker does

export function start(M) {
  if (!M || !M.camera || start.done) return; start.done = true;
  const { camera, controls, scene, canvas } = M, $ = s => document.querySelector(s);

  /* what you cannot walk through: The Seed's wall (its door faces east), its centrepiece and six copper forms, the bell tents, the Lotus Mahal's pole */
  ringWall(0, 0, 4.5, 0.5, [[0, 0.27]]); solid(0, 0, 0.62);
  for (const [x, z, r] of [[9.802, -5.659, 0.8], [0, -11.319, 0.9], [0, 11.319, 0.9], [-9.802, 5.659, 1.0], [-9.802, -5.659, 1.1], [9.802, 5.659, 1.1]]) solid(x, z, r);
  for (const t of TENTS) solid(t.x, t.z, 2.15);
  solid(P.mahal.x, P.mahal.z, 0.14); solid(P.flag.x, P.flag.z, 0.1); { const b = beside(ST.book, 2.6, -1); solid(b.x, b.z, 0.75); }

  const me = { on: false, away: false, pos: V3(), vel: V3(), yaw: 0, pitch: 0, view: 'fp', bob: 0, blend: 1, from: V3(), fromQ: new THREE.Quaternion(), tick: 0 };
  const keys = new Set(), joy = { on: false, id: -1, x: 0, y: 0 }, look = { id: -1, x: 0, y: 0 };
  const fwd = V3(), want = V3(), aim = V3(), q = new THREE.Quaternion(), probe = new THREE.Object3D();
  let fig = null, wasFly = false, flyOwn = false, synth = false;

  /* your character: the archetype you kept from the deck, or the one you chose for the walk, or a temple builder in sand */
  const myLook = () => {
    const kept = M.DKX && M.DKX.kept, saved = store.get('mahala.walk', {}).look || {};
    return kept && CHAR_BY[kept] ? { arch: kept } : { arch: CHAR_BY[saved.arch] ? saved.arch : '', robe: saved.robe || 'sand', head: saved.head || 'hood' };
  };
  const body = () => { if (!fig) { fig = makeFigure(myLook()); fig.self = true; fig.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(fig.root); } return fig; };

  /* ---------- the switch, the hints and the stick ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .fp-ui { position: fixed; z-index: 19; right: max(16px, env(safe-area-inset-right, 0px)); bottom: calc(18px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; align-items: flex-end; gap: 8px; transition: opacity .3s; }
  .fp-ui[hidden] { display: none; }
  .fp-ui .btn { box-shadow: 0 6px 22px rgba(20, 16, 12, .16); }
  .fp-ui .btn[aria-pressed="true"] { background: var(--ink); color: var(--ground); border-color: transparent; }
  .fp-ui .fp-eye { height: 34px; font-size: 13px; }
  .fp-hint { position: fixed; z-index: 18; left: 50%; top: calc(84px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); padding: 7px 14px; border-radius: 999px; font-size: 13px; background: var(--card-strong, rgba(255, 252, 246, .92)); color: var(--ink, #2a2420); border: 1px solid var(--card-line, rgba(0, 0, 0, .1)); white-space: nowrap; pointer-events: none; transition: opacity .3s; max-width: 92vw; overflow: hidden; text-overflow: ellipsis; }
  .fp-hint[hidden] { display: none; }
  .fp-hint kbd { font: inherit; font-weight: 600; padding: 1px 6px; border-radius: 6px; border: 1px solid var(--card-line, rgba(0, 0, 0, .18)); margin-right: 4px; }
  .fp-joy { position: fixed; z-index: 18; left: calc(18px + env(safe-area-inset-left, 0px)); bottom: calc(150px + env(safe-area-inset-bottom, 0px)); width: 104px; height: 104px; border-radius: 50%; background: rgba(255, 252, 246, .28); border: 1px solid rgba(255, 252, 246, .6); touch-action: none; backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
  .fp-joy[hidden] { display: none; }
  .fp-joy i { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; margin: -22px; border-radius: 50%; background: rgba(255, 252, 246, .85); box-shadow: 0 2px 10px rgba(20, 16, 12, .25); }
  body.on-foot #canvas, body.on-foot canvas.grab { cursor: default; }
  body.on-foot .mapctl, body.on-foot .sunctl .playbtn { opacity: .0; pointer-events: none; }
  @media (max-width: 760px) {
    .fp-ui { bottom: auto; top: calc(84px + env(safe-area-inset-top, 0px)); } body.inside .fp-ui { top: calc(176px + env(safe-area-inset-top, 0px)); }
    /* on foot on a phone the way's card keeps its name and its first thing to do, so the world has the screen */
    body.on-foot .way .way-lines, body.on-foot .way .way-tiles, body.on-foot .way .livebar, body.on-foot .way .way-more, body.on-foot .way .way-acts .btn:not(.primary) { display: none; }
  }
  body.arrival .fp-ui, body.arrival .fp-joy { opacity: 0; pointer-events: none; }`;
  document.head.appendChild(css);
  const host = canvas.parentElement || document.body;
  const ui = document.createElement('div'); ui.className = 'fp-ui'; ui.hidden = true;
  ui.innerHTML = `<button class="btn fp-switch" type="button" aria-pressed="false">First person</button><button class="btn fp-eye" type="button" hidden>See yourself</button>`;
  const hint = document.createElement('div'); hint.className = 'fp-hint'; hint.hidden = true; hint.setAttribute('aria-live', 'polite');
  const stick = document.createElement('div'); stick.className = 'fp-joy'; stick.hidden = true; stick.setAttribute('aria-label', 'Walk'); stick.innerHTML = '<i></i>';
  host.append(ui, hint, stick);
  const bSwitch = ui.querySelector('.fp-switch'), bEye = ui.querySelector('.fp-eye'), knob = stick.firstChild;
  bSwitch.addEventListener('click', () => (me.on ? off() : on()));
  bEye.addEventListener('click', () => setView(me.view === 'fp' ? 'tp' : 'fp'));
  function setView(v) { me.view = v; bEye.textContent = v === 'fp' ? 'See yourself' : 'Through your eyes'; me.pitch = clamp(me.pitch, -0.9, 0.9); }
  let hintText = '';
  function say(html) { if (html === hintText) return; hintText = html; hint.innerHTML = html; hint.hidden = !html; }

  /* ---------- where the Mahalaverse is busy with something of its own ---------- */
  const bookOpen = () => { const b = $('#bookModal'); return !!b && !b.hidden; };
  const busy = st => st.fire || st.story || !st.entered || st.arrival || M.modalsOpen() || bookOpen();
  const typing = () => { const a = document.activeElement; return !!a && (/INPUT|SELECT|TEXTAREA/.test(a.tagName) || a.isContentEditable); };
  const moving = () => joy.on || ['f', 'b', 'l', 'r', 'tl', 'tr'].some(k => keys.has(k));
  // a move of the view that the walk itself asked for (stepping into a place, arriving at a stop) is not shown: you are already there
  function own(fn) { try { fn(); } catch (e) { console.warn('first person:', e); } if (M.state().flying) { flyOwn = true; wasFly = true; } }

  /* ---------- on and off ---------- */
  function stand(st) {           // put your feet where the view is: at the thing itself when the view is close, else on the way beside it
    const t = controls.target, d = camera.position.distanceTo(t);
    if (st.inside || d < 20) me.pos.set(t.x, 0, t.z);
    else { const p = wayP(nearestS(t)); if (Math.hypot(p.x - t.x, p.z - t.z) < 70) me.pos.set(p.x, 0, p.z); else me.pos.set(t.x, 0, t.z); }
    collide(me.pos);
    const dx = t.x - me.pos.x, dz = t.z - me.pos.z;
    me.yaw = Math.hypot(dx, dz) > 1.5 ? Math.atan2(dx, dz) : Math.atan2(t.x - camera.position.x, t.z - camera.position.z);
    me.pitch = 0; me.vel.set(0, 0, 0);
  }
  const lens = f => { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } };
  function glide() { me.from.copy(camera.position); me.fromQ.copy(camera.quaternion); me.blend = REDUCED ? 1 : 0; }
  function on() {
    const st = M.state(); if (me.on || busy(st)) { if (!me.on) M.toast('Finish what is open, then step into first person.'); return; }
    me.on = true; me.away = false; stand(st); glide(); controls.enabled = false;
    const f = body(); f.setLook(myLook()); f.root.visible = true;
    document.body.classList.add('on-foot'); bSwitch.setAttribute('aria-pressed', 'true'); bSwitch.textContent = 'Original view'; bEye.hidden = false; stick.hidden = !TOUCH; setView('fp');
    M.toast(TOUCH ? 'On foot. The stick walks, a drag looks around.' : 'On foot. W A S D or the arrows walk, a drag looks around.');
  }
  function off() {
    if (!me.on) return; me.on = false; me.away = false; controls.enabled = true; keys.clear(); joy.on = false; knob.style.transform = '';
    if (fig) fig.root.visible = false;
    document.body.classList.remove('on-foot'); bSwitch.setAttribute('aria-pressed', 'false'); bSwitch.textContent = 'First person'; bEye.hidden = true; stick.hidden = true; say('');
    const st = M.state(); camera.near = st.inside ? 0.05 : 0.5; camera.fov = FOV0(); camera.updateProjectionMatrix();
    controls.target.set(me.pos.x, st.inside ? 1.15 : 1.2, me.pos.z);
    if (!st.inside && !busy(st)) M.flyTo({ t: [me.pos.x, 1.4, me.pos.z], d: 30, p: 1.12, a: me.yaw + Math.PI });   // rise behind where you stood, looking the way you were looking
  }

  /* ---------- keys, the stick, and a drag to look ---------- */
  const KEY = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', d: 'r', arrowleft: 'tl', arrowright: 'tr', q: 'tl', shift: 'run' };
  addEventListener('keydown', e => {
    if (!me.on || typing() || e.metaKey || e.ctrlKey || e.altKey) return;
    const st = M.state(); if (busy(st)) return;
    const k = e.key.toLowerCase(), m = KEY[k];
    if (m) { keys.add(m); if (m !== 'run') { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (me.away) return;
    if (k === 'v') { setView(me.view === 'fp' ? 'tp' : 'fp'); e.stopImmediatePropagation(); }
    if (k === 'e') { const b = act(); if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); } }
  }, true);
  addEventListener('keyup', e => { const m = KEY[e.key.toLowerCase()]; if (m) keys.delete(m); }, true);
  addEventListener('blur', () => keys.clear());

  stick.addEventListener('pointerdown', e => { joy.on = true; joy.id = e.pointerId; stick.setPointerCapture(e.pointerId); moveJoy(e); e.preventDefault(); });
  stick.addEventListener('pointermove', e => { if (joy.on && e.pointerId === joy.id) moveJoy(e); });
  const endJoy = e => { if (e.pointerId !== joy.id) return; joy.on = false; joy.x = joy.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', endJoy); stick.addEventListener('pointercancel', endJoy);
  function moveJoy(e) {
    const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    joy.x = x; joy.y = y; knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
  }
  canvas.addEventListener('pointerdown', e => { if (synth || !me.on || me.away) return; look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; });
  addEventListener('pointermove', e => {
    if (!me.on || me.away || e.pointerId !== look.id) return;
    const k = (e.pointerType === 'touch' ? 0.0052 : 0.0034), dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY;
    me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -1.2, 1.2);          // you drag the world, as in the original view
  });
  const endLook = e => { if (e.pointerId === look.id) look.id = -1; };
  addEventListener('pointerup', endLook); addEventListener('pointercancel', endLook);

  /* ---------- the stop you are at, and the thing to do there ---------- */
  const stops = () => M.WAY.map((s, i) => ({ s: s.s, i })).filter(o => o.s != null);
  function act() { const w = $('#way'); if (!w || !w.offsetParent || document.body.classList.contains('inside')) return null; const b = w.querySelector('.btn.primary[data-w]'); return b && b.offsetParent ? b : null; }
  function sync(st) {
    if (st.flying) return;
    // walking in and out of The Seed and the Lotus Mahal is stepping inside, as the cards have it: the place's own buttons, card and music come with you
    const r = Math.hypot(me.pos.x, me.pos.z), rm = Math.hypot(me.pos.x - P.mahal.x, me.pos.z - P.mahal.z);
    if (!st.inside) { if (r < 4.1) { own(() => M.enterTemple()); return; } if (rm < 4.4) { own(() => M.enterMahal()); return; } }
    else if ((st.insideAt === 'temple' && r > 5.5) || (st.insideAt === 'mahal' && rm > 6.6)) { own(() => M.leavePlace()); return; }
    if (st.inside) return;
    // the way's card follows your feet, and with it the time of day and the music of the place
    const sNow = nearestS(me.pos), w = wayP(sNow); if (Math.hypot(w.x - me.pos.x, w.z - me.pos.z) > 45) return;
    let best = -1, bd = 1e9; for (const o of stops()) { const d = Math.abs(o.s - sNow); if (d < bd) { bd = d; best = o.i; } }
    const cur = M.WAY[M.WY.i], dc = cur && cur.s != null ? Math.abs(cur.s - sNow) : 1e9;
    if (best >= 0 && best !== M.WY.i && bd < dc - 4) own(() => M.goWay(best, { dur: 0.02, along: false, lift: false }));
  }

  // the stick sits just above whichever card has the bottom of the screen
  function seat() {
    let top = innerHeight - 84; const inside = document.body.classList.contains('inside');
    for (const el of [inside ? null : $('#way'), M.inspector]) { if (!el || el.hidden || !el.offsetParent) continue; const r = el.getBoundingClientRect(); if (r.height > 20 && r.left < 140 && r.bottom > innerHeight * 0.5 && r.top > innerHeight * 0.3) top = Math.min(top, r.top); }
    stick.style.bottom = Math.round(innerHeight - top + 12) + 'px';
  }
  /* ---------- every frame, after the Mahalaverse has moved its own camera and before it draws ---------- */
  function frame(dt) {
    if (!me.on) { const show = M.entered() && !document.body.classList.contains('arrival'); if (ui.hidden === show) ui.hidden = !show; return; }
    const st = M.state();
    if (!st.flying) flyOwn = false; wasFly = st.flying;
    if (st.flying && flyOwn) { synth = true; canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: false })); synth = false; }   // the original hurries a flight along when the canvas is pressed
    const isBusy = busy(st);
    if (isBusy || (st.flying && !flyOwn)) {                         // the Mahalaverse has the view: let it
      if (!me.away) { me.away = true; controls.enabled = true; fig.root.visible = false; look.id = -1; say(''); lens(FOV0()); }
      if (isBusy) keys.clear();
      return;
    }
    if (me.away) {
      if (!moving()) { say(TOUCH ? 'Move the stick to walk on from here' : '<kbd>W</kbd>Walk on from here'); return; }
      me.away = false; controls.enabled = false; fig.root.visible = true; stand(st); glide();
    }
    // walk
    let mx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + joy.x, mz = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - joy.y;
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    me.yaw += ((keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0)) * dt * 1.9;
    fwd.set(Math.sin(me.yaw), 0, Math.cos(me.yaw)); const rx = -fwd.z, rz = fwd.x;
    const sp = (keys.has('run') ? 5.6 : 2.9) * (mz < -0.1 ? 0.6 : 1), k = 1 - Math.exp(-9 * dt);
    me.vel.x = lerp(me.vel.x, (fwd.x * mz + rx * mx) * sp, k); me.vel.z = lerp(me.vel.z, (fwd.z * mz + rz * mx) * sp, k);
    me.pos.x += me.vel.x * dt; me.pos.z += me.vel.z * dt; collide(me.pos);
    const far = Math.hypot(me.pos.x - 100, me.pos.z); if (far > 330) { me.pos.x = 100 + (me.pos.x - 100) * 330 / far; me.pos.z *= 330 / far; }
    const speed = Math.hypot(me.vel.x, me.vel.z); me.bob = damp(me.bob, speed > 0.3 && !REDUCED ? 1 : 0, 6, dt);
    // your body
    fig.root.position.set(me.pos.x, 0, me.pos.z); fig.root.rotation.y = me.yaw; fig.speed = speed; fig.anim = 'walk'; fig.night = st.night;
    if (fig.fp !== (me.view === 'fp')) fig.setFirstPerson(me.view === 'fp'); fig.update(dt);
    // your eyes
    const cp = Math.cos(me.pitch), sn = Math.sin(me.pitch);
    if (me.view === 'fp') { want.set(me.pos.x + fwd.x * 0.08, EYE + Math.abs(Math.cos(fig.phase)) * 0.028 * me.bob, me.pos.z + fwd.z * 0.08); aim.set(want.x + fwd.x * cp, want.y - sn, want.z + fwd.z * cp); }
    else { const back = st.inside ? 2.2 : 3.6; want.set(me.pos.x - fwd.x * back * cp, Math.max(0.5, 1.5 + back * sn), me.pos.z - fwd.z * back * cp); aim.set(me.pos.x, 1.35, me.pos.z); }
    probe.position.copy(want); probe.lookAt(aim); probe.rotateY(Math.PI); q.copy(probe.quaternion);
    if (me.blend < 1) { me.blend = Math.min(1, me.blend + dt / 0.9); const e = me.blend * me.blend * (3 - 2 * me.blend); camera.position.lerpVectors(me.from, want, e); camera.quaternion.slerpQuaternions(me.fromQ, q, e); lens(lerp(FOV0(), FOV(), e)); }
    else { camera.position.copy(want); camera.quaternion.copy(q); lens(FOV()); }
    if (camera.near !== NEAR) { camera.near = NEAR; camera.updateProjectionMatrix(); }
    controls.target.set(me.pos.x + fwd.x * 2, 1.2, me.pos.z + fwd.z * 2);   // the sun's shadow box, the labels and the music all follow the view's target
    // the stop, the place and the thing to do
    me.tick -= dt; if (me.tick <= 0) { me.tick = 0.35; sync(st); if (TOUCH) seat(); const b = !TOUCH && act(); say(b ? `<kbd>E</kbd>${M.esc(b.textContent.trim())}` : ''); }
  }
  M.hooks.push(frame);

  window.__mahalaFoot = { me, on, off, setView, frame, state: () => ({ on: me.on, away: me.away, view: me.view, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), yaw: +me.yaw.toFixed(2) }) };
  if (/[?&]foot=1/.test(location.search)) { const go = () => (M.entered() && !busy(M.state()) ? on() : setTimeout(go, 600)); go(); }
}
