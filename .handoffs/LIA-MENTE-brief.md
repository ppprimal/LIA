# Brief: perché LIA dichiara completed senza artefatti

## Domanda
Scoprire la causa specifica (codice, non opinioni) per cui LIA restituisce "completed/done" o report di lavoro svolto (es. ricerca GitHub, file creati) senza che su disco esista l'artefatto o una prova verificabile.

## Da ispezionare (corpi interi, non solo grep)
- backend/server.js: runOpenCode (~1290-1440), emit done/handoffOnSuccess/attachSummary (~1980-2180 e ~2324), router che sceglie harness (~1030-1100, ~1720-1820, ~2060-2105)
- backend/harness/runner.js (intero)
- AGENTS.md regola "Non dichiarare fatto senza verifica reale"

## Prove da riportare
Per ogni claim: file:linea, simbolo, condizione esatta che emette done/success, se esiste o manca un controllo post-esecuzione (esistenza file, exit code, tool_calls effettive, output non vuoto), come viene trattato output testuale del modello senza tool-call.

## Output atteso
File `.handoffs/LIA-MENTE-report.md` con: 1) catena task->runner->done, 2) punto esatto dove la verifica manca/si bypassa, 3) distinzione tra "modello non ha chiamato tool" vs "backend accetta testo come successo", 4) test minimi per riprodurre.

## Vincoli
Solo lettura. Non modificare codice. Non leggere credenziali. Cita linee reali lette.
