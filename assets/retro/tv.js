/* CRT TV scene logic (v6). Scene = <body data-scene="starting|brb|ending|offline"> or ?scene=... (tv-scene.html).
   Settings: URL ?param  >  config.js '<page>.<param>'  >  default.   <page> = starting-soon | brb | ending | offline
   min (countdown minutes, starting + brb), sec, at=20:30 (starting: count down to a clock time), title (| = new line), sub, kicker, pill,
   next (ending: pill text), timer=down|up|0 (brb: down = "SPÄŤ O mm:ss" like the design, up = old "PREČ UŽ mm:ss" counter, 0 = no timer),
   vb / vm / vf = cloud speeds px/s (default 10/20/40), motion=0 = clouds stand still, lang=sk|en.
   Countdown / away timer restart every time OBS activates the scene (same as the previous pack). */
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  var KEY = document.body.getAttribute('data-scene') || Q.get('scene') || 'starting';
  var PAGES = { starting: 'starting-soon', brb: 'brb', ending: 'ending', offline: 'offline' };
  if (!PAGES[KEY]) KEY = 'starting';
  var PAGE = PAGES[KEY];
  // URL ?param > '<page>.param' > '<scene>.param' (control panel live > config.layout.js > config.js); no bare keys here
  function C(k, d) { var v = PX.get(k, [PAGE, KEY], false); return v === null ? d : v; }
  function CN(k, d) { var v = parseFloat(C(k, '')); return isNaN(v) ? d : v; }
  var LANG = PX.LANG;
  var CH = (Q.get('channel') || PX.get('channel', [], true) || 'iamtomffee') + '';
  var T = {
    sk: {
      starting: { ch: 'CH 01', mode: 'PLAY', kicker: CH + ' uvádza', title: 'Začíname!', sub: 'STREAM ZAČNE O CHVÍĽU', pill: 'ŠTART O {t}', done: 'UŽ TO ZAČÍNA' },
      brb: { ch: 'CH 02', mode: 'PAUZA', kicker: 'krátka prestávka', title: 'Hneď som|späť', sub: 'DOLEJ SI KÁVU', pill: 'SPÄŤ O {t}', done: 'UŽ SOM SPÄŤ', up: 'PREČ UŽ {t}', still: 'PAUZA' },
      ending: { ch: 'CH 03', mode: 'STOP', kicker: 'to je pre dnes všetko', title: 'Ďakujem!', sub: 'VĎAKA ZA DNEŠNÝ STREAM', pill: 'UVIDÍME SA ZAJTRA' },
      offline: { ch: 'CH 00', mode: 'OFF', kicker: 'momentálne som', title: 'Offline', sub: 'STREAMY PO – PI OD 19:00', pill: 'SLEDUJ ' + CH.toUpperCase() + ' NA KICKU' }
    },
    en: {
      starting: { ch: 'CH 01', mode: 'PLAY', kicker: CH + ' presents', title: 'Starting!', sub: 'STREAM STARTS SOON', pill: 'START IN {t}', done: 'HERE WE GO' },
      brb: { ch: 'CH 02', mode: 'PAUSE', kicker: 'short break', title: 'Be right|back', sub: 'GRAB A COFFEE', pill: 'BACK IN {t}', done: 'BACK NOW', up: 'AWAY {t}', still: 'PAUSE' },
      ending: { ch: 'CH 03', mode: 'STOP', kicker: "that's all for today", title: 'Thank you!', sub: 'THANKS FOR WATCHING', pill: 'SEE YOU TOMORROW' },
      offline: { ch: 'CH 00', mode: 'OFF', kicker: 'currently', title: 'Offline', sub: 'STREAMS MON – FRI FROM 19:00', pill: 'FOLLOW ' + CH.toUpperCase() + ' ON KICK' }
    }
  }[LANG][KEY];
  // cloud start offsets = the exact frame of the Designer's v5 stills (01..04)
  var START = { starting: [0, 0, 0], brb: [900, 1200, 500], ending: [1400, 600, 1300], offline: [400, 1400, 900] }[KEY];
  var SKY = KEY === 'offline' ? 'night' : 'dusk';
  var CX = 956; // centre of the tube

  document.body.classList.add(KEY);
  var scr = document.getElementById('screen'); scr.className = 'screen ' + SKY;
  var txt = document.getElementById('txt');

  var title, kicker, sub, timerMode, hasCount, staticPill;
  function texts() {   // runs again on every control-panel change
    title = C('title', T.title).replace(/<br\s*\/?>/gi, '|').split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    kicker = C('kicker', T.kicker); sub = C('sub', T.sub);
    timerMode = KEY === 'brb' ? C('timer', 'down') : (KEY === 'starting' ? 'down' : '0');
    hasCount = timerMode === 'down' || timerMode === 'up';
    staticPill = KEY === 'ending' ? C('next', C('pill', T.pill)) : C('pill', T.pill);
  }
  texts();

  // OSD icons, copied from the v5 SVG; dx = icon left relative to the mode text left
  var ICON = {
    starting: { dx: -45, d: 'M0 0H8V8H16V16H24V24H16V32H8V40H0Z', dy: 126 },
    brb: { dx: -44, d: 'M0 0H10V36H0Z M18 0H28V36H18Z', dy: 130 },
    ending: { dx: -45, d: 'M0 0H32V32H0Z', dy: 132 },
    offline: { dx: -40, d: 'M8 0H16V20H8Z M0 8H4V32H20V8H24V36H0Z', dy: 126 }
  }[KEY];
  function mv(d, x, y) { return d.replace(/M(\d+) (\d+)/g, function (_, a, b) { return 'M' + (+a + x) + ' ' + (+b + y); }).replace(/H(\d+)/g, function (_, a) { return 'H' + (+a + x); }).replace(/V(\d+)/g, function (_, a) { return 'V' + (+a + y); }); }

  var lastPill = null;
  function render(pillText) {
    if (pillText === lastPill) return; lastPill = pillText;
    var J = 'Jersey 10', V = 'VT323', out = '', n = title.length;
    // OSD (top corners of the tube)
    out += RX.text(418, 166, T.ch, V, 64, '#fff0c0', ' filter="url(#sglow)"');
    var mw = RX.tw(T.mode, V, 64), mx = Math.round(1494 - mw);
    out += RX.text(mx, 166, T.mode, V, 64, '#fff0c0', ' filter="url(#sglow)"');
    out += '<path d="' + mv(ICON.d, mx + ICON.dx, ICON.dy) + '" fill="#fff0c0" filter="url(#sglow)"/>';
    // centred block: kicker / title (1-2 lines) / subtitle / pill
    var ky = 304 - 50 * (n - 1);
    out += RX.text(CX, ky, kicker, V, 64, '#fff0c0', ' text-anchor="middle" filter="url(#sglow)"');
    var face = KEY === 'offline' ? '#fff0c0' : '#ffd23f', y = ky + 170;
    title.forEach(function (line, i) {
      if (i) y += 190;
      var f = RX.fit(line, J, [224, 186.67, 149.33], 1240);
      out += RX.text(CX, y + 12, f.s, J, f.size, '#3b1d0e', ' text-anchor="middle"') + RX.text(CX, y, f.s, J, f.size, face, ' text-anchor="middle" filter="url(#tglow)"');
    });
    var sy = y + 104, sf = RX.fit(sub, J, [74.67, 56], 1200, 4);
    out += RX.text(CX + 2, sy + 4, sf.s, J, sf.size, '#3b1d0e', ' text-anchor="middle" letter-spacing="4"') + RX.text(CX + 2, sy, sf.s, J, sf.size, '#f4ecff', ' text-anchor="middle" letter-spacing="4"');
    // pill (ring 4 px + glow, dark glass, optional play arrow like the Starting design)
    var icon = KEY === 'starting', lw = RX.tw(pillText, J, 56), pw = RX.r4(80 + lw + (icon ? 44 : 0)), px = CX - pw / 2, py = sy + 48;
    out += '<path d="' + RX.stair(px, py, pw, 96, RX.S3) + '" fill="#120e1a" fill-opacity="0.9"/>';
    out += '<path d="' + RX.stair(px, py, pw, 96, RX.S3) + ' ' + RX.stair(px + 4, py + 4, pw - 8, 88, RX.S2) + '" fill="#ffd23f" fill-rule="evenodd" filter="url(#glow)"/>';
    if (icon) out += '<path d="M' + (px + 40) + ' ' + (py + 34) + 'h8v4h8v4h8v12h-8v4h-8v4h-8z" fill="#ffd23f"/>';
    out += RX.text(px + 40 + (icon ? 44 : 0), py + 68, pillText, J, 56, '#fff0c0');
    txt.innerHTML = RX.svg(1920, 1080, '<g transform="translate(-268 -74)">' + out + '</g>');
  }

  // ---------- countdown / away timer (restarts on OBS scene activation, like the previous pack) ----------
  var endAt = 0, t0 = Date.now(), frozen = null;
  function pad(v) { return (v < 10 ? '0' : '') + v; }
  function fmt(s) { var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s % 60); }
  function start() {
    var at = KEY === 'starting' ? C('at', null) : null;
    if (at && /^\d{1,2}:\d{2}$/.test(at)) { var p = at.split(':'), d = new Date(); d.setHours(+p[0], +p[1], 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); endAt = d.getTime(); }
    else endAt = Date.now() + (CN('min', 5) * 60 + CN('sec', 0)) * 1000;
    t0 = Date.now(); tick();
  }
  function tick() {
    var now = frozen !== null ? t0 + frozen * 1000 : Date.now(), s;
    if (!hasCount) { render(KEY === 'brb' ? C('pill', T.still) : staticPill); return; }
    if (timerMode === 'up') { s = Math.floor((now - t0) / 1000); window.__away = s; render(T.up.replace('{t}', fmt(s))); return; }
    s = Math.max(0, Math.ceil((endAt - now) / 1000));
    window.__countdown = { left: s, done: s === 0 };
    render(s > 0 ? C('pill', T.pill).replace('{t}', fmt(s)) : C('done', T.done));
  }

  // ---------- clouds: whole 4 px steps, seamless 2884 px tile (Designer's dev/tv-scene.html logic) ----------
  var TILE = 2884, L;
  var cs = getComputedStyle(document.documentElement);
  function sp(k, v) { var u = parseFloat(C(k, '')); return isFinite(u) && u >= 0 ? u : parseFloat(cs.getPropertyValue(v)); }
  function clouds() {
    var still = (Q.get('motion') || PX.get('motion', [PAGE], false) + '') === '0';
    L = [['.back', sp('vb', '--v-back'), START[0]], ['.mid', sp('vm', '--v-mid'), START[1]], ['.front', sp('vf', '--v-front'), START[2]]].map(function (l) { return [scr.querySelector(l[0]), still ? 0 : l[1], l[2]]; });
  }
  clouds();
  var c0 = performance.now();
  function el() { return frozen !== null ? frozen : (performance.now() - c0) / 1000; }
  function scroll() { var t = el(); L.forEach(function (l) { var x = (l[2] + Math.floor(t * l[1] / 4 + 1e-6) * 4) % TILE; l[0].style.backgroundPositionX = (x ? -x : 0) + 'px'; }); }
  (function loop() { scroll(); requestAnimationFrame(loop); })();
  // QA hook (same as the Designer's): freeze clouds + timer at t seconds
  window.__t = function (t) { frozen = t; document.getAnimations().forEach(function (a) { a.pause(); a.currentTime = t * 1000; }); scroll(); tick(); };

  RX.fontsReady(function () { start(); setInterval(function () { if (frozen === null) tick(); }, 250); });
  if (window.PX && PX.onActive) PX.onActive(start);
  function timerKey() { return [timerMode, C('min', ''), C('sec', ''), C('at', '')].join('|'); }
  var lastTimer = timerKey();
  PX.onLive(function () {
    texts(); clouds(); lastPill = null;
    var k = timerKey(); if (k !== lastTimer) { lastTimer = k; start(); } else tick();
  });
})();
