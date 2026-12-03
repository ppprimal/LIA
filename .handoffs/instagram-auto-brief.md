# Brief: accesso Instagram automatizzato (stile PEC) + ingest

Obiettivo: script macOS che accede a Instagram in autonomia usando credenziali
conservate SOLO nel Portachiavi macOS dell'utente (mai in chiaro su file, mai
in chat, mai passate a LIA). Sessione riutilizzabile per ingest dei contenuti
propri dell'utente in LIA.

## Vincoli assoluti
- Nessuna credenziale in chiaro in file di testo, log, report o codice.
- Password mai stampata (log redatti; non loggare mai i valori letti).
- Login automatico dei soli campi utente/password; 2FA/checkpoint restano
  manuali nella finestra visibile (lo script aspetta e rileva il login riuscito).
- Solo contenuti dell'account proprietario (post salvati/profilo proprio).

## Specifica
1. Script principale: `/Users/apple/Desktop/LIA/tools/instagram_session.py`
   - Legge utente/password da Portachiavi macOS via subprocess:
     `security find-generic-password -s LIA-IG -a <utente> -w` — l'utente è
     letto da variabile d'ambiente `LIA_IG_USER` o da file
     `~/.config/lia/instagram_user.txt` (solo username, niente password).
   - Se la voce Portachiavi manca: esce con messaggio chiaro e istruzioni
     (comando esatto per crearla), exit code dedicato.
   - Playwright (venv del progetto `/Users/apple/Desktop/LIA/.venv`) Chromium
     VISIBILE (headful), apre https://www.instagram.com/accounts/login/,
     compila i campi, invia; attende fino a 300s che l'utente completi
     eventuale 2FA/codice; salva storage_state in
     `~/Library/Application Support/LIA/instagram_state.json` (chmod 600).
   - Flag `--headless-check`: verifica se la sessione salvata è ancora valida
     (apre home, controlla presenza login) e stampa SOLO esito booleano.
2. `run.sh` wrapper in tools/: attiva venv, lancia lo script.
3. Test automatizzabili SENZA credenziali reali: test che (a) senza voce
   Portachiavi lo script esce col codice dedicato e messaggio giusto;
   (b) parsing utente da file; (c) nessun segreto nei log (grep sui log di test).
   Mettili in `/Users/apple/Desktop/LIA/test/test-instagram-session.py` (o .js
   secondo convenzione repo — guarda i test esistenti) ed eseguili.
4. NON fare ingest ora (server LIA giù, Chroma non scrivibile): lascia un
   TODO documentato nello script per la fase ingest (Instaloader con sessione
   salvata → export locale → vault_instagram).

## Report
Scrivi `/Users/apple/Desktop/LIA/.handoffs/instagram-auto-report.md` con:
file creati, come funzionano, esiti test eseguiti (comandi reali e output),
istruzioni residue per l'utente (creazione voce Portachiavi), rischi noti
(checkpoint Instagram, rate limit). Mai riavviare il server LIA.
