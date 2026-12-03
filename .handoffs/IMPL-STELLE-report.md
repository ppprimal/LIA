# IMPL-STELLE-CHROMA — Report di implementazione (COMPLETATO)

**Task:** TASK IMPL-STELLE-CHROMA (priorità normale) — Sistema STELLE DI UTILITÀ per Chroma, progettato in `.handoffs/CHROMA-DENSITA-report.md`.
**Stato:** COMPLETATO. Worker propone chiusura; il cancello finale verifica gli artefatti sui fatti.
**Progetto:** `/Users/apple/Desktop/LIA` (LIA backend, Node/Express CommonJS, `sqlite3` già in `package.json`).
**Vincoli rispettati:**
- Nessuna modifica a `chroma.sqlite3` né a nessuna collezione/documento Chroma (solo lettura, nessun touch).
- Nessun cablaggio nelle query reali di produzione: solo `backend/chroma_votes.js` + `test/chroma-votes.test.js` + report.
- Nessun riavvio/arresto del server LIA (porta 5000) — non toccato.
- Nessuna pulizia distruttiva.

---

## 1. Artefatti prodotti

| Artefatto | Righe | Contenuto |
|---|---:|---|
| `backend/chroma_votes.js` | 225 | Modulo sidecar SQLite: tabella `document_votes`, `votaDocumento`, `creditoStelle` (shrinkage bayesiano), `riordinaPerUtilita`, `selezionaEsplorazione`, `creaModuloVoti` (DB iniettabile) + modulo predefinito |
| `test/chroma-votes.test.js` | 199 | 9 test con `node --test`, DB temporaneo in `os.tmpdir()` |
| `.handoffs/CHROMA-DENSITA-report.md` | 203 | Report di progettazione preesistente, letto e seguito, non modificato |
| `database_vault/chroma_votes.sqlite3` | — | Sidecar DB creato dal modulo (separato da `chroma.sqlite3`) |

## 2. Design implementato (dal report CHROMA-DENSITA, sezioni 2-3)

**Tabella sidecar** (non dentro `chroma.sqlite3`):
```sql
CREATE TABLE IF NOT EXISTS document_votes (
  doc_id     TEXT NOT NULL,
  collection TEXT NOT NULL,
  score      INTEGER NOT NULL,
  task_id    TEXT,
  ts         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_votes_doc ON document_votes(collection, doc_id);
```

**Funzioni:**
- `votaDocumento(docId, collection, score, taskId)` → inserisce voto con `ts` ISO8601 UTC; valida input.
- `creditoStelle(docIds, { forzaShrinkage })` → Bayesian shrinkage verso media 0:
  `credito = somma(score) / (n_voti + forzaShrinkage)`, forza default 5. Con pochi voti il credito è tirato verso 0; con molti converge alla media reale. Doc senza voti → 0 (non penalizzato).
- `riordinaPerUtilita(risultati, { w_sem=0.8, w_star=0.2, idField, distanzaField, similaritaField })` → `final = w_sem * semantico + w_star * credito`, sort discendente stabile, arricchisce ogni risultato con `utilita`, `componenti`, `posizione`, `posizionePrecedente`.
- `selezionaEsplorazione(risultati, { epsilon=0.15, rng=Math.random })` → con probabilità epsilon promuove un documento in posizione 6-10 in cima, marcandolo `esplorato` (+metodo, da/a posizione, ts). RNG iniettabile per test deterministici; non esplora se meno di 10 risultati o epsilon 0.

**API:** `creaModuloVoti({ dbPath, forzaShrinkage })` per iniettare DB (test usano DB temporaneo); `module.exports` è il modulo predefinito su `database_vault/chroma_votes.sqlite3` (creato dal modulo al primo avvio).

## 3. Output reale dei test

Comando: `node --test test/chroma-votes.test.js` (Node v22.18.0)

```
TAP version 13
# Subtest: votaDocumento: inserisce righe in document_votes (tabella creata dal modulo)
ok 1 - ...
# Subtest: creditoStelle: doc senza voti ha credito 0 (non penalizzato a priori)
ok 2 - ...
# Subtest: shrinkage bayesiano: 1 voto e tirato verso 0 rispetto a molti voti (forza default 5)
ok 3 - ...
# Subtest: riordinaPerUtilita: promuove un doc votato anche con similarita inferiore (default w_sem=0.8, w_star=0.2)
ok 4 - ...
# Subtest: riordinaPerUtilita: pesi configurabili (w_sem=0, w_star=1 => solo credito stelle)
ok 5 - ...
# Subtest: selezionaEsplorazione: con rng fisso basso promuove un doc in posizione 6-10
ok 6 - ...
# Subtest: selezionaEsplorazione: con rng alto non esplora (ordine invariato)
ok 7 - ...
# Subtest: selezionaEsplorazione: con meno di 10 risultati nessun candidato => non esplora
ok 8 - ...
# Subtest: selezionaEsplorazione: epsilon 0 => mai esplorazione
ok 9 - ...
1..9
# tests 9
# suites 0
# pass 9
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 174.651474
```

Esito: **9/9 passati**, 0 falliti. Copertura: voto+credito, shrinkage 1 voto vs 20 voti, riordino che promuove doc votato, pesi configurabili, esplorazione deterministica con RNG iniettato (soglia sopra/sotto epsilon, soglia epsilon 0, sotto 10 risultati).

## 4. Verifica sidecar DB

```
default dbPath: /Users/apple/Desktop/LIA/database_vault/chroma_votes.sqlite3
sidecar DB exists: true
schema document_votes: CREATE TABLE document_votes (doc_id TEXT NOT NULL, collection TEXT NOT NULL, score INTEGER NOT NULL, task_id TEXT, ts TEXT NOT NULL);
indice: CREATE INDEX idx_votes_doc ON document_votes(collection, doc_id);
```

## 5. Cancello finale (artefatti attesi dal TASK)

| Artefatto | Esiste | Non vuoto | Contenuto plausibile |
|---|---|---|---|
| `.handoffs/CHROMA-DENSITA-report.md` | Sì | Sì | Report di progettazione (letto, base del design) |
| `backend/chroma_votes.js` | Sì | Sì (225 righe) | Modulo completo con 4 funzioni + factory |
| `test/chroma-votes.test.js` | Sì | Sì (199 righe) | 9 test, tutti verdi su DB temporaneo |

Conclusione: il worker propone la chiusura della task TASK IMPL-STELLE-CHROMA; tutti gli artefatti del cancello esistono, non vuoti e con contenuto plausibile, e i test passano sui fatti.

**GitHub:** non usato — implementazione locale su report già presente in repo (`CHROMA-DENSITA-report.md`), nessuna risorsa esterna necessaria (evitata dipendenza da rate limit/credenziali). Nessun commit eseguito (non richiesto).
