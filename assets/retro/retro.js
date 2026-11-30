/* iamtomffee retro overlay (v6) - shared helpers: stair-stepped pixel frames (4 px grid), sparkles, text measuring.
   Geometry reproduces the Designer's v5 SVG paths 1:1. Classic script, works from file:// and from the relay. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  // polygon of a rect with stair corners; ins = inset (px) per 4 px row from the edge, e.g. [12,8,4] (3 steps), [8,4], [4]
  function stair(x, y, w, h, ins) {
    var k = ins.length, s = 4, p = [], i, a, b;
    p.push([x + ins[0], y], [x + w - ins[0], y]);
    for (i = 1; i <= k; i++) { a = ins[i - 1]; b = i < k ? ins[i] : 0; p.push([x + w - a, y + i * s], [x + w - b, y + i * s]); }
    for (i = k; i >= 1; i--) { a = i < k ? ins[i] : 0; b = ins[i - 1]; p.push([x + w - a, y + h - i * s], [x + w - b, y + h - i * s]); }
    p.push([x + w - ins[0], y + h], [x + ins[0], y + h]);
    for (i = 1; i <= k; i++) { a = ins[i - 1]; b = i < k ? ins[i] : 0; p.push([x + a, y + h - i * s], [x + b, y + h - i * s]); }
    for (i = k; i >= 1; i--) { a = i < k ? ins[i] : 0; b = ins[i - 1]; p.push([x + a, y + i * s], [x + b, y + i * s]); }
    return 'M' + p.map(function (q) { return q[0] + ' ' + q[1]; }).join(' L') + 'Z';
  }
  function path(d, attrs) { return '<path d="' + d + '"' + (attrs || '') + '/>'; }
  var S3 = [12, 8, 4], S2 = [8, 4], S1 = [4];
  function BG(v) { return window.PX && PX.bgop ? PX.bgop(v) : v; }   // control panel 'theme.bgop' (1 = design opacity)
  // SUBTLE frame (v5 in-game): 4 px gold ring at 55 %, optional dark fill (60 %), small sparkle top-right. (x,y,w,h) = the opening / content area.
  function subtle(x, y, w, h, o) {
    o = o || {};
    var out = '';
    if (o.fill) out += path(stair(x, y, w, h, S1), ' fill="#120e1a" fill-opacity="' + BG(o.fillOpacity || 0.6) + '"');
    out += path(stair(x - 4, y - 4, w + 8, h + 8, S2) + ' ' + stair(x, y, w, h, S1), ' fill="' + (o.color || '#c9a227') + '" fill-rule="evenodd" fill-opacity="' + (o.opacity === undefined ? 0.55 : o.opacity) + '"');
    if (o.spark !== false) out += spark(x + w - 2, y - 2, '#ffd23f');
    return out;
  }
  // LOUD frame (v4 / alerts): 8 px ring with 3-step corners + glow, 4 px gap, 4 px inner ring at 60 %, dark fill. (x,y,w,h) = fill area.
  function loud(x, y, w, h, o) {
    o = o || {};
    var c = o.color || '#ffd23f', out = '';
    if (o.fill !== false) out += path(stair(x, y, w, h, S1), ' fill="' + (o.fill || '#120e1a') + '" fill-opacity="' + BG(o.fillOpacity || 0.92) + '"');
    out += path(stair(x - 12, y - 12, w + 24, h + 24, S3) + ' ' + stair(x - 4, y - 4, w + 8, h + 8, S1), ' fill="' + c + '" fill-rule="evenodd"' + (o.filter ? ' filter="url(#' + o.filter + ')"' : ''));
    out += path(stair(x, y, w, h, S1) + ' ' + stair(x + 4, y + 4, w - 8, h - 8, S1), ' fill="' + c + '" fill-rule="evenodd" fill-opacity="0.6"');
    return out;
  }
  // 4-point pixel sparkle; (cx,cy) = top-left of the 4x4 core
  function spark(cx, cy, color, filter) {
    var d = 'M' + cx + ' ' + (cy - 8) + 'H' + (cx + 4) + 'V' + (cy - 4) + 'H' + cx + 'Z M' + cx + ' ' + (cy - 4) + 'H' + (cx + 4) + 'V' + cy + 'H' + cx + 'Z M' + (cx - 8) + ' ' + cy + 'H' + cx + 'V' + (cy + 4) + 'H' + (cx - 8) + 'Z M' + (cx + 4) + ' ' + cy + 'H' + (cx + 12) + 'V' + (cy + 4) + 'H' + (cx + 4) + 'Z M' + cx + ' ' + (cy + 4) + 'H' + (cx + 4) + 'V' + (cy + 8) + 'H' + cx + 'Z M' + cx + ' ' + (cy + 8) + 'H' + (cx + 4) + 'V' + (cy + 12) + 'H' + cx + 'Z';
    return '<g filter="url(#' + (filter || 'sglow') + ')"><path d="' + d + '" fill="' + color + '"/><rect x="' + cx + '" y="' + cy + '" width="4" height="4" fill="#fff0c0"/></g>';
  }
  function shadow(id, std, color, op, pad) { pad = pad || 20; return '<filter id="' + id + '" x="-' + pad + '%" y="-' + pad + '%" width="' + (100 + 2 * pad) + '%" height="' + (100 + 2 * pad) + '%"><feDropShadow dx="0" dy="0" stdDeviation="' + std + '" flood-color="' + color + '" flood-opacity="' + op + '"/></filter>'; }
  var DEFS = shadow('glow', 7, '#ffd23f', 0.55) + shadow('tglow', 14, '#ffd23f', 0.35) + shadow('sglow', 5, '#fff0c0', 0.45);
  function svgRoot(w, h, inner, extraDefs) { var s = '<svg xmlns="' + NS + '" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" shape-rendering="crispEdges"><defs>' + DEFS + (extraDefs || '') + '</defs>' + inner + '</svg>'; return window.PX && PX.recolor ? PX.recolor(s) : s; }
  // text width with the real font (canvas), letter-spacing added per glyph like SVG does
  var cv = document.createElement('canvas').getContext('2d');
  function tw(txt, family, size, ls) { cv.font = size + 'px "' + family + '"'; return cv.measureText(String(txt)).width + (ls || 0) * String(txt).length; }
  function r4(v) { var q = v / 4, f = Math.floor(q), d = q - f; var n = d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); return n * 4; } // round to the 4 px grid (half-even, same as the design tool)
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function text(x, y, str, family, size, fill, extra) { return '<text x="' + x + '" y="' + y + '" font-family="' + (family === 'Jersey 10' ? "'Jersey 10'" : family) + '" font-size="' + size + '" fill="' + fill + '"' + (extra || '') + '>' + esc(str) + '</text>'; }
  function rhe(v) { var f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); }
  // text centred on cx, snapped to a whole pixel start (same rounding as the design tool)
  function ctext(cx, y, str, family, size, fill, extra, ls) { return text(rhe(cx - tw(str, family, size, ls) / 2), y, str, family, size, fill, (extra || '') + (ls ? ' letter-spacing="' + ls + '"' : '')); }
  // shrink text to fit maxW using the given size ladder, then ellipsize
  function fit(str, family, sizes, maxW, ls) {
    for (var i = 0; i < sizes.length; i++) if (tw(str, family, sizes[i], ls) <= maxW) return { s: str, size: sizes[i] };
    var size = sizes[sizes.length - 1], s = String(str);
    while (s.length > 1 && tw(s + '…', family, size, ls) > maxW) s = s.slice(0, -1);
    return { s: s + '…', size: size };
  }
  function fontsReady(fn) { var d = document.fonts; if (d && d.load) Promise.all([d.load('56px "Jersey 10"'), d.load('40px "VT323"')]).then(fn, fn); else fn(); }
  var NOTE = function (x, y, c) { // 44x36 pixel note icon, (x,y) = top-left of the design path (M60 42 -> x=48,y=42)
    var r = [[12, 0, 32, 4], [12, 4, 32, 4], [12, 8, 8, 4], [36, 8, 8, 4], [12, 12, 8, 4], [36, 12, 8, 4], [12, 16, 8, 4], [36, 16, 8, 4], [4, 20, 16, 4], [28, 20, 16, 4], [0, 24, 20, 4], [24, 24, 20, 4], [0, 28, 20, 4], [24, 28, 20, 4], [4, 32, 12, 4], [28, 32, 12, 4]];
    return '<path fill="' + c + '" d="' + r.map(function (q) { return 'M' + (x + q[0]) + ' ' + (y + q[1]) + 'H' + (x + q[0] + q[2]) + 'V' + (y + q[1] + q[3]) + 'H' + (x + q[0]) + 'Z'; }).join(' ') + '"/>';
  };
  window.RX = { stair: stair, subtle: subtle, loud: loud, spark: spark, shadow: shadow, svg: svgRoot, tw: tw, r4: r4, esc: esc, text: text, ctext: ctext, rhe: rhe, fit: fit, fontsReady: fontsReady, note: NOTE, bg: BG, S1: S1, S2: S2, S3: S3 };
})();
