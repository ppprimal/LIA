# Report: Precedenti Instagram nelle Memorie LIA/CORA

**Data ricerca:** 2026-11-20  
**Scope:** Solo ricerca memoria (nessun login, download, estrazione cookie)  
**Vault interrogati:** `vault_eventi` (ChromaDB `database_vault/chroma`), `lia_sessions` (ChromaDB `database_sessions/chroma`), file locali LIA

---

## Sintesi Esecutiva

| Metodo trovato | Esito | Prerequisito utente |
|---|---|---|
| **Instaloader / instagrapi / gallery-dl** | ❌ **Bloccato da autenticazione** | **Sì: login/cookie sessione Instagram obbligatori** |
| **yt-dlp con cookies browser** | ⚠️ Solo YouTube (Watch Later), non Instagram | N/A per Instagram |
| **Meta "Scarica le tue informazioni" (export ZIP/JSON)** | ✅ Unico metodo ufficiale senza login automatizzato | **Sì: export manuale da app Instagram** |
| **Notion sync (catalogazione post già salvati)** | ✅ Completato 850 record | Richiede token Notion + DB ID |

**Conclusione:** Nessun metodo di download automatico "salvati Instagram" ha funzionato senza credenziali/cookie utente. L'unico percorso praticabile è l'export manuale Meta → indicizzazione locale.

---

## Dettaglio Hit Rilevanti (vault_eventi + lia_sessions)

### 1. Ricerca MCP/API per accesso salvati (ses_ed3ea07e1ffeYC91IVs6xQzU8I)
- **Data:** 2026-11-18T16:48:35
- **Esito:** ✅ Successo (ricerca only)
- **Risultato chiave:** *"Instagram richiede instagrapi/Instaloader/gallery-dl con session cookies per saved privati, no API ufficiale"*
- **Fonti:** 10 fonti verificate (GitHub, docs ufficiali, issue tracker)
- **Tool usati:** web search, GitHub API

### 2. Tentativo download media Instagram su HDD (ses_e638d499fffeN638lvrxFTz5ZK)
- **Data:** 2026-11-18T17:04:18
- **Esito:** ⚠️ **Parziale** (script creato, auth fallita)
- **Script:** `download_media.py` (creato, non più presente in locale)
- **Metodo:** Python + instaloader/instagrapi
- **Errore:** `Instagram auth blocked: feedback_required` — 5 auth failures su 5 URL test
- **Stato:** `FAILED` in `.joho_blackboard.md`
- **Path output attesi:** `instagram/media/`, `state/media_done.txt`, `state/media_failed.txt`, `INDEX.md`
- **Verifica locale:** Path **non esistono** su `/Volumes/Iomega_HDD/joho_free_loop/` (HDD non montato) né su OMEGA

### 3. Sessioni multiple download media (ses_e638f022, ses_e63904b6, ses_e6391045, ses_e63aa50e, ses_e63abb11, ses_e63ac9b6)
- **Periodo:** 2026-11-18 17:03-17:04
- **Esito:** ❌ **Tutte fallite/parziali**
- **Cause ricorrenti:**
  - Credenziali non caricate (`.env` non letto)
  - Path assoluti su HDD non accessibili (`/Volumes/Iomega_HDD/...`)
  - Tool error su `read` file input (`media_urls.txt`, `catalog.jsonl`)
  - Nessun download avviato

### 4. Export Notion "Post Instagram" su HDD (ses_e6dacd9f4ffeO82odPOfpTDn2v)
- **Data:** 2026-11-18T17:01:52
- **Esito:** ✅ **Successo** (solo catalogazione metadati, non download media)
- **Risultato:** 850 record estratti in 9 pagine API, 0 falliti
- **File generati:** `catalog.jsonl`, `INDEX.md`, `media_urls.txt`, cursor finale
- **Path HDD:** `/Volumes/Iomega_HDD/joho_free_loop/` (non verificabile ora)

### 5. Agent-reach per Instagram (da memoria vault_eventi)
- **Riferimento:** `file:2026-11-18-0320-muse-orchestrator-lia-tranche-ollama-spark-harness-albero-archivio-auto-potenziamento.md`
- **Nota:** *"Instagram salvati: login agent-reach aperto, attende utente+username, sola lettura, mai credenziali all'agente"*
- **Implicazione:** Agent-reach può leggere contenuti **pubblici** o con login utente interattivo, ma non automatizzato

---

## Verifica Percorsi Output Locali (ls only)

| Percorso citato | Esiste? | Note |
|---|---|---|
| `/Volumes/Iomega_HDD/joho_free_loop/` | ❌ No | HDD non montato |
| `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` | ❌ No | Creato come percorso consigliato in `instagram-blocker.md`, mai popolato |
| `~/Downloads` / `~/Documents` / `~/Desktop` | ❌ No file Instagram | Già verificato in `instagram-blocker.md` |
| `download_media.py` (locale LIA) | ❌ No | Script creato in sessione HDD, non persistito in LIA |

---

## Metodi Documentati + Prerequisiti

### A. Instaloader / instagrapi / gallery-dl (CLI Python)
```bash
# Instaloader (richiede login interattivo o session file)
instaloader --login=UTENTE --session-file=session.json ":saved"

# instagrapi (richiede username/password + 2FA)
python -c "from instagrapi import Client; cl=Client(); cl.login('user','pass'); cl.save_settings('session.json')"

# gallery-dl (usa cookies browser)
gallery-dl --cookies-from-browser chrome "https://www.instagram.com/saved/"
```
**Prerequisito:** **Credenziali utente + session cookies validi** (Instagram blocca senza login, `feedback_required`)

### B. Meta "Scarica le tue informazioni" (Ufficiale, no API)
1. App Instagram → Centro gestione account → Scarica le tue informazioni
2. Seleziona: **Salvati** (post, reel, video)
3. Formato: JSON (consigliato) o HTML
4. Attendi email → Scarica ZIP → Estrai in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`

**Prerequisito:** **Azione manuale utente** (nessuna automazione possibile)

### C. yt-dlp (Solo YouTube Watch Later, non Instagram)
```bash
yt-dlp --cookies-from-browser chrome "https://www.youtube.com/playlist?list=WL"
```
**Nota:** Non funziona per Instagram saved posts/reels.

---

## Blocker Confermati

1. **Nessuna API ufficiale Instagram per "Salvati"** — by design (privacy)
2. **Tutti i tool CLI richiedono session cookies validi** — scadono, richiedono re-login
3. **Instagram blocca richieste automatizzate** — `feedback_required` / spam detection
4. **Nessun file export locale presente** — l'utente non ha mai eseguito l'export Meta
5. **HDD di riferimento (Iomega_HDD) non montato** — path storici non accessibili

---

## Raccomandazione Operativa

**Percorso unifico:** L'utente deve eseguire **una volta** l'export manuale Meta → salvare su `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` → LIA indicizza in `vault_instagram` (embedding `embeddinggemma-2:740m`).

**Non tentare:** Download automatico via instaloader/yt-dlp/instagrapi senza cookie freschi → fallisce al 100%.

---

## Fonti Memoria (per audit)

| Vault | Collection | Embedding IDs chiave |
|---|---|---|
| `database_vault/chroma` | `vault_eventi` | `claude-helicon:01a1cfab-f9e2-7160-b784-9f45b89c9b88`, `file:2026-11-06-1549-muse-orchestrator-installazione-notion-instagram-su-cora-handoff-obbligatorio.md` |
| `database_sessions/chroma` | `lia_sessions` | `ses_ed3ea07e1ffeYC91IVs6xQzU8I` (ricerca), `ses_e638d499fffeN638lvrxFTz5ZK` (download fallito), `ses_e6dacd9f4ffeO82odPOfpTDn2v` (export Notion OK) |

---

**Stato finale:** Metodo download automatico **non trovato funzionante**. Prerequisito utente **obbligatorio**: export manuale Meta.