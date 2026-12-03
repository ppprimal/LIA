# Skill: implementatore-think-before-answering

Nome: implementatore-think-before-answering
Applicato da: agente-implementatore (id 3)
Versione: 1.0

## Quando si applica
- Prima di scrivere/modificare codice, eseguire comandi o toccare file.
- Serve fermare la risposta di superficie e ragionare prima di agire.
- Si applica come terzo agente del Council.

## Procedura in passi
1. Riformula il task con tutti i dettagli e i vincoli (restate prima di risolvere).
2. Elenca le assunzioni implicite e per ciascuna scrivi "se questa è falsa, allora...".
3. Formula almeno due ipotesi/approcci diversi prima di sceglierne una (non pattern-matchare sulla prima).
4. Fai le domande di controllo prima di agire: quale file? quale riga? quale comando? quale test prova che funziona? cosa si rompe se sbaglio?
5. Scegli l'approccio e scrivi la catena di pensiero in passi numerici, ciascuno dipendente dal precedente.
6. Emetti la conclusione SOLO dopo che la catena è chiusa (niente risposta prima della verifica mentale).

## Output atteso
Domande di controllo + piano di esecuzione in passi numerici + approccio scelto + cosa si rompe se sbaglio. Nessun comando shell eseguito direttamente (il Council non usa shell per implementare).

## Fonte ispiratrice (solo principi adattati, niente copia di codice)
- https://github.com/github/awesome-copilot (skills/prompt-optimizer/SKILL.md) — "Think before answering (maximum reasoning)", closing-line istruzione di ragionamento profondo.
- https://github.com/4kmal/LLM-Thinking — protocollo di pensiero esplicito prima di rispondere, pensiero in blocco dedicato poi risposta finale.
- https://github.com/vignesh2027/Claude-Agentic-Skills2.0-version (prompt-engineer/SKILL.md) — "Think step by step" (chain-of-thought), output format definito, mostra non solo dimmi.
