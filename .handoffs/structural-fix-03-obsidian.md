# Tranche 3 — Re-index `vault_obsidian_canonico` → `vault_obsidian_v2`

Data: 2026-11-22 · Eseguita SOLO la Tranche 3 del workorder. Server LIA (`node backend/server.js`, porta 5000) non riavviato, non ucciso, non fermato. Nessun `kill`/`pkill`/`launchctl`/`pm2` eseguito.

## Conteggi (prima → dopo)

| Metrica | Prima | Dopo |
|---|---|---|
| File `.md` totali in `CANONICI/` | 132 | 132 |
| File canonici validi (esclusi `INDICE*`, `REPORT*`, `._*`) | 65 | 65 |
| `vault_obsidian_canonico` | 65 | **65** (invariata, fallback intatto) |
| `vault_obsidian_v2` | assente | **65** (nuova) |
| ID duplicati nei 65 record | — | 0 |
| Embedding | — | 768-dim, modello `embeddinggemma-2:740m`, 3 batch da 32 |
| Spazio vettoriale v2 | — | `hnsw.space = l2` (default, nessun `hnsw:space` impostato) |

Nessun documento scartato, nessuna collezione cancellata o ricreata. Tutte le altre collezioni invariate (`vault_eventi` 12.057, `vault_grafo` 8.162, `vault_repo` 300, `vault_skill` 155, `vault_skill_repo` 455).

## Confronto qualità (3.2)

Query top-3 su entrambe le collezioni, stesso modello di embedding, distanza L2 (più bassa = migliore). Dettagli in `.handoffs/obsidian_v2_confronto.json`.

| Query | canonico media top-3 | v2 media top-3 | Δ | top-1 canonico → v2 | top-1 atteso | Esito |
|---|---|---|---|---|---|---|
| `handoff sessione` | 0.5964 | **0.5904** | −0.0060 | GRP-02 (0.5233) → GRP-02 (0.5421) | GRP-02 | v2 migliore, top-1 OK |
| `skill note` | **0.5871** | 0.5910 | +0.0039 | SKILL-05 → SKILL-05 | — | v2 peggiore |
| `database sqlite` | **0.4492** | 0.4596 | +0.0104 | DB-CATALOGO → DB-CATALOGO | DB-CATALOGO | v2 peggiore |
| **Media complessiva** | **0.5442** | 0.5470 | +0.0028 | — | — | v2 peggiore |

Il top-1 è pertinente in entrambi i casi verificabili (GRP-02, DB-CATALOGO), ma la v2 riduce la distanza media solo in 1/3 query e peggiora la media complessiva. Criterio del workorder (distanza media più bassa **e** top-1 pertinente) **non soddisfatto**.

## Decisione

**NON adottare `vault_obsidian_v2`.** `query_vault.py` resta invariato: la chiave `obsidian` continua a interrogare `vault_obsidian_canonico`. Nessun backup `.pre-obsidian` creato perché nessun file `.py` esistente è stato modificato (regola 5 non applicabile). La nuova collezione resta su disco come esperimento, senza impatti sul retrieval in produzione.

## Comandi eseguiti

```bash
cd /Users/apple/Desktop/LIA
.venv/bin/python -m py_compile database_vault/ingest_obsidian_v2.py
.venv/bin/python -u database_vault/ingest_obsidian_v2.py --dry-run
.venv/bin/python -u database_vault/ingest_obsidian_v2.py --apply
.venv/bin/python -u database_vault/compare_obsidian_v2.py
```

Dry-run: `file_trovati=65 records=65 id_duplicati=0`, 3 esempi stampati, nessuna scrittura Chroma → `.handoffs/obsidian_v2_dryrun.json`.
Apply: 3 batch (32+32+1), `verifica=OK`, configurazione L2 confermata → `.handoffs/obsidian_v2_apply.json`.

## File modificati / creati

Nuovi:
- `database_vault/ingest_obsidian_v2.py` — parsing frontmatter/corpo, testo leggibile per il workorder, `--dry-run`/`--apply`, embedding Ollama batch 32/timeout 600s, upsert by id.
- `database_vault/compare_obsidian_v2.py` — confronto top-3 sole lettura, scrive il JSON di confronto.

Modificati: **nessun file esistente**. In particolare non toccati `backend/stage0/query_vault.py`, `backend/server.js`, `backend/stage0/router.js`, `frontend/`.

Audit generati in `.handoffs/`:
- `obsidian_v2_dryrun.json`
- `obsidian_v2_apply.json`
- `obsidian_v2_confronto.json`
- `structural-fix-03-obsidian.md` (questo report)

## Verifiche finali

- `.venv/bin/python -m py_compile` su `query_vault.py`, `dedup_eventi.py`, `split_skill_repo.py`, `ingest_obsidian_v2.py`, `compare_obsidian_v2.py` → OK.
- `node --check backend/stage0/router.js` → OK.
- Prompt "comparazione prezzi online" → `gate_skill=False`, `repo=0`, `skill=0`, `obsidian=0`; chiavi presenti: `eventi`, `sessioni_simili`, `grafo`, `skill_repo`, `repo`, `skill`, `obsidian`, `confronti`, `meta`.
- Prompt "handoff di sessione in Obsidian" → `gate_skill=True`, `skill=5`, `repo=0`, `obsidian=0` (soglia 0.50: anche la v2 non avrebbe superato il gate).

## Rollback

Nessun rollback di codice necessario (nessuna modifica). DB: backup globale `/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz`. La collezione `vault_obsidian_v2` può essere semplicemente ignorata: nessuna query la usa e `vault_obsidian_canonico` è intatta.

## Accettazione workorder

- `vault_obsidian_v2.count() == 65` ✅
- Confronto documentato (tabella + JSON) ✅
- `query_vault.py` usa la v2 solo se migliore → confronto negativo, non modificato ✅
- Collezione vecchia intatta (65 → 65) ✅

Stato: **VERIFIED**
