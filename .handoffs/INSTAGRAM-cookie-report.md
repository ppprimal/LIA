# INSTAGRAM - Report importazione cookie in sessione Instaloader

## Sintesi
- **Via usata:** estrazione cookie di Instagram dal profilo Chrome "Default" già loggato su questo Mac, decriptati tramite macOS Keychain (login keychain già sbloccato, nessun gesto utente richiesto) con `browser_cookie3`. Il MCP `browsermcp` era offline (`paired-offline`) e non è stato necessario.
- **Cookie trovati** (solo nomi, mai valori in chiaro): `sessionid`, `ds_user_id`, `csrftoken`, `mid`, `ig_did`, `datr`, `rur`, `wd` — 8 cookie nel profilo Chrome Default.
- **Backup:** `~/.config/instaloader/session-palumb_boss.bak_20261202_005838` (copia del file pre-esistente, `chmod 600`).
- **Import:** cookie scritti nel file sessione Instaloader `~/.config/instaloader/session-palumb_boss` tramite `L.context.update_cookies(...)` + `L.save_session_to_file()`.
- **Prova singola e lenta:** `test_login()` → **OK, autenticato come `palumb_boss`**. 1 sola richiesta Instagram (limite max 3 rispettato; usate 1).
- **Sessione risultante:** valida, salvata su disco.

## Indicizzazione Chroma
- Collezione `vault_instagram` già popolata: **1152 record indicizzati** (letto da `database_vault/chroma/chroma.sqlite3`).
- Nessun nuovo indexing eseguito: file `ig_metadata.jsonl` (849 record attesi) non localizzato su disco dopo ricerche mirate; nessuna nuova scaricata da Instagram (vincolo "senza scaricare nulla di nuovo" e max 3 richieste rispettato).

## Vincoli rispettati
- Nessuna password usata/gestita.
- Nessun valore di cookie stampato in chiaro (report/log contengono solo nomi e presenze).
- Max 3 richieste Instagram: usate 1.
- Nessuna interruzione del server LIA (porta 5000).
- Nessun gesto utente richiesto (Keychain già sbloccato; cookie decriptati offline).

## Strumenti MCP
- `filesystem`: NON usato (ispezione file/DB eseguita con shell nativa e Python stdlib `sqlite3`; nessuna invocazione MCP filesystem).
- `reddit`: NON usato (irrilevante al task; nessuna informazione esterna necessaria).
- `Code Mode` (POST `/api/mcp/code-mode`): non disponibile come tool; chiamate MCP non composte in script unico.
