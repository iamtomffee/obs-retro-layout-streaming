/* Connects an overlay page to the local kick-relay (Server-Sent Events). Classic script, works from file://. */
(function () {
  'use strict';
  var P = PX.P;
  var RELAY = P('relay', /^http:\/\/(127\.0\.0\.1|localhost)/.test(location.origin) ? location.origin : 'http://127.0.0.1:8787');
  function connect(o) {
    var es, alive = false;
    function open() {
      es = new EventSource(RELAY + '/events');
      es.onopen = function () { alive = true; if (o.onStatus) o.onStatus('connected'); };
      es.onerror = function () { alive = false; if (o.onStatus) o.onStatus('relay-offline'); };   // EventSource reconnects by itself
      es.onmessage = function (m) { try { o.onEvent(JSON.parse(m.data)); } catch (e) { console.warn('bad event', e); } };
      es.addEventListener('history', function (m) { try { if (o.onHistory) o.onHistory(JSON.parse(m.data)); } catch (e) {} });
    }
    open();
    return { close: function () { es.close(); } };
  }
  window.KickFeed = { connect: connect, RELAY: RELAY };
})();
