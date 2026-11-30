# obs-retro-layout-streaming

Kick stream overlay pack for **OBS 33 on macOS** (channel `iamtomffee`): retro CRT / pixel-art browser-source overlays plus a tiny Node relay for Kick chat & events, Spotify "now playing" and Buy Me a Coffee / Kick webhooks.
Slovak step-by-step guide: **[SETUP-SK.md](SETUP-SK.md)**.

## Run it (macOS)

Requirements: Node.js 22+ (no npm packages), Spotify desktop app (optional), `cloudflared` (only for tips / Kick follow names).

```bash
git clone https://github.com/iamtomffee/obs-retro-layout-streaming.git
cd obs-retro-layout-streaming
cp config.local.example.js config.local.js   # then fill in your secrets (see below)
node relay/kick-relay.mjs                    # or double-click relay/start-relay.command
```

Open <http://127.0.0.1:8787/>: it lists every overlay URL to paste into an OBS Browser Source (1920x1080).
Public webhook tunnel (optional): double-click `relay/start-tunnel.command` (Cloudflare named tunnel `tips.tomffee.com`, ingress limited to `^/(bmc|kick)$`).

Quick checks: `http://127.0.0.1:8787/test/follow` (also `sub`, `resub`, `gift_sub`, `kicks`, `host`, `reward`, `tip`), `http://127.0.0.1:8787/status`, `http://127.0.0.1:8787/now-playing.json`, `http://localhost:8787/kick/status`.

### Replacing an existing unzipped pack

The repo root is the old `kick-overlay-pack/` folder (same file names, URLs and query parameters), so OBS keeps working if the repo sits at the **same path** your OBS "Local file" sources point to:

```bash
OLD=/Users/tomffee/Work/zzz/Streaming/SVK_kick_overlay_pack
mv "$OLD" "$OLD.bak"                         # keep the old copy until OBS is verified
git clone https://github.com/iamtomffee/obs-retro-layout-streaming.git "$OLD"
cp "$OLD.bak/relay/kick-token.json" "$OLD/relay/" 2>/dev/null   # keeps the Kick login
```

Then copy your secrets from the old `config.js` into `config.local.js` (and any other tuned values into `config.js`). URL sources (`http://127.0.0.1:8787/...`) do not care about the path at all.

## Secrets

Never put secrets into `config.js` (it is committed). `config.local.js` is gitignored and is loaded by the relay **on top of** `config.js` (re-read on every use, no restart):

| key | what |
|---|---|
| `bmc.secret` | Buy Me a Coffee webhook signing secret (or env `BMC_SECRET`) |
| `kick.clientId`, `kick.clientSecret` | Kick developer app (or env `KICK_CLIENT_ID` / `KICK_CLIENT_SECRET`) |

The relay never serves `config.local.js` over HTTP and overlay pages never load it. Also gitignored: `relay/kick-token.json` (Kick OAuth token), `.env`, `node_modules/`, `.DS_Store`.

## What is in here

- `starting-soon.html`, `brb.html`, `ending.html`, `offline.html`, `tv-scene.html?scene=…` – 1920x1080 retro TV scenes (countdown / away timer reset on scene activation, `brb.timer=down|up|0`)
- `camera-frame.html` – subtle gold camera frame (default 36,728 560x316) + follower goal strip (`goalsize=small|big`, `goalw`, `goalscale`)
- `just-chatting-frame.html` – camera hole 76,160 1216x684, chat panel, now playing, latest follower, goal
- `alerts.html` – vertical pixel cards, colour per type, icons from `icons/<type>.png`, goal-reached alert (`goalalert=0` to disable)
- `chat.html` – VT323 pixel chat (`layout=stack|line`, `bg=0`, `x/y/w/h`, `size`)
- `now-playing.html` – Spotify strip with album art; `size=mini|compact|full`, `frame=subtle|loud`, `bgop`, `scale`, `pos`, `margin`, `x`/`y`, `show`, `hidepause`
- `panels/` – 640x160 Kick panels (sources in `panels/zdroj/`), `icons/`, `sounds/`, `botrix-assets/`
- `config.js` – all non-secret settings (Slovak comments); every setting can also be given as URL parameter (`page.key` or `key` in config.js, `?key=` in the URL; the URL wins)
- `relay/kick-relay.mjs` – serves the files on `http://127.0.0.1:8787`, Kick realtime → SSE `/events`, Spotify via AppleScript → `/now-playing.json`, `POST /bmc` (HMAC `x-signature-sha256`), `POST /kick` (Kick `channel.followed` webhook, RSA signature) + `/kick/login` OAuth 2.1 PKCE, `/test/<type>`. Requests coming through a tunnel may only reach `/bmc` and `/kick`.
- `tools/` – dev scripts (preview renders, sound/asset generators), `previews/` – screenshots

Fonts: Jersey 10 + VT323 + Barlow Condensed (SIL OFL, bundled in `assets/retro/fonts/`). Colours: ink `#120e1a`, yellow `#ffd23f`, gold `#c9a227`, cream `#fff0c0`.

URL parameter examples: `starting-soon.html?min=10`, `starting-soon.html?at=20:30`, `camera-frame.html?x=36&y=728&w=560&h=316&current=7&target=25`, `alerts.html?test=1&pos=tr`, `chat.html?test=1&fade=30&hide=nightbot`. OBS "Local file" sources cannot take parameters; use `config.js` or a URL source.
