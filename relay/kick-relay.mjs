#!/usr/bin/env node
/*
 * kick-relay - tiny local helper for the Kick overlay pack (NO npm packages, needs Node.js 22+).
 *
 * Why does it exist?  Kick's live event server (chat, subs, gifts, Kicks) only accepts connections that
 * come from kick.com, so an OBS Browser Source (which is "file://" / localhost) cannot connect directly.
 * This script connects for you (like a normal program, not a browser) and republishes the events on
 * http://127.0.0.1:8787 where alerts.html and chat.html pick them up.
 *
 * Run:   node kick-relay.mjs                (channel iamtomffee)
 *        node kick-relay.mjs somechannel    (another channel)
 *        node kick-relay.mjs --port 8787 --channel-id 141051782 --chatroom-id 140753795
 * Test:  open http://127.0.0.1:8787/test?type=follow&user=Tomas  (fires a fake alert)
 * Pages: http://127.0.0.1:8787/  lists every overlay as a URL you can paste into an OBS Browser Source
 * Panel: http://127.0.0.1:8787/admin  live control panel (layout, theme, texts, tests, status). Changes go to settings.local.json and are
 *        pushed to open overlays over a WebSocket (/live); 'save as defaults' writes config.layout.js. /admin, /api/* and /live are local only.
 * Tips:  POST /bmc  receives Buy Me a Coffee webhooks (x-signature-sha256 HMAC check) and shows a 'tip' alert.
 *        Requests that come through a tunnel (Cloudflare / ngrok) may ONLY reach /bmc and /kick; everything else answers 404.
 * Follow names: Kick's public live feed no longer sends the follower's name, so follows were only noticed by the follower
 *        counter ("Niekto super"). With a Kick developer app ('kick.clientId' / 'kick.clientSecret' in config.local.js) the relay
 *        subscribes to the official 'channel.followed' webhook (POST /kick, RSA signature checked with Kick's public key)
 *        and shows the real nick. One-time login: http://localhost:8787/kick/login  (token saved in relay/kick-token.json)
 *        Signing secret: 'bmc.secret' in config.local.js (gitignored, loaded on top of config.js), or env BMC_SECRET. Test: http://127.0.0.1:8787/test/tip
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHmac, timingSafeEqual, randomBytes, createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto';
import vm from 'node:vm';
import { execFile } from 'node:child_process';

const major = parseInt(process.versions.node.split('.')[0], 10);
if (major < 22 || typeof WebSocket === 'undefined') {
  console.error('\nTento skript potrebuje Node.js 22 alebo novsi (mas ' + process.versions.node + '). Stiahni LTS z https://nodejs.org\n');
  process.exit(1);
}

// ---------- config ----------
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const SLUG = (flag('channel') || positional[0] || 'iamtomffee').toLowerCase();
const PORT = parseInt(flag('port') || process.env.KICK_RELAY_PORT || '8787', 10);
const KNOWN = { iamtomffee: { channelId: 141051782, chatroomId: 140753795, userId: 140755057 } }; // used only if Kick's API is unreachable
let CHANNEL_ID = parseInt(flag('channel-id') || '0', 10) || (KNOWN[SLUG] && KNOWN[SLUG].channelId) || 0;
let CHATROOM_ID = parseInt(flag('chatroom-id') || '0', 10) || (KNOWN[SLUG] && KNOWN[SLUG].chatroomId) || 0;
// Cloudflare (in front of kick.com) rejects a fake full browser User-Agent coming from Node (TLS fingerprint mismatch), a plain one passes.
const UAS = ['Mozilla/5.0', 'kick-overlay-pack/1.0', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'];
let uaIdx = 0;
const KICK_ORIGIN = 'https://kick.com';

const log = (...a) => console.log(new Date().toLocaleTimeString('sk-SK'), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- SSE hub ----------
const clients = new Set();
const history = []; // last chat messages, replayed to a freshly opened chat.html
const recent = [];  // last alert-type events, shown in the control panel
let BROADCASTER_ID = (KNOWN[SLUG] && KNOWN[SLUG].userId) || 0;   // Kick user id of the channel owner (needed for the official webhook subscription)
const state = { channel: SLUG, channelId: CHANNEL_ID, chatroomId: CHATROOM_ID, followers: null, connected: false, subscribed: 0, lastEvent: null, started: Date.now(), counts: {}, kickWebhook: 'off' };

function publish(ev, { replay = false } = {}) {
  ev.ts = Date.now();
  state.counts[ev.type] = (state.counts[ev.type] || 0) + 1;
  state.lastEvent = ev.type;
  if (ev.type === 'chat') { history.push(ev); if (history.length > 20) history.shift(); }
  else if (!['followers', 'delete', 'clear', 'ban', 'live', 'offline'].includes(ev.type)) { recent.unshift({ type: ev.type, user: ev.user || null, source: ev.source || null, ts: ev.ts }); if (recent.length > 12) recent.pop(); }
  if (ev.source === 'bmc') state.bmcLast = ev.ts;
  const line = 'data: ' + JSON.stringify(ev) + '\n\n';
  for (const res of clients) res.write(line);
  if (ev.type !== 'chat' && ev.type !== 'followers' && ev.type !== 'delete') log('[' + ev.type.toUpperCase() + ']', ev.user || '', ev.amount || ev.count || ev.text || '');
}

// ---------- Kick API ----------
async function api(url, init = {}) {
  let last;
  for (let k = 0; k < UAS.length; k++) {
    const i = (uaIdx + k) % UAS.length;
    const r = await fetch(url, { ...init, headers: { 'User-Agent': UAS[i], Origin: KICK_ORIGIN, Accept: 'application/json', ...(init.headers || {}) } });
    if (r.ok) { uaIdx = i; return r.json(); }
    last = r.status; if (r.status !== 403) break;
  }
  throw new Error('HTTP ' + last + ' ' + url);
}
async function pollChannel(first = false) {
  try {
    const d = await api('https://kick.com/api/v2/channels/' + encodeURIComponent(SLUG));
    if (d.id && !CHANNEL_ID) { CHANNEL_ID = d.id; state.channelId = d.id; }
    if (d.chatroom && d.chatroom.id && !CHATROOM_ID) { CHATROOM_ID = d.chatroom.id; state.chatroomId = d.chatroom.id; }
    if (d.user_id && Number(d.user_id) !== BROADCASTER_ID) BROADCASTER_ID = Number(d.user_id);
    const n = Number(d.followers_count); // Kick sometimes sends the number as a string
    if (d.followers_count !== undefined && d.followers_count !== null && Number.isFinite(n)) {
      const old = state.followers;
      state.followers = n;
      if (old !== null && n > old) {
        // The public feed no longer sends the follower's name -> the counter notices the follow. If a named follow arrives
        // (official 'channel.followed' webhook), it replaces the nameless alert: counter alerts wait COUNTER_WAIT ms first.
        counterFollows(n - old, n);
        publish({ type: 'followers', count: n });
      } else if (old !== n) publish({ type: 'followers', count: n });
    }
  } catch (e) { if (process.env.KICK_DEBUG || first) log('! Kick API (followers) nedostupne:', e.message); }
}
let lastNamedFollow = 0;
// ---------- follow de-duplication: named follows (webhook / feed) vs. the nameless follower counter ----------
const COUNTER_WAIT = 8000;
const namedCredits = [];          // timestamps of named follows not yet matched by a counter increase
const recentNamed = new Map();    // username -> time (the same person is announced once per 10 min)
function namedFollow(user, source, extra = {}) {
  const key = String(user || '').toLowerCase(); if (!key) return false;
  const now = Date.now();
  for (const [k, t] of recentNamed) if (now - t > 600000) recentNamed.delete(k);
  if (recentNamed.has(key)) { namedCredits.push(now); return false; }   // unfollow+refollow: no second alert, but still covers the counter step
  recentNamed.set(key, now); lastNamedFollow = now; namedCredits.push(now);
  publish({ type: 'follow', user, count: state.followers, source, ...extra });
  return true;
}
function counterFollows(k, n) {
  setTimeout(() => {
    const now = Date.now();
    while (namedCredits.length && now - namedCredits[0] > 120000) namedCredits.shift();   // a named follow "pays" for one counter step for 2 min
    let nameless = k;
    while (nameless > 0 && namedCredits.length) { namedCredits.shift(); nameless--; }
    if (nameless <= 0 || String(cfg()['kick.namelessFollows'] ?? 1) === '0') return;
    for (let i = 0; i < Math.min(5, nameless); i++) publish({ type: 'follow', user: null, count: n, source: 'counter' });
  }, state.kickWebhook === 'subscribed' ? 2 * COUNTER_WAIT : COUNTER_WAIT);
}

// ---------- normalise Kick events -> simple events ----------
function norm(event, d) {
  const ev = String(event).replace(/^App\\Events\\/, '');
  const id = d && d.sender && d.sender.identity;
  switch (ev) {
    case 'ChatMessageEvent': case 'ChatMessageSentEvent':
      return { type: 'chat', id: d.id, user: d.sender.username, color: id && id.color, badges: ((id && id.badges) || []).map((b) => b.type), text: d.content, kind: d.type, replyTo: d.metadata && d.metadata.original_sender && d.metadata.original_sender.username };
    case 'MessageDeletedEvent': return { type: 'delete', id: d.message && d.message.id };
    case 'UserBannedEvent': return { type: 'ban', user: d.user && d.user.username };
    case 'ChatroomClearEvent': return { type: 'clear' };
    case 'SubscriptionEvent': case 'ChannelSubscriptionEvent':
      return { type: (d.months || 1) > 1 ? 'resub' : 'sub', user: d.username, months: d.months || 1 };
    case 'GiftedSubscriptionsEvent': {
      const to = d.gifted_usernames || []; return { type: 'gift_sub', user: d.gifter_username, count: d.gifted_total || to.length || 1, to: to.slice(0, 5) };
    }
    case 'KicksGifted': return { type: 'kicks', user: d.sender && d.sender.username, color: d.sender && d.sender.username_color, amount: d.gift && d.gift.amount, gift: d.gift && d.gift.name, text: d.message || (d.gift && d.gift.message) || '' };
    case 'RewardRedeemedEvent': return { type: 'reward', user: d.username, title: d.reward_title, text: d.user_input || '' };
    case 'FollowersUpdated': return { type: 'followers', count: d.followersCount, user: d.username || null, followed: d.followed };
    case 'FollowEvent': return { type: 'follow', user: d.username || d.follower_username || null };
    case 'StreamHostEvent': return { type: 'host', user: d.host_username, amount: d.number_viewers };
    case 'StreamerIsLive': return { type: 'live' };
    case 'StopStreamBroadcast': return { type: 'offline' };
    default: return null; // pins, polls, leaderboards, ... are ignored
  }
}
function onPub(channel, data) {
  let ev = data && data.event, body = data && data.data;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return; } }
  if (!ev) return;
  const out = norm(ev, body || {});
  if (!out) return;
  if (out.type === 'followers') { if (typeof out.count === 'number') { state.followers = out.count; } if (out.user && out.followed) namedFollow(out.user, 'event'); }
  publish(out);
}

// ---------- Centrifugo realtime ----------
let ws = null, reconnectDelay = 1000, refreshTimer = null, cmdId = 100, clientId = null;
async function token() {
  const j = await api('https://web.kick.com/api/v1/realtime/auth/connection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: clientId }) });
  return j.data.token;
}
async function connectRealtime() {
  clientId = randomUUID();
  if (!CHANNEL_ID || !CHATROOM_ID) { await pollChannel(true); }
  if (!CHANNEL_ID || !CHATROOM_ID) throw new Error('neviem zistit ID kanala ' + SLUG + ' (skus --channel-id a --chatroom-id)');
  const conn = await api('https://web.kick.com/api/v1/realtime/channels/' + CHANNEL_ID + '/chat/connection', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client: { id: clientId, type: 'web' }, capabilities: { accepted_providers: [{ provider: 'centrifugo' }] } })
  });
  const c = (conn.data.connections || []).find((x) => x.provider === 'centrifugo');
  if (!c) throw new Error('Kick uz nenabizda centrifugo: ' + JSON.stringify(conn).slice(0, 200));
  const tok = await token();
  await new Promise((resolve, reject) => {
    let opened = false;
    try { ws = new WebSocket(c.credentials.url, { headers: { Origin: KICK_ORIGIN } }); } catch { ws = new WebSocket(c.credentials.url); }
    ws.onopen = () => { opened = true; ws.send(JSON.stringify({ connect: { token: tok, name: 'js' }, id: 1 })); };
    ws.onerror = () => { if (!opened) reject(new Error('WebSocket sa nepodarilo otvorit')); };
    ws.onclose = (e) => { state.connected = false; clearTimeout(refreshTimer); log('! spojenie s Kickom zatvorene (' + e.code + '), skusam znova...'); if (!opened) reject(new Error('closed ' + e.code)); else scheduleReconnect(); };
    ws.onmessage = (m) => {
      for (const line of String(m.data).split('\n')) {
        if (!line) continue;
        if (line === '{}') { ws.send('{}'); continue; }
        let j; try { j = JSON.parse(line); } catch { continue; }
        if (j.connect) {
          state.connected = true; reconnectDelay = 1000; resolve();
          const chans = ['chatrooms.' + CHATROOM_ID + '.v2', 'chatroom_' + CHATROOM_ID, 'channel.' + CHANNEL_ID, 'channel_' + CHANNEL_ID];
          let i = 10; for (const ch of chans) ws.send(JSON.stringify({ subscribe: { channel: ch }, id: i++ }));
          const ttl = (j.connect.ttl || 2700) * 1000; refreshTimer = setTimeout(refresh, Math.max(60000, ttl - 300000));
          log('OK pripojene ku Kicku (kanal ' + SLUG + ', chatroom ' + CHATROOM_ID + ')');
        } else if (j.id >= 10 && j.id < 20) { if (j.error) log('! subscribe chyba:', JSON.stringify(j.error)); else state.subscribed++; }
        else if (j.push && j.push.pub) onPub(j.push.channel, j.push.pub.data);
        else if (j.refresh) { const ttl = (j.refresh.ttl || 2700) * 1000; refreshTimer = setTimeout(refresh, Math.max(60000, ttl - 300000)); }
      }
    };
  });
}
async function refresh() {
  try { const t = await token(); ws.send(JSON.stringify({ refresh: { token: t }, id: cmdId++ })); }
  catch (e) { log('! refresh tokenu zlyhal, pripajam znova'); try { ws.close(); } catch {} }
}
let reconnecting = false;
function scheduleReconnect() { if (reconnecting) return; reconnecting = true; setTimeout(async () => { reconnecting = false; await start(); }, reconnectDelay); reconnectDelay = Math.min(30000, reconnectDelay * 2); }
async function start() {
  try { await connectRealtime(); }
  catch (e) { log('! ' + e.message); scheduleReconnect(); }
}


// ---------- Spotify "now playing" (macOS only, via AppleScript - no Spotify developer app needed) ----------
// Every ~2 s: if the Spotify desktop app is RUNNING (checked with pgrep, so we never launch it), ask it for the current track.
// macOS asks once for "Automation" permission (Terminal -> Spotify). Result is served at /now-playing.json.
const NP = { running: false, playing: false, state: 'stopped', id: '', title: '', artist: '', album: '', art: '', pos: 0, dur: 0, updated: 0, error: null };
const NP_ENABLED = process.platform === 'darwin' || process.env.NP_FORCE === '1';
const AS = [
  'if application "Spotify" is running then',
  '  tell application "Spotify"',
  '    set pState to (player state as string)',
  '    if pState is "stopped" then return pState',
  '    set t to current track',
  '    set sep to (ASCII character 30)',
  '    return pState & sep & (id of t) & sep & (name of t) & sep & (artist of t) & sep & (album of t) & sep & (artwork url of t) & sep & ((player position as integer) as string) & sep & ((duration of t) as string)',
  '  end tell',
  'end if',
  'return "off"'
];
const artCache = new Map();
async function artFor(id) {   // fallback when AppleScript gives no artwork url: Spotify oEmbed (public, no key)
  if (artCache.has(id)) return artCache.get(id);
  let url = '';
  try { const m = /track:([A-Za-z0-9]+)/.exec(id) || /track\/([A-Za-z0-9]+)/.exec(id); if (m) { const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/track/' + m[1]), { signal: AbortSignal.timeout(4000) }); if (r.ok) url = (await r.json()).thumbnail_url || ''; } } catch {}
  artCache.set(id, url); return url;
}
let npBusy = false, npWarned = false;
function pgrepSpotify() { return new Promise((resolve) => execFile('pgrep', ['-x', 'Spotify'], { timeout: 2000 }, (err) => resolve(!err))); }
async function pollSpotify() {
  if (!NP_ENABLED || npBusy) return; npBusy = true;
  try {
    if (!(await pgrepSpotify())) { Object.assign(NP, { running: false, playing: false, state: 'off', updated: Date.now(), error: null }); return; }
    const out = await new Promise((resolve, reject) => execFile('osascript', AS.flatMap((l) => ['-e', l]), { timeout: 4000 }, (err, so, se) => err ? reject(Object.assign(err, { se })) : resolve(String(so).trim())));
    NP.error = null; NP.updated = Date.now();
    if (out === 'off' || out === 'stopped') { Object.assign(NP, { running: out !== 'off', playing: false, state: out }); return; }
    const [st, id, title, artist, album, art, pos, dur] = out.split(String.fromCharCode(30));
    let d = Number(dur) || 0; if (d > 10000) d = Math.round(d / 1000);   // Spotify reports ms in new versions, seconds in old ones
    const cover = art && /^https?:/.test(art) ? art : await artFor(id);   // resolve the cover first, so a new track never shows the previous cover
    Object.assign(NP, { running: true, playing: st === 'playing', state: st, id, title, artist, album, art: cover, pos: Number(pos) || 0, dur: d });
  } catch (e) {
    const msg = String((e && e.se) || (e && e.message) || e);
    if (/-1743|not authori[sz]ed|nie je povolen/i.test(msg)) { NP.error = 'permission'; if (!npWarned) { npWarned = true; log('! Spotify: macOS nepovolil ovladanie. Otvor Systemove nastavenia -> Sukromie a bezpecnost -> Automatizacia a povol Terminal (alebo Node) -> Spotify.'); } }
    else { NP.error = 'osascript'; if (!npWarned) { npWarned = true; log('! Spotify: osascript zlyhal:', msg.split('\n')[0]); } }
    NP.playing = false;
  } finally { npBusy = false; }
}
if (NP_ENABLED) { setInterval(pollSpotify, 2000); pollSpotify(); log('Spotify "now playing": zapnute (ak Spotify bezi).'); }

// ---------- local HTTP server (127.0.0.1 only) ----------
// It also serves the overlay pages themselves (http://127.0.0.1:8787/alerts.html). Pages opened from this address talk to the relay
// without any browser security restrictions, which is the most reliable way to use alerts.html / chat.html in OBS.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.gif': 'image/gif' };
function serveStatic(u, res) {
  let p; try { p = decodeURIComponent(u.pathname); } catch { p = '/'; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.resolve(ROOT, '.' + p), rel = path.relative(ROOT, f);
  const ok = !rel.startsWith('..') && !/^(relay|tools|previews|botrix-assets|node_modules|\.)/.test(rel) && !/(^|[\\/])(config\.local\.js|[^\\/]*\.local\.json|\.env[^\\/]*)$/.test(rel) && MIME[path.extname(f)] && fs.existsSync(f) && fs.statSync(f).isFile();
  if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)], 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(res);
}
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
const SAMPLES = {
  follow: { type: 'follow', user: 'NightOwl42', count: 1 }, sub: { type: 'sub', user: 'NightOwl42', months: 1 }, resub: { type: 'resub', user: 'NightOwl42', months: 6 },
  gift_sub: { type: 'gift_sub', user: 'NightOwl42', count: 5 }, kicks: { type: 'kicks', user: 'NightOwl42', amount: 100, gift: 'Hype', text: 'GG!' },
  host: { type: 'host', user: 'NightOwl42', amount: 42 }, reward: { type: 'reward', user: 'NightOwl42', title: 'Hydrate' },
  chat: { type: 'chat', id: 'x', user: 'NightOwl42', color: '#53FC18', badges: ['subscriber'], text: 'Ahoj z testu! [emote:37226:KEKW]' },
  tip: { type: 'tip', kind: 'coffee', user: 'NightOwl42', amount: 5, currency: 'EUR', coffees: 1, text: 'Na kávu aj pre psov!' },
  raid: { type: 'host', user: 'NightOwl42', amount: 42 }, goal: { type: 'goal', current: 25, target: 25 }
};

// ---------- Buy Me a Coffee webhook (POST /bmc) ----------
// Docs: help.buymeacoffee.com "How to setup and use Buy Me a Coffee webhooks" + cdn.buymeacoffee.com/assets/integrations/bmc-webhooks-openapi.json
// Envelope { event_id, type, live_mode, created, attempt, data }. Signature: header x-signature-sha256 = hex HMAC-SHA256(raw body, signing secret).
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
function isExternal(req) {   // true when the request arrived through a tunnel / proxy instead of directly from this Mac
  const h = req.headers;
  if (h['cf-connecting-ip'] || h['cf-ray'] || h['x-forwarded-for'] || h['x-forwarded-host'] || h['forwarded'] || h['ngrok-trace-id']) return true;
  const host = String(h.host || '').toLowerCase().replace(/:\d+$/, '');
  return host !== '' && !LOCAL_HOSTS.has(host);
}
// config.js + config.local.js (gitignored, secrets) on top, read fresh each time (no relay restart after editing). Secrets are never logged.
const LOCAL_CONFIG = path.join(ROOT, 'config.local.js');
let secretWarned = false;
function cfg() {
  const ctx = { window: {} };
  try { vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), ctx, { timeout: 200 }); } catch {}
  const base = ctx.window.PACK_CONFIG || {};
  if (!secretWarned && ['bmc.secret', 'kick.clientId', 'kick.clientSecret'].some((k) => String(base[k] || '').trim())) {
    secretWarned = true; log('! POZOR: tajne hodnoty su v config.js (ten je v gite). Presun ich do config.local.js (vzor: config.local.example.js).');
  }
  ctx.window.PACK_CONFIG = base;
  try { if (fs.existsSync(LOCAL_CONFIG)) vm.runInNewContext(fs.readFileSync(LOCAL_CONFIG, 'utf8'), ctx, { timeout: 200 }); }
  catch (e) { log('! config.local.js sa nepodarilo nacitat: ' + e.message); }
  return ctx.window.PACK_CONFIG || {};
}
function bmcSecret() {
  if (process.env.BMC_SECRET) return process.env.BMC_SECRET.trim();
  return String(cfg()['bmc.secret'] || '').trim();
}
function bmcSignatureOk(raw, secret, sig) {
  const exp = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(String(sig || '').trim().toLowerCase());
  return got.length === exp.length && timingSafeEqual(exp, got);
}
const BMC_SHOW = new Set(['donation.created', 'extra_purchase.created', 'wishlist_payment.created', 'commission_order.created', 'membership.started', 'recurring_donation.started']);
const bmcSeen = [];          // BMC retries the same event (attempt 2, 3...) - show it only once
function bmcToEvent(body) {
  const t = body && body.type, d = (body && body.data) || {};
  if (!BMC_SHOW.has(t)) return null;
  const key = t + ':' + (d.id ?? body.event_id) + ':' + (d.transaction_id || d.psp_id || '');
  if (body.live_mode !== false) { if (bmcSeen.includes(key)) return 'dup'; bmcSeen.push(key); if (bmcSeen.length > 200) bmcSeen.shift(); }
  const hidden = d.note_hidden === true || d.note_hidden === 'true';
  const note = hidden ? '' : String(d.support_note || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const kind = { 'donation.created': 'coffee', 'extra_purchase.created': 'extra', 'wishlist_payment.created': 'wishlist', 'commission_order.created': 'commission', 'membership.started': 'member', 'recurring_donation.started': 'monthly' }[t];
  const ev = { type: 'tip', kind, user: String(d.supporter_name || '').trim().slice(0, 60), amount: Number(d.amount) || 0, currency: String(d.currency || '').toUpperCase().slice(0, 3), coffees: Number(d.coffee_count) || 0, text: note, source: 'bmc', test: body.live_mode === false };
  if (kind === 'extra' && Array.isArray(d.extras) && d.extras[0]) ev.title = String(d.extras[0].title || '').slice(0, 60);
  if (kind === 'wishlist' && d.wishlist) ev.title = String(d.wishlist.title || '').slice(0, 60);
  if (kind === 'commission' && d.commission) ev.title = String(d.commission.name || '').slice(0, 60);
  if (kind === 'member') ev.title = String(d.membership_level_name || '').slice(0, 60);
  return ev;
}
function handleBmc(req, res, external) {
  const reply = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(msg); };
  if (req.method !== 'POST') return reply(200, 'kick-relay: Buy Me a Coffee endpoint OK (POST only)');
  const chunks = []; let size = 0, tooBig = false;
  req.on('data', (c) => { size += c.length; if (size > 262144) { tooBig = true; req.destroy(); } else chunks.push(c); });
  req.on('end', () => {
    if (tooBig) return;
    const raw = Buffer.concat(chunks), secret = bmcSecret();
    if (secret) {
      if (!bmcSignatureOk(raw, secret, req.headers['x-signature-sha256'])) { log('[BMC] odmietnute: zly podpis (x-signature-sha256)'); return reply(401, 'bad signature'); }
    } else if (external) { log('[BMC] odmietnute: v config.local.js chyba bmc.secret'); return reply(503, 'signing secret not configured'); }
    let body; try { body = JSON.parse(raw.toString('utf8')); } catch { return reply(400, 'bad json'); }
    const ev = bmcToEvent(body);
    if (ev === 'dup') { log('[BMC] opakovane dorucenie, preskocene'); return reply(200, 'ok'); }
    if (!ev) { log('[BMC] ' + String(body && body.type) + ' (bez alertu)'); return reply(200, 'ok'); }
    publish(ev); return reply(200, 'ok');
  });
}
// ---------- Kick official API: OAuth login + 'channel.followed' webhook (POST /kick) ----------
// Docs: docs.kick.com (OAuth 2.1 PKCE on id.kick.com, events/subscribe-to-events, events/webhook-security, events/event-types)
const KICK_API = 'https://api.kick.com', KICK_ID = 'https://id.kick.com';
const TOKEN_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'kick-token.json');
const REDIRECT = () => 'http://localhost:' + PORT + '/kick/callback';
const kickCreds = () => { const c = cfg(); return { id: String(process.env.KICK_CLIENT_ID || c['kick.clientId'] || '').trim(), secret: String(process.env.KICK_CLIENT_SECRET || c['kick.clientSecret'] || '').trim() }; };
const pkce = new Map();      // state -> code_verifier (pending logins)
function readToken() { try { return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')); } catch { return null; } }
function saveToken(t) {
  const o = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + (Number(t.expires_in) || 3600) * 1000, scope: t.scope || '' };
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(o, null, 1), { mode: 0o600 }); return o;
}
async function idToken(params) {
  const r = await fetch(KICK_ID + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('id.kick.com /oauth/token HTTP ' + r.status + (j.error ? ' ' + j.error : '') + (j.message ? ' ' + j.message : ''));
  return j;
}
async function userToken() {  // valid user access token (refreshed when needed) or null
  let t = readToken(); if (!t || !t.refresh_token) return null;
  if (t.expires_at - Date.now() > 120000) return t.access_token;
  const { id, secret } = kickCreds(); if (!id || !secret) return null;
  try { t = saveToken(await idToken({ grant_type: 'refresh_token', client_id: id, client_secret: secret, refresh_token: t.refresh_token })); return t.access_token; }
  catch (e) { log('! Kick prihlasenie vyprsalo (' + e.message + '). Otvor znova http://localhost:' + PORT + '/kick/login'); return null; }
}
let appTok = null;
async function appToken() {
  if (appTok && appTok.exp - Date.now() > 120000) return appTok.tok;
  const { id, secret } = kickCreds(); if (!id || !secret) return null;
  const j = await idToken({ grant_type: 'client_credentials', client_id: id, client_secret: secret });
  appTok = { tok: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 }; return appTok.tok;
}
async function kickApi(method, p, tok, body) {
  const r = await fetch(KICK_API + p, { method, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
const KICK_EVENTS = [{ name: 'channel.followed', version: 1 }];
let subBusy = false;
async function ensureKickSubscription(reason = '') {   // make sure Kick sends 'channel.followed' for this channel to our webhook
  const { id, secret } = kickCreds();
  if (!id || !secret) { state.kickWebhook = 'off'; return; }
  if (subBusy) return; subBusy = true;
  try {
    const ut = await userToken();
    const tok = ut || await appToken(), kind = ut ? 'user' : 'app';
    if (!BROADCASTER_ID) await pollChannel();
    const q = '/public/v1/events/subscriptions' + (BROADCASTER_ID ? '?broadcaster_user_id=' + BROADCASTER_ID : '');
    const have = await kickApi('GET', q, tok);
    if (have.ok && Array.isArray(have.j.data) && have.j.data.some((x) => x.event === 'channel.followed' && (!x.broadcaster_user_id || x.broadcaster_user_id === BROADCASTER_ID))) {
      if (state.kickWebhook !== 'subscribed') log('OK Kick webhook channel.followed je aktivny (' + kind + ' token)');
      state.kickWebhook = 'subscribed'; return;
    }
    const r = await kickApi('POST', '/public/v1/events/subscriptions', tok, { broadcaster_user_id: BROADCASTER_ID || undefined, events: KICK_EVENTS, method: 'webhook' });
    const errs = (Array.isArray(r.j.data) ? r.j.data : []).filter((x) => x.error).map((x) => x.name + ': ' + x.error);
    if (r.ok && !errs.length) { state.kickWebhook = 'subscribed'; log('OK Kick webhook channel.followed prihlaseny (' + kind + ' token)' + (reason ? ' - ' + reason : '')); return; }
    state.kickWebhook = ut ? 'error' : 'login';
    log('! Kick webhook sa nepodarilo prihlasit (HTTP ' + r.status + (errs.length ? ', ' + errs.join('; ') : r.j.message ? ', ' + r.j.message : '') + ').' + (ut ? '' : ' Otvor raz v prehliadaci: http://localhost:' + PORT + '/kick/login'));
  } catch (e) { state.kickWebhook = 'error'; log('! Kick webhook: ' + e.message + (/invalid_client/.test(e.message) ? ' -> skontroluj kick.clientId / kick.clientSecret v config.local.js' : '')); }
  finally { subBusy = false; }
}
// signature check: base64 RSA-SHA256 (PKCS#1 v1.5) over "<message id>.<timestamp>.<raw body>" with Kick's public key
let kickKey = null, kickKeyAt = 0;
async function kickPublicKey(force = false) {
  if (process.env.KICK_PUBLIC_KEY_FILE) return createPublicKey(fs.readFileSync(process.env.KICK_PUBLIC_KEY_FILE, 'utf8'));   // tests only
  if (kickKey && !force && Date.now() - kickKeyAt < 6 * 3600000) return kickKey;
  const r = await fetch(KICK_API + '/public/v1/public-key', { signal: AbortSignal.timeout(8000) });
  const txt = await r.text(); let pem = txt; try { const j = JSON.parse(txt); pem = (j.data && j.data.public_key) || j.public_key || txt; } catch {}
  kickKey = createPublicKey(pem); kickKeyAt = Date.now(); return kickKey;
}
function kickSigOk(key, msgId, ts, raw, sig) {
  try { return cryptoVerify('sha256', Buffer.concat([Buffer.from(msgId + '.' + ts + '.'), raw]), key, Buffer.from(String(sig), 'base64')); } catch { return false; }
}
const kickSeen = [];
function handleKick(req, res) {
  const reply = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(msg); };
  if (req.method !== 'POST') return reply(200, 'kick-relay: Kick webhook endpoint OK (POST only)');
  const chunks = []; let size = 0, tooBig = false;
  req.on('data', (c) => { size += c.length; if (size > 262144) { tooBig = true; req.destroy(); } else chunks.push(c); });
  req.on('end', async () => {
    if (tooBig) return;
    const raw = Buffer.concat(chunks), h = req.headers;
    const msgId = String(h['kick-event-message-id'] || ''), ts = String(h['kick-event-message-timestamp'] || ''), sig = h['kick-event-signature'], type = String(h['kick-event-type'] || '');
    if (!msgId || !ts || !sig) return reply(400, 'missing Kick-Event headers');
    let ok = false;
    try { ok = kickSigOk(await kickPublicKey(), msgId, ts, raw, sig); if (!ok) ok = kickSigOk(await kickPublicKey(true), msgId, ts, raw, sig); }   // retry once with a fresh key (rotation)
    catch (e) { log('! Kick webhook: verejny kluc Kicku nedostupny (' + e.message + ')'); return reply(503, 'public key unavailable'); }
    if (!ok) { log('[KICK] odmietnute: zly podpis (Kick-Event-Signature)'); return reply(401, 'bad signature'); }
    const t = Date.parse(ts); if (Number.isFinite(t) && Math.abs(Date.now() - t) > 15 * 60000) { log('[KICK] odmietnute: stara sprava (' + ts + ')'); return reply(400, 'stale'); }
    if (kickSeen.includes(msgId)) return reply(200, 'ok');
    kickSeen.push(msgId); if (kickSeen.length > 500) kickSeen.shift();
    let body; try { body = JSON.parse(raw.toString('utf8')); } catch { return reply(400, 'bad json'); }
    reply(200, 'ok');
    state.kickWebhookLast = Date.now();
    if (type === 'channel.followed') {
      const f = body.follower || {};
      if (body.broadcaster && BROADCASTER_ID && body.broadcaster.user_id && Number(body.broadcaster.user_id) !== BROADCASTER_ID) return;   // someone else's channel
      if (f.username && !f.is_anonymous) { if (!namedFollow(f.username, 'webhook', { avatar: f.profile_picture || '' })) log('[KICK] follow ' + f.username + ' (uz ohlaseny)'); }
      else namedCredits.push(Date.now()), publish({ type: 'follow', user: null, count: state.followers, source: 'webhook' });
    } else log('[KICK] ' + type + ' (bez alertu)');
  });
}
function handleKickLocal(u, req, res) {   // /kick/login, /kick/callback, /kick/status  (only from this Mac)
  const page = (code, html) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('<meta charset="utf-8"><title>Kick prihlásenie</title><body style="font:22px -apple-system,sans-serif;background:#0b0b0d;color:#f2efe6;padding:48px;max-width:900px;line-height:1.4">' + html + '</body>'); };
  const { id, secret } = kickCreds();
  if (u.pathname === '/kick/login') {
    if (!id || !secret) return page(400, '<b style="color:#ff7a7a">Chýba Client ID alebo Client Secret.</b> Vlož ich do <code>config.local.js</code> (vzor: <code>config.local.example.js</code>) (<code>\'kick.clientId\'</code>, <code>\'kick.clientSecret\'</code>), ulož a otvor túto stránku znova.');
    if (!/^localhost(:\d+)?$/i.test(String(req.headers.host || ''))) { res.writeHead(302, { Location: 'http://localhost:' + PORT + '/kick/login' }); return res.end(); }   // Kick wants the same host as the redirect URL
    const verifier = randomBytes(48).toString('base64url'), st = randomBytes(16).toString('hex');
    pkce.set(st, { verifier, at: Date.now() }); for (const [k, v] of pkce) if (Date.now() - v.at > 900000) pkce.delete(k);
    const q = new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: REDIRECT(), scope: 'user:read events:subscribe', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: st });
    res.writeHead(302, { Location: KICK_ID + '/oauth/authorize?' + q.toString() }); return res.end();
  }
  if (u.pathname === '/kick/callback') {
    const st = u.searchParams.get('state'), code = u.searchParams.get('code'), p = st && pkce.get(st);
    if (u.searchParams.get('error')) return page(400, '<b style="color:#ff7a7a">Kick prihlásenie zrušené:</b> ' + RXesc(u.searchParams.get('error_description') || u.searchParams.get('error')));
    if (!code || !p) return page(400, '<b style="color:#ff7a7a">Neplatné alebo staré prihlásenie.</b> Otvor znova <a style="color:#ffd23f" href="/kick/login">/kick/login</a>.');
    pkce.delete(st);
    idToken({ grant_type: 'authorization_code', client_id: id, client_secret: secret, redirect_uri: REDIRECT(), code_verifier: p.verifier, code })
      .then(async (t) => { saveToken(t); log('OK Kick prihlasenie ulozene (relay/kick-token.json)'); await ensureKickSubscription('po prihlaseni');
        page(200, '<b style="color:#ffd23f">Hotovo.</b> Relay je prihlásený ku Kicku. Webhook pre nových followerov: <b>' + ({ subscribed: 'aktívny ✔', login: 'nepodarilo sa – pozri okno relay', error: 'chyba – pozri okno relay' }[state.kickWebhook] || state.kickWebhook) + '</b>.<br><br>Toto okno môžeš zavrieť.'); })
      .catch((e) => { log('! Kick prihlasenie zlyhalo: ' + e.message); page(500, '<b style="color:#ff7a7a">Prihlásenie zlyhalo.</b> Skontroluj Client ID/Secret v config.local.js a Redirect URL v Kick appke: <code>' + REDIRECT() + '</code><br><small>' + RXesc(e.message) + '</small>'); });
    return;
  }
  if (u.pathname === '/kick/status') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ configured: !!(id && secret), loggedIn: !!readToken(), webhook: state.kickWebhook, broadcasterId: BROADCASTER_ID, lastWebhook: state.kickWebhookLast || null, redirectUrl: REDIRECT() })); }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
}
const RXesc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- control panel (http://127.0.0.1:8787/admin): live layout / theme settings ----------
// Layers: settings.local.json (live, gitignored; mirrored to settings.local.js so OBS "Local file" sources load it too)
//         on top of config.layout.js ("save as defaults", committed) on top of config.js. Shape of a layer: { values: { 'chat.x': 40 }, inst: { '<page>?<url params>': { x: 40 } } }
const SETTINGS_JSON = path.join(ROOT, 'settings.local.json'), SETTINGS_JS = path.join(ROOT, 'settings.local.js'), LAYOUT_JS = path.join(ROOT, 'config.layout.js');
const KEY_RE = /^[A-Za-z0-9_.-]{1,80}$/;
const emptyLayer = () => ({ values: {}, inst: {} });
function cleanVal(v) {
  if (v === null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') return v.slice(0, 500);
  return undefined;
}
function patchMap(dst, src) {   // null / '' deletes a key
  if (!src || typeof src !== 'object') return dst;
  for (const [k, v] of Object.entries(src)) {
    if (!KEY_RE.test(k)) continue;
    const c = cleanVal(v);
    if (c === null || c === '') delete dst[k]; else if (c !== undefined) dst[k] = c;
  }
  return dst;
}
function patchLayer(l, body) {
  patchMap(l.values, body && body.values);
  if (body && body.inst && typeof body.inst === 'object') for (const [id, m] of Object.entries(body.inst)) {
    if (id.length > 600) continue;
    const d = m === null ? {} : patchMap({ ...(l.inst[id] || {}) }, m);
    if (Object.keys(d).length) l.inst[id] = d; else delete l.inst[id];
  }
  return l;
}
const cleanLayer = (o) => patchLayer(emptyLayer(), o);
function mergeLayers(a, b) {
  const out = { values: { ...a.values, ...b.values }, inst: {} };
  for (const id of new Set([...Object.keys(a.inst), ...Object.keys(b.inst)])) out.inst[id] = { ...(a.inst[id] || {}), ...(b.inst[id] || {}) };
  return out;
}
function readLive() { try { return cleanLayer(JSON.parse(fs.readFileSync(SETTINGS_JSON, 'utf8'))); } catch { return emptyLayer(); } }
function readLayout() {
  try { const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(LAYOUT_JS, 'utf8'), ctx, { timeout: 200 }); return cleanLayer(ctx.window.PACK_LAYOUT); }
  catch { return emptyLayer(); }
}
let live = readLive(), layout = readLayout();
const liveJs = () => '/* settings.local.js - generated by kick-relay from settings.local.json (control panel). Gitignored, do not edit. */\nwindow.PACK_LIVE = ' + JSON.stringify(live, null, 1) + ';\n';
const layoutJs = (l) => '/*\n * config.layout.js - rozlozenie a vzhlad ulozene z ovladacieho panela (http://127.0.0.1:8787/admin -> "Uložiť ako predvolené").\n * Tento subor prepisuje panel; je v gite, takze vyladene rozlozenie sa da commitnut. Rucne ho upravovat netreba.\n * Poradie: URL parameter > zive nastavenia panela (settings.local.js) > tento subor > config.js.\n */\nwindow.PACK_LAYOUT = ' + JSON.stringify(l, null, 2) + ';\n';
function writeAtomic(f, s) { const t = f + '.tmp'; fs.writeFileSync(t, s); fs.renameSync(t, f); }
let saveTimer = null;
function flushLive() {
  clearTimeout(saveTimer); saveTimer = null;
  try { writeAtomic(SETTINGS_JSON, JSON.stringify(live, null, 1) + '\n'); writeAtomic(SETTINGS_JS, liveJs()); }
  catch (e) { log('! nastavenia panela sa nepodarilo ulozit: ' + e.message); }
}
const persistLive = () => { clearTimeout(saveTimer); saveTimer = setTimeout(flushLive, 300); };
// Settings travel over a WebSocket (ws://127.0.0.1:8787/live), not SSE: browsers allow only 6 HTTP/1.1 connections per host and
// OBS browser sources share that pool with the existing /events streams; WebSockets do not count against it.
const liveClients = new Map();   // socket -> { page, inst, preview, since }
const overlaysList = () => [...liveClients.values()].filter((c) => c.page !== 'admin').map((c) => ({ ...c }));
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function wsFrame(op, payload = '') {
  const p = Buffer.from(payload), n = p.length;
  let h;
  if (n < 126) h = Buffer.from([0x80 | op, n]);
  else if (n < 65536) h = Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, p]);
}
const wsSend = (sock, obj) => { if (!sock.destroyed && sock.writable) sock.write(wsFrame(1, JSON.stringify(obj))); };
function wsAll(obj, onlyAdmin = false) { const f = wsFrame(1, JSON.stringify(obj)); for (const [sock, c] of liveClients) if ((!onlyAdmin || c.page === 'admin') && sock.writable) sock.write(f); }
const broadcastSettings = () => wsAll({ type: 'settings', live, layout });
const broadcastOverlays = () => wsAll({ type: 'overlays', list: overlaysList() }, true);
const WS_ORIGIN = /^(file:\/\/.*|http:\/\/(absolute|127\.0\.0\.1|localhost)(:\d+)?)$/;
function handleUpgrade(req, sock) {
  const u = new URL(req.url, 'http://127.0.0.1'), origin = req.headers.origin, key = req.headers['sec-websocket-key'];
  if (u.pathname !== '/live' || isExternal(req) || String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || !key || (origin && origin !== 'null' && !WS_ORIGIN.test(origin))) {
    sock.end('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n'); return;
  }
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + createHash('sha1').update(key + WS_GUID).digest('base64') + '\r\n\r\n');
  sock.setNoDelay(true);
  const info = { page: String(u.searchParams.get('page') || '').slice(0, 60), inst: String(u.searchParams.get('inst') || '').slice(0, 600), preview: u.searchParams.get('preview') === '1', since: Date.now() };
  liveClients.set(sock, info);
  wsSend(sock, { type: 'settings', live, layout });
  if (info.page === 'admin') wsSend(sock, { type: 'overlays', list: overlaysList() }); else broadcastOverlays();
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {   // clients send nothing but control frames; answer close and ping
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, masked = buf[1] & 128; let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 65536) { sock.destroy(); return; }
      if (masked) off += 4;
      if (buf.length < off + len) return;
      let payload = buf.subarray(off, off + len);
      if (masked) { const m = buf.subarray(off - 4, off); payload = Buffer.from(payload.map((b, i) => b ^ m[i & 3])); }
      buf = buf.subarray(off + len);
      if (op === 8) { sock.end(wsFrame(8)); return; }
      if (op === 9) sock.write(wsFrame(10, payload));
    }
  });
  const bye = () => { if (liveClients.delete(sock) && info.page !== 'admin') broadcastOverlays(); };
  sock.on('close', bye); sock.on('error', bye);
}
fs.watchFile(LAYOUT_JS, { interval: 2000 }, () => { const l = readLayout(); if (JSON.stringify(l) !== JSON.stringify(layout)) { layout = l; log('config.layout.js sa zmenil, posielam overlayom'); broadcastSettings(); } });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { if (saveTimer) flushLive(); process.exit(0); });
function cfgPublic() {   // config.js only (never config.local.js), secret-looking keys removed
  const ctx = { window: {} };
  try { vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8'), ctx, { timeout: 200 }); } catch {}
  const out = {}; for (const [k, v] of Object.entries(ctx.window.PACK_CONFIG || {})) if (!/secret|clientid|token|password/i.test(k)) out[k] = v;
  return out;
}
function statusInfo() {
  const { id, secret } = kickCreds();
  return {
    relay: { port: PORT, uptimeSec: Math.round((Date.now() - state.started) / 1000), node: process.versions.node },
    kick: { connected: state.connected, channel: SLUG, channelId: state.channelId, followers: state.followers, lastEvent: state.lastEvent },
    spotify: { enabled: NP_ENABLED, running: NP.running, playing: NP.playing, state: NP.state, title: NP.title, artist: NP.artist, error: NP.error, age: NP.updated ? Date.now() - NP.updated : null },
    bmc: { configured: !!bmcSecret(), last: state.bmcLast || null },
    kickWebhook: { configured: !!(id && secret), loggedIn: !!readToken(), status: state.kickWebhook, last: state.kickWebhookLast || null },
    alertClients: clients.size, overlays: overlaysList(), recent
  };
}
function handleApi(u, req, res) {   // local only (tunnel requests never get here)
  const json = (code, o, extra = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }); res.end(JSON.stringify(o)); };
  if (req.method === 'GET') {
    if (u.pathname === '/api/settings') return json(200, { live, layout, config: cfgPublic(), overlays: overlaysList(), port: PORT });
    if (u.pathname === '/api/status') return json(200, statusInfo());
    if (u.pathname === '/api/settings/export') {
      const m = mergeLayers(layout, live), stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      return json(200, { format: 'kick-overlay-pack-settings', version: 1, exported: new Date().toISOString(), ...m }, { 'Content-Disposition': 'attachment; filename="overlay-settings-' + stamp + '.json"' });
    }
    return json(404, { error: 'not found' });
  }
  if (req.method !== 'POST') return json(405, { error: 'method' });
  // a web page open in the browser must not be able to change settings: same-origin JSON only
  const origin = req.headers.origin;
  if (origin && !new RegExp('^http://(127\\.0\\.0\\.1|localhost):' + PORT + '$').test(origin)) return json(403, { error: 'origin' });
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return json(415, { error: 'json only' });
  const chunks = []; let size = 0, tooBig = false;
  req.on('data', (c) => { size += c.length; if (size > 1048576) { tooBig = true; req.destroy(); } else chunks.push(c); });
  req.on('end', () => {
    if (tooBig) return;
    let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return json(400, { error: 'bad json' }); }
    if (!body || typeof body !== 'object') return json(400, { error: 'bad body' });
    const done = (msg) => { persistLive(); broadcastSettings(); if (msg) log('[PANEL] ' + msg); json(200, { ok: true, live, layout }); };
    switch (u.pathname) {
      case '/api/settings': patchLayer(live, body); return done();
      case '/api/settings/reset':
        if (Array.isArray(body.keys) && body.inst) { const d = { ...(live.inst[body.inst] || {}) }; body.keys.forEach((k) => delete d[k]); if (Object.keys(d).length) live.inst[body.inst] = d; else delete live.inst[body.inst]; }
        else if (Array.isArray(body.keys)) body.keys.forEach((k) => delete live.values[k]);
        else if (body.inst) delete live.inst[body.inst];
        else live = emptyLayer();
        return done(body.keys || body.inst ? '' : 'zive nastavenia vynulovane');
      case '/api/settings/import': live = cleanLayer(body); return done('nastavenia importovane');
      case '/api/settings/save-defaults':
        try { const m = mergeLayers(layout, live); writeAtomic(LAYOUT_JS, layoutJs(m)); layout = m; live = emptyLayer(); }
        catch (e) { return json(500, { error: e.message }); }
        return done('ulozene ako predvolene do config.layout.js');
      default: return json(404, { error: 'not found' });
    }
  });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const external = isExternal(req);
  if (u.pathname === '/bmc') return handleBmc(req, res, external);
  if (u.pathname === '/kick') return handleKick(req, res);
  if (external) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }   // tunnel visitors only get /bmc and /kick
  if (u.pathname.startsWith('/kick/')) return handleKickLocal(u, req, res);
  if (u.pathname.startsWith('/api/')) { if (req.method === 'OPTIONS') { res.writeHead(403); return res.end(); } return handleApi(u, req, res); }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (u.pathname === '/admin') { res.writeHead(302, { Location: '/admin/' }); return res.end(); }
  if (u.pathname === '/settings.local.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(liveJs()); }
  if (u.pathname === '/live') { res.writeHead(426, { 'Content-Type': 'text/plain', Upgrade: 'websocket' }); return res.end('websocket only'); }
  if (u.pathname === '/events') {
    res.writeHead(200, { ...cors, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    res.write('event: history\ndata: ' + JSON.stringify(history) + '\n\n');
    clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  if (u.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (u.pathname === '/now-playing.json') { res.writeHead(200, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ ...NP, enabled: NP_ENABLED, age: Date.now() - NP.updated })); }
  const mt = /^\/test\/([a-z_]+)$/.exec(u.pathname);   // easy browser-friendly test: http://127.0.0.1:8787/test/follow  (sub, resub, gift_sub, kicks, host, reward, tip, chat)
  if (mt) {
    const base = SAMPLES[mt[1]];
    if (!base) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<meta charset="utf-8"><body style="font:20px sans-serif;background:#0b0b0d;color:#f2efe6;padding:40px">Neznámy typ. Skús: ' + Object.keys(SAMPLES).join(', ') + '</body>'); }
    const ev = { ...base }; for (const [k, v] of u.searchParams) ev[k] = isNaN(v) || v === '' ? v : Number(v);
    publish(ev); log('[TEST]', ev.type, ev.user || '');
    res.writeHead(200, { ...cors, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('<meta charset="utf-8"><title>Test</title><body style="font:22px -apple-system,sans-serif;background:#0b0b0d;color:#f2efe6;padding:48px"><b style="color:#ffd23f">Hotovo.</b> Testovací alert <b>' + mt[1] + '</b> bol odoslaný. ' + (clients.size ? 'Pozri sa do OBS.' : '<span style="color:#ff7a7a">Zatiaľ nie je pripojený žiadny zdroj alertov. Pridaj do OBS zdroj s adresou http://127.0.0.1:8787/alerts.html (alebo ho otvor v prehliadači).</span>') + '<br><br><span style="color:#8d8b84;font-size:18px">Ďalšie: ' + Object.keys(SAMPLES).filter((k) => k !== 'chat').map((k) => '<a style="color:#ffd23f" href="/test/' + k + '">' + k + '</a>').join(' · ') + '</span></body>');
  }
  if (!['/followers', '/status', '/test', '/api'].includes(u.pathname)) return serveStatic(u, res);
  res.writeHead(200, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  if (u.pathname === '/followers') return res.end(JSON.stringify({ count: state.followers }));
  if (u.pathname === '/status') return res.end(JSON.stringify({ ...state, clients: clients.size, uptimeSec: Math.round((Date.now() - state.started) / 1000) }));
  if (u.pathname === '/test') {
    const type = u.searchParams.get('type') || 'follow'; const base = SAMPLES[type] || SAMPLES.follow;
    const ev = { ...base, type: base.type }; for (const [k, v] of u.searchParams) if (k !== 'type') ev[k] = isNaN(v) || v === '' ? v : Number(v);
    publish(ev); return res.end(JSON.stringify({ sent: ev }));
  }
  res.end(JSON.stringify({ ok: true, pages: 'http://127.0.0.1:' + PORT + '/', endpoints: ['/events', '/followers', '/status', '/now-playing.json', '/test/follow', '/test?type=follow|sub|resub|gift_sub|kicks|host|reward|tip|chat&user=Name', 'POST /bmc', 'POST /kick', '/kick/login', '/kick/status', '/admin (control panel)', '/live', '/api/settings', '/api/status'] }));
});
server.on('upgrade', handleUpgrade);
server.listen(PORT, '127.0.0.1', () => { log('Relay bezi na http://127.0.0.1:' + PORT + '  (kanal: ' + SLUG + ')'); })
  .on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? '\nPort ' + PORT + ' uz pouziva iny program (mozno uz bezi relay?).\n' : e); process.exit(1); });
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); for (const sock of liveClients.keys()) if (sock.writable) sock.write(wsFrame(9)); }, 15000);

await pollChannel(true);
if (state.followers !== null) log('Followeri teraz:', state.followers);
setInterval(pollChannel, 20000);
ensureKickSubscription('start'); setInterval(() => ensureKickSubscription(), 30 * 60000);   // Kick drops subscriptions after a day of failed deliveries -> re-check
await start();
