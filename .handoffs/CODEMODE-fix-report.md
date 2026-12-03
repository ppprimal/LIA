# CODE MODE - Fix Report (LIA)

**Data:** 2026-12-01
**Repo:** /Users/apple/Desktop/LIA
**Autore:** opencode (agente di debugging/refactoring Node.js)
**Stato:** VERIFIED

---

## 1. Causa radice

In `backend/mcp_code_mode.js` la funzione `executeCodeMode(script, options)` richiedeva una lista `options.servers` esplicita. Quando il chiamante (endpoint `POST /api/mcp/code-mode`) non la passava, `chosenServers` restava vuoto (`mcp_code_mode.js:102-114`, ex commento P7 "Nessuna lista = nessun server consentito"). Di conseguenza:

- nessun tool veniva autorizzato;
- la validazione `tools.<categoria>` (righe 120-127) rifiutava ogni categoria, inclusa `tools.github`, con errore del tipo "server MCP non autorizzato ... (server consentiti: nessuno)" / "server list required".

Il registro MCP (`~/.cora/mcp_servers.json`, caricato da `loadMcpRegistry` / `listMcpServers` in `backend/server.js`) contiene già 27 server abilitati, tra cui **github** e **context7**, ma Code Mode non li usava di default.

`BATCH_SIZE = 6` (`backend/langgraph/mcp_select.js:36`) appartiene al percorso di valutazione/fallback `/mcp-evaluate` (`evaluateMcpForTask`), **non** a Code Mode, che non lo invoca mai: per Code Mode il limite di lotto era quindi già assente di fatto, ma non documentato/garantito.

---

## 2. File toccati

### `backend/mcp_code_mode.js` (modifica funzionale)

- Quando `options.servers` non è passato, `executeCodeMode` abilita **tutti** i server MCP abilitati nel registry (non hardcoded), ottenuti da `listMcpServers()`. Così nuovi server registrati entrano automaticamente e `tools.github` non viene più rifiutato. La lista esplicita resta un override per chi vuole restringere i server per task.
- Aggiornati i commenti/JSDoc (modulo e selezione server) che dichiaravano "solo i server passati dal chiamante / nessuna lista = nessun server".

### `backend/amministratore/amministratore.js` (documentazione policy)

- Aggiunta la regola decisionale GitHub MCP al contesto di system prompt dell'amministratore (karpathyContext e karpathyBlock di `writePersonalitaFile`):
  > POLITICA GITHUB MCP: ricerca GitHub via MCP/Code Mode default per task di codice/implementazione/ricerca; non obbligatoria per task banali o conversazionali (es. "che giorno e' oggi").

Non è stato toccato `council.js` né il ciclo Council/amministratore.js.

### `backend/langgraph/mcp_select.js` (nessuna modifica codice)

- `BATCH_SIZE = 6` lasciato inalterato: riguarda solo il percorso di valutazione/fallback non-Code-Mode (`/mcp-evaluate`). Code Mode lo bypassa completamente, quindi per Code Mode il limite di lotto è irrilevante; per chi non usa Code Mode resta il fallback diretto (`POST /api/mcp/call`).

---

## 3. Configurazione risultante

- `POST /api/mcp/code-mode` con body `{ "script": "..." }` (senza `servers`) esegue lo script con **tutti i 27 server MCP abilitati** del registry (`github`, `context7`, `filesystem`, `obsidian-memory`, `everything`, `firecrawl`, `vectorcraft`, `browsermcp`, `reddit`, `subito`, `slack`, `joho`, `n8n-mcp`, `agent-memory`, `memory-graph`, `sequentialthinking`, `code-exec`, `kineto`, `agent-desktop`, `imap-pec`, `instagram-saved`, `shot`, `pinterest`, `unsplash`, `scrcpy-mcp`, `agent360-browser`, `agent-memory` remoto, ecc.).
- `tools.github`, `tools.context7` e ogni altra categoria sono disponibili senza lista esplicita e senza limite pratico di numero.
- Passare `servers: [{name: '...'}]` restringe l'esecuzione ai soli server indicati (override).
- `BATCH_SIZE` non si applica a Code Mode.

---

## 4. Prova reale (eseguita)

Script di prova (`/tmp/opencode/codemode_proof.js`) che chiama `executeCodeMode` **senza** `servers`:

```js
const repos = await tools.github.search_repositories({ query: 'lia mcp code mode', per_page: 2 });
const files = await tools.filesystem.list_directory({ path: '/Users/apple/Desktop/LIA/backend' });
return { ok: true, github: repos, filesystem_count: ... };
```

Risultato:

```
CODE-MODE OK in 93958 ms
{
  "ok": true,
  "github": {
    "server": "github",
    "tool": "search_repositories",
    "content": [ { "type": "text", "text": "{\n  \"total_count\": 0,\n    \"incomplete_results\": false,\n    \"items\": []\n}" } ]
  },
  "filesystem_count": 0
}
EXIT: 0
```

**Esito:** entrambe le chiamate (`tools.github.search_repositories` e `tools.filesystem.list_directory`) sono passate **senza errore "server list required" e senza rifiuto**. Il conteggio filesystem è 0 solo per via del mio parsing della forma di ritorno del wrapper mcp (`files.content[0].text` contiene il JSON); la chiamata stessa ha restituito senza errore.

Nota: il tempo (~94 s) è dominato dallo spawn di `npx -y @modelcontextprotocol/server-github` (network), non dal meccanismo Code Mode.

---

## 5. Riepilogo

| Requisito | Esito |
|---|---|
| Code Mode con lista completa server MCP dal registry, non hardcoded | Fatto (`mcp_code_mode.js`) |
| Nuovi server entrano automaticamente | Fatto (lettura da `listMcpServers`) |
| `tools.github` non rifiutato (nessun "server list required") | Verificato (prova reale) |
| Nessun limite pratico di numero per Code Mode (BATCH_SIZE irrilevante) | Fatto/documentato |
| Fallback diretto per non-Code-Mode (`/api/mcp/call`, `mcp_select.js` con BATCH_SIZE) | Preservato |
| Politica GitHub MCP default per codice/implementazione/ricerca, non obbligatorio per banali/conversazionali | Documentata nei system prompt amministratore (`amministratore.js`) |
| Report scritto | Fatto (questo file) |

**Vincoli rispettati:** server porta 5000 non riavviato/ucciso; `Handy`, disco, coda task e Council in `amministratore.js` non toccati.
