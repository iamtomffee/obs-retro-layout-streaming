/* Follower goal widget. Live from Kick when possible, otherwise manual (?current=&target=).
   URL params: channel, label, current, target, step, segs, live(0/1), relay, debug */
(function () {
  'use strict';
  var P = PX.P, N = PX.N;
  var CHANNEL = P('channel', 'iamtomffee');
  var RELAY = P('relay', /^http:\/\/(127\.0\.0\.1|localhost)/.test(location.origin) ? location.origin : 'http://127.0.0.1:8787');
    var manualCurrent = num('current'), manualTarget = num('target');
  function num(k) { var v = parseFloat(P(k, '')); return isNaN(v) ? null : v; }

  function create(parent, x, y, w) {
    var el = document.createElement('div'); el.className = 'goal' + (P('debug', '0') === '1' ? ' debug' : '');
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = w + 'px';
    el.innerHTML = '<div class="dbg"></div><div class="head"><span class="gl"></span><span class="num"></span></div><div class="track"><div class="fill"></div></div>';
    parent.appendChild(el);
    var label = el.querySelector('.gl'), num = el.querySelector('.num'), fill = el.querySelector('.fill'), dbg = el.querySelector('.dbg');
    var baseLabel = P('label', PX.T('goal'));
    label.textContent = baseLabel;
    var state = { current: manualCurrent === null ? 0 : manualCurrent, mode: 'manual' };
    function targetFor(cur) {
      if (manualTarget !== null) return manualTarget;
      var step = N('step', 10); return (Math.floor(cur / step) + 1) * step;
    }
    function render() {
      var cur = state.current, tgt = Math.max(1, targetFor(cur)), reached = cur >= tgt;
      fill.style.width = Math.min(100, cur / tgt * 100) + '%';
      el.className = 'goal' + (el.classList.contains('big') ? ' big' : '') + (el.classList.contains('debug') ? ' debug' : '') + (reached ? ' reached' : '');
      label.textContent = reached ? PX.T('goalDone') : baseLabel;
      num.innerHTML = '<b>' + cur + '</b> / ' + tgt;
      dbg.className = 'dbg ' + state.mode; window.__goal = { current: cur, target: tgt, mode: state.mode, reached: reached };
    }
    function get(url, ms) {
      var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 6000);
      return fetch(url, { signal: ctl.signal, cache: 'no-store' }).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    }
    function poll() {
      // 1) Kick public API straight from the browser source, 2) local relay (kick-relay), 3) manual values
      get('https://kick.com/api/v2/channels/' + encodeURIComponent(CHANNEL))
        .then(function (d) { var n = Number(d.followers_count); if (d.followers_count == null || !isFinite(n)) throw new Error('no followers_count'); state.current = n; state.mode = 'live'; render(); })
        .catch(function () {
          return get(RELAY + '/followers', 2500).then(function (d) { state.current = d.count; state.mode = 'live'; render(); })
            .catch(function () { state.mode = manualCurrent === null ? 'fail' : 'manual'; render(); });
        });
    }
    render();
    if (manualCurrent === null && P('live', '1') !== '0') { poll(); setInterval(poll, N('poll', 30) * 1000); }
    return el;
  }
  window.PXGoal = { create: create };
})();
