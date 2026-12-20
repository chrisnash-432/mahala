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
    '.msh-app button:focus-visible{outline:2px solid #2A221C;outline-offset:3px}';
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
      { h: '', items: [{ t: 'Your choices', s: 'Your account', act: 'choices' }, { t: 'Sign out', act: 'out' }] },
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
    if (!h.querySelector('link[rel~="icon"]')) add('link', 'rel', 'icon', { type: 'image/png', href: APP + 'favicon-48.png' });
    add('link', 'rel', 'apple-touch-icon', { href: APP + 'apple-touch-icon.png' });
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
    sheet = document.createElement('div'); sheet.className = 'msh-app'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'msh-app-h');
    sheet.innerHTML = '<div><img src="' + APP + 'icon-192.png" alt=""><h2 id="msh-app-h">Mahala on your home screen</h2>' +
      '<p>One tap to open, full screen, and the pages you have opened still open when the signal drops.</p>' + steps +
      '<button type="button">Got it</button></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function (e) { if (e.target === sheet || (e.target.closest && e.target.closest('button'))) closeApp(); });
    sheet.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Escape') closeApp(); } });
    sheet.querySelector('button').focus({ preventScroll: true });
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
    head(); foot();
    var m = M(); if (!m) return;
    refresh();
    if (m.onChange) m.onChange(refresh);
    if (m.ready && m.ready.then) m.ready.then(refresh, function () { });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
