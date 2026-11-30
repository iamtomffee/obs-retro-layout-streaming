#!/bin/bash
# Dvojklik na tento subor spusti kick-relay (alerty + chat + Spotify). Okno nechaj otvorene pocas streamu.
# Funguje aj ked je subor v ceste s medzerami; sam si najde Node.js 22+ (aj z nvm).
cd "$(dirname "${BASH_SOURCE[0]:-$0}")" || exit 1

node_major() { "$1" -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0; }

NODE_BIN=""
# 1) nvm: najnovsia verzia 22+ v ~/.nvm/versions/node (radene od najnovsej)
NVM_DIR_USE="${NVM_DIR:-$HOME/.nvm}"
CANDS=""
for d in "$NVM_DIR_USE"/versions/node/v[2-9][0-9]*; do
  [ -x "$d/bin/node" ] || continue
  IFS=. read -r va vb vc <<< "${d##*/v}"
  CANDS="$CANDS$(printf '%05d%05d%05d' "${va:-0}" "${vb:-0}" "${vc:-0}") $d/bin/node"$'\n'
done
while IFS= read -r line; do
  [ -n "$line" ] || continue
  cand="${line#* }"
  if [ "$(node_major "$cand")" -ge 22 ]; then NODE_BIN="$cand"; break; fi
done <<< "$(printf '%s' "$CANDS" | sort -r)"
# 2) bezny node z PATH (Homebrew, nodejs.org instalator...), ak je 22+
if [ -z "$NODE_BIN" ]; then
  for c in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -n "$c" ] && [ -x "$c" ] && [ "$(node_major "$c")" -ge 22 ]; then NODE_BIN="$c"; break; fi
  done
fi

if [ -z "$NODE_BIN" ]; then
  echo ""
  if command -v node >/dev/null 2>&1; then echo "Mas Node.js $(node -v), potrebujes 22 alebo novsi."; else echo "Chyba Node.js (potrebujes 22 alebo novsi)."; fi
  echo "Ak mas nvm, napis:  nvm install 22   a spusti toto znova."
  echo "Inak stiahni LTS z https://nodejs.org (pkg instalator)."
  open "https://nodejs.org" 2>/dev/null
  read -n 1 -s -r -p "Stlac klavesu pre zatvorenie..."
  exit 1
fi

echo "Spustam kick-relay ($("$NODE_BIN" -v)) ... zavries Ctrl+C alebo zatvorenim okna."
"$NODE_BIN" kick-relay.mjs "$@"
echo ""
read -n 1 -s -r -p "Relay skoncil. Stlac klavesu pre zatvorenie..."
