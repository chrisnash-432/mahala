// The events calendar, kept on the website: camp leads and the core team add and change Mahala's events in the member
// space, and the site writes the leads' "Mahala events calendar" sheet for them (Chris, 18 Dec 2026). The sheet stays
// the record, and the hourly events sync still builds the public calendar (tribe page, Your Mahala) from its public rows.
//
// Every call goes to the camp's applications backend (site.js `sheet`), type "events", with the person's sign-in to the
// member database; the backend checks it there and answers only the core team and camp leads. Internal columns (the
// internal title and place, the lead, notes) come to those people only, never into any page that is public.
(function () {
  'use strict';
  var SITE = window.MAHALA_SITE || {};
  var KINDS = [['gathering', 'Gathering'], ['talk', 'Online talk'], ['build', 'Build day'], ['burn', 'The burn'], ['scouting', 'Scouting'],
    ['meeting', 'Leads meeting'], ['letter', 'Campaign letter'], ['deadline', 'Deadline'], ['comms', 'Comms'], ['pause', 'Pause']];
  var STATUS = [['proposed', 'Proposed'], ['sounding', 'Sounding out'], ['agreed', 'Agreed'], ['fixed', 'Fixed'], ['cancelled', 'Cancelled']];
  // the checklist for each kind of event, as the backend's EV_CHECKS (the events assistant reminds the lead of what is open)
  var CHECKS = {
    gathering: [['venue', 'Venue confirmed'], ['tickets', 'Tickets or RSVP live'], ['post', 'Posted on socials'], ['crew', 'Crew briefed'], ['gear', 'Gear and sound packed']],
    talk: [['guest', 'Guest confirmed'], ['link', 'Join link set'], ['post', 'Posted on socials'], ['questions', 'Questions gathered']],
    build: [['site', 'Site confirmed'], ['tools', 'Tools and materials ready'], ['crew', 'Crew briefed'], ['food', 'Food sorted'], ['filmed', 'Filmed, with everyone\'s yes'], ['post', 'Posted on socials']],
    scouting: [['route', 'Route and timing set'], ['transport', 'Transport sorted'], ['crew', 'Crew briefed']],
    meeting: [['agenda', 'Agenda shared'], ['link', 'Join link set']],
    burn: [['crew', 'Crew briefed'], ['gear', 'Gear packed'], ['transport', 'Transport sorted']],
    letter: [['pack', 'Fortnight pack drafted'], ['approved', 'Pack approved'], ['scheduled', 'Letter scheduled'], ['posts', 'Posts scheduled'],
      ['whatsapp', 'WhatsApp community message sent'], ['backabuddy', 'BackaBuddy update posted'], ['film', 'YouTube film up (or none this time)']]
  };
  var ERR = {
    signin: 'Your sign-in has run out, or this is for camp leads and the core team only. Sign in again and try once more.',
    date: 'Pick the day it happens.', end: 'The last day has to be on or after the first.', title: 'Give it a name (the internal title).',
    time: 'Time is a clock time like 19:00, or morning, afternoon or evening.', kind: 'Choose what kind of event it is.',
    status: 'Choose a status.', tickets: 'The tickets or join link has to start with https://', gone: 'That event is no longer in the calendar. Refresh the list.',
    leademail: 'The lead\u2019s email does not look right.', crewemails: 'One of the crew emails does not look right. Separate them with commas.',
    quota: 'That is a lot of changes for one day. Try again tomorrow, or ask a steward.', network: 'The calendar could not be reached. Check your connection and try again.'
  };
  var S = { host: null, list: null, err: '', open: null, showAll: false, busy: false };
  // "Edit this event" in Basecamp's Gather comes here as me.html?event=<id>#space, and "Add an event" as ?event=new
  // (30 Dec 2026, T-345): the fold opens, then that event's form, once.
  var WANT = (function () { try { var w = new URLSearchParams(location.search).get('event') || ''; return /^[a-z0-9-]{3,60}$/.test(w) ? w : ''; } catch (e) { return ''; } })();
  function arrive() {
    if (!WANT || !S.host || S.list === null) return;
    var id = WANT, there = id === 'new' || S.list.some(function (e) { return e.id === id; });
    WANT = '';
    try { var u = new URL(location.href); u.searchParams.delete('event'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { }
    if (there) S.open = id;
    draw();
    if (!there) flash(null, 'That event is no longer in the calendar.');
    var at = there ? S.host.querySelector('[data-ev-form]') : S.host; at = at && at.closest('.evrow') || S.host;
    at.scrollIntoView({ block: 'start' });
    var first = there && S.host.querySelector('#ev-title'); if (first) first.focus({ preventScroll: true });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function label(pairs, k) { var f = pairs.filter(function (x) { return x[0] === k; })[0]; return f ? f[1] : (k || ''); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function when(e) {
    if (!e.date) return 'No date yet';
    var f = function (s) { var d = new Date(s + 'T12:00:00'); return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: s.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }); };
    return f(e.date) + (e.end && e.end !== e.date ? ' to ' + f(e.end) : '') + (e.time ? ', ' + e.time : '');
  }

  function call(body) {
    var M = window.MahalaMembers;
    if (!M || !M.token || !SITE.sheet) return Promise.reject({ error: 'signin' });
    return Promise.resolve(M.token()).then(function (token) {
      if (!token) throw { error: 'signin' };
      body.type = 'events'; body.token = token;
      return fetch(SITE.sheet, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json(); }, function () { throw { error: 'network' }; });
    }).then(function (r) { if (!r || !r.ok) throw { error: (r && r.error) || 'network' }; return r; });
  }

  function load() {
    S.err = ''; S.list = null; draw();
    call({ action: 'list' }).then(function (r) { S.list = r.events || []; draw(); arrive(); }, function (e) { S.err = ERR[e.error] || ERR.network; draw(); });
  }

  // ---------------------------------------------------------------- the list
  function row(e) {
    var past = (e.end || e.date) && (e.end || e.date) < today(), off = e.status === 'cancelled';
    return '<li class="evrow' + (off ? ' off' : '') + (past ? ' past' : '') + '">'
      + '<button type="button" class="evhead" data-ev-edit="' + esc(e.id) + '" aria-expanded="' + (S.open === e.id) + '">'
      + '<span class="evwhen">' + esc(when(e)) + '</span>'
      + '<span class="evtitle">' + esc(e.title || e.ptitle || 'Untitled') + '</span>'
      + '<span class="evtags"><span class="evtag">' + esc(label(KINDS, e.kind)) + '</span><span class="evtag s-' + esc(e.status || 'proposed') + '">' + esc(label(STATUS, e.status || 'proposed')) + '</span>'
      + (e.pub ? '<span class="evtag pub">On the site</span>' : '') + tracker(e) + '</span></button>'
      + (S.open === e.id ? form(e) : '') + '</li>';
  }

  // who leads it and how far the checklist is, on the list row (the events assistant, 18 Dec 2026)
  function tracker(e) {
    if (e.status === 'cancelled' || ['pause', 'deadline', 'comms'].indexOf(e.kind) >= 0) return '';
    var list = CHECKS[e.kind] || [], done = list.filter(function (c) { return (e.checks || []).indexOf(c[0]) >= 0; }).length;
    return (e.lead ? '<span class="evtag">Led by ' + esc(String(e.lead).split(' ')[0]) + '</span>' : '<span class="evtag warn">No lead yet</span>')
      + (list.length ? '<span class="evtag' + (done === list.length ? ' s-fixed' : '') + '">' + done + ' of ' + list.length + ' done</span>' : '');
  }

  function draw() {
    if (!S.host) return;
    var h = '<p class="lede">Add and change Mahala\u2019s events here. Tick <b>Show on the website</b> and an event appears on the tribe page and in everyone\u2019s Your Mahala within the hour. Basecamp\u2019s Gather shows every event within the hour too: crews see the internal title, place, lead and crew names there, and the notes stay with the camp leads and the core team.</p>'
      + '<div class="row evbar"><button type="button" class="btn small" data-ev-new>Add an event</button>'
      + '<label class="evall"><input type="checkbox" data-ev-all' + (S.showAll ? ' checked' : '') + '> Show past and cancelled</label>'
      + '<button type="button" class="link" data-ev-reload>Refresh</button></div>';
    if (S.err) h += '<p class="said evsaid">' + esc(S.err) + '</p>';
    if (S.open === 'new') h += '<div class="evrow evnew">' + form({ kind: 'gathering', status: 'proposed', pub: false }) + '</div>';
    if (S.list === null && !S.err) h += '<p class="lede">Opening the calendar\u2026</p>';
    else if (S.list) {
      var shown = S.list.filter(function (e) { return S.showAll || S.open === e.id || (e.status !== 'cancelled' && !((e.end || e.date) && (e.end || e.date) < today())); });
      h += shown.length ? '<ul class="evlist">' + shown.map(row).join('') + '</ul>' : '<p class="lede">Nothing coming up yet. Add the first event.</p>';
    }
    S.host.innerHTML = h;
  }

  // ---------------------------------------------------------------- one event's form
  function field(k, lab, e, o) {
    o = o || {}; var id = 'ev-' + k, v = e[k] == null ? '' : e[k];
    var input = o.area ? '<textarea id="' + id + '" name="' + k + '" rows="' + (o.rows || 3) + '" maxlength="' + (o.max || 1200) + '">' + esc(v) + '</textarea>'
      : o.select ? '<select id="' + id + '" name="' + k + '">' + o.select.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('')
        + (v && !o.select.some(function (x) { return x[0] === v; }) ? '<option value="' + esc(v) + '" selected>' + esc(v) + '</option>' : '') + '</select>'
      : '<input id="' + id + '" name="' + k + '" type="' + (o.type || 'text') + '" value="' + esc(v) + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.req ? ' required' : '') + '>';
    return '<label class="evf' + (o.wide ? ' wide' : '') + '" for="' + id + '"><span>' + lab + '</span>' + input + (o.hint ? '<small>' + o.hint + '</small>' : '') + '</label>';
  }

  function checklist(e) {
    var list = CHECKS[e.kind] || [];
    if (!list.length) return '';
    return '<div class="evchecks" data-ev-checks><span class="evf"><span>Checklist</span></span>' + list.map(function (c) {
      return '<label><input type="checkbox" name="check" value="' + c[0] + '"' + ((e.checks || []).indexOf(c[0]) >= 0 ? ' checked' : '') + '> ' + esc(c[1]) + '</label>';
    }).join('') + '</div>';
  }

  function form(e) {
    var isNew = !e.id;
    return '<form class="evform" data-ev-form="' + esc(e.id || 'new') + '" novalidate>'
      + '<fieldset><legend>For the leads</legend><div class="evgrid">'
      + field('title', 'Title (internal)', e, { max: 120, req: true, wide: true })
      + field('date', 'Date', e, { type: 'date', req: true }) + field('end', 'Last day, if longer', e, { type: 'date' })
      + field('time', 'Time', e, { max: 10, ph: '19:00 or morning' })
      + field('kind', 'Kind', e, { select: KINDS }) + field('status', 'Status', e, { select: STATUS })
      + field('where', 'Where (internal)', e, { max: 200, wide: true })
      + field('notes', 'Notes', e, { area: true, rows: 2, max: 2000, wide: true })
      + '</div></fieldset>'
      + '<fieldset><legend>Who holds it</legend><p class="fine">The events assistant writes to the lead 14, 7 and 2 days before with what is still open, to the crew 2 days before, and to the lead the day after. Emails stay with the leads and the core team.</p><div class="evgrid">'
      + field('lead', 'Lead', e, { max: 120 }) + field('leademail', 'Lead\u2019s email', e, { type: 'email', max: 120 })
      + field('crew', 'Support crew', e, { max: 300, wide: true, ph: 'Names, comma separated' })
      + field('crewemails', 'Crew emails', e, { max: 600, wide: true, ph: 'Comma separated' })
      + '</div>' + checklist(e) + '</fieldset>'
      + '<fieldset><legend><label><input type="checkbox" name="pub"' + (e.pub ? ' checked' : '') + '> Show on the website</label></legend>'
      + '<p class="fine">These words are public. Leave out email addresses, phone numbers and names of people outside the core team; the site holds back any event that carries them.</p><div class="evgrid">'
      + field('ptitle', 'Public title', e, { max: 120, wide: true, hint: 'Left empty, the internal title is used.' })
      + field('pwhere', 'Where, for the public', e, { max: 160, wide: true, ph: 'Cape Town, place to be announced' })
      + field('blurb', 'What it is (public)', e, { area: true, rows: 3, max: 1200, wide: true })
      + field('question', 'The question (talks)', e, { max: 300, wide: true })
      + field('tickets', 'Tickets or join link', e, { type: 'url', max: 400, wide: true, ph: 'https://' })
      + '</div></fieldset>'
      + '<div class="row evactions"><button type="submit" class="btn small">' + (isNew ? 'Add it to the calendar' : 'Save changes') + '</button>'
      + '<button type="button" class="btn small ghost" data-ev-close>Close</button>'
      + (!isNew && e.status !== 'cancelled' ? '<button type="button" class="link evcancel" data-ev-cancel="' + esc(e.id) + '">Cancel this event</button>' : '')
      + '</div><p class="said evsaid" aria-live="polite"></p>'
      + (e.by ? '<p class="fine">Last changed by ' + esc(e.by) + (e.at ? ', ' + esc(e.at) : '') + '.</p>' : '')
      + '</form>';
  }

  function read(f) {
    var g = function (k) { var x = f.elements[k]; return x ? x.value : ''; };
    return { id: f.dataset.evForm === 'new' ? '' : f.dataset.evForm, title: g('title'), date: g('date'), end: g('end'), time: g('time').trim().toLowerCase(),
      kind: g('kind'), status: g('status'), where: g('where'), lead: g('lead'), notes: g('notes'), notes0: f.elements.notes ? f.elements.notes.defaultValue : '', pub: !!(f.elements.pub && f.elements.pub.checked),
      ptitle: g('ptitle'), pwhere: g('pwhere'), blurb: g('blurb'), question: g('question'), tickets: g('tickets').trim(),
      leademail: g('leademail').trim(), crew: g('crew'), crewemails: g('crewemails'),
      checks: Array.prototype.filter.call(f.querySelectorAll('input[name=check]'), function (x) { return x.checked; }).map(function (x) { return x.value; }) };
  }

  function busy(f, on, msg) {
    S.busy = on; Array.prototype.forEach.call(f.querySelectorAll('button'), function (b) { b.disabled = on; });
    var s = f.querySelector('.evsaid'); if (s) s.textContent = msg || '';
  }

  function save(f) {
    if (S.busy) return;
    var e = read(f);
    if (!e.title.trim()) return busy(f, false, ERR.title);
    if (!e.date) return busy(f, false, ERR.date);
    if (e.pub && /[\u2013\u2014]/.test([e.ptitle, e.pwhere, e.blurb, e.question].join(' '))) return busy(f, false, 'Swap the long dash in the public words for a comma or a full stop; the site holds back events that carry one.');
    busy(f, true, 'Saving\u2026');
    call({ action: 'save', event: e }).then(function (r) {
      S.busy = false; S.list = r.events || S.list; S.open = null; S.err = ''; draw();
      flash(r.id, e.pub ? 'Saved. It shows on the website within the hour.' : 'Saved.');
    }, function (x) { busy(f, false, ERR[x.error] || ERR.network); });
  }

  function cancel(id, btn) {
    if (S.busy) return;
    var f = btn.closest('form');
    if (btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Tap again to cancel it'; return; }
    busy(f, true, 'Cancelling\u2026');
    call({ action: 'cancel', id: id }).then(function (r) {
      S.busy = false; S.list = r.events || S.list; S.open = null; draw(); flash(null, 'Cancelled. It leaves the website within the hour; set its status again to bring it back.');
    }, function (x) { busy(f, false, ERR[x.error] || ERR.network); });
  }

  function flash(id, msg) {
    if (!S.host) return;
    var p = document.createElement('p'); p.className = 'said evsaid'; p.setAttribute('aria-live', 'polite'); p.textContent = msg;
    var bar = S.host.querySelector('.evbar'); if (bar) bar.insertAdjacentElement('afterend', p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 8000);
  }

  // ---------------------------------------------------------------- wiring
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-ev-new],[data-ev-edit],[data-ev-close],[data-ev-cancel],[data-ev-reload]');
    if (!t || !S.host || !S.host.contains(t)) return;
    if (t.hasAttribute('data-ev-new')) { S.open = 'new'; draw(); var n = S.host.querySelector('#ev-title'); if (n) n.focus(); }
    else if (t.hasAttribute('data-ev-edit')) { S.open = S.open === t.dataset.evEdit ? null : t.dataset.evEdit; draw(); }
    else if (t.hasAttribute('data-ev-close')) { S.open = null; draw(); }
    else if (t.hasAttribute('data-ev-reload')) load();
    else if (t.hasAttribute('data-ev-cancel')) cancel(t.dataset.evCancel, t);
  });
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (t && t.name === 'kind' && t.form && t.form.dataset.evForm) {
      var box = t.form.querySelector('[data-ev-checks]'), html = checklist({ kind: t.value, checks: [] }), tmp = document.createElement('div'); tmp.innerHTML = html;
      if (box) box.replaceWith(tmp.firstChild || document.createTextNode('')); else if (html) { var fs = t.form.querySelectorAll('fieldset')[1]; if (fs) fs.insertAdjacentHTML('beforeend', html); }
    }
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-ev-all')) { S.showAll = ev.target.checked; draw(); }
  });
  document.addEventListener('submit', function (ev) {
    var f = ev.target; if (!f || !f.dataset || !f.dataset.evForm || !S.host || !S.host.contains(f)) return;
    ev.preventDefault(); save(f);
  });

  // me.html calls mount(el) each time it draws the member space for a lead; the calendar loads when its fold first opens.
  function mount(el) {
    if (!el) return;
    S.host = el;
    var fold = el.closest('details');
    if (WANT && fold && !fold.open) fold.open = true;
    var go = function () { if (S.list === null && !S.err) load(); else draw(); };
    if (!fold || fold.open) go();
    else fold.addEventListener('toggle', function once() { if (fold.open) { fold.removeEventListener('toggle', once); go(); } });
    if (S.list !== null) { draw(); arrive(); }
  }
  window.MahalaEventsDesk = { mount: mount };
  var early = document.getElementById('evDesk'); if (early) mount(early);
})();
