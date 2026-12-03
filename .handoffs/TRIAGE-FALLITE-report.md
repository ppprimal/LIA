# TRIAGE-FALLITE Report

**Task:** TASK TRIAGE-TASK-FALLITE (priorita bassa)
**Generato:** 2026-12-03
**Server LIA:** non toccato, non riavviato, non ucciso (direttiva assoluta rispettata).

## Fonti esaminate
- `database_vault/task_outcomes.jsonl` (40 righe, storia recente del 2026-12-02)
- `.handoffs/` (report e brief di storia recente)
- Artefatto gate: `database_vault/task_outcomes.json` rigenerato dal jsonl (40 voci)

## Contei (cancello deterministico)
| Categoria | Conteggio |
|---|---|
| Totale esiti in `task_outcomes.jsonl` | 40 |
| `completed` (successo) | 40 |
| FAILED / incompleti | 0 |
| Classe (a) rifacibili da LIA da sole | 0 |
| Classe (b) serve l'utente | 0 |
| Classe (c) obsolete/superate | 0 |

## Esito del triage
Non sono state trovate task FALLITE o incomplete nella storia recente. Tutte le 40 task registrate hanno `stato: completed`.
Di conseguenza non esiste alcuna task da mettere in coda.

## Lista coda classe (a) - ordinata per facilita
(Vuota: nessuna task fallita/incompleta da ri-eseguire in questa sessione.)

## Classificazione per classe
- **(a) Rifacibili da LIA da sole, piccole, senza utente:** nessuna voce.
- **(b) Serve l'utente (dispositivi, account, decisioni):** nessuna voce.
- **(c) Obsolete/superate:** nessuna voce.

## Motivazioni per voce (task_outcomes.jsonl)
| taskId | sessionId | stato | durata | harness | motivazione |
|---|---|---|---|---|---|
| task_impl-persistenza-esiti | implementazione | completed | 0 ms | opencode | Completa, nessun errore. |
| task_1796251374650_i7yqnz | stage0-integration-1796251374402 | completed | 52769 ms | opencode | Completa, nessun errore. |
| task_1796251389775_co7ms9 | stage0-integration-1796251389691 | completed | 53871 ms | opencode | Completa, nessun errore. |
| task_1796251404869_shyq3f | stage0-integration-1796251404791 | completed | 54630 ms | opencode | Completa, nessun errore. |
| task_1796251419954_yf82vy | stage0-integration-1796251419881 | completed | 60363 ms | opencode | Completa, nessun errore. |
| task_1796251435040_7sj0nv | stage0-integration-1796251434964 | completed | 52123 ms | opencode | Completa, nessun errore. |
| task_1796251480432_9wksjx | stage0-integration-1796251480356 | completed | 56112 ms | opencode | Completa, nessun errore. |
| task_1796251665115_dnr1j2 | stage0-integration-1796251664666 | completed | 55883 ms | opencode | Completa, nessun errore. |
| task_1796251450124_1s2hev | stage0-integration-1796251450048 | completed | 272088 ms | opencode | Completa, nessun errore. |
| task_1796251680312_lbr9jv | stage0-integration-1796251680150 | completed | 59072 ms | opencode | Completa, nessun errore. |
| task_1796251695757_mwccfj | stage0-integration-1796251695400 | completed | 52079 ms | opencode | Completa, nessun errore. |
| task_1796251711111_2fzefp | stage0-integration-1796251710880 | completed | 53466 ms | opencode | Completa, nessun errore. |
| task_1796251726229_knxiun | stage0-integration-1796251726129 | completed | 55463 ms | opencode | Completa, nessun errore. |
| task_1796251756487_rs6i47 | stage0-integration-1796251756352 | completed | 53835 ms | opencode | Completa, nessun errore. |
| task_1796251771621_so4a17 | stage0-integration-1796251771513 | completed | 55870 ms | opencode | Completa, nessun errore. |
| task_1796251741335_sc4bzv | stage0-integration-1796251741245 | completed | 115163 ms | opencode | Completa, nessun errore. |
| task_1796251465340_vs41cn | stage0-integration-1796251465141 | completed | 771355 ms | aider | Completa, nessun errore. |
| task_1796252751665_yr0wv0 | stage0-integration-1796252751471 | completed | 57171 ms | opencode | Completa, nessun errore. |
| task_1796252766790_xy736v | stage0-integration-1796252766695 | completed | 56039 ms | opencode | Completa, nessun errore. |
| task_1796252781879_vhn2g0 | stage0-integration-1796252781805 | completed | 58585 ms | opencode | Completa, nessun errore. |
| task_1796252796963_n7g0i3 | stage0-integration-1796252796886 | completed | 55535 ms | opencode | Completa, nessun errore. |
| task_1796252812213_8p9dr9 | stage0-integration-1796252811992 | completed | 58682 ms | opencode | Completa, nessun errore. |
| task_1796252842460_od00a1 | stage0-integration-1796252842354 | completed | 56852 ms | opencode | Completa, nessun errore. |
| task_1796252857823_611y76 | stage0-integration-1796252857478 | completed | 52266 ms | opencode | Completa, nessun errore. |
| task_1796252827336_5li4oy | stage0-integration-1796252827232 | completed | 196675 ms | opencode | Completa, nessun errore. |
| task_1796252918385_c4saff | chroma-densita1 | completed | 146808 ms | opencode | Completa, nessun errore. |
| task_1796252913245_rqif50 | ricerca-massiva1 | completed | 182059 ms | opencode | Completa, nessun errore. |
| task_1796252919188_0iz5g9 | council-audit1 | completed | 146929 ms | opencode | Completa, nessun errore. |
| task_1796253493125_4odclq | impl-stelle1 | completed | 334089 ms | opencode | Completa, nessun errore. |
| task_1796253732838_1r1hzi | frontend-redo1 | completed | 259202 ms | opencode | Completa, nessun errore. |
| task_1796254454790_60zb55 | stage0-integration-1796254454605 | completed | 56470 ms | opencode | Completa, nessun errore. |
| task_1796254469971_9m5hg5 | stage0-integration-1796254469848 | completed | 50443 ms | opencode | Completa, nessun errore. |
| task_1796254485094_55wsep | stage0-integration-1796254484991 | completed | 55507 ms | opencode | Completa, nessun errore. |
| task_1796254500289_d9m3zo | stage0-integration-1796254500117 | completed | 53680 ms | opencode | Completa, nessun errore. |
| task_1796253734209_9pw5rp | intent-chroma1 | completed | 360859 ms | opencode | Completa, nessun errore. |
| task_1796253734108_tq0j2i | live-mode1 | completed | 931484 ms | aider | Completa, nessun errore. |
| task_1796254818084_ovvxt8 | prova-contesto1 | completed | 59215 ms | opencode | Completa, nessun errore. |
| task_1796253734298_rhfo5h | sanifica-chroma1 | completed | 199259 ms | opencode | Completa, nessun errore. |
| task_1796255180309_vtd42s | prova-contesto1 | completed | 62838 ms | opencode | Completa, nessun errore. |
| task_1796254261634_0w8o21 | verifica-contesto1 | completed | 1042412 ms | opencode | Completa, nessun errore. |

## Riscontro incrociato `.handoffs/`
I file citati nello scambio (`cora_v2_briefs.md`, `v2_ui_audit.md`, `subagent_5_chats.md`) non risultano presenti in `.handoffs/`. I report presenti documentano degradazioni sistemiche (timeout bridge, worker ucciso a 300s, rate limit modelli Zen) ma non singole task con esito fallito/incompleto da triage.

## Conclusione
Storia recente pulita: 40/40 task completate, zero fallite, zero incomplete. Non e' necessario rimettere in coda alcuna task.
