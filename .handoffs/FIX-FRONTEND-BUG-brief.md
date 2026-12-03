# FIX bug frontend — brief per LIA (2026-11-27)

Fonte: `.handoffs/FRONTEND-BUG-LIST.md` (11 voci da screenshot reale). Lavora SOLO su frontend/ ed Electron se serve, in quest'ordine di gravita':

ALTA:
1. Streaming chat appeso: resta "opencode al lavoro..." con bolla vuota anche quando `/api/tasks` segna il task `completed`. La vista deve chiudere lo stato quando il task finisce (polling/stato finale), bolla con risposta o errore visibile.

MEDIA:
2. Pannello PIPELINE vuoto: mostrare i passi reali del task in corso/ultimo task, o stato vuoto spiegato (non colonna muta).
3. Conversazioni duplicate "test task per registrazione" (stesso titolo e conteggio): deduplica in visualizzazione o in creazione.
4. Aggiunta file alla chat e selezione esplicita file da modificare: se non implementabile ora, sostituire il messaggio attuale con stato chiaro e disabilitato onesto (niente promesse finte).

BASSA:
5. Pulsante senza etichetta leggibile sotto "Nuova conversazione": etichetta testuale.
6. Tag "fallback Nemotron" poco chiaro: testo comprensibile per l'utente.
7. Messaggio di divieto modifica server 5000 invasivo in chat: spostarlo fuori dal corpo messaggio (banner/avviso UI).
8. Input task generico: aggiungere 2-3 esempi cliccabili.
9. Zone vuote del layout: ridurre gli spazi morti, contenuti utili o layout piu' compatto.

Regole estetiche (vincolanti): niente gradienti viola/blu, niente glassmorphism, niente hover:scale, niente emoji come icone, niente glow, niente statistiche finte. Screenshot prima/dopo obbligatori come prova.

VINCOLI ASSOLUTI:
- NON riavviare/killare il server LIA porta 5000 (ci pensa l'orchestratore).
- Backup prima delle modifiche; modifiche tenute solo se: test verdi + differenza pixel screenshot >2% (oppure review >=4,5 con pixel >0,5%). Se non passa, rollback SOLO dal backup di questo giro.
- Lavoro solo modelli NVIDIA; Zen solo amministrazione. Rispondi in italiano, niente emoji.
- Report finale SOLO con prove: file modificati, test eseguiti con output, screenshot prima/dopo con percorso. Mai "fatto" senza prova; se bloccato, dillo.
