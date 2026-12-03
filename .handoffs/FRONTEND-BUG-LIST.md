# Bug List Frontend LIA

Fonte: screenshot frontend LIA (http://127.0.0.1:5000) + sintomi segnalati dall'utente nella app Electron.

## BUG VISIVI

- Conversazioni duplicate "test task per registrazione" (due voci identiche con stesso titolo e stesso conteggio task) - elemento: lista sidebar CONVERSAZIONI - gravita: media
- Pulsante senza etichetta leggibile (simbolo punto interrogativo / OK) sotto "Nuova conversazione" - elemento: sidebar - gravita: bassa
- Ampie zone vuote nell'interfaccia (spazi bianchi estesi tra sidebar, chat e area destra) - elemento: layout generale - gravita: bassa

## ERRORI FUNZIONALI VISIBILI

- Streaming chat bloccato su "opencode al lavoro..." con bolla di risposta vuota anche dopo il completamento del task - elemento: header messaggio / bolla chat - gravita: alta
- Pannello PIPELINE completamente vuoto - elemento: colonna destra PIPELINE - gravita: media

## DA IMPLEMENTARE

- Aggiunta file alla chat (messaggio attuale: "non hai aggiunto alcun file alla chat che richieda modifiche") - elemento: area chat / input file - gravita: media
- Selezione esplicita dei file da modificare e delle nuove attività da svolgere (l'agente aspetta indicazione) - elemento: area chat / riepilogo - gravita: media

## DA MIGLIORARE/CORREGGERE

- Stato "fallback Nemotron" poco chiaro per l'utente - elemento: tag sotto il messaggio dell'agente - gravita: bassa
- Messaggio di divieto assoluto di modificare il server LIA sulla porta 5000 visualizzato in modo invasivo nella chat - elemento: corpo messaggio chat - gravita: bassa
- Input task generico "Descrivi il task... LIA assegna l'ambiente e lo esegue in streaming" senza esempi o suggerimenti - elemento: input in basso - gravita: bassa
- Ampie zone vuote nell'UI da ridurre o riempire con contenuti utili - elemento: layout generale - gravita: bassa
