# SESSIONI — obiettivi aperti (ricognizione Helicon/Muse)

Generato da: Amministratore LIA (ricognizione sessioni Muse/Helicon)
Progetto: /Users/apple/Desktop/LIA
Fonti lette: log sessione Muse in `~/.local/share/muse/sessions/` (solo `YYYY/MM/DD/SESSION_ID/session.jsonl`, ruolo `user`, ignorati prompt di sistema/tool). Non sono stati toccati `~/.claude`, `~/.codex`, Handy, Adobe, Council, Code Mode, server porta 5000.

---

## 1. Inventario sessioni lette (15)

Lette davvero, in ordine di data (più recente prima):

| # | Data | Sessione ID breve | Messaggi utente | Workspace |
|---|------|-------------------|-----------------|-----------|
| 1 | 2026-12-01 | `01a23335-cde4` | 1 | /Users/apple/Desktop/LIA |
| 2 | 2026-12-01 | `01a2328e-7e7f` | 23 | /Users/apple/Desktop/LIA |
| 3 | 2026-12-01 | `01a2327f-e831` | 4 | /Users/apple/Desktop/LIA |
| 4 | 2026-12-01 | `01a22f60-72f1` | 16 | /Users/apple/Desktop/LIA |
| 5 | 2026-12-01 | `01a22ec5-b29d` | 13 | /Users/apple/Desktop/LIA |
| 6 | 2026-11-27 | `01a21abb-e16c` | 6 | /Users/apple/Desktop/LIA |
| 7 | 2026-11-27 | `01a21aca-b6ec` | 1 | /Users/apple/Desktop/LIA |
| 8 | 2026-11-18 | `01a1eed1-5173` | 163 | /Users/apple/Desktop/LIA |
| 9 | 2026-11-17 | `01a1eaf8-9b6c` | 11 | /Users/apple/Desktop/LIA |
| 10 | 2026-11-16 | `01a1e57c-078e` | 16 | /Users/apple/Desktop/LIA |
| 11 | 2026-11-12 | `01a1cf88-e806` | 8 | /Users/apple/Desktop/CORA-Electron |
| 12 | 2026-11-12 | `01a1cf7c-7c0a` | 1 | /Users/apple/Desktop/CORA-Electron |
| 13 | 2026-11-12 | `01a1cf5e-f22f` | 2 | /Users/apple/Desktop/CORA-Electron |
| 14 | 2026-11-12 | `01a1cf3c-d9ef` | 1 | /Users/apple/Desktop/CORA |
| 15 | 2026-11-11 | `01a1cb8a-7abb` | 27 | /Users/apple/Desktop/CORA |

Nota: la sessione `2026-12-01 / 01a22f2b-1b39` (12/01) conteneva 0 messaggi utente ed è stata saltata. Totale sessioni lette davvero: **15**.

---

## 2. Esclusioni applicate

Per istruzione del proprietario sono stati esclusi (NON riportati come obiettivi aperti):

**Obiettivi già verificati come fatti:**
- ripristino Handy;
- rimozione Adobe lato utente;
- Council sequenziale 5 Nemotron;
- Code Mode registry completo.

**Temi già in corso:**
- Council misto 1 Zen + 4 Nemotron con skill.

**Doppioni tra sessioni:** unificati in un unico obiettivo citando tutte le fonti (vedi sezione 3).

---

## 3. Obiettivi aperti (numerati, in ordine di priorità consigliata)

L'esecuzione NON è partita: vanno avviati uno alla volta su decisione del proprietario.

### 1. Spazio su disco pieno e riorganizzazione file/desktop (BLOCCANTE)
- **Testo:** Liberare spazio su disco (pieno, causa gli stalli), spostare file e modelli su disco esterno OMEGA, valutare doppioni e file da fondere, rinominare cartelle, sistemare il desktop. Il disco esterno NTFS si è corrotto/sparito (servito `ntfsfix` e mount manuale).
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a22ec5` (12/01), `01a22f60` (12/01), `01a2327f` (12/01), `01a2328e` (12/01), `01a1cb8a` (11/11).
- **Perché aperto:** molte task si sono arenate per disco pieno; il disco esterno è instabile e non è stata fatta una riorganizzazione definitiva.
- **Dimensione:** grande.
- **Rischio:** alto (blocca ogni altra esecuzione).

### 2. Ingest automatico di `.handoffs/*.md` e recap sessioni in Chroma (questo task)
- **Testo:** Manca un meccanismo automatico di ingest (come Graphify) che porti in Chroma i documenti di `.handoffs/*.md` e i recap di sessione a fine task. Implementato minimo con `database_vault/ingest_handoffs.py` (collezione `vault_handoffs`, upsert, nessuna cancellazione) e registrato in `backend/auto_ingest.js` (`INGEST_SCRIPTS`) così parte dopo ogni task. Va verificato che resti attivo e che i recap a fine task vengano prodotti.
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a22f60` (12/01), `01a1e57c` (11/16).
- **Perché aperto:** aggiornare Chroma è ancora un comando manuale del proprietario, non automatico come Graphify.
- **Dimensione:** medio.
- **Rischio:** medio.

### 3. Frontend LIA pieno di bug / non risponde / grafica oscena
- **Testo:** Il frontend di LIA non risponde, ha campi mancanti/rotti (loop, search session, nuova sessione), grafica pessima. Richiesto restyling in loop con screenshot/registrazione schermo per verificare bug/errori e ricerca repo GitHub di design.
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a2328e` (12/01), `01a22ec5` (12/01), `01a22f60` (12/01).
- **Perché aperto:** esistono report FIX-FRONTEND ma il proprietario segnala ancora bug e frontend invariato; non risulta chiuso definitivamente.
- **Dimensione:** grande.
- **Rischio:** alto.

### 4. Instagram: scaricare post/salvati e indicizzarli
- **Testo:** Scaricare i post/salvati Instagram con instaloader (errore 401 Unauthorized / rate limit), metterli in una cartella "IA" sul telefono, NON sul disco esterno OMEGA, indicizzare tutto in `vault_instagram`/`vault_youtube`.
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a21abb` (11/27), `01a22f60` (12/01).
- **Perché aperto:** instaloader fallisce con 401, l'accesso non è consolidato, niente indicizzazione conclusa.
- **Dimensione:** medio.
- **Rischio:** medio (rischio ban Instagram se si fanno troppe richieste una alla volta).

### 5. App LIA desktop nativa (Electron) con icona su desktop
- **Testo:** L'utente non vede l'app LIA sul desktop né un'icona apribile; vuole un'app nativa Electron (non solo localhost/script).
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a22ec5` (12/01).
- **Perché aperto:** richiesta ripetuta, non risulta consegnata.
- **Dimensione:** medio.
- **Rischio:** medio.

### 6. Cancellare sessioni Helicon inutili
- **Testo:** Cancellare tutte le sessioni Helicon inutili (es. quelle "rispondi solo CIAO", create a centinaia con modelli non-contributor).
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a22ec5` (12/01), `01a1cb8a` (11/11).
- **Perché aperto:** richiesto più volte, non eseguito.
- **Dimensione:** medio.
- **Rischio:** basso. (Non eseguito da questo report per vincolo "non cancellare file".)

### 7. Compattazione sessioni Helicon
- **Testo:** La compattazione delle chat Helicon non funziona (errore disco / errore tecnico).
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a1e57c` (11/16), `01a1cb8a` (11/11).
- **Perché aperto:** ripetutamente segnalato, non risolto.
- **Dimensione:** piccolo.
- **Rischio:** basso.

### 8. LIA sul telefono / ponte telefono
- **Testo:** Far funzionare LIA dal telefono, collegato al PC, che possa modificare i file sul PC esattamente come da PC.
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a21abb` (11/27).
- **Perché aperto:** richiesto, non risulta attivo.
- **Dimensione:** medio.
- **Rischio:** medio.

### 9. Output sempre in italiano
- **Testo:** I modelli rispondono talvolta in inglese nonostante l'imposizione dell'italiano; impostare definitivamente la lingua italiana nelle risposte.
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a22f60` (12/01).
- **Perché aperto:** problema ricorrente, non fissato stabilmente.
- **Dimensione:** piccolo.
- **Rischio:** basso.

### 10. LangGraph / code mode / agent desktop configurati su LIA
- **Testo:** Configurare LangGraph e code mode/agent desktop di Vercel su LIA/CORA; ricerca GitHub non deve essere passaggio obbligato (solo quando utile).
- **Sessioni di provenienza:** `01a1eed1` (11/18), `01a1cf3c` (11/12).
- **Perché aperto:** configurazione non conclusa.
- **Dimensione:** piccolo.
- **Rischio:** basso.

### 11. Verifica Chroma DB / valut ricerca semantica
- **Testo:** Verificare che Chroma DB con embedding gemma restituisca informazioni sensate per task simili (valut), e costruire valut per le skill scaricate da GitHub.
- **Sessioni di provenienza:** `01a1eed1` (11/18).
- **Perché aperto:** richiesto verifiche, non risulta concluso.
- **Dimensione:** piccolo.
- **Rischio:** basso.

### 12. Cancellare file/processi CORA (non eseguito per vincolo)
- **Testo:** CORA è progetto fallito; cancellare i file legati a CORA e fermare i 4 processi backend CORA-Electron attivi dal 13/11.
- **Sessioni di provenienza:** `01a1eed1` (11/18).
- **Perché aperto:** richiesto, non eseguito da questo report (vincolo "non cancellare file" e "non toccare processi oltre lettura").
- **Dimensione:** piccolo.
- **Rischio:** basso.

---

## 4. Chroma — verifica e ingest automatico

**Verifica esistente:** prima di questo task non esisteva alcuna collezione Chroma per i documenti di `.handoffs/*.md` né per i recap di sessione. Le collezioni esistenti (`vault_eventi`, `lia_sessions`, `vault_grafo`, `vault_graphify`, ecc.) sono state lasciate intatte: nessuna cancellazione.

**Cosa mancava:** nessun meccanismo automatico di ingest di `.handoffs/*.md` e dei recap sessioni (come invece fa Graphify per il codice). `backend/auto_ingest.js` gestiva solo `sessions`, `grafo`, `graphify`, `skill_repo`.

**Implementato (minimo, questo task):**
- `database_vault/ingest_handoffs.py`: legge tutti i `.handoffs/*.md`, li embedda con `embeddinggemma-2:740m` (768d, Ollama locale, uguale alle altre collezioni vault) e li inserisce con upsert in una nuova collezione `vault_handoffs` (ID stabili, nessuna cancellazione di documenti/esistenti, nessuna rimozione di collezioni). Usa `chroma_lock` per evitare conflitti con i lettori di Stage 0.
- `backend/auto_ingest.js`: `ingest_handoffs.py` aggiunto a `INGEST_SCRIPTS` (dopo `graphify`), così l'ingest parte automaticamente dopo ogni task completato (debounce 5 min), esattamente come Graphify.

**Esecuzione di test:** l'ingest è stato eseguito realmente: collezione `vault_handoffs` creata con **150 documenti** (tutti i `.handoffs/*.md` presenti), nessuna cancellazione, report in `database_vault/ingest_handoffs_report.json`.

---

## 5. Dichiarazioni

- **Sessioni lette davvero:** 15 (elencate nella sezione 1). Sono state lette solo i file `session.jsonl` di ruolo `user`; ignorati prompt di sistema e record tool. Non letti `~/.claude`, `~/.codex`.
- **GitHub / MCP:** **non usato**. Nessuna chiamata a GitHub, nessun MCP esterno, nessun web. Lettura esclusivamente locale dei log Muse + scrittura locale del report e dell'ingest Chroma (Ollama e Chroma in locale). Rispetto dei divieti: niente riavvio/uccisione del server porta 5000, niente touch Handy/Adobe/Council/Code Mode, niente scrittura su disco oltre il report richiesto e l'implementazione dell'auto-ingest espressamente richiesta dal task.

---

## 6. Priorità consigliata (esecuzione uno alla volta)

1. Spazio su disco / riorganizzazione file e desktop (grande, alto) — sblocca tutto il resto.
2. Ingest automatico `.handoffs/*.md` in Chroma (medio, medio) — già implementato, va tenuto attivo.
3. Frontend LIA bug / restyling (grande, alto).
4. Instagram scaricamento salvati e indicizzazione (medio, medio).
5. App LIA desktop nativa Electron (medio, medio).
6. Cancellare sessioni Helicon inutili (medio, basso) — richiede rimozione file, da valutare col proprietario.
7. Compattazione sessioni Helicon (piccolo, basso).
8. LIA sul telefono / ponte telefono (medio, medio).
9. Output sempre in italiano (piccolo, basso).
10. LangGraph / code mode / agent desktop (piccolo, basso).
11. Verifica Chroma / valut (piccolo, basso).
12. Cancellare file/processi CORA (piccolo, basso) — non eseguito per vincolo.

---
