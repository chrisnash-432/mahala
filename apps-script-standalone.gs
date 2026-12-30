/**
 * Mahala applications backend (standalone, owned by Chris).
 * The public site's Join the tribe form, its Join the camp form (for invited people) and its email sign-ups post here;
 * rows go into the "Mahala - Temple Builder Nominations & Applications" sheet, in its Tribe, Applications, Waitlist and Email list tabs.
 * Nominations are not touched: they keep their own backend inside the sheet.
 */
var SHEET_ID = '1xbxEWSTKn0ULESNiuAWGSng4OMkqXHOx8yt8crQq6Q0';
// who hears about each new camp application (comma separated)
var NOTIFY_EMAIL = 'bioharmonicpermaculture@gmail.com, love@wearemahala.com, hi@meredithdetko.com';
// who hears about each new tribe member: the camp inbox only (the stewards read the Tribe tab weekly)
var TRIBE_NOTIFY = 'love@wearemahala.com';

// The leads' events calendar (Google Sheet "Mahala events calendar", one row per event). The site's events,
// "Gather with us" on the tribe page and Your Mahala, are rebuilt from its public rows (see eventsFeed_ below).
var EVENTS_SHEET_ID = '1ShE4OwgzXqV1gc_z__YEf0t5RhnPkuhGFzrkSy106qg';

function doGet(e) {
  if (e && e.parameter && e.parameter.events) return eventsFeed_();
  if (e && e.parameter && e.parameter.letter) return letterFeed_(e.parameter.letter);
  return ContentService.createTextOutput('Mahala applications backend is running.');
}

/* ================================================================ Events feed
   GET ?events=1 answers the public rows of the events sheet as JSON, in the shape the site's events block uses:
   {asOf, events: [{id, title, kind, date, end, time, where, blurb, question, tickets, set}]}.
   Only rows with Public ticked and a status other than cancelled travel, and only those fields: never the internal
   title, where, lead, tasks or notes. A row whose public words carry an email address, a phone number, a long dash
   or a private word is left out and logged. Private words (names of people outside the core team, venues not yet
   public) live in the script property PRIVATE_WORDS, comma separated, so they never sit in this public file.
   A site workflow (.github/workflows/events.yml) reads this feed every hour and writes it into the pages. */
function eventsFeed_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('events-feed');
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  var ss = SpreadsheetApp.openById(EVENTS_SHEET_ID);
  var tz = ss.getSpreadsheetTimeZone();
  var values = ss.getSheets()[0].getDataRange().getValues();
  var head = values.shift().map(function (h) { return String(h).trim(); });
  var col = function (name) { return head.indexOf(name); };
  var C = { date: col('Date'), end: col('End'), time: col('Time'), title: col('Title (internal)'), pub: col('Public'),
    ptitle: col('Public title'), kind: col('Kind'), status: col('Status'), pwhere: col('Public where'),
    blurb: col('Blurb (public)'), question: col('Question (talks)'), tickets: col('Tickets or join link'), id: col('ID') };
  var day = function (v) {
    if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
    v = String(v || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  };
  var clock = function (v) {
    if (v instanceof Date) return Utilities.formatDate(v, tz, 'HH:mm');
    v = String(v || '').trim().toLowerCase();
    if (/^\d{1,2}:\d{2}$/.test(v)) return (v.length === 4 ? '0' : '') + v;
    return v === 'morning' ? 'morning' : '';
  };
  var cell = function (r, i) { return i < 0 || r[i] === null || r[i] === undefined ? '' : String(r[i]).trim(); };
  var words = String(PropertiesService.getScriptProperties().getProperty('PRIVATE_WORDS') || '')
    .split(',').map(function (w) { return w.trim().toLowerCase(); }).filter(String);
  var EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/, PHONE = /\+?\d[\d ()-]{8,}\d/, DASH = /[\u2013\u2014]/;
  var out = [];
  values.forEach(function (r) {
    var txt = function (i) { return cell(r, i); };
    var isPublic = r[C.pub] === true || String(r[C.pub]).toUpperCase() === 'TRUE';
    var status = txt(C.status).toLowerCase();
    var date = day(r[C.date]);
    if (!isPublic || status === 'cancelled' || !date || txt(C.kind).toLowerCase() === 'letter') return;   // letters are the team's, never public
    var row = { id: txt(C.id) || 'ev-' + date, title: txt(C.ptitle) || txt(C.title), kind: txt(C.kind).toLowerCase() || 'gathering',
      date: date, end: day(r[C.end]), time: clock(r[C.time]), where: txt(C.pwhere), blurb: txt(C.blurb),
      question: txt(C.question), tickets: /^https:\/\//.test(txt(C.tickets)) ? txt(C.tickets) : '',
      set: status === 'agreed' || status === 'fixed' };
    var said = [row.title, row.where, row.blurb, row.question].join(' ');
    var bad = EMAIL.test(said) || PHONE.test(said) || DASH.test(said) ||
      words.some(function (w) { return said.toLowerCase().indexOf(w) >= 0; });
    if (bad) { console.warn('events feed: left out ' + row.id + ' (contact details, a long dash or a private word)'); return; }
    Object.keys(row).forEach(function (k) { if (row[k] === '') delete row[k]; });
    out.push(row);
  });
  out.sort(function (a, b) { return (a.date + (a.time === 'morning' ? '08:30' : a.time || '')).localeCompare(b.date + (b.time === 'morning' ? '08:30' : b.time || '')); });
  var body = JSON.stringify({ asOf: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), events: out });
  cache.put('events-feed', body, 300);   // five minutes
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { p = {}; }
  var out;
  // The site now reads this answer (18 Dec 2026): only { ok: true } shows a thank-you. Anything that throws (a busy lock,
  // a full quota, a missing tab) answers { ok: false, retry: true } instead of Google's error page, so the visitor is
  // told it did not go through and their browser tries once more on a later visit. `sub` names one submission from the
  // public forms: a second copy of a row already written is answered ok and written nowhere.
  try {
    var form = p && (p.type === 'tribe' || p.type === 'application' || p.type === 'waitlist');
    var sub = form && /^S[a-z0-9]{8,30}$/.test(String(p.sub || '')) ? 'sub:' + p.sub : '';
    var cache = sub ? CacheService.getScriptCache() : null;
    if (cache && cache.get(sub)) out = { ok: true, again: true };
    else {
      out = (p && p.type === 'tribe') ? submitTribe_(p) : (p && p.type === 'application') ? submitApplication_(p) : (p && p.type === 'waitlist') ? submitWaitlist_(p) : (p && p.type === 'invite') ? submitInvite_(p) : (p && p.type === 'events') ? eventsDesk_(p) : { ok: false };
      if (cache && out && out.ok) cache.put(sub, '1', 21600);   // six hours, the longest the cache keeps anything
    }
  } catch (err) {
    console.error('doPost failed: ' + err);
    out = { ok: false, retry: true };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(v) {
  v = (v === undefined || v === null) ? '' : String(v).trim();
  return /^[=+\-@]/.test(v) ? "'" + v : v;   // nothing that looks like a formula runs in the sheet
}

/* ================================================================ Applications
   The public site's forms post here as JSON with type "application":
     path "camp"  a full Join the camp application, one row in the "Applications" tab
     path "list"  someone leaving their name and email to hear more, one row in the "Email list" tab */

var APP_SHEET = 'Applications';
var APP_HEADERS = [
  'Timestamp', 'Application ID',
  'Name or playa name', 'Email', 'WhatsApp', 'Lives in', 'Travelling from',
  'Skills', 'Crew',
  'Currency', 'Place (working figure)', 'Big coil', 'Extra gift', 'Pay in', 'Total (working)', 'Coupon code',
  'Agreements signed', 'Welcome call: best times', 'Anything else',
  'Nominated by', 'From page',
  'Status', 'Lead notes',
  'Letter ref'                        // added 16 Nov 2026 (Mahala OS T-203): last, so the columns before it never move
];
var APP_STATUS = ['New', 'Call booked', 'Payment link sent', 'Paid', 'Hold', 'Not this year'];
var LIST_SHEET = 'Email list';
var LIST_HEADERS = ['Timestamp', 'Name', 'Email', 'Interested in', 'From page', 'Notes'];

function submitApplication_(p) {
  if (!p || p.hp) return { ok: false };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var now = new Date();
    if (p.path === 'list') {
      sheetFor_(LIST_SHEET, LIST_HEADERS, ['Notes'], null)
        .appendRow([now, clean_(p.name), clean_(p.email).toLowerCase(), clean_(p.interest), clean_(p.page), '']);
      return { ok: true, tab: LIST_SHEET };
    }
    var join = function (a) { return (a || []).map(clean_).join(', '); };
    sheetFor_(APP_SHEET, APP_HEADERS, ['Skills', 'Agreements signed', 'Anything else', 'Lead notes'], APP_STATUS).appendRow([
      now, clean_(p.id),
      clean_(p.name), clean_(p.email).toLowerCase(), clean_(p.whatsapp), clean_(p.livesIn), clean_(p.travelFrom),
      join(p.skills), clean_(p.crew),
      clean_(p.currency), clean_(p.place), p.bigCoil ? 'Yes' : 'No', clean_(p.gift), clean_(p.payIn), clean_(p.total), clean_(p.coupon),
      join(p.agreements), join(p.callTimes), clean_(p.message),
      clean_(p.nominatedBy), clean_(p.page),
      'New', '',
      clean_(p.ref)
    ]);
    if (NOTIFY_EMAIL) notifyApplication_(p);
    welcomeOnce_('camp', p.name, clean_(p.email).toLowerCase(), 'Automatic');   // the camp thanks, once per person
    return { ok: true, tab: APP_SHEET };
  } finally {
    lock.releaseLock();
  }
}

/** A short email to the camp leads for each application, with the answers and a link to the sheet. */
function notifyApplication_(p) {
  var who = clean_(p.name) || clean_(p.email) || 'Someone';
  var line = function (k, v) { return v ? k + ': ' + v + '\n' : ''; };
  var list = function (a) { return (a || []).join(', '); };
  var body = who + ' has applied to join Mahala camp.\n\n' +
    line('Name', clean_(p.name)) + line('Email', clean_(p.email)) + line('WhatsApp', clean_(p.whatsapp)) +
    line('Lives in', clean_(p.livesIn)) + line('Travelling from', clean_(p.travelFrom)) +
    line('Can bring', list(p.skills)) + line('Crew', clean_(p.crew)) +
    line('Total (working)', clean_(p.total) + (p.payIn ? ', ' + clean_(p.payIn) : '')) +
    line('Big coil', p.bigCoil ? 'Yes' : '') + line('Extra gift', p.gift && p.gift !== 'None' ? clean_(p.gift) : '') + line('Coupon', clean_(p.coupon)) +
    line('Welcome call, best times', list(p.callTimes)) + line('Anything else', clean_(p.message)) +
    '\nThe full row is in the Applications tab:\nhttps://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit\n';
  try {
    var mail = { to: NOTIFY_EMAIL, subject: 'Mahala camp application: ' + who, body: body, name: 'Mahala website' };
    if (/^[^\s@]+@[^\s@]+$/.test(clean_(p.email))) mail.replyTo = clean_(p.email);   // reply goes straight to the applicant
    MailApp.sendEmail(mail);
  } catch (err) { console.error('notify failed: ' + err); }   // a failed email never loses the application
}

/* ================================================================ The tribe
   Join the tribe posts JSON with type "tribe": one row per new member in the "Tribe" tab. Until member accounts open,
   this tab is the tribe's front door; each row later becomes an invitation to claim that account. Answers to "What do
   you want more of in your life this year?" are for the stewards only: never copy that column anywhere members see. */

var TRIBE_SHEET = 'Tribe';
var TRIBE_HEADERS = [
  'Timestamp', 'Member ID',
  'Name they go by', 'Email', 'Town or city', 'Country', 'How they found Mahala', 'Brought by', '18 or over',
  'What draws them', 'What matters most', 'What they bring', 'Something else they bring', 'What lights them up',
  'Creating, or longing to create', 'More of in their life (stewards only)', 'The world they dream of',
  'Mahala news by email', 'WhatsApp Community', 'WhatsApp', 'Share answers with members', 'Would love to come in 2027',
  'Letter ref', 'From page',
  'Status', 'Lead notes'
];
var TRIBE_STATUS = ['New', 'Welcomed', 'Invited', 'Not this year'];

function submitTribe_(p) {
  if (!p || p.hp || !p.adult) return { ok: false };
  var email = clean_(p.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var join = function (a) { return (a || []).map(clean_).join(', '); };
    var yes = function (b) { return b ? 'Yes' : 'No'; };
    sheetFor_(TRIBE_SHEET, TRIBE_HEADERS, ['What draws them', 'Creating, or longing to create', 'More of in their life (stewards only)', 'The world they dream of', 'Lead notes'], TRIBE_STATUS).appendRow([
      new Date(), clean_(p.id),
      clean_(p.name), email, clean_(p.town), clean_(p.country), clean_(p.found), clean_(p.broughtBy), 'Yes',
      clean_(p.draws), join(p.values), join(p.skills), clean_(p.other), join(p.passions),
      clean_(p.creating), clean_(p.more), clean_(p.world),
      yes(p.news), yes(p.whatsappCommunity), clean_(p.whatsapp), yes(p.share), yes(p.loveToCome),
      clean_(p.ref), clean_(p.page),
      'New', ''
    ]);
    // the camp page's Join the waitlist, or the "I would love to come" tick: the same person also goes on the Waitlist tab
    if (p.waitlist || p.loveToCome) addToWaitlist_(p, email, p.waitlist ? 'Waitlist button' : 'Tribe form tick');
    if (TRIBE_NOTIFY) notifyTribe_(p, email);
    welcomeOnce_('tribe', p.name, email, 'Automatic');   // the tribe welcome, once per person
    return { ok: true, tab: TRIBE_SHEET };
  } finally {
    lock.releaseLock();
  }
}

/** A short note to the camp inbox for each new tribe member: who, where from, and what draws them. No private answers. */
function notifyTribe_(p, email) {
  var who = clean_(p.name) || email || 'Someone';
  var body = who + ' has joined the tribe' + (p.loveToCome ? ', and would love to come to the camp in 2027' : '') + '.\n\n' +
    'Lives in: ' + [clean_(p.town), clean_(p.country)].filter(String).join(', ') + '\n' +
    'Found Mahala: ' + clean_(p.found) + (p.broughtBy ? ' (' + clean_(p.broughtBy) + ')' : '') + '\n\n' +
    'What draws them:\n' + clean_(p.draws) + '\n' +
    '\nThe full row is in the Tribe tab:\nhttps://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit\n';
  try {
    MailApp.sendEmail({ to: TRIBE_NOTIFY, subject: 'New in the tribe: ' + who, body: body, name: 'Mahala website' });
  } catch (err) { console.error('notify failed: ' + err); }   // a failed email never loses the row
}

/* ================================================================ The waitlist (added 23 Nov 2026)
   The camp is by invitation. Anyone who wants a place joins the tribe first; then their name and contact details sit on
   the "Waitlist" tab, one row per email, for the camp leads to invite from. Rows come from:
     the camp page's Join the waitlist (the tribe form, posted with waitlist: true)
     the tribe form's "I would love to come to the camp in 2027" tick
     a signed-in tribe member's one-tap Join the waitlist (type "waitlist") */

var WAIT_SHEET = 'Waitlist';
var WAIT_HEADERS = [
  'Timestamp', 'Member ID',
  'Name', 'Email', 'WhatsApp', 'Town or city', 'Country',
  'Came from', 'Letter ref', 'From page',
  'Status', 'Lead notes'
];
var WAIT_STATUS = ['Waiting', 'Invited', 'Applied', 'Not this year'];

function submitWaitlist_(p) {
  if (!p || p.hp) return { ok: false };
  var email = clean_(p.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var added = addToWaitlist_(p, email, 'Member page');
    if (added && TRIBE_NOTIFY) {
      try {
        MailApp.sendEmail({ to: TRIBE_NOTIFY, subject: 'On the waitlist: ' + (clean_(p.name) || email),
          body: (clean_(p.name) || email) + ', already in the tribe, has joined the waitlist for camp 2027.\n\nThe row is in the Waitlist tab:\nhttps://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit\n',
          name: 'Mahala website' });
      } catch (err) { console.error('notify failed: ' + err); }
    }
    return { ok: true, tab: WAIT_SHEET };
  } finally {
    lock.releaseLock();
  }
}

/** One row per email: someone already waiting is not added twice (a new WhatsApp number fills an empty cell). */
function addToWaitlist_(p, email, cameFrom) {
  var sheet = sheetFor_(WAIT_SHEET, WAIT_HEADERS, ['Lead notes'], WAIT_STATUS);
  var col = WAIT_HEADERS.indexOf('Email') + 1, last = sheet.getLastRow();
  if (last > 1) {
    var emails = sheet.getRange(2, col, last - 1, 1).getValues();
    for (var i = 0; i < emails.length; i++) {
      if (String(emails[i][0]).trim().toLowerCase() === email) {
        var wa = sheet.getRange(i + 2, WAIT_HEADERS.indexOf('WhatsApp') + 1);
        if (!wa.getValue() && clean_(p.whatsapp)) wa.setValue(clean_(p.whatsapp));
        return false;
      }
    }
  }
  sheet.appendRow([
    new Date(), clean_(p.id),
    clean_(p.name), email, clean_(p.whatsapp), clean_(p.town), clean_(p.country),
    cameFrom, clean_(p.ref), clean_(p.page),
    'Waiting', ''
  ]);
  return true;
}

/** Run once from the editor after pasting the 23 Nov 2026 version: copies everyone on the Tribe tab who said they
 *  would love to come in 2027 onto the new Waitlist tab (nobody is added twice). */
function backfillWaitlist() {
  var tribe = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TRIBE_SHEET);
  if (!tribe || tribe.getLastRow() < 2) return;
  var rows = tribe.getRange(2, 1, tribe.getLastRow() - 1, TRIBE_HEADERS.length).getValues();
  var at = function (h) { return TRIBE_HEADERS.indexOf(h); };
  rows.forEach(function (r) {
    if (String(r[at('Would love to come in 2027')]) !== 'Yes') return;
    var email = String(r[at('Email')]).trim().toLowerCase(); if (!email) return;
    addToWaitlist_({ id: r[at('Member ID')], name: r[at('Name they go by')], whatsapp: r[at('WhatsApp')], town: r[at('Town or city')],
      country: r[at('Country')], ref: r[at('Letter ref')], page: r[at('From page')] }, email, 'Tribe form tick (earlier)');
  });
}

/** The tab, made with its header row the first time it is used. */
function sheetFor_(name, headers, wide, statuses) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#3b2f26').setFontColor('#f3e6cf');
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(3);
    (wide || []).forEach(function (h) { sheet.setColumnWidth(headers.indexOf(h) + 1, 300); });
    sheet.getRange(2, 1, 1000, headers.length).setWrap(true).setVerticalAlignment('top');
    if (statuses) {
      var rule = SpreadsheetApp.newDataValidation().requireValueInList(statuses, true).build();
      sheet.getRange(2, headers.indexOf('Status') + 1, 1000, 1).setDataValidation(rule);
    }
  }
  return sheet;
}

/** Run once from the editor after pasting the 16 Nov 2026 version: names the new last column of the camp tab. */
function addLetterRefColumn() {
  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(APP_SHEET);
  if (!sheet) return;
  var col = APP_HEADERS.length, cell = sheet.getRange(1, col);
  if (!cell.getValue()) cell.setValue('Letter ref').setFontWeight('bold').setBackground('#3b2f26').setFontColor('#f3e6cf');
}

/** Run once from the editor to make the tabs with their headers. */
function setupApplications() {
  sheetFor_(TRIBE_SHEET, TRIBE_HEADERS, ['What draws them', 'Creating, or longing to create', 'More of in their life (stewards only)', 'The world they dream of', 'Lead notes'], TRIBE_STATUS);
  sheetFor_(APP_SHEET, APP_HEADERS, ['Skills', 'Agreements signed', 'Anything else', 'Lead notes'], APP_STATUS);
  sheetFor_(LIST_SHEET, LIST_HEADERS, ['Notes'], null);
  sheetFor_(WAIT_SHEET, WAIT_HEADERS, ['Lead notes'], WAIT_STATUS);
}

/* ================================================================ Welcome emails (added 14 Dec 2026)
   Everyone who joins the tribe gets the tribe welcome; everyone who sends a camp application gets the camp thanks.
   Both go out once per person and kind, logged in the "Emails sent" tab, so nobody is ever sent the same one twice.
   They are sent from the account that runs this script, signed "Mahala", and replies go to love@wearemahala.com.
   Voice and copy: playful and mystical; The Seed's description is used word for word (see the site's CLAUDE.md).

   For people who joined or applied before these emails existed, run once from the editor:
     catchUpWelcomesDryRun()   lists who would get which email in the log, and sends nothing
     catchUpWelcomesSend()     sends them: camp applicants get the camp thanks, everyone else in the tribe the welcome
   Addresses in WELCOME_SKIP_BASE and the WELCOME_SKIP script property (the team, test addresses) are never sent a welcome. */

var SENT_SHEET = 'Emails sent';
var SENT_HEADERS = ['Timestamp', 'Email', 'Name', 'Email kind', 'How'];
var WELCOME_SKIP_BASE = ['bioharmonicpermaculture@gmail.com', 'love@wearemahala.com', 'wearemahala@gmail.com'];
// More addresses never to welcome (the core team, test addresses) live in the script property WELCOME_SKIP, comma
// separated, so personal addresses never sit in this public file.
function welcomeSkip_() {
  var extra = String(PropertiesService.getScriptProperties().getProperty('WELCOME_SKIP') || '')
    .split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(String);
  return WELCOME_SKIP_BASE.concat(extra);
}

const WELCOME = {
  SEED_LINE: 'The Seed is an architectural exploration in sacred geometry, synergising sound, light, and space.',
  SUBSCRIBE_URL: 'https://wearemahala.com/tribe.html#join',
  EVENTS_URL: 'https://wearemahala.com/#events', // opens the tribe page's Gather with us calendar
  CROWDFUND_URL: 'https://www.backabuddy.co.za/campaign/the-seed',
  WHATSAPP_URL: 'https://chat.whatsapp.com/FOKRiNUU6gH41G7vRKWvqt',
  INSTAGRAM_URL: 'https://www.instagram.com/wearemahala',
  FACEBOOK_URL: 'https://www.facebook.com/wearemahala',
  YOUTUBE_URL: 'https://www.youtube.com/@wearemahala',
  SEED_URL: 'https://wearemahala.com/seed.html',
  CAMP_URL: 'https://wearemahala.com/camp.html',
  MAP_URL: 'https://wearemahala.com/tribe.html#where', // the tribe page's world map, Where we live
  WAITLIST_URL: 'https://wearemahala.com/camp.html#apply',
  VOLUNTEER_URL: '', // the tribe page's volunteer form, once it exists; until then people reply to the email
  CALL_URL: 'https://calendar.app.google/MCznbwH6nnkgvK4H6', // the site's "Book a call" page; swap for the team booking page once it is live
  HOPE_LINE: 'Seeds of hope, planted together. Through co-creation and reverential play, we believe a more beautiful world is ours to grow.',
  REPLY_TO: 'love@wearemahala.com',
  FROM_NAME: 'Mahala',
};

const WELCOME_STYLE = 'font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#2b2420;max-width:560px';
const WELCOME_BUTTON = 'background:#8a3b2e;color:#fff;padding:12px 22px;border-radius:24px;text-decoration:none;display:inline-block';
const welcomeLink_ = (url, text) => '<a href="' + url + '" style="color:#8a3b2e">' + text + '</a>';
const welcomeFirst_ = name => String(name || '').trim().split(/\s+/)[0] || 'friend';

/* ---------------------------------------------------------------- The four ways in (both emails) */

function welcomeWaysPlain_() {
  const m = WELCOME;
  return [
    'Four ways to help The Seed grow:',
    '',
    'Spread the seeds. Subscribe to our letters (' + m.SUBSCRIBE_URL + '), follow us on Instagram (' + m.INSTAGRAM_URL + '), Facebook (' + m.FACEBOOK_URL + ') and YouTube (' + m.YOUTUBE_URL + '), and share our news, our posts and our crowdfunding campaign with your networks. Let’s plant the seeds of inspiration in as many hearts and minds as possible.',
    '',
    'Water The Seed (Donate). Give directly, and every gift becomes timber, glass and copper. Or share the campaign with everyone you know who resonates with wild art and the co-creation of a more beautiful world. Donate, or share the link: ' + m.CROWDFUND_URL,
    '',
    'Connect and co-create. Join us at a gathering, a build day or a sound journey (' + m.EVENTS_URL + '), or join our WhatsApp community (' + m.WHATSAPP_URL + ').',
    '',
    'Volunteer. Social media weavers, fundraisers, storytellers, videographers, builders: ' +
      (m.VOLUNTEER_URL ? 'tell us your craft here: ' + m.VOLUNTEER_URL : 'reply to this email and tell us your craft') +
      '. Let’s master our crafts together and bring this vision into its fullest expression.',
  ];
}

function welcomeWaysHtml_() {
  const m = WELCOME;
  return '<p>Four ways to help The Seed grow:</p>' +
    '<p>&#10022; <b>Spread the seeds.</b> ' + welcomeLink_(m.SUBSCRIBE_URL, 'Subscribe to our letters') + ', follow us on ' +
    welcomeLink_(m.INSTAGRAM_URL, 'Instagram') + ', ' + welcomeLink_(m.FACEBOOK_URL, 'Facebook') + ' and ' + welcomeLink_(m.YOUTUBE_URL, 'YouTube') +
    ', and share our news, our posts and our ' + welcomeLink_(m.CROWDFUND_URL, 'crowdfunding campaign') + ' with your networks. Let’s plant the seeds of inspiration in as many hearts and minds as possible.</p>' +
    '<p>&#10022; <b>Water The Seed (Donate).</b> Give directly, and every gift becomes timber, glass and copper. Or share the campaign with everyone you know who resonates with wild art and the co-creation of a more beautiful world.</p>' +
    '<p style="margin:20px 0"><a href="' + m.CROWDFUND_URL + '" style="' + WELCOME_BUTTON + '">Donate</a>&nbsp;&nbsp; or share the link: ' + welcomeLink_(m.CROWDFUND_URL, 'backabuddy.co.za/campaign/the-seed') + '</p>' +
    '<p>&#10022; <b>Connect and co-create.</b> Join us at a gathering, a build day or a sound journey: ' + welcomeLink_(m.EVENTS_URL, 'see what is coming up') +
    ', or ' + welcomeLink_(m.WHATSAPP_URL, 'join our WhatsApp community') + '.</p>' +
    '<p>&#10022; <b>Volunteer.</b> Social media weavers, fundraisers, storytellers, videographers, builders: ' +
    (m.VOLUNTEER_URL ? welcomeLink_(m.VOLUNTEER_URL, 'tell us your craft') : 'reply to this email and tell us your craft') +
    '. Let’s master our crafts together and bring this vision into its fullest expression.</p>';
}

/* ---------------------------------------------------------------- Joins the tribe */

function sendTribeWelcome_(name, email) {
  if (!email || email.indexOf('@') < 1) return false;
  const m = WELCOME, first = welcomeFirst_(name);
  const subject = 'Welcome to the tribe, temple builder';

  const plain = [
    'Hi ' + first + ',',
    '',
    'Something brought you here. A song at sunrise, a friend, a feeling you could not quite name. However you found us, welcome to the Mahala tribe. We are so glad you are here.',
    '',
    'Mahala is a collective of creatives with roots in Cape Town and branches reaching across the globe (' + m.MAP_URL + '), who gather each year in the dust of the Tankwa Karoo at AfrikaBurn. This year we are planting something new.',
    '',
    m.SEED_LINE + ' Shaped like the bud of a King Protea and glazed in kaleidoscopic colour, it will catch the desert sun and illuminate everyone inside, from 26 April to 2 May 2027. It is the first step on a longer path, with the vision to build the AfrikaBurn temple in 2030.',
    '',
  ].concat(welcomeWaysPlain_(), [
    '',
    'Dreaming of the dust with us? The camp holds 50 places, and the first round is by invitation only. Everyone else is warmly welcome on the waitlist, and the camp leads will finalise the remaining places by the end of January 2027: ' + m.WAITLIST_URL,
    '',
    m.HOPE_LINE,
    '',
    'May the seed find good soil.',
    '',
    'With love,',
    'The Mahala temple builders',
    m.REPLY_TO,
  ]).join('\n');

  const html =
    '<div style="' + WELCOME_STYLE + '">' +
    '<p>Hi ' + welcomeEsc_(first) + ',</p>' +
    '<p>Something brought you here. A song at sunrise, a friend, a feeling you could not quite name. However you found us, welcome to the Mahala tribe. We are so glad you are here.</p>' +
    '<p>Mahala is a collective of creatives with roots in Cape Town and ' + welcomeLink_(m.MAP_URL, 'branches reaching across the globe') + ', who gather each year in the dust of the Tankwa Karoo at AfrikaBurn. This year we are planting something new.</p>' +
    '<p><b>' + welcomeLink_(m.SEED_URL, 'The Seed') + ' is an architectural exploration in sacred geometry, synergising sound, light, and space.</b> ' +
    'Shaped like the bud of a King Protea and glazed in kaleidoscopic colour, it will catch the desert sun and illuminate everyone inside, from 26 April to 2 May 2027. ' +
    'It is the first step on a longer path, with the vision to build the AfrikaBurn temple in 2030.</p>' +
    welcomeWaysHtml_() +
    '<p><b>Dreaming of the dust with us?</b> The camp holds 50 places, and the first round is by invitation only. Everyone else is warmly welcome on the ' + welcomeLink_(m.WAITLIST_URL, 'waitlist') + ', and the camp leads will finalise the remaining places by the end of January 2027.</p>' +
    '<p>' + m.HOPE_LINE + '</p>' +
    '<p><i>May the seed find good soil.</i></p>' +
    '<p>With love,<br>The Mahala temple builders<br>' + welcomeLink_('mailto:' + m.REPLY_TO, m.REPLY_TO) + '</p>' +
    '</div>';

  return welcomeSend_(email, subject, plain, html);
}

/* ---------------------------------------------------------------- Applies to the camp */

function sendCampThanks_(name, email) {
  if (!email || email.indexOf('@') < 1) return false;
  const m = WELCOME, first = welcomeFirst_(name);
  const subject = 'Your application has landed';

  const plain = [
    'Hi ' + first + ',',
    '',
    'Thank you for answering the call. Your application to join Mahala at AfrikaBurn 2027 (26 April to 2 May, Tankwa Karoo) has landed safely, and the camp leads read every one with care.',
    '',
    'The next step is a short welcome call with one of the camp leads: a chance to meet, ask anything, and feel whether this is your tribe. Choose a time that suits you: ' + m.CALL_URL,
    '',
    'A word on places: the camp holds 50, and the first round is by invitation only. If you came without an invitation letter, you are on the waitlist, and the camp leads will finalise the remaining places by the end of January 2027.',
    '',
    'While you wait, help the dream take root. ' + m.SEED_LINE + ' It is the first step on a longer path, with the vision to build the AfrikaBurn temple in 2030. See it here: ' + m.SEED_URL,
    '',
  ].concat(welcomeWaysPlain_(), [
    '',
    m.HOPE_LINE,
    '',
    'Any questions, just reply to this email.',
    '',
    'With love,',
    'The Mahala camp leads',
    m.REPLY_TO,
  ]).join('\n');

  const html =
    '<div style="' + WELCOME_STYLE + '">' +
    '<p>Hi ' + welcomeEsc_(first) + ',</p>' +
    '<p>Thank you for answering the call. Your application to join Mahala at AfrikaBurn 2027 (26 April to 2 May, Tankwa Karoo) has landed safely, and the camp leads read every one with care.</p>' +
    '<p>The next step is a short welcome call with one of the camp leads: a chance to meet, ask anything, and feel whether this is your tribe.</p>' +
    '<p style="margin:24px 0"><a href="' + m.CALL_URL + '" style="' + WELCOME_BUTTON + '">Book your welcome call</a></p>' +
    '<p>A word on places: the camp holds 50, and the first round is by invitation only. If you came without an invitation letter, you are on the waitlist, and the camp leads will finalise the remaining places by the end of January 2027.</p>' +
    '<p>While you wait, help the dream take root. <b>' + welcomeLink_(m.SEED_URL, 'The Seed') + ' is an architectural exploration in sacred geometry, synergising sound, light, and space.</b> It is the first step on a longer path, with the vision to build the AfrikaBurn temple in 2030.</p>' +
    welcomeWaysHtml_() +
    '<p>' + m.HOPE_LINE + '</p>' +
    '<p>Any questions, just reply to this email.</p>' +
    '<p>With love,<br>The Mahala camp leads<br>' + welcomeLink_('mailto:' + m.REPLY_TO, m.REPLY_TO) + '</p>' +
    '</div>';

  return welcomeSend_(email, subject, plain, html);
}

/* ---------------------------------------------------------------- Helpers */

function welcomeSend_(email, subject, plain, html) {
  try {
    GmailApp.sendEmail(email, subject, plain, { htmlBody: html, name: WELCOME.FROM_NAME, replyTo: WELCOME.REPLY_TO });
    return true;
  } catch (err) {
    // Never let an email break the sign-up or the application itself.
    console.error('Welcome email failed for ' + email + ': ' + err);
    return false;
  }
}

function welcomeEsc_(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}


/** Sends one kind of welcome to one person, once, and logs it. kind is 'tribe' or 'camp'. */
function welcomeOnce_(kind, name, email, how) {
  email = String(email || '').trim().toLowerCase();
  if (!email || welcomeSkip_().indexOf(email) >= 0) return false;
  if (welcomeSent_()[email + '|' + kind]) return false;
  var ok = kind === 'camp' ? sendCampThanks_(name, email) : sendTribeWelcome_(name, email);
  if (ok) sheetFor_(SENT_SHEET, SENT_HEADERS, null, null).appendRow([new Date(), email, clean_(name), kind === 'camp' ? 'Camp thanks' : 'Tribe welcome', how || 'Automatic']);
  return ok;
}

/** Everything already sent, as "email|kind". */
function welcomeSent_() {
  var seen = {}, sheet = sheetFor_(SENT_SHEET, SENT_HEADERS, null, null);
  if (sheet.getLastRow() < 2) return seen;
  sheet.getRange(2, 2, sheet.getLastRow() - 1, 3).getValues().forEach(function (r) {
    seen[String(r[0]).trim().toLowerCase() + '|' + (r[2] === 'Camp thanks' ? 'camp' : 'tribe')] = true;
  });
  return seen;
}

/** Who has joined or applied and has not had a welcome yet: one email per person (camp thanks if they applied). */
function welcomeCatchUpList_() {
  var ss = SpreadsheetApp.openById(SHEET_ID), seen = welcomeSent_(), out = [], taken = {};
  var read = function (tab, headers, nameCol, kind) {
    var sheet = ss.getSheetByName(tab);
    if (!sheet || sheet.getLastRow() < 2) return;
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
    var ce = headers.indexOf('Email'), cn = headers.indexOf(nameCol);
    rows.forEach(function (r) {
      var email = String(r[ce] || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || welcomeSkip_().indexOf(email) >= 0 || taken[email]) return;
      taken[email] = true;   // camp applicants are read first, so each person gets one email
      if (seen[email + '|camp'] || seen[email + '|tribe']) return;
      out.push({ kind: kind, name: String(r[cn] || ''), email: email });
    });
  };
  read(APP_SHEET, APP_HEADERS, 'Name or playa name', 'camp');
  read(TRIBE_SHEET, TRIBE_HEADERS, 'Name they go by', 'tribe');
  return out;
}

function catchUpWelcomesDryRun() {
  var list = welcomeCatchUpList_();
  console.log(list.length + ' people would get a welcome now (nothing sent):');
  list.forEach(function (x) { console.log((x.kind === 'camp' ? 'Camp thanks   ' : 'Tribe welcome ') + x.email + '  ' + x.name); });
}

function catchUpWelcomesSend() {
  var list = welcomeCatchUpList_(), sent = 0;
  for (var i = 0; i < list.length; i++) {
    if (MailApp.getRemainingDailyQuota() < 5) { console.warn('Stopped for today: the daily email limit is nearly used. Run again tomorrow to send the rest.'); break; }
    if (welcomeOnce_(list[i].kind, list[i].name, list[i].email, 'Catch-up')) sent++;
    Utilities.sleep(1000);
  }
  console.log(sent + ' of ' + list.length + ' welcomes sent. Each one is logged in the Emails sent tab.');
}

/** Sends both welcomes to the account that runs this script, to see them before going live (not logged). */
function testWelcomes() {
  var me = Session.getActiveUser().getEmail();
  sendTribeWelcome_('Chris', me);
  sendCampThanks_('Chris', me);
}


/* ================================================================ Letters written by camp leads (added 18 Dec 2026)
   Mik's review of 17 Dec and Chris's ask of 18 Dec (Mahala OS T-339): a camp lead or the core team writes an invitation
   for someone they nominate in the member space (me.html). The page builds the same letter as the stewards' letter
   builder (Mahala OS operations/2027/invitations/build_letters.py), seals it in the browser with a key of its own, and
   posts here, type "invite":
     { token, mode: 'send' | 'share', format: 'email' | 'whatsapp', ref, ct, dear, name, email, by, link }
   token  the writer's sign-in to the member database, checked with the database before anything else happens; only
          the core team and camp leads (community_dashboard answers them) may write letters
   ref    the letter's id (12 letters and digits); ct its ciphertext. Neither the plain letter nor its key comes here
          except inside `link`, the letter's own link, which the Invitations tab keeps as it does for every letter
   mode   'send': love@ sends the nominee email (the stewards' Nominee template) with the writer in Cc
          'share': the writer sends it themselves (by email or WhatsApp); the row says so
   Every letter gets a row in the "Letters" tab (the ciphertext only, for GET ?letter=<ref>) and one in the Invitations
   tab, so the hourly push puts the nominee on the 2027 path under the writer, and the writer sees them in the member
   space. At most LETTERS_PER_DAY letters per writer per day. */

var LETTERS_SHEET = 'Letters';
var LETTERS_HEADERS = ['Timestamp', 'Letter ref', 'Sealed letter', 'Written by'];
var LETTERS_PER_DAY = 12;
// The member database's public address and anon key: public by design, the same as the site's site.js. Script
// properties MAHALA_URL and MAHALA_ANON_KEY win where they are set.
var MAHALA_URL_DEFAULT = 'https://jjoixjepznulbvbidclh.supabase.co';
var MAHALA_ANON_DEFAULT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impqb2l4amVwem51bGJ2YmlkY2xoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3ODEzNzgsImV4cCI6MjEwOTM1NzM3OH0.wBGoM7o6dhphxdGoJBuPUA_Hqv3_3fSGeGYWCqPWZSU';
var LETTER_INK = 'color:#8a4b1f;font-weight:bold';

/** GET ?letter=<ref>: the sealed letter, for wearemahala.com/letter/o/. Ciphertext only; the key never comes here. */
function letterFeed_(ref) {
  ref = String(ref || '');
  var out = { ok: false };
  if (/^[a-z0-9]{12}$/.test(ref)) {
    var cache = CacheService.getScriptCache(), hit = cache.get('letter-' + ref);
    letterOpened_(ref, cache);
    if (hit) out = { ok: true, ct: hit };
    else {
      var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(LETTERS_SHEET);
      var f = sh && sh.getRange('B:B').createTextFinder(ref).matchEntireCell(true).findNext();
      if (f) { var ct = String(sh.getRange(f.getRow(), 3).getValue() || ''); if (ct) { out = { ok: true, ct: ct }; if (ct.length < 90000) cache.put('letter-' + ref, ct, 21600); } }
    }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------------------------------------------------------------- the letter answers back (front end audit, move 4)
   A letter written on the site ends with three doors: Answer the call (the camp page), Send <writer> a word, and
   Not this season. The last two open wearemahala.com/letter/a/, which posts { type: 'invite', answer, ref, word }
   here. No account is asked: the letter's ref, which only its link carries, is the key.
   - "Not this season" is written into the Invitations tab's Reply column, so the hourly push moves the person to Not
     this year on the 2027 path and nobody chases them; the writer gets one short note.
   - A word is emailed to the writer from the camp inbox and is not kept anywhere in the sheet; the Reply column only
     says that one came. At most LETTER_WORDS a letter.
   - The first time a letter is fetched, the Letters tab's First opened column gets the day. The writer looking at their
     own letter counts too, so read it as "the link works and was opened", not as proof of who opened it. */
var LETTER_WORD_MAX = 500, LETTER_WORDS = 3;
var LETTER_COLS = { opened: 5, answer: 6, words: 7 };   // E, F, G of the Letters tab, after the four the letters are kept in
function letterCols_(sh) {
  if (String(sh.getRange(1, LETTER_COLS.opened).getValue() || '') === '') sh.getRange(1, LETTER_COLS.opened, 1, 3).setValues([['First opened', 'Answer', 'Words sent']]).setFontWeight('bold');
}
function letterRow_(sh, ref) {
  var f = sh && sh.getLastRow() > 1 ? sh.getRange('B:B').createTextFinder(ref).matchEntireCell(true).findNext() : null;
  return f ? f.getRow() : 0;
}
function letterOpened_(ref, cache) {
  try {
    if (cache.get('opened-' + ref)) return;
    cache.put('opened-' + ref, '1', 21600);
    var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(LETTERS_SHEET), row = letterRow_(sh, ref);
    if (!row) return;
    letterCols_(sh);
    var cell = sh.getRange(row, LETTER_COLS.opened);
    if (!cell.getValue()) cell.setValue(new Date());
  } catch (err) { console.warn('letter open not marked: ' + err); }
}
/** The Invitations row of a letter: its number, the header names, and the cells the answer needs. */
function letterInvite_(ref) {
  var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Invitations');
  if (!sh || sh.getLastRow() < 2) return null;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  var col = function (h) { return head.indexOf(h) + 1; };
  var rc = col('Letter ref'); if (!rc) return null;
  var f = sh.getRange(2, rc, sh.getLastRow() - 1, 1).createTextFinder(ref).matchEntireCell(true).findNext();
  if (!f) return null;
  var row = f.getRow(), get = function (h) { return col(h) ? String(sh.getRange(row, col(h)).getValue() || '').trim() : ''; };
  return { sh: sh, row: row, reply: col('Reply') || 15, dear: get('Dear') || get('Name'), by: get('Nominator'), writer: get('Nominator email (CC)'), to: get('Email (To)') };
}
function letterAnswer_(p) {
  var ref = String((p && p.ref) || ''), answer = p && p.answer === 'no' ? 'no' : p && p.answer === 'word' ? 'word' : '';
  var word = String((p && p.word) || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, LETTER_WORD_MAX);
  if (!/^[a-z0-9]{12}$/.test(ref) || !answer || (answer === 'word' && !word)) return { ok: false, error: 'incomplete' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var letters = SpreadsheetApp.openById(SHEET_ID).getSheetByName(LETTERS_SHEET), row = letterRow_(letters, ref);
    if (!row) return { ok: false, error: 'unknown' };
    letterCols_(letters);
    var inv = letterInvite_(ref), day = Utilities.formatDate(new Date(), 'Europe/Paris', 'd MMM');
    var was = String(letters.getRange(row, LETTER_COLS.answer).getValue() || ''), words = Number(letters.getRange(row, LETTER_COLS.words).getValue()) || 0;
    var writer = (inv && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inv.writer)) ? inv.writer : String(letters.getRange(row, 4).getValue() || '');
    var dear = (inv && inv.dear) || 'The person you wrote to', by = (inv && inv.by) || '';
    var replyCell = inv ? inv.sh.getRange(inv.row, inv.reply) : null, reply = replyCell ? String(replyCell.getValue() || '').trim() : '';
    if (answer === 'no') {
      if (/^Not this/.test(was)) return { ok: true, answer: 'no' };            // said once is enough
      letters.getRange(row, LETTER_COLS.answer).setValue('Not this season, ' + day);
      if (replyCell) replyCell.setValue('Not this season, ' + day);            // "Not this..." is what the 2027 path reads as not this year
      if (writer) {
        try { GmailApp.sendEmail(writer, dear + ' answered: not this season', [
          (by ? 'Dear ' + by + ',' : 'Hello,'),
          dear + ' opened the letter you wrote and answered "Not this season".',
          'That is a perfectly good answer. Please let it rest there: no reminders about camp 2027. Their place in the tribe stays just as it is.',
          'With love,\nMahala'].join('\n\n'), { name: 'Mahala' }); }
        catch (err) { console.warn('answer note failed: ' + err); }
      }
      return { ok: true, answer: 'no' };
    }
    if (words >= LETTER_WORDS) return { ok: false, error: 'quota' };
    if (!writer) return { ok: false, error: 'unknown' };
    var opts = { name: 'Mahala' };
    if (inv && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inv.to)) opts.replyTo = inv.to;   // a reply goes straight to them
    try { GmailApp.sendEmail(writer, dear + ' sent you a word', [
      (by ? 'Dear ' + by + ',' : 'Hello,'),
      dear + ' read the letter you wrote and sent you this:',
      word,
      (opts.replyTo ? 'Reply to this email and it goes straight to them.' : 'They came by a link you shared, so answer them where you sent it.'),
      'With love,\nMahala'].join('\n\n'), opts); }
    catch (err) { console.warn('word not sent: ' + err); return { ok: false, error: 'mail' }; }
    letters.getRange(row, LETTER_COLS.words).setValue(words + 1);
    if (!was) letters.getRange(row, LETTER_COLS.answer).setValue('Sent a word, ' + day);
    if (replyCell && (!reply || reply.indexOf('Bounced') === 0)) replyCell.setValue('Sent a word, ' + day);
    return { ok: true, answer: 'word' };
  } finally {
    lock.releaseLock();
  }
}

/** Who is asking: their confirmed address from the member database, and whether they are the core team or a camp lead. */
function letterWriter_(token) {
  if (!token || String(token).length > 4000) return null;
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('MAHALA_URL') || MAHALA_URL_DEFAULT, anon = props.getProperty('MAHALA_ANON_KEY') || MAHALA_ANON_DEFAULT;
  var head = { apikey: anon, Authorization: 'Bearer ' + token };
  var u = UrlFetchApp.fetch(url + '/auth/v1/user', { headers: head, muteHttpExceptions: true });
  if (u.getResponseCode() !== 200) return null;
  var user = JSON.parse(u.getContentText() || '{}');
  if (!user.email || !user.email_confirmed_at) return null;
  var d = UrlFetchApp.fetch(url + '/rest/v1/rpc/community_dashboard', { method: 'post', contentType: 'application/json', payload: '{}', headers: head, muteHttpExceptions: true });
  if (d.getResponseCode() !== 200) return null;
  var who = (JSON.parse(d.getContentText() || '{}') || {}).who || {};
  if (who.view !== 'core' && who.view !== 'lead') return null;
  return { email: String(user.email).toLowerCase(), id: user.id };
}

function submitInvite_(p) {
  // an answer to a letter comes through the same door as the letter itself (type 'invite', with answer set), so the
  // one routing line in doPost stays as it is for the other pull requests that change it
  if (p && p.answer) return letterAnswer_(p);
  var str = function (v, n) { return String(v === undefined || v === null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, n); };
  var dear = str(p.dear, 40), name = str(p.name, 80) || dear, by = str(p.by, 60), email = str(p.email, 120).toLowerCase();
  var ref = str(p.ref, 12), ct = String(p.ct || ''), link = str(p.link, 400), mode = p.mode === 'send' ? 'send' : 'share';
  var format = p.format === 'whatsapp' ? 'whatsapp' : 'email';
  if (!dear || !by || !/^[a-z0-9]{12}$/.test(ref) || !/^[A-Za-z0-9_-]{40,120000}$/.test(ct)) return { ok: false, error: 'incomplete' };
  if (link.indexOf('https://wearemahala.com/letter/o/?r=' + ref + '#k=') !== 0) return { ok: false, error: 'incomplete' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'email' };
  if (mode === 'send' && !email) return { ok: false, error: 'email' };
  var w = letterWriter_(p.token);
  if (!w) return { ok: false, error: 'signin' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var letters = sheetFor_(LETTERS_SHEET, LETTERS_HEADERS, null, null), now = new Date();
    var rows = letters.getLastRow() > 1 ? letters.getRange(2, 1, letters.getLastRow() - 1, 4).getValues() : [];
    var today = rows.filter(function (r) { return r[3] === w.email && r[0] instanceof Date && now - r[0] < 864e5; }).length;
    if (today >= LETTERS_PER_DAY) return { ok: false, error: 'quota' };
    var known = rows.filter(function (r) { return r[1] === ref; })[0];
    if (known) {
      // a letter is sealed once. The one thing allowed again: the writer shared it first (WhatsApp or a copy) and now
      // wants the camp inbox to email the same letter. Only its own writer, only once (Chris, 18 Dec 2026).
      if (known[3] !== w.email) return { ok: false, error: 'again' };
      // the same writer sharing the very same sealed letter again (the first answer was lost on the way back): fine
      if (mode !== 'send') return known[2] === ct ? { ok: true, ref: ref, sent: false, cc: w.email } : { ok: false, error: 'again' };
      return emailSharedLetter_(ref, email, dear, by, link, w, now);
    }
    letters.appendRow([now, ref, ct, w.email]);
    if (ct.length < 90000) CacheService.getScriptCache().put('letter-' + ref, ct, 21600);

    var mail = inviteMail_(dear, by, link, mode === 'send');
    // a shared letter counts as sent when the writer takes it to send (love@'s Sent folder will not show it)
    if (mode === 'send') {
      // if the email cannot go, the letter is not kept: the writer can try again and is never told it "already went"
      try { GmailApp.sendEmail(email, mail.subject, mail.text, { htmlBody: mail.html, cc: w.email, name: 'Mahala' }); }
      catch (err) {
        console.warn('invite email failed: ' + err);
        letters.deleteRow(letters.getLastRow());
        CacheService.getScriptCache().remove('letter-' + ref);
        return { ok: false, error: 'mail' };
      }
    }
    var sent = now;
    inviteRow_({ name: clean_(name), dear: clean_(dear), email: email, by: clean_(by), cc: w.email, subject: mail.subject, link: link, ref: ref,
      sent: sent, note: 'Written on the site by ' + clean_(by) + '. ' + (mode === 'send' ? 'Sent from the camp inbox, ' + by + ' in Cc.'
        : format === 'whatsapp' ? by + ' shares it on WhatsApp themselves.' : by + ' sends the email themselves.') });
    return { ok: true, ref: ref, sent: mode === 'send', cc: w.email };
  } finally {
    lock.releaseLock();
  }
}

/** The camp inbox emails a letter its writer already shared (WhatsApp or a copy), once, and its Invitations row says so. */
function emailSharedLetter_(ref, email, dear, by, link, w, now) {
  var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Invitations');
  if (!sh || sh.getLastRow() < 2) return { ok: false, error: 'again' };
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  var cRef = head.indexOf('Letter ref'), cNote = head.indexOf('Review notes'), cTo = head.indexOf('Email (To)'), cSent = head.indexOf('Invite sent');
  if (cRef < 0 || cNote < 0) return { ok: false, error: 'again' };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  for (var i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][cRef]) !== ref) continue;
    var note = String(vals[i][cNote] || '');
    if (/sent from the camp inbox/i.test(note)) return { ok: false, error: 'again' };
    if (link.indexOf('https://wearemahala.com/letter/o/?r=' + ref + '#k=') !== 0) return { ok: false, error: 'incomplete' };
    var mail = inviteMail_(dear, by, link, true);
    try { GmailApp.sendEmail(email, mail.subject, mail.text, { htmlBody: mail.html, cc: w.email, name: 'Mahala' }); }
    catch (err) { console.warn('invite email failed: ' + err); return { ok: false, error: 'mail' }; }
    var r = i + 2;
    sh.getRange(r, cNote + 1).setValue(note + ' Then sent from the camp inbox, ' + by + ' in Cc.');
    if (cTo >= 0 && !vals[i][cTo]) sh.getRange(r, cTo + 1).setValue(email);
    if (cSent >= 0) sh.getRange(r, cSent + 1).setValue(Utilities.formatDate(now, 'Europe/Paris', 'EEE d MMM, HH:mm'));
    return { ok: true, ref: ref, sent: true, cc: w.email };
  }
  return { ok: false, error: 'again' };
}

/** The nominee email, as the stewards' invitations.gs writes it for a Nominee (the writer in Cc). */
function inviteMail_(dear, by, link, cc) {
  var subject = dear + ', ' + by + ' asked us to write to you';
  var paras = [
    'Dear ' + dear + ',',
    by + ' told us a few things about you that we could not keep to ourselves. So we have made you something.',
    'If you can, make a cup of tea, light a candle, and give it a few unhurried minutes. Let yourself be carried into a story that is still being written, one that begins in the desert in 2027. And if this is a busy moment, open it wherever you are. It will meet you there.',
    '{SEAL}',
    'When you reach the end, answer the call and confirm your spot. Places are limited to 50.',
    cc ? by + ' is copied in, so if you have any questions, just reply and you will reach us both. And if this is not your season, "not this time" is a perfectly good answer.'
       : 'If you have any questions, just reply to this email. And if this is not your season, "not this time" is a perfectly good answer.',
    'With love,\nMahala\nA community of temple builders'
  ];
  var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var html = paras.map(function (x) {
    if (x === '{SEAL}') return '<div><a href="' + esc(link) + '" style="' + LETTER_INK + '">Break the seal</a></div>';
    return '<div>' + esc(x).replace(/\n/g, '<br>') + '</div>';
  }).join('<div><br></div>');
  var text = paras.map(function (x) { return x === '{SEAL}' ? 'Break the seal: ' + link : x; }).join('\n\n');
  return { subject: subject, text: text, html: html };
}

/** One row in the Invitations tab, by its own column names, with the formula columns carried down from the row above. */
function inviteRow_(d) {
  var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Invitations');
  if (!sh) return;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  var row = head.map(function () { return ''; });
  var put = function (h, v) { var i = head.indexOf(h); if (i >= 0) row[i] = v; };
  put('Send day', Utilities.formatDate(new Date(), 'Europe/Paris', 'EEE d MMM'));
  put('Group', 'Nominee'); put('Name', d.name); put('Dear', d.dear); put('Email (To)', d.email);
  put('Nominator', d.by); put('Nominator email (CC)', d.cc); put('Subject', d.subject);
  put('Letter link', d.link); put('Letter ref', d.ref); put('Letter approved', 'Written by ' + d.by);
  put('Review notes', d.note);
  if (d.sent) put('Invite sent', Utilities.formatDate(d.sent, 'Europe/Paris', 'EEE d MMM, HH:mm'));
  var at = sh.getLastRow() + 1;
  sh.getRange(at, 1, 1, row.length).setValues([row]);
  if (at > 2) {
    var above = sh.getRange(at - 1, 1, 1, row.length).getFormulasR1C1()[0];
    above.forEach(function (f, i) { if (f && !row[i]) sh.getRange(at, i + 1).setFormulaR1C1(f); });
  }
}

/** Run once from the editor after pasting the 18 Dec 2026 version: Google asks the owner to allow the two new things the
    letters need (reaching the member database to check who is writing, and sending the letter email). Changes nothing. */
function authorizeLetters() {
  UrlFetchApp.fetch(MAHALA_URL_DEFAULT + '/auth/v1/health', { headers: { apikey: MAHALA_ANON_DEFAULT }, muteHttpExceptions: true });
  GmailApp.getAliases();
  console.log('Letters are authorised.');
}


/* ================================================================ The events calendar, kept on the website (added 18 Dec 2026)
   Chris, 18 Dec: camp leads and the core team manage events in the member space (me.html, eventsdesk.js), and the site
   writes the "Mahala events calendar" sheet, not the other way round. The sheet stays the record (and the hourly feed above
   still builds the public calendar from it), but nobody needs to open it. The page posts here, type "events":
     { token, action: 'list' }                    every row, internal columns too, for the people who may edit
     { token, action: 'save', event: {...} }      one event: updates the row with that id, or adds a new row
     { token, action: 'cancel', id }              sets Status to cancelled (the row stays, and can be brought back)
     { key, action: 'sync' }                      no sign-in: the hourly read for Basecamp's Gather (eventsSync_)
   token  the member database sign-in, checked as for letters: only the core team and camp leads get past it.
   Every write notes who and when in the "Updated by" and "Updated" columns (added at the end if missing) and clears the
   feed's five minute cache, so the hourly sync picks the change up. Nothing here is ever deleted. */

var EV_FIELDS = [   // the page's name, the sheet's column, and whether the public may see it
  ['date', 'Date'], ['end', 'End'], ['time', 'Time'], ['title', 'Title (internal)'], ['pub', 'Public'], ['ptitle', 'Public title'],
  ['kind', 'Kind'], ['status', 'Status'], ['pwhere', 'Public where'], ['blurb', 'Blurb (public)'], ['question', 'Question (talks)'],
  ['tickets', 'Tickets or join link'], ['where', 'Where (internal)'], ['lead', 'Lead'], ['notes', 'Note (internal)'], ['id', 'ID'],   // the sheet's own column; 'Notes' never matched, so notes were dropped until 30 Dec 2026
  // the events assistant (18 Dec 2026): who leads, who helps, and what is done
  ['leademail', 'Lead email'], ['crew', 'Support crew'], ['crewemails', 'Crew emails'], ['checks', 'Checklist done']
];
var EV_KINDS = ['gathering', 'talk', 'build', 'burn', 'scouting', 'meeting', 'letter', 'deadline', 'comms', 'pause'];
var EV_STATUS = ['proposed', 'sounding', 'agreed', 'fixed', 'cancelled'];
var EV_WRITES_PER_DAY = 80;

function eventsDesk_(p) {
  if (p.action === 'tasks') return gcalTasks_(p);   // Basecamp's dated steps, for the "Mahala tasks" Google calendar
  if (p.action === 'sync') return eventsSync_(p);   // Mahala OS reads the calendar for Basecamp's Gather, with its own key
  var w = letterWriter_(p.token);
  if (!w) return { ok: false, error: 'signin' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var t = evTable_();
    if (p.action === 'list') return { ok: true, events: evRows_(t), kinds: EV_KINDS, statuses: EV_STATUS, by: w.email };
    var props = PropertiesService.getScriptProperties(), key = 'evw-' + w.email + '-' + Utilities.formatDate(new Date(), 'Africa/Johannesburg', 'yyyyMMdd');
    var n = Number(props.getProperty(key) || 0);
    if (n >= EV_WRITES_PER_DAY) return { ok: false, error: 'quota' };
    var out;
    if (p.action === 'save') out = evSave_(t, p.event || {}, w.email);
    else if (p.action === 'cancel') out = evSave_(t, { id: String(p.id || ''), status: 'cancelled', _only: ['status'] }, w.email);
    else return { ok: false, error: 'action' };
    if (out.ok) {
      props.setProperty(key, String(n + 1));
      CacheService.getScriptCache().remove('events-feed');
      out.events = evRows_(evTable_());
    }
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** The whole calendar for Mahala OS, once an hour, so Basecamp's Gather shows the same events (30 Dec 2026, T-345):
      { type: 'events', action: 'sync', key }
    key is the script property EVENTS_SYNC_KEY, 32 characters or more, known only here and to the private repo's
    hourly job; without the property this door stays shut. It changes no event. Email addresses never travel: not the lead's,
    not the crew's, not who changed a row last. `done` and `of` say how far each checklist is. */
function syncKey_(key) {
  var want = String(PropertiesService.getScriptProperties().getProperty('EVENTS_SYNC_KEY') || '');
  return want.length >= 32 && String(key || '') === want;
}
function eventsSync_(p) {
  if (!syncKey_(p.key)) return { ok: false, error: 'key' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);   // a row typed straight into the sheet gets its id here
  var t, rows;
  try { t = evTable_(); rows = evRows_(t); } finally { lock.releaseLock(); }
  var last = t.sh.getLastRow(), extra = {};
  ['Tasks', 'Weight'].forEach(function (h) {
    var c = t.head.indexOf(h);
    if (c >= 0 && last > 1) extra[h] = t.sh.getRange(2, c + 1, last - 1, 1).getValues();
  });
  var KEEP = ['id', 'date', 'end', 'time', 'title', 'pub', 'ptitle', 'kind', 'status', 'pwhere', 'blurb', 'question', 'tickets', 'where', 'lead', 'crew', 'notes'];
  return { ok: true, events: rows.map(function (e) {
    var o = {}, list = (EV_CHECKS[e.kind] || []).map(function (c) { return c[0]; });
    KEEP.forEach(function (k) { var x = e[k] === undefined ? '' : e[k]; o[k] = typeof x === 'string' ? x.replace(/[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/g, '[contact removed]') : x; });
    o.done = list.filter(function (k) { return e.checks.indexOf(k) >= 0; }).length; o.of = list.length;
    o.tasks = extra.Tasks ? String(extra.Tasks[e.row - 2][0] || '') : '';
    o.weight = extra.Weight ? String(extra.Weight[e.row - 2][0] || '') : '';
    return o;
  }) };
}

/** The events sheet, its header and where each field sits; adds ID, Updated by and Updated columns if they are missing. */
function evTable_() {
  var ss = SpreadsheetApp.openById(EVENTS_SHEET_ID), sh = ss.getSheets()[0];
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(function (h) { return String(h).trim(); });
  ['ID', 'Updated by', 'Updated', 'Lead email', 'Support crew', 'Crew emails', 'Checklist done', 'Reminders sent', 'Calendar event'].forEach(function (h) {
    if (head.indexOf(h) < 0) { head.push(h); sh.getRange(1, head.length).setValue(h); }
  });
  var col = {};
  EV_FIELDS.forEach(function (f) { col[f[0]] = head.indexOf(f[1]); });
  col.by = head.indexOf('Updated by'); col.at = head.indexOf('Updated');
  return { sh: sh, tz: ss.getSpreadsheetTimeZone(), head: head, col: col };
}

/** Every row as the page shows it. A row without an ID gets one now, so it can be edited. */
function evRows_(t) {
  var last = t.sh.getLastRow();
  if (last < 2) return [];
  var values = t.sh.getRange(2, 1, last - 1, t.head.length).getValues(), out = [];
  var day = function (v) { if (v instanceof Date) return Utilities.formatDate(v, t.tz, 'yyyy-MM-dd'); v = String(v || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; };
  var clock = function (v) { if (v instanceof Date) return Utilities.formatDate(v, t.tz, 'HH:mm'); return String(v || '').trim(); };
  values.forEach(function (r, i) {
    var get = function (k) { var c = t.col[k]; return c < 0 || r[c] === null || r[c] === undefined ? '' : r[c]; };
    var title = String(get('title') || get('ptitle')).trim(), date = day(get('date'));
    if (!title && !date) return;   // an empty line
    var id = String(get('id')).trim();
    if (!id) { id = evNewId_(title || 'event', date); t.sh.getRange(i + 2, t.col.id + 1).setValue(id); }
    var e = { row: i + 2, id: id };
    EV_FIELDS.forEach(function (f) {
      var k = f[0]; if (k === 'id') return;
      var v = get(k);
      e[k] = k === 'date' || k === 'end' ? day(v) : k === 'time' ? clock(v) : k === 'pub' ? (v === true || String(v).toUpperCase() === 'TRUE')
        : String(v).trim();
    });
    e.kind = String(e.kind || '').toLowerCase(); e.status = String(e.status || '').toLowerCase();
    e.checks = String(e.checks || '').split(',').filter(String);
    if (t.col.by >= 0) e.by = String(r[t.col.by] || '');
    if (t.col.at >= 0) e.at = r[t.col.at] instanceof Date ? Utilities.formatDate(r[t.col.at], t.tz, 'd MMM, HH:mm') : String(r[t.col.at] || '');
    out.push(e);
  });
  out.sort(function (a, b) { return (a.date || '9999').localeCompare(b.date || '9999') || String(a.time).localeCompare(String(b.time)); });
  return out;
}

function evNewId_(title, date) {
  var slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'event';
  return 'ev-' + slug + '-' + (date ? date.slice(2, 7).replace('-', '') : '') + Math.random().toString(36).slice(2, 5);
}

/** Checks one event from the page and writes it: the row with its id, or a new row at the bottom. */
function evSave_(t, e, who) {
  var str = function (v, n) { return String(v === undefined || v === null ? '' : v).replace(/\r/g, '').trim().slice(0, n); };
  var line = function (v, n) { return str(v, n).replace(/\s*\n\s*/g, ' '); };
  var only = e._only || null, v = {};
  v.date = str(e.date, 10); v.end = str(e.end, 10); v.time = line(e.time, 10).toLowerCase();
  v.title = line(e.title, 120); v.ptitle = line(e.ptitle, 120); v.pub = e.pub === true && String(e.kind || '').toLowerCase() !== 'letter';   // campaign letters never go public
  v.kind = line(e.kind, 20).toLowerCase(); v.status = line(e.status, 20).toLowerCase();
  v.pwhere = line(e.pwhere, 160); v.where = line(e.where, 200); v.blurb = str(e.blurb, 1200); v.question = line(e.question, 300);
  v.tickets = line(e.tickets, 400); v.lead = line(e.lead, 120); v.notes = str(e.notes, 2000);
  var mails = function (x, n) { return line(x, 600).toLowerCase().split(/[\s,;]+/).filter(String).slice(0, n); };
  var MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  v.leademail = mails(e.leademail, 1).join(''); v.crew = line(e.crew, 300); v.crewemails = mails(e.crewemails, 12).join(', ');
  v.checks = (Array.isArray(e.checks) ? e.checks : []).map(function (k) { return String(k).replace(/[^a-z]/g, '').slice(0, 20); }).filter(String).slice(0, 20).join(',');
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  if (!only) {
    if (!DAY.test(v.date)) return { ok: false, error: 'date' };
    if (v.end && (!DAY.test(v.end) || v.end < v.date)) return { ok: false, error: 'end' };
    if (v.time && !/^(\d{2}:\d{2}|morning|afternoon|evening)$/.test(v.time)) return { ok: false, error: 'time' };
    if (!v.title) return { ok: false, error: 'title' };
    if (!/^[a-z]{3,20}$/.test(v.kind)) return { ok: false, error: 'kind' };   // the page offers EV_KINDS; an older word in the sheet still saves
    if (v.tickets && !/^https:\/\//.test(v.tickets)) return { ok: false, error: 'tickets' };
    if (v.leademail && !MAIL.test(v.leademail)) return { ok: false, error: 'leademail' };
    if (v.crewemails && !v.crewemails.split(', ').every(function (m) { return MAIL.test(m); })) return { ok: false, error: 'crewemails' };
  }
  if (!/^[a-z ]{3,20}$/.test(v.status)) return { ok: false, error: 'status' };
  var id = str(e.id, 60), at = 0;
  if (id) {
    var ids = t.sh.getLastRow() > 1 ? t.sh.getRange(2, t.col.id + 1, t.sh.getLastRow() - 1, 1).getValues() : [];
    for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) { at = i + 2; break; }
    if (!at) return { ok: false, error: 'gone' };
  } else {
    if (only) return { ok: false, error: 'gone' };
    id = evNewId_(v.title, v.date); at = t.sh.getLastRow() + 1;
    t.sh.getRange(at, t.col.id + 1).setValue(id);
  }
  var put = function (k, val) { var c = t.col[k]; if (c >= 0) t.sh.getRange(at, c + 1).setValue(val); };
  EV_FIELDS.forEach(function (f) {
    var k = f[0]; if (k === 'id' || (only && only.indexOf(k) < 0)) return;
    if (t.col[k] < 0) return;   // a column this sheet does not have stays out
    if (k === 'notes' && !v.notes && !e.notes0) return;   // a page that never showed the notes cannot empty them
    if (k === 'pub') put(k, v.pub);
    else if (k === 'date' || k === 'end') put(k, v[k] ? Utilities.parseDate(v[k], t.tz, 'yyyy-MM-dd') : '');   // a real date, as the leads typed them
    else put(k, k === 'tickets' ? v[k] : clean_(v[k]));
  });
  if (t.col.by >= 0) t.sh.getRange(at, t.col.by + 1).setValue(who);
  if (t.col.at >= 0) t.sh.getRange(at, t.col.at + 1).setValue(new Date());
  return { ok: true, id: id };
}

/** Run once from the editor to see the calendar as the page will: no sign-in, changes nothing but missing IDs. */
function testEventsDesk() {
  var rows = evRows_(evTable_());
  console.log(rows.length + ' events. First: ' + JSON.stringify(rows[0]));
}


/* ---------------------------------------------------------------- The look of the assistants' emails
   Chris, 30 Dec 2026: every Mahala email opens and closes with the lotus logo. The assistants write plain text; mailHtml_()
   turns that same text into the version with the logo, so the two never say different things. "Words: https://..." at the
   end of a line becomes a link on the words. */
var MAIL_LOGO = 'https://wearemahala.com/assets/letter-2/card-foot.jpg', MAIL_SITE = 'https://wearemahala.com/';

function mailEsc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function mailLine_(line) {
  var a = function (u, words) { return '<a href="' + u + '" style="color:#8a1f4d">' + words + '</a>'; };
  var m = line.match(/^(.*?)([^.:?!]+): (https?:\/\/\S+)$/);
  if (m) return mailEsc_(m[1]) + (/^\s/.test(m[2]) ? ' ' : '') + a(mailEsc_(m[3]), mailEsc_(m[2].trim()));
  return mailEsc_(line).replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, function (u) { return a(u, u); });
}
function mailBody_(text) {
  return String(text).split('\n\n').map(function (para) {
    var share = para.indexOf(ASSIST_SHARE) === 0;   // the WhatsApp text sits in its own box, easy to copy
    var html = para.split('\n').map(function (line, i) {
      var pad = line.match(/^ */)[0].length, item = line.match(/^ *- (.*)$/), out = mailLine_(item ? item[1] : line.trim());
      if (share && i) return '<div style="margin:8px 0 0;padding:14px 18px;background-color:#f3ede4;border-radius:14px">' + out + '</div>';
      if (item) return '<div style="margin:6px 0 0;padding-left:20px;text-indent:-14px"><span style="color:#8a1f4d">&#8226;</span>&nbsp; ' + out + '</div>';
      return '<div' + (pad ? ' style="padding-left:20px"' : '') + '>' + out + '</div>';
    }).join('');
    return '<div style="margin:0 0 18px">' + html + '</div>';
  }).join('');
}
function mailFrame_(inner) {
  var logo = '<tr><td bgcolor="#F3EDE4" style="background-color:#F3EDE4;padding:0;line-height:0"><a href="' + MAIL_SITE + '"><img src="' + MAIL_LOGO +
    '" width="600" alt="Mahala" style="display:block;width:100%;max-width:600px;height:auto;border:0"></a></td></tr>';
  return '<table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse"><tbody>' + logo +
    '<tr><td bgcolor="#fffdf8" style="background-color:#fffdf8;padding:32px 32px 16px;font-family:Georgia,serif;font-size:17px;line-height:1.6;color:#2a211a">' + inner + '</td></tr>' + logo +
    '<tr><td bgcolor="#F3EDE4" align="center" style="background-color:#F3EDE4;padding:0 32px 26px;text-align:center;font-family:Jost,Avenir,Helvetica,Arial,sans-serif;font-size:13px"><a href="' + MAIL_SITE + '" style="color:#8a1f4d">wearemahala.com</a></td></tr></tbody></table>';
}
function mailHtml_(text) { return mailFrame_(mailBody_(text)); }
/** The dry run's one email to love@: every message that would have gone, looking as it would look. */
function mailDryHtml_(intro, items, end) {
  return mailFrame_(mailBody_(intro) + items.map(function (x) {
    return '<div style="margin:26px 0 16px;padding:12px 0 0;border-top:2px solid #8a1f4d;font-family:Jost,Avenir,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#6b5d50">To: ' +
      mailEsc_(x.to) + '<br>Subject: <b style="color:#15110e">' + mailEsc_(x.mail.subject) + '</b></div>' + mailBody_(x.mail.body);
  }).join('') + '<div style="margin:26px 0 0;padding:16px 0 0;border-top:2px solid #8a1f4d"></div>' + mailBody_(end));
}


/* ================================================================ The events assistant (added 18 Dec 2026)
   Chris, 18 Dec: an assistant that keeps each event's lead and support crew on track, as automatic as it can be.
   Each event in the calendar (eventsdesk.js) can carry a lead and their email, the support crew and their emails,
   and a short checklist that depends on the kind of event (EV_CHECKS). Once a day, eventsAssistantDaily():
     14, 7 and 2 days before   the lead gets a reminder from love@: when and where, who is on the crew, what is still
                               open on the checklist, a WhatsApp text to paste, and the link to the calendar
     2 days before             the crew get the time, the place, the lead's name and what the event is
     the day after             the lead is asked how it went and for photos
     Mondays                   the core team (ASSISTANT_DIGEST, else love@) get the weeks ahead: events without a lead or
                               a crew, and checklists running late
     with calendar invites on  lead and crew get a Google Calendar invite from love@, kept in step with the date
   Script property ASSISTANT_MODE: 'off' (the default: nothing runs), 'dry' (nothing is sent to anyone; love@ gets one
   email listing what would have gone, and the log tab shows it), 'on' (it sends). ASSISTANT_CALENDAR = 'on' adds the
   invites. Every message sent is noted in the row's "Reminders sent", so nothing goes twice, and in the events sheet's
   "Assistant log" tab. Cancelled events, pauses, deadlines and comms rows are left alone.
   Install the daily run once from the editor with installEventsAssistant(). */

var EV_CHECKS = {   // the checklist for each kind of event; the page (eventsdesk.js) has the same list
  gathering: [['venue', 'Venue confirmed'], ['tickets', 'Tickets or RSVP live'], ['post', 'Posted on socials'], ['crew', 'Crew briefed'], ['gear', 'Gear and sound packed']],
  talk: [['guest', 'Guest confirmed'], ['link', 'Join link set'], ['post', 'Posted on socials'], ['questions', 'Questions gathered']],
  build: [['site', 'Site confirmed'], ['tools', 'Tools and materials ready'], ['crew', 'Crew briefed'], ['food', 'Food sorted'], ['filmed', 'Filmed, with everyone\'s yes'], ['post', 'Posted on socials']],
  scouting: [['route', 'Route and timing set'], ['transport', 'Transport sorted'], ['crew', 'Crew briefed']],
  meeting: [['agenda', 'Agenda shared'], ['link', 'Join link set']],
  burn: [['crew', 'Crew briefed'], ['gear', 'Gear packed'], ['transport', 'Transport sorted']],
  letter: [['pack', 'Fortnight pack drafted'], ['approved', 'Pack approved'], ['scheduled', 'Letter scheduled'], ['posts', 'Posts scheduled'],
    ['whatsapp', 'WhatsApp community message sent'], ['backabuddy', 'BackaBuddy update posted'], ['film', 'YouTube film up (or none this time)']]
};
/* Campaign letters (Chris, 18 Dec 2026: "keep us on track with reminders ahead of time, like the events"). A row of kind
   'letter' is one of The Seed's fortnightly letters, on the Sunday it goes out; its lead is whoever carries that letter,
   its crew the people who read and approve the pack. Instead of 14, 7 and 2 days, a letter has its own rhythm:
     10 days before   the lead: the pack (letter, posts, WhatsApp and BackaBuddy texts) should be drafted this week
     3 days before    the lead: approve the pack and schedule the letter; the crew: please read the pack today
     1 day before     the lead: is the letter scheduled, are the posts scheduled, the WhatsApp text ready
     on the day       the lead: the letter goes out this morning; send the WhatsApp message and post the BackaBuddy update
     the day after    the lead: replies to answer, and the letter's numbers
   Letters are never public: leave "Show on the website" unticked. Everything else (dry run, the log, the Monday digest,
   nothing sent twice) is the same as for events. */
var LETTER_DAYS = [10, 3, 1, 0];
var CAMPAIGN_HOME = 'https://wearemahala.com/basecamp.html#campaign';
var CAMP_TZ = 'Africa/Johannesburg';   // the assistant's days and hours, whatever time zone the events sheet is set to
var ASSIST_SKIP = ['pause', 'deadline', 'comms'];
var ASSIST_HOME = 'https://wearemahala.com/me.html#space';
var ASSIST_SHARE = 'A line to share on WhatsApp, ready to paste:';
var ASSIST_BYE = 'With you in the dust and the dance,\nMahala';

function assistProps_() {
  var p = PropertiesService.getScriptProperties();
  return { mode: String(p.getProperty('ASSISTANT_MODE') || 'off').toLowerCase(), calendar: String(p.getProperty('ASSISTANT_CALENDAR') || '').toLowerCase() === 'on',
    digest: String(p.getProperty('ASSISTANT_DIGEST') || 'love@wearemahala.com') };
}

/** The daily run. Safe to run by hand: in 'off' it does nothing, in 'dry' it sends only love@ a list. */
function eventsAssistantDaily() {
  var cfg = assistProps_();
  if (cfg.mode !== 'dry' && cfg.mode !== 'on') { console.log('Events assistant is off (script property ASSISTANT_MODE).'); return; }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var t = evTable_(), events = evRows_(t), tz = CAMP_TZ;
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var days = function (d) { return Math.round((Utilities.parseDate(d, tz, 'yyyy-MM-dd') - Utilities.parseDate(today, tz, 'yyyy-MM-dd')) / 864e5); };
    var sentCol = t.head.indexOf('Reminders sent'), outbox = [];
    events.forEach(function (e) {
      if (!e.date || e.status === 'cancelled' || ASSIST_SKIP.indexOf(e.kind) >= 0) return;
      var n = days(e.date), after = days(e.end || e.date);
      var done = String(sentCol >= 0 ? t.sh.getRange(e.row, sentCol + 1).getValue() : '').split(',').filter(String);
      var want = function (key, to, mail) { if (to && done.indexOf(key) < 0) outbox.push({ e: e, key: key, to: to, mail: mail, done: done }); };
      if (e.kind === 'letter') {
        LETTER_DAYS.forEach(function (d, i) { var next = i + 1 < LETTER_DAYS.length ? LETTER_DAYS[i + 1] : -1; if (n <= d && n > next) want('W' + d, e.leademail, assistLetterMail_(e, d, n, tz)); });
        if (n <= 3 && n >= 1 && e.crewemails) want('WC3', e.crewemails, assistLetterCrewMail_(e, n, tz));
        if (after === -1) want('WA1', e.leademail, assistLetterAfterMail_(e));
        return;
      }
      [14, 7, 2].forEach(function (d) { if (n <= d && n > (d === 14 ? 7 : d === 7 ? 2 : -1)) want('L' + d, e.leademail, assistLeadMail_(e, n, tz)); });
      if (n <= 2 && n >= 0 && e.crewemails) want('C2', e.crewemails, assistCrewMail_(e, tz));
      if (after === -1) want('A1', e.leademail, assistAfterMail_(e));
      if (cfg.calendar && cfg.mode === 'on' && !gcalCal_('GCAL_EVENTS') &&   // the shared Google calendar takes the place of the invites
        n >= 0 && (e.leademail || e.crewemails)) assistCalendar_(t, e);
    });
    var monday = Utilities.formatDate(new Date(), tz, 'u') === '1';
    var props = PropertiesService.getScriptProperties();
    var digest = monday && props.getProperty('ASSISTANT_DIGEST_SENT') !== today ? assistDigest_(events, days) : null;
    if (digest && cfg.mode === 'on') props.setProperty('ASSISTANT_DIGEST_SENT', today);
    assistSend_(t, outbox, digest, cfg, today);
  } finally {
    lock.releaseLock();
  }
}

function assistWhen_(e, tz) {
  var f = function (d) { return Utilities.formatDate(Utilities.parseDate(d, tz, 'yyyy-MM-dd'), tz, 'EEEE d MMMM'); };
  return f(e.date) + (e.end && e.end !== e.date ? ' to ' + f(e.end) : '') + (e.time ? ', ' + e.time : '');
}
function assistOpen_(e) {
  var list = EV_CHECKS[e.kind] || [];
  return list.filter(function (c) { return e.checks.indexOf(c[0]) < 0; }).map(function (c) { return c[1]; });
}
function assistLeadMail_(e, n, tz) {
  var open = assistOpen_(e), when = assistWhen_(e, tz), where = e.where || e.pwhere || 'place still to be set';
  var name = e.title || e.ptitle, first = String(e.lead || '').split(' ')[0] || 'there';
  var wa = name + ': ' + when + ' at ' + (e.pwhere || where) + '. ' + (e.blurb || '') + (e.tickets ? ' ' + e.tickets : '');
  var lines = [
    'Hello ' + first + ',',
    (n <= 0 ? 'The day is here. ' : n <= 2 ? 'Can you hear the drums? They are close now. ' : n <= 7 ? 'A small wind from the events calendar: something is stirring. ' : 'A seed you planted in the events calendar has begun to stir. ') +
      name + (n <= 0 ? ' is today' : n === 1 ? ' arrives tomorrow' : ' arrives in ' + n + ' days') + ': ' + when + ', ' + where + '.',
    e.crew ? 'Walking beside you: ' + e.crew + '.' : 'No one is walking beside you on the crew yet. If you would like a hand, send a call out in the leads group.',
    open.length ? 'A few things still want tending before the magic can happen:\n' + open.map(function (x) { return '  - ' + x; }).join('\n') : 'Everything on the checklist is done. The stage is set, and the stars can do the rest.',
    'Tick things off or change the details in the events calendar: ' + ASSIST_HOME,
    ASSIST_SHARE + '\n' + wa.trim(),
    'Thank you for holding this one with care.',
    ASSIST_BYE
  ];
  return { subject: name + (n <= 0 ? ' is today' : n === 1 ? ' arrives tomorrow' : ': ' + n + ' days to go'), body: lines.join('\n\n') };
}
// The letter reminders: what to do at each stage, what is still open, and where to tick it off
function assistLetterMail_(e, stage, n, tz) {
  var open = assistOpen_(e), name = e.title || e.ptitle, first = String(e.lead || '').split(' ')[0] || 'there';
  var when = Utilities.formatDate(Utilities.parseDate(e.date, tz, 'yyyy-MM-dd'), tz, 'EEEE d MMMM');
  var todo = {
    10: 'This week the fortnight pack takes shape: the letter (about 400 words), four or five posts, the WhatsApp texts and the BackaBuddy update, each with the latest total from the website. If the pack has not found you yet, ask Claude in the Mahala project for it.',
    3: 'Today or tomorrow: read the pack, change any words that want changing, give it your yes, and schedule the letter for ' + when + ' morning.' + (e.crew ? ' ' + e.crew + ' will read it too.' : ''),
    1: 'Tomorrow it takes flight. Check the letter is scheduled, the posts are lined up for the fortnight, and the WhatsApp text is ready to paste.',
    0: 'The letter takes flight this morning. Once it is out, share the WhatsApp message in the Mahala community and post the same news as a BackaBuddy update.'
  }[stage];
  var lines = [
    'Hello ' + first + ',',
    (n <= 0 ? 'Open the window. ' : n === 1 ? 'Its wings are nearly dry. ' : stage === 10 ? 'A new letter is asking to be written. ' : 'The ink is settling. ') + name + (n <= 0 ? ' sets off today.' : ' sets off ' + (n === 1 ? 'tomorrow' : 'on ' + when + ', in ' + n + ' days') + '.'),
    todo,
    open.length ? 'Still wanting a little tending:\n' + open.map(function (x) { return '  - ' + x; }).join('\n') : 'Everything on the list is done. The wind can have it.',
    'Tick things off in the events calendar: ' + ASSIST_HOME + '\nThe whole campaign at a glance: ' + CAMPAIGN_HOME,
    ASSIST_BYE
  ];
  return { subject: name + ': ' + (n <= 0 ? 'it sets off today' : n === 1 ? 'it sets off tomorrow' : stage === 10 ? 'time to gather the pack' : 'the pack is waiting for your yes'), body: lines.join('\n\n') };
}
function assistLetterCrewMail_(e, n, tz) {
  var name = e.title || e.ptitle, when = Utilities.formatDate(Utilities.parseDate(e.date, tz, 'yyyy-MM-dd'), tz, 'EEEE d MMMM');
  return { subject: 'A pack to read for ' + name, body: ['Hello, fellow temple builder,',
    name + ' sets off on ' + when + '. ' + (e.lead ? e.lead + ' has' : 'The core team has') + ' the fortnight pack ready for your eyes: the letter, the posts and the WhatsApp texts.',
    'A quick read and a yes, or a change, by tomorrow keeps it on its path. Reply to ' + (e.leademail || 'love@wearemahala.com') + '.',
    'Thank you for lending your eyes.', ASSIST_BYE].join('\n\n') };
}
function assistLetterAfterMail_(e) {
  var name = e.title || e.ptitle, first = String(e.lead || '').split(' ')[0] || 'there';
  return { subject: name + ': how it landed', body: ['Hello ' + first + ',',
    name + ' went out into the world yesterday. Two small things today: answer any replies in love@, and note how it landed (opens and clicks if the sender shows them, new sign-ups, gifts on BackaBuddy).',
    'If anything in the letter sparked a conversation, let it seed the next one. The campaign at a glance: ' + CAMPAIGN_HOME,
    ASSIST_BYE].join('\n\n') };
}
function assistCrewMail_(e, tz) {
  var name = e.title || e.ptitle;
  return { subject: name + ' is almost here', body: ['Hello, bright crew,',
    'The moment is almost upon us. ' + name + ': ' + assistWhen_(e, tz) + ', ' + (e.where || e.pwhere || 'place to be confirmed') + '.',
    e.lead ? e.lead + ' is holding the lantern for this one' + (e.leademail ? ' (' + e.leademail + ')' : '') + ', so any questions go to them.' : '',
    e.blurb || '', 'Bring your hands, your heart and a little mischief. Thank you for showing up for this. See you there.', ASSIST_BYE].filter(String).join('\n\n') };
}
function assistAfterMail_(e) {
  var name = e.title || e.ptitle, first = String(e.lead || '').split(' ')[0] || 'there';
  return { subject: 'How did ' + name + ' go?', body: ['Hello ' + first + ',',
    'The dust has settled, and ' + name + ' is a story now. Thank you for leading it. How did it go? Reply with a few lines: what sparkled, what to change next time, and roughly how many came.',
    'If you caught any of the light, in photos or clips, reply with them or share a folder. They feed the next letter and the socials.',
    ASSIST_BYE].join('\n\n') };
}
function assistDigest_(events, days) {
  var ahead = events.filter(function (e) { return e.date && e.status !== 'cancelled' && ASSIST_SKIP.indexOf(e.kind) < 0 && days(e.date) >= 0 && days(e.date) <= 28; });
  if (!ahead.length) return null;
  var rows = ahead.map(function (e) {
    var gaps = [];
    if (!e.lead) gaps.push('no lead'); else if (!e.leademail) gaps.push('no lead email');
    if (!e.crew) gaps.push('no crew');
    var open = assistOpen_(e); if (open.length && days(e.date) <= 7) gaps.push(open.length + ' checklist item' + (open.length > 1 ? 's' : ''));
    return '- ' + taskWhen_(e.date) + ': ' + (e.title || e.ptitle) + ' (' + (e.status || 'proposed') + ')' + (e.lead ? ', led by ' + e.lead : '') + (gaps.length ? '. Still to tend: ' + gaps.join(', ') : '');
  });
  return { subject: 'Mahala events: the next four weeks', body: ['We looked into the events calendar, and here is what the next four weeks are bringing:', rows.join('\n'),
    'Where something is missing, you can fill it in the events calendar: ' + ASSIST_HOME, ASSIST_BYE].join('\n\n') };
}

function assistCalendar_(t, e) {
  var col = t.head.indexOf('Calendar event');
  if (col < 0) return;
  var guests = [e.leademail].concat(String(e.crewemails || '').split(', ')).filter(String).join(',');
  var start = Utilities.parseDate(e.date + ' ' + (/^\d{2}:\d{2}$/.test(e.time) ? e.time : '09:00'), CAMP_TZ, 'yyyy-MM-dd HH:mm');
  var allDay = !/^\d{2}:\d{2}$/.test(e.time), endDay = Utilities.parseDate(e.end || e.date, CAMP_TZ, 'yyyy-MM-dd');
  var cal = CalendarApp.getDefaultCalendar(), id = String(t.sh.getRange(e.row, col + 1).getValue() || ''), ev = id ? cal.getEventById(id) : null;
  var title = 'Mahala: ' + (e.title || e.ptitle), desc = (e.blurb || '') + '\n\nThe events calendar: ' + ASSIST_HOME;
  if (!ev) {
    ev = allDay ? cal.createAllDayEvent(title, Utilities.parseDate(e.date, CAMP_TZ, 'yyyy-MM-dd'), new Date(endDay.getTime() + 864e5), { guests: guests, sendInvites: true, description: desc, location: e.where || e.pwhere || '' })
      : cal.createEvent(title, start, new Date(start.getTime() + 3 * 36e5), { guests: guests, sendInvites: true, description: desc, location: e.where || e.pwhere || '' });
    t.sh.getRange(e.row, col + 1).setValue(ev.getId());
  } else {
    if (allDay) ev.setAllDayDates(Utilities.parseDate(e.date, CAMP_TZ, 'yyyy-MM-dd'), new Date(endDay.getTime() + 864e5)); else ev.setTime(start, new Date(start.getTime() + 3 * 36e5));
    var have = ev.getGuestList().map(function (g) { return g.getEmail().toLowerCase(); });
    guests.split(',').filter(String).forEach(function (g) { if (have.indexOf(g) < 0) ev.addGuest(g); });
  }
}

function assistSend_(t, outbox, digest, cfg, today) {
  var ss = SpreadsheetApp.openById(EVENTS_SHEET_ID), log = ss.getSheetByName('Assistant log') || ss.insertSheet('Assistant log');
  if (log.getLastRow() === 0) log.appendRow(['When', 'Mode', 'Event', 'Message', 'To', 'Subject']);
  var sentCol = t.head.indexOf('Reminders sent'), lines = [], shown = [];
  outbox.forEach(function (o) {
    if (cfg.mode === 'on') {
      MailApp.sendEmail({ to: o.to, subject: o.mail.subject, body: o.mail.body, htmlBody: mailHtml_(o.mail.body), name: 'Mahala', replyTo: 'love@wearemahala.com' });
      o.done.push(o.key);
      if (sentCol >= 0) t.sh.getRange(o.e.row, sentCol + 1).setValue(o.done.join(','));
    }
    log.appendRow([new Date(), cfg.mode, o.e.title || o.e.ptitle, o.key, o.to, o.mail.subject]);
    lines.push(o.key + '  ' + o.to + '  ' + o.mail.subject + '\n' + o.mail.body.replace(/^/gm, '    '));
    shown.push({ to: o.to, mail: o.mail });
  });
  if (digest) {
    if (cfg.mode === 'on') MailApp.sendEmail({ to: cfg.digest, subject: digest.subject, body: digest.body, htmlBody: mailHtml_(digest.body), name: 'Mahala events assistant' });
    log.appendRow([new Date(), cfg.mode, '(all)', 'digest', cfg.digest, digest.subject]);
    lines.push('digest  ' + cfg.digest + '  ' + digest.subject + '\n' + digest.body.replace(/^/gm, '    '));
    shown.push({ to: cfg.digest, mail: digest });
  }
  var intro = 'Nothing was sent to anyone else. Here is what would have gone today:', end = 'To send for real, set the script property ASSISTANT_MODE to on.';
  if (cfg.mode === 'dry' && lines.length)
    MailApp.sendEmail({ to: 'love@wearemahala.com', subject: 'Events assistant (dry run, ' + today + '): ' + lines.length + ' message' + (lines.length > 1 ? 's' : '') + ' would go',
      body: intro + '\n\n' + lines.join('\n\n') + '\n\n' + end, htmlBody: mailDryHtml_(intro, shown, end), name: 'Mahala events assistant' });
  console.log('Events assistant (' + cfg.mode + '): ' + lines.length + ' message(s).');
}

/** Run once from the editor: the daily run at about 07:00, and Google asks for the permissions it needs. */
function installEventsAssistant() {
  ScriptApp.getProjectTriggers().filter(function (tr) { return tr.getHandlerFunction() === 'eventsAssistantDaily'; }).forEach(function (tr) { ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('eventsAssistantDaily').timeBased().everyDays(1).atHour(7).create();
  if (assistProps_().calendar) CalendarApp.getDefaultCalendar();
  console.log('Events assistant installed: daily at about 07:00. Mode: ' + assistProps_().mode + '.');
}

/** One of each message, sent to love@ only, about a made-up event. Reads and changes nothing in the calendar. */
function testEventsAssistant() {
  testEventsMails_().forEach(function (m) {
    MailApp.sendEmail({ to: 'love@wearemahala.com', subject: 'Test: ' + m.subject, body: m.body, htmlBody: mailHtml_(m.body), name: 'Mahala events assistant' });
  });
  console.log('Test emails sent to love@ only.');
}
function testEventsMails_() {
  var tz = CAMP_TZ, on = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), tz, 'yyyy-MM-dd'); };
  var e = { title: 'Lantern night (a made-up event)', kind: 'gathering', date: on(7), time: '18:00', where: 'The Barn', lead: 'Sam', leademail: 'love@wearemahala.com', crew: 'Ana, Jo',
    blurb: 'An evening of lanterns, stories and song.', checks: ['venue', 'tickets'], status: 'confirmed' };
  var l = { title: 'Letter 9 (made up)', kind: 'letter', date: on(3), lead: 'Sam', leademail: 'love@wearemahala.com', crew: 'Ana', checks: ['pack'], status: 'confirmed' };
  var days = function (d) { return Math.round((Date.parse(d) - Date.parse(on(0))) / 864e5); };
  return [assistLeadMail_(e, 7, tz), assistCrewMail_(e, tz), assistAfterMail_(e), assistLetterMail_(l, 3, 3, tz), assistDigest_([l, e], days)];
}

/** A preview from the editor that sends nothing at all: what today's run would send, in the log. */
function previewEventsAssistant() {
  var p = PropertiesService.getScriptProperties(), was = p.getProperty('ASSISTANT_MODE');
  var t = evTable_(), events = evRows_(t), tz = CAMP_TZ, today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var days = function (d) { return Math.round((Utilities.parseDate(d, tz, 'yyyy-MM-dd') - Utilities.parseDate(today, tz, 'yyyy-MM-dd')) / 864e5); };
  var withLead = events.filter(function (e) { return e.leademail; }).length;
  console.log(events.length + ' events, ' + withLead + ' with a lead email. Mode now: ' + (was || 'off') + '.');
  var d = assistDigest_(events, days); console.log(d ? d.body : 'No events in the next four weeks.');
}

/* ------------------------------------------------------------------------------------------------ task reminders
   Basecamp's reminders (Mahala OS T-375; Chris, 20 Dec 2026: "a project management agent ... sending email reminders").
   Each morning this reads one list from the member database, basecamp_nudges(): everyone Basecamp names, their sign-in
   address, their open tasks with each task's priority and latest word, and the morning steward's "Is this done?" questions.
   At most one email a day per person, and only from this rhythm:
     essential    two days before its date, the day after it, and every Monday while it is late
     important    the day after its date, and in the Monday email
     nice to have never (it shows in Basecamp, and never counts as late)
     Mondays      each person's week: due this week, past their date (the essential first, eight at most), the steward's
                  questions; steps the core team or the camp leads hold together come only here
   Every task links to Basecamp with the answer chosen (Done, Still going, New date), so one tap answers it; people pause
   or stop reminders from Basecamp's Your tasks. Nothing goes twice: the "Task reminders" tab of the events sheet keeps
   what went. Script properties: TASKS_MODE 'off' (the default), 'dry' (love@ gets one email listing what would have gone)
   or 'on'; NUDGE_KEY, made once in the member database's SQL editor with select private.new_nudge_key();.
   Install the daily run once from the editor with installTaskReminders(). */
var TASKS_HOME = 'https://wearemahala.com/basecamp.html';

function taskProps_() {
  var p = PropertiesService.getScriptProperties();
  return { mode: String(p.getProperty('TASKS_MODE') || 'off').toLowerCase(), key: String(p.getProperty('NUDGE_KEY') || '') };
}
function taskNudges_(key) {
  var r = UrlFetchApp.fetch(MAHALA_URL_DEFAULT + '/rest/v1/rpc/basecamp_nudges', { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ p_key: key }), headers: { apikey: MAHALA_ANON_DEFAULT, Authorization: 'Bearer ' + MAHALA_ANON_DEFAULT }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('basecamp_nudges answered ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
function taskDays_(due, today) { return due ? Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 864e5) : null; }
function taskWhen_(due) { var d = new Date(due + 'T00:00:00Z'); return d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]; }
function taskLinks_(id) {
  return '    Done: ' + TASKS_HOME + '#do=' + id + ':done\n    Still growing: ' + TASKS_HOME + '#do=' + id + ':going\n    New date: ' + TASKS_HOME + '#do=' + id + ':date';
}

/** What goes to one person today, or null. Pure: the tests and the preview call it without sending anything. */
function taskPlan_(p, today, monday, sent) {
  if (!p.emailOn || (p.pausedUntil && p.pausedUntil >= today)) return null;
  var parts = [], keys = [];
  var fresh = function (k) { return !sent[k] && keys.indexOf(k) < 0; };
  (p.tasks || []).forEach(function (t) {
    if (t.group || t.priority === 'nice' || !t.due) return;
    var n = taskDays_(t.due, today), k;
    if (t.priority === 'essential' && n >= 1 && n <= 2 && fresh(k = t.id + '|B2|' + t.due)) { keys.push(k); parts.push({ t: t, kind: 'before', soon: n === 1 ? 'tomorrow' : 'in two days', say: 'is nearly here: due ' + (n === 1 ? 'tomorrow' : 'in two days') + ', ' + taskWhen_(t.due) + '.' }); }
    if (n <= -1 && n >= -3 && fresh(k = t.id + '|A1|' + t.due)) { keys.push(k); parts.push({ t: t, kind: 'after', say: 'slipped past its date, ' + taskWhen_(t.due) + '. Is it done, still growing, or ready for a new date?' }); }
  });
  var week = null;
  if (monday && fresh(k = p.person + '|MON|' + today)) {
    var open = (p.tasks || []).filter(function (t) { return t.priority !== 'nice'; });
    var soon = open.filter(function (t) { var n = taskDays_(t.due, today); return n !== null && n >= 0 && n <= 7; });
    var late = open.filter(function (t) { var n = taskDays_(t.due, today); return n !== null && n < 0; })
      .sort(function (a, b) { return (a.priority === 'essential' ? 0 : 1) - (b.priority === 'essential' ? 0 : 1) || a.due.localeCompare(b.due); });
    var asks = (p.asks || []).filter(function (a) { return open.some(function (t) { return t.id === a.id; }); });
    if (soon.length || late.length || asks.length) { keys.push(k); week = { soon: soon, late: late, asks: asks }; }
  }
  if (!parts.length && !week) return null;
  return { keys: keys, mail: taskMail_(p, parts, week), push: taskPush_(parts, week) };
}
/** The same reminder, short, for a phone notification (the push function, Mahala OS platform/supabase/functions/push). */
function taskPush_(parts, week) {
  if (parts.length === 1 && !week) {
    var x = parts[0];
    return { title: x.t.title, body: x.kind === 'after' ? 'Slipped past ' + taskWhen_(x.t.due) + '. Done, still growing, or a new date?' : 'Nearly here: due ' + x.soon + ', ' + taskWhen_(x.t.due) + '.',
      url: TASKS_HOME + '#do=' + x.t.id + ':going', tag: 'mahala-tasks' };
  }
  var bits = [];
  if (parts.length) bits.push(parts.length + (parts.length === 1 ? ' step would love' : ' steps would love') + ' a word today');
  if (week && week.soon.length) bits.push(week.soon.length + ' due this week');
  if (week && week.late.length) bits.push(week.late.length + ' past their date');
  if (week && week.asks.length) bits.push(week.asks.length + ' the steward has a hunch are done');
  return { title: parts.length ? 'A word from Basecamp' : 'Your week in Basecamp', body: bits.join(', ') + '.', url: TASKS_HOME + '#mine', tag: 'mahala-tasks' };
}
/** Phone notifications through the push function, with the reminders key. dry: count the phones, send nothing. */
function taskPushSend_(key, items, dry) {
  if (!items.length) return { sent: 0, browsers: 0 };
  var r = UrlFetchApp.fetch(MAHALA_URL_DEFAULT + '/functions/v1/push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ items: items, dryRun: !!dry }), headers: { apikey: MAHALA_ANON_DEFAULT, Authorization: 'Bearer ' + MAHALA_ANON_DEFAULT, 'x-nudge-key': key } });
  var code = r.getResponseCode(), j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) { }
  if (code !== 200) { console.log('Phone notifications: the push function answered ' + code + ' ' + (j.error || '')); return { sent: 0, browsers: 0, error: j.error || String(code) }; }
  return j;
}
/** What a step is and why it matters (Chris, 27 Dec 2026), from the plan: its description, why, what it opens. */
function taskWords_(t, full) {
  var out = [];
  if (full && t.detail) out.push(t.detail);
  if (t.why) out.push('Why it matters: ' + t.why);
  if (t.unlocks && t.unlocks.length) out.push('It unlocks: ' + t.unlocks.join('; ') + '.');
  else if (!t.why && t.towards) out.push('It moves ' + (t.part || 'the camp') + ' toward: ' + t.towards + '.');
  else if (!t.why && t.part) out.push('Part of ' + t.part + '.');
  return out;
}
function taskGroupOf_(p, id) { var t = (p.tasks || []).filter(function (x) { return x.id === id; })[0]; return t && t.group ? 1 : 0; }
function taskMail_(p, parts, week) {
  var first = String(p.name || '').split(' ')[0] || 'there', title = function (t) { return t.title + (t.priority === 'essential' ? ' (essential)' : ''); };
  var words = function (t, full, pad) { return taskWords_(t, full).map(function (w) { return '\n' + pad + w; }).join(''); };
  var out = ['Hello ' + first + ',', 'A small breeze from Basecamp. The Seed grows one step at a time, and a few of those steps are in your hands.'];
  parts.forEach(function (x) { out.push(title(x.t) + ' ' + x.say + words(x.t, true, '    ') + '\n' + taskLinks_(x.t.id)); });
  if (week) {
    out.push(parts.length ? 'And the shape of your week:' : 'The shape of your week:');
    if (week.soon.length) out.push('Coming into bloom this week:\n' + week.soon.map(function (t) { return '  - ' + title(t) + ', ' + taskWhen_(t.due) + (t.group ? ' (with your circle)' : '') + words(t, false, '    '); }).join('\n'));
    if (week.late.length) out.push('Past their date, waiting for a word' + (week.late.length > 8 ? ' (the first eight of ' + week.late.length + ')' : '') + ':\n' +
      week.late.slice(0, 8).map(function (t) { return '  - ' + title(t) + ', was ' + taskWhen_(t.due) + '.' + words(t, false, '    ') + '\n    Done or a new date: ' + TASKS_HOME + '#do=' + t.id + ':date'; }).join('\n'));
    // five at most, own steps before the group's, so a long backlog stays a few taps (dry week, 21 Dec: one email held 15)
    var asks = week.asks.slice().sort(function (a, b) { return taskGroupOf_(p, a.id) - taskGroupOf_(p, b.id); });
    if (asks.length) out.push('The steward has a hunch these may already be done. One tap each:\n' + asks.slice(0, 5).map(function (a) {
      var t = (p.tasks || []).filter(function (x) { return x.id === a.id; })[0];
      return '  - ' + (t ? t.title : a.id) + (a.why ? ' (' + a.why + ')' : '') + '\n' + taskLinks_(a.id); }).join('\n') +
      (asks.length > 5 ? '\n  ...and ' + (asks.length - 5) + ' more waiting in Basecamp, under Waiting for your yes.' : ''));
  }
  out.push('Everything lives in Basecamp: ' + TASKS_HOME + '#mine\nToo many of these? Pause them or stop them under Email reminders, at the foot of Your tasks.');
  out.push('With you in the dust and the dance,\nMahala');
  var subject = !parts.length ? 'Your week in Basecamp' : parts.length > 1 ? parts.length + ' seeds to tend in Basecamp today'
    : parts[0].t.title + (parts[0].kind === 'after' ? ': done, still growing, or a new date?' : ': nearly here');
  return { subject: subject, body: out.join('\n\n') };
}

/** The daily run. Safe to run by hand: in 'off' it does nothing, in 'dry' it sends only love@ a list. */
function taskRemindersDaily() {
  var cfg = taskProps_();
  if (cfg.mode !== 'dry' && cfg.mode !== 'on') { console.log('Task reminders are off (script property TASKS_MODE).'); return; }
  if (!cfg.key) { console.log('Task reminders need the script property NUDGE_KEY.'); return; }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var list = taskNudges_(cfg.key), today = list.today, monday = new Date(today + 'T12:00:00Z').getUTCDay() === 1;
    var ss = SpreadsheetApp.openById(EVENTS_SHEET_ID), log = ss.getSheetByName('Task reminders') || ss.insertSheet('Task reminders');
    if (log.getLastRow() === 0) log.appendRow(['When', 'Mode', 'Person', 'Keys', 'Subject']);
    var sent = {};
    if (log.getLastRow() > 1) log.getRange(2, 1, log.getLastRow() - 1, 4).getValues().forEach(function (r) { if (r[1] === 'on') String(r[3]).split(' ').forEach(function (k) { if (k) sent[k] = true; }); });
    var lines = [], noAddress = [], pushes = [];
    (list.people || []).forEach(function (p) {
      var plan = taskPlan_(p, today, monday, sent);
      if (!plan) return;
      pushes.push({ person: p.person, title: plan.push.title, body: plan.push.body, url: plan.push.url, tag: plan.push.tag });
      if (!p.email) {
        noAddress.push(p.name || p.person);
        // a phone may still reach them: mark the reminder as gone so it is not sent again tomorrow
        if (cfg.mode === 'on') log.appendRow([new Date(), cfg.mode, p.name || p.person, plan.keys.join(' '), '(phone only) ' + plan.push.title]);
        return;
      }
      if (cfg.mode === 'on') MailApp.sendEmail({ to: p.email, subject: plan.mail.subject, body: plan.mail.body, htmlBody: mailHtml_(plan.mail.body), name: 'Mahala', replyTo: 'love@wearemahala.com' });
      log.appendRow([new Date(), cfg.mode, p.name || p.person, plan.keys.join(' '), plan.mail.subject]);
      lines.push(p.email + '  ' + plan.mail.subject + '\n' + plan.mail.body.replace(/^/gm, '    '));
    });
    var phones = taskPushSend_(cfg.key, pushes, cfg.mode !== 'on');
    if (cfg.mode === 'on' && phones.sent) log.appendRow([new Date(), 'on', 'Phones', '', phones.sent + ' phone notification' + (phones.sent === 1 ? '' : 's')]);
    if (cfg.mode === 'dry' && (lines.length || noAddress.length))
      MailApp.sendEmail({ to: 'love@wearemahala.com', subject: 'Task reminders (dry run, ' + today + '): ' + lines.length + ' email' + (lines.length === 1 ? '' : 's') + ' would go',
        body: 'Nothing was sent to anyone else. Here is what would have gone today:\n\n' + lines.join('\n\n') +
          (noAddress.length ? '\n\nNo sign-in address yet, so no email can reach: ' + noAddress.join(', ') + '. They need to sign in to wearemahala.com once.' : '') +
          '\n\nPhone notifications: ' + (phones.error ? 'not set up yet (' + phones.error + ').' : (phones.browsers || 0) + ' phone or browser' + ((phones.browsers || 0) === 1 ? '' : 's') + ' would get one.') +
          '\n\nTo send for real, set the script property TASKS_MODE to on.', name: 'Mahala task reminders' });
    console.log('Task reminders (' + cfg.mode + '): ' + lines.length + ' email(s); ' + noAddress.length + ' without an address; phones: ' + JSON.stringify(phones));
  } finally {
    lock.releaseLock();
  }
}

/** Run once from the editor: the daily run at about 07:00. */
function installTaskReminders() {
  ScriptApp.getProjectTriggers().filter(function (tr) { return tr.getHandlerFunction() === 'taskRemindersDaily'; }).forEach(function (tr) { ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('taskRemindersDaily').timeBased().everyDays(1).atHour(7).create();
  console.log('Task reminders installed: daily at about 07:00. Mode: ' + taskProps_().mode + '.');
}


/* ================================================================ Google Calendar (added 30 Dec 2026)
   Chris, 30 Dec: "I also want the basecamp and calendar to sync to google calendar". Two calendars that love@ owns and
   shares, so people add them once and see Mahala on their phones:
     "Mahala events"  every dated event in the member space calendar, read again each hour (googleCalendarHourly)
     "Mahala tasks"   Basecamp's open steps and milestones with a date from today on, sent each hour by the private
                      repo's job ({ type: 'events', action: 'tasks', key, tasks }); core-only steps are never sent
   One way only: a change made in Google Calendar is put back or ignored, so change events in the member space and
   steps in Basecamp. Entries carry the title, place, lead and crew names and a link; never notes, email addresses or
   guests, so Google sends nobody an invitation. Only entries this code made (they carry its tag) are changed or removed.
   Set up once from the editor with installGoogleCalendar(); it makes the two calendars, private to love@, and the hourly
   run. Sharing them is done by hand in Google Calendar. removeGoogleCalendarTrigger() stops the hourly run. */
var GCAL_BASECAMP = 'https://wearemahala.com/basecamp.html';
var GCAL_WRITES = 150;   // the most changes in one run; the rest follow an hour later

var GCAL_NAMES = { GCAL_EVENTS: 'Mahala events', GCAL_TASKS: 'Mahala tasks' };

/** One of the two calendars, or null. The script property holds its id; if that is lost (saving an old settings page drops
    newer properties, 30 Dec 2026), the calendar love@ owns under that name is found and noted again. */
function gcalCal_(prop) {
  var props = PropertiesService.getScriptProperties(), id = String(props.getProperty(prop) || ''), cal = id ? CalendarApp.getCalendarById(id) : null;
  if (cal) return cal;
  cal = CalendarApp.getOwnedCalendarsByName(GCAL_NAMES[prop])[0] || null;
  if (cal) props.setProperty(prop, cal.getId());
  return cal;
}

function installGoogleCalendar() {
  var props = PropertiesService.getScriptProperties();
  [['GCAL_EVENTS', 'Mahala events', 'Mahala\u2019s events on the road to the burn. Kept in the member space: ' + ASSIST_HOME, '#8E24AA'],
    ['GCAL_TASKS', 'Mahala tasks', 'Steps and milestones with a date, from Basecamp: ' + GCAL_BASECAMP, '#7CB342']].forEach(function (c) {
    if (gcalCal_(c[0])) return;
    var cal = CalendarApp.createCalendar(c[1], { summary: c[2], color: c[3], timeZone: CAMP_TZ });
    props.setProperty(c[0], cal.getId());
  });
  removeGoogleCalendarTrigger();
  ScriptApp.newTrigger('googleCalendarHourly').timeBased().everyHours(1).create();
  googleCalendarHourly();
}
function removeGoogleCalendarTrigger() {
  ScriptApp.getProjectTriggers().filter(function (tr) { return tr.getHandlerFunction() === 'googleCalendarHourly'; }).forEach(function (tr) { ScriptApp.deleteTrigger(tr); });
}

/** The hourly run: "Mahala events" follows the member space calendar. */
function googleCalendarHourly() {
  var cal = gcalCal_('GCAL_EVENTS');
  if (!cal) { console.log('Google Calendar is not set up: run installGoogleCalendar() once.'); return; }
  // Google Calendar is slow, and the script lock is what the site's forms wait for: hold it for the reading only. The
  // writing has the user lock to itself, which nothing else uses.
  var rows, read = LockService.getScriptLock(); read.waitLock(30000);
  try { rows = evRows_(evTable_()); } finally { read.releaseLock(); }
  var lock = LockService.getUserLock(); lock.waitLock(30000);
  try {
    var items = rows.filter(function (e) { return e.date && e.status !== 'cancelled'; }).map(function (e) {
      var soft = e.status === 'agreed' || e.status === 'fixed' ? '' : e.status === 'sounding' ? ' (sounding out)' : ' (proposed)';
      var about = [e.time && !gcalClock_(e) ? 'Time: ' + e.time : '', e.lead ? 'Led by ' + e.lead : '', e.crew ? 'With ' + e.crew : '', e.blurb, e.tickets].filter(String).join('\n');
      return { id: e.id, date: e.date, end: e.end, time: e.time, title: (e.title || e.ptitle) + soft, where: e.where || e.pwhere,
        desc: (about ? about + '\n\n' : '') + 'Change it here: https://wearemahala.com/me.html?event=' + encodeURIComponent(e.id) + '#space' };
    });
    console.log('Mahala events: ' + JSON.stringify(gcalPut_(cal, items, '2026-11-01')));
  } finally { lock.releaseLock(); }
}

/** Basecamp's dated steps, from the private repo's hourly job. Each: { id, title, date, desc }. */
function gcalTasks_(p) {
  if (!syncKey_(p.key)) return { ok: false, error: 'key' };
  var cal = gcalCal_('GCAL_TASKS');
  if (!cal) return { ok: false, error: 'off' };
  if (!Array.isArray(p.tasks) || !p.tasks.length || p.tasks.length > 600) return { ok: false, error: 'tasks' };
  var today = Utilities.formatDate(new Date(), CAMP_TZ, 'yyyy-MM-dd');
  var items = p.tasks.filter(function (t) { return t && /^[A-Za-z0-9_-]{2,60}$/.test(t.id) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && t.date >= today && t.title; })
    .map(function (t) { return { id: String(t.id), date: t.date, title: String(t.title).slice(0, 200), desc: String(t.desc || '').slice(0, 600) }; });
  var lock = LockService.getUserLock(); lock.waitLock(30000);
  try { var r = gcalPut_(cal, items, today); r.ok = true; return r; } finally { lock.releaseLock(); }
}

function gcalClock_(e) { return /^\d{2}:\d{2}$/.test(e.time || '') && (!e.end || e.end === e.date); }   // one day with a clock time; anything else is an all-day entry

/** Makes the calendar match the items: adds, changes and removes only entries with this code's tag, from a day on. */
function gcalPut_(cal, items, from) {
  var text = function (x) { return String(x || '').replace(/[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/g, '[contact removed]').trim(); };
  // Google reads an all-day date in the script's own time zone, so that is the zone it is made in; noon keeps clear of the edges
  var day = function (d, plus) { var x = Utilities.parseDate(d + ' 12:00', Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); return new Date(x.getTime() + (plus || 0) * 864e5); };
  var start = Utilities.parseDate(from + ' 00:00', CAMP_TZ, 'yyyy-MM-dd HH:mm'), have = {}, extra = [], count = 0;
  cal.getEvents(start, new Date(start.getTime() + 900 * 864e5)).forEach(function (ev) {
    var id = ev.getTag('mahala'); if (!id) return;   // someone else's entry: leave it alone
    count++;
    if (have[id]) extra.push(ev); else have[id] = ev;
  });
  var r = { added: 0, changed: 0, removed: 0, same: 0, left: 0 }, wrote = 0;
  // half the calendar gone at once is a fault in the reading, not a change of plans
  if (count > 6 && items.length * 2 < count) throw new Error('only ' + items.length + ' items against ' + count + ' entries: nothing changed');
  items.forEach(function (e) {
    var o = { title: text(e.title), desc: text(e.desc), where: text(e.where) }, clock = gcalClock_(e);
    var sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([o, e.date, e.end || '', clock ? e.time : '']), Utilities.Charset.UTF_8));
    var ev = have[e.id]; delete have[e.id];
    if (ev && ev.getTag('sig') === sig && ev.getTitle() === o.title) { r.same++; return; }
    if (wrote >= GCAL_WRITES) { r.left++; return; }
    wrote++;
    var at = clock ? Utilities.parseDate(e.date + ' ' + e.time, CAMP_TZ, 'yyyy-MM-dd HH:mm') : null, until = at && new Date(at.getTime() + 3 * 36e5);
    if (!ev) {
      ev = clock ? cal.createEvent(o.title, at, until, { description: o.desc, location: o.where }) : cal.createAllDayEvent(o.title, day(e.date), day(e.end || e.date, 1), { description: o.desc, location: o.where });
      ev.setTag('mahala', e.id); r.added++;
    } else {
      ev.setTitle(o.title); ev.setDescription(o.desc); ev.setLocation(o.where);
      if (clock) ev.setTime(at, until); else ev.setAllDayDates(day(e.date), day(e.end || e.date, 1));
      r.changed++;
    }
    ev.setTag('sig', sig);   // last, so an entry that was cut short is done again
  });
  Object.keys(have).map(function (k) { return have[k]; }).concat(extra).forEach(function (ev) { ev.deleteEvent(); r.removed++; });
  return r;
}
