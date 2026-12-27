// The shared shell (front end audit, move 1, Chris 19 Dec 2026): one account chip and one menu on every page.
//
// Each page keeps its own bar. Signed out, nothing changes: the chip reads Sign in. Signed in, the chip carries the
// person's name and opens one menu with the places that person can go, built from what the member database already
// says about them (journey_of: tier, roles, basecamp, community). The links pages used to carry to each other (Your
// Mahala, Basecamp, Community Map, Footage, Content desk, the website, the Mahalaverse) live in that menu, so they are
// hidden while it is there. The public pages (The Seed, The camp, The tribe), opened on their own from a shared link,
// also get a quiet row of doors at the foot.
//
// Nothing here changes the accounts script (assets/shim/claude-shim.js): this file listens ahead of it and reads
// window.MahalaMembers. With no accounts (site.js has no members block) it only draws the foot row.
(function () {
  'use strict';
  var EMBED = false; try { EMBED = window.top !== window; } catch (e) { EMBED = true; }
  var HERE = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var CHIPS = '[data-mahala-account], [data-mahala-picture], #chip';
  var info = null, menu = null, opener = null, pass = false;

  function M() { return window.MahalaMembers || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function first(name) { return String(name || '').trim().split(/\s+/)[0] || 'You'; }

  var CSS =
    '.msh-menu{position:fixed;z-index:2147483000;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);overflow:auto;' +
      'background:#FDFBF6;color:#2A221C;border:1px solid #E2D9CB;border-radius:22px;box-shadow:0 18px 50px rgba(42,34,28,.18);padding:8px 0;' +
      'font:400 16px/1.3 Jost,system-ui,sans-serif;text-align:left;-webkit-text-size-adjust:100%;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}' +
    'html.msh-lock,html.msh-lock body{overflow:hidden!important}' +
    '.msh-menu[hidden]{display:none}' +
    '.msh-sec{padding:6px 0}.msh-sec+.msh-sec{border-top:1px solid #E2D9CB}' +
    '.msh-h{margin:0;padding:10px 22px 4px;font:500 10.5px/1.2 Jost,system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#6B5F54}' +
    '.msh-i{display:flex;align-items:baseline;justify-content:space-between;gap:14px;width:100%;box-sizing:border-box;min-height:46px;padding:11px 22px;' +
      'border:0;background:none;color:inherit;font:inherit;text-align:left;text-decoration:none;cursor:pointer;border-radius:0;letter-spacing:0;text-transform:none}' +
    '.msh-i:hover,.msh-i:focus-visible{background:#F3EDE2;outline:none}.msh-i:focus-visible{box-shadow:inset 0 0 0 2px #2A221C}' +
    '.msh-i small{font-size:12.5px;color:#6B5F54;white-space:nowrap}' +
    '.msh-i[aria-current=page]{font-weight:500}.msh-i[aria-current=page] small::before{content:"You are here";}' +
    '.msh-on #toMe,.msh-on #toCommunity,.msh-on:not(.msh-media) #toBasecamp,.msh-on #mvm-doors,.msh-on nav.doors,' +
      '.msh-on .tools>a[href="me.html"],.msh-on [data-mahala-signout]{display:none!important}' +
    '.msh-foot{margin:48px auto 0;padding:22px 20px calc(26px + env(safe-area-inset-bottom));border-top:1px solid rgba(127,115,100,.28);display:flex;flex-wrap:wrap;' +
      'justify-content:center;gap:6px 22px;color:#2A221C;font:400 12px/1.4 Jost,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase}' +
    '.msh-foot a{color:inherit;text-decoration:none;opacity:.78;padding:8px 0}.msh-foot a:hover,.msh-foot a:focus-visible{opacity:1;text-decoration:underline;text-underline-offset:4px}' +
    '.msh-foot a[aria-current=page]{opacity:1;border-bottom:1px solid currentColor}' +
    '.msh-foot button{border:0;background:none;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit;opacity:.78;padding:8px 0;cursor:pointer;border-radius:0}' +
    '.msh-foot button:hover,.msh-foot button:focus-visible{opacity:1;text-decoration:underline;text-underline-offset:4px}' +
    '.msh-app{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:end center;background:rgba(42,34,28,.38);padding:16px;' +
      'padding-bottom:calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;font:300 17px/1.55 Jost,system-ui,sans-serif;color:#2A221C;text-align:left}' +
    '@media(min-width:640px){.msh-app{place-items:center}}' +
    '.msh-app>div{width:min(420px,100%);background:#FDFBF6;border:1px solid #E2D9CB;border-radius:26px;box-shadow:0 18px 50px rgba(42,34,28,.22);padding:26px 26px 22px;box-sizing:border-box}' +
    '.msh-app img{width:64px;height:64px;border-radius:16px;display:block}' +
    '.msh-app h2{margin:16px 0 8px;font:400 21px/1.25 Marcellus,Georgia,serif;letter-spacing:.12em;text-transform:uppercase}' +
    '.msh-app p{margin:0 0 10px}.msh-app ol{margin:0 0 10px;padding-left:1.2em}.msh-app li{margin:0 0 6px}.msh-app b{font-weight:500}' +
    '.msh-app button{margin-top:10px;width:100%;min-height:48px;border:1px solid #2A221C;border-radius:999px;background:#2A221C;color:#FDFBF6;' +
      'font:500 12px/1 Jost,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;cursor:pointer}' +
    '.msh-app button:focus-visible{outline:2px solid #2A221C;outline-offset:3px}' +
    '.msh-app button.msh-2{background:none;color:#2A221C}.msh-app button[disabled]{opacity:.5;cursor:default}' +
    '.msh-app [role=status]{min-height:1.4em;margin:12px 0 0;font-size:15px;color:#6B5F54}.msh-app [role=status]:empty{display:none}';
  function css() { if (document.getElementById('msh-css')) return; var s = document.createElement('style'); s.id = 'msh-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------------ who may go where
  function facts(w) {
    var j = (w && w.journey) || {}, roles = (j.roles || []).map(function (r) { return String((r && r.role) || r || '').toLowerCase(); });
    var core = !!(w && w.isSteward) || roles.some(function (r) { return /core|steward|owner/.test(r); });
    var lead = roles.some(function (r) { return /lead/.test(r); });
    return { core: core, lead: lead, basecamp: !!j.basecamp || core || lead, people: !!j.community || core || lead,
      space: j.tier === 'invited' || j.tier === 'camp' || roles.length > 0 || core };
  }
  function sections(w) {
    var f = facts(w), yours = [], work = [];
    yours.push({ t: 'Your Mahala', s: 'Your profile', href: 'me.html', page: 'me.html' });
    if (f.space) yours.push({ t: 'Member space', s: 'The camp, from the inside', href: 'me.html#space', page: 'me.html#space' });
    yours.push({ t: 'The Mahalaverse', s: 'Step in', href: './#mahalaverse', page: 'index.html#mahalaverse' });
    // Footage and the Content desk live inside Basecamp, under Campaign (Chris, 20 Dec 2026), so they are not listed here
    // Basecamp's own places, each one tap away (Chris, 20 Dec 2026); the first carries the name
    if (f.basecamp) [['mine', 'Your tasks', 'Basecamp'], ['camp', 'Project management', 'Timeline, tasks and board'],
      ['campaign', 'Communications', f.core || f.lead ? 'Campaign, letters and content' : 'The Seed\u2019s crowdfund'], ['gather', 'Gather', 'The calendar'],
      ['finance', 'Finance', 'Money and partners'], ['library', 'Library', 'Documents']]
      .forEach(function (x) { work.push({ t: x[1], s: x[2], href: 'basecamp.html#' + x[0], page: 'basecamp.html#' + x[0] }); });
    if (f.people) work.push({ t: 'People', s: 'Community map', href: 'community.html', page: 'community.html' });
    return [
      canInstall() ? { h: '', items: [{ t: 'Install Mahala', s: 'On your home screen', act: 'app' }] } : null,
      { h: 'Yours', items: yours },
      work.length ? { h: 'The camp\u2019s work', items: work } : null,
      { h: '', items: [{ t: 'Your choices', s: 'Your account', act: 'choices' }]
        .concat(f.basecamp && !EMBED ? [{ t: 'Phone notifications', s: pushOn === true ? 'On' : pushOn === false ? 'Off' : '', act: 'push' }] : [], [{ t: 'Sign out', act: 'out' }]) },
      { h: '', items: [{ t: 'wearemahala.com', s: 'The front page', href: './', page: 'index.html' }] }
    ].filter(Boolean);
  }
  function isHere(page) {
    var p = page.split('#'), hash = (location.hash || '').replace(/^#/, '');
    if (p[0] !== HERE) return false;
    if (HERE === 'me.html') return (p[1] === 'space') === (hash === 'space');
    if (HERE === 'index.html') return (p[1] === 'mahalaverse') === (hash === 'mahalaverse');
    if (HERE === 'basecamp.html') { var at = hash.split('-')[0] || 'mine'; return p[1] === (at === 'list' ? 'mine' : at); }
    return true;
  }

  // ------------------------------------------------------------------ the menu
  function build() {
    css();
    if (!menu) {
      menu = document.createElement('div'); menu.className = 'msh-menu'; menu.id = 'msh-menu'; menu.hidden = true;
      menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Your places on Mahala');
      document.body.appendChild(menu);
      menu.addEventListener('click', onPick);
      // The front page drives its own scroll from window listeners: a swipe in the menu stays in the menu
      ['touchstart', 'touchmove', 'touchend', 'wheel'].forEach(function (t) { menu.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    }
    menu.innerHTML = sections(info).map(function (sec) {
      return '<div class="msh-sec">' + (sec.h ? '<p class="msh-h">' + esc(sec.h) + '</p>' : '') + sec.items.map(function (it) {
        var sub = it.s ? '<small>' + (it.page && isHere(it.page) ? '' : esc(it.s)) + '</small>' : '';
        if (it.act) return '<button type="button" class="msh-i" data-msh="' + it.act + '"><span>' + esc(it.t) + '</span>' + sub + '</button>';
        return '<a class="msh-i" href="' + esc(it.href) + '"' + (EMBED ? ' target="_top"' : '') + (isHere(it.page) ? ' aria-current="page"' : '') + '><span>' + esc(it.t) + '</span>' + sub + '</a>';
      }).join('') + '</div>';
    }).join('');
  }
  function place() {
    if (!opener || !menu) return;
    var r = opener.getBoundingClientRect(), w = menu.offsetWidth, vw = document.documentElement.clientWidth;
    var left = Math.min(Math.max(12, r.right - w), vw - w - 12);
    menu.style.left = Math.max(12, left) + 'px';
    menu.style.top = Math.max(12, Math.min(r.bottom + 8, window.innerHeight - 80)) + 'px';
    menu.style.maxHeight = 'calc(' + (window.innerHeight - Math.max(12, r.bottom + 8) - 12) + 'px)';
  }
  function open(btn) {
    opener = btn; build(); menu.hidden = false; document.documentElement.classList.add('msh-lock'); place();
    btn.setAttribute('aria-expanded', 'true');
    var f = menu.querySelector('.msh-i'); if (f) f.focus({ preventScroll: true });
  }
  function close(back) {
    if (!menu || menu.hidden) return;
    menu.hidden = true; document.documentElement.classList.remove('msh-lock');
    if (opener) { opener.setAttribute('aria-expanded', 'false'); if (back) opener.focus({ preventScroll: true }); }
  }
  function onPick(e) {
    var b = e.target.closest ? e.target.closest('[data-msh]') : null;
    if (!b) { if (e.target.closest && e.target.closest('a.msh-i')) close(false); return; }
    var act = b.getAttribute('data-msh'), btn = opener; close(false);
    if (act === 'app') { install(btn); return; }
    if (act === 'push') { notifications(btn); return; }
    if (act === 'out') { var done = function () { location.reload(); }; Promise.resolve(M().signOut()).then(done, done); return; }
    // Your Mahala has its own choices sheet behind its chip; every other page opens the account box
    if (act === 'choices') { if (btn && btn.id === 'chip') { pass = true; try { btn.click(); } finally { pass = false; } } else M().account(); }
  }

  // Ahead of the page's own listeners and the accounts script's: a signed-in chip opens the menu.
  window.addEventListener('click', function (e) {
    var t = e.target;
    if (menu && !menu.hidden && !(t.closest && t.closest('#msh-menu'))) {
      var again = t.closest && t.closest(CHIPS);
      close(false);
      if (again === opener) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if (pass || !info || !info.signedIn || !M()) return;
    var b = t.closest ? t.closest(CHIPS) : null;
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    open(b);
  }, true);
  window.addEventListener('keydown', function (e) {
    if (!menu || menu.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab') return;
    var items = Array.prototype.slice.call(menu.querySelectorAll('.msh-i')), i = items.indexOf(document.activeElement);
    if (e.key === 'Tab') { if ((e.shiftKey && i <= 0) || (!e.shiftKey && i === items.length - 1)) { e.preventDefault(); close(true); } return; }
    e.preventDefault();
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  }, true);
  window.addEventListener('resize', function () { if (menu && !menu.hidden) place(); });
  window.addEventListener('hashchange', function () { close(false); });

  // ------------------------------------------------------------------ the chip
  // Signed in, every chip reads the person's first name and says that it opens a menu. The accounts script puts the
  // picture back whenever a chip's contents change, so only the words are set here.
  var watch = typeof MutationObserver === 'function' ? new MutationObserver(function () { label(); }) : null;
  function label() {
    var on = !!(info && info.signedIn);
    document.documentElement.classList.toggle('msh-on', on);
    document.documentElement.classList.toggle('msh-media', /(content|footage)\.html$/.test(location.pathname));   // these two keep their own way back to Basecamp
    Array.prototype.forEach.call(document.querySelectorAll(CHIPS), function (b) {
      if (watch && !b.dataset.mshWatch) { b.dataset.mshWatch = '1'; watch.observe(b, { childList: true, characterData: true, subtree: true }); }
      if (!on) { if (b.getAttribute('aria-haspopup') === 'menu') { b.removeAttribute('aria-expanded'); b.setAttribute('aria-haspopup', 'dialog'); } return; }
      if (b.getAttribute('aria-haspopup') !== 'menu') { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'msh-menu'); }
      if (b.id === 'chip') return;                       // Your Mahala draws its own name and picture
      var want = first(info.name), has = '';
      Array.prototype.forEach.call(b.childNodes, function (n) { if (n.nodeType === 3) has += n.nodeValue; });
      if (has.trim() === want) return;
      Array.prototype.slice.call(b.childNodes).forEach(function (n) { if (n.nodeType === 3) b.removeChild(n); });
      b.appendChild(document.createTextNode(want));
      b.title = 'Your places on Mahala'; b.hidden = false;
    });
  }
  function refresh() {
    var m = M(); if (!m) return;
    Promise.resolve(m.info()).then(function (w) { info = w || null; css(); label(); if (menu && !menu.hidden) build(); }, function () { });
  }

  // ------------------------------------------------------------------ Mahala on the home screen
  // The site can be kept on a phone like an app: its own picture on the home screen, opening full screen, and the pages
  // already opened still opening when the signal drops (sw.js). Nothing here runs inside another page's frame.
  var APP = 'assets/app/', offer = null;
  function standalone() {
    try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) { return false; }
  }
  function canInstall() { return !EMBED && !standalone(); }
  function head() {
    if (EMBED) return;
    var h = document.head, add = function (tag, key, val, attrs) {
      if (h.querySelector(tag + '[' + key + '="' + val + '"]')) return;
      var el = document.createElement(tag); el.setAttribute(key, val);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); }); h.appendChild(el);
    };
    add('link', 'rel', 'manifest', { href: 'manifest.webmanifest' });
    if (!h.querySelector('link[rel~="icon"]')) add('link', 'rel', 'icon', { type: 'image/png', href: APP + 'favicon-48.png?v=2' });
    add('link', 'rel', 'apple-touch-icon', { href: APP + 'apple-touch-icon.png?v=2' });
    add('meta', 'name', 'mobile-web-app-capable', { content: 'yes' });
    add('meta', 'name', 'apple-mobile-web-app-title', { content: 'Mahala' });
    // The bar above the page takes the page's own ground, so dark pages (the front page, The Seed) stay dark
    if (!h.querySelector('meta[name="theme-color"]')) {
      var bg = '';
      try { bg = getComputedStyle(document.body || document.documentElement).backgroundColor; } catch (e) { }
      add('meta', 'name', 'theme-color', { content: bg && !/rgba?\(0, 0, 0, 0\)|transparent/.test(bg) ? bg : '#F4EFE6' });
    }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      var reg = function () { navigator.serviceWorker.register('sw.js').catch(function () { }); };
      if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
    }
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; });
  window.addEventListener('appinstalled', function () {
    offer = null; var b = document.querySelector('[data-msh-app]'); if (b) b.remove(); closeApp();
  });
  var sheet = null, sheetFrom = null;
  window.addEventListener('keydown', function (e) { if (sheet && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeApp(); } }, true);
  function closeApp() { if (!sheet) return; sheet.remove(); sheet = null; if (sheetFrom && sheetFrom.focus) sheetFrom.focus({ preventScroll: true }); }
  function install(from) {
    if (offer) { var o = offer; offer = null; try { o.prompt(); } catch (e) { how(from); } return; }
    how(from);
  }
  // No install box to call up (iPhone, or a browser that keeps it in its own menu): say where the button is.
  function how(from) {
    css(); closeApp(); sheetFrom = from || null;
    var ua = navigator.userAgent || '', ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/.test(ua), safari = ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
    var steps = ios
      ? '<ol><li>Tap <b>Share</b>, the square with the arrow' + (safari ? ' at the bottom of Safari' : '') + '.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol>'
      : android
        ? '<ol><li>Open your browser\u2019s menu, the three dots at the top.</li><li>Tap <b>Add to Home screen</b>, then <b>Install</b>.</li></ol>'
        : '<p>In Chrome or Edge, look for the install button at the end of the address bar, or open the browser\u2019s menu and choose <b>Install Mahala</b>. On a phone it is in the browser\u2019s menu as <b>Add to Home screen</b>.</p>';
    openSheet('Mahala on your home screen', '<p>One tap to open, full screen, and the pages you have opened still open when the signal drops.</p>' + steps +
      '<button type="button" data-close>Got it</button>');
  }
  function openSheet(title, inner) {
    sheet = document.createElement('div'); sheet.className = 'msh-app'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'msh-app-h');
    sheet.innerHTML = '<div><img src="' + APP + 'icon-192.png?v=2" alt=""><h2 id="msh-app-h">' + esc(title) + '</h2>' + inner + '</div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function (e) { if (e.target === sheet || (e.target.closest && e.target.closest('[data-close]'))) closeApp(); });
    sheet.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var b = Array.prototype.filter.call(sheet.querySelectorAll('button'), function (x) { return !x.disabled; }), i = b.indexOf(document.activeElement);
      e.preventDefault(); if (b.length) b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
    });
    var f = sheet.querySelector('button'); if (f) f.focus({ preventScroll: true });
    return sheet;
  }

  // ------------------------------------------------------------------ phone notifications
  // Basecamp's reminders (the same ones love@ emails, at most one a day) on this phone or computer too. The browser keeps
  // a push address; the member database keeps it for this person (Mahala OS migration 20261220000200_push.sql), and
  // the push function sends (platform/supabase/functions/push). Off in a frame, and until the function is set up.
  var pushOn = null;
  function pushable() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext; }
  function iosTab() { var ua = navigator.userAgent || ''; return (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) && !standalone(); }
  function pushReg() { return navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }); }
  function pushState() {
    if (EMBED || !pushable()) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function (r) { return r ? r.pushManager.getSubscription() : null; })
      .then(function (s) { pushOn = !!s && Notification.permission === 'granted'; return pushOn; }, function () { return null; });
  }
  function pushFn(method, body) {
    var mem = (window.MAHALA_SITE || {}).members || {};
    if (!mem.url || !mem.anonKey) return Promise.reject(new Error('setup'));
    return Promise.resolve(M() && M().token ? M().token() : null).then(function (tok) {
      return fetch(mem.url.replace(/\/$/, '') + '/functions/v1/push', { method: method, headers: { apikey: mem.anonKey, Authorization: 'Bearer ' + (tok || mem.anonKey),
        'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) { var e = new Error(j.error || 'http ' + r.status); e.status = r.status; throw e; } return j; }); });
  }
  function keyBytes(k) { var s = atob(k.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((k.length + 3) % 4)); return Uint8Array.from(s, function (c) { return c.charCodeAt(0); }); }
  function deviceLabel() {
    var ua = navigator.userAgent || '';
    return (/iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Browser') +
      (/Edg\//.test(ua) ? ', Edge' : /Firefox\//.test(ua) ? ', Firefox' : /Chrome\//.test(ua) ? ', Chrome' : /Safari\//.test(ua) ? ', Safari' : '');
  }
  function say(t) { var s = sheet && sheet.querySelector('[role=status]'); if (s) s.textContent = t; }
  function busy(on) { if (sheet) Array.prototype.forEach.call(sheet.querySelectorAll('[data-push]'), function (b) { b.disabled = on; }); }
  function pushWhy(err) {
    if (err && (err.message === 'setup' || err.status === 503)) return 'Phone notifications are not switched on for Mahala yet. They will be soon.';
    if (err && err.status === 401) return 'Sign in again, then try once more.';
    return 'That did not go through. Check your connection and try again.';
  }
  function pushTest() {
    say('Sending\u2026'); busy(true);
    return pushFn('POST', { action: 'test' }).then(function (j) {
      say(j.sent ? 'Sent. It should arrive in a moment.' : 'Nothing was sent: turn notifications off and on again here.');
    }, function (e) { say(pushWhy(e)); }).then(function () { busy(false); });
  }
  function pushOnNow() {
    say('A moment\u2026'); busy(true);
    Promise.resolve(Notification.requestPermission()).then(function (p) {
      if (p !== 'granted') throw Object.assign(new Error('denied'), { denied: true });
      return Promise.all([pushReg(), pushFn('GET')]);
    }).then(function (x) {
      var reg = x[0], key = x[1].publicKey;
      return reg.pushManager.getSubscription().then(function (old) {
        return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
      });
    }).then(function (sub) {
      var j = sub.toJSON();
      return M().rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_label: deviceLabel() });
    }).then(function () {
      pushOn = true; notifications(sheetFrom, 'Notifications are on. A test is on its way.');
      return pushTest();
    }, function (e) {
      busy(false);
      say(e && e.denied ? 'Your browser said no. To change that, allow notifications for wearemahala.com in its settings.' : pushWhy(e));
    });
  }
  function pushOffNow() {
    say('A moment\u2026'); busy(true);
    navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      return Promise.resolve(M().rpc('push_unsubscribe', { p_endpoint: sub.endpoint })).catch(function () { }).then(function () { return sub.unsubscribe(); });
    }).then(function () { pushOn = false; notifications(sheetFrom, 'Off on this device.'); }, function (e) { busy(false); say(pushWhy(e)); });
  }
  function notifications(from, msg) {
    css(); closeApp(); sheetFrom = from || null;
    var T = 'Phone notifications', status = '<p role="status" aria-live="polite">' + esc(msg || '') + '</p>';
    if (!pushable()) {
      if (iosTab()) openSheet(T, '<p>On iPhone, notifications come once Mahala is on your home screen. Add it there, open Mahala from the home screen, then turn them on.</p>' +
        '<button type="button" data-ios>How to add it</button><button type="button" class="msh-2" data-close>Not now</button>');
      else openSheet(T, '<p>This browser cannot show notifications from Mahala. Chrome, Edge, Firefox or Samsung Internet can.</p><button type="button" data-close>Got it</button>');
      var b = sheet.querySelector('[data-ios]'); if (b) b.addEventListener('click', function () { how(from); });
      return;
    }
    if (Notification.permission === 'denied') {
      openSheet(T, '<p>Notifications are blocked for wearemahala.com in this browser. Allow them in the browser\u2019s site settings, then come back here.</p><button type="button" data-close>Got it</button>');
      return;
    }
    var on = pushOn === true;
    openSheet(T, '<p>Your Basecamp reminders on this ' + (/Android|iPhone|iPad/.test(navigator.userAgent || '') ? 'phone' : 'device') +
      ', the same ones as the emails: Mondays, two days before an essential date, and the day after a date. At most one a day.</p>' +
      '<p><b>' + (on ? 'On for this device.' : 'Off for this device.') + '</b></p>' +
      (on ? '<button type="button" data-push="test">Send a test</button><button type="button" class="msh-2" data-push="off">Turn off</button>'
          : '<button type="button" data-push="on">Turn on</button><button type="button" class="msh-2" data-close>Not now</button>') + status);
    sheet.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-push]'); if (!b || b.disabled) return;
      var k = b.getAttribute('data-push');
      if (k === 'on') pushOnNow(); else if (k === 'off') pushOffNow(); else pushTest();
    });
  }

  // ------------------------------------------------------------------ the foot of the public pages
  function foot() {
    if (EMBED || !/^(seed|camp|tribe)\.html$/.test(HERE) || document.getElementById('msh-foot')) return;
    css();
    var S = window.MAHALA_SITE || {}, n = document.createElement('nav');
    n.id = 'msh-foot'; n.className = 'msh-foot'; n.setAttribute('aria-label', 'The rest of Mahala');
    var doors = [['./', 'Mahala', 'index.html'], ['seed.html', 'The Seed', 'seed.html'], ['camp.html', 'The camp', 'camp.html'], ['tribe.html', 'The tribe', 'tribe.html'], ['tribe.html#join', 'Subscribe', '']];
    n.innerHTML = doors.map(function (d) { return '<a href="' + d[0] + '"' + (d[2] === HERE ? ' aria-current="page"' : '') + '>' + d[1] + '</a>'; }).join('') +
      (S.donateUrl ? '<a href="' + esc(S.donateUrl) + '" target="_blank" rel="noopener">Donate</a>' : '') +
      (canInstall() ? '<button type="button" data-msh-app>Install Mahala</button>' : '');
    (document.querySelector('main') || document.querySelector('.page') || document.body).appendChild(n);
    var ib = n.querySelector('[data-msh-app]'); if (ib) ib.addEventListener('click', function () { install(ib); });
  }

  function start() {
    head(); foot(); pushState();
    var m = M(); if (!m) return;
    refresh();
    if (m.onChange) m.onChange(refresh);
    if (m.ready && m.ready.then) m.ready.then(refresh, function () { });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
