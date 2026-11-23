# Fix Stage 0: bridge semantico troppo lento (timeout in produzione)

## Prove orchestratore
- `POST /api/stage0/route` su 4 task diverse: sempre `eventi_top: []`, `probabilita: null`, N=0, motivi con `bridge_failed`/`bridge timeout`.
- Bridge standalone `echo '{"prompt":"...","k":5}' | .venv/bin/python backend/stage0/query_vault.py`: hit pertinenti (dist. 0,39-0,46) ma **14,6-18,9 secondi** a query.
- `backend/stage0/router.js`: `BRIDGE_TIMEOUT_MS = 30000`; `query_vault.py` chiama `embed()` dentro ogni `query_collection` (2 embedding per run: vault_eventi + lia_sessions).

## Modifiche richieste (solo queste)
1. `backend/stage0/router.js`: `BRIDGE_TIMEOUT_MS` da 30000 a **90000**.
2. `backend/stage0/query_vault.py`: calcola l'embedding **una sola volta** in `main()` e passa il vettore a entrambe le query di collezione; formato output invariato; nessun'altra modifica di logica.

## Divieti
- NON riavviare il server LIA (lo fa l'orchestratore).
- Nessuna cancellazione, nessuna modifica ad altre funzioni.

## Verifica obbligatoria nel report `.handoffs/stage0-fix-report.md`
- Diff sintetico delle 2 modifiche.
- Due run del bridge via stdin JSON (task Instagram + task frontend): tempo e n. hit per collezione.
