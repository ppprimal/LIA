# Brief per LIA — Pipeline salvati Instagram + YouTube fino al gate login (delegato)

VINCOLO ASSOLUTO: nessuna password/credenziale deve esserti passata o essere usata da te. Non fare login per conto dell'utente, non estrarre cookie, non salvare credenziali in skill o file. I tuoi precedenti (report instagram-precedenti) mostrano download automatici sempre falliti con `feedback_required`: non ripetere quel metodo headless.

Task (prepara tutto, fermati al gate):
1. Instagram: crea lo script di ingest `database_vault/ingest_instagram.py` (venv LIA) che accetta UNA di queste sorgenti locali e indicizza soli metadati testuali redatti fail-closed in collection `vault_instagram` (store `database_vault/chroma`, embedding embeddinggemma-2:740m):
   a. Export Meta scaricato dall'utente in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` (ZIP o cartella con JSON dei Salvati);
   b. File di sessione Instaloader generato DALL'UTENTE con login interattivo sul suo terminale (lo script lo usa solo se già presente in percorso indicato dall'utente; non deve mai chiedere/gestire password).
   Se nessuna sorgente presente: script pronto, collection NON creata vuota, exit con messaggio chiaro.
2. YouTube salvati: stessa struttura con `database_vault/ingest_youtube.py` → collection `vault_youtube`: sorgenti accettate = export Google Takeout (cronologia/playlist Watch Later in JSON/HTML) o file generato dall'utente; metadati testuali (titolo, canale, data) redatti. Nessun download video in questa fase, nessun cookie.
3. Aggiorna `/Users/apple/Desktop/LIA/.handoffs/instagram-blocker.md`: sostituisci il blocker generico con le istruzioni operative per l'utente (una sola azione: export Meta oppure login interattivo Instaloader da terminale proprio; per YouTube: Google Takeout) e il comando LIA da lanciare dopo.
4. Test a secco degli script con un file campione sintetico (nessun dato reale): devono creare record corretti in una collection di test o in dry-run senza sporcare i vault reali.
5. Non riavviare il server LIA.

Consegna: script creati, esito test a secco, blocker aggiornato, UNA azione utente richiesta scritta chiaramente.
