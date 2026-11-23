
## Micro-correzioni applicate - 2026-11-23

### 1. ZEN_TIMEOUT_MS aumentato
- **File**: `backend/amministratore/amministratore.js:11`
- **Da**: `45000` (45 secondi)
- **A**: `120000` (120 secondi / 2 minuti)
- **Motivo**: Task complessi richiedono più tempo per la decisione Zen

### 2. Parsing eventi opencode JSON corretto
- **File**: `backend/amministratore/amministratore.js:306-352` (funzione `callZenNemotron`)
- **Problema**: Il codice cercava `modello_zen` al top level degli eventi, ma opencode `--format json` emette eventi `{type:"text", part:{text:"..."}}` dove il JSON decisionale sta DENTRO `part.text` come stringa (spesso con fence markdown ```json```)
- **Fix**: 
  - Per ogni riga, `JSON.parse` della riga
  - Se `parsed.type==="text"` e `parsed.part` e `parsed.part.text`, allora:
    - Rimuove eventuali fence markdown (```json``` e ```)
    - `JSON.parse` di `part.text`
    - Se ha `modello_zen` risolve con quello
  - Mantiene i fallback esistenti (ricerca regex globale, fallback deterministico)

### Verifica
```bash
node --check /Users/apple/Desktop/LIA/backend/amministratore/amministratore.js
```
✅ **Syntax OK** - nessun errore

### Note
- NON riavviato il server (come richiesto)
- Le modifiche sono retrocompatibili: i vecchi formati di output continuano a funzionare tramite i fallback
