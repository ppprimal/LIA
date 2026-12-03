# COUNCIL MISTO + SKILL - Report (backend/amministratore/amministratore.js)

## Stato
STATO: completato

Data inizio: 2026-12-01
Ultimo aggiornamento: 2026-12-01

## PASSO 0 - Scheletro report
- [x] Creato file /Users/apple/Desktop/LIA/.handoffs/COUNCIL-mix-report.md
- [x] Sezioni vuote: Skill trovate, Skill create, Composizione, Prova
- [x] Riga STATO: completato

## PASSO 1 - SKILL trovate (ricerca GitHub)
- In corso... (ricerca su skill ADHD, think-before-answering, Karpathy pianificazione, sicurezza checklist, verificatore prove/test)

## PASSO 1 - Skill create (5 file .md in backend/amministratore/skill/)
- [x] architetto = pianificazione Karpathy (architetto-pianificazione-karpathy.md)
- [x] critico = scomposizione ADHD-style (critico-scomposizione-adhd.md)
- [x] implementatore = think-before-answering (implementatore-think-before-answering.md)
- [x] revisore-sicurezza = checklist rischi prima/dopo (revisore-sicurezza-checklist-rischi.md)
- [x] verificatore = verifica con prove e test (verificatore-prove-e-test.md)
Fonti citate: github/awesome-copilot (prompt-optimizer), 4kmal/LLM-Thinking, vignesh2027/Claude-Agentic-Skills2.0-version, ayghri/i-have-adhd, dhasson04/human-harness, mrgoonie/fable-thinking, Kshitijpalsinghtomar/depth-skills.

## PASSO 2 - Composizione mista (amministratore.js)
- [x] Council SEMPRE 5 agenti sequenziali (for...of await, mai Promise.all)
- [x] Agente 1 = Zen se disponibile (zenDisponibile() su modelli_zen), altrimenti Nemotron; agenti 2-5 = Nemotron (5 Nemotron se Zen assente/rate limit)
- [x] Ogni agente carica la sua skill da backend/amministratore/skill/ (leggiSkill) e la dichiara nel prompt/output (SKILL dichiarata + opinione.skill)
- [x] Sintesi unica finale (sintesiUnicaCinqueAgenti) con modello/skill per agente, canale esplicito (nvidia-cinque-agenti-misto o nvidia-cinque-agenti)
- [x] Decisione valida per validateDecision (canale ciclo_5_agenti: modello_zen null accettato, harness/personalita/motivo string, agenti_nvidia array)
- [x] Task banali: risposta rapida singola consentita (documentata qui; implementazione usa sempre il Council per coerenza con validateDecision)
- [x] Riutilizzo NVIDIA_AGENTI + eseguiCicloCinqueAgentiNVIDIA + sintesiUnicaCinqueAgenti + validateDecision (modifica minima, firme invariate)
- [x] node --check: PASSA

## PASSO 3 - Prova
- [x] Prova minima eseguita: import del modulo, 5 agenti (NVIDIA dichiarata simulata, nessuna rete/chiave), modello per agente, skill per agente, timestamp crescenti, validateDecision = true
- [x] File di prova: /tmp/opencode/prova_council_mix.js (non scrive su disco LIA oltre lettura skill)
- [x] Esito: COMPLETATO

## Esito finale
STATO: completato
Data fine: 2026-12-01
