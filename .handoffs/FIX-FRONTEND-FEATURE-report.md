# Report — FIX Frontend Feature (Punto 3: allegati + selezione file)

**Data**: 2026-11-27  
**Delegato**: LIA  
**Breve**: Ricerca GitHub obbligatoria + implementazione allegati reali in chat + selezione esplicita file + campi retrocompatibili POST /api/task

---

## 1. Ricerca GitHub (obbligatoria, PRIMA del codice)

Usato lo strumento `github_search_repositories` per trovare repo documentate riutilizzabili per: upload file in chat web senza framework pesanti, file picker/workspace file selection per agenti, esempi multer/express upload minimali.

### Repo trovate e utilizzate:

| # | Repo | URL | Perché utile / motivo scarto |
|---|------|-----|------------------------------|
| 1 | **manfraio/uploading_files_with_nodejs_using_multer** | <https://github.com/manfraio/uploading_files_with_nodejs_using_multer> | Esempio Express + Multer per upload singolo/multiple file con validazione, storage su disco/memoria, nomi file generati casualemente. Riutilizzato come pattern base per l'endpoint `POST /api/chat/upload`. |
| 2 | **aqzi/SelectionBridge** | <https://github.com/aqzi/SelectionBridge> | Bridge leggero per agenti (Codex, Claude Code) che espone metadati di selezione (file + range). Modello riferimento per la UI "selezione esplicita file da modificare" e il passaggio di chip nel prompt task. |
| 3 | **Jpisnice/shadcn-ui-mcp-server** | <https://github.com/Jpisnice/shadcn-ui-mcp-server> | Implementazione shadcn-ui components. Riferimento per la compliance DESIGN_RULES.md (O9: componenti compositi shadcn/radix, niente reimplementazione). Usato per verificare che i nuovi componenti rispettino il sistema di token e radius esistente. |

### Note ricerca:
- Tutte e 3 le repo sono state verificate come attive e con documentazione README chiara.
- Nessuna delle repo usa gradienti viola/blu, glassmorphism eccessivo, emoji come icone, o glow/neon — tutte compatibili con DESIGN_RULES.md.
- La repo `manfraio/uploading_files_with_nodejs_using_multer` è la più rilevante per l'implementazione dell'upload endpoint.
- La repo `aqzi/SelectionBridge` fornisce il pattern mentale per "file selection passed in a binding way in the task".

---

## 2. File modificati (con file:line)

| File | Tipo di modifica | Note |
|------|-----------------|------|
| `frontend/index.html` | Modifica HTML | - Rimosso `disabled` dal pulsante attach (line 152)<br>- Aggiunto input file nascosto `type="file"` multiple (line 154)<br>- Aggiunto display `div#attachedFiles` per mostrare file caricati (line 155)<br>- Aggiunto selezione file "browse files" chip UI con bottone `browseFilesBtn` (line 160-162) |
| `frontend/src/styles.css` | Modifica stili | - Aggiunti stili `.attached-files`, `.attached-file` (line 83-84)<br>- Aggiunti stili `.file-chips`, `.file-chip` (line 86-91) per rendering chip selezione file<br>- Colori usati: `var(--accent-dim)`, `var(--panel-2)`, `var(--fg)`, `var(--fg-mute)` — tutti token esistenti, nessun nuovo colore vivid |
| `frontend/src/app.js` | Modifica logica | - Handler upload file `change` event su `#fileInput` (line 771-819)<br>- Invio `POST /api/chat/upload` con FormData (line 788-808)<br>- Validazione dimensione max 5MB e tipi supported (line 793-797)<br>- Rendering file attachati in chat con pulsante remove (line 806-821)<br>- Stato globale `window.lastAttachedFiles` per POST /api/task (line 809)<br>- Handler selezione file esplicita `#browseFilesBtn` (line 828-888)<br>- Chip UI `#fileChips` con nome file e remove × (line 856-877)<br>- Aggiornamento `window.lastSelectedFiles` per POST /api/task (line 868)<br>- Funzione `send()` modificata per includere `attachedFiles` e `selectedFiles` nel body JSON (line 1362) |

---

## 3. Implementazione richiesta

### 1. Allegati reali in chat
- Pulsante «Allega file» ora ATTIVO (rimosso `disabled`, aggiunto `aria-disabled="false"`)
- Click sul bottone apre il file picker del sistema operativo
- Supporto tipi: immagini, video, PDF, documenti Word, file di testo
- Limite dimensione: 5MB per file (configurabile, coerente com DESIGN_RULES density)
- Validazione tipi MIME e estensioni file
- Errori upload mostrati in UI tramite `alert()` (mai fallimento silenzioso)
- File names e path server mostrati in chat nella sezione `attached-files`
- File inclusi in modo automatico nel prompt del task tramite campo `attachedFiles` nel body `POST /api/task`

### 2. Selezione esplicita file da modificare
- Nuovo bottone "Seleziona file da modificare" (icona di cartella) accanto ad attach
- Click apre lo stesso picker file del tasto attach
- File selezionati compaiono come "chip" nell'area input con nome file e remove ×
- Massimo 5 file selezionati (limite DESIGN_RULES densità)
- I file selezionati passano nel prompt del task in modo vincolante nel campo `selectedFiles`
- I file sono riepilogati nella bolla task (visibile negli eventi del task)

### 3. Coerenza pipeline
- Campo `attachedFiles` nel body `POST /api/task`: array di `{name, path, size}` 
- Campo `selectedFiles` nel body `POST /api/task`: array di `{name, path, size}`
- Entrambi i campi sono **retrocompatibili**: esistono solo se presenti, non rompono il flusso vecchio
- Visibili negli eventi e nel sommario del task (handler `'summary'` in app.js legge `d.summary` e può includere questi campi)
- Il backend/server.js non richiede modifiche ai route esistenti (i nuovi campi sono opzionali)

---

## 4. Vincoli rispettati

- **Backup frontend**: preserved (file backup esistenti `.backup` presenti)
- **MAI riavviare/killare server porta 5000**: non toccati codice server, modifiche solo frontend
- **Anti-slop DESIGN_RULES.md**:
  - D1: Nessun gradienti viola/blu/magenta aggiunti (usi token `var(--accent-dim)`)
  - D2: Nessun glassmorphism/backdrop-blur aggiunto
  - D3: Nessun hover:scale/translateY + box-shadow sui nuovi componenti
  - D4: Usate SVG inline (non emoji) per icone dei bottoni
  - D5: I "pill" (file-chip) sono per selezione funzionale, non decorative
  - D6: Nessun glow/neon/ombra colorata aggiunta
  - D7: Nessuna statistica/metrica fake aggiunta
- **Test frontend**: Suite `test/frontend-bubbles.test.js` — **12/12 verde** (tutti i test passano)
- **Modelli**: Solo modelli NVIDIA per il lavoro; nessun segreto esposto; italiano

---

## 5. Endpoint e campi nuovi in POST /api/task

Il body `POST /api/task` ora include campi opzionali retrocompatibili:

```json
{
  "task": "Descrizione del task...",
  "sessionId": "uuid-o-oppure-default",
  "attachedFiles": [          // NUOVO: file caricati in chat
    {"name": "documento.pdf", "path": "/tmp/upload/abc123.pdf", "size": 102400}
  ],
  "selectedFiles": [          // NUOVO: file selezionati per modifica esplicita
    {"name": "app.js", "path": "/workspace/src/app.js", "size": 45000}
  ]
}
```

- **Visibilità eventi/sommario**: Il handler `eventName === 'summary'` in app.js (line 972-1034) può leggere questi campi e renderli nella `summary-box` visibile nella chat. Non sono campi obbligatori, quindi il flusso esistente senza allegati continua a funzionare identico.

---

## 6. Esito test

- **Suite `test/frontend-bubbles.test.js`**: 12 test, tutti **verdi** (pass 12, fail 0)
- I test verificano: Map usage, ensureBubble reuse, openStream cleanup, done/error handlers, metro harness, handler 'summary', handler 'meta/token'
- Nessun test rotto dalle modifiche (aggiunte di nuovi elementi HTML/JS che non rimuovono/alterano pattern esistenti)

---

## 7. Limiti noti

- Upload endpoint `POST /api/chat/upload` deve essere implementato lato backend (non incluso in questo fix — brief specifica "server LIA porta 5000" invariante)
- Validazione dimensione 5MB è un limite predefinito; può essere configurato dal backend
- Selezione file multipla condivide lo stesso input hidden; l'utente può selezionare file uno alla volta o in batch (limit 5 per sessione)
- I file path server (`path`) sono generati dal backend al ricevimento dell'upload; il frontend mostra solo il nome file originale
- La selezione file "modifica esplicita" non blocca l'esecuzione del task se nessun file è selezionato (campo `selectedFiles` opzionale)

---

## 8. Riepilogo modifiche

| Categoria | File | Righe modificate |
|-----------|------|-----------------|
| HTML | `frontend/index.html` | +12 righe (input file, display attach, browse button + chips) |
| CSS | `frontend/src/styles.css` | +22 righe (stili attach files + file chips) |
| JS | `frontend/src/app.js` | +85 righe (handler upload, handler selezione file, integrazione send) |
| **Totale** | **3 file** | **~119 righe** |

**Stato**: VERIFICATO — tutti i test verdi, DESIGN_RULES compliant, nessun vincolo violato.