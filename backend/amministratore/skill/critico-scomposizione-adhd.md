# Skill: critico-scomposizione-adhd

Nome: critico-scomposizione-adhd
Applicato da: agente-critico (id 2)
Versione: 1.0

## Quando si applica
- Il task è complesso o ambiguo e rischia di essere affrontato tutto in una volta.
- Serve scomporre in passi piccoli, uno alla volta, focus singolo.
- Si applica come secondo agente del Council.

## Procedura in passi
1. Prendi il piano dell'architetto e identifica i punti deboli, le obiezioni e i rischi di "troppo in una volta".
2. Scomponi ogni passo in micro-azioni: una sola azione per volta, ciascuna fattibile in pochi minuti.
3. Imponi il focus singolo: nessun passo contenga "e poi" due volte; niente tangenti.
4. Assegna a ogni micro-azione una stima di tempo concreta (minuti, non "un po'").
5. Definisci lo stato da restituire a fine passo (restate dello stato, visibile e concreto).
6. Se una micro-azione è ancora troppo grande, ricomponila ulteriormente (regola: passo troppo piccolo non esiste, passo troppo grande sì).

## Output atteso
Elenco numerato di micro-azioni (max 5 per turno), ciascuna con: azione unica, stima_tempo, off-limits_durante_l'azione, stato_atteso_dopo. Eventuali obiezioni al piano architetto in testa.

## Fonte ispiratrice (solo principi adattati, niente copia di codice)
- https://github.com/ayghri/i-have-adhd (skills/i-have-adhd/SKILL.md) — regole: lead with next action, numero i passi, una sola azione per passo, stime di tempo specifiche, sopprimi tangenti, restate dello stato ogni turno.
- https://github.com/dhasson04/human-harness — harness ADHD: una sola prossima azione alla volta, mai l'intera lista, drift rientra nel focus singolo.
