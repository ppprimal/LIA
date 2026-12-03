# FIX-PROBE-DEDUP — brief per LIA

## Problema (provato dall'orchestratore)
La sera 2026-11-28 un loop ha inviato a LIA ~60 task-probe «rispondi solo ciao» in ~71 minuti.
L'amministratore li ha instradati sull'harness `claude`, creando 60 sessioni Helicon
`muse-wonder-1.0` (non contributor), 1 turno ciascuna, poi cancellate dall'orchestratore.
Causa vera: nessun componente registra l'esito di un probe/smoke-test; ogni ciclo ripete
il test da zero. `backend/amministratore/muse_circuit.js` esiste ma NON è importato da nessuno.

## Task
1. Trova nel backend dove nascono/instradano task brevi di tipo probe/smoke-test
   (prompt banali tipo «rispondi solo…», verifica disponibilità harness/modelli).
2. Implementa DEDUP persistente: l'esito di un probe per harness/modello viene salvato
   (file o tabella esistente, riusa pattern del progetto) con timestamp; un nuovo probe
   identico entro 30 minuti viene saltato e riusa l'esito salvato.
3. Cabla `muse_circuit.js` dove il backend parla con Muse (o, se il punto giusto non
   esiste più, integra la stessa logica di cooldown nel percorso reale e dichiara nel
   report perché). Dopo quota/rate-limit/429 il canale va in cooldown e i probe si fermano.
4. Test: aggiungi/aggiorna test nel pattern esistente che provino (a) secondo probe
   identico entro finestra = saltato, (b) dopo cooldown/esito negativo il probe non
   spawna processi. Esegui la suite rilevante e riporta esito reale.

## Vincoli (non negoziabili)
- NON riavviare/killare il server LIA (LaunchAgent lo gestisce l'orchestratore).
- NON toccare: registry harness (`backend/harness/registry.json`), amministrazione
  (`decidiAmministratore`, council Zen+NVIDIA) nei loro criteri di scelta. Claude resta
  un harness di esecuzione valido.
- Backup dei file modificati (pattern `.bak_orchestratore_<data>` già usato nel repo).
- Niente login, niente chiamate Instagram, niente modifiche fuori da `/Users/apple/Desktop/LIA`.
- Report finale in `.handoffs/FIX-PROBE-DEDUP-report.md`: file toccati, dove vive lo
  stato dedup, come è cablato il cooldown, test eseguiti con output reale.
