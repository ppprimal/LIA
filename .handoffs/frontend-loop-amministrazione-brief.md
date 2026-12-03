# Brief: loop frontend sotto Amministratore economico (vincolo utente permanente)

Vincolo: il frontend è gestito da LIA IN LOOP tutto il giorno. Muse (giudice) deve fare pochissimo: pura amministrazione/delega. Se il giudice viene chiamato a pioggia, i crediti si esauriscono: è un difetto, non un dettaglio.

## Da fare (dopo/coerente con frontend-fix Fase 1-2)
1. Tetto giudice: in backend/amministratore/council.js aggiungi budget giornaliero configurabile `GIUDICE_MAX_GIORNO` (env, default 20 chiamate/giorno). `deveCoinvolgereGiudice` restituisce false se il budget del giorno è esaurito (conta da supervisioni tier='giudice' con timestamp odierno), loggando `giudice_budget_esaurito` in decisions.jsonl. L'audit a campione 10% resta ma conta nel budget.
2. Loop frontend (tools/frontend_loop_v5.py): la valutazione/redesign dei cicli passa dall'Amministratore: worker e review = modelli Zen/NVIDIA a rotazione (mai lo stesso harness/modello per eseguire e valutare lo stesso ciclo); il council (council.js) decide sui casi ambigui; il giudice Muse SOLO via gate+budget. Il gate pixel resta il giudice deterministico di prima istanza.
3. Contabilità: ogni ciclo del loop registra in supervisioni (o nel cycle_N.json) tier usati e token_stimati per tier; report giornaliero leggibile nel frontend-fix-report o file dedicato: chiamate giudice oggi, budget residuo, cicli tenuti/respinti.
4. Test ermetici: budget esaurito → no giudice anche con stakes alta (ma log esplicito); budget disponibile + consenso basso → giudice sì; conteggio giornaliero corretto. Suite in run combinata verdi.
5. Il loop NON si ferma per questa integrazione: se serve riavvio del loop, scrivilo nel report e fermati (riavvia solo l'orchestratore/utente).

## Vincoli soliti
Mai riavviare il server LIA. Report incrementale in .handoffs/frontend-loop-amministrazione-report.md. Niente install su disco interno.
