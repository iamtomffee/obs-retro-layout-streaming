/* tomffee overlay pack - shared helpers (classic script, works from file://) */
(function () {
  'use strict';
  var Q = new URLSearchParams(location.search);
  // Settings order (highest first):
  //   control-panel override for this exact source URL (settings.local.js / config.layout.js "inst")
  //   > URL parameter
  //   > control-panel live settings (settings.local.js) > saved layout (config.layout.js) > config.js
  //     (in each of these: "page.key" first, then "key")
  //   > built-in default
  // Without the control panel the two extra files are absent and this is exactly the old order (URL > config.js > default).
  var CFG = window.PACK_CONFIG || {}, PAGE = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  var PREFIX = { 'now-playing': ['nowPlaying', 'now-playing'] }[PAGE] || [PAGE];
  function layer(o) { o = o || {}; return { values: o.values || {}, inst: o.inst || {} }; }
  var LIVE = layer(window.PACK_LIVE), LAYOUT = layer(window.PACK_LAYOUT);
  var NOKEY = { test: 1, preview: 1, pin: 1, debug: 1, relay: 1, panel: 1, testdur: 1 };
  // canonical id of this source = page + its URL parameters (sorted, without test/debug params); null when the URL has none
  var INST = (function () {
    var ps = []; Q.forEach(function (v, k) { if (!NOKEY[k]) ps.push([k, v]); });
    if (!ps.length) return null;
    ps.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0; });
    return PAGE + '?' + ps.map(function (p) { return encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1]); }).join('&');
  })();
  function set(v) { return !(v === undefined || v === null || v === ''); }
  function lookup(k, prefixes, bare) {
    var i, j, v, L = [LIVE, LAYOUT];
    if (INST) for (i = 0; i < 2; i++) { var o = L[i].inst[INST]; if (o && set(o[k])) return String(o[k]); }
    if (Q.has(k)) return Q.get(k);
    var vals = [LIVE.values, LAYOUT.values, CFG];
    for (i = 0; i < vals.length; i++) {
      for (j = 0; j < prefixes.length; j++) { v = vals[i][prefixes[j] + '.' + k]; if (set(v)) return String(v); }
      if (bare !== false) { v = vals[i][k]; if (set(v)) return String(v); }
    }
    return null;
  }
  function raw(k) { return lookup(k, PREFIX, true); }
  function P(k, d) { var v = raw(k); return v === null ? d : v; }
  function N(k, d) { var v = parseFloat(raw(k)); return isNaN(v) ? d : v; }
  function B(k, d) { var v = raw(k); if (v === null) return d; v = v.toLowerCase(); return !(v === '0' || v === 'false' || v === 'no' || v === 'off'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }


  // ---------- language (default Slovak; ?lang=en or lang:'en' in config.js for English) ----------
  var LANG = (P('lang', 'sk') || 'sk').toLowerCase() === 'en' ? 'en' : 'sk';
  var DICT = {
    sk: { ticker: 'Trading|Kód|WoW|LoL|Káva|Dobrá nálada', goal: 'Cieľ followerov', goalShort: 'Cieľ', goalDone: 'Cieľ splnený',
      ssPill: 'Čoskoro začíname', ssTitle: 'Stream začína o', ssSub: 'Daj si kávu. Chat je otvorený.', ssGo: 'Ideme na to', ssLive: 'Naživo', ssLiveBig: 'Sme live.', ssThanks: 'Vďaka, že si tu.',
      brbPill: 'Chvíľu preč', brbTitle: 'Hneď som|späť.', brbSub: 'Idem si doliať kávu.', brbAway: 'Preč už',
      endPill: 'Stream skončil', endTitle: 'Vďaka za|pozeranie.', endSub: 'Uvidíme sa nabudúce.',
      jcTitle: 'Pokec v chate', jcTopic: 'Pokec a pohoda', jcToday: 'Dnes', jcChat: 'Chat naživo', npLabel: 'Teraz hrá' },
    en: { ticker: 'Trading|Code|WoW|LoL|Coffee|Good vibes', goal: 'Follower goal', goalShort: 'Goal', goalDone: 'Goal reached',
      ssPill: 'Starting soon', ssTitle: 'Stream starts in', ssSub: 'Grab a coffee. Chat is open.', ssGo: "Let's go", ssLive: 'Live', ssLiveBig: 'We\u2019re live.', ssThanks: 'Thanks for being here.',
      brbPill: 'Away for a moment', brbTitle: 'Be right|back.', brbSub: 'Refilling the coffee.', brbAway: 'Away',
      endPill: 'Stream ended', endTitle: 'Thanks for|watching.', endSub: 'See you next time.',
      jcTitle: 'Just chatting', jcTopic: 'Chill & chat', jcToday: 'Today', jcChat: 'Live chat', npLabel: 'Now playing' }
  };
  function T(k) { return DICT[LANG][k]; }
  function translate(root) { (root || document).querySelectorAll('[data-t]').forEach(function (e) { e.textContent = T(e.getAttribute('data-t')); }); }

  // ---------- "scene became active" hook (OBS browser source API + fallbacks) ----------
  // fn() is called every time the source becomes active/visible again (OBS scene switch), NOT on the first page load.
  function onActive(fn) {
    var last = 0;
    function fire() { var n = Date.now(); if (n - last < 400) return; last = n; fn(); }
    window.addEventListener('obsSourceActiveChanged', function (e) { if (e && e.detail && e.detail.active) fire(); });
    window.addEventListener('obsSourceVisibleChanged', function (e) { if (e && e.detail && e.detail.visible) fire(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') fire(); });
    window.__activations = function () { return last; };
    window.__fireActive = fire;
  }

  var SPARK = '<svg viewBox="0 0 24 24"><path d="M12 0c.9 6.4 5.6 11.1 12 12-6.4.9-11.1 5.6-12 12-.9-6.4-5.6-11.1-12-12C6.4 11.1 11.1 6.4 12 0z"/></svg>';

  // ---------- line icons (used by alerts + BotRix assets) ----------
  var ICONS = {
    follow: '<path d="M12 20.5s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"/>',
    sub: '<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M12 9v11M3.5 13h17M12 9C9 9 7.5 7.8 7.5 6.3S9 4.2 10.3 4.8C11.3 5.3 12 7 12 9zm0 0c3 0 4.5-1.200 4.5-2.700S15 4.200 13.700 4.800C12.700 5.300 12 7 12 9z"/>',
    kicks: '<path d="M13.500 2.500L5 13.500h6l-1 8 8.500-11h-6z"/>',
    host: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20c.4-3.600 2.800-5.500 6-5.500s5.600 1.900 6 5.500"/><circle cx="17.500" cy="9" r="2.400"/><path d="M17.500 14.200c2.100.2 3.500 1.700 3.800 4.300"/>',
    reward: '<path d="M4 8h16l-1.500 11h-13zM8.500 8V6.500a3.500 3.500 0 0 1 7 0V8"/>'
  };
  function icon(name, size, color, sw) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || '#ffd23f') + '" stroke-width="' + (sw || 1.6) + '" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.follow) + '</svg>';
  }

  // ---------- ambient background ----------
  function grainTile() {
    var c = document.createElement('canvas'); c.width = c.height = 220; var x = c.getContext('2d'), d = x.createImageData(220, 220), r = rng(3);
    for (var i = 0; i < d.data.length; i += 4) { var v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return c.toDataURL();
  }
  // opts: motif 'chart' | 'code' | 'none', speed, alpha, y (top of motif band), h (band height), hole [x,y,w,h,radius]
  function ambient(o) {
    o = o || {};
    var bg = document.createElement('div'); bg.id = 'bg';
    bg.innerHTML = '<div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div><div class="grid"></div>' + (o.motif && o.motif !== 'none' ? '<canvas width="1920" height="1080"></canvas>' : '') + '<div class="grain"></div><div class="vig"></div>';
    document.body.insertBefore(bg, document.body.firstChild);
    bg.querySelector('.grain').style.backgroundImage = 'url(' + grainTile() + ')';
    if (o.hole) { // transparent rounded window (for the camera) cut out of the whole background
      var h = o.hole, svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><defs><mask id="m"><rect width="1920" height="1080" fill="white"/><rect x="' + h[0] + '" y="' + h[1] + '" width="' + h[2] + '" height="' + h[3] + '" rx="' + (h[4] || 0) + '" fill="black"/></mask></defs><rect width="1920" height="1080" fill="white" mask="url(#m)"/></svg>';
      var url = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
      bg.style.webkitMaskImage = url; bg.style.maskImage = url; bg.style.webkitMaskSize = bg.style.maskSize = '1920px 1080px';
    }
    var cv = bg.querySelector('canvas'); if (!cv) return;
    var ctx = cv.getContext('2d'), R = rng(o.seed || 12), speed = (o.speed || 1) * N('speed', 1), alpha = o.alpha === undefined ? 1 : o.alpha;
    var y0 = o.y === undefined ? 560 : o.y, bh = o.h === undefined ? 440 : o.h, last = performance.now(), t0 = last;
    if (o.motif === 'chart') {
      var STEP = 26, cs = [], price = 0.5, x = -STEP * 2;
      function mk() { var open = price; price += (R() - 0.5) * 0.16 + (0.5 - price) * 0.05; price = Math.max(0.06, Math.min(0.94, price)); var hi = Math.max(open, price) + R() * 0.05, lo = Math.min(open, price) - R() * 0.05; return { o: open, c: price, h: hi, l: lo }; }
      var n = Math.ceil(1920 / STEP) + 4; for (var i = 0; i < n; i++) { var cd = mk(); cd.x = x; x += STEP; cs.push(cd); }
      var ma = [], off = 0;
      var drawChart = function (now) {
        var dt = Math.min(0.1, (now - last) / 1000); last = now; off += 14 * speed * dt;
        while (off >= STEP) { off -= STEP; cs.shift(); var c2 = mk(); cs.push(c2); }
        ctx.clearRect(0, 0, 1920, 1080); ctx.globalAlpha = alpha;
        function Y(v) { return y0 + bh * (1 - v); }
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.05)';
        for (var g = 0; g <= 4; g++) { ctx.beginPath(); ctx.moveTo(0, Math.round(Y(g / 4)) + .5); ctx.lineTo(1920, Math.round(Y(g / 4)) + .5); ctx.stroke(); }
        var pts = [];
        for (var k = 0; k < cs.length; k++) {
          var c = cs[k], cx = Math.round(k * STEP - off), up = c.c >= c.o;
          ctx.strokeStyle = up ? 'rgba(242,239,230,.30)' : 'rgba(242,239,230,.16)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(cx + .5, Y(c.h)); ctx.lineTo(cx + .5, Y(c.l)); ctx.stroke();
          var top = Y(Math.max(c.o, c.c)), hh = Math.max(2, Math.abs(Y(c.o) - Y(c.c)));
          if (up) { ctx.fillStyle = 'rgba(242,239,230,.07)'; ctx.fillRect(cx - 5, top, 11, hh); ctx.strokeRect(cx - 4.5, top + .5, 10, hh); } else { ctx.fillStyle = 'rgba(242,239,230,.14)'; ctx.fillRect(cx - 5, top, 11, hh); }
          pts.push([cx, Y((c.o + c.c) / 2)]);
        }
        // smooth yellow "moving average" line
        ctx.strokeStyle = 'rgba(255,210,63,.75)'; ctx.lineWidth = 2.5; ctx.beginPath();
        for (var m = 0; m < pts.length; m++) { var s = 0, cnt = 0; for (var q = Math.max(0, m - 7); q <= m; q++) { s += pts[q][1]; cnt++; } var yy = s / cnt; if (m === 0) ctx.moveTo(pts[m][0], yy); else ctx.lineTo(pts[m][0], yy); }
        ctx.stroke(); ctx.globalAlpha = 1; requestAnimationFrame(drawChart);
      };
      requestAnimationFrame(drawChart);
    } else if (o.motif === 'code') {
      // abstract "code editor": rows of rounded tokens that type themselves in, scrolling up. No real text.
      var LH = 34, rows = [], ytop = y0, maxRows = Math.floor(bh / LH), scroll = 0, tNext = 0, cur = null;
      function newRow(i) { var indent = [0, 0, 1, 1, 1, 2, 2, 3][Math.floor(R() * 8)], toks = [], nt = 2 + Math.floor(R() * 4); for (var j = 0; j < nt; j++) toks.push({ w: 36 + Math.floor(R() * 150), hot: R() > 0.86 }); if (R() > 0.82) toks = []; return { indent: indent, toks: toks, shown: 0 }; }
      for (var pr = 0; pr < maxRows - 1; pr++) { var rr = newRow(); rr.shown = 99999; rows.push(rr); }
      var drawCode = function (now) {
        var dt = Math.min(0.1, (now - last) / 1000), t = (now - t0) / 1000; last = now; tNext -= dt * speed;
        if (tNext <= 0) { tNext = 0.16; if (!cur || cur.shown >= cur.total) { cur = newRow(); cur.total = cur.toks.reduce(function (a, k) { return a + k.w; }, 0); rows.push(cur); if (rows.length > maxRows) { rows.shift(); } } cur.shown += 46; }
        ctx.clearRect(0, 0, 1920, 1080); ctx.globalAlpha = alpha;
        var xs = 1140, base = ytop + (maxRows - rows.length) * LH;
        for (var r = 0; r < rows.length; r++) {
          var row = rows[r], x2 = xs + row.indent * 44, y = base + r * LH, left = row.shown;
          ctx.fillStyle = 'rgba(242,239,230,.07)'; ctx.fillRect(xs - 60, y + 8, 18, 3);
          for (var j = 0; j < row.toks.length && left > 0; j++) { var tk = row.toks[j], w = Math.min(tk.w, left); left -= tk.w; ctx.fillStyle = tk.hot ? 'rgba(255,210,63,.55)' : 'rgba(242,239,230,.14)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x2, y, w, 14, 7) : ctx.rect(x2, y, w, 14); ctx.fill(); x2 += tk.w + 12; }
          if (r === rows.length - 1 && Math.floor(t * 1.6) % 2 === 0) { ctx.fillStyle = 'rgba(255,210,63,.9)'; ctx.fillRect(Math.min(x2, 1850), y - 3, 4, 20); }
        }
        ctx.globalAlpha = 1; requestAnimationFrame(drawCode);
      };
      requestAnimationFrame(drawCode);
    }
    return bg;
  }

  // ---------- ticker ----------
  function ticker(el, text, dark) {
    var items = String(text).split('|').map(function (s) { return s.trim(); }).filter(Boolean), one = '';
    items.forEach(function (it) { one += '<span>' + esc(it) + '</span>' + SPARK; });
    var all = ''; for (var i = 0; i < 8; i++) all += one;
    el.className = 'ticker' + (dark ? ' dark' : ''); el.innerHTML = '<div class="track">' + all + '</div>';
  }

  // ---------- slim camera frame ----------
  function frame(parent, x, y, w, h, b, r) {
    b = b === undefined ? 8 : b; r = r === undefined ? 20 : r;
    var f = document.createElement('div'); f.className = 'camframe';
    f.style.left = (x - b) + 'px'; f.style.top = (y - b) + 'px'; f.style.width = (w + 2 * b) + 'px'; f.style.height = (h + 2 * b) + 'px'; f.style.borderWidth = b + 'px'; f.style.borderRadius = r + 'px';
    f.innerHTML = '<div class="br" style="left:-' + b + 'px;top:-' + b + 'px;border-width:3px 0 0 3px;border-top-left-radius:' + r + 'px"></div><div class="br" style="right:-' + b + 'px;bottom:-' + b + 'px;border-width:0 3px 3px 0;border-bottom-right-radius:' + r + 'px"></div><div class="live" style="right:' + (14 - b) + 'px;top:' + (14 - b) + 'px"></div>';
    parent.appendChild(f); return f;
  }

  // ---------- theme (control panel / config.js 'theme.*'); defaults = the original retro palette ----------
  var PAL = { primary: '#ffd23f', gold: '#c9a227', cream: '#fff0c0', ink: '#120e1a' };
  function hex(k, d) { var v = String(raw(k) || '').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d; }
  function mix(a, b, t) { var A = parseInt(a.slice(1), 16), B2 = parseInt(b.slice(1), 16), o = '#'; [16, 8, 0].forEach(function (s) { var x = Math.round(((A >> s) & 255) * (1 - t) + ((B2 >> s) & 255) * t); o += (x < 16 ? '0' : '') + x.toString(16); }); return o; }
  var THEME = null;
  function theme() {
    if (THEME) return THEME;
    var t = { primary: hex('theme.primary', PAL.primary), gold: hex('theme.gold', PAL.gold), cream: hex('theme.cream', PAL.cream), ink: hex('theme.ink', PAL.ink) };
    var op = parseFloat(raw('theme.bgop')); t.bgop = isNaN(op) ? 1 : Math.max(0, Math.min(1.5, op));
    var map = {}, changed = false;
    Object.keys(PAL).forEach(function (k) { if (t[k] !== PAL[k]) { map[PAL[k].slice(1)] = t[k]; changed = true; } });
    if (t.primary !== PAL.primary) map['3b1d0e'] = mix(t.primary, '#000000', 0.78);   // dark extrude under yellow titles follows the accent
    t.map = changed ? map : null; THEME = t; return t;
  }
  var RECOLOR = /#(ffd23f|c9a227|fff0c0|120e1a|3b1d0e)(?![0-9a-f])/gi;
  function recolor(s) { var m = theme().map; return m ? String(s).replace(RECOLOR, function (c) { return m[c.slice(1).toLowerCase()] || c; }) : s; }
  function bgop(v) { var t = theme().bgop; return t === 1 ? v : Math.min(1, Math.round(v * t * 1000) / 1000); }

  // ---------- live settings from the relay control panel (SSE /live). Silent when the relay is not running. ----------
  var RELAY = Q.get('relay') || (/^http:\/\/(127\.0\.0\.1|localhost)/.test(location.origin) ? location.origin : 'http://127.0.0.1:8787');
  var liveFns = [], reloadKeys = ['lang', 'channel'];
  function applyGlobal() {
    var t = theme(), r = document.documentElement.style;
    r.setProperty('--y', t.primary); r.setProperty('--gold', t.gold); r.setProperty('--cream', t.cream); r.setProperty('--ink', t.ink);
    r.visibility = B('visible', true) ? '' : 'hidden';
  }
  function onLive(fn) { liveFns.push(fn); }
  function reloadOn(keys) { reloadKeys = reloadKeys.concat(keys); }
  function snap() { return reloadKeys.map(function (k) { return raw(k); }).join('\u0001'); }
  function setLive(d) {
    var before = JSON.stringify([LIVE, LAYOUT]), keysBefore = snap();
    LIVE = layer(d.live); LAYOUT = layer(d.layout);
    if (JSON.stringify([LIVE, LAYOUT]) === before) return;
    if (snap() !== keysBefore) { location.reload(); return; }
    THEME = null; applyGlobal();
    liveFns.forEach(function (fn) { try { fn(); } catch (e) { console.warn('live update failed', e); } });
  }
  // OBS "Local file" sources (origin http://absolute) may not reach the relay (Chromium blocks public -> loopback requests).
  // Then the page re-reads its sibling files settings.local.js + config.layout.js (same origin, written by the relay) every second.
  function fromJs(txt, name) {
    var i = txt ? txt.indexOf('window.' + name) : -1; if (i < 0) return null;
    var a = txt.indexOf('{', i), z = txt.lastIndexOf('}');
    try { return a > 0 && z > a ? JSON.parse(txt.slice(a, z + 1)) : null; } catch (e) { return undefined; }
  }
  var wsOpen = false, polling = false;
  function pollFiles() {
    if (wsOpen) { polling = false; return; }
    var base = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, ''), get = function (f) { return fetch(base + f + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }); };
    Promise.all([get('settings.local.js'), get('config.layout.js')]).then(function (t) {
      var lv = fromJs(t[0], 'PACK_LIVE'), ly = fromJs(t[1], 'PACK_LAYOUT');
      if (lv !== undefined && ly !== undefined && !wsOpen) setLive({ live: lv, layout: ly });
      setTimeout(pollFiles, 1000);
    }, function () { polling = false; /* file:// pages cannot fetch: saved settings still apply on the next refresh */ });
  }
  // WebSocket, not EventSource: OBS browser sources share Chromium's 6-connections-per-host limit with the /events streams.
  // Panel preview frames (?preview=1) get their settings pushed by the panel itself.
  function connectLive() {
    if (Q.has('preview') || typeof WebSocket === 'undefined' || Q.get('panel') === '0') return;
    var ws, opened = false;
    try { ws = new WebSocket(RELAY.replace(/^http/, 'ws') + '/live?page=' + encodeURIComponent(PAGE) + '&inst=' + encodeURIComponent(INST || '')); }
    catch (e) { ws = null; }
    function retry() {
      wsOpen = false;
      if (!opened && location.origin !== RELAY && !polling) { polling = true; pollFiles(); }
      setTimeout(connectLive, opened ? 1000 : 5000);
    }
    if (!ws) return retry();
    ws.onopen = function () { opened = wsOpen = true; };
    ws.onmessage = function (m) { var d; try { d = JSON.parse(m.data); } catch (e) { return; } if (d.type === 'settings') setLive(d); };
    ws.onclose = retry;
    window.__liveWS = ws;
  }
  applyGlobal();
  connectLive();

  window.PX = { LANG: LANG, T: T, translate: translate, onActive: onActive, P: P, N: N, B: B, esc: esc, rng: rng, ambient: ambient, ticker: ticker, frame: frame, icon: icon, ICONS: ICONS, SPARK: SPARK,
    get: lookup, PAGE: PAGE, INST: INST, PREVIEW: Q.has('preview'), RELAY: RELAY, onLive: onLive, setLive: setLive, reloadOn: reloadOn, theme: theme, recolor: recolor, bgop: bgop, mix: mix };
})();
