# Skill: architetto-pianificazione-karpathy

Nome: architetto-pianificazione-karpathy
Applicato da: agente-architetto (id 1)
Versione: 1.0

## Quando si applica
- Il task richiede design di sistema, struttura, modularità, gestione delle dipendenze.
- Bisogna decidere QUALI file toccare, in che ordine e con quali dipendenze prima di scrivere codice.
- Si applica come PRIMO agente del Council (quando Zen è disponibile) o come agente 1 del ciclo NVIDIA.

## Procedura in passi
1. Leggi il task e restituiscilo con le tue parole (intent, successo atteso, vincoli duri).
2. Elenca i file esistenti da toccare e i file nuovi da creare (nessun file "a caso").
3. Definisci l'ordine minimo di modifiche (piano minimo Karpathy: cambia solo quanto serve).
4. Per ogni modifica indica le dipendenze (cosa deve essere vero prima, cosa si rompe dopo).
5. Definisci la verifica concreta per ogni passo (node --check, import, test, log).
6. Emetti output SOLO come piano strutturato, niente codice ancora.

## Output atteso
JSON o markdown strutturato con: intent, file_da_toccare, ordine_passo, dipendenze_per_passo, verifica_per_passo, stima_tempo.

## Fonte ispiratrice (solo principi adattati, niente copia di codice)
- Principi Karpathy già incorporati in backend/amministratore/amministratore.js (blocchi righe 319-325, 685-696, 742-751): cambiamento minimo, soluzioni semplici, testa dopo ogni modifica, usa librerie esistenti, itera rapidamente.
- https://github.com/Kshitijpalsinghtomar/depth-skills (skills/ds-deep-think) — struttura di verifica a gate e ledger invarianti/break/risks, adattata alla verifica per passo.
