#!/bin/bash
# =====================================================================
#  start-tunnel.command - verejna https adresa pre Buy Me a Coffee tipy
#  Cloudflare Tunnel: https://tips.tomffee.com/bmc  ->  relay na tomto Macu (http://127.0.0.1:8787/bmc)
#  Von pusti IBA cesty /bmc (Buy Me a Coffee) a /kick (Kick follow webhook), vsetko ostatne vrati 404 - relay to este raz kontroluje sam.
#
#  Pouzitie:  dvojklik (relay musi bezat v druhom okne: start-relay.command)
#             Prvy raz sa otvori prehliadac -> prihlas sa do Cloudflare a vyber domenu tomffee.com.
#  Ina adresa:      TIPS_HOST=tips.wuffra.com ./start-tunnel.command
#  Rychla skuska:   ./start-tunnel.command quick   (docasna adresa *.trycloudflare.com, meni sa pri kazdom spusteni)
# =====================================================================
TIPS_HOST="${TIPS_HOST:-tips.tomffee.com}"
NAME="${TUNNEL_NAME:-kick-tips}"
PORT="${KICK_RELAY_PORT:-8787}"
DIR="$HOME/.cloudflared"
cd "$(dirname "$0")" || exit 1

pause() { echo; read -n1 -r -p "Stlac lubovolnu klavesu na zatvorenie..."; echo; }

CF="$(command -v cloudflared)"
for c in /opt/homebrew/bin/cloudflared /usr/local/bin/cloudflared; do [ -z "$CF" ] && [ -x "$c" ] && CF="$c"; done
if [ -z "$CF" ]; then
  echo "Chyba program cloudflared. V Termináli spusti:  brew install cloudflared"
  echo "(Ak nemas Homebrew: https://brew.sh)"; pause; exit 1
fi

if ! curl -s -o /dev/null "http://127.0.0.1:$PORT/status"; then
  echo "POZOR: relay na porte $PORT nebezi. Najprv spusti start-relay.command (tunel bez neho nic nedoruci)."
fi

if [ "$1" = "quick" ]; then
  echo "Docasny tunel. V riadku nizsie hladaj adresu https://....trycloudflare.com"
  echo "Do Buy Me a Coffee daj:  https://....trycloudflare.com/bmc   (po zatvoreni okna adresa prestane platit)"
  exec "$CF" tunnel --url "http://127.0.0.1:$PORT"
fi

mkdir -p "$DIR"
if [ ! -f "$DIR/cert.pem" ]; then
  echo "Prvy raz: otvori sa prehliadac. Prihlas sa do Cloudflare a klikni na domenu ${TIPS_HOST#*.}."
  "$CF" tunnel login || { echo "Prihlasenie zlyhalo."; pause; exit 1; }
fi

tunnel_id() { "$CF" tunnel list -n "$NAME" 2>/dev/null | awk -v n="$NAME" '$2==n {print $1; exit}'; }
ID="$(tunnel_id)"
if [ -z "$ID" ]; then
  echo "Vytvaram tunel $NAME ..."
  "$CF" tunnel create "$NAME" || { echo "Vytvorenie tunela zlyhalo."; pause; exit 1; }
  ID="$(tunnel_id)"
fi
if [ -z "$ID" ]; then echo "Neviem zistit ID tunela $NAME."; pause; exit 1; fi

if [ ! -f "$DIR/$NAME.dns-$TIPS_HOST" ]; then
  echo "Nastavujem DNS $TIPS_HOST -> tunel $NAME ..."
  if "$CF" tunnel route dns "$NAME" "$TIPS_HOST"; then touch "$DIR/$NAME.dns-$TIPS_HOST"; else echo "(DNS zaznam uz asi existuje - pokracujem)"; fi
fi

CFG="$DIR/$NAME.yml"
cat > "$CFG" <<YML
tunnel: $ID
credentials-file: $DIR/$ID.json
ingress:
  - hostname: $TIPS_HOST
    path: ^/(bmc|kick)$
    service: http://127.0.0.1:$PORT
  - service: http_status:404
YML

echo
echo "Tunel bezi:  https://$TIPS_HOST/bmc a https://$TIPS_HOST/kick   ->  http://127.0.0.1:$PORT"
echo "Skuska: otvor https://$TIPS_HOST/bmc v prehliadaci, ma napisat 'Buy Me a Coffee endpoint OK'."
echo "Okno nechaj otvorene pocas streamu (Ctrl+C = koniec)."
echo
exec "$CF" tunnel --config "$CFG" run "$NAME"
