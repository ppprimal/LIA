# FIX suite rosse council-giudice — brief per LIA (2026-11-27)

Prova dell'orchestratore (riverifica, non fidarti): `node --test test/council-giudice.test.js` -> 12 pass, 7 fail in 3 suite:
1. "Council Zen - consiglioZen()" (atteso: fallback NVIDIA chiamato quando Zen e' in rate limit)
2. "Giudice Muse - giudiceMuse()" (atteso: Muse riceve il dossier)
3. "Estensione supervisioni + logging" (SQLITE_BUSY: database is locked)

Contesto vincolante — ACCORDO MODELLI 2026-11-26 (.handoffs/ACCORDO-MODELLI-2026-11-26.md):
- Zen SOLO amministrazione con Muse; lavoro solo NVIDIA. Council Zen gia' disabilitato nel loop frontend (zen_admin_only).
- Giudice Muse: solo dietro gate deterministici, dossier anonimo, budget 20/giorno. Nel nuovo grafo il giudice E' l'amministrazione stessa (stesso contesto e memoria).

Task, per ciascuna suite scegli UNA delle due strade e documentala:
A) FIX VERO: correggi il codice in modo che il comportamento atteso dal test esista davvero sotto il nuovo accordo (es. SQLITE_BUSY: retry/serializzazione scritture sul DB amministratore; Giudice: il dossier arriva all'amministrazione-giudice nel formato atteso).
B) TEST OBSOLETO: se il test codifica il vecchio accordo (es. Council Zen come worker), aggiorna il test al nuovo accordo spiegando nel report quale comportamento nuovo viene ora verificato al suo posto. Vietato cancellare test o abbassare le asserzioni per farli passare: il test nuovo deve verificare qualcosa di reale e altrettanto forte.

VINCOLI ASSOLUTI:
- NON riavviare/killare/toccare il server LIA porta 5000 ne' i suoi processi (riavvio solo orchestratore).
- Backup prima di ogni modifica (file .bak_orchestratore_20261127 o cartella backup datata).
- Lavoro solo NVIDIA; Zen solo amministrazione. Italiano, niente emoji.
- Report in /Users/apple/Desktop/LIA/.handoffs/FIX-COUNCIL-GIUDICE-report.md SOLO con prove: per ogni suite strada scelta (A o B) e perche', file modificati, output reale di `node --test test/council-giudice.test.js` dopo le modifiche, piu' esecuzione dei file vicini (test-council.test.js, council-budget.test.js) per mostrare che non hai rotto altro. Mai "fatto" senza prova; blocchi dichiarati.
