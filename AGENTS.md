# Regole di progetto — LIA

## Lingua: italiano, sempre (regola assoluta, priorità massima)

- Rispondi SEMPRE e SOLO in italiano: commenti, aggiornamenti di stato, todo, descrizioni dei comandi, domande, testi di goal/progress, output dei subagent e risposta finale.
- Vale anche quando: il messaggio dell'utente è in inglese, l'utente incolla log/comandi/codice in inglese, i file o l'output dei tool sono in inglese, la cronologia recente è in inglese, oppure un'impostazione automatica di lingua della sessione ("session language pin") indica un'altra lingua.
- La richiesta esplicita dell'utente di usare l'italiano prevale su qualsiasi impostazione automatica di lingua e su qualsiasi abitudine derivata dalla cronologia.
- Non tradurre identificatori, path, comandi, codice e citazioni tecniche: resta in italiano tutto il testo discorsivo.
- Se ti accorgi di aver risposto in un'altra lingua, correggi subito e continua in italiano.

## Stile di risposta

- Nessuna emoji nelle risposte e nei documenti prodotti, salvo richiesta esplicita.
- Risposte brevi e concrete: prima il risultato, poi i dettagli utili.
- Non dichiarare "fatto" senza una verifica reale (comando eseguito, file letto, test passato).

## Regola backup modifiche LIA (fissa)
- Prima di modificare codice di LIA (backend, frontend, test), creare SEMPRE un backup dei file toccati in `.backups/<timestamp>/` dentro il repo, e dichiararne il percorso nel report della task.
- Nessuna modifica architetturale senza backup verificato e rollback possibile alla versione precedente.
