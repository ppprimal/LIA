# Report delega — PEC recap (LIA esecutore delegato)

Data: 2026-11-20
Ambito: solo verifica esistenza percorsi + documentazione operativa. Nessun accesso a portali PEC/webmail, nessuna lettura o estrazione di credenziali/password, nessun segreto in output.

## 1) Esito verifica esistenza (solo nomi/percorsi, mai valori)

Percorsi richiesti — esistenza verificata con `ls`:

| Percorso | Esiste | Contenuto rilevante (soli nomi) |
|---|---|---|
| `/Users/apple/Desktop/LIA/database_skills` | Sì | `ingest.py`, `query_skills.py`, `manifest.json`, `ingest.log`, `verify.txt`, `chroma/`, `__pycache__/` |
| `/Users/apple/Desktop/LIA/database_vault` | Sì | `build_keywords.py`, `build_vault.py`, `ingest_*.py`, `loop2_*.py`, `test_domande.py`, `chroma` (symlink), `__pycache__/` |
| `/Users/apple/.lia` | Sì | `continue-config.yaml`, `router-workspace/`, `workspaces/` |

Ricerca mirata (solo nomi di file, con `find`/`grep -l`, esclusi `node_modules` e `.git`) per pattern `*cred*`, `*password*`, `*token*`, `*secret*`, `*apikey*`, `*api_key*`, `.env`, `*keychain*`:

- **Nessun file con nome credenziale** trovato in `/Users/apple/Desktop/LIA/database_skills`.
- **Nessun file con nome credenziale** trovato in `/Users/apple/Desktop/LIA/database_vault`.
- **Nessun file con nome credenziale** trovato in `/Users/apple/.lia` (a livello di nomi file; la ricerca content-based ha restituito solo file di librerie/`.git` e documentazione, mai valori).

Nota: non è stato letto alcun contenuto di file potenzialmente sensibile. La verifica si è fermata ai nomi/percorsi, come richiesto. Non è stata stabilita l'esistenza di uno "skill vault credenziali" dedicato nei tre percorsi: essi contengono codice di indicizzazione/ingest, non uno store di credenziali PEC.

## 2) Schema operativo semplice — step eseguiti da LIA quando invocata

1. **Ricezione task** — acquisisce la richiesta dell'utente e ne estrae obiettivo, vincoli e ambito (cosa è consentito e cosa è vietato).
2. **Routing harness** — determina il percorso di esecuzione (agente/harness deputato, contesto di lavoro e workspace, eventuale delega a sub-agent indipendenti).
3. **Caricamento skill** — individua e carica le skill pertinenti al task (es. `lia-core`, `terminale`), leggendo solo le istruzioni necessarie.
4. **Esecuzione tool** — compie azioni concrete con gli strumenti disponibili (terminale, file, ricerca), rispettando i vincoli e fermandosi prima di operazioni non autorizzate.
5. **Verifica** — controlla l'esito reale delle operazioni (esistenza file, esito comandi, coerenza con i vincoli), senza dare per scontato il successo.
6. **Recap / handoff** — produce il riepilogo finale e, se serve, passa lo stato all'utente o a un altro agente con path, esiti e prossimi passi.

## 3) Template recap PEC (vuoto)

| Casella | Data | Mittente | Oggetto | Urgenza | Azione |
|---|---|---|---|---|---|
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

Legenda: `Casella` = indirizzo/casella PEC di riferimento; `Data` = data ricezione; `Mittente` = mittente; `Oggetto` = oggetto del messaggio; `Urgenza` = bassa/media/alta; `Azione` = azione da intraprendere. Template intenzionalmente vuoto: nessun dato reale inserito.

## 4) Cosa manca per l'accesso reale

- **Login manuale da parte dell'utente**: accesso al portale PEC/webmail con credenziali proprie, digitazione diretta da parte dell'utente (nome utente + password + eventuale OTP/2FA).
- LIA **non può** effettuare login, né usare o estrarre credenziali/password: questo task si ferma prima di qualsiasi accesso a portali.
- Una volta effettuato l'accesso manuale dall'utente, l'eventuale lettura della posta e la compilazione del template andranno fatte nella sessione autorizzata dall'utente, sempre senza esporre segreti.

## Stato

- Nessun accesso a portali PEC/webmail: **non eseguito** (blocco volontario per vincolo).
- Nessuna credenziale letta, usata o mostrata: **confermato**.
- File generato in questa workspace, come richiesto.
