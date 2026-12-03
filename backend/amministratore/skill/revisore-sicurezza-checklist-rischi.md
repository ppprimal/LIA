# Skill: revisore-sicurezza-checklist-rischi

Nome: revisore-sicurezza-checklist-rischi
Applicato da: agente-revisore-sicurezza (id 4)
Versione: 1.0

## Quando si applica
- Dopo che l'implementatore ha proposto il piano di esecuzione.
- Ogni modifica che tocca file, dipendenze, input esterni o dati.
- Si applica come quarto agente del Council.

## Procedura in passi
1. Checklist PRIMA (prima di accettare il piano):
   - Il piano tocca file fuori dallo scope del task?
   - Espone segreti, chiavi API, credenziali o PII nei log/output?
   - Usa comandi shell, kill, riavvio server, modifiche al disco non richieste?
   - Tocca sessioni, Chroma, Adobe, Code Mode, Handy (vincoli del task)?
   - C'è un canale di rollback se la modifica fallisce?
2. Checklist DOPO (prima di passare al verificatore):
   - Ogni modifica ha una verifica concreta associata?
   - I log non contengono segreti in chiaro?
   - Le dipendenze introdotte sono già presenti nel progetto (nessuna nuova libreria)?
   - Il piano rispetta il vincolo "cambiamento minimo"?
3. Se una risposta è "sì" a un rischio, blocca e restituisci l'obiezione con la modifica richiesta.

## Output atteso
Esito: APPROVATO o BLOCCATO. Elenco rischi prima/dopo con stato (ok/ko). Se bloccato: modifica richiesta e motivo. Nessun segreto scritto nei log.

## Fonte ispiratrice (solo principi adattati, niente copia di codice)
- https://github.com/mrgoonie/fable-thinking (skills/fable-thinking/SKILL.md) — Move 4 ATTACK: prova a uccidere la tua stessa conclusione, obiezione più forte, cheap kill-test subito; Floor check che non si salta mai.
- https://github.com/Kshitijpalsinghtomar/depth-skills (skills/ds-deep-think/SKILL.md) — failure envelope: dove si rompe la risposta, input che producono output errato.
