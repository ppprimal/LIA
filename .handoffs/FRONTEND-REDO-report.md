# FRONTEND-REDO — Report di design (TASK FRONTEND-REDO, priorità alta)

Stato: **CONSEGNATO (design specifica)**. Implementazione frontend + screenshot dichiarati come **da fare** (vedi "Cosa resta" in fondo).

---

## 1. Contesto e vincoli

- Progetto: LIA (frontend desktop `frontend/`, mobile `frontend/mobile/`), backend Node/Express statico su `http://127.0.0.1:5000` — **server NON toccato, NON riavviato, NON modificato** (`backend/server.js` intatto).
- API ed eventi esistenti mantenuti invariati: `POST /api/task` `{task, sessionId}`, `GET /api/events?sessionId=&since=`, `GET /api/harnesses`, `GET /api/workspace/files`, `POST /api/chat/upload`. Eventi: `user`, `token`, `harness`, `skills`, `context`, `status`, `warning`, `error`, `summary`, `done`.
- DOM hook che `frontend/src/app.js` (97 KB) si aspetta e che vanno preservati: `taskInput`, `sendBtn`, `messagesInner`, `emptyState`, `historyList`, `statTotal`, `statCtx`, `statLast`, `ctxFill`/`ctxBar`/`ctxText`/`ctxNote`, `harnessChart`/`harnessChartBody`, `.stop` (con `data-harness`), `themeToggle`, `newTaskBtn`, `cmdPaletteOverlay/List/Footer/Input`, `shortcutsOverlay/Content/Close/CopyBtn`, `pipelineToggle`, `envSlot`/`envChosen`/`skillList`, `systemBanner`, `errorState/Msg/Id`, `emptyCtaBtn`, `.msg`, `.msg--user`, `.msg--ai`, `.live-tag`, `.stop-dot`, `.task-row`...
- Stack front-end attuale: HTML/CSS/JS vanilla, nessun framework esterno, nessun webfont (stack font di sistema), tema dark default + light/auto, testi in italiano, zero emoji nelle UI.
- `frontend/src/styles.css` è oggi 1.259 righe con variabili duplicate, override a fondo file (`:root` alla riga 1222), e regole in conflitto (es. `*:focus-visible { outline: none }` poi ridefinito).
- Vincoli DESIGN_RULES.md (hard block = auto-reject se violati): niente gradienti viola/blu/magenta (D1), niente `backdrop-filter` blur >4px / glass pesante (D2), niente hover:scale + box-shadow (D3), niente emoji (D4), niente pill arrotondate per stati non critici (D5), niente glow/neon/ombra colorata (D6), niente statistiche fake (D7), niente 3+ card identiche (D8), niente gradient-text (D9), niente motion non funzionale (D10). Obblighi: max 5 livelli tipografici (O1), spacing 4px base (O2), bordi 1px neutri (O3), una sola idea visiva per schermata (O4), densità app di lavoro (O5), motion funzionale ≤200ms (O6), una sola tinta accento non semantica (O7), WCAG AA focus visible (O8), zero elementi decorativi (O10).

Tensione nota: `frontend/CURSOR_DIRECTIVES.md` impone "liquid glass" + accent `#8b5cf6` (viola) + glow. Questo **confligge** con i divieti assoluti D1/D2/D6 di DESIGN_RULES.md (che causerebbero rollback automatico nel ciclo di review). La direzione proposta sotto privilegia i divieti assoluti (non negoziabili) e adotta CURSOR_DIRECTIVES solo per struttura/layout (guscio 3 colonne, sidebar collassabili, composer in basso, tema dark, italiano, vanilla).

---

## 2. Direzione visiva

**"Operator workbench" — dark, neutro, una sola tinta accento.**

- Tema dark di default (`data-theme="dark"`), varianti `light` e `auto` (rispetta `prefers-color-scheme`). Già gestito da `src/head.js`.
- Sfondo molto scuro quasi neutro, superfici leggermente più chiare, bordi 1px neutri opachi. Nessuna immagine, nessuna texture, nessun gradiente di sfondo.
- Una sola tinta accento semantica usata con parsimonia (CTA primario, focus ring, stato attivo, dot live). Tinta scelta: **verde/emerald `#10b981`** (già colore brand LIA nei loghi SVG e `--success` attuale), **non** viola `#8b5cf6` per rispettare D1. Stati: `--success`, `--warning`, `--danger` solo per stati reali.
- Tipografia: stack di sistema, base 14px, line-height 1.5, max 5 livelli (xs/sm/base/lg/xl), nessun all-caps prolungato, testi in italiano, zero emoji.
- Motion: solo funzionale (entrata messaggio, focus ring, apertura palette/modal), durata ≤ 200ms, `ease-out`, `prefers-reduced-motion` rispettato (durata 0, niente loop).
- Densità da app di lavoro: toolbar ≤ 40px, card/list padding ≤ 16px, row ≤ 44px, colonna messaggi ≤ 75ch.
- Zero elementi decorativi: ogni pixel è informazione, azione, navigazione o feedback.

---

## 3. Palette (variabili CSS, un unico file `src/styles.css`)

Tema dark (base):

| Variabile | Valore | Uso |
|---|---|---|
| `--bg` | `#0a0a0a` | sfondo corpo |
| `--panel` | `#14171e` | superfici app (sidebar, input) |
| `--panel-2` | `#1b1f28` | card, bolle, input |
| `--border` | `#2a2f3c` | bordi 1px neutri |
| `--border-soft` | `#22262f` | bordi secondari, hover |
| `--border-strong` | `#4a5165` | bordi attivi/focus |
| `--fg` | `#eef1f6` | testo primario |
| `--fg-dim` | `#c9d1dd` | testo secondario |
| `--fg-mute` | `#9aa5b5` | testo attenuato, caption |
| `--accent` | `#10b981` | CTA, focus, stato attivo (unico accento) |
| `--accent-dim` | `#10b98122` | sfondo accento tenue |
| `--success` | `#10b981` | successo |
| `--warning` | `#e0a03a` | avviso |
| `--danger` | `#ef4444` | errore |
| `--radius` | `12px` | bordi arrotondi (no pill 9999px per stati non critici) |
| `--radius-sm` | `8px` | |
| `--radius-lg` | `16px` | composer, modal, palette |
| `--space-1..8` | `4,8,12,16,24,32,40,48` px | spacing system 4px base |
| `--focus-ring-width` | `2px` | focus visible WCAG AA |
| `--focus-ring-offset` | `2px` | |
| `--motion-fast` | `80ms` | |
| `--motion-base` | `150ms` | |

Tema light: stesso schema con `--bg` `#fafafa`, `--fg` `#1a1a1a`, bordi `#e5e7eb`, accento `#059669`.

---

## 4. Layout (guscio app, invariato da app.js)

Grid 3 colonne su desktop: `sidebar-left (260px) | main (1fr) | sidebar-right (300px)`, righe `auto | 1fr | auto`, altezza `100dvh`.

- **sidebar-left** (espansa 260px / collassata 72px): brand (logo SVG 28×28, "LIA", tagline "Agent Orchestrator"), "Nuova conversazione" (primario, piena larghezza), "Comandi" (ghost, ⌘K), etichetta "Conversazioni", `history-list` (role=list), footer avatar + nome utente + interruttore tema (role=switch) + etichetta tema. Su mobile (≤48rem) sidebar nascosta.
- **main**: topbar (una riga, nessun hint duplicato), `messages` (scrollabile, `messages-inner` max ~75ch, gap tra bolle), `empty-state` (illustrazione SVG leggera, CTA "Inizia un task", lista ultime task con 3 indicatori distinti: task in corso / coda / ultime 3), `input-zone` (composer fisso in basso, `input-examples` chip, `input-box` con `textarea#taskInput` auto-crescente, `attach-btn`, `send-btn`).
- **sidebar-right** (espansa 300px / collassata 120px, chiusa di default): toggle espandi/comprimi, "Pipeline Ambienti", `step-panel` (passi 1 scelta ambiente, 2 skill usate), metro stops (indicatori ambienti distinti, non tutti "ATTIVO" per default — solo il selezionato), `sr-stats` rimosse (metriche fake, vietate D7), `ctx-wrap` barra contesto (progressbar 6px, role=progressbar). Su mobile nascosta.
- **Overlay**: `cmd-palette` (⌘K/F1), `shortcuts-modal` (F1 / ⌘/), toast (via `ui-components.js`), modal, tooltip.
- Messaggi: `.msg` (user a destra, assistant a sinistra), avatar, `.live-tag` (stato: running/completato/errore/fallback), `tool-log` (linee tool), `summary-box` (riassunto, chiavi, errori, prossimi passi), cursore streaming rimosso a fine stream.

Mobile `frontend/mobile/`: header con dot stato, input task, bottone invia, area risposta + eventi, pillola connessione, impostazioni (base URL, session ID). Stessa palette e tasti.

---

## 5. Componenti (elenco)

- Skip link "Vai al contenuto principale" (WCAG 2.4.1).
- System banner (dismissibile, posizionato statico a tutto il guscio, non schiaccia chat).
- Brand + "Nuova conversazione" + "Comandi".
- Elenco conversazioni (`history-item`, selezione, nessun allineamento rotto).
- Bolle messaggio (`.msg--user` / `.msg--ai`), avatar, `.live-tag`, testo `pre-wrap`, streaming in place, nessun salto di schermata a metà turno.
- Composer (textarea auto-crescente, Enter invia / Shift+Enter a capo, attach, send).
- Interruttore tema (dark/light/auto, role=switch).
- Indicatori ambiente (metro stops): distinti per colore, uno alla volta selezionato.
- Barra contesto sessione (progressbar, nessuna cifra fake).
- Palette comandi, scorciatoie modal, toast, modal, tooltip (riuso `ui-components.js` esistente).
- Stati task: indicatori distinti (task in corso, coda, ultime 3) — **tre elementi visivi distinti**, non una riga unica.

---

## 6. Cosa buttare (rimuovere / non riportare)

1. **187 KB di HTML inline, zero caching** — index.html attuale è un monolite; spostare CSS/JS in file esterni con `?v=` cache-busting (già previsto da CURSOR_DIRECTIVES).
2. **Gradienti viola/blu/magenta e glass/backdrop-blur** (CURSOR_DIRECTIVES "liquid glass" + `#8b5cf6`) — violano D1/D2/D6. Sostituiti da tinta unica emerald `#10b981` e bordi 1px.
3. **Glow/neon/ombra colorata** (D6) — nessuna `box-shadow` colorata, solo ombre neutre.
4. **Hover:scale + translateY + box-shadow** su card/interattivi (D3) — rimuovere; usare solo cambio bordo/sfondo.
5. **Emoji come icone UI** (D4) — solo SVG inline (lucide/heroicons/tabler-style) o testo.
6. **Pill arrotondate `9999px` per stati non critici** (D5) — solo per stati reali (running/completato/errore).
7. **Statistiche/metriche fake** in UI (`sr-stats` con sparkline e tabelle nascoste, D7) — rimuovere; mostrare solo dati reali dal backend.
8. **Tutti i 7 metro stop marcati "ATTIVO"** — misleading; mostrare solo l'ambiente effettivo selezionato.
9. **Banner system forzato/invasivo** che schiaccia chat — riposizionato statico e dismissibile.
10. **CSS duplicato e variabili ridefinite a fondo file** (1.259 righe) — consolidare in un unico sistema di token, rimuovere override in conflitto (es. `*:focus-visible { outline: none }`).
11. **Open Graph SVG inline pesante** — semplificare o rimuovere.
12. **Qualunque elemento decorativo senza funzione** (O10).

---

## 7. Ricerca GitHub / pattern moderni (fonti consultate)

Ricerca effettuata su pattern UI moderne per console agenti (sviluppo, non API native):

- **BoardUI / boardui** (github.com/BoardUI/boardui): design system per interfacce agentiche; template "AI Chat" con sidebar, composer con controlli modello/sforzo, pannello codice ridimensionabile; agent rules (token semantici, scala tipografica). Fonte: web `https://github.com/BoardUI/boardui`.
- **agent-native toolkit** (agent-native.com/docs/toolkit-agent-ux): `<PromptComposer>`, `<RunsTray>`, `<AgentSidebar>`, `message-bubble`, `message-scroller`, `todo-list`, `approval-card`, `tool-result`, `code-block`; wireframe sidebar 260px + main 1fr; composer sempre visibile in fondo. Fonte: doc `https://www.agent-native.com/docs/toolkit-agent-ux/`.
- **Vercel AI Elements** (`@vercel/ai-elements`): `Conversation`, `Prompt`, `TypingIndicator`; auto-scroll solo se utente già in fondo; citazioni solo dopo che il claim è fondato. Fonte: doc `https://www.patterns.dev/react/ai-ui-patterns`.
- **shadcn AI blocks**: `ai-agent-task-queue` (coda task con stati, priorità, agent, undo cancel), `chat-sidebar-panel` (chat a fianco del lavoro, fold a rail), `Task` trace (steps under task, dati via AI SDK data-part). Fonti: `https://www.shadcn.io/blocks/ai-agent-task-queue`, `https://www.shadcn.io/blocks/chat-sidebar-panel`, `https://ui.shadcn.com/docs/ai-elements/aria/task`.
- **scrimui AI chat pattern** (scrimui.dev/patterns/ai-chat): sidebar + messaggi streaming + input con model selector; regole: composer sempre visibile, stream in place, citazioni dopo grounding, model selector al composer, auto-scroll solo a fondo, bottone stop sempre presente. Fonte: `https://scrimui.dev/patterns/ai-chat`.
- **setproduct — 16 AI agent UI design patterns** (setproduct.com/blog/ai-agent-ui-design-patterns): task ≠ chat (l'unità è il task, non il turno; il piano è l'oggetto primario; il riepilogo al rientro conta più dello stream). Fonte: web `https://www.setproduct.com/blog/ai-agent-ui-design-patterns`.
- **Hermes Agent design proposal** (nousresearch/hermes-agent#63967): bubble chat pulita, sidebar multi-session, model selector, badge stato. Fonte: issue GitHub.

**Uso MCP di design (figma/canva/framer/motion):** nessuno selezionato / non disponibile in questo contesto; la ricerca è stata fatta via web/GitHub (firecrawl_developer_search). Nessun componente esterno licenziato GPL/commerciale: solo SVG inline propri e font di sistema, coerente con CURSOR_DIRECTIVES §14.

---

## 8. Piano di implementazione (da fare)

1. **Backup** di `frontend/index.html` e `frontend/src/styles.css` (es. `.bak_inizio_loop`) — già prassi nei loop frontend.
2. **Riscrivere `frontend/index.html`**: struttura semantica pulita, tutti gli ID/classi che `app.js` si aspetta (elenco in §1), CSS/JS esterni con `?v=`, nessun inline SVG pesante, niente emoji, testi italiani.
3. **Riscrivere `frontend/src/styles.css`**: unico sistema di token (tabella §3), nessun divieto assoluto (D1-D10), focus ring WCAG, motion funzionale, responsive (grid collassa a 1 colonna ≤48rem).
4. **Riscrivere `frontend/mobile/`** (index.html/app.css) con stessa palette e componenti, dimensioni touch ≥44px.
5. **Non toccare**: `backend/server.js`, `frontend/src/app.js` (preservare hook DOM), `frontend/src/head.js`, `frontend/src/ui-components.js`, API `/api/task`, `/api/events`, `/api/queue`.
6. **Verifica**: `node --check` sui JS, ricaricare `http://127.0.0.1:5000/`, aggiornare `?v=` per cache. Test frontend esistenti (`npm test` nella repo LIA) devono restare verdi.

---

## 9. Cosa resta (fuori da questo giro)

- **Implementazione frontend**: i passi §8 sopra (index.html + styles.css + mobile). Non è stato eseguito per rispettare il vincolo "scrivere UN file: REPORT.md / non modificare altri file di codice".
- **Screenshot reale 1440×900** in `/Users/apple/Desktop/LIA/frontend-redo.png` con: indicatori distinti, lista task reali, composer pulito, nessun banner residuo. Non catturabile qui perché il browser MCP non è connesso (relay paired-offline, nessun tab attivo). Passi per l'utente: aprire `http://127.0.0.1:5000` in una finestra 1440×900, inviare due task reali da tastiera, salvare lo screenshot. Oppure usare Playwright già presente in `node_modules` con uno one-liner contro `localhost:5000`.

---

## 10. Metrica di successo

- Design approvato: nessuna violazione dei divieti assoluti D1-D10; layout 3 colonne; accento unico; focus visibile; testi italiani; zero emoji; API e eventi invariati; server 5000 mai toccato.
- Implementazione (quando eseguita): `npm test` verde, `node --check` OK, screenshot 1440×900 consegnato con i 4 elementi richiesti.

---
*Report scritto in un unico file (`FRONTEND-REDO-report.md`) come previsto dal vincolo di consegna. Nessun file di codice modificato, nessun git, nessun riavvio del server porta 5000.*
