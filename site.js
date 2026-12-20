// Settings shared by every page of the public Mahala site (the front page, The camp and The Seed). Change them here.
window.MAHALA_SITE = {
  // The crowdfunding page for The Seed, live on BackaBuddy. Every Donate button on the site opens it in a new tab.
  // The Donate buttons in index.html and seed.html also carry this link directly, so change it there too if it moves.
  donateUrl: 'https://www.backabuddy.co.za/campaign/the-seed',
  target: 718875,                 // what we are raising to build The Seed, in rand (the BackaBuddy goal)
  buildWeek: [2027, 3, 19],       // the first day of build week: year, month counted from 0 (3 is April), day
  // The Mahala Temple Builder Nominations & Applications sheet, through the "Mahala applications backend" web app
  // (an Apps Script project in the camp's love@wearemahala.com account since 15 Dec 2026; its code is apps-script-standalone.gs;
  // the earlier copy in Chris's BioHarmonic account is kept as a backup). Camp applications go
  // to its Applications tab, and sign-ups for news to its Email list tab.
  sheet: 'https://script.google.com/macros/s/AKfycbzszqcMh8YJXmb10AgxvduEi-jsvmDDubjxEqe0ki5oISDJSuVkm0HjnQM-F4CkNcbe/exec',
  // The camp's rate for showing money in both currencies, set once a month by a steward. Rand is what PayFast charges;
  // the dollar figure beside it is a guide. Working rate: the 30 Oct 2026 close (Pound Sterling Live), until a steward sets one.
  fx: { usdZar: 16.7, set: '2026-10-30' },
  // Raised so far for The Seed, one total every page shows: the camp reserves carried from 2026 (Mahala OS T-005),
  // grants received (the AfrikaBurn art grant of R 50 000), and the BackaBuddy total. carried and grants are entered by a
  // steward; backabuddy, donors and enteredOn are updated every hour by .github/sync_raised.py from BackaBuddy's own data.
  raised: { carried: 70000, grants: 50000, backabuddy: 18606, donors: 5, enteredOn: '2026-12-18' },
  // Accounts ("claim your thread"): the member database's address and its public anon key, from the Supabase project's
  // API settings (Mahala OS platform/docs/SETUP.md). Both are public by design: the database's own rules decide what
  // anyone may read or write. Left empty, there are no accounts and the site runs exactly as before.
  // mahala-members, Frankfurt, owned by the camp's Supabase organisation (turned on 4 Nov 2026). mePage: where the
  // Sign in button takes someone who is signed in, their own page (Your Mahala).
  // google / googleClientId: "Continue with Google", with Google's own button. The client is the web client of the
  // "Mahala sign-in" Google Cloud project, owned by the camp's Workspace account (7 Nov 2026); the ID is public by design.
  // codeDoor: sign in with Google first, else your address and six numbers we email you; a password is the side door
  // (Chris, 20 Dec 2026; Mahala OS T-373).
  members: { url: 'https://jjoixjepznulbvbidclh.supabase.co', anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impqb2l4amVwem51bGJ2YmlkY2xoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3ODEzNzgsImV4cCI6MjEwOTM1NzM3OH0.wBGoM7o6dhphxdGoJBuPUA_Hqv3_3fSGeGYWCqPWZSU', mePage: 'me.html',
    codeDoor: true, google: true, googleClientId: '1089812817269-716e2p4gl5d28j0sf36pvd8dhsterr4n.apps.googleusercontent.com' },
};

(function (S) {
  // R 718 875: rand, with a space between the thousands
  S.money = function (n) { return 'R ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  S.daysToBuild = function () {
    var b = S.buildWeek, t = new Date(b[0], b[1], b[2]), now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((t - now) / 864e5));
  };
  // a row for the sheet: a sign-up for the list (path "list") or a camp application (path "camp"). The sheet's answer is
  // read (audit of 18 Dec 2026): only { ok: true } counts as sent, so a full sheet, a busy lock or a broken deployment
  // shows the visitor "that did not go through" instead of a thank-you. A copy stays in this browser (the outbox). One
  // the sheet never answered is sent again by itself on a later visit (S.resend); `sub` names the submission, so the
  // sheet can drop a second copy of a row it already has.
  var BOX = 'mahala.outbox';
  function boxRead() { try { return JSON.parse(localStorage.getItem(BOX) || '[]') || []; } catch (e) { return []; } }
  function boxWrite(box) { try { localStorage.setItem(BOX, JSON.stringify(box.slice(-5))); } catch (e) { /* storage blocked */ } }
  function boxMark(sub, state) {
    var box = boxRead(), hit = box.filter(function (r) { return r && r.sub === sub; })[0];
    if (!hit) return;
    hit._state = state; hit._tries = (hit._tries || 0) + 1;
    // sent at last: an earlier try of the same form by the same person no longer needs sending
    if (state === 'sent') box.forEach(function (r) { if (r && r !== hit && r._state === 'pending' && r.type === hit.type && r.path === hit.path && r.email === hit.email) r._state = 'replaced'; });
    boxWrite(box);
  }
  function wire(body) {
    var out = {}; Object.keys(body).forEach(function (k) { if (k.charAt(0) !== '_') out[k] = body[k]; });
    return fetch(S.sheet, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(out) })
      .then(function (r) { if (!r.ok) throw new Error('sheet ' + r.status); return r.json(); })
      .then(function (j) {
        if (j && j.ok) { boxMark(body.sub, 'sent'); return j; }
        // the sheet read it and said no (a missing answer): sending the same row again would not help, unless it says so
        boxMark(body.sub, j && j.retry ? 'pending' : 'refused');
        throw new Error('sheet said no');
      });
  }
  S.post = function (row) {
    var id = '';
    try { id = localStorage.getItem('mahala.id') || ''; if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 36); localStorage.setItem('mahala.id', id); } } catch (e) { /* storage blocked */ }
    var sub = 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    var body = Object.assign({ type: 'application', path: 'list', source: 'website', page: location.pathname.split('/').pop() || 'index.html', id: id, sentAt: new Date().toISOString() }, row, { sub: sub, _state: 'pending', _tries: 0 });
    var box = boxRead(); box.push(body); boxWrite(box);
    return wire(body);
  };
  // rows the sheet never answered (the connection dropped, Google was busy): one more try each, quietly, on a later
  // visit. Never a row from before this change (no state), one the sheet refused, or one older than two weeks.
  S.resend = function () {
    var now = Date.now();
    boxRead().forEach(function (r) {
      if (!r || r._state !== 'pending' || !r.sub || (r._tries || 0) >= 4) return;
      var age = now - Date.parse(r.sentAt || '');
      if (!(age > 60000) || age > 14 * 864e5) return;
      wire(r).catch(function () { /* still not through: the next visit tries again */ });
    });
  };
  try { if (S.sheet) setTimeout(S.resend, 4000); } catch (e) { /* fine */ }
  S.joinList = function (row) { return S.post(Object.assign({ path: 'list', keepPosted: 'yes' }, row)); };

  // Money in both currencies. The visitor's side decides which comes first: rand for South Africa, dollars for everyone
  // else. A choice made with the R / $ toggle wins; otherwise the browser's time zone and language decide.
  S.raisedTotal = function () { var r = S.raised || {}; return (+r.carried || 0) + (+r.grants || 0) + (+r.backabuddy || 0); };
  S.side = function () {
    try { var c = localStorage.getItem('mahala.cur'); if (c === 'R' || c === '$') return c; } catch (e) { /* storage blocked */ }
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
    if (/^Africa\/Johannesburg$/.test(tz) || /-ZA$/i.test(navigator.language || '')) return 'R';
    return '$';
  };
  S.setSide = function (c) {
    try { localStorage.setItem('mahala.cur', c === 'R' ? 'R' : '$'); } catch (e) { /* storage blocked */ }
    try { window.dispatchEvent(new CustomEvent('mahala:cur', { detail: c })); } catch (e) { /* old browser */ }
  };
  // Sound, on by default (Chris's review, 8 Nov 2026, F-049): the front page's music and every film's sound. Browsers
  // keep a page silent until the visitor's first tap, click or key, so pages start their sound then (sound.first), and
  // a film that plays by itself tries with sound and falls back to silent until that first tap (sound.play). A visitor
  // who turns sound off stays off on this device (sound.set), on every page.
  S.sound = (function () {
    var KEY = 'mahala.sound', EV = ['pointerup', 'touchend', 'keydown', 'click'];
    function on() { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }
    function set(v) {
      try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { /* storage blocked: this visit only */ }
      try { window.dispatchEvent(new CustomEvent('mahala:sound', { detail: !!v })); } catch (e) { /* old browser */ }
    }
    // fn(event) runs on each tap, click or key until it returns anything but false (or a promise that resolves)
    function first(fn) {
      var live = true, busy = false;
      function stop() { live = false; EV.forEach(function (t) { window.removeEventListener(t, h, true); }); }
      function h(e) {
        if (!live || busy) return;
        var r; try { r = fn(e); } catch (er) { r = false; }
        if (r && typeof r.then === 'function') { busy = true; r.then(function (ok) { busy = false; if (ok !== false) stop(); }, function () { busy = false; }); }
        else if (r !== false) stop();
      }
      EV.forEach(function (t) { window.addEventListener(t, h, { capture: true, passive: true }); });
      try { if (navigator.userActivation && navigator.userActivation.hasBeenActive) setTimeout(function () { h({ type: 'active', target: document.body }); }, 0); } catch (e) { /* no API */ }
      return stop;
    }
    // play a film that starts by itself: with sound where the browser allows it, else silent
    function play(v) {
      if (!on()) { v.muted = true; return v.play().catch(function () { }); }
      v.muted = false;
      return v.play().catch(function () { v.muted = true; return v.play().catch(function () { }); });
    }
    // a film playing silently because the browser asked: its sound comes on at the first tap
    function follow(v) {
      return first(function () { if (!on()) return true; if (!v.paused && v.muted) v.muted = false; else if (v.paused) return false; return true; });
    }
    return { on: on, set: set, first: first, play: play, follow: follow };
  })();

  function grp(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // both(100, '$') gives "$100 (about R1,670)" abroad and "R1,670 (about $100)" in South Africa
  S.both = function (amount, from, opts) {
    var rate = (S.fx && +S.fx.usdZar) || 0, zar = from === '$' ? amount * rate : amount, usd = from === '$' ? amount : (rate ? amount / rate : 0);
    if (!rate) return from === '$' ? '$' + grp(amount) : 'R' + grp(amount);
    var side = (opts && opts.side) || S.side(), r = 'R' + grp(zar), d = '$' + grp(usd);
    if (opts && opts.short) return side === 'R' ? r : d;
    return side === 'R' ? r + ' (about ' + d + ')' : d + ' (about ' + r + ')';
  };
})(window.MAHALA_SITE);
