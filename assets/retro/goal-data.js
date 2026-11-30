/* Follower goal DATA (same logic as assets/goal.js of the previous pack): live from the Kick public API,
   then the local relay (/followers), then manual numbers from config.js / URL (current, target, step, live=0, poll).
   RXGoal.watch(fn) -> fn({current, target, reached, mode}) on every update; also sets window.__goal. */
(function () {
  'use strict';
  var P = PX.P, N = PX.N;
  var CHANNEL = P('channel', 'iamtomffee');
  var RELAY = P('relay', /^http:\/\/(127\.0\.0\.1|localhost)/.test(location.origin) ? location.origin : 'http://127.0.0.1:8787');
  function num(k) { var v = parseFloat(P(k, '')); return isNaN(v) ? null : v; }
  function targetFor(cur) { var mt = num('target'); if (mt !== null) return mt; var step = N('step', 10); return (Math.floor(cur / step) + 1) * step; }
  function get(url, ms) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 6000);
    return fetch(url, { signal: ctl.signal, cache: 'no-store' }).then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function watch(fn) {
    var state = { current: 0, mode: 'manual' }, timer = null;
    function render() {
      var mc = num('current'), cur = mc !== null ? mc : state.current, tgt = Math.max(1, targetFor(cur));
      var g = { current: cur, target: tgt, reached: cur >= tgt, mode: mc !== null ? 'manual' : state.mode }; window.__goal = g; fn(g);
    }
    function poll() {
      get('https://kick.com/api/v2/channels/' + encodeURIComponent(CHANNEL))
        .then(function (d) { var n = Number(d.followers_count); if (d.followers_count == null || !isFinite(n)) throw new Error('no followers_count'); state.current = n; state.mode = 'live'; render(); })
        .catch(function () {
          return get(RELAY + '/followers', 2500).then(function (d) { if (d.count == null) throw new Error('no count'); state.current = d.count; state.mode = 'live'; render(); })
            .catch(function () { state.mode = num('current') === null ? 'fail' : 'manual'; render(); });
        });
    }
    function schedule() {
      var want = num('current') === null && P('live', '1') !== '0';
      if (want && !timer) { poll(); timer = setInterval(poll, N('poll', 30) * 1000); }
      else if (!want && timer) { clearInterval(timer); timer = null; }
    }
    render(); schedule();
    PX.onLive(function () { schedule(); render(); });
  }
  window.RXGoal = { watch: watch, RELAY: RELAY };
})();
