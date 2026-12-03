#!/usr/bin/env bash
# Avvia l'app desktop LIA (Electron) senza toccare il server backend sulla porta 5000.
# Il backend deve essere gia attivo (gestito da LaunchAgent / node backend/server.js).
# Elettronica: carica http://127.0.0.1:5000/ in una finestra nativa chiamata "LIA".
#
# Prerequisiti (richiede network, NON eseguito qui):
#   cd electron && npm install --save-dev electron
#
# Uso:
#   ./scripts/start-electron.sh
#
# Variabili d'ambiente opzionali:
#   LIA_ROOT        root del progetto LIA (default: cartella genitore di electron/)
#   LIA_PORT        porta del backend (default: 5000) - NON modificarla se il server e' gia in ascolto
#   LIA_SPAWN_BACKEND=1 per far spawnare il backend da Electron (default: 0, NON toccare il server esistente)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIA_ROOT="${LIA_ROOT:-"$(cd "$SCRIPT_DIR/.." && pwd)"}"
ELECTRON_DIR="$LIA_ROOT/electron"

echo "[LIA desktop] ROOT=$LIA_ROOT"
echo "[LIA desktop] ELECTRON_DIR=$ELECTRON_DIR"
echo "[LIA desktop] Backend URL=http://127.0.0.1:${LIA_PORT:-5000}/ (non viene avviato da qui)"

if [ ! -f "$ELECTRON_DIR/package.json" ]; then
  echo "ERRORE: $ELECTRON_DIR/package.json non trovato" >&2
  exit 1
fi

# Syntax check (non modifica nulla, non tocca il server 5000)
node --check "$ELECTRON_DIR/main.js" && node --check "$ELECTRON_DIR/preload.js"
echo "[LIA desktop] node --check OK"

export LIA_ROOT
export LIA_PORT="${LIA_PORT:-5000}"
export LIA_SPAWN_BACKEND="${LIA_SPAWN_BACKEND:-0}"

cd "$ELECTRON_DIR"
exec electron main.js
