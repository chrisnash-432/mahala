// Write an invitation: a camp lead (or the core team) writes a letter for someone they nominate, in the member space
// (Mik's review, 17 Dec 2026; Chris, 18 Dec; Mahala OS T-339).
//
// The letter is the same letter the stewards' builder makes (Mahala OS operations/2027/invitations/build_letters.py):
// the envelope, the wax seal, the nominator's words, what they see in them, and the card. This page builds it, seals it
// here in the browser (AES-256-GCM, a key of its own) and hands only the ciphertext to the camp's applications backend,
// which keeps it for wearemahala.com/letter/o/. The key travels only in the link's #k=. Then the writer chooses how it
// goes: from the camp inbox (love@, the writer in Cc), as an email they send themselves, or on WhatsApp. Every letter
// gets a row on the Invitations tab, so the nominee shows up under the writer in "The people you nominated".
//
// Nothing here holds people data: what the writer types stays in this page until it is sealed.
(function () {
  'use strict';
  var SITE = window.MAHALA_SITE || {};
  var HOME = 'https://wearemahala.com/';
  var OPEN = HOME + 'letter/o/';
  // the letter's two other endings (front end audit, move 4): a word for the writer, or not this season
  function answer(L, a) { return HOME + 'letter/a/?' + new URLSearchParams({ r: L.ref, a: a, by: L.by }).toString(); }

  // Words and cards as in build_letters.py (Meredith chose the nearest cards for the four archetypes, 27 Oct 2026)
  var ARCH = {
    Lover: 'You love the world into being: people, music, a shared meal, a moment in the dust. Where you go, hearts open a little wider.',
    Sovereign: 'You hold the centre steady, so everyone else can find their place in the circle. People feel safe to grow where you stand.',
    Magician: 'You turn the ordinary into wonder, and you know how the hidden parts fit together. Around you, things start to happen that nobody planned.',
    Warrior: 'You show up, you hold the line, and you guard what is sacred, with courage and with heart.'
  };
  var ELEM = {
    Fire: 'Fire is your element: the spark that warms the circle and lights the way after dark.',
    Earth: 'Earth is your element: rooted and steady, the ground others build on.',
    Air: 'Air is your element: breath, voice and ideas, moving freely between people.',
    Water: 'Water is your element: flow and feeling, the current that carries a group into one rhythm.'
  };
  var CARD = {
    Lover: ['muse', 'The Muse card: a muse with flowing rainbow hair releasing a burst of golden light, flowers and stars swirling round her'],
    Sovereign: ['conductor', 'The Conductor card: a conductor with arms raised before a blazing sun, ribbons of music swirling round'],
    Magician: ['magician', 'The Magician card: a grinning magician in a wide brimmed hat, a top hat and cards on the table before him, a rubber duck appearing'],
    Warrior: ['guardian', 'The Guardian card: a winged guardian in golden armour holding a staff, a halo of light behind']
  };
  var SIGNS = ['Hands ready to build', 'Heart ready to crack open', 'Glimmer in the eye', 'Cosmic laugh in the belly',
    'Raises the vibration', 'Lives the SACRED agreements', 'All in, build to strike', 'Everyone\u2019s new favourite person'];
  var TAIL = 'Not your horoscope: a way we have of seeing each other, and we feel this force is very strong in you.';
  var EMBLEM = 'M0 -21C.6 -17.4 1.8 -14.8 4.2 -12.4C10 -6.6 9.4 -1.8 9.4 7.6H-9.4C-9.4 -1.8 -10 -6.6 -4.2 -12.4C-1.8 -14.8 -.6 -17.4 0 -21Z'
    + 'M-4.6 7.6V.5C-4.6 -3 -2.4 -5.2 0 -7.4C2.4 -5.2 4.6 -3 4.6 .5V7.6Z'
    + 'M-11.2 5.5C-16.6 2.4 -17.6 -4.6 -15 -9.4C-12.4 -5.4 -10.6 -.6 -11.2 5.5Z M11.2 5.5C16.6 2.4 17.6 -4.6 15 -9.4C12.4 -5.4 10.6 -.6 11.2 5.5Z'
    + 'M-13.6 8.6C-21.5 7.6 -26.8 1.4 -27.4 -4.6C-21.4 -2 -16.6 2.6 -13.6 8.6Z M13.6 8.6C21.5 7.6 26.8 1.4 27.4 -4.6C21.4 -2 16.6 2.6 13.6 8.6Z'
    + 'M-1.5 10.6C-9 9.6 -21 11.4 -30.5 6.2C-23 14.8 -9.6 14.6 -1.5 12.8Z M1.5 10.6C9 9.6 21 11.4 30.5 6.2C23 14.8 9.6 14.6 1.5 12.8Z';
  var SEED = 'For AfrikaBurn 2027 we are raising The Seed. The Seed is an architectural exploration in sacred geometry, synergising sound, light, and space. Temples are raised by people like you, and we would love you to help raise this one.';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function paras(t) { return String(t || '').split(/\n\s*\n/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(String); }
  function newRef() { var a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = new Uint8Array(12); crypto.getRandomValues(r); return Array.prototype.map.call(r, function (n) { return a[n % 36]; }).join(''); }
  function b64u(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

  // ---------------------------------------------------------------- the letter, as build_letters.py's page()
  function cta(L) { return HOME + 'camp.html?' + new URLSearchParams({ ref: L.ref, by: L.by }).toString() + '#apply'; }   // straight to their own door on the camp page
  function letterHtml(L) {
    var mine = paras(L.words), seen = L.signs.length ? '\n    <p class="label">What ' + esc(L.by) + ' sees in you</p>\n    <ul class="signs">' + L.signs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '';
    var card = '';
    if (L.arch && CARD[L.arch]) {
      var t = 'The ' + L.arch + (L.elem ? ', with ' + L.elem : ''), b = [ARCH[L.arch], ELEM[L.elem] || '', TAIL].filter(String).join(' ');
      card = '\n    <p class="label">How we see you</p>\n    <div class="arch-in">\n      <img class="arch-card" src="../assets/cards/' + CARD[L.arch][0] + '.jpg" width="360" height="487" alt="' + esc(CARD[L.arch][1]) + '" loading="lazy" decoding="async">\n      <div>\n        <p class="arch-type">' + esc(t) + '</p>\n        <p>' + esc(b) + '</p>\n      </div>\n    </div>';
    }
    var middle = '    <p>' + esc(L.by) + ' put your name forward for Mahala\u2019s camp at AfrikaBurn 2027, and asked us to pass on these words to you.</p>\n'
      + mine.map(function (p, i) { return '    <p class="their">' + (i === 0 ? '\u201c' : '') + esc(p) + (i === mine.length - 1 ? '\u201d' : '') + '</p>'; }).join('\n')
      + '\n    <p>' + esc(SEED) + '</p>' + seen + card;
    var first = esc(L.dear);
    return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
      + '<meta name="robots" content="noindex,nofollow">\n<meta name="referrer" content="no-referrer">\n<meta name="theme-color" content="#15110e">\n'
      + '<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">\n<title>A letter for ' + first + ' \u00b7 Mahala</title>\n'
      + '<meta name="description" content="A sealed letter from Mahala, for ' + first + '.">\n'
      + '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
      + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400;1,500&family=Jost:wght@300;400;500&family=Marcellus&family=Pinyon+Script&display=swap">\n'
      + '<link rel="stylesheet" href="../assets/invite.css">\n<style>html{background:#15110e}html.ld body{visibility:hidden}.letter-paper .their{font-style:italic}.letter-foot .answers{font:400 14px/1.5 Jost,system-ui,sans-serif;letter-spacing:.04em;margin-top:2px}.letter-foot .answers a{color:inherit;text-underline-offset:4px}</style>\n'
      + '<script>document.documentElement.classList.add("ld");setTimeout(function(){document.documentElement.classList.remove("ld")},4000)<\/script>\n</head>\n'
      + '<body data-to="' + first + '" data-key="' + L.ref + '">\n'
      + '<div class="scene" id="scene"><picture><source media="(max-aspect-ratio: 3/4)" srcset="../assets/dawn-tall.jpg"><img src="../assets/dawn-wide.jpg" alt="" decoding="async"></picture></div>\n'
      + '<div class="grain" aria-hidden="true"></div>\n'
      + '<header class="intro" id="intro" aria-hidden="true">\n  <p class="mark">MAHALA</p>\n  <p class="for">A letter has come for you, ' + first + '.</p>\n</header>\n'
      + '<div class="env-stage" id="envStage" hidden>\n  <span class="env" id="envBig" aria-hidden="true"></span>\n  <button class="seal-btn" type="button" id="sealBtn">Break the seal</button>\n</div>\n'
      + '<main class="sheet" id="sheet">\n  <article class="paper letter-paper" id="letterPaper" tabindex="-1" aria-labelledby="letterH">\n'
      + '    <svg class="crest" viewBox="-32 -24 64 40" aria-hidden="true"><path d="' + EMBLEM + '" fill-rule="evenodd"/></svg>\n'
      + '    <h1 class="vh" id="letterH">A letter from Mahala, for ' + first + '</h1>\n    <p class="dear">Dear ' + first + ',</p>\n'
      + middle + '\n    <p class="seed">You are a seed of hope.</p>\n    <p class="sign-off">With love,</p>\n    <p class="signature">Mahala</p>\n'
      + '    <footer class="letter-foot">\n      <p>Your invitation to the camp, and everything about The Seed, is waiting for you here.</p>\n'
      + '      <a class="primary" href="' + esc(cta(L)) + '">Answer the call <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M0 5H15M11 1L15 5L11 9"/></svg></a>\n'
      // the letter answers back (front end audit, move 4): two quiet endings beside the call, each one tap, no account
      + '      <p class="answers"><a href="' + esc(answer(L, 'word')) + '">Send ' + esc(L.by) + ' a word</a><span aria-hidden="true"> \u00b7 </span><a href="' + esc(answer(L, 'no')) + '">Not this season</a></p>\n'
      + '    </footer>\n  </article>\n</main>\n<noscript><p>Your letter needs JavaScript to open.</p></noscript>\n'
      + '<script>document.documentElement.classList.remove("ld")<\/script>\n<script src="../assets/invite.js"><\/script>\n</body>\n</html>\n';
  }

  // ---------------------------------------------------------------- sealing, as seal_letters.py (iv + ciphertext, base64url)
  function seal(L) {
    var key = new Uint8Array(32), iv = new Uint8Array(12); crypto.getRandomValues(key); crypto.getRandomValues(iv);
    return crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']).then(function (k) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(letterHtml(L)));
    }).then(function (ct) {
      var all = new Uint8Array(12 + ct.byteLength); all.set(iv, 0); all.set(new Uint8Array(ct), 12);
      return { ct: b64u(all), link: OPEN + '?r=' + L.ref + '#k=' + b64u(key) };
    });
  }

  // ---------------------------------------------------------------- the messages that carry it
  function emailText(L, link) {
    return { subject: L.dear + ', a letter has come for you from Mahala',
      text: 'Dear ' + L.dear + ',\n\nI told Mahala a few things about you that I could not keep to myself, so they have made you something: a letter, sealed, just for you.\n\n'
        + 'If you can, make a cup of tea, light a candle, and give it a few unhurried minutes. Let yourself be carried into a story that is still being written, one that begins in the desert in 2027. And if this is a busy moment, open it wherever you are. It will meet you there.\n\n'
        + 'Break the seal: ' + link + '\n\nWhen you reach the end, answer the call and confirm your spot. Places are limited to 50. And if this is not your season, "not this time" is a perfectly good answer.\n\n'
        + 'With love,\n' + L.by };
  }
  function whatsappText(L, link) {
    return '\u2728 *A letter has come for you, ' + L.dear + '* \u2728\n\n'
      + 'I put your name forward for Mahala\u2019s camp at AfrikaBurn 2027, where we are raising The Seed, and Mahala has written you a letter.\n\n'
      + 'Find a quiet moment, make a cup of tea, and break the seal:\n\ud83c\udf31 ' + link + '\n\n'
      + 'Places are limited to 50. And if this is not your season, _not this time_ is a perfectly good answer.\n\nWith love,\n' + L.by;
  }
  function copy(text, html) {
    if (html && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      return navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]).catch(function () { return copy(text); });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).catch(function () { return fallback(text); });
    return fallback(text);
    function fallback(t) { return new Promise(function (ok, no) { try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var r = document.execCommand('copy'); ta.remove(); r ? ok() : no(); } catch (e) { no(e); } }); }
  }
  function mailHtml(text, link) {
    return text.split('\n\n').map(function (p) {
      if (p.indexOf('Break the seal: ') === 0) return '<p><a href="' + esc(link) + '" style="color:#8a4b1f;font-weight:bold">Break the seal</a></p>';
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  // ---------------------------------------------------------------- the writer
  var D = null, L = null, step = 1, sealed = null, busy = false;
  var pending = null;   // the sealed letter of an attempt whose answer never came back: a retry sends the very same one
  // The letter changed after it was sealed or tried: it is a new letter, with a new reference and a new link. The
  // earlier link, if it was shared, still opens the earlier words (front end audit, 18 Dec 2026).
  function unseal() { if (sealed || pending) L.ref = ''; sealed = null; pending = null; }
  var WHY = { signin: 'Your sign-in could not be checked. Sign in again, then try once more.', email: 'That email address does not look right.',
    quota: 'That is a lot of letters for one day. The rest can go tomorrow.', again: 'This letter has already gone out. You will find it under The people you nominated.',
    mail: 'The camp inbox could not send to that address just now. Check the address and try again, or share the letter yourself with the buttons below.', incomplete: 'Something is missing: their name and your words.' };

  function css() {
    if (document.getElementById('lwCss')) return;
    var s = document.createElement('style'); s.id = 'lwCss';
    s.textContent = '.lw label.lf{display:block;margin:14px 0 6px;font-size:14px;color:var(--ink-2)}.lw input[type=text],.lw input[type=email],.lw textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;border:1px solid var(--rule-2);border-radius:14px;padding:11px 13px;background:var(--sheet);color:var(--ink)}'
      + '.lw textarea{min-height:150px;resize:vertical;line-height:1.45}.lw .hint{font-size:13px;color:var(--ink-3);margin:6px 0 0}.lw .pills{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}'
      + '.lw .pill{border:1px solid var(--rule-2);background:var(--sheet);border-radius:999px;padding:8px 13px;font:inherit;font-size:14px;cursor:pointer;min-height:40px}.lw .pill[aria-pressed=true]{background:var(--ink);color:var(--warm);border-color:var(--ink)}'
      + '.lw .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:8px 0}.lw .cards button{border:2px solid transparent;border-radius:12px;padding:4px;background:none;cursor:pointer;font:inherit;font-size:12.5px;color:var(--ink-2)}.lw .cards img{width:100%;border-radius:8px;display:block;margin-bottom:4px}.lw .cards button[aria-pressed=true]{border-color:var(--magenta)}'
      + '.lw .prev{width:100%;height:min(62vh,640px);border:0;border-radius:14px;background:#15110e;display:block}.lw .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.lw .err{color:var(--magenta-ink);min-height:1.2em;margin:10px 0 0;font-size:14px}'
      + '.lw .lwways{display:grid;gap:12px;margin-top:10px}.lw .lwway{border:1px solid var(--rule);border-radius:18px;padding:14px 16px;background:var(--sheet)}.lw .lwway h3{margin:0 0 4px;font:400 19px/1.2 var(--name);letter-spacing:.04em}.lw .lwway p{margin:0 0 10px;font-size:14px;color:var(--ink-2)}'
      + '.lw .stepn{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-3);margin:0 0 4px}.lw .done{font-size:15px;color:var(--ok);margin:10px 0 0}.lw .done:empty{display:none}.lw .done.big{border:2px solid var(--ok);border-radius:16px;padding:12px 14px;margin:8px 0 12px;background:var(--sheet);font-size:16px;line-height:1.4}.lw .done.big b{display:block;font:400 20px/1.2 var(--name);letter-spacing:.04em;margin-bottom:4px}';
    document.head.appendChild(s);
  }
  function dialog() {
    if (D) return D;
    css();
    D = document.createElement('dialog'); D.className = 'sheet lw'; D.setAttribute('aria-labelledby', 'lwH');
    D.innerHTML = '<div class="sheetin"><div class="sheethead"><h2 id="lwH">Write an invitation</h2><button type="button" class="x" data-lw="close">Close</button></div><div id="lwBody"></div></div>';
    document.body.appendChild(D);
    D.addEventListener('click', onClick); D.addEventListener('input', onInput);
    D.addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });
    return D;
  }
  function draw() {
    var b = D.querySelector('#lwBody'), h = '';
    if (step === 1) {
      h = '<p class="stepn">Step 1 of 3 \u00b7 Who and your words</p>'
        + '<label class="lf" for="lwDear">The name they go by</label><input type="text" id="lwDear" maxlength="40" autocomplete="off" value="' + esc(L.dear) + '">'
        + '<label class="lf" for="lwName">Their full name <small>(for the camp\u2019s records)</small></label><input type="text" id="lwName" maxlength="80" autocomplete="off" value="' + esc(L.name) + '">'
        + '<label class="lf" for="lwEmail">Their email <small>(needed if the camp inbox sends it)</small></label><input type="email" id="lwEmail" maxlength="120" autocomplete="off" value="' + esc(L.email) + '">'
        + '<label class="lf" for="lwBy">Your name, as they know you <small>(it opens the email: “' + esc(L.dear || 'Sam') + ', ' + esc(L.by || 'you') + ' asked us to write to you”)</small></label><input type="text" id="lwBy" maxlength="60" autocomplete="off" value="' + esc(L.by) + '">'
        + '<label class="lf" for="lwWords">Your words to them</label><textarea id="lwWords" maxlength="1800">' + esc(L.words) + '</textarea>'
        + '<p class="hint">How you know them, what you see in them, and why they belong at Mahala. Speak to them directly. A blank line starts a new paragraph.</p>'
        + '<p class="lf">What you see in them <small>(as many as fit)</small></p><div class="pills">' + SIGNS.map(function (s) { return '<button type="button" class="pill" data-sign="' + esc(s) + '" aria-pressed="' + (L.signs.indexOf(s) >= 0) + '">' + esc(s) + '</button>'; }).join('') + '</div>'
        + '<p class="lf">The card we draw for them <small>(optional)</small></p><div class="cards">' + Object.keys(CARD).map(function (a) { return '<button type="button" data-arch="' + a + '" aria-pressed="' + (L.arch === a) + '"><img src="letter/assets/cards/' + CARD[a][0] + '.jpg" alt="" loading="lazy">The ' + a + '</button>'; }).join('') + '</div>'
        + (L.arch ? '<p class="lf">Their element</p><div class="pills">' + Object.keys(ELEM).map(function (e) { return '<button type="button" class="pill" data-elem="' + e + '" aria-pressed="' + (L.elem === e) + '">' + e + '</button>'; }).join('') + '</div>' : '')
        + '<p class="err" id="lwErr" role="alert"></p><div class="acts"><button type="button" class="btn" data-lw="read">Read the letter</button></div>';
    } else if (step === 2) {
      h = '<p class="stepn">Step 2 of 3 \u00b7 Read it as ' + esc(L.dear) + ' will</p>'
        + '<iframe class="prev" title="The letter, as ' + esc(L.dear) + ' will open it" sandbox="allow-scripts allow-same-origin" allow="fullscreen \'none\'" id="lwPrev"></iframe>'
        + '<p class="hint">Break the seal to read it. The button at the end takes them to the camp, with your name as the one who called them in.</p>'
        + '<div class="acts"><button type="button" class="btn" data-lw="ways">It is ready</button><button type="button" class="btn ghost" data-lw="back">Change something</button></div>';
    } else {
      var hasMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(L.email);
      var emailed = sealed && sealed.emailed;
      h = '<p class="stepn">Step 3 of 3 \u00b7 How it reaches ' + esc(L.dear) + '</p>'
        + '<p class="done big" id="lwDone" aria-live="polite" tabindex="-1"></p>'
        + '<div class="lwways"><div class="lwway"><h3>By email</h3><p>The camp inbox sends it as Mahala, with you in Cc, so their reply reaches you both.' + (hasMail ? '' : ' Add their email in step 1 to use this.') + '</p>'
        + '<div class="acts" style="margin-top:0"><button type="button" class="btn small" data-lw="send"' + (hasMail && !emailed ? '' : ' disabled') + '>' + (emailed ? 'Sent from love@wearemahala.com \u2713' : 'Send it from love@wearemahala.com') + '</button><button type="button" class="btn small ghost" data-lw="copymail">Copy the email to send yourself</button></div></div>'
        + '<div class="lwway"><h3>On WhatsApp</h3><p>A short message in your voice, with the sealed letter\u2019s link.</p>'
        + '<div class="acts" style="margin-top:0"><button type="button" class="btn small" data-lw="wa">Open WhatsApp</button><button type="button" class="btn small ghost" data-lw="copywa">Copy the message</button></div></div></div>'
        + '<p class="err" id="lwErr" role="alert"></p>'
        + '<div class="acts"><button type="button" class="btn ghost" data-lw="back">Back to the letter</button></div>';
    }
    b.innerHTML = h;
    if (step === 2) { var f = D.querySelector('#lwPrev'); f.srcdoc = letterHtml(L).replace('<head>', '<head>\n<base href="' + new URL('letter/o/', location.href).href + '">'); }
    var head = D.querySelector('.sheetin'); if (head) head.scrollTop = 0;
  }
  function err(t) { var e = D.querySelector('#lwErr'); if (!e) return; e.textContent = t || ''; if (t) try { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { } }
  function done(t, head) {
    var e = D.querySelector('#lwDone'); if (!e) return;
    e.innerHTML = t ? (head ? '<b>' + esc(head) + '</b>' : '') + esc(t) : '';
    if (t && head) { try { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); e.focus({ preventScroll: true }); } catch (x) { } }
  }
  function onInput(e) {
    var id = e.target.id, was = [L.dear, L.name, L.email, L.by, L.words].join('\u0001');
    if (id === 'lwDear') L.dear = e.target.value.trim(); else if (id === 'lwName') L.name = e.target.value.trim();
    else if (id === 'lwEmail') L.email = e.target.value.trim(); else if (id === 'lwBy') L.by = e.target.value.trim(); else if (id === 'lwWords') L.words = e.target.value;
    if ([L.dear, L.name, L.email, L.by, L.words].join('\u0001') !== was) unseal();   // only a real change makes it a new letter
  }
  // Seal and register once; every way of sending after that uses the same link.
  function register(mode, format) {
    if (sealed && sealed.registered && mode !== 'send') return Promise.resolve(sealed);
    if (sealed && sealed.emailed) return Promise.reject({ error: 'again' });
    var M = window.MahalaMembers;
    if (!M || !M.token) return Promise.reject({ error: 'signin' });
    function M_token() { return M.token().then(function (t) { if (!t) throw { error: 'signin' }; return t; }); }
    // shared first (WhatsApp or a copy), now the camp inbox sends the same letter: ask the backend to email it
    if (sealed && sealed.registered) return M_token().then(function (tok) {
      return fetch(SITE.sheet, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ type: 'invite', token: tok, mode: 'send', format: format, ref: L.ref, ct: sealed.ct, link: sealed.link, dear: L.dear, name: L.name || L.dear, email: L.email, by: L.by }) })
        .then(function (res) { return res.json(); }).then(function (out) {
          if (!out || !out.ok) throw { error: (out && out.error) || 'lost' };
          sealed.emailed = !!out.sent; sealed.cc = out.cc || sealed.cc; return sealed;
        });
    });
    L.ref = L.ref || newRef();
    var sealing = pending ? Promise.resolve(pending) : seal(L).then(function (s) { pending = s; return s; });
    return Promise.all([sealing, M.token()]).then(function (r) {
      var s = r[0];
      if (!r[1]) throw { error: 'signin' };
      return fetch(SITE.sheet, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ type: 'invite', token: r[1], mode: mode, format: format, ref: L.ref, ct: s.ct, link: s.link, dear: L.dear, name: L.name || L.dear, email: L.email, by: L.by }) })
        .then(function (res) { return res.json(); }).then(function (out) {
          if (!out || !out.ok) throw { error: (out && out.error) || 'lost' };
          pending = null;
          sealed = { link: s.link, ct: s.ct, registered: true, sent: !!out.sent, emailed: mode === 'send' && !!out.sent, cc: out.cc || '' };
          if (L.onDone) try { L.onDone(); } catch (e) { }
          return sealed;
        });
    });
  }
  function act(mode, format, then) {
    if (busy) return; busy = true; err(''); done('Sealing your letter\u2026');
    register(mode, format).then(function (s) { busy = false; then(s); }, function (x) {
      busy = false; done(''); err(WHY[(x && x.error) || ''] || 'The letter could not be sealed just now. Check your connection and try again.');
    });
  }
  function onClick(e) {
    var t = e.target.closest('button'); if (!t || t.disabled) return;
    var k = t.dataset.lw;
    if (t.dataset.sign) { var i = L.signs.indexOf(t.dataset.sign); if (i >= 0) L.signs.splice(i, 1); else L.signs.push(t.dataset.sign); t.setAttribute('aria-pressed', String(i < 0)); unseal(); return; }
    if (t.dataset.arch) { L.arch = L.arch === t.dataset.arch ? '' : t.dataset.arch; if (!L.arch) L.elem = ''; unseal(); keep(); draw(); return; }
    if (t.dataset.elem) { L.elem = L.elem === t.dataset.elem ? '' : t.dataset.elem; unseal(); keep(); draw(); return; }
    if (k === 'close') { if (!busy) D.close(); return; }
    if (k === 'read') {
      keep();
      if (!L.dear) { err('Add the name they go by.'); D.querySelector('#lwDear').focus(); return; }
      if (!L.by) { err('Add your name, as they know you.'); D.querySelector('#lwBy').focus(); return; }
      if (paras(L.words).join(' ').length < 40) { err('Write them a few lines in your own words first.'); D.querySelector('#lwWords').focus(); return; }
      if (L.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(L.email)) { err(WHY.email); D.querySelector('#lwEmail').focus(); return; }
      step = 2; draw(); return;
    }
    if (k === 'back') { step = step === 3 ? 2 : 1; draw(); return; }
    if (k === 'ways') { step = 3; draw(); return; }
    if (k === 'send') act('send', 'email', function (s) {
      t.disabled = true; t.textContent = 'Sent from love@wearemahala.com \u2713';
      done('Mahala emailed ' + L.dear + ' at ' + L.email + ' from love@wearemahala.com' + (s.cc ? ', with a copy to you at ' + s.cc : ', with you in Cc') + '. Their reply reaches you both. ' + L.dear + ' now shows in The people you nominated.', 'Sent \u2713');
    });
    if (k === 'copymail') act('share', 'email', function (s) { var m = emailText(L, s.link); copy('Subject: ' + m.subject + '\n\n' + m.text, mailHtml(m.text, s.link)).then(function () { done('Paste it into a new email to ' + L.dear + '; the subject line is at the top.', 'Copied \u2713'); }, function () { done('Copy this link into your email: ' + s.link); }); });
    if (k === 'copywa') act('share', 'whatsapp', function (s) { copy(whatsappText(L, s.link)).then(function () { done('Paste it into your chat with ' + L.dear + '.', 'Copied \u2713'); }, function () { done('Copy this link into your message: ' + s.link); }); });
    if (k === 'wa') {
      var go = function (s) { return 'https://wa.me/?text=' + encodeURIComponent(whatsappText(L, s.link)); };
      if (sealed && sealed.registered) { window.open(go(sealed), '_blank', 'noopener'); done('WhatsApp is open with your message. Choose ' + L.dear + ' and send.'); return; }
      // the first time, the letter is sealed first; then one more tap opens WhatsApp (a browser only opens a window on a tap)
      act('share', 'whatsapp', function (s) { var d = D.querySelector('#lwDone'); if (d) d.innerHTML = 'Your letter is sealed. <a class="btn small" href="' + esc(go(s)) + '" target="_blank" rel="noopener">Open WhatsApp now</a>'; });
    }
  }
  function keep() {
    ['lwDear', 'lwName', 'lwEmail', 'lwBy', 'lwWords'].forEach(function (id) { var el = D.querySelector('#' + id); if (el) onInput({ target: el }); });
  }

  window.MahalaLetters = {
    // open the writer: { by: the writer's first name, dear: a name to start from, onDone: called once a letter is out }
    open: function (o) {
      o = o || {};
      dialog();
      L = { dear: (o.dear || '').trim(), name: '', email: '', words: '', signs: [], arch: '', elem: '', by: o.by || '', ref: '', onDone: o.onDone };
      sealed = null; pending = null; step = 1; busy = false; draw();
      if (D.showModal) D.showModal(); else D.setAttribute('open', '');
      var f = D.querySelector(L.dear ? '#lwName' : '#lwDear'); if (f) f.focus();
    },
    _letter: letterHtml
  };
})();
