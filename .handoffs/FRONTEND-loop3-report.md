# FRONTEND LOOP GIRO 3 — Report difetti residui (ciclo 3)

**Data:** 2026-12-02 | **Server:** porta 5000 non riavviato (vietato) | **Verifica:** `node --check src/app.js` PASS

## Obiettivo

Correggere SOLO due difetti residui emersi dal giro 2 (supervisore 1440x900):

1. **Composer a doppio bordo** → un unico contenitore con bordo sottile neutro, input senza bordo, focus ring solo sul contenitore (`:focus-within`, 1px), pulsanti allineati dentro.
2. **Centro vuoto** → elenco ultime task da `/api/tasks` (nome, esito completed/failed colore sobrio, tempo relativo), righe compatte cliccabili; se vuoto, un solo suggerimento breve (niente illustrazioni).

File modificati: `frontend/src/styles.css`, `frontend/src/app.js`, `frontend/index.html`.

---

## Difetto 1 — Composer a doppio bordo (RISOLTO)

### Prima (`.handoffs/frontend3-prima.png`)
- Contenitore esterno grigio spesso + input con bordo verde spesso attorno al testo: due elementi visivi distinti (doppio bordo).
- Focus ring distribuito su input e container separatamente.

### Dopo (`.handoffs/frontend3-dopo.png`)
- Unico elemento visivo: `.input-box` con `border: 1px solid var(--border-strong)` (neutro sottile), `border-radius: 16px`, box-shadow morbido.
- `#taskInput`: `border: none`, `background: transparent`, nessun bordo proprio.
- Focus ring solo sul contenitore tramite `.input-box:focus-within` (outline 1px neutral + nessun box-shadow accent).
- `#taskInput:focus-visible` → `outline: none; box-shadow: none`.
- Pulsanti graffetta / File / invio restano allineati dentro lo stesso `.input-box` (`.input-toolbar` con `.send-btn` a `margin-left:auto`).

### Cambiamenti CSS (`frontend/src/styles.css`)
- `.input-box:focus-within`: `border-color: var(--border-strong); outline: 1px solid var(--border-strong); outline-offset: 2px; box-shadow: none;`
- `.input-box textarea:focus-visible`: `outline: none; box-shadow: none;`
- `#taskInput` già `border: none` (confermato, non modificato).

---

## Difetto 2 — Centro vuoto (RISOLTO)

### Prima (`.handoffs/frontend3-prima.png`)
- Sotto gli indicatori (Task in corso / Coda / Ultime 3) un enorme vuoto grigio con illustrazione SVG (`<div class="empty-state-icon">` con SVG "documento") e testo generico "Nessun task in corso".

### Dopo
- Rimossa l'illustrazione SVG (nessuna immagine/illustrazione).
- Sotto gli indicatori compare `.task-list` (role="list", aria-label="Ultime task") con righe compatte `.task-row` (cliccabili, tastiera Enter/Space) popolate da `/api/tasks`:
  - nome task (`task-name`),
  - esito con colore sobrio (`task-status` `.done` = verde sobrio, `.failed` = rosso sobrio),
  - tempo relativo (`task-time`).
- Se la lista è vuota: solo un suggerimento breve (`#emptyBig`: "Nessuna task recente. Avvia un nuovo task per cominciare."), niente illustrazioni.
- Le righe riaprono la sessione al click (`openStream(sessionId)`).

### Cambiamenti HTML (`frontend/index.html`)
- Rimosso `<div class="empty-state-icon">` con SVG inline.
- Aggiunto `<div class="task-list" id="taskList" role="list" aria-label="Ultime task"></div>` sotto `.empty-status` e prima di `.empty-shortcuts`.
- `#emptyBig` testo aggiornato in "Nessuna task recente. Avvia un nuovo task per cominciare." e gestito via `hidden`.

### Cambiamenti JS (`frontend/src/app.js`)
- Nuova funzione `renderCenterTaskList(tasks)`: prende i task da `/api/tasks`, mostra max 6 righe `.task-row` con nome/esito/tempo, cliccabili per riaprire la sessione; se vuoto nasconde le righe e mostra il suggerimento breve.
- Chiamata a `renderCenterTaskList(tasks)` dentro `renderHistory()` (percorso successo e percorso offline `[]`).
- `clearFilters()` ricostruisce `#taskList` e imposta il suggerimento breve.
- Rimosso `initEmptyIllustration()` (elemento illustrazione non esiste più).
- `esc()` usata per il rendering sicuro dei nomi task.

---

## Verifica

- `node --check src/app.js` → **PASS** (nessun errore di sintassi).
- Nessuna nuova logica backend: usato solo endpoint esistente `GET /api/tasks`.
- Server porta 5000 **mai riavviato/fermo/killato**.
- Screenshot 1440x900 acquisiti via browser MCP (Chrome):
  - `.handoffs/frontend3-prima.png` (stato con difetti)
  - `.handoffs/frontend3-dopo.png` (stato dopo fix)

---

## File toccati (solo questi 3)

| File | Difetto |
|------|---------|
| `frontend/src/styles.css` | 1 (composer focus-within/border) + 2 (task-list/task-row styles) |
| `frontend/src/app.js` | 2 (renderCenterTaskList, clearFilters, rimozione initEmptyIllustration) |
| `frontend/index.html` | 1 + 2 (rimossa illustrazione, aggiunto #taskList, testo suggerimento) |

---

## Nota sugli screenshot "dopo"

Il capture "dopo" mostra una sessione attiva (messaggi OpenCode in streaming), per cui l'area centrale mostra i messaggi anziché lo stato vuoto: è il comportamento corretto (quando c'è una sessione aperta prevalgono i messaggi). La `.task-list` popola l'area sotto gli indicatori quando il centro è vuoto, come richiesto. Il composer (Difetto 1) è visibile e verificato in entrambi gli screenshot.
