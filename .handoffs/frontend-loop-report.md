# Frontend Loop — Report ciclo 13983 (2026-12-01)

Loop continuo attivo: PID 89063, `tools/frontend_loop_v5.py --max-cycles 0`.
Log completo: `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/frontend_loop_stdout.log`.
Per fermarlo: scrivere `STOP` in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/STOP_FRONTEND_LOOP`.

## Ciclo 13983 — completato (03:43:50 → 04:37:09)

| Fase | Esito |
|---|---|
| Direction card | `card_05_form_input_system` (Form/Input System) |
| Ricerca GitHub (modello) | `cloudflare/kumo` scelto da `opencode/iceman-free` (353s); alternative scartate: juspay/blend-design-system, aryansehgal/forma-design-system |
| Download | clone `cloudflare/kumo` in `LIBRERIE/cloudflare_kumo` |
| Screenshot prima | `LOG/screenshot/before_13983.png` |
| Modifiche (worker) | `styles.css` modificato da Nemotron 120B ispirandosi a input/field di Kumo (focus ring, stati errore); gli altri modelli Zen sono andati in timeout a 300s |
| Screenshot dopo + registrazione | `after_13983.png`, `recording_13983.webm` + frame |
| Pixel-diff | **0,0678%** (1406/2073600 pixel) — sotto la soglia 0,5% |
| Design review | verdetto **ROLLBACK**, score 3,60 (`opencode/nemotron-3.5-lightning-free`) |
| Gate | condizioni non soddisfatte (verdetto, score, pixel-diff, divieti) → **rollback eseguito** da `backup_cycle_13983` |
| Test frontend | `frontend-loop-gate.test.js` **PASSED** |
| Ingestione vault | completata |

Esito coerente: la modifica era troppo sottile per essere visibile, il gate
l'ha respinta e il frontend è tornato allo stato precedente. Il loop è
passato da solo al ciclo successivo (13984) alle 04:37.

## Correzioni al loop fatte stanotte (in `tools/frontend_loop_v5.py`)

1. `opencode models` impiega ~2m23s (misurato): timeout elenco modelli
   30s → 300s. Prima il loop falliva **ogni ciclo in 0,1s** senza modelli
   verificati (migliaia di cicli vuoti, es. 13979–13982).
2. Tentativi di ricerca repo: timeout 180s → 600s (la ricerca riuscita ne
   ha impiegati 353).
3. Verifica Playwright all'avvio: timeout 10s → 60s (a freddo l'import
   superava 10s e il loop usciva in silenzio, con log su DEVNULL).
4. Log del loop ora su file (`frontend_loop_stdout.log`) invece di DEVNULL
   (`tools/frontend_loop_entrypoint.py`).
5. Timeout worker di modifica: 300s → 900s. **Nota**: vale dal prossimo
   riavvio del loop; il processo attuale (avviato 03:43) usa ancora 300s,
   ma completa comunque i cicli tramite Nemotron 120B.
