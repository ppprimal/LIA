# CURSOR_DIRECTIVES — Design System LIA Frontend

Questo documento definisce tutte le direttive di design del frontend LIA, ispirato a Cursor (liquid glass, glassmorphism, effetti luce, 3D leggero, motion fluido, tema dark di default). È la riferimento univoco per ogni modifica all'interfaccia.

File di riferimento:
- frontend/index.html — struttura HTML semantica
- frontend/src/styles.css — variabili CSS, componenti, animazioni
- frontend/src/app.js — logica chat, polling /api/events, POST /api/task
- frontend/src/ui-components.js — toast, modal, tooltip, copia appunti
- frontend/src/head.js — tema, stato sidebar/pipeline, localStorage

---

## 1. Principi generali

- Tema dark di default (`data-theme="dark"`). Supporta `light` e `auto` (rispetta `prefers-color-scheme`).
- Nessun emoji nei testi UI, nei messaggi di sistema o nelle etichette.
- Lingua italiana ovunque.
- Nessun framework esterno: solo HTML/CSS/JS vanilla.
- Nessun webfont esterno: stack di font di sistema (`-apple-system`, `Segoe UI`, `Roboto`, ecc.).
- Licenze componenti esterni: solo MIT, Apache 2.0, BSD, ISC, Unlicense. Scartare GPL e licenze commerciali.
- Tutto il frontend è servito statico da Node/Express sulla porta 5000. Il server NON va modificato, né riavviato, né ucciso.
- Cache aggressiva del browser/Electron: ogni riferimento a file statici in index.html deve usare il parametro `?v=<versione>` (es. `src/styles.css?v=20261130`).
- Rispetta `prefers-reduced-motion`: disattivare animazioni e transizioni quando attivo.

---

## 2. Colori (variabili CSS)

Tutte le variabili sono definite in `src/styles.css` sotto `html[data-theme='dark']` e `html[data-theme='light']`.

| Variabile | Dark | Light | Uso |
|---|---|---|---|
| `--bg` | `#0a0a0a` | `#fafafa` | Sfondo corpo |
| `--surface` | `rgba(17,17,17,0.55)` | `rgba(255,255,255,0.7)` | Superfici glass |
| `--surface-elevated` | `rgba(24,24,24,0.72)` | `rgba(245,245,245,0.85)` | Carte e bolle |
| `--surface-hover` | `rgba(38,38,38,0.8)` | `rgba(230,230,230,0.9)` | Stati hover |
| `--border` | `rgba(255,255,255,0.07)` | `rgba(0,0,0,0.08)` | Bordi glass |
| `--border-hover` | `rgba(255,255,255,0.16)` | `rgba(0,0,0,0.16)` | Bordi hover |
| `--border-active` | `rgba(139,92,246,0.45)` | `rgba(139,92,246,0.55)` | Bordi attivi/focus |
| `--fg` | `#eaeaea` | `#1a1a1a` | Testo primario |
| `--fg-dim` | `#8a8a8a` | `#5a5a5a` | Testo secondario |
| `--fg-muted` | `#5a5a5a` | `#8a8a8a` | Testo attenuato |
| `--accent` | `#8b5cf6` | `#7c3aed` | Colore principale (violet) |
| `--accent-hover` | `#a78bfa` | `#8b5cf6` | Accento hover |
| `--accent-glow` | `rgba(139,92,246,0.35)` | `rgba(139,92,246,0.25)` | Bagliore accento |
| `--accent-surface` | `rgba(139,92,246,0.12)` | `rgba(139,92,246,0.10)` | Sfondo accento tenue |
| `--danger` | `#ef4444` | `#dc2626` | Errori |
| `--danger-glow` | `rgba(239,68,68,0.25)` | `rgba(220,38,38,0.18)` | Bagliore errore |
| `--success` | `#10b981` | `#059669` | Successo |
| `--success-glow` | `rgba(16,185,129,0.25)` | `rgba(5,150,105,0.18)` | Bagliore successo |

Regola: non inserire colori hardcoded fuori dalle variabili. Ogni colore deve riferirsi a una variabile CSS.

---

## 3. Tipografia

- Font stack: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.
- Dimensione base html: `14px`.
- Line-height base: `1.5`.
- Pesi: `400` normale, `600` semigrassetto, `700` grassetto, `800` extra-grassetto (solo numeri passo).
- Niente all-caps prolungati; usare `text-transform: uppercase` solo su etichette piccole con `letter-spacing: 0.08em` e dimensione `10-11px`.
- Nessun emoji nei contenuti testuali.

---

## 4. Spaziatura e griglia

- Layout app: grid 3 colonne `260px 1fr 300px`, righe `auto 1fr auto`, altezza `100vh`.
- Sidebar sinistra: `260px` (espansa), `72px` (collassata).
- Sidebar destra (pipeline): `300px` (espansa), `72px` (collassata).
- Spazi componenti: padding sezione `20px 18px`, gap interno `10-16px`, margine tra blocchi `12-24px`.
- Composer altezza fissa `128px`, border-radius `var(--radius-lg)` (`20px`).
- Max-width bolle messaggio: `700px` su desktop, `calc(100vw - 160px)` mobile, `calc(100vw - 120px)` sotto i 560px.

---

## 5. Radius e bordi

- `--radius`: `14px` (pulsanti, bolle, input).
- `--radius-lg`: `20px` (composer, modal, palette comandi).
- Avatar e badge circolari: `999px` o diametro fisso.
- Bordi: `1px solid var(--border)` per superfici glass; `var(--border-hover)` hover; `var(--border-active)` focus/attivo.
- Niente bordi neri hardcoded.

---

## 6. Ombre e profondità (3D leggero)

- `--shadow`: `0 20px 50px -10px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04)` (dark).
- `--shadow-glow`: `0 0 40px rgba(139,92,246,0.18)` (baglio accento).
- Ogni elemento elevato (sidebar, composer, modal, palette, bolle) deve usare `box-shadow: var(--shadow)`; gli elementi attivi/selezionati aggiungono `var(--shadow-glow)`.
- Effetto 3D hover: `transform: translate3d(0,-1px,0)` su hover, `scale(0.98)` su active, `transform: translate3d(0,0,0)` base per attivare la GPU.
- Sfondo corpo con gradienti radiali sovrapposti (variabile `--bg-gradient`) per profondità ambiente, senza immagini.

---

## 7. Liquid glass e glassmorphism

- Classe `.glass`: `background: var(--surface)`, `backdrop-filter: blur(24px) saturate(160%)`, `-webkit-backdrop-filter: blur(24px) saturate(160%)`, `border: 1px solid var(--border)`, `box-shadow: var(--shadow)`.
- Classe `.glass-elevated`: `background: var(--surface-elevated)`, bordo `var(--border-hover)`, ombra con glow.
- Applicare glass a: sidebar, composer, bolle messaggio, modal, palette comandi, toast, pillole ambiente.
- Trasparenza: mai usare opacità piena `1` su contenitori principali; usare sempre `rgba` con alpha `< 1`.

---

## 8. Effetti luce

- Gradienti radiali sul corpo (`body::before`, z-index -1) per luce ambientale viola/blu.
- `--accent-glow` usato in `box-shadow` su pulsanti primari, pillole attive, cursore di streaming.
- Cursore di streaming `.stream-cursor`: blocco colorato accento con animazione `blink` e `box-shadow` glow.
- Nessuna immagine di luce esterna; tutto generato via CSS (gradienti, ombre, blur).

---

## 9. Motion e transizioni

- `--ease`: `cubic-bezier(0.23, 1, 0.32, 1)` (snappy, ispirato Cursor).
- `--ease-out`: `cubic-bezier(0.4, 0, 0.2, 1)`.
- `--transition-fast`: `80ms var(--ease)`.
- `--transition-base`: `150ms var(--ease)`.
- `--transition-slow`: `200ms var(--ease-out)`.
- Applicare transizioni su: `border-color`, `background`, `box-shadow`, `transform`, `opacity`, `width` (barra contesto).
- Animazioni chiave: `msgFade` (entrata messaggio), `paletteIn` (apertura palette), `toastIn` (entrata toast), `blink` (cursore streaming).
- Durata massima di un'animazione: 200ms.
- Rispetta `prefers-reduced-motion`: durata `0.01ms`, `animation-iteration-count: 1`, cursore streaming senza animazione.

---

## 10. Componenti

### Pulsanti (`.btn`)
- Altezza `38px`, padding `0 14px`, radius `10px`, bordo `1px solid var(--border)`, background `var(--surface)`, testo `var(--fg)`, peso `600`, dimensione `13px`.
- Varianti: `.btn-primary` (background accento, colore bianco, glow accento), `.btn-ghost` (trasparente, testo dim), `.btn-small` (altezza `30px`, padding `0 10px`, testo `12px`).
- Stati: hover alza leggermente (`translate3d(0,-1px,0)`) e cambia bordo/sfondo; active scala `0.98` o `0.96` (`.btn-squish`).
- Transizione `var(--transition-fast)` su tutte le proprietà.

### Bolle messaggio (`.msg`)
- Layout flex con avatar a sinistra (`30px`, radius `10px`) e contenuto a destra.
- `.msg-body`: background `var(--surface-elevated)`, bordo `1px`, radius `var(--radius)`, padding `12px 16px`, `white-space: pre-wrap`, `word-break: break-word`, ombra.
- `.msg-user .msg-body`: bordo `var(--border-active)`, background `var(--accent-surface)`, glow accento.
- `.msg-assistant .msg-body`: bordo standard.
- `.msg-meta`: testo `11px`, colore `var(--fg-dim)`, margine sopra `6px`.
- Animazione entrata `msgFade` (`var(--transition-base)`).
- Streaming: `.stream-cursor` blocco accento lampeggiante alla fine del testo; rimosso a fine stream.

### Composer
- Altezza `128px`, bordo sopra `1px`, glass elevato, z-index `50`.
- `textarea#taskInput`: flex `1`, altezza min `38px`, max `160px`, resize automatico su input, placeholder colore `var(--fg-dim)`.
- Invio: `Enter` invia, `Shift+Enter` va a capo.
- Pulsanti: allega (ghost), invia (primario).
- Allegati: riga `.attach-row` con chip rimovibili (nome + dimensione KB).

### Sidebar sinistra
- Brand (logo SVG 28x28, nome LIA, sottotitolo "Agent Orchestrator").
- Pulsante "Nuova conversazione" (primario, larghezza piena).
- Pulsante "Comandi" (ghost, apre palette ⌘K).
- Elenco conversazioni (`.history-list`, etichetta "Conversazioni").
- Footer: avatar profilo, nome utente, pulsante tema (cicla dark/light/auto), etichetta tema.

### Sidebar destra (Pipeline)
- Toggle espandi/comprimi.
- Intestazione "Pipeline Ambienti".
- Passaggi: scelta ambiente (n. 1), skill utilizzate (n. 2) con pillola ambiente e elenco skill.
- Statistiche: Task, Contesto, Ultimo ambiente (valore grande + etichetta piccola maiuscola).
- Barra contesto sessione: progress bar `6px`, gradiente accento→successo, percentuale in testo.

### Toast (`.lia-toast`)
- Posizione fissa in basso a destra, z-index `1100`.
- Glass elevato, radius `10px`, padding `10px 14px`, testo `13px` peso `600`.
- Varianti: `success` (verde), `error` (rosso), `info` (accento).
- Auto-rimozione dopo durata (default `3000ms`), pulsante chiudi.

### Modal (`.lia-modal`)
- Overlay sfocato, z-index `1050`.
- Contenitore glass elevato, radius `var(--radius-lg)`, padding `28px`, max-width `440px`, max-height `85vh` con scroll.
- Titolo `18px` grassetto, corpo `14px` dim, azioni allineate a destra.

### Tooltip (`.lia-tooltip`)
- Delegazione su attributo `data-tooltip`.
- Posizionato sopra l'elemento, fisso, z-index `1200`, testo `11px`, bianco su sfondo scuro, radius `6px`.
- Apparizione con `opacity` e `transform` (`var(--transition-fast)`).

### Palette comandi (`.cmd-palette`)
- Attivazione `⌘K` o `F1`.
- Overlay sfocato, z-index `1000`, contenitore centrale `460px` max `90vw`.
- Input ricerca, elenco comandi filtrati, footer con conteggio.
- `Esc` chiude, `Enter` esegue il primo risultato.

---

## 11. Responsive

- Fino a 900px: sidebar a `72px`, etichette testo nascoste, icone centrate, composer padding ridotto, messaggi max-width adattato.
- Fino a 560px: sidebar destra nascosta, sidebar sinistra `64px`, messaggi max-width `calc(100vw - 120px)`.

---

## 12. Accessibilità

- Link "Vai al contenuto principale" (`.skip-link`) visibile a fuoco.
- Tutti i pulsanti hanno `type="button"` salvo invio form, etichetta `aria-label` quando l'icona non ha testo.
- Interruttore tema con `role="switch"` e `aria-checked`.
- Dialog (palette, modal) con `role="dialog"`, `aria-modal="true"`, `aria-label`.
- Elenco conversazioni con `role="list"`, `aria-label`.
- Barra contesto con `role="progressbar"`, `aria-valuemin/max/now`.
- Colori con contrasto sufficiente su entrambi i temi (variabili già calibrate).
- Nessun contenuto veicolato solo dal colore.

---

## 13. Comunicazione con il backend

- `POST http://127.0.0.1:5000/api/task` — body JSON `{ task, sessionId }`. Risponde subito con `{ taskId, sessionId, recommendedHarness, ... }`.
- `GET http://127.0.0.1:5000/api/events?sessionId=<id>&since=<seq>` — restituisce `{ events, total, lastSeq, runningTaskId }`. Ogni evento ha `{ event, data, seq }`.
- Tipi evento rilevanti: `user` (messaggio utente), `token` (delta di testo in streaming), `harness` (ambiente scelto), `skills` (skill usate), `context` (statistiche contesto), `status` (heartbeat), `warning`, `error`, `summary`, `done`/`finish`.
- Il frontend effettua polling ogni `250ms` mentre un task è in esecuzione, interrompendosi dopo `12` polling vuoti (~3s) se non c'è `runningTaskId`.
- `sessionId` persistente in `localStorage` (`lia-session-id`); "Nuova conversazione" genera un nuovo ID.
- Nessuna modifica al server. Nessuna dipendenza npm aggiuntiva.

---

## 14. Licenze componenti esterni

Nessuna libreria esterna è utilizzata. Tutti i componenti (toast, modal, tooltip, copia appunti, palette comandi) sono implementati in JS vanilla dentro il progetto. Se in futuro si aggiungesse un componente da GitHub, accettare solo licenze MIT, Apache 2.0, BSD, ISC o Unlicense. Scartare GPL (qualsiasi versione), licenze commerciali o "source available" non permissive. Documentare in questo file il componente, l'URL sorgente e la licenza.

---

## 15. Regole di modifica

1. Mai usare colori hardcoded: riferirsi sempre alle variabili CSS.
2. Mai aggiungere emoji.
3. Testi sempre in italiano.
4. Dopo ogni modifica a CSS/JS: eseguire `node --check` sui file JS e ricaricare `http://127.0.0.1:5000/` per verificare il caricamento.
5. Aggiornare `?v=` in index.html quando si modificano CSS o JS per forzare il rinnovo della cache.
6. Non modificare, riavviare o uccidere il server sulla porta 5000.
