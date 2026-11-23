# Tranche 1 — Dedup `vault_eventi` (2026-11-21)

Eseguita SOLO la Tranche 1 dell'ordine di lavoro. Tranche 2 e 3 NON eseguite.

## Conteggi prima/dopo

| Metrica | Prima | Dopo |
|---|---|---|
| Documenti `vault_eventi` | 18.849 | 12.057 |
| Testi unici (NFKC + lower + spazi compattati) | 12.057 | 12.057 |
| Duplicati extra | 6.792 (36,0%) | 0 |
| Gruppi con più copie | 2.230 | 0 |
| Gruppi con metadati diversi | 1.266 | 0 |

Cancellati in totale 6.792 id duplicati (keeper preservato: più metadati non vuoti, poi id lessicograficamente minore). Nessun id esistente modificato.

## Comandi eseguiti

```bash
cd /Users/apple/Desktop/LIA
ANONYMIZED_TELEMETRY=False .venv/bin/python -u database_vault/dedup_eventi.py --dry-run
ANONYMIZED_TELEMETRY=False .venv/bin/python -u database_vault/dedup_eventi.py --apply
ANONYMIZED_TELEMETRY=False .venv/bin/python -u database_vault/dedup_eventi.py --dry-run
```

Esito primo dry-run: `totali=18849 unici=12057 duplicati_extra=6792 gruppi_duplicati=2230 gruppi_con_metadati_diversi=1266`; 6.792 id da cancellare; JSON `.handoffs/dedup_eventi_dryrun.json`. Nessuna scrittura su Chroma.

Esito apply: completato. A causa di un'interruzione della sessione dopo 9 batch (4.500 cancellazioni, stato parziale 14.349), l'apply è stato ripreso sullo stato effettivo su disco: ha ricalcolato il piano (2.292 duplicati residui, 541 gruppi, 455 con metadati diversi), cancellato 5 batch (500+500+500+500+292) e raggiunto `count=12057, duplicati_extra=0`. Verifica finale interna OK. JSON `.handoffs/dedup_eventi_apply.json`, log `.handoffs/dedup_eventi_apply.log`.

Esito secondo dry-run: `totali=12057 unici=12057 duplicati_extra=0 gruppi_duplicati=0`; nessun id da cancellare. JSON `.handoffs/dedup_eventi_dryrun.json` (sovrascritto dal secondo dry-run), log `.handoffs/dedup_eventi_secondo_dryrun.log`.

## Collezioni (nessun'altra toccata)

| Collezione | Prima | Dopo |
|---|---|---|
| vault_eventi | 18.849 | 12.057 |
| vault_lessico | 0 | 0 |
| vault_grafo | 8.162 | 8.162 |
| vault_skill_repo | 453 | 453 |
| vault_obsidian_canonico | 65 | 65 |
| vault_instagram | 12 | 12 |
| vault_instagram_test | 2 | 2 |
| vault_youtube_test | 2 | 2 |

Il server LIA (`node backend/server.js`, PID 98644, porta 5000) non è stato riavviato, ucciso o fermato. Nessun `kill`/`pkill`/`launchctl`/`pm2` eseguito su di esso. Nessuna collezione cancellata o ricreata; nessun `hnsw:space` impostato.

## File modificati

Nuovi:
- `database_vault/dedup_eventi.py` (dry-run default + apply a batch di 500, riusa `col.get` paginato a 5.000)

Modificati (prevenzione all'ingest, filtro `existing` su testo normalizzato, id invariati):
- `database_vault/build_vault.py`
- `database_vault/ingest_cora_docs.py`
- `database_vault/ingest_cora_legacy.py`

Backup prima della modifica (regola 5):
- `database_vault/build_vault.py.pre-dedup`
- `database_vault/ingest_cora_docs.py.pre-dedup`
- `database_vault/ingest_cora_legacy.py.pre-dedup`

Verifica sintassi: `.venv/bin/python -m py_compile` su tutti e quattro gli script → OK.

## Rollback

Ripristino del DB da:
`/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz`

Ripristino del codice dai tre file `.pre-dedup`; rimuovere `database_vault/dedup_eventi.py` se si vuole tornare allo stato precedente (operazione manuale, non eseguita).

## Accettazione

- `vault_eventi` = 12.057 ✅
- Secondo dry-run = 0 duplicati ✅
- `build_vault.py` contiene il filtro `existing` ✅
- Nessun'altra collezione toccata ✅

Stato: **VERIFIED**
