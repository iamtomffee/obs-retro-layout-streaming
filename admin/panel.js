/* tomffee overlays - live control panel (served by kick-relay at /admin, local only). No build step, no dependencies.
   Every change is POSTed to /api/settings; the relay stores it in settings.local.json and pushes it to all open overlays over SSE /live. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var store = { get: function (k, d) { try { var v = localStorage.getItem('panel.' + k); return v === null ? d : v; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem('panel.' + k, v); } catch (e) {} } };

  // ---------------------------------------------------------------- state
  var S = { live: { values: {}, inst: {} }, layout: { values: {}, inst: {} }, config: {}, overlays: [], status: null, loaded: false };
  var ui = { scene: store.get('scene', 'gaming'), layer: null, tab: store.get('tab', 'layer'), pin: store.get('pin', 'follow'), pinmsg: !!store.get('pinmsg', ''), tv: store.get('tv', 'starting-soon'), snap: true, dragging: false, inflight: 0, updaters: [] };
  var JC_CHAT = 'chat?bg=0&h=648&max=8&size=44&w=424&x=1400&y=184';   // the "Chat JC" source URL from SETUP-SK.md
  function norm(l) { l = l || {}; return { values: l.values || {}, inst: l.inst || {} }; }
  function has(v) { return !(v === undefined || v === null || v === ''); }

  // ---------------------------------------------------------------- fields
  // F(key, label, type, default, opts): type num | range | sel | txt | col | chk. opts.inst = source id (settings for one exact OBS URL), opts.alt = fallback keys
  function F(key, label, type, def, o) { o = o || {}; o.key = key; o.label = label; o.type = type; o.def = def; return o; }
  function fid(f) { return (f.inst ? f.inst + '|' : '') + f.key; }
  function dflt(f) { return typeof f.def === 'function' ? f.def() : f.def; }
  function rawLive(f) { if (f.inst) { var o = S.live.inst[f.inst]; return o ? o[f.key] : undefined; } return S.live.values[f.key]; }
  function isMod(f) { return has(rawLive(f)); }
  function eff(f) {
    var i, j, o;
    if (f.inst) {
      for (i = 0; i < 2; i++) { o = [S.live, S.layout][i].inst[f.inst]; if (o && has(o[f.key])) return o[f.key]; }
      var q = new URLSearchParams(f.inst.split('?')[1] || ''); if (q.has(f.key)) return q.get(f.key);
    }
    // same order as assets/core.js: per layer (live > layout > config.js) the page-prefixed key first, then the fallbacks
    var keys = f.inst ? (f.page || []).map(function (p) { return p + '.' + f.key; }).concat([f.key]) : [f.key].concat(f.alt || []);
    var L = [S.live.values, S.layout.values, S.config];
    for (i = 0; i < L.length; i++) for (j = 0; j < keys.length; j++) if (has(L[i][keys[j]])) return L[i][keys[j]];
    return dflt(f);
  }
  function num(f) { var v = parseFloat(eff(f)); if (isNaN(v)) v = parseFloat(dflt(f)); return isNaN(v) ? 0 : v; }
  function on(f) { var v = String(eff(f)).toLowerCase(); return !(v === '0' || v === 'false' || v === 'no' || v === 'off'); }

  // ---------------------------------------------------------------- writing (optimistic, batched, undoable)
  var pending = { values: {}, inst: {} }, sendT = null, batch = null, undoStack = [];
  function writeLocal(f, v) {
    if (f.inst) { var o = S.live.inst[f.inst] || (S.live.inst[f.inst] = {}); if (has(v)) o[f.key] = v; else { delete o[f.key]; if (!Object.keys(o).length) delete S.live.inst[f.inst]; } }
    else if (has(v)) S.live.values[f.key] = v; else delete S.live.values[f.key];
  }
  function queue(f, v) {
    if (f.inst) (pending.inst[f.inst] = pending.inst[f.inst] || {})[f.key] = has(v) ? v : null; else pending.values[f.key] = has(v) ? v : null;
    if (!sendT) sendT = setTimeout(flush, 40);
  }
  function flush() { sendT = null; var body = pending; pending = { values: {}, inst: {} }; post('/api/settings', body).catch(function () {}); }
  function beginBatch() { if (!batch) batch = {}; }
  function endBatch() { if (batch && Object.keys(batch).length) { undoStack.push(batch); if (undoStack.length > 200) undoStack.shift(); } batch = null; $('#undo').disabled = !undoStack.length; }
  function set(f, v, noRefresh) {
    var own = !batch; beginBatch();
    var id = fid(f); if (!(id in batch)) batch[id] = { f: f, prev: rawLive(f) };
    writeLocal(f, v); queue(f, v);
    if (own) endBatch();
    if (!noRefresh) refresh();
  }
  function setMany(pairs) { var own = !batch; beginBatch(); pairs.forEach(function (p) { set(p[0], p[1], true); }); if (own) endBatch(); refresh(); }
  function undo() {
    var b = undoStack.pop(); if (!b) return;
    Object.keys(b).forEach(function (id) { writeLocal(b[id].f, b[id].prev); queue(b[id].f, b[id].prev); });
    $('#undo').disabled = !undoStack.length; refresh(); toast('Späť');
  }
  function post(url, body) {
    ui.inflight++;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); })
      .then(function (j) { ui.inflight--; if (!ui.inflight && !ui.dragging && !sendT && j.live) { S.live = norm(j.live); S.layout = norm(j.layout); refresh(); } return j; },
        function (e) { ui.inflight--; toast('Chyba: ' + e.message, true); throw e; });
  }

  // ---------------------------------------------------------------- layer definitions
  var CF = 'camera-frame.', JC = 'just-chatting-frame.', NP = 'nowPlaying.', AL = 'alerts.', CH = 'chat.';
  var npAlt = function (k) { return ['now-playing.' + k]; };
  var snap = function (v) { return ui.snap ? Math.round(v / 4) * 4 : Math.round(v); };
  function rectLayer(o) {
    o.start = function () { return { x: num(o.x), y: num(o.y), w: o.w ? num(o.w) : 0, h: o.h ? num(o.h) : 0 }; };
    o.rect = o.rect || function () { var s = o.start(); return { x: s.x, y: s.y, w: o.w ? s.w : o.bw, h: o.h ? s.h : o.bh }; };
    o.drag = function (s, dx, dy) { return [[o.x, snap(s.x + dx)], [o.y, snap(s.y + dy)]]; };
    if (o.w) o.resize = function (s, dx, dy) { return [[o.w, Math.max(o.minW || 40, snap(s.w + dx))], [o.h, Math.max(o.minH || 40, snap(s.h + dy))]]; };
    return o;
  }
  var CAM = { x: F(CF + 'x', 'X', 'num', 36), y: F(CF + 'y', 'Y', 'num', 728), w: F(CF + 'w', 'Šírka', 'num', 560), h: F(CF + 'h', 'Výška', 'num', 316) };
  var GOAL = {
    vis: F(CF + 'goal', 'Zobraziť goal', 'chk', 1), size: F(CF + 'goalsize', 'Typ', 'sel', 'small', { opts: [['small', 'nízky pásik (v8)'], ['big', 'veľký box (v7)']] }),
    w: F(CF + 'goalw', 'Šírka pásika', 'num', 300, { min: 160 }), scale: F(CF + 'goalscale', 'Mierka', 'range', 1, { min: 0.6, max: 2, step: 0.05 }),
    pos: F(CF + 'goalpos', 'Poloha', 'sel', 'top', { opts: [['top', 'nad kamerou'], ['bottom', 'pod kamerou']] }),
    dx: F(CF + 'goaldx', 'Posun X', 'num', 0), dy: F(CF + 'goaldy', 'Posun Y', 'num', 0), segs: F(CF + 'segs', 'Dieliky', 'num', 12, { min: 4, max: 40 })
  };
  var GOALDATA = [F('target', 'Cieľ (prázdne = auto)', 'num', '', { placeholder: 'auto' }), F('step', 'Krok auto cieľa', 'num', 10), F('current', 'Ručný počet', 'num', '', { placeholder: 'živo z Kicku' })];
  var CHAT = { x: F(CH + 'x', 'X', 'num', 32), y: F(CH + 'y', 'Y', 'num', 140), w: F(CH + 'w', 'Šírka', 'num', 440), h: F(CH + 'h', 'Výška', 'num', 460) };
  var NPF = {
    vis: F(NP + 'visible', 'Zobraziť', 'chk', 1, { alt: npAlt('visible') }),
    size: F(NP + 'size', 'Veľkosť', 'sel', 'mini', { alt: npAlt('size'), opts: [['mini', 'mini (tenký pásik)'], ['compact', 'compact'], ['full', 'full (veľká karta)']] }),
    frame: F(NP + 'frame', 'Rámik', 'sel', 'subtle', { alt: npAlt('frame'), opts: [['subtle', 'jemný zlatý'], ['loud', 'výrazný žiarivý']] }),
    pos: F(NP + 'pos', 'Roh', 'sel', 'tl', { alt: npAlt('pos'), opts: [['tl', 'hore vľavo'], ['tr', 'hore vpravo'], ['bl', 'dole vľavo'], ['br', 'dole vpravo']] }),
    margin: F(NP + 'margin', 'Okraj', 'num', 32, { alt: npAlt('margin') }),
    scale: F(NP + 'scale', 'Mierka', 'range', 1, { alt: npAlt('scale'), min: 0.3, max: 3, step: 0.05 }),
    bgop: F(NP + 'bgop', 'Tmavosť pozadia', 'range', 0.8, { alt: npAlt('bgop'), min: 0, max: 1, step: 0.05 }),
    art: F(NP + 'art', 'Obal albumu', 'chk', 1, { alt: npAlt('art') }),
    show: F(NP + 'show', 'Zobraziť na (s)', 'num', 0, { alt: npAlt('show'), min: 0, note: '0 = stále' }),
    hidepause: F(NP + 'hidepause', 'Skryť pri pauze', 'chk', 1, { alt: npAlt('hidepause') })
  };
  NPF.x = F(NP + 'x', 'X od rohu', 'num', function () { return num(NPF.margin); }, { alt: npAlt('x') });
  NPF.y = F(NP + 'y', 'Y od rohu', 'num', function () { return num(NPF.margin); }, { alt: npAlt('y') });
  var ALF = {
    vis: F(AL + 'visible', 'Zobraziť alerty', 'chk', 1), pos: F(AL + 'pos', 'Roh', 'sel', 'tr', { opts: [['tl', 'hore vľavo'], ['tc', 'hore v strede'], ['tr', 'hore vpravo'], ['bl', 'dole vľavo'], ['br', 'dole vpravo']] }),
    margin: F(AL + 'margin', 'Okraj', 'num', 32), scale: F(AL + 'scale', 'Mierka', 'range', 1, { min: 0.3, max: 2, step: 0.05 }),
    dur: F(AL + 'dur', 'Trvanie (s)', 'num', 5, { min: 1, max: 30 }), vol: F(AL + 'vol', 'Hlasitosť', 'range', 0.6, { min: 0, max: 1, step: 0.05 }),
    sound: F(AL + 'sound', 'Zvuk', 'chk', 1), tipsound: F(AL + 'tipsound', 'Zvuk tipu', 'sel', 'gift', { opts: [['gift', 'gift'], ['sub', 'sub'], ['follow', 'follow'], ['kicks', 'kicks'], ['host', 'host'], ['tip', 'vlastný sounds/tip.wav']] }),
    tipnote: F(AL + 'tipnote', 'Správa pri tipe', 'chk', 1), goalalert: F(AL + 'goalalert', 'Alert pri splnení cieľa', 'chk', 1)
  };
  function alertBase() {
    var pos = String(eff(ALF.pos)), M = num(ALF.margin), h = pos.charAt(1);
    return { x: h === 'l' ? M : h === 'r' ? 1920 - M - 320 : 800, y: pos.charAt(0) === 't' ? M + 64 : 1080 - M - 400 };
  }
  ALF.x = F(AL + 'x', 'X (karta)', 'num', function () { return alertBase().x; });
  ALF.y = F(AL + 'y', 'Y (karta)', 'num', function () { return alertBase().y; });
  ALF.style = F(AL + 'style', 'Štýl alertu', 'sel', 'v2', { rerender: true, opts: [['v2', 'v2 – vodorovná karta'], ['v1', 'v1 – pôvodná vertikálna']] });
  ALF.v2x = F(AL + 'v2x', 'X (karta)', 'num', 700); ALF.v2y = F(AL + 'v2y', 'Y (karta)', 'num', 200);
  ALF.msg = F(AL + 'msg', 'Správa od diváka', 'chk', 1);
  function isV2() { return eff(ALF.style) !== 'v1'; }
  var ICONS2 = ['animal-bear-t7', 'animal-dragon-t9', 'animal-lion-t1', 'animal-tiger-t11', 'animal-wolf-t3', 'animal-wolf-t5', 'artifact-heart-t3', 'artifact-heart-winged-t4', 'gem-crystal', 'gem-diamond', 'gem-ruby-frame-t9', 'gem-sparkle-t1', 'gem-sparkle-t3', 'gem-t11', 'heart-horned-t5', 'heart-ruby', 'heart-t1', 'heart-winged-bronze-t12', 'heart-winged-t4', 'heart-winged-violet', 'knight-t11', 'knight-t12', 'knight-t1', 'knight-t2', 'knight-t5', 'knight-t7', 'knight-t9', 'notif-follower-1', 'notif-follower-2', 'notif-gift-1', 'notif-gift-2', 'notif-gift-small', 'notif-gift-t6', 'notif-sub-1', 'notif-sub-2', 'potion', 'sparkle-gold', 'sparkle-spiral', 'sparkle-spiral-t10', 'sparkle-violet'];

  var JCF = {
    camx: F(JC + 'camx', 'X', 'num', 76), camy: F(JC + 'camy', 'Y', 'num', 160), camw: F(JC + 'camw', 'Šírka', 'num', 1216), camh: F(JC + 'camh', 'Výška', 'num', 684),
    osd: F(JC + 'osd', 'CH 04 / LIVE', 'chk', 1), bg: F(JC + 'bg', 'Pixelové pozadie', 'chk', 1),
    logox: F(JC + 'logox', 'X', 'num', 64), logoy: F(JC + 'logoy', 'Y', 'num', 52), logo: F(JC + 'logo', 'Zobraziť', 'chk', 1), title: F(JC + 'title', 'Záložka', 'txt', '', { placeholder: 'JUST CHATTING' }),
    chatx: F(JC + 'chatx', 'X', 'num', 1368), chaty: F(JC + 'chaty', 'Y', 'num', 160), chatw: F(JC + 'chatw', 'Šírka', 'num', 472), chath: F(JC + 'chath', 'Výška', 'num', 684), chat: F(JC + 'chat', 'Zobraziť', 'chk', 1), chattab: F(JC + 'chattab', 'Záložka', 'txt', '', { placeholder: 'CHAT' }),
    npx: F(JC + 'npx', 'X', 'num', 80), npy: F(JC + 'npy', 'Y', 'num', 908), np: F(JC + 'np', 'Zobraziť', 'chk', 1), nplabel: F(JC + 'nplabel', 'Nadpis', 'txt', '', { alt: ['nplabel'], placeholder: 'PRÁVE HRÁ' }),
    latestx: F(JC + 'latestx', 'X', 'num', 752), latesty: F(JC + 'latesty', 'Y', 'num', 908), latest: F(JC + 'latest', 'Zobraziť', 'chk', 1), latestlabel: F(JC + 'latestlabel', 'Nadpis', 'txt', '', { placeholder: 'POSLEDNÝ FOLLOWER' }),
    goalx: F(JC + 'goalx', 'X', 'num', 1316), goaly: F(JC + 'goaly', 'Y', 'num', 908), goal: F(JC + 'goal', 'Zobraziť', 'chk', 1)
  };
  function inst(id, key, label, type, def, o) { o = o || {}; o.inst = id; o.page = ['chat']; return F(key, label, type, def, o); }
  var JCM = {
    x: inst(JC_CHAT, 'x', 'X', 'num', 32), y: inst(JC_CHAT, 'y', 'Y', 'num', 140), w: inst(JC_CHAT, 'w', 'Šírka', 'num', 440), h: inst(JC_CHAT, 'h', 'Výška', 'num', 460),
    size: inst(JC_CHAT, 'size', 'Písmo', 'num', 32, { min: 12, max: 120 }), max: inst(JC_CHAT, 'max', 'Max. správ', 'num', 10), bg: inst(JC_CHAT, 'bg', 'Tmavé pozadie', 'chk', 1),
    vis: inst(JC_CHAT, 'visible', 'Zobraziť', 'chk', 1), fade: inst(JC_CHAT, 'fade', 'Zmiznúť po (s)', 'num', 40)
  };

  var tw = (function () { var c = document.createElement('canvas').getContext('2d'); return function (s, font, size) { c.font = size + 'px "' + font + '"'; return c.measureText(String(s)).width; }; })();
  var r4 = function (v) { return Math.round(v / 4) * 4; };

  var LAYERS = {
    camera: rectLayer({ scene: 'gaming', label: 'Kamera', x: CAM.x, y: CAM.y, w: CAM.w, h: CAM.h, vis: F(CF + 'visible', 'Zobraziť rámik + goal', 'chk', 1), minW: 80, minH: 45,
      fields: [CAM.x, CAM.y, CAM.w, CAM.h], note: 'GoPro v OBS nastav (Edit Transform) na rovnaké čísla.' }),
    goal: {
      scene: 'gaming', label: 'Follower goal', vis: GOAL.vis,
      fields: [GOAL.size, GOAL.w, GOAL.scale, GOAL.pos, GOAL.dx, GOAL.dy, GOAL.segs, F('label', 'Nápis', 'txt', '', { placeholder: 'CIEĽ: FOLLOWERI' })].concat(GOALDATA),
      start: function () { return { dx: num(GOAL.dx), dy: num(GOAL.dy), w: num(GOAL.w) }; },
      rect: function () {
        var x = num(CAM.x), y = num(CAM.y), w = num(CAM.w), h = num(CAM.h), big = eff(GOAL.size) === 'big', gs = big ? 1 : Math.max(0.6, Math.min(2, num(GOAL.scale)));
        var GW = big ? w : Math.max(160, Math.min(w, num(GOAL.w))), GH = big ? 64 : 40, below = eff(GOAL.pos) === 'bottom';
        var gx = x + num(GOAL.dx), gy = (below ? y + h + (big ? 24 : 16) : y - GH - (big ? 24 : 16)) + num(GOAL.dy);
        return below ? { x: gx, y: gy, w: GW * gs, h: GH * gs } : { x: gx, y: gy + GH - GH * gs, w: GW * gs, h: GH * gs };
      },
      drag: function (s, dx, dy) { return [[GOAL.dx, snap(s.dx + dx)], [GOAL.dy, snap(s.dy + dy)]]; },
      resize: function (s, dx) { return eff(GOAL.size) === 'big' ? [] : [[GOAL.w, Math.max(160, snap(s.w + dx / Math.max(0.6, num(GOAL.scale))))]]; }
    },
    chat: rectLayer({ scene: 'gaming', label: 'Chat', x: CHAT.x, y: CHAT.y, w: CHAT.w, h: CHAT.h, vis: F(CH + 'visible', 'Zobraziť', 'chk', 1),
      fields: [CHAT.x, CHAT.y, CHAT.w, CHAT.h, F(CH + 'size', 'Písmo', 'num', 32, { min: 12, max: 120 }), F(CH + 'fade', 'Zmiznúť po (s)', 'num', 40, { note: '0 = nikdy' }), F(CH + 'max', 'Max. správ', 'num', 10),
        F(CH + 'layout', 'Rozloženie', 'sel', 'stack', { opts: [['stack', 'meno nad textom'], ['line', 'v jednom riadku']] }), F(CH + 'bg', 'Tmavé pozadie', 'chk', 1), F(CH + 'colors', 'Farby mien z Kicku', 'chk', 0), F(CH + 'hide', 'Skryť užívateľov', 'txt', '', { placeholder: 'nightbot,botrix' })] }),
    np: {
      scene: 'gaming', label: 'Teraz hrá', vis: NPF.vis, fields: [NPF.size, NPF.frame, NPF.pos, NPF.x, NPF.y, NPF.margin, NPF.scale, NPF.bgop, NPF.art, NPF.show, NPF.hidepause, F(NP + 'nplabel', 'Nadpis (full)', 'txt', '', { alt: ['now-playing.nplabel', 'nplabel'], placeholder: 'PRÁVE HRÁ' })],
      start: function () { var p = String(eff(NPF.pos)); return { x: num(NPF.x), y: num(NPF.y), left: p.charAt(1) === 'l', top: p.charAt(0) !== 'b' }; },
      rect: function () {
        var fr = frame('np');
        try { var c = fr.contentDocument.getElementById('card'), r = c.getBoundingClientRect(); if (r.width > 4 && c.className === 'in') return { x: r.left, y: r.top, w: r.width, h: r.height }; } catch (e) {}
        var s = this.start(), sc = num(NPF.scale), sz = { mini: [300, 48], compact: [380, 64], full: [448, 120] }[eff(NPF.size)] || [300, 48], w = sz[0] * sc, h = sz[1] * sc;
        return { x: s.left ? s.x : 1920 - s.x - w, y: s.top ? s.y : 1080 - s.y - h, w: w, h: h };
      },
      drag: function (s, dx, dy) { return [[NPF.x, Math.max(0, snap(s.x + (s.left ? dx : -dx)))], [NPF.y, Math.max(0, snap(s.y + (s.top ? dy : -dy)))]]; }
    },
    alert: {
      scene: 'gaming', label: 'Alert', vis: ALF.vis,
      get fields() { return isV2() ? [ALF.style, ALF.v2x, ALF.v2y, ALF.scale, ALF.dur, ALF.msg] : [ALF.style, ALF.pos, ALF.margin, ALF.x, ALF.y, ALF.scale, ALF.dur]; },
      extra: function (box) {
        box.appendChild(el('button', { class: 'btn small', text: isV2() ? 'Späť na stred (y 200)' : 'Prichytiť späť k rohu', onclick: function () { setMany(isV2() ? [[ALF.v2x, null], [ALF.v2y, null]] : [[ALF.x, null], [ALF.y, null]]); } }));
      },
      start: function () { return isV2() ? { x: num(ALF.v2x), y: num(ALF.v2y) } : { x: num(ALF.x), y: num(ALF.y) }; },
      rect: function () {
        var s = this.start(), sc = Math.max(0.3, Math.min(3, num(ALF.scale)));
        if (!isV2()) return { x: s.x + 160 - 160 * sc, y: s.y + 200 - 200 * sc, w: 320 * sc, h: 400 * sc };
        try { var b = frame('alert').contentDocument.querySelector('#h2.pin .body').getBoundingClientRect(); if (b.width > 4) return { x: b.left, y: b.top, w: b.width, h: b.height }; } catch (e) {}
        return { x: s.x + 260 - 260 * sc, y: s.y, w: 520 * sc, h: 96 * sc };
      },
      drag: function (s, dx, dy) { return isV2() ? [[ALF.v2x, snap(s.x + dx)], [ALF.v2y, snap(s.y + dy)]] : [[ALF.x, snap(s.x + dx)], [ALF.y, snap(s.y + dy)]]; }
    },
    jcCam: rectLayer({ scene: 'jc', label: 'Kamera (okno)', x: JCF.camx, y: JCF.camy, w: JCF.camw, h: JCF.camh, minW: 160, minH: 90, fields: [JCF.camx, JCF.camy, JCF.camw, JCF.camh, JCF.osd, JCF.bg], note: 'GoPro v OBS nastav na rovnaké čísla.' }),
    jcLogo: rectLayer({ scene: 'jc', label: 'Logo + záložka', x: JCF.logox, y: JCF.logoy, vis: JCF.logo, fields: [JCF.logox, JCF.logoy, JCF.title],
      rect: function () { var ch = String(eff(F('channel', '', 'txt', 'iamtomffee'))), t = String(eff(JCF.title) || 'JUST CHATTING').toUpperCase(); return { x: num(JCF.logox), y: num(JCF.logoy) - 8, w: r4(tw(ch, 'Jersey 10', 74.67) + 32) + r4(tw(t, 'Jersey 10', 56) + 40), h: 72 }; } }),
    jcChat: rectLayer({ scene: 'jc', label: 'Chat panel', x: JCF.chatx, y: JCF.chaty, w: JCF.chatw, h: JCF.chath, vis: JCF.chat, minW: 160, minH: 120, fields: [JCF.chatx, JCF.chaty, JCF.chatw, JCF.chath, JCF.chattab],
      extra: function (box) { box.appendChild(el('button', { class: 'btn small', text: 'Prispôsobiť správy chatu panelu', onclick: fitJcChat })); } }),
    jcMsgs: rectLayer({ scene: 'jc', label: 'Chat správy (Chat JC)', x: JCM.x, y: JCM.y, w: JCM.w, h: JCM.h, vis: JCM.vis, fields: [JCM.x, JCM.y, JCM.w, JCM.h, JCM.size, JCM.max, JCM.fade, JCM.bg],
      note: 'Platí pre OBS zdroj s adresou …/chat.html?x=1400&y=184&w=424&h=648&size=44&max=8&bg=0 (kapitola 3 v SETUP-SK.md). Tieto zmeny majú prednosť pred číslami v adrese.' }),
    jcNp: rectLayer({ scene: 'jc', label: 'Teraz hrá', x: JCF.npx, y: JCF.npy, bw: 608, bh: 104, vis: JCF.np, fields: [JCF.npx, JCF.npy, JCF.nplabel] }),
    jcLatest: rectLayer({ scene: 'jc', label: 'Posledný follower', x: JCF.latestx, y: JCF.latesty, bw: 504, bh: 104, vis: JCF.latest, fields: [JCF.latestx, JCF.latesty, JCF.latestlabel] }),
    jcGoal: rectLayer({ scene: 'jc', label: 'Goal', x: JCF.goalx, y: JCF.goaly, bw: 528, bh: 104, vis: JCF.goal, fields: [JCF.goalx, JCF.goaly, F('label', 'Nápis', 'txt', '', { placeholder: 'CIEĽ: FOLLOWERI' })].concat(GOALDATA) })
  };
  Object.keys(LAYERS).forEach(function (k) { LAYERS[k].id = k; });
  function fitJcChat() {
    var x = num(JCF.chatx), y = num(JCF.chaty), w = num(JCF.chatw), h = num(JCF.chath);
    setMany([[JCM.x, x + 32], [JCM.y, y + 24], [JCM.w, w - 48], [JCM.h, h - 36]]); toast('Chat správy prispôsobené panelu');
  }

  var TV = {
    'starting-soon': { label: 'Starting soon', fields: ['title|Nadpis|Začíname!', 'sub|Podnadpis|STREAM ZAČNE O CHVÍĽU', 'kicker|Malý text hore|iamtomffee uvádza', 'pill|Text odpočtu ({t} = čas)|ŠTART O {t}', 'done|Po odpočte|UŽ TO ZAČÍNA', 'min|Minúty|5|num', 'at|Presný čas (20:30)|'] },
    brb: { label: 'BRB', fields: ['title|Nadpis (| = riadok)|Hneď som|späť', 'sub|Podnadpis|DOLEJ SI KÁVU', 'kicker|Malý text hore|krátka prestávka', 'pill|Text odpočtu ({t} = čas)|SPÄŤ O {t}', 'done|Po odpočte|UŽ SOM SPÄŤ', 'min|Minúty|5|num', 'timer|Časovač|down|sel'] },
    ending: { label: 'Ending', fields: ['title|Nadpis|Ďakujem!', 'sub|Podnadpis|VĎAKA ZA DNEŠNÝ STREAM', 'kicker|Malý text hore|to je pre dnes všetko', 'next|Text v rámčeku|UVIDÍME SA ZAJTRA'] },
    offline: { label: 'Offline', fields: ['title|Nadpis|Offline', 'sub|Podnadpis|STREAMY PO – PI OD 19:00', 'kicker|Malý text hore|momentálne som', 'pill|Text v rámčeku|SLEDUJ IAMTOMFFEE NA KICKU'] }
  };
  function tvFields(page) {
    return TV[page].fields.map(function (d) {
      var p = d.split('|'); if (p[0] === 'title' && p.length > 4) p = [p[0], p[1], p[2] + '|' + p[3]].concat(p.slice(4));
      var type = p[3] || 'txt', o = { placeholder: p[2] };
      if (type === 'sel') o.opts = [['down', 'odpočet SPÄŤ O'], ['up', 'PREČ UŽ (počíta hore)'], ['0', 'bez času']];
      return F(page + '.' + p[0], p[1], type, type === 'txt' ? '' : p[2], o);
    }).concat([F(page + '.motion', 'Pohyb mrakov', 'chk', 1)]);
  }

  var SCENES = {
    gaming: { label: 'V hre', layers: ['camera', 'goal', 'chat', 'np', 'alert'],
      frames: function () { return [['cam', 'camera-frame.html?preview=1'], ['chat', 'chat.html?preview=1&test=1'], ['np', 'now-playing.html?preview=1&test=1&testdur=86400'], ['alert', 'alerts.html?preview=1&pin=' + ui.pin + (ui.pinmsg ? '&pinmsg=1' : '')]]; },
      backdrop: function () { return '<div class="game">GAME</div><div class="cam" style="left:' + num(CAM.x) + 'px;top:' + num(CAM.y) + 'px;width:' + num(CAM.w) + 'px;height:' + num(CAM.h) + 'px">GoPro</div>'; } },
    jc: { label: 'Just Chatting', layers: ['jcCam', 'jcLogo', 'jcChat', 'jcMsgs', 'jcNp', 'jcLatest', 'jcGoal'],
      frames: function () { return [['jc', 'just-chatting-frame.html?preview=1&test=1'], ['jcchat', JC_CHAT.replace(/^chat\?/, 'chat.html?') + '&preview=1&test=1']]; },
      backdrop: function () { return '<div class="cam" style="left:' + num(JCF.camx) + 'px;top:' + num(JCF.camy) + 'px;width:' + num(JCF.camw) + 'px;height:' + num(JCF.camh) + 'px">GoPro</div>'; } },
    tv: { label: 'TV scény', layers: [], frames: function () { return [['tv', ui.tv + '.html?preview=1']]; }, backdrop: function () { return ''; } }
  };

  // ---------------------------------------------------------------- stage
  var stage = $('#stage'), inner = $('#stage-inner'), framesEl = $('#frames'), handlesEl = $('#handles'), backdrop = $('#backdrop'), SCALE = 0.5;
  function fit() { SCALE = stage.clientWidth / 1920; inner.style.transform = 'scale(' + SCALE + ')'; }
  new ResizeObserver(fit).observe(stage);
  function frame(id) { return framesEl.querySelector('iframe[data-id="' + id + '"]'); }
  function buildFrames() {
    var want = SCENES[ui.scene].frames(), keep = {};
    want.forEach(function (w) {
      var f = frame(w[0]);
      if (f && f.getAttribute('data-src') === w[1]) { keep[w[0]] = 1; return; }
      if (f) f.remove();
      f = el('iframe', { 'data-id': w[0], 'data-src': w[1], src: '/' + w[1], tabindex: '-1', title: w[0] }); f.addEventListener('load', pushFrames); framesEl.appendChild(f); keep[w[0]] = 1;
    });
    Array.prototype.forEach.call(framesEl.querySelectorAll('iframe'), function (f) { if (!keep[f.getAttribute('data-id')]) f.remove(); });
  }
  // preview frames (?preview=1) have no connection of their own: the panel pushes its (optimistic) state straight into them
  var lastPush = '';
  function pushFrames(force) {
    var js = JSON.stringify({ live: S.live, layout: S.layout });
    if (js === lastPush && force !== true && !(force && force.type === 'load')) return; lastPush = js;
    Array.prototype.forEach.call(framesEl.querySelectorAll('iframe'), function (f) { try { var px = f.contentWindow.PX; if (px && px.setLive) px.setLive(JSON.parse(js)); } catch (e) {} });
  }
  function renderBackdrop() { var h = SCENES[ui.scene].backdrop(); if (backdrop.__h !== h) { backdrop.innerHTML = h; backdrop.__h = h; } }
  function layerVisible(L) { return !L.vis || on(L.vis); }
  function renderHandles() {
    var ids = SCENES[ui.scene].layers;
    ids.forEach(function (id) {
      var L = LAYERS[id], h = handlesEl.querySelector('[data-layer="' + id + '"]');
      if (!h) { h = el('div', { class: 'h', 'data-layer': id }, [el('div', { class: 'lbl', text: L.label }), L.resize ? el('div', { class: 'rs' }) : null]); handlesEl.appendChild(h); bindDrag(h, L); }
      var r = L.rect();
      h.style.left = r.x + 'px'; h.style.top = r.y + 'px'; h.style.width = Math.max(8, r.w) + 'px'; h.style.height = Math.max(8, r.h) + 'px';
      h.classList.toggle('sel', ui.layer === id); h.classList.toggle('hidden', !layerVisible(L)); h.classList.toggle('lbl-below', r.y < 40);
    });
    Array.prototype.forEach.call(handlesEl.querySelectorAll('.h'), function (h) { if (ids.indexOf(h.getAttribute('data-layer')) < 0) h.remove(); });
    var L = ui.layer && LAYERS[ui.layer], c = $('#coords');
    if (L && L.scene === ui.scene) { var r = L.rect(); c.textContent = L.label + ': x ' + Math.round(r.x) + '  y ' + Math.round(r.y) + '  ·  ' + Math.round(r.w) + '×' + Math.round(r.h); } else c.textContent = '';
  }
  function bindDrag(h, L) {
    h.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault(); select(L.id);
      var resize = e.target.classList.contains('rs') && L.resize, s = L.start(), mx = e.clientX, my = e.clientY;
      ui.dragging = true; beginBatch(); h.setPointerCapture(e.pointerId);
      function move(ev) {
        var dx = (ev.clientX - mx) / SCALE, dy = (ev.clientY - my) / SCALE;
        (resize ? L.resize(s, dx, dy) : L.drag(s, dx, dy)).forEach(function (p) { if (String(eff(p[0])) !== String(p[1])) set(p[0], p[1], true); });
        refresh();
      }
      function up() { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); ui.dragging = false; endBatch(); refresh(); }
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  }
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); return; }
    if (!ui.layer || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    var L = LAYERS[ui.layer]; if (L.scene !== ui.scene) return;
    e.preventDefault();
    var step = e.altKey ? 1 : e.shiftKey ? 40 : 4, was = ui.snap; ui.snap = !e.altKey && was;
    setMany(L.drag(L.start(), d[0] * step, d[1] * step)); ui.snap = was;
  });

  // ---------------------------------------------------------------- tabs, layer list
  function renderSceneTabs() {
    var nav = $('#scene-tabs'); nav.innerHTML = '';
    Object.keys(SCENES).forEach(function (k) { nav.appendChild(el('button', { class: ui.scene === k ? 'on' : '', text: SCENES[k].label, onclick: function () { ui.scene = k; store.set('scene', k); if (ui.layer && LAYERS[ui.layer].scene !== k) ui.layer = null; renderAll(); } })); });
  }
  function renderLayerList() {
    var box = $('#layers'); box.innerHTML = '';
    if (ui.scene === 'tv') {
      Object.keys(TV).forEach(function (p) { box.appendChild(el('button', { class: 'layer-btn' + (ui.tv === p ? ' on' : ''), text: TV[p].label, onclick: function () { ui.tv = p; store.set('tv', p); ui.tab = 'layer'; renderAll(); } })); });
      return;
    }
    SCENES[ui.scene].layers.forEach(function (id) {
      var L = LAYERS[id], vis = layerVisible(L), mod = (L.fields || []).concat(L.vis ? [L.vis] : []).some(isMod);
      var eye = el('span', { class: 'eye' + (vis ? '' : ' off'), text: vis ? '👁' : '—', title: L.vis ? 'Zobraziť / skryť' : '' });
      if (L.vis) eye.addEventListener('click', function (e) { e.stopPropagation(); set(L.vis, vis ? 0 : 1); });
      box.appendChild(el('button', { class: 'layer-btn' + (ui.layer === id ? ' on' : ''), onclick: function () { select(id); } }, [eye, L.label, mod ? el('span', { class: 'mod', title: 'zmenené v paneli' }) : null]));
    });
  }
  function select(id) { if (ui.layer === id && ui.tab === 'layer') return; ui.layer = id; ui.tab = 'layer'; store.set('tab', 'layer'); renderLayerList(); renderSideTabs(); renderSide(); renderHandles(); }
  function renderSideTabs() { Array.prototype.forEach.call(document.querySelectorAll('#side-tabs button'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === ui.tab); }); }
  $('#side-tabs').addEventListener('click', function (e) { var t = e.target.getAttribute('data-tab'); if (!t) return; ui.tab = t; store.set('tab', t); renderSideTabs(); renderSide(); });

  // ---------------------------------------------------------------- field widgets
  function fieldRow(f) {
    var row = el('div', { class: 'f' }), lab = el('label', { text: f.label, title: (f.inst ? '[' + f.inst + '] ' : '') + f.key }), ctl, upd;
    var rst = el('button', { class: 'rst', title: 'Vrátiť predvolené', text: '↺', onclick: function () { set(f, null); } });
    function val() { var v = eff(f); return v === undefined || v === null ? '' : String(v); }
    if (f.type === 'num') {
      ctl = el('input', { type: 'number', step: f.step || 1, min: f.min, max: f.max, placeholder: f.placeholder || '' });
      ctl.addEventListener('input', function () { var v = ctl.value.trim(); if (v === '') return set(f, null); var n = parseFloat(v); if (!isNaN(n)) set(f, n); });
      upd = function () { if (document.activeElement !== ctl) ctl.value = val(); };
    } else if (f.type === 'range') {
      var rg = el('input', { type: 'range', min: f.min, max: f.max, step: f.step }), nb = el('input', { type: 'number', min: f.min, max: f.max, step: f.step });
      rg.addEventListener('input', function () { set(f, parseFloat(rg.value)); });
      rg.addEventListener('pointerdown', function () { beginBatch(); }); rg.addEventListener('change', function () { endBatch(); });
      nb.addEventListener('input', function () { var n = parseFloat(nb.value); if (!isNaN(n)) set(f, n); });
      ctl = el('div', { class: 'pair' }, [rg, nb]);
      upd = function () { var v = num(f); if (document.activeElement !== rg) rg.value = v; if (document.activeElement !== nb) nb.value = v; };
    } else if (f.type === 'sel') {
      ctl = el('select', null, f.opts.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
      ctl.addEventListener('change', function () { set(f, ctl.value); if (f.rerender) renderSide(); });
      upd = function () { ctl.value = val(); };
    } else if (f.type === 'chk') {
      ctl = el('button', { class: 'sw', type: 'button', 'aria-label': f.label });
      ctl.addEventListener('click', function () { set(f, on(f) ? 0 : 1); });
      upd = function () { ctl.classList.toggle('on', on(f)); };
    } else if (f.type === 'col') {
      var cp = el('input', { type: 'color' }), tx = el('input', { type: 'text', maxlength: 7, spellcheck: 'false' });
      cp.addEventListener('pointerdown', function () { beginBatch(); }); cp.addEventListener('change', function () { endBatch(); });
      cp.addEventListener('input', function () { set(f, cp.value); });
      tx.addEventListener('input', function () { if (/^#[0-9a-f]{6}$/i.test(tx.value)) set(f, tx.value.toLowerCase()); });
      ctl = el('div', { class: 'colrow' }, [cp, tx]);
      upd = function () { var v = val() || dflt(f); if (document.activeElement !== cp) cp.value = v; if (document.activeElement !== tx) tx.value = v; };
    } else {
      ctl = el('input', { type: 'text', placeholder: f.placeholder || '', spellcheck: 'false' });
      var t = null; ctl.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { set(f, ctl.value); }, 250); });
      upd = function () { if (document.activeElement !== ctl) ctl.value = has(rawLive(f)) || has(eff(f)) ? val() : ''; };
    }
    row.appendChild(lab); row.appendChild(ctl); row.appendChild(rst);
    var full = function () { upd(); row.classList.toggle('mod', isMod(f)); };
    ui.updaters.push(full); full();
    return row;
  }
  function sec(title, kids, extra) { var h = el('h3', null, [el('span', { class: 'grow', text: title })].concat(extra || [])); return el('div', { class: 'sec' }, [h].concat(kids)); }
  function resetBtn(fields, label) { return el('button', { class: 'btn small', text: label || 'Vynulovať', onclick: function () { setMany(fields.filter(isMod).map(function (f) { return [f, null]; })); } }); }

  // ---------------------------------------------------------------- side panels
  // [event type, style, label, tag, v1 colour, v2 colour, v2 icon]
  var ALERT_TYPES = [['follow', 'follow', 'Follow', 'FOLLOW', '#ff5c8a', '#f85888', 'notif-follower-2'], ['sub', 'sub', 'Sub', 'SUB', '#a46bff', '#a068f8', 'notif-sub-2'], ['resub', 'resub', 'Resub', 'RESUB', '#e85ad8', '#e858d8', 'heart-winged-violet'],
    ['gift_sub', 'gift', 'Gift sub', 'GIFT', '#5cc8ff', '#58c8f8', 'notif-gift-t6'], ['host', 'raid', 'Raid', 'RAID', '#ff8a2a', '#f88828', 'knight-t7'], ['kicks', 'kicks', 'Kicks', 'KICKS', '#53e06a', '#50e068', 'gem-diamond'],
    ['goal', 'goal', 'Cieľ / odmena', 'CIEĽ', '#ffd23f', '#f8d038', 'sparkle-gold'], ['tip', 'tip', 'Tip (BMC)', 'TIP', '#c9925a', '#c9925a', 'potion']];
  var TESTS = [['follow', 'Follow'], ['sub', 'Sub'], ['resub', 'Resub'], ['gift_sub', 'Gift'], ['host', 'Raid'], ['kicks', 'Kicks'], ['tip', 'Tip'], ['reward', 'Odmena'], ['goal', 'Cieľ'], ['chat', 'Chat správa']];
  function testButtons() {
    var user = el('input', { type: 'text', placeholder: 'meno (nepovinné)', spellcheck: 'false' });
    var grid = el('div', { class: 'tests' }, TESTS.map(function (t) {
      return el('button', { class: 'btn', text: t[1], onclick: function () {
        var q = user.value.trim() ? '?user=' + encodeURIComponent(user.value.trim()) : '';
        fetch('/test/' + t[0] + q, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); toast('Test ' + t[1] + ' odoslaný' + (S.status && !S.status.alertClients ? ' – žiadny alerts.html nie je pripojený!' : '')); }).catch(function (e) { toast('Test zlyhal: ' + e.message, true); });
      } });
    }));
    return [el('div', { class: 'f' }, [el('label', { text: 'Meno' }), user, el('span')]), grid, el('p', { class: 'note', text: 'Pošle alert cez relay do všetkých otvorených alerts.html (aj do OBS) – rovnako ako adresy /test/follow…' })];
  }
  function renderSide() {
    var side = $('#side'); side.innerHTML = ''; ui.updaters = [];
    var t = ui.tab;
    if (t === 'layer') {
      if (ui.scene === 'tv') {
        var tf = tvFields(ui.tv);
        side.appendChild(sec(TV[ui.tv].label + ' – texty', tf.map(fieldRow), [resetBtn(tf)]));
        side.appendChild(el('p', { class: 'note', text: 'Prázdne pole = predvolený text v zvolenom jazyku. Zmena minút / časovača reštartuje odpočet.' }));
        return;
      }
      var L = ui.layer && LAYERS[ui.layer];
      if (!L || L.scene !== ui.scene) { side.appendChild(el('div', { class: 'empty', html: 'Klikni na vrstvu v náhľade<br>alebo v zozname pod ním.' })); return; }
      var fs = (L.vis ? [L.vis] : []).concat(L.fields);
      var s = sec(L.label, fs.map(fieldRow), [resetBtn(fs, 'Vynulovať vrstvu')]);
      if (L.extra) L.extra(s); if (L.note) s.appendChild(el('p', { class: 'note', text: L.note }));
      side.appendChild(s);
      if (L.id === 'alert') side.appendChild(sec('Náhľad typu', [pinSelect()]));
      return;
    }
    if (t === 'theme') {
      var TH = [F('theme.primary', 'Hlavná (žltá)', 'col', '#ffd23f'), F('theme.gold', 'Rámiky (zlatá)', 'col', '#c9a227'), F('theme.cream', 'Text (krémová)', 'col', '#fff0c0'), F('theme.ink', 'Pozadie boxov', 'col', '#120e1a')];
      var op = F('theme.bgop', 'Priehľadnosť boxov', 'range', 1, { min: 0, max: 1.5, step: 0.05 });
      var presets = [['Pôvodná', null], ['Mätová', ['#5cf2b0', '#3fae86', '#eafff4', '#0e1a16']], ['Ružová', ['#ff6fb5', '#c24f8a', '#ffe8f3', '#1a0e16']], ['Azúrová', ['#5cc8ff', '#3b8fc2', '#e8f7ff', '#0e141a']]];
      side.appendChild(sec('Farby', TH.map(fieldRow).concat([fieldRow(op), el('div', { class: 'typesel' }, presets.map(function (p) {
        return el('button', { text: p[0], onclick: function () { setMany(TH.map(function (f, i) { return [f, p[1] ? p[1][i] : null]; })); } });
      }))]), [resetBtn(TH.concat([op]))]));
      side.appendChild(el('p', { class: 'note', text: 'Farby sa menia vo všetkých overlayoch naraz (texty, rámiky, žiara, goal, chat). Obrázky (TV, pozadie Just Chatting) ostávajú. Priehľadnosť 1 = podľa návrhu.' }));
      var lang = F('lang', 'Jazyk overlayov', 'sel', 'sk', { opts: [['sk', 'slovensky'], ['en', 'English']] });
      side.appendChild(sec('Jazyk', [fieldRow(lang), el('p', { class: 'note', text: 'Zmena jazyka overlaye raz obnoví (TV odpočet začne odznova).' })]));
      return;
    }
    if (t === 'alerts') {
      var rows = ALERT_TYPES.map(function (a) {
        var fc = F(AL + 'color.' + a[1], a[2], 'col', function () { return isV2() ? a[5] : a[4]; }), ftag = F(AL + 'tag.' + a[0], 'tag', 'txt', ''), flab = F(AL + 'label.' + a[0], 'label', 'txt', '');
        var cp = el('input', { type: 'color' }), tg = el('input', { type: 'text', placeholder: a[3], spellcheck: 'false' }), lb = el('input', { type: 'text', placeholder: 'popis (predvolený)', title: '{n} počet, {m} mesiace, {t} názov, {money} suma', spellcheck: 'false' });
        var row = el('div', { class: 'alert-type' }, [el('span', { text: a[2] }), cp, tg, lb, el('button', { class: 'rst', text: '↺', title: 'Vrátiť', onclick: function () { setMany([[fc, null], [ftag, null], [flab, null]]); } })]);
        cp.addEventListener('pointerdown', function () { beginBatch(); }); cp.addEventListener('change', function () { endBatch(); });
        cp.addEventListener('input', function () { set(fc, cp.value); if (ui.pin !== a[0]) setPin(a[0]); });
        var tt = null; tg.addEventListener('input', function () { clearTimeout(tt); tt = setTimeout(function () { set(ftag, tg.value); if (ui.pin !== a[0]) setPin(a[0]); }, 250); });
        var tl = null; lb.addEventListener('input', function () { clearTimeout(tl); tl = setTimeout(function () { set(flab, lb.value); if (ui.pin !== a[0]) setPin(a[0]); }, 250); });
        ui.updaters.push(function () {
          if (document.activeElement !== cp) cp.value = eff(fc) || dflt(fc);
          if (document.activeElement !== tg) tg.value = has(rawLive(ftag)) || has(eff(ftag)) ? eff(ftag) : '';
          if (document.activeElement !== lb) lb.value = has(rawLive(flab)) || has(eff(flab)) ? eff(flab) : '';
          row.classList.toggle('mod', [fc, ftag, flab].some(isMod));
        });
        return row;
      });
      side.appendChild(sec('Štýl a náhľad v scéne V hre', [fieldRow(ALF.style), pinSelect()]));
      side.appendChild(sec('Farba, štítok a popis podľa typu', rows.concat([el('p', { class: 'note', text: 'Popis môže obsahovať {n} (počet), {m} (mesiace), {t} (názov odmeny), {money} (suma tipu).' })])));
      if (isV2()) {
        var icf = ALERT_TYPES.map(function (a) { return F(AL + 'icon.' + a[1], a[2], 'sel', a[6], { opts: ICONS2.map(function (n) { return [n, n]; }) }); });
        side.appendChild(sec('Ikony (v2, 72×72 z icons/v2/)', icf.map(fieldRow).concat([el('p', { class: 'note', text: 'Vlastnú ikonu (PNG 72×72) daj do icons/v2/ a vyber ju tu, alebo v config.js napíš \'alerts.icon.follow\': \'moja-ikona\'.' })]), [resetBtn(icf)]));
      }
      var gen = [ALF.vis, ALF.dur, ALF.vol, ALF.sound, ALF.tipsound, ALF.tipnote, ALF.goalalert, ALF.scale].concat(isV2() ? [ALF.msg, ALF.v2x, ALF.v2y] : [ALF.pos, ALF.margin]);
      side.appendChild(sec('Všeobecné', gen.map(fieldRow), [resetBtn(gen)]));
      side.appendChild(sec('Test alertov', testButtons()));
      ui.updaters.forEach(function (u) { u(); });
      return;
    }
    if (t === 'texts') {
      var lang2 = F('lang', 'Jazyk', 'sel', 'sk', { opts: [['sk', 'slovensky'], ['en', 'English']] });
      side.appendChild(sec('Jazyk', [fieldRow(lang2)]));
      side.appendChild(sec('Goal', [F('label', 'Nápis', 'txt', '', { placeholder: 'CIEĽ: FOLLOWERI' }), F('donelabel', 'Po splnení', 'txt', '', { placeholder: 'CIEĽ SPLNENÝ!' })].map(fieldRow)));
      side.appendChild(sec('Teraz hrá', [F(NP + 'nplabel', 'Nadpis (veľká karta)', 'txt', '', { alt: ['now-playing.nplabel', 'nplabel'], placeholder: 'PRÁVE HRÁ' }), JCF.nplabel].map(fieldRow)));
      side.appendChild(sec('Just Chatting', [JCF.title, JCF.chattab, JCF.latestlabel].map(fieldRow)));
      Object.keys(TV).forEach(function (p) { side.appendChild(sec(TV[p].label, tvFields(p).filter(function (f) { return f.type === 'txt'; }).map(fieldRow))); });
      return;
    }
    if (t === 'status') { renderStatus(side); }
  }
  function pinSelect() {
    var btns = ALERT_TYPES.map(function (a) { return el('button', { class: ui.pin === a[0] ? 'on' : '', text: a[2], onclick: function () { setPin(a[0]); renderSide(); } }); });
    btns.push(el('button', { class: ui.pinmsg ? 'on' : '', text: '+ správa', title: 'náhľad so správou od diváka', onclick: function () { ui.pinmsg = !ui.pinmsg; store.set('pinmsg', ui.pinmsg ? '1' : ''); if (ui.scene === 'gaming') buildFrames(); renderSide(); } }));
    return el('div', { class: 'typesel' }, btns);
  }
  function setPin(t) { ui.pin = t; store.set('pin', t); if (ui.scene === 'gaming') buildFrames(); }

  function ago(ts) { if (!ts) return 'nikdy'; var s = Math.round((Date.now() - ts) / 1000); return s < 60 ? 'pred ' + s + ' s' : s < 3600 ? 'pred ' + Math.round(s / 60) + ' min' : 'pred ' + Math.round(s / 3600) + ' h'; }
  function statusCards() {
    var st = S.status; if (!st) return [{ cls: 'bad', t: 'Relay', d: 'nedostupný – beží start-relay.command?' }];
    var sp = st.spotify, kw = st.kickWebhook;
    return [
      { id: 'relay', cls: 'ok', t: 'Relay', d: 'beží ' + Math.round(st.relay.uptimeSec / 60) + ' min · port ' + st.relay.port + ' · Node ' + st.relay.node },
      { id: 'kick', cls: st.kick.connected ? 'ok' : 'bad', t: 'Kick chat & udalosti', d: (st.kick.connected ? 'pripojené' : 'NEpripojené') + ' · kanál ' + st.kick.channel + (st.kick.followers !== null ? ' · followerov ' + st.kick.followers : '') },
      { id: 'spotify', cls: !sp.enabled ? 'warn' : sp.error ? 'bad' : sp.playing ? 'ok' : 'warn', t: 'Spotify', d: !sp.enabled ? 'čítanie funguje len na macOS' : sp.error === 'permission' ? 'macOS nepovolil Automatizáciu (Terminal → Spotify)' : sp.error ? 'chyba osascript' : !sp.running ? 'Spotify nebeží' : sp.playing ? '▶ ' + sp.title + ' – ' + sp.artist : 'pauza / zastavené' },
      { id: 'bmc', cls: st.bmc.configured ? 'ok' : 'warn', t: 'Buy Me a Coffee', d: (st.bmc.configured ? 'secret nastavený' : 'chýba bmc.secret v config.local.js') + ' · posledný tip ' + ago(st.bmc.last) },
      { id: 'kickwh', cls: !kw.configured ? 'warn' : kw.status === 'subscribed' ? 'ok' : 'bad', t: 'Kick webhook (mená followerov)', d: !kw.configured ? 'chýba kick.clientId / clientSecret v config.local.js' : 'stav ' + kw.status + (kw.loggedIn ? '' : ' · neprihlásený → <a href="http://localhost:' + st.relay.port + '/kick/login" target="_blank">/kick/login</a>') + ' · posledný ' + ago(kw.last) }
    ];
  }
  function renderStatus(side) {
    var cards = statusCards().map(function (c) { return el('div', { class: 'card ' + c.cls }, [el('div', { class: 't' }, [el('i'), c.t]), el('div', { class: 'd', html: c.d })]); });
    side.appendChild(sec('Stav', cards));
    var ov = S.overlays.filter(function (o) { return !o.preview; });
    side.appendChild(sec('Pripojené overlaye (' + ov.length + ')', [el('div', { class: 'list' }, ov.length ? ov.map(function (o) { return el('div', { text: (o.inst || o.page) + ' · ' + ago(o.since).replace('pred ', '') }); }) : [el('div', { text: 'žiadny – OBS beží? Zdroje cez Local file sa k relay pripoja len ak to OBS dovolí.' })])]));
    var rec = S.status && S.status.recent || [];
    side.appendChild(sec('Posledné udalosti', [el('div', { class: 'list' }, rec.length ? rec.map(function (r) { return el('div', { text: new Date(r.ts).toLocaleTimeString('sk-SK') + '  ' + r.type + '  ' + (r.user || '') + (r.source ? '  (' + r.source + ')' : '') }); }) : [el('div', { text: '—' })])]));
    side.appendChild(sec('Test', testButtons()));
    side.appendChild(sec('Súbory', [el('p', { class: 'note', html: 'Živé zmeny: <code>settings.local.json</code> (+ <code>settings.local.js</code> pre Local file zdroje), nie sú v gite.<br>„Uložiť ako predvolené“ zapíše <code>config.layout.js</code> – ten commitni do gitu.<br>Tajné hodnoty: <code>config.local.js</code>.' })]));
  }

  // ---------------------------------------------------------------- header chips, status polling
  function renderChips() {
    var st = S.status, box = $('#chips'); box.innerHTML = '';
    var ov = S.overlays.filter(function (o) { return !o.preview; }).length;
    var list = st ? statusCards() : [{ cls: 'bad', t: 'Relay', d: '' }];
    var short = { relay: 'Relay', kick: 'Kick', spotify: 'Spotify', bmc: 'BMC', kickwh: 'Kick webhook' };
    list.forEach(function (c) { box.appendChild(el('span', { class: 'chip ' + c.cls, title: c.d.replace(/<[^>]+>/g, '') }, [el('i'), short[c.id] || c.t])); });
    if (st) box.appendChild(el('span', { class: 'chip ' + (ov ? 'ok' : 'warn'), title: 'otvorené overlay stránky (bez náhľadov v paneli)' }, [el('i'), 'Overlaye ', el('b', { text: String(ov) })]));
    var live = Object.keys(S.live.values).length + Object.keys(S.live.inst).reduce(function (a, k) { return a + Object.keys(S.live.inst[k]).length; }, 0);
    box.appendChild(el('span', { class: 'chip ' + (live ? 'warn' : ''), title: 'počet živých zmien, ktoré ešte nie sú uložené ako predvolené' }, [el('i'), 'Neuložené ', el('b', { text: String(live) })]));
  }
  function pollStatus() {
    fetch('/api/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { S.status = j; S.overlays = j.overlays || S.overlays; renderChips(); if (ui.tab === 'status' && !document.activeElement.closest('#side')) renderSide(); })
      .catch(function () { S.status = null; renderChips(); }).then(function () { setTimeout(pollStatus, 2500); });
  }

  // ---------------------------------------------------------------- header actions
  $('#undo').addEventListener('click', undo);
  $('#export').addEventListener('click', function () { location.href = '/api/settings/export'; });
  $('#import').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (txt) { var j = JSON.parse(txt); if (!j || (typeof j.values !== 'object' && typeof j.inst !== 'object')) throw new Error('nie je to export z panela'); return post('/api/settings/import', { values: j.values || {}, inst: j.inst || {} }); })
      .then(function () { undoStack = []; $('#undo').disabled = true; toast('Importované'); }).catch(function (err) { toast('Import zlyhal: ' + err.message, true); });
    e.target.value = '';
  });
  $('#reset-all').addEventListener('click', function () {
    if (!confirm('Zmazať všetky živé zmeny? Overlaye sa vrátia na config.layout.js / config.js.')) return;
    post('/api/settings/reset', {}).then(function (j) { S.live = norm(j.live); undoStack = []; $('#undo').disabled = true; refresh(); toast('Živé zmeny zmazané'); });
  });
  $('#save-defaults').addEventListener('click', function () {
    if (!confirm('Uložiť aktuálny stav ako predvolený do config.layout.js?\n(Potom ho môžeš commitnúť do gitu. Živé zmeny sa vyprázdnia, vzhľad ostane rovnaký.)')) return;
    post('/api/settings/save-defaults', {}).then(function (j) { S.live = norm(j.live); S.layout = norm(j.layout); undoStack = []; $('#undo').disabled = true; refresh(); toast('Uložené do config.layout.js'); });
  });
  $('#snap').addEventListener('change', function (e) { ui.snap = e.target.checked; });
  $('#show-handles').addEventListener('change', function (e) { handlesEl.classList.toggle('off', !e.target.checked); });

  var toastT = null;
  function toast(msg, err) { var t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(function () { t.className = 'toast'; }, 2600); }

  // ---------------------------------------------------------------- render loop
  function refresh() { pushFrames(); ui.updaters.forEach(function (u) { u(); }); renderBackdrop(); renderHandles(); renderLayerList(); renderChips(); $('#undo').disabled = !undoStack.length; }
  function renderAll() { renderSceneTabs(); buildFrames(); renderSideTabs(); renderSide(); refresh(); }
  setInterval(function () { if (!ui.dragging) renderHandles(); }, 500);

  (function connect() {   // settings changed elsewhere (another panel tab, save-defaults, git pull of config.layout.js) + overlay list
    var ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/live?page=admin');
    ws.onmessage = function (m) {
      var d; try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d.type === 'settings' && !ui.dragging && !ui.inflight && !sendT) { S.live = norm(d.live); S.layout = norm(d.layout); refresh(); }
      else if (d.type === 'overlays') { S.overlays = d.list || []; renderChips(); }
    };
    ws.onclose = function () { setTimeout(connect, 2000); };
  })();
  fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
    S.live = norm(j.live); S.layout = norm(j.layout); S.config = j.config || {}; S.overlays = j.overlays || []; S.loaded = true;
    if (!SCENES[ui.scene]) ui.scene = 'gaming';
    if (!TV[ui.tv]) ui.tv = 'starting-soon';
    fit(); renderAll(); pollStatus();
    if (document.fonts && document.fonts.load) document.fonts.load('56px "Jersey 10"').then(renderHandles);
  }).catch(function (e) { toast('Relay nedostupný: ' + e.message, true); });
  window.__panel = { S: S, ui: ui, LAYERS: LAYERS, eff: eff, set: set, F: F };
})();
