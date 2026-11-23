# structural-fix — Tranche 2 (split vault_skill_repo)

Data: 2026-11-22 · Solo Tranche 2 eseguita. Tranche 3 NON eseguita. Server LIA (porta 5000) non toccato.

## Conteggi (prima → dopo)

| Collezione | Prima | Dopo | Note |
|---|---|---|---|
| vault_skill_repo | 455 | 455 | invariata, fallback intatto |
| vault_repo | assente | **300** | tipo=repo, spazio L2 default |
| vault_skill | assente | **155** | tipo=skill, spazio L2 default |

Continuità: 300 + 155 = 455. Nessun documento scartato, nessuna collezione cancellata.
Nessun `hnsw:space` impostato (`configuration_json` conferma `hnsw.space = l2`).
Documenti/metadati/embedding copiati identici (campione 3+3, match esatto, dim 768).

**Scostamento dal workorder**: atteso 297 repo + 155 skill = 452; sorgente reale 300 repo + 155 skill = 455 (+3 repo). Verificato: 0 hash duplicati, 0 testi duplicati. I 3 documenti extra sono repo legittimi presenti al momento dello split. Per la regola "mai cancellare" non sono stati rimossi: i conteggi reali sono 300/155, non 297/155.

## Esempi

- vault_repo: `repo:9a6f144a2b87fc0c` → `SinisaVukmirovic/Dark-Light-Mode-Toggle`; `repo:2648dea01a2786ca` → `angela387/Modular-Chart-Data-Visualization`.
- vault_skill: `skill:3b4d32317cb90690` → `benchmark`; `skill:b3d6dd6638f064bd` → `research`.

## Comandi

```bash
cd /Users/apple/Desktop/LIA
.venv/bin/python database_vault/split_skill_repo.py          # dry-run, nessuna scrittura
.venv/bin/python database_vault/split_skill_repo.py --apply  # idempotente (upsert by id)
```

Dry-run JSON: `.handoffs/split_skill_repo_dryrun.json` · Apply JSON: `.handoffs/split_skill_repo_apply.json` (`verifica_ok: true`).

Il primo `--apply` è stato interrotto dal timeout dello shell a 120s durante il secondo batch di `vault_skill`; i dati erano già completi, il JSON no. Il rerun con timeout 300s ha rilevato tutti gli id già presenti (0 nuove scritture) e completato verifica + JSON.

## Test query_vault.py

- Prompt "creami uno script python per comparazione prezzi online" → `gate_skill=False`, `repo=[]`, `skill=[]`, `skill_repo=[]`. OK.
- Prompt "scrivere handoff di sessione in Obsidian" → `gate_skill=True`, `skill=5`, `repo=0`, `skill_repo=5`; top skill includes `opencode-obsidian-mcp`, `handoff`, `obsidian`. OK.
- Chiavi output presenti: `eventi`, `sessioni_simili`, `grafo`, `skill_repo`, `repo`, `skill`, `obsidian`, `confronti`, `meta`. `confronti` ha `vault_repo`, `vault_skill` e `vault_skill_repo` (unito) = 5.

## File modificati / creati

- Creato: `database_vault/split_skill_repo.py` (nuovo, con `--dry-run`/`--apply`).
- Modificato: `database_vault/ingest_skill_repo.py` — ora partiziona per prefisso `repo:`/`skill:` su `vault_repo`/`vault_skill`; non scrive più in `vault_skill_repo`. Backup: `.pre-split`.
- Modificato: `backend/stage0/query_vault.py` — due query (`vault_repo`, `vault_skill`), stessa soglia 0.50 e stesso `SKILL_GATE`; nuove chiavi `repo`/`skill`; `skill_repo` mantenuta unita e ordinata per distanza per `router.js`. Backup: `.pre-split`.
- Non toccati: `backend/server.js`, `backend/stage0/router.js`, `frontend/`.

## Verifiche e rollback

- `.venv/bin/python -m py_compile` sui 3 file: OK. `node --check backend/stage0/router.js`: OK.
- Rollback codice: `cp backend/stage0/query_vault.py.pre-split backend/stage0/query_vault.py` e `cp database_vault/ingest_skill_repo.py.pre-split database_vault/ingest_skill_repo.py`.
- Rollback DB: backup globale `/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz`. Le due nuove collection possono essere ignorate senza danno: `vault_skill_repo` resta la fonte completa.
