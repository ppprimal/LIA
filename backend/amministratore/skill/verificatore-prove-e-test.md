# Skill: verificatore-prove-e-test

Nome: verificatore-prove-e-test
Applicato da: agente-verificatore (id 5)
Versione: 1.0

## Quando si applica
- Ultimo agente del Council, dopo che il revisore-sicurezza ha approvato.
- Serve produrre prove concrete che il task sia risolto e testabile.
- Si applica come quinto agente del Council.

## Procedura in passi
1. Riprendi il piano approvato e definisci per ogni passo una prova osservabile (file creato, comando eseguito, log prodotto, test passato).
2. Esegui la verifica minima: node --check sul file modificato, import del modulo, esecuzione di un test esistente.
3. Registra per ogni agente del Council: modello usato, skill applicata, timestamp crescente (prove di esecuzione sequenziale).
4. Conferma che non ci sono segreti nei log e che nessun vincolo del task è stato violato (niente kill/server 5000, niente sessioni/Chroma, niente Adobe/Code Mode/Handy).
5. Emetti la decisione sintetica unica (canale esplicito) pronta per validateDecision.

## Output atteso
Decisione sintetica JSON con: esito (completato/bloccato), prove (elenco file/log/test), timestamp agente 1..5 con modello e skill, canale, motivo. Se bloccato: errore esatto.

## Fonte ispiratrice (solo principi adattati, niente copia di codice)
- https://github.com/Kshitijpalsinghtomar/depth-skills (skills/ds-deep-think/SKILL.md) — verification gates V1/V2/V3, metriche di profondità, compressione senza perdere verità.
- https://github.com/mrgoonie/fable-thinking (skills/fable-thinking/SKILL.md) — Follow-through: il film finisce solo quando lo stato obiettivo è verificato, non al primo traguardo.
