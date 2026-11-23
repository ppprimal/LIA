# Delega a LIA — Recap PEC (versione sicura)

## Origine
Utente chiede recap nuove mail/PEC (caselle riferite come Felice e Danipec/Namir)
e spiegazione schematica degli step di LIA quando viene invocata.

## Vincoli vincolanti (non derogabili dall'esecutore)
1. NON usare credenziali contenute in foto/chat. NON estrarre, trascrivere o
   cercare password in chiaro da mostrare in output, log o recap.
2. NON effettuare login a portali webmail/PEC in questa fase.
3. Accesso futuro ammesso solo se: credenziali gia salvate in locale dall'utente
   (Keychain/vault locale, mai via chat) E login/consenso esplicito dell'utente
   nella sessione dedicata. Solo lettura, nessun invio/cancellazione/spostamento.

## Task delegata ora (solo preparazione)
1. Verifica solo l'ESISTENZA (nome/percorso, mai valori) di una skill o vault
   locale credenziali (es. /credenziali, database_skills, ~/.lia).
2. Scrivi schema semplice e numerato degli step che LIA compie quando invocata:
   ricezione task -> routing harness -> caricamento skill -> esecuzione tool ->
   verifica output -> recap/handoff.
3. Prepara template recap PEC: casella | data | mittente | oggetto | urgenza |
   azione suggerita (campi vuoti, nessun dato reale).
4. Fermati e riporta: cosa manca per l'accesso reale (login manuale utente).

## Output atteso
File .handoffs/pec-recap-delega-report.md con i punti 1-3 e lista blocchi aperti.
Nessun segreto nel report.
