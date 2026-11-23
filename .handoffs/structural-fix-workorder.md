# Ordine di lavoro — fix strutturali Chroma LIA (2026-11-21)

Destinatario: LIA (harness `opencode`).
Obiettivo: risolvere alla radice i tre problemi rimasti, senza perdita di dati.

## Regole vincolanti (valgono per tutte le tranche)

1. Lavora su `/Users/apple/Desktop/LIA` con **path assoluti**. La tua workdir è separata:
   usa `cd /Users/apple/Desktop/LIA` in ogni comando shell.
2. Usa **sempre** `/Users/apple/Desktop/LIA/.venv/bin/python`.
3. **Mai cancellare collezioni o file.** Le collezioni vecchie restano come fallback.
4. **Dry-run prima di ogni scrittura.** Ogni script nuovo deve avere `--dry-run` (default)
   e `--apply`. Senza dry-run verificato, non applicare.
5. Prima di modificare un file `.py`, copialo in `.pre-<fase>` (es. `query_vault.py.pre-split`).
6. Non toccare `backend/server.js`, `backend/stage0/router.js`, `frontend/`.
7. Non lanciare `ingest_*.py` che rifanno embedding di massa: per copiare dati usa gli
   embedding già presenti.
8. Le collezioni Chroma sono in spazio **L2 di default** (`metadata={}`). **Non** impostare
   `hnsw:space=cosine`: cambierebbe le distanze e romperebbe le soglie di `query_vault.py`.
9. Se un comando fallisce 2 volte, fermati e scrivi `BLOCKED` nel report con l'errore esatto.
10. Ogni tranche termina con un report in `.handoffs/` e con i conteggi prima/dopo.

## Tranche 1 — Dedup `vault_eventi`

**Stato atteso**: 18.849 documenti, 12.057 testi unici (normalizzazione NFKC + lower +
spazi compattati), 6.792 duplicati extra (36,0%), 2.230 gruppi con >1 copia.

### 1.1 Script `database_vault/dedup_eventi.py`

- Apre `/Users/apple/Desktop/LIA/database_vault/chroma` (symlink) e la collection `vault_eventi`.
- Legge tutti i documenti a pagine di 5.000 (`col.get(limit=5000, offset=n, include=["documents","metadatas"])`).
- Normalizza: `unicodedata.normalize("NFKC", testo).lower()`, `re.sub(r"\s+"," ",...)`, `strip()`.
- Raggruppa per testo normalizzato. Per ogni gruppo >1 sceglie il keeper:
  1. più metadati non vuoti;
  2. a parità, id lessicograficamente minore.
- `--dry-run` (default): stampa totale, unici, duplicati, top-10 gruppi, numero di gruppi
  con metadati diversi; scrive `.handoffs/dedup_eventi_dryrun.json`. Nessuna scrittura.
- `--apply`: cancella solo gli id duplicati (non il keeper), a batch di 500, con progresso.
- Verifica finale: `col.count() == 12057` (tolleranza ±0 se i dati non cambiano nel frattempo)
  e un secondo dry-run deve riportare `duplicati_extra = 0`.

### 1.2 Prevenzione all'ingest

Modifica `database_vault/build_vault.py` (e ogni altro script che scrive in `vault_eventi`:
cerca `vault_eventi` in `database_vault/*.py`):

- all'avvio carica `existing = {norm_text(d) for d in documenti già presenti}` (a pagine);
- prima dell'upsert scarta i documenti il cui testo normalizzato è già in `existing`;
- aggiungi il testo appena inserito a `existing` per evitare duplicati nel stesso batch;
- **non cambiare gli id** esistenti (restano `id|campo|i`): la prevenzione è sul testo.

### 1.3 Report `.handoffs/structural-fix-01-dedup.md`

Includi: conteggi prima/dopo, comando dry-run, comando apply, numero gruppi con metadati
diversi, file modificati, rollback (ripristino da
`/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz`).

**Accettazione**: `vault_eventi` = 12.057; secondo dry-run = 0 duplicati; `build_vault.py`
contiene il filtro `existing`; nessun'altra collezione toccata.

## Tranche 2 — Split `vault_skill_repo`

**Stato atteso**: 452 documenti = 297 `tipo=repo` + 155 `tipo=skill`.
La collection `vault_skill_repo` resta intatta come fallback.

### 2.1 Script `database_vault/split_skill_repo.py`

- Legge tutti i 452 documenti con `include=["documents","metadatas","embeddings"]`.
- Partiziona per `metadata["tipo"]`.
- Crea `vault_repo` e `vault_skill` con `client.create_collection(nome)` (nessun metadata,
  quindi L2 default). **Non** usare `hnsw:space`.
- Aggiunge a batch di 100 con **gli stessi** `ids`, `documents`, `metadatas`, `embeddings`.
- `--dry-run`: stampa i conteggi e 2 esempi per collezione, nessuna scrittura.
- `--apply`: crea e popola; verifica `vault_repo.count()==297`, `vault_skill.count()==155`,
  `vault_skill_repo.count()==452` (invariata).

### 2.2 Ingest futuro

Modifica `database_vault/ingest_skill_repo.py`: scrivi i `tipo=repo` in `vault_repo` e i
`tipo=skill` in `vault_skill` (partiziona il batch per prefisso id `repo:`/`skill:`).
Non scrivere più in `vault_skill_repo`.

### 2.3 Query

Modifica `backend/stage0/query_vault.py` (backup prima in `query_vault.py.pre-split`):

- sostituisci la query a `vault_skill_repo` con due query: `vault_repo` e `vault_skill`,
  stessa soglia 0.50 e stesso gate `SKILL_GATE`;
- output: aggiungi `repo` e `skill`; **mantieni `skill_repo`** come lista unita
  (repo+skill ordinati per distanza) perché `router.js` legge quella chiave;
- `confronti`: aggiungi `vault_repo` e `vault_skill`, mantieni `vault_skill_repo` come
  conteggio unito;
- test: prompt "creami uno script python per comparazione prezzi online" → gate OFF,
  `repo=[]`, `skill=[]`; prompt "scrivere handoff di sessione in Obsidian" → gate ON,
  almeno un risultato skill pertinente (es. `opencode-obsidian-mcp`).

### 2.4 Report `.handoffs/structural-fix-02-split.md`

Conteggi, esempi, test dei due prompt, file modificati, rollback.

**Accettazione**: nuove collezioni 297+155; `vault_skill_repo` invariata; `query_vault.py`
mantiene `skill_repo` e aggiunge `repo`/`skill`; test OK.

## Tranche 3 — Re-index `vault_obsidian_canonico`

**Stato atteso**: 65 file canonici validi in
`/Volumes/OMEGA_rw/VAULT_OBSIDIAN_ORGANIZZATO/CANONICI/**/*.md`
(esclusi `INDICE*`, `REPORT*`, `._*`). La collezione attuale ha 65 documenti ma testo
povero (frontmatter YAML): distanze 0.51-0.68 anche sul prompt giusto.

### 3.1 Script `database_vault/ingest_obsidian_v2.py`

- Trova i 65 file validi.
- Per ogni file: separa il frontmatter YAML (tra `---`) dal corpo markdown.
- Estrai: `tipo`, `gruppo`/`skill`/`database`, `titolo_gruppo` (o primo heading `#`),
  `decisione`, `argomento`.
- Costruisci un testo leggibile:
  `"<tipo> <id>: <titolo>. Argomento: <argomento>. Decisione: <decisione>. Chiavi: <riga 'Chiavi di richiamo:' se presente>. Contenuto: <corpo[:3000]>"`.
- Metadata: `tipo`, `canonical_id`, `argomento`, `percorso`.
- Crea `vault_obsidian_v2` con `client.create_collection("vault_obsidian_v2")` (L2 default).
- Embedding: `embeddinggemma-2:740m` via Ollama, batch 32, timeout 600s.
- `--dry-run`: stampa 3 testi di esempio e il conteggio, nessuna scrittura.
- `--apply`: crea e popola; verifica `count()==65`.

### 3.2 Confronto qualità

Con 3 query ("handoff sessione", "skill note", "database sqlite") interroga sia
`vault_obsidian_canonico` sia `vault_obsidian_v2` (top-3, distanze) e riporta la tabella.
Criterio: la v2 è migliore se la distanza media del top-3 è più bassa e il top-1 è
pertinente (es. "handoff sessione" → GRP-02).

### 3.3 Query (solo se il confronto è positivo)

In `query_vault.py` (backup `query_vault.py.pre-obsidian`) sostituisci
`vault_obsidian_canonico` con `vault_obsidian_v2` nella query della chiave `obsidian`.
Se il confronto non è positivo, **non** modificare e riportalo.

### 3.4 Report `.handoffs/structural-fix-03-obsidian.md`

Conteggi, tabella confronto, decisione, file modificati, rollback.

**Accettazione**: `vault_obsidian_v2.count()==65`; confronto documentato; `query_vault.py`
usa la v2 solo se migliore; collezione vecchia intatta.

## Verifica finale (dopo le tre tranche)

Esegui e riporta in `.handoffs/structural-fix-final.md`:

```bash
cd /Users/apple/Desktop/LIA
.venv/bin/python -m py_compile backend/stage0/query_vault.py database_vault/dedup_eventi.py database_vault/split_skill_repo.py database_vault/ingest_obsidian_v2.py
node --check backend/stage0/router.js
echo '{"prompt":"creami uno script python per comparazione prezzi online","k":8}' | .venv/bin/python backend/stage0/query_vault.py
echo '{"prompt":"scrivere handoff di sessione in Obsidian a fine task","k":8}' | .venv/bin/python backend/stage0/query_vault.py
```

Controlla che l'output contenga le chiavi `eventi`, `sessioni_simili`, `grafo`,
`skill_repo`, `repo`, `skill`, `obsidian`, `confronti`, `meta`.

## Rollback globale

- DB: `/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz`
- Codice: `query_vault.py.pre-v2` (v1), `query_vault.py.pre-split`,
  `query_vault.py.pre-obsidian`, più i `.pre-*` creati per gli script di ingest.
