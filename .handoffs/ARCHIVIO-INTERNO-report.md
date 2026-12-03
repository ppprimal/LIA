# ARCHIVIO-INTERNO — Report migrazione Chroma + Graphify (OMEGA -> disco interno)

**Data/ora:** 2026-12-02  
**Repo:** /Users/apple/Desktop/LIA  
**Server LIA (porta 5000):** NON fermato, NON riavviato, nessun kill/launchctl/pm2. Nessun processo ucciso.  
**Originali su OMEGA:** NON cancellati, restano come backup (intatti).

---

## METODO OBBLIGATO — backup online (6 passi)

### 1) Crea database_vault/chroma_interno/ vuota
`mkdir -p /Users/apple/Desktop/LIA/database_vault/chroma_interno` → creata e vuota.

### 2) Snapshot consistente del solo DB con API online di SQLite (`.backup`)
Comando:
`sqlite3 /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma/chroma.sqlite3 ".backup /Users/apple/Desktop/LIA/database_vault/chroma_interno/chroma.sqlite3"`

Esito: **OK (exit 0)**.  
`chroma.sqlite3` = 209.575.936 byte (identico all'originale OMEGA), copia consistente del DB attivo senza fermare lo scrittore.

### 3) Copia segmenti collezione (cartelle UUID) con rsync -a — DUE passaggi
Origine: `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma/`  
Destinazione: `/Users/apple/Desktop/LIA/database_vault/chroma_interno/`  
18 cartelle UUID copiate, 2 passaggi consecutivi, tutte OK (exit 0).  
Nota: cartella `afceb087-...corrotto-20261201.bak` (corrotta, già rimossa dal supervisore) NON copiata.  
Nessuna collezione cancellata.

### 4) Verifica sulla copia statica (chroma_interno) — PRIMA dello swap
| Query | Originale OMEGA (sola lettura) | Copia interna | Esito |
|---|---|---|---|
| `PRAGMA quick_check` | timeout (DB conteso) | **ok** | ✅ copia consistente |
| `COUNT(*) embedding_fulltext_search` | timeout | **52026** | — |
| `COUNT(*) collections` | 17 | **17** | ✅ uguale all'originale |
| `COUNT(*) embeddings` | — | **49357** | — |

quick_check = **ok** → autorizzato lo swap. Nessuno stop.

### 5) Swap symlink + path + grafo
- Vecchio symlink `database_vault/chroma` → rinominato `database_vault/chroma_symlink_bak` (punta ancora a OMEGA, preservato).
- Nuovo symlink `database_vault/chroma` → `chroma_interno` (cartella reale sul disco interno).
- Risoluzione: `database_vault/chroma` risolve su `chroma_interno` (interno). I path del codice (`database_vault/chroma`) leggono ora il disco interno senza modifiche al codice Chroma.
- `VAULT/grafo.json` copiato in `database_vault/vault_grafo/grafo.json` (8.289.383 byte).
- Riferimenti grafo aggiornati da OMEGA a interno:
  - `database_vault/ingest_grafo.py:11` `GRAFO` → `.../database_vault/vault_grafo/grafo.json`
  - `database_vault/test_domande.py:10` lettura grafo → `.../database_vault/vault_grafo/grafo.json`

Originali OMEGA intatti (chroma + grafo.json restano su OMEGA come backup).

### 6) Prova query Stage0/Chroma con tempi (dopo swap, su interno via symlink)
- `PersistentClient` + `list_collections`: **97 ms**
- `get_collection` + `count` su 4 collezioni (vault_eventi, vault_skill_repo, vault_obsidian_canonico, vault_grafo): **224 ms**
- Totale collezioni: **17**
- Righe campione: vault_eventi=12057, vault_skill_repo=455, vault_obsidian_canonico=65, vault_grafo=8162 (totale 20739)
- "Prima" (OMEGA): non misurabile — DB conteso, `PRAGMA quick_check` e `COUNT` andavano in timeout (documentato nel report precedente). La copia interna è invece pienamente leggibile.
- Nota: `query()` con embedding testuale richiede `onnxruntime` (non installato in questo ambiente); non è un limite del backup.

---

## STATO FINALE: COMPLETATO

Tutti i 6 passi eseguiti con successo. `database_vault/chroma` punta ora alla copia consistente interna (`chroma_interno`), verificata con `PRAGMA quick_check=ok` e conteggi identici all'originale (17 collezioni). Server porta 5000 mai toccato. Originali OMEGA intatti come backup.

**STATO DELLA TASK:** COMPLETATO. Nessuna modifica apportata agli originali su OMEGA, nessun server fermo, nessuna collezione cancellata.
