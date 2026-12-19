// The Mahalaverse on foot: you, the walking, what you can do at each place, and the page around the world.
import { THREE, V3, clamp, lerp, damp, dampAng, angDiff, $, $$, esc, store, TOUCH, REDUCED, collide, nearestS, wayP, yawTo, WAY_LEN, ST, GATE_S, P, TRAVEL } from './core.js';
import { makeWorld } from './world.js';
import { makeFigure, ROBES, HEADS, EMOTES, CHARACTERS, CHAR_BY } from './avatar.js';
import { makeVoice, VOICE_NOTE } from './voice.js';
import { makePeople, openWire } from './people.js';
import { makeAudio } from './audio.js';
import CONTENT from './content.js';

const Q = new URLSearchParams(location.search), TEST = Q.has('test');
const saved = store.get('mahala.walk', {});
const S = Object.assign({ look: { arch: '', robe: 'sand', head: 'hood', name: '' }, gates: [], quests: {}, frames: 3, card: null, sound: true, view: 'fp', seen: {} }, saved);
const save = () => store.set('mahala.walk', S);
if (TOUCH) document.body.classList.add('touch');

const canvas = $('#scene');
let world;
try { world = makeWorld(canvas, { low: TOUCH || Q.has('low'), onProgress: () => { loaded++; $('#loadMsg').textContent = loaded >= 3 ? '' : 'The Seed is arriving'; } }); }
catch (e) { $('#loadMsg').textContent = 'This world needs WebGL, which this browser has turned off.'; $('#stepIn').disabled = true; throw e; }
let loaded = 0;
world.seed.ready.then(() => { $('#loadMsg').textContent = world.seed.loaded ? '' : 'The Seed did not load. The rest of the world is here.'; });
const { scene, camera, W } = world, audio = makeAudio();
audio.setOn(S.sound);
world.yard.raised = clamp(S.frames | 0, 3, world.yard.frames.length);

/* ---------- you ---------- */
const me = { id: (crypto.randomUUID ? crypto.randomUUID() : String(Math.random())).slice(0, 12), pos: P.start.clone(), yaw: yawTo(P.start, wayP(8)), pitch: 0, vel: V3(), sit: null, view: S.view === 'tp' ? 'tp' : 'fp', stride: 0, bob: 0, eye: 1.6, e: null, et: 0 };
const fig = makeFigure(S.look, world.glowTex); fig.self = true; fig.setLook(S.look); scene.add(fig.root);
const myLamp = new THREE.PointLight(0xffc98a, 0, 15, 1.7); scene.add(myLamp);
// in first person, after dark, you carry a lantern at the edge of your sight
const held = new THREE.Group(); { const lm = new THREE.MeshBasicMaterial({ color: 0xffb45a, toneMapped: false, fog: false }), fr = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.7 });
  held.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.07), lm)); const top = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.05, 4), fr); top.position.y = 0.078; top.rotation.y = Math.PI / 4; held.add(top); const base = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.09), fr); base.position.y = -0.058; held.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 5, 14), fr); ring.position.y = 0.125; held.add(ring);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.glowTex, color: 0xffc070, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false })); gl.scale.setScalar(0.34); held.add(gl); held.scale.setScalar(0.62); }
held.visible = false; camera.add(held);
const people = makePeople(world, me);
const placeFrom = { seed: 'seed', inside: 'inside', fire: 'fire', camp: 'camp', yard: 'yard', mahal: 'mahal' }[(location.hash || '').slice(1)];

/* ---------- input ---------- */
const keys = new Set(); let locked = false, drag = null, started = false;
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, lookT = { id: null, x: 0, y: 0, t: 0, moved: 0 };
const sheetOpen = () => !$('#sheet').hidden;
addEventListener('keydown', e => {
  if (!started || e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { if (sheetOpen()) closeSheet(); return; }
  if (sheetOpen()) { if (e.key === 'ArrowRight' && sheetNav.next) sheetNav.next(); if (e.key === 'ArrowLeft' && sheetNav.prev) sheetNav.prev(); return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.add(k);
  if (k === 'e' || k === 'Enter') { act(); e.preventDefault(); }
  else if (k === 'v') toggleView(); else if (k === 'm') openMenu();
  else if ('1234'.includes(k)) gesture(EMOTES[+k - 1].key);
  if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
addEventListener('blur', () => keys.clear());
const turn = (dx, dy, k) => { me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k, -1.25, 1.25); };
if (!TOUCH) {
  canvas.addEventListener('click', () => { if (started && !locked && !sheetOpen() && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* the frame may refuse: dragging still looks around */ } } });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
  addEventListener('mousemove', e => { if (locked) turn(e.movementX, e.movementY, 0.0023); else if (drag) { turn(e.clientX - drag.x, e.clientY - drag.y, 0.005); drag.x = e.clientX; drag.y = e.clientY; } });
  canvas.addEventListener('mousedown', e => { if (!locked) drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('mouseup', () => { drag = null; });
} else {
  canvas.addEventListener('touchstart', e => { e.preventDefault(); audio.start();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && stick.id == null) { stick.id = t.identifier; stick.ox = t.clientX; stick.oy = t.clientY; stick.x = stick.y = 0; const el = $('#stick'); el.hidden = false; el.style.left = t.clientX + 'px'; el.style.top = t.clientY + 'px'; el.firstElementChild.style.transform = ''; $('#stickHint').style.opacity = 0; }
      else if (lookT.id == null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; lookT.t = performance.now(); lookT.moved = 0; }
    } }, { passive: false });
  canvas.addEventListener('touchmove', e => { e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) { let dx = t.clientX - stick.ox, dy = t.clientY - stick.oy; const d = Math.hypot(dx, dy), m = 52; if (d > m) { dx *= m / d; dy *= m / d; } stick.x = dx / m; stick.y = dy / m; $('#stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; }
      else if (t.identifier === lookT.id) { const dx = t.clientX - lookT.x, dy = t.clientY - lookT.y; lookT.moved += Math.abs(dx) + Math.abs(dy); turn(dx, dy, 0.0052); lookT.x = t.clientX; lookT.y = t.clientY; }
    } }, { passive: false });
  const end = e => { for (const t of e.changedTouches) {
    if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; $('#stick').hidden = true; }
    else if (t.identifier === lookT.id) { lookT.id = null; }
  } };
  canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
}

/* ---------- the page: toast, lines of verse, the sheet ---------- */
let toastT = 0; const toast = (t, secs = 3.6) => { const el = $('#toast'); el.textContent = t; el.style.opacity = 1; toastT = secs; };
const lines = { q: [], t: 0 };
function say(list, credit) { lines.q = list.map(l => ({ l, credit })); lines.t = 0; }
const sheetNav = {};
function openSheet(html, { wide = false, onClose = null } = {}) {
  $('#sheetBody').innerHTML = html; $('#leaf').classList.toggle('wide', wide); $('#leaf').scrollTop = 0; $('#sheet').hidden = false; document.body.classList.add('panel-open');
  sheetNav.next = sheetNav.prev = null; sheetNav.onClose = onClose; keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); $('#sheetClose').focus({ preventScroll: true });
}
function closeSheet() { if ($('#sheet').hidden) return; $('#sheet').hidden = true; document.body.classList.remove('panel-open'); const f = sheetNav.onClose; sheetNav.onClose = null; if (f) f(); canvas.focus({ preventScroll: true }); }
$('#sheetClose').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });

/* ---------- what you can do ---------- */
function sitOn(seat) { if (!seat || seat.taken) return false; if (me.sit) standUp(); seat.taken = me; me.sit = seat; me.pos.set(seat.at.x, 0, seat.at.z); me.yaw = yawTo(seat.at, seat.face); me.pitch = -0.08; me.vel.set(0, 0, 0); audio.soft(440); return true; }
function standUp() { if (!me.sit) return; const s = me.sit; s.taken = null; me.sit = null; const out = V3(s.at.x - s.face.x, 0, s.at.z - s.face.z).normalize(); me.pos.addScaledVector(out, s.place === 'fire' ? 0.75 : -0.6); collide(me.pos); lines.q = []; }
const freeSeat = place => { let best = null, bd = 1e9; for (const s of world.seats) { if (s.place !== place || s.taken) continue; const d = s.at.distanceToSquared(me.pos); if (d < bd) { bd = d; best = s; } } return best; };
let bookPage = 0;
function showBook() {
  const pages = CONTENT.book, p = pages[bookPage];
  openSheet(`<h2 id="sheetTitle">The Book of Mahala</h2><div class="sub">Page ${bookPage + 1} of ${pages.length}</div><div class="verse">${esc(p.text)}</div>
    <div class="row"><button class="btn" id="bPrev" ${bookPage ? '' : 'disabled style="opacity:.3"'}>Back</button><button class="btn go" id="bNext">${bookPage < pages.length - 1 ? 'Turn the page' : 'Close the book'}</button></div>
    <p class="note" style="text-align:center;margin-top:16px">The camp's draft storybook. The painted pages are in the first Mahalaverse.</p>`);
  sheetNav.prev = () => { if (bookPage) { bookPage--; audio.soft(520); showBook(); } };
  sheetNav.next = () => { if (bookPage < pages.length - 1) { bookPage++; audio.soft(620); showBook(); } else closeSheet(); };
  $('#bPrev').onclick = sheetNav.prev; $('#bNext').onclick = sheetNav.next;
}
function showCard(key) {
  const a = CONTENT.arch.find(x => x.key === key); if (!a) return;
  openSheet(`<img class="card" src="assets/deck/sm/${a.key}.jpg" alt="The card of ${esc(a.title)}" onerror="this.remove()"><h2 id="sheetTitle">${esc(a.title)}</h2><div class="sub">${esc(a.cap)}</div>
    ${a.gift.slice(0, 2).map(g => `<p>${esc(g)}</p>`).join('')}
    <div class="row"><button class="btn go" id="cWalk">Walk as ${esc(a.title)}</button><button class="btn" id="cAgain">Draw again</button></div>
    <p class="note" style="text-align:center;margin-top:14px">A card is a mirror for play, never a title or a rank.</p>`);
  $('#cWalk').onclick = () => { S.card = a.key; if (CHAR_BY[a.key]) S.look.arch = a.key; if (!S.look.name) S.look.name = a.title; fig.setLook(S.look); save(); closeSheet(); toast(`You walk as ${a.title} now. ${TOUCH ? 'Tap the eye' : 'Press V'} to see yourself.`); audio.shimmer(); };
  $('#cAgain').onclick = () => drawCard(true);
}
function drawCard(again) { const pool = CONTENT.arch.filter(a => a.key !== S.lastDraw); const a = pool[Math.floor(Math.random() * pool.length)]; S.lastDraw = a.key; audio.shimmer(); showCard(a.key); }
// the board reads quests from your account where the page has one (MahalaMembers, on the live site); here it keeps them in this browser
const members = () => (window.MahalaMembers && window.MahalaMembers.quests ? window.MahalaMembers : null);
async function showBoard() {
  let mine = S.quests, live = false;
  try { const mm = members(); if (mm) { const info = await mm.ready; if (info && info.signedIn) { const q = await mm.quests(); if (q) { mine = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.steps || []])); live = true; } } } } catch (e) { /* the account did not answer: fall back to this browser */ }
  const html = CONTENT.quests.map(q => { const st = mine[q.id] || []; return `<div class="quest"><h3>${esc(q.name)}</h3><small>${esc(q.crew)} &middot; ${esc(q.stage)}</small><p style="margin:6px 0 2px">${esc(q.goal)}</p>
    ${q.steps.map((s, i) => `<label><input type="checkbox" data-q="${q.id}" data-i="${i}" ${st[i] ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>`; }).join('');
  openSheet(`<h2 id="sheetTitle">The build quests</h2><div class="sub">Pinned at the heart of the camp</div>${html}
    <p class="note">${live ? 'These are the quests on your Mahala account. A tick here is a tick on Your Mahala and in Basecamp.' : 'In this prototype your ticks stay in this browser. On the live site this board is your own quest list: the same one Your Mahala and Basecamp show.'}</p>`, { wide: true });
  $$('#sheetBody input').forEach(inp => inp.addEventListener('change', async () => {
    const id = inp.dataset.q, i = +inp.dataset.i; audio.soft(inp.checked ? 700 : 400);
    if (live) { try { await members().markStep(id, i, inp.checked); } catch (e) { inp.checked = !inp.checked; toast('That tick did not save. Try again in a moment.'); } }
    else { const a = S.quests[id] || (S.quests[id] = []); a[i] = inp.checked; save(); }
    if (inp.checked) fig.play('seed');
  }));
}
function showVerse(i) { const v = CONTENT.verses[i]; openSheet(`<h2 id="sheetTitle">${esc(v.title)}</h2><div class="verse">${esc(v.lines.join('\n'))}</div>`); audio.soft(392); }
function soundSeed(fromPeer) { world.seed.pulse = 1; if (fromPeer) { if (me.pos.length() < 30) audio.bowl(); return; } audio.bowl(); fig.play('seed'); shout('bowl'); if (!S.seen.bowl) { S.seen.bowl = 1; save(); toast('The Seed answers. Everyone inside hears it with you.', 5); } }
function feedFire(fromPeer) { world.fire.flare = 1; if (!fromPeer) { fig.play('seed'); shout('fire'); } }
function raiseFrame(fromPeer) {
  const y = world.yard; if (y.raised >= y.frames.length) { if (!fromPeer) toast('Every frame in this bay is standing. The crown comes next.'); return; }
  y.raised++; S.frames = y.raised; save(); audio.chime(y.raised % 7);
  if (!fromPeer) { fig.play('seed'); shout('raise'); toast(y.raised >= y.frames.length ? 'The last frame is up. Many hands, one ring.' : `Frame ${y.raised} of ${y.frames.length} is standing. Many hands.`); if (y.raised >= y.frames.length) audio.shimmer(); }
}
/* ---------- things to play: bells, drums, the copper forms. Whoever is here with you hears them too ---------- */
const playS = { bells: [], bellT: 0, beats: [], pods: new Set() };
function ringBell(i, fromPeer) {
  const b = world.play.bells[i]; b.swing = 1; b.t = 0; audio.chime([0, 2, 4][i]); if (fromPeer) return; fig.play('wave'); shout('bell' + i);
  const now = performance.now(); if (now - playS.bellT > 8000) playS.bells = []; playS.bellT = now; playS.bells.push(i);
  if (playS.bells.slice(-3).join('') === '012') { playS.bells = []; hum(); shout('hum'); toast('Low, middle, high. The Lotus Mahal hums.', 4); }
  else if (!S.seen.bell) { S.seen.bell = 1; save(); toast('Three bells hang here. Try them from low to high.', 4.5); }
}
function hum() { world.play.hum = 1; setTimeout(() => audio.shimmer(), 450); }
function hitDrum(i, fromPeer) {
  world.play.drums[i].hit = 1; audio.drum([82, 62, 110][i]); if (fromPeer) return; shout('drum' + i);
  const now = performance.now(); playS.beats = playS.beats.filter(t => now - t < 4000); playS.beats.push(now);
  if (playS.beats.length === 5) { people.gesture('dance'); toast('The camp finds your rhythm.', 3.5); }
}
function touchPod(i, fromPeer) {
  world.play.pods[i].lit = 1; audio.chime(i + 1); if (fromPeer) return; fig.play('bow'); shout('pod' + i); playS.pods.add(i);
  if (playS.pods.size === 6) { playS.pods.clear(); setTimeout(() => soundSeed(), 900); toast('All six forms are sounding. The Seed answers.', 5); }
  else if (!S.seen.pod) { S.seen.pod = 1; save(); toast('One of six. Each copper form holds a note.', 4.5); }
}
const PLAY = { bell: ringBell, drum: hitDrum, pod: touchPod };
/* ---------- the big coil in the Lotus Mahal: its words, its field and the camp's album, as in the first build ---------- */
const ALBUM = 'https://open.spotify.com/album/0prxG8cheSrs2hugGQPdw8';   // Sunrise at the Mahal
function showCoil() {
  const c = world.coil;
  openSheet(`<img src="assets/photo_coil_pole.jpg" alt="The big coil on the centre pole of the Lotus Mahal" style="display:block;width:min(100%,300px);margin:0 auto 14px;border-radius:14px" onerror="this.remove()">
    <h2 id="sheetTitle">The big coil</h2><div class="sub">On the centre pole, at heart height</div>
    <p>A black ring wound by hand with copper wire, about 40 cm across. It sits on the centre pole of the Lotus Mahal, the camp's temple tent, at heart height.</p>
    <p>The camp's centre, and the big sister of the pendants: the same pattern at a size you can stand beside. Winding it is slow, careful work, and the care is part of the piece.</p>
    <div class="row"><button class="btn go" id="cField">${c.boost ? 'Soften the field' : 'See its field'}</button><a class="btn" href="${ALBUM}" target="_blank" rel="noopener noreferrer">Sunrise at the Mahal</a></div>
    <p class="note" style="margin-top:14px">Sunrise at the Mahal is by Gustav Loubser, a camp mate: music that grew out of the camp. It opens on spotify.com.</p>
    <p class="note">Sound journeys gather here. Dates and guests are announced once they are confirmed.</p>`);
  $('#cField').onclick = () => { c.boost = !c.boost; closeSheet(); audio.soft(c.boost ? 392 : 294); toast(c.boost ? 'Light flows up through the heart of the coil and out round the tent.' : 'The field softens.', 4); };
}
// the camp's music changes with where you are on the way
let musicT = 0; const heard = {};
function musicZone() { if (me.pos.distanceTo(P.mahal) < world.mahal.R + 3) return 'mahal'; if (me.pos.length() < 24) return 'seed'; const s = nearestS(me.pos); return s < 84 ? 'arrive' : s < ST.gate3 - 4 ? 'mahal' : 'camp'; }
function music(dt) { musicT -= dt; if (musicT > 0) return; musicT = 0.5; const name = audio.music(S.sound ? musicZone() : null); if (name && !heard[name]) { heard[name] = 1; toast(`Now playing: ${name}. Original music from the Mahala camp.`, 4.5); } }
const ACT = {
  coil: showCoil,
  bell0: () => ringBell(0), bell1: () => ringBell(1), bell2: () => ringBell(2), drum0: () => hitDrum(0), drum1: () => hitDrum(1), drum2: () => hitDrum(2),
  pod0: () => touchPod(0), pod1: () => touchPod(1), pod2: () => touchPod(2), pod3: () => touchPod(3), pod4: () => touchPod(4), pod5: () => touchPod(5),
  book: () => { audio.soft(520); showBook(); },
  fire: () => { if (me.sit && me.sit.place === 'fire') return feedFire(); const s = freeSeat('fire'); if (sitOn(s)) { const piece = CONTENT.fireside[(S.fireN = (S.fireN || 0) + 1) % CONTENT.fireside.length]; say(piece.stanzas.map(st => st.join('\n')), `${piece.title}${piece.when ? ' · ' + piece.when : ''}`); save(); } else toast('Every seat by the fire is taken. Stand a while.'); },
  deck: () => (S.card && !S.seen.redraw ? (S.seen.redraw = 1, showCard(S.card)) : drawCard()),
  board: showBoard, raise: () => raiseFrame(), bowl: () => soundSeed(),
  verse0: () => showVerse(0), verse1: () => showVerse(1), verse2: () => showVerse(2),
};
// each wanderer carries their card; greet one and they offer its question, or its opening line, in the deck's own words
const cardQuestion = key => { const a = CONTENT.arch.find(x => x.key === key); if (!a) return null; const m = /[^.?!\n]*\?/.exec(a.gift.join('\n').split('SHADOW')[0]); return { q: m ? m[0].trim() : a.cap, title: a.title }; };
/* ---------- speaking with a wanderer (only where the page can ask Claude: the preview) ---------- */
const voice = makeVoice();
function openTalk(w) {
  const card = CONTENT.arch.find(x => x.key === w.r.arch); if (!card) return;
  const turns = []; let busy = false, ctl = null;
  fig.play('wave'); w.answer = { e: 'wave', t: 0.5 }; w.talking = true;
  openSheet(`<h2 id="sheetTitle">${esc(card.title)}</h2><div class="sub">${esc(card.cap)}</div>
    <div class="talk" id="talkLog" aria-live="polite"></div>
    <form class="talk-in" id="talkForm"><input id="talkIn" maxlength="240" autocomplete="off" placeholder="Ask ${esc(card.title)} something" aria-label="Your question for ${esc(card.title)}"><button class="btn go" id="talkGo">Ask</button></form>
    <p class="note" style="margin-top:12px;text-align:center">${esc(VOICE_NOTE)}</p>`, { onClose: () => { w.talking = false; if (ctl) ctl.abort(); } });
  const log = $('#talkLog'), line = (who, text) => { const d = document.createElement('div'); d.className = 'say ' + who; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  line('them', cardQuestion(card.key).q);
  $('#talkForm').onsubmit = async ev => {
    ev.preventDefault(); const q = $('#talkIn').value.trim(); if (!q || busy) return;
    busy = true; $('#talkGo').disabled = true; $('#talkIn').value = ''; line('me', q); const d = line('them', '...'); ctl = new AbortController();
    try { const a = await voice.ask(card, turns, q, { signal: ctl.signal, onText: t => { if (t) { d.textContent = t; log.scrollTop = log.scrollHeight; } } }); d.textContent = a || 'The wind took my words. Ask me again?'; if (a) turns.push({ who: 'me', text: q }, { who: 'them', text: a }); w.f.play('bow'); }
    catch (e) { d.textContent = e && e.code === 'rate_limited' ? 'I need a breath. Ask me again in a little while.' : e && e.code === 'not_granted' ? 'I will keep my silence, then. A wave is always welcome.' : 'The wind took my words. Ask me again?'; d.classList.add('quiet'); }
    busy = false; ctl = null; if ($('#talkGo')) { $('#talkGo').disabled = false; if (!TOUCH) $('#talkIn').focus(); }
  };
  if (!TOUCH) $('#talkIn').focus();
}
function gesture(e) {
  if (!started) return; fig.play(e); me.e = e; me.et = (me.et + 1) % 1e6; if (e === 'seed') audio.soft(880);
  const w = people.gesture(e), c = w && cardQuestion(w.r.arch); if (c) setTimeout(() => say([c.q], c.title), 1600);
}
$$('#gestures button').forEach(b => b.addEventListener('click', () => { gesture(b.dataset.e); canvas.focus({ preventScroll: true }); }));

// what is in front of you, and so what E (or a tap on the prompt) will do
let target = null; const fwd = V3(), tv = V3();
function findTarget() {
  if (sheetOpen()) return null;
  if (me.sit) return me.sit.place === 'fire' ? { label: 'Feed the fire', go: () => feedFire(), alt: true } : me.sit.place === 'seed' && me.pos.length() < 3.4 ? null : null;
  let best = null, bs = 1e9; const eye = tv.set(me.pos.x, 1.5, me.pos.z);
  const consider = (at, r, label, go, pad = 0) => { const dx = at.x - me.pos.x, dz = at.z - me.pos.z, d = Math.hypot(dx, dz); if (d > r) return; const dot = d < 0.9 ? 1 : (dx * fwd.x + dz * fwd.z) / d; if (dot < 0.35) return; const score = d * (1.6 - dot) + pad; if (score < bs) { bs = score; best = { label, go }; } };
  for (const s of world.spots) consider(s.at, s.r, s.label, ACT[s.id]);
  for (const s of world.seats) if (!s.taken && s.place !== 'fire') consider(s.at, 1.9, 'Sit here', () => sitOn(s), 0.4);
  for (const p of people.all()) { if (voice.ready() && p.kind === 'wanderer' && p.mode !== 'sit') consider(p.pos, 4.5, `Speak with ${p.f.look.name}`, () => openTalk(p), 1.2); else consider(p.pos, 4.5, `Wave to ${p.f.look.name || 'a temple builder'}`, () => gesture('wave'), 1.2); }
  return best;
}
function act() { if (!started || sheetOpen()) return; if (target) target.go(); else if (me.sit) standUp(); }
$('#prompt').addEventListener('click', () => { act(); canvas.focus({ preventScroll: true }); });

/* ---------- menu, view, sound, travel ---------- */
function toggleView() { me.view = me.view === 'fp' ? 'tp' : 'fp'; S.view = me.view; save(); $('#viewBtn').setAttribute('aria-pressed', me.view === 'tp'); toast(me.view === 'tp' ? 'You see yourself from behind.' : 'You look out through your own eyes.', 2.2); }
function travel(id) { const t = TRAVEL.find(x => x.id === id); if (!t) return; if (me.sit) standUp(); me.pos.copy(t.at); me.yaw = yawTo(t.at, t.face); me.pitch = 0; me.vel.set(0, 0, 0); collide(me.pos); audio.soft(560); }
let running = !Q.has('still');
function openMenu() {
  const hh = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  openSheet(`<h2 id="sheetTitle">The way</h2><div class="sub">Travel without walking</div>
    <div class="menu-list">${TRAVEL.map(t => `<button data-go="${t.id}">${esc(t.name)}</button>`).join('')}</div>
    <div class="set"><span>Time of day</span><input type="range" id="mClock" min="0" max="1439" step="5" value="${Math.round(W.clock)}" aria-label="Time of day"><span id="mClockT" style="min-width:44px;text-align:right">${hh(W.clock)}</span></div>
    <div class="set"><span>Let the day turn</span><button class="sw" id="mRun" aria-pressed="${running}">${running ? 'On' : 'Off'}</button></div>
    <div class="set"><span>Your character</span><select id="mChar" aria-label="Your character"><option value="">A temple builder (your own robe)</option>${CHARACTERS.map(c => `<option value="${c.key}"${S.look.arch === c.key ? ' selected' : ''}>${c.title}</option>`).join('')}</select></div>
    <div class="set" id="mRobeRow"${S.look.arch ? ' hidden' : ''}><span>Your robe</span><span class="swatches" id="mRobes" style="gap:6px">${ROBES.map(r => `<button data-robe="${r.key}" aria-label="${r.name}" aria-pressed="${S.look.robe === r.key}" style="width:26px;height:26px;background:#${r.robe.toString(16).padStart(6, '0')};border-color:rgba(45,42,40,.35)"></button>`).join('')}</span></div>
    <div class="set"><span>Company</span><span class="note" style="text-align:right">${esc(wire.status())}. ${people.wanderers.length} of the camp's wanderers; ${people.peers.size} other ${people.peers.size === 1 ? 'person' : 'people'}.</span></div>
    <p class="note" style="margin-top:14px">Desktop: W A S D to walk, mouse to look (click the world first), Shift to hurry, E to act, V to change view, 1 to 4 for gestures. Phone: left thumb walks, right thumb looks.</p>
    <p class="note">A prototype of the Mahalaverse in first person. The Seed is the real model at its real size; the camp's places are simple stand-ins. Concept visualisation.</p>`, { wide: true });
  $$('#sheetBody [data-go]').forEach(b => b.onclick = () => { travel(b.dataset.go); closeSheet(); });
  $('#mClock').oninput = e => { world.applyTime(+e.target.value); $('#mClockT').textContent = hh(W.clock); };
  $('#mRun').onclick = e => { running = !running; e.target.setAttribute('aria-pressed', running); e.target.textContent = running ? 'On' : 'Off'; };
  $('#mChar').onchange = e => { S.look.arch = e.target.value; fig.setLook(S.look); save(); $('#mRobeRow').hidden = !!S.look.arch; if (me.view === 'fp') toast(`${TOUCH ? 'Tap the eye' : 'Press V'} to see yourself.`, 2.5); };
  $$('#mRobes button').forEach(b => b.onclick = () => { S.look.robe = b.dataset.robe; fig.setLook(S.look); save(); $$('#mRobes button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
}
$('#menuBtn').addEventListener('click', openMenu); $('#viewBtn').addEventListener('click', () => { toggleView(); canvas.focus({ preventScroll: true }); });
$('#viewBtn').setAttribute('aria-pressed', me.view === 'tp');
$('#soundBtn').addEventListener('click', () => { S.sound = !S.sound; audio.start(); audio.setOn(S.sound); audio.wake(); musicT = 0; $('#soundBtn').setAttribute('aria-pressed', S.sound); save(); });
$('#soundBtn').setAttribute('aria-pressed', S.sound);

/* ---------- company on the wire ---------- */
let siteCfg = null;
const wire = openWire(m => { if (m && m.ev && m.id !== me.id) { if (m.ev === 'bowl') soundSeed(true); else if (m.ev === 'fire') feedFire(true); else if (m.ev === 'raise') raiseFrame(true); else if (m.ev === 'hum') hum(); else { const k = /^(bell|drum|pod)([0-5])$/.exec(String(m.ev)); if (k && world.play[k[1] + 's'][+k[2]]) PLAY[k[1]](+k[2], true); } return; } people.hear(m); }, { live: Q.get('live') === '1', site: (window.MAHALA_SITE || {}).members });
const shout = ev => wire.send({ id: me.id, ev, x: 0, z: 0 });
let sendT = 0;
const tell = () => wire.send({ id: me.id, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2), y: +fig.root.position.y.toFixed(2), yaw: +me.yaw.toFixed(2), sit: !!me.sit, look: { arch: S.look.arch, robe: S.look.robe, head: S.look.head, name: S.look.name }, e: me.e, et: me.et });
addEventListener('pagehide', () => { wire.send({ id: me.id, bye: 1, x: 0, z: 0 }); save(); });

/* ---------- each frame ---------- */
const NEXT = [[ST.book + 3, 'The Book of Mahala', P.book], [ST.drift, 'The fireside', P.fire], [ST.mahal, 'The Lotus Mahal', P.mahal], [ST.camp, 'The theme camp', P.board], [ST.yard, 'The build yard', P.yard], [WAY_LEN + 9, 'The Seed', V3(0, 0, 0)]];
const GATE_NAMES = CONTENT.gates.map(g => g.name);
let hudT = 0, slow = 0, lastPlace = '';
function placeName() {
  const r = me.pos.length(); if (r < 4.1) return 'Inside The Seed'; if (r < 26) return 'The Seed';
  if (me.pos.distanceTo(P.mahal) < world.mahal.R) return 'The Lotus Mahal'; if (me.pos.distanceTo(P.fire) < 7) return 'The fireside'; if (me.pos.distanceTo(P.yard) < 20) return 'The build yard';
  const s = nearestS(me.pos); if (s > 108 && s < 152 && me.pos.distanceTo(wayP(s)) < 30) return 'The theme camp'; return me.pos.distanceTo(wayP(s)) < 12 ? 'The way' : 'The open playa';
}
function frame(dt, t) {
  // time turns: slowly through the golden hour and the dusk, faster through the long day and the deep night
  if (running && !sheetOpen()) { const c = W.clock, rate = c > 16.4 * 60 && c < 19.6 * 60 ? 0.42 : c >= 19.6 * 60 && c < 22 * 60 ? 0.8 : c >= 22 * 60 || c < 5.2 * 60 ? 6 : c < 7.4 * 60 ? 0.5 : 2.4; world.applyTime(c + dt * rate); }
  // walking
  fwd.set(Math.sin(me.yaw), 0, Math.cos(me.yaw)); const rx = -Math.cos(me.yaw), rz = Math.sin(me.yaw);
  let mx = 0, mz = 0;
  if (started && !sheetOpen()) {
    if (keys.has('w') || keys.has('ArrowUp')) mz += 1; if (keys.has('s') || keys.has('ArrowDown')) mz -= 1; if (keys.has('d')) mx += 1; if (keys.has('a')) mx -= 1;
    if (keys.has('ArrowLeft')) me.yaw += dt * 1.9; if (keys.has('ArrowRight')) me.yaw -= dt * 1.9;
    mx += stick.x; mz -= stick.y;
  }
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  if (me.sit) { if (ml > 0.5) standUp(); me.vel.set(0, 0, 0); }
  else {
    const sp = (keys.has('Shift') ? 5.6 : 2.9) * (mz < -0.1 ? 0.6 : 1), k = 1 - Math.exp(-9 * dt);
    me.vel.x = lerp(me.vel.x, (fwd.x * mz + rx * mx) * sp, k); me.vel.z = lerp(me.vel.z, (fwd.z * mz + rz * mx) * sp, k);
    me.pos.x += me.vel.x * dt; me.pos.z += me.vel.z * dt; collide(me.pos);
    const far = Math.hypot(me.pos.x - 100, me.pos.z); if (far > 340) { me.pos.x = 100 + (me.pos.x - 100) * 340 / far; me.pos.z *= 340 / far; }
  }
  const speed = Math.hypot(me.vel.x, me.vel.z), inside = clamp(1 - (me.pos.length() - 3.4) / 1.4, 0, 1);
  me.stride += speed * dt; if (me.stride > 0.82) { me.stride = 0; audio.step(inside > 0.5 || me.pos.distanceTo(P.mahal) < world.mahal.R); }
  me.bob = damp(me.bob, speed > 0.3 && !REDUCED ? 1 : 0, 6, dt);
  // your body
  const sitY = me.sit ? me.sit.at.y - 0.19 : 0;
  fig.root.position.set(me.pos.x, damp(fig.root.position.y, sitY, 10, dt), me.pos.z); fig.root.rotation.y = me.yaw; fig.speed = speed; fig.anim = me.sit ? 'sit' : 'walk'; fig.night = W.night;
  if (fig.fp !== (me.view === 'fp')) fig.setFirstPerson(me.view === 'fp'); fig.update(dt);
  held.visible = me.view === 'fp' && W.night > 0.3 && started; if (held.visible) held.position.set(-Math.min(0.3, 0.62 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 0.62) + Math.sin(fig.phase) * 0.012 * me.bob, -0.26 + Math.abs(Math.cos(fig.phase)) * 0.014 * me.bob - (1 - W.night) * 0.3, -0.62);
  myLamp.intensity = 7 * W.night; myLamp.position.set(me.pos.x + fwd.x * 0.3 - rx * 0.25, 1.0, me.pos.z + fwd.z * 0.3 - rz * 0.25);
  // your eyes
  me.eye = damp(me.eye, me.sit ? me.sit.at.y + 0.72 : 1.6, 8, dt);
  const bobY = Math.sin(fig.phase * 2) * 0.022 * me.bob, cp = Math.cos(me.pitch), sp2 = Math.sin(me.pitch);
  if (me.view === 'fp') { camera.position.set(me.pos.x + fwd.x * 0.1, me.eye + bobY, me.pos.z + fwd.z * 0.1); camera.rotation.set(me.pitch, me.yaw + Math.PI, 0, 'YXZ'); }
  else { const d = 3.6, ty = me.eye - 0.1; camera.position.set(me.pos.x - fwd.x * cp * d, Math.max(0.25, ty - sp2 * d + 0.5), me.pos.z - fwd.z * cp * d); camera.lookAt(me.pos.x + fwd.x * 0.6, ty + 0.1, me.pos.z + fwd.z * 0.6); }
  // the gates sing as you pass under them
  world.gates.forEach(g => { const d = Math.hypot(me.pos.x - g.p.x, me.pos.z - g.p.z); if (d < 1.7 && g.lit < 0.3) { g.lit = 1; audio.chime(g.i); if (!S.gates.includes(g.i)) { S.gates.push(g.i); save(); toast(`Gate ${g.i + 1} of 7 · ${GATE_NAMES[g.i] || ''}`.replace(/ · $/, '')); } } });
  people.update(dt);
  world.update(dt, t, me.pos);
  music(dt);
  audio.update(t, { fireDist: me.pos.distanceTo(world.fire.at), inside });
  sendT += dt; if (sendT > 0.11) { sendT = 0; tell(); }
  // the page
  target = started ? findTarget() : null;
  hudT += dt; if (hudT > 0.12) { hudT = 0;
    const pr = $('#prompt'); if (target || me.sit) { pr.hidden = false; $('#promptT').textContent = target ? target.label : 'Stand up'; if (me.sit && target && target.alt) $('#promptT').textContent = target.label + '  ·  move to stand'; } else pr.hidden = true;
    const pn = placeName(); if (pn !== lastPlace) { lastPlace = pn; $('#place').textContent = pn; }
    $('#clockT').textContent = `${String(Math.floor(W.clock / 60)).padStart(2, '0')}:${String(Math.floor(W.clock % 60)).padStart(2, '0')}`;
    const s = nearestS(me.pos), nx = NEXT.find(n => n[0] > s + 6 && n[2].distanceTo(me.pos) > 9) || NEXT[NEXT.length - 1], d = nx[2].distanceTo(me.pos);
    if (pn === 'Inside The Seed') { $('#nextT').textContent = 'You have arrived'; $('#nextArrow').style.opacity = 0; }
    else { $('#nextT').textContent = `${nx[1]} · ${Math.round(d)} m`; $('#nextArrow').style.opacity = 1; $('#nextArrow').style.transform = `rotate(${(-angDiff(me.yaw, yawTo(me.pos, nx[2])) * 180 / Math.PI).toFixed(0)}deg)`; }
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').style.opacity = 0; }
  const le = $('#lines'); if (lines.q.length) { const i = Math.floor(lines.t / 7.5); if (i >= lines.q.length) { lines.q = []; le.style.opacity = 0; } else { const ph = lines.t % 7.5; if (lines.i !== i || lines.fresh !== lines.q) { lines.i = i; lines.fresh = lines.q; le.innerHTML = esc(lines.q[i].l).replace(/\n/g, '<br>') + `<small>${esc(lines.q[i].credit)}</small>`; } le.style.opacity = ph < 6.3 ? 1 : 0; lines.t += dt; } } else if (le.style.opacity !== '0') le.style.opacity = 0;
  world.renderer.render(scene, camera);
  // if the device struggles, give up sharpness first, then shadows
  if (!TEST) { slow = dt > 0.045 ? slow + dt : Math.max(0, slow - dt * 0.5); if (slow > 2.5) { slow = 0; const r = world.renderer; if (r.getPixelRatio() > 1) { r.setPixelRatio(Math.max(1, r.getPixelRatio() - 0.35)); world.resize(); } else if (r.shadowMap.enabled) { r.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } } }
}
let last = performance.now(), T = 0;
function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt; frame(dt, T); requestAnimationFrame(loop); }

/* ---------- the way in ---------- */
function drawPickers() {
  const hex = n => '#' + n.toString(16).padStart(6, '0'), ch = CHAR_BY[S.look.arch];
  $('#chars').innerHTML = `<button data-arch="" aria-pressed="${!ch}"><i style="background:${hex((ROBES.find(r => r.key === S.look.robe) || ROBES[0]).robe)}"></i>Your own</button>` + CHARACTERS.map(c => `<button data-arch="${c.key}" aria-pressed="${S.look.arch === c.key}"><i style="background:linear-gradient(135deg, ${hex(c.robe)} 55%, ${hex(c.accent)} 55%)"></i>${c.title.replace('The ', '')}</button>`).join('');
  $('#charLine').textContent = ch ? ch.line : 'A temple builder in a robe of your own choosing.'; $('#own').hidden = !!ch;
  $$('#chars button').forEach(b => b.onclick = () => { S.look.arch = b.dataset.arch; fig.setLook(S.look); const x = $('#chars').scrollLeft; drawPickers(); $('#chars').scrollLeft = x; });
  $('#robes').innerHTML = ROBES.map(r => `<button data-robe="${r.key}" aria-label="${r.name}" aria-pressed="${S.look.robe === r.key}" style="background:#${r.robe.toString(16).padStart(6, '0')}"></button>`).join('');
  $('#heads').innerHTML = HEADS.map(h => `<button data-head="${h.key}" aria-pressed="${S.look.head === h.key}">${h.name}</button>`).join('');
  $$('#robes button').forEach(b => b.onclick = () => { S.look.robe = b.dataset.robe; fig.setLook(S.look); drawPickers(); });
  $$('#heads button').forEach(b => b.onclick = () => { S.look.head = b.dataset.head; fig.setLook(S.look); drawPickers(); });
}
drawPickers(); $('#nameIn').value = S.look.name || '';
$('#how').textContent = TOUCH ? 'Left thumb walks. Right thumb looks. Tap what the world offers you.' : 'W A S D to walk · mouse to look · E to act · V to see yourself';
// before you step in, the camera sways slowly in front of you so you can see the character you chose
let introA = 0;
function intro(dt, t) { introA += dt * 0.25; const c = me.pos, a = me.yaw + 0.35 + Math.sin(introA) * 0.8; camera.position.set(c.x + Math.sin(a) * 3.3, 1.75, c.z + Math.cos(a) * 3.3); camera.lookAt(c.x, 1.25, c.z); { const w = innerWidth, h = innerHeight; if (w >= 900) camera.setViewOffset(w, h, w * 0.2, 0, w, h); else camera.setViewOffset(w, h, 0, h * 0.24, w, h); } fig.root.position.copy(c); fig.root.rotation.y = me.yaw; fig.night = W.night; if (fig.fp) fig.setFirstPerson(false); fig.update(dt); people.update(dt); world.update(dt, t, c); world.renderer.render(scene, camera); }
function begin() {
  if (started) return; started = true; S.look.name = $('#nameIn').value.replace(/[^\p{L}\p{N} '\-]/gu, '').trim().slice(0, 24); fig.setLook(S.look); save();
  camera.clearViewOffset(); audio.start(); audio.wake(); $('#start').style.opacity = 0; setTimeout(() => { $('#start').hidden = true; }, 900); $('#hud').hidden = false; canvas.focus({ preventScroll: true });
  if (placeFrom) travel(placeFrom);
  if (!TOUCH && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* dragging still looks around */ } }
  setTimeout(() => toast(TOUCH ? 'Follow the pale path. The Seed is at its end.' : 'Follow the pale path west. The Seed is at its end.', 5), 1200);
}
$('#stepIn').addEventListener('click', begin);
$('#nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') begin(); });
function main(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt; if (started) frame(dt, T); else intro(dt, T); requestAnimationFrame(main); }
if (!TEST) requestAnimationFrame(main);
// for the test suite and for curious hands in the console
import * as CORE from './core.js'; window.__core = CORE;
window.__walk = { me, S, world, people, fig, wire, voice, audio, begin, travel, act, gesture, frame: (dt = 1 / 30) => { T += dt; started ? frame(dt, T) : intro(dt, T); }, target: () => target, setTime: m => world.applyTime(m), toggleView };
