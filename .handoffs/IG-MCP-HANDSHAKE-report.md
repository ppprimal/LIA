# IG-MCP Handshake Fix — Report

## Problema
Il server MCP `ig_keeper_mcp.py` rispondeva a `tools/list` ma non implementava `initialize`. Il backend (`listMcpTools` in `server.js`) invia prima `initialize`, riceve "Metodo non trovato" e interrompe: LIA vedeva zero tool per `instagram-saved`.

## Fix applicato
File: `/Users/apple/Desktop/LIA/tools/ig_keeper/ig_keeper_mcp.py`

Implementato handshake MCP corretto:
- `initialize` → risponde con `protocolVersion` (`2024-11-05`), `capabilities` (`tools: {}`) e `serverInfo` (`ig-keeper-mcp` v1.0.0)
- `notifications/initialized` → nessuna risposta (notification)
- `ping` → risponde con risultato vuoto
- `tools/list` → elenca i 3 tool (`ig_session_status`, `ig_download_saved`, `ig_push_phone`)
- `tools/call` → invoca le funzioni di `ig_keeper.py`

Nessun riavvio della porta 5000 (server LIA lasciato in esecuzione).

## Verifiche effettuate

1. Handshake diretto (stdio): `initialize` + `notifications/initialized` + `tools/list` → OK, 3 tool restituiti.
2. `GET /api/mcp/tools/instagram-saved` → elenca i 3 tool correttamente.
3. `POST /api/mcp/call` con `server=instagram-saved`, `tool=ig_session_status`, `args={}` → risponde con `valida=false`, `motivo="sessione non valida o scaduta"` (onesto, nessun login forzato).

## File prodotti
- `/tmp/ig-mcp-done.txt` — contenuto: `OK`
- `/Users/apple/Desktop/LIA/.handoffs/IG-MCP-HANDSHAKE-report.md` — questo report
