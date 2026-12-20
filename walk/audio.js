// The sound of the walk, all made in the browser (no files to download): wind, the fire, your footsteps on the playa,
// the chime of each gate, and the voice of The Seed when you touch the water.
export function makeAudio() {
  let ctx = null, master, wind, windF, fire, on = true;
  const A = { ready: false };
  const noise = (secs = 2) => { const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 5 + w * 0.1; } return b; };
  A.start = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
    const nb = noise(3);
    const ws = ctx.createBufferSource(); ws.buffer = nb; ws.loop = true; windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 380; windF.Q.value = 0.5; wind = ctx.createGain(); wind.gain.value = 0.05; ws.connect(windF).connect(wind).connect(master); ws.start();
    const fs = ctx.createBufferSource(); fs.buffer = nb; fs.loop = true; fs.playbackRate.value = 1.7; const ff = ctx.createBiquadFilter(); ff.type = 'highpass'; ff.frequency.value = 900; fire = ctx.createGain(); fire.gain.value = 0; fs.connect(ff).connect(fire).connect(master); fs.start();
    A.ready = true;
  };
  A.setOn = v => { on = v; if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.1); if (!v) A.music(null); };
  /* The camp's own music, as in the first build: original productions from the Mahala camp, one for each part of the way.
     Downtempo as you arrive, Acoustic Intro at the Lotus Mahal, Flower of Life through the camp and the yard, Song ID, Track 2
     at The Seed. Moving between them crossfades over a few seconds; each track picks up where it was left. Sound on only. */
  const TRACKS = { arrive: ['downtempo', 'Downtempo'], mahal: ['acoustic-intro', 'Acoustic Intro'], camp: ['flower-of-life', 'Flower of Life'], seed: ['song-id-2', 'Song ID, Track 2'] };
  const mEl = {}, mG = {}, mStop = {}, mBase = new URL('../assets/audio/', import.meta.url).href; let mNow = null;
  const mNode = k => { if (mEl[k]) return mEl[k]; const el = new Audio(); el.src = mBase + TRACKS[k][0] + '.mp3'; el.loop = true; el.preload = 'none'; mEl[k] = el;
    try { const g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(el).connect(g).connect(master); mG[k] = g; } catch (e) { el.volume = 0; } return el; };
  A.music = want => {
    if (!A.ready) return null; if (!on || !TRACKS[want]) want = null; if (want === mNow) return null; mNow = want; const t = ctx.currentTime; if (want) mNode(want);
    for (const k in mEl) { const el = mEl[k], g = mG[k], up = k === want; clearTimeout(mStop[k]); if (g) g.gain.setTargetAtTime(up ? 0.6 : 0, t, up ? 1.2 : 0.9); else el.volume = up ? 0.5 : 0;
      if (up) { if (el.paused) el.play().catch(() => {}); } else if (!el.paused) mStop[k] = setTimeout(() => el.pause(), 5200); }
    return want ? TRACKS[want][1] : null;                                         // the name of the track that has just begun
  };
  // a tap is the moment phones allow sound to start, so every track is woken then, silently, for later
  A.wake = () => { if (!A.ready || !on) return; for (const k in TRACKS) { if (k === mNow) continue; const el = mNode(k); const p = el.play(); if (p && p.then) p.then(() => { if (mNow !== k) el.pause(); }).catch(() => {}); } };
  A.musicNow = () => mNow;
  A.isOn = () => on;
  const tone = (f, t0, dur, vol, type = 'sine', pan = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out = g; if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    o.connect(g); out.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  };
  // each frame: the wind rises and falls on its own; the fire is as loud as you are close; inside The Seed the wind drops away
  A.update = (t, { fireDist = 99, inside = 0, crackle = 0 } = {}) => {
    if (!A.ready) return; const now = ctx.currentTime;
    wind.gain.setTargetAtTime((0.035 + 0.03 * (0.5 + 0.5 * Math.sin(t * 0.21)) * (0.6 + 0.4 * Math.sin(t * 0.063))) * (1 - inside * 0.75), now, 0.3);
    windF.frequency.setTargetAtTime(300 + 220 * (0.5 + 0.5 * Math.sin(t * 0.13)), now, 0.5);
    const near = Math.max(0, 1 - fireDist / 14); fire.gain.setTargetAtTime(near * near * 0.05, now, 0.2);
    if (near > 0.1 && Math.random() < 0.06 * near) tone(1800 + Math.random() * 2600, now, 0.03 + Math.random() * 0.04, 0.05 * near * near, 'square');
  };
  A.step = (soft = false) => { if (!A.ready) return; const now = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBuffer(1, 2200, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); s.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = soft ? 500 : 900 + Math.random() * 500; const g = ctx.createGain(); g.gain.value = soft ? 0.05 : 0.09; s.connect(f).connect(g).connect(master); s.start(now); };
  const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];                                   // one note for each gate, rising to The Seed
  A.chime = i => { if (!A.ready) return; const now = ctx.currentTime, f = SCALE[i % 7]; tone(f, now, 2.4, 0.16); tone(f * 2.01, now, 1.6, 0.06); tone(f * 3.02, now + 0.01, 0.9, 0.03); };
  A.bowl = () => { if (!A.ready) return; const now = ctx.currentTime; [[136.1, 0.22, 9], [272.6, 0.13, 7.5], [408.9, 0.07, 6], [137.4, 0.12, 9], [545, 0.035, 4.5], [818, 0.02, 3]].forEach(([f, v, d], i) => tone(f, now + i * 0.004, d, v, 'sine', (i % 3 - 1) * 0.4)); };
  A.soft = (f = 660) => { if (!A.ready) return; const now = ctx.currentTime; tone(f, now, 0.7, 0.08); tone(f * 1.5, now + 0.09, 0.9, 0.05); };
  A.shimmer = () => { if (!A.ready) return; const now = ctx.currentTime; [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, now + i * 0.09, 1.4, 0.07, 'sine', (i - 2) * 0.3)); };
  A.drum = (f = 80) => { if (!A.ready) return; const now = ctx.currentTime; tone(f, now, 0.38, 0.32); tone(f * 1.5, now, 0.1, 0.12, 'triangle'); tone(f * 0.5, now, 0.5, 0.18); };
  return A;
}
