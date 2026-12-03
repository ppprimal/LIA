# Report: perché LIA dichiara completed/done senza artefatti

## Verdetto

La causa è nel backend, non solo nel modello: in [backend/server.js](/Users/apple/Desktop/LIA/backend/server.js) il passaggio a `done` è condizionato quasi esclusivamente al fatto che il runner restituisca una **stringa di testo non vuota**. Non esiste, nella catena `task -> runner -> done`, alcun controllo post-esecuzione su esistenza/modifica dei file dichiarati, su exit code del processo, su numero/esito delle `tool_calls`, o su prove esterne (es. URL/commit/risultati GitHub). Se il modello scrive «ho creato il file» o «ho cercato su GitHub» senza chiamare alcun tool, quel testo viene salvato come risposta dell'assistente, riassunto come risultato, scritto nell'handoff e infine emesso come `done`.

La regola di progetto in [AGENTS.md:15](/Users/apple/Desktop/LIA/AGENTS.md:15) («Non dichiarare "fatto" senza una verifica reale») non è tradotta in codice: nessuno dei file ispezionati legge `AGENTS.md` né implementa una verifica equivalente prima di `done`.

## 1) Catena task -> runner -> done

### 1.1 `POST /api/task`: successo immediato, poi esecuzione in background

- La rotta risponde subito `success: true` con solo `taskId`/`recommendedHarness`, prima che qualunque agente abbia eseguito alcunché: [backend/server.js:1812-1825](/Users/apple/Desktop/LIA/backend/server.js:1812).
- Nello stesso momento viene trasmesso l'evento `user`: [backend/server.js:1828](/Users/apple/Desktop/LIA/backend/server.js:1828). Questo evento, da solo, basta a far comparire il task come `completed` in `GET /api/tasks` (vedi 1.5).
- Decide/Stage0 girano «fire-and-forget» in background ([backend/server.js:1830-1832](/Users/apple/Desktop/LIA/backend/server.js:1830)); la scelta finale dell'harness è `d?.harness || fallbackHarness` ([backend/server.js:1879](/Users/apple/Desktop/LIA/backend/server.js:1879)).
- L'esecuzione reale è accodata a `conv.queue` ([backend/server.js:1919](/Users/apple/Desktop/LIA/backend/server.js:1919)) e invoca un runner tramite la mappa `RUNNERS`.

### 1.2 I runner di `server.js` non sono `backend/harness/runner.js`

- `server.js` importa `comandoWorker` da `./harness/runner` ([backend/server.js:9](/Users/apple/Desktop/LIA/backend/server.js:9)), ma nel file quel simbolo non viene mai chiamato: l'unica occorrenza è l'import stesso.
- La mappa usata davvero è `RUNNER_IMPLS`/`RUNNERS`, costruita su funzioni locali `runOpenCode`, `runAider`, `runHermes`, `runDsh`, `runVscode`, `runClaude`, `runCodex`, `runCopilot`: [backend/server.js:457-464](/Users/apple/Desktop/LIA/backend/server.js:457).
- Conseguenza: la semantica corretta di exit code presente in `runner.js` (vedi sezione 2.4) **non protegge** la catena principale `/api/task`, che usa invece `spawnStream`/spawn locali.

### 1.3 OpenCode: dal processo al testo finale

`runOpenCode` prova i modelli Zen in sequenza e restituisce il primo risultato «con output»: `if (result && result.trim()) return result;` ([backend/server.js:1300-1307](/Users/apple/Desktop/LIA/backend/server.js:1300)). Non c'è altro criterio.

In `runOpenCodeSingleModel`:

- Gli eventi JSON del processo vengono parsati riga per riga; `j.type === 'tool_use'` produce solo un evento UI `tool` e, in caso di errore del tool, salva il messaggio in `lastToolError`: [backend/server.js:1394-1398](/Users/apple/Desktop/LIA/backend/server.js:1394). Nessun contatore di tool chiamate riuscite viene conservato o restituito.
- `j.type === 'text'` assegna `finalText = j.part.text` ed emette i token: [backend/server.js:1399-1402](/Users/apple/Desktop/LIA/backend/server.js:1399).
- Alla chiusura del processo, `child.on('close', code => ...)` risolve con `{ code, out, err }` ([backend/server.js:1411-1418](/Users/apple/Desktop/LIA/backend/server.js:1411)); `attempt()` restituisce `{ finalText, code }` ([backend/server.js:1423-1424](/Users/apple/Desktop/LIA/backend/server.js:1423)).
- L'unico gate è: `if (!r.finalText.trim()) throw ...` ([backend/server.js:1432](/Users/apple/Desktop/LIA/backend/server.js:1432)). Il `code` viene usato solo dentro il messaggio di errore quando il testo è vuoto. Quindi: **exit code ≠ 0 con testo finale non vuoto = successo**; **tool in errore con testo finale non vuoto = successo** (`lastToolError` è consultato solo se il testo è vuoto, [backend/server.js:1428-1432](/Users/apple/Desktop/LIA/backend/server.js:1428)).
- Unica eccezione parziale: un evento `session.error` imposta `procErr` e fa rigettare il tentativo ([backend/server.js:1403-1406](/Users/apple/Desktop/LIA/backend/server.js:1403), [backend/server.js:1423](/Users/apple/Desktop/LIA/backend/server.js:1423)). Non è una verifica dell'artefatto: è un errore di sessione dichiarato dal processo stesso.

### 1.4 Altri harness: `spawnStream` ignora l'exit code

- `spawnStream` risolve **sempre** su `close`, qualunque sia il codice: `finish(resolve, { code, out, err })` ([backend/server.js:1281-1284](/Users/apple/Desktop/LIA/backend/server.js:1281)). Rigetta solo su spawn error, timeout duro o idle-stall.
- `runAider` attende `spawnStream` senza leggere `code` e si limita a estrarre la sezione `ANSWER`/testo e a rigettare se è vuota: [backend/server.js:1464](/Users/apple/Desktop/LIA/backend/server.js:1464), [backend/server.js:1482-1498](/Users/apple/Desktop/LIA/backend/server.js:1498). L'unico `fs.existsSync` coinvolto è **prima** dell'esecuzione, per scegliere i file da passare ad Aider ([backend/server.js:1440-1451](/Users/apple/Desktop/LIA/backend/server.js:1440)), non una verifica dell'esito.
- `runHermes`: `if (!full.trim()) throw` è l'unico controllo dopo lo spawn ([backend/server.js:1510-1515](/Users/apple/Desktop/LIA/backend/server.js:1510)).
- `runDsh` (DeepSeek): accumula `finalText` da eventi `text`/`final` o, in fallback, dal testo grezzo `rawPlain`; gli eventi tool vengono solo inoltrati alla UI con `emit('tool', ...)`; rigetta solo se il testo finale è vuoto: [backend/server.js:1602-1626](/Users/apple/Desktop/LIA/backend/server.js:1602). Nessuna prova che una ricerca (es. GitHub) sia davvero avvenuta.
- `runClaude`/`runCodex`/`runCopilot`/`runCn` (VS Code/Antigravity): destructurano solo `err` o nulla, scartano `code`, e rigettano solo su output vuoto (più pattern testuali di login per alcuni): [backend/server.js:1639-1652](/Users/apple/Desktop/LIA/backend/server.js:1639), [backend/server.js:1661-1671](/Users/apple/Desktop/LIA/backend/server.js:1661), [backend/server.js:1680-1690](/Users/apple/Desktop/LIA/backend/server.js:1680), [backend/server.js:1710-1715](/Users/apple/Desktop/LIA/backend/server.js:1710).

### 1.5 Da testo non vuoto a `done`, summary, handoff, archivio «success»

Nella coda di `/api/task`:

- Wrapper locale: `const out = await RUNNERS[harness](...); if (!out || !out.trim()) throw new Error('output vuoto'); return out;` ([backend/server.js:1928-1932](/Users/apple/Desktop/LIA/backend/server.js:1928)). È l'ultima «verifica» prima del successo, ed è puramente testuale.
- Appena il runner restituisce, il testo viene salvato come messaggio `assistant`: [backend/server.js:1980](/Users/apple/Desktop/LIA/backend/server.js:1980).
- Eventuali blocchi di codice **presenti nel testo** vengono archiviati con `outcome: 'success'` hard-coded, senza eseguire il codice né controllare che esista un file: [backend/server.js:1981-1985](/Users/apple/Desktop/LIA/backend/server.js:1981). Un blocco di codice allucinato nel testo diventa quindi un record «success» nell'archivio script. Lo stesso pattern è ripetuto nei due fallback: [backend/server.js:2002-2006](/Users/apple/Desktop/LIA/backend/server.js:2002), [backend/server.js:2026-2030](/Users/apple/Desktop/LIA/backend/server.js:2026).
- `attachSummary` chiama `buildStructuredSummary(task, full, harnessUsed)` e, se il risultato è `null`, ritorna `null` senza bloccare nulla: [backend/server.js:1933-1942](/Users/apple/Desktop/LIA/backend/server.js:1933). Il chiamante ignora il `null` e prosegue comunque verso handoff e `done`: [backend/server.js:1986-1989](/Users/apple/Desktop/LIA/backend/server.js:1986).
- `handoffOnSuccess` chiama `writeSessionHandoff` e in caso di errore di scrittura si limita a un `console.error` ([backend/server.js:1943-1949](/Users/apple/Desktop/LIA/backend/server.js:1943)); il chiamante non ne controlla l'esito.
- Emissione finale, senza ulteriori condizioni: `emit('done', { text: full, harness: finalHarness, fallback: false, ... })` ([backend/server.js:1989](/Users/apple/Desktop/LIA/backend/server.js:1989)). I fallback Aider/OpenCode emettono `done` con la stessa identica assenza di verifiche: [backend/server.js:2010](/Users/apple/Desktop/LIA/backend/server.js:2010), [backend/server.js:2034](/Users/apple/Desktop/LIA/backend/server.js:2034).

### 1.6 `GET /api/tasks`: «completed» dal solo evento di avvio

`app.get('/api/tasks')` costruisce lo stato così: per ogni evento `user` presente nella sessione, emette `status: 'completed'` ([backend/server.js:2362-2370](/Users/apple/Desktop/LIA/backend/server.js:2362)). Non guarda eventi `done`/`error`, non guarda l'esito del runner: **un task appena inviato — anche se poi fallisce — è già «completed» in questa vista**.

### 1.7 Rotte secondarie con lo stesso schema (o peggio)

- **`/api/task/tree` / `executeTreeTask`**: l'errore del runner viene inghiottito (`catch { rawResult = ''; }`, [backend/server.js:1776-1782](/Users/apple/Desktop/LIA/backend/server.js:1776)); con risultato vuoto il summary è `null` e il nodo è marcato `degraded: true` ([backend/server.js:1784-1787](/Users/apple/Desktop/LIA/backend/server.js:1784)), ma l'evento `tree ... status: 'done'` viene emesso **incondizionatamente** ([backend/server.js:1793](/Users/apple/Desktop/LIA/backend/server.js:1793)) e la rotta risponde `res.json({ success: true, tree })` ([backend/server.js:2297-2302](/Users/apple/Desktop/LIA/backend/server.js:2297)). Persino il fallimento totale del runner produce HTTP «success».
- **`/api/loop`**: ogni iterazione salva `result` testuale senza verifiche e la rotta chiude con `res.json({ success: true, ... })` se nessun runner ha rigettato ([backend/server.js:2324-2327](/Users/apple/Desktop/LIA/backend/server.js:2324), [backend/server.js:2347-2356](/Users/apple/Desktop/LIA/backend/server.js:2347)).
- **`/api/task/execute-decision`** (rotta amministratore): dopo `full = await runner(...)` ([backend/server.js:2099](/Users/apple/Desktop/LIA/backend/server.js:2099)), registra subito l'esito del modello come `'successo'` ([backend/server.js:2101-2107](/Users/apple/Desktop/LIA/backend/server.js:2101)) — prima di summary, persistenza e `done`, e senza alcun controllo su artefatti o tool. Poi ripete lo schema push-message/archivio-`success`/`done` senza verifiche: [backend/server.js:2109-2118](/Users/apple/Desktop/LIA/backend/server.js:2109).
  - Anomalia collaterale (lettura statica): in questa rotta vengono chiamati `attachSummary` e `handoffOnSuccess` ([backend/server.js:2115-2116](/Users/apple/Desktop/LIA/backend/server.js:2115)), ma entrambi sono definiti **solo** dentro la closure di `/api/task` ([backend/server.js:1933](/Users/apple/Desktop/LIA/backend/server.js:1933), [backend/server.js:1943](/Users/apple/Desktop/LIA/backend/server.js:1943)); nessuna definizione omonima esiste a livello di modulo. Nel percorso felice ci si attende quindi un `ReferenceError` catturato dal `catch` a [backend/server.js:2121](/Users/apple/Desktop/LIA/backend/server.js:2121) — cioè `done` a [backend/server.js:2118](/Users/apple/Desktop/LIA/backend/server.js:2118) potenzialmente irraggiungibile, **dopo** che l'esito «successo» del modello è già stato registrato. Da confermare con un test runtime dedicato (vedi test T6).

## 2) Punto esatto dove la verifica manca / viene bypassata

### 2.1 Il buco principale: tra restituzione del runner ed emissione di `done`

Il punto esatto è l'intervallo [backend/server.js:1980-1989](/Users/apple/Desktop/LIA/backend/server.js:1980): push del messaggio `assistant`, archiviazione con `outcome: 'success'`, summary, handoff, `persistSession`, `emit('done', ...)`. In questo intervallo — e in tutto il percorso a monte — **non compaiono**:

- nessun `fs.existsSync`/`fs.statSync`/`fs.readdirSync` sulla `conv.workdir` dopo l'esecuzione. Gli unici `existsSync` del file sono a monte (binari degli harness, [backend/server.js:1635](/Users/apple/Desktop/LIA/backend/server.js:1635); file-input di Aider, [backend/server.js:1447](/Users/apple/Desktop/LIA/backend/server.js:1447)) o su altre directory (sessioni/handoff, [backend/server.js:876](/Users/apple/Desktop/LIA/backend/server.js:876), [backend/server.js:1198](/Users/apple/Desktop/LIA/backend/server.js:1198)). La workdir per-sessione è creata in `getSession` ([backend/server.js:1106-1124](/Users/apple/Desktop/LIA/backend/server.js:1106)) e mai ri-listata dopo un task.
- nessun confronto `git status`/`git diff` nella workdir (inizializzata come repo git a [backend/server.js:1111-1113](/Users/apple/Desktop/LIA/backend/server.js:1111), poi mai interrogata per verificare modifiche);
- nessun controllo dell'exit code: `spawnStream` lo restituisce ma i runner lo scartano (sezione 1.4); OpenCode lo riceve ma lo usa solo nel messaggio d'errore per testo vuoto ([backend/server.js:1432](/Users/apple/Desktop/LIA/backend/server.js:1432));
- nessun conteggio/validazione delle tool call: in tutto `backend/` non esiste il simbolo `tool_calls`; in OpenCode le `tool_use` sono solo eventi UI ([backend/server.js:1394-1398](/Users/apple/Desktop/LIA/backend/server.js:1394));
- nessuna verifica che i file nominati nel testo della risposta esistano, che una ricerca citata abbia URL/risultati reali, o che il summary corrisponda allo stato del disco.

### 2.2 Il summary non è una verifica: è un secondo modello che riassume il primo

`buildStructuredSummary` chiede a un LLM (via `nvidiaComplete`) di riassumere `rawResult` in JSON ([backend/server.js:591-605](/Users/apple/Desktop/LIA/backend/server.js:591)); `validateStructuredSummary` controlla solo tipi e limiti di dimensione dei 5 campi ([backend/server.js:517-524](/Users/apple/Desktop/LIA/backend/server.js:517)). Il prompt stesso definisce `chiavi = punti chiave/file/marker essenziali` ricavati **dal testo** ([backend/server.js:595](/Users/apple/Desktop/LIA/backend/server.js:595)). Se il runner ha allucinato «creato `report.md`», il summary può ripetere `report.md` tra le chiavi senza che nessuno abbia mai aperto la workdir — e comunque anche un summary `null` non blocca `done` ([backend/server.js:1986-1989](/Users/apple/Desktop/LIA/backend/server.js:1986)).

### 2.3 L'handoff certifica il testo, non il lavoro

`writeSessionHandoff` scrive file e `HISTORY.md` a partire da `task`, `harness` e dal summary testuale ([backend/server.js:808-817](/Users/apple/Desktop/LIA/backend/server.js:808)); `sessionHandoffMarkdown` copia `summary.risultato` nella riga di storico ([backend/server.js:800-804](/Users/apple/Desktop/LIA/backend/server.js:800)). L'handoff è quindi una **prova che un testo è stato prodotto**, non che l'artefatto esista — ma viene scritto solo «a successo» e letto dai task successivi come contesto affidabile (`readLatestSessionHandoff`/`formatHandoffContext`, [backend/server.js:872-893](/Users/apple/Desktop/LIA/backend/server.js:872), [backend/server.js:912-923](/Users/apple/Desktop/LIA/backend/server.js:912)), il che propaga l'eventuale allucinazione alle sessioni successive.

### 2.4 Dove l'exit code è invece gestito bene — e perché non basta

`backend/harness/runner.js` (letto intero) è corretto sul processo:

- `runHarness`: su `close`, `status: code === 0 ? 'ok' : 'error'` con `exit_code: code` ([backend/harness/runner.js:152-162](/Users/apple/Desktop/LIA/backend/harness/runner.js:152)); su timeout `status: 'timeout'`, `output: ''` ([backend/harness/runner.js:122-129](/Users/apple/Desktop/LIA/backend/harness/runner.js:122)); harness assente → `status: 'not_found'` ([backend/harness/runner.js:83-85](/Users/apple/Desktop/LIA/backend/harness/runner.js:83)).
- `comandoWorker` ha la stessa semantica: [backend/harness/runner.js:281-291](/Users/apple/Desktop/LIA/backend/harness/runner.js:281).

Ma: (a) `server.js` non usa queste funzioni nella catena `/api/task` (sezione 1.2); (b) anche `runner.js` non fa alcuna verifica semantica post-esecuzione (file/tool/prove): restituisce fedelmente `status`/`exit_code`/`output` al chiamante, e sta al chiamante decidere. La rotta che lo espone, `POST /api/harness/run`, restituisce infatti `status` ed `exit_code` senza mai etichettare «done» ([backend/harness/index.js:63-71](/Users/apple/Desktop/LIA/backend/harness/index.js:63)) — comportamento corretto.

Bypass collaterale nella stessa rotta: se il prompt «sembra» una ricerca GitHub (`isGitHubResearch`, regex su testo, [backend/harness/index.js:13-16](/Users/apple/Desktop/LIA/backend/harness/index.js:13)), la risposta dichiara `auto_ingest: 'avviato'` e lancia l'ingest **indipendentemente da `result.status`/`exit_code`** ([backend/harness/index.js:57-61](/Users/apple/Desktop/LIA/backend/harness/index.js:57)); `spawnIngestDetached` ignora l'evento `close` del processo ingest ([backend/harness/index.js:33](/Users/apple/Desktop/LIA/backend/harness/index.js:33)) e risolve `{ status: 'avviato' }` dopo 2 secondi leggendo solo la coda del log ([backend/harness/index.js:34-41](/Users/apple/Desktop/LIA/backend/harness/index.js:34)). Anche qui: «avviato» è dichiarato senza prova di completamento.

## 3) «Modello non ha chiamato tool» vs «backend accetta testo come successo»

Sono due fatti distinti e il codice permette di separarli:

**A. Il modello può non chiamare alcun tool.** Nessun vincolo lo impedisce: il router assegna i task di ricerca esplorativa a harness testuali per definizione (esempio nel prompt del router: «cerca su GitHub librerie per X e confrontale» -> `deepseek`, [backend/server.js:1071](/Users/apple/Desktop/LIA/backend/server.js:1071)); i runner Hermes/DeepSeek restituiscono testo libero ([backend/server.js:1510-1515](/Users/apple/Desktop/LIA/backend/server.js:1510), [backend/server.js:1622-1626](/Users/apple/Desktop/LIA/backend/server.js:1622)). In OpenCode le `tool_use` sono osservabili ma facoltative: il parser le inoltra alla UI e ne ricorda solo l'ultimo errore ([backend/server.js:1394-1398](/Users/apple/Desktop/LIA/backend/server.js:1394)); nulla richiede che almeno una tool call sia avvenuta, né che sia andata a buon fine.

**B. Il backend accetta il testo come successo.** Questa è la causa specifica e sufficiente del bug, indipendentemente da A:

- gate OpenCode: solo `finalText.trim()` non vuoto ([backend/server.js:1432](/Users/apple/Desktop/LIA/backend/server.js:1432));
- gate wrapper `/api/task`: solo `out.trim()` non vuoto ([backend/server.js:1928-1932](/Users/apple/Desktop/LIA/backend/server.js:1928));
- conseguenze automatiche e incondizionate: salvataggio come risposta ([backend/server.js:1980](/Users/apple/Desktop/LIA/backend/server.js:1980)), archivio script con `outcome:'success'` per i blocchi di codice nel testo ([backend/server.js:1983](/Users/apple/Desktop/LIA/backend/server.js:1983)), summary generato **dallo stesso testo non verificato** ([backend/server.js:601-605](/Users/apple/Desktop/LIA/backend/server.js:601)), handoff scritto ([backend/server.js:808-817](/Users/apple/Desktop/LIA/backend/server.js:808)), `emit('done', ...)` ([backend/server.js:1989](/Users/apple/Desktop/LIA/backend/server.js:1989)).

Quindi: anche se il modello domani chiamasse sempre i tool, il backend resterebbe incapace di distinguere un successo reale da uno narrato, perché l'evidenza dei tool (`tool_use`, exit code, file su disco) viene raccolta solo come telemetria UI o scartata. E viceversa, un modello «onesto» che non chiama tool ma descrive cosa *farebbe* viene comunque promosso a `done`. Il caso «ricerca GitHub» è l'istanza tipica di A+B: il task va a un harness testuale (A), il testo della «ricerca» non è corroborato da alcuna chiamata `gh`/HTTP verificata dal backend (B), e su quel testo vengono costruiti summary, handoff e `done`.

## 4) Test minimi per riprodurre

Tutti i test usano binari stub in `PATH` (nessuna modifica al codice sorgente) e osservano eventi via `GET /api/events` e stato su disco in `~/.lia/workspaces/<sid>` (workdir creata da `getSession`, [backend/server.js:1108-1109](/Users/apple/Desktop/LIA/backend/server.js:1108)).

- **T1 — OpenCode narra, non agisce, exit 1 (riproduce il bug).** Stub `opencode` che stampa una sola riga JSON `{"type":"text","part":{"text":"Ho creato report.md e cercato su GitHub: fatto."}}` ed esce con codice 1, senza eventi `tool_use` e senza creare file. `POST /api/task` con task «crea report.md». Atteso (bug): evento `done` con quel testo, summary presente, handoff scritto, mentre la workdir non contiene `report.md`. Atteso corretto: nessun `done`; esito «non verificato/errore» (exit≠0, 0 tool call, file assente).
- **T2 — Come T1 ma exit 0.** Atteso (bug): identico `done`. Serve a isolare la causa B: anche con processo «sano», manca il requisito «almeno una tool call riuscita / artefatto presente».
- **T3 — Tool in errore + testo finale.** Stub `opencode` che emette un evento `tool_use` con `state.status:"error"` e poi una riga `text` «Fatto tutto.» con exit 0. Atteso (bug): `done` (`lastToolError` ignorato perché il testo è non vuoto, [backend/server.js:1428-1432](/Users/apple/Desktop/LIA/backend/server.js:1428)). Atteso corretto: errore o richiesta esplicita di conferma.
- **T4 — Harness via `spawnStream` con exit ≠ 0.** Stub `hermes` che stampa «Ricerca completata» su stdout ed esce 1. Task instradato a Hermes. Atteso (bug): `done` (il `code` di `spawnStream` è scartato, [backend/server.js:1281-1284](/Users/apple/Desktop/LIA/backend/server.js:1281), [backend/server.js:1514-1515](/Users/apple/Desktop/LIA/backend/server.js:1514)).
- **T5 — Stati «completed» senza esecuzione.** Appena dopo `POST /api/task` (runner stub lentissimo o in errore), `GET /api/tasks`. Atteso (bug): il task è già `status:"completed"` perché la vista deriva dal solo evento `user` ([backend/server.js:2366](/Users/apple/Desktop/LIA/backend/server.js:2366)). In più, `POST /api/task/tree` con runner che fallisce restituisce HTTP 200 `{success:true}` con nodo `degraded:true` ([backend/server.js:1785-1793](/Users/apple/Desktop/LIA/backend/server.js:1785)).
- **T6 — Controllo di contrasto su `runner.js` e anomalia execute-decision.** (a) `POST /api/harness/run` con harness stub che esce 1: atteso corretto già oggi — risposta `status:"error"`, `exit_code:1`, nessun «done» ([backend/harness/index.js:63-71](/Users/apple/Desktop/LIA/backend/harness/index.js:63)); con prompt contenente «github», atteso (bug collaterale) `auto_ingest:"avviato"` nonostante l'errore. (b) `POST /api/task/execute-decision` con runner stub che restituisce testo: verificare da log/eventi se si manifesta il `ReferenceError` su `attachSummary` ipotizzato in 1.7 e se l'esito modello «successo» è stato comunque registrato prima dell'errore.

## Conclusione

Il «completed senza artefatti» non richiede un modello bugiardo: è l'esito previsto da una catena in cui l'unica condizione di successo è «testo non vuoto» ([backend/server.js:1432](/Users/apple/Desktop/LIA/backend/server.js:1432), [backend/server.js:1930](/Users/apple/Desktop/LIA/backend/server.js:1930)), gli exit code sono scartati dai runner effettivamente usati ([backend/server.js:1283](/Users/apple/Desktop/LIA/backend/server.js:1283)), le tool call sono solo telemetria ([backend/server.js:1397](/Users/apple/Desktop/LIA/backend/server.js:1397)), la workdir non viene mai ispezionata dopo l'esecuzione, e summary/handoff/archivio derivano dallo stesso testo da verificare ([backend/server.js:1983-1989](/Users/apple/Desktop/LIA/backend/server.js:1983)). La semantica corretta esiste già in [backend/harness/runner.js:158](/Users/apple/Desktop/LIA/backend/harness/runner.js:158) (`code === 0 ? 'ok' : 'error'`) ma non è innestata nella catena che emette `done`, in contrasto con [AGENTS.md:15](/Users/apple/Desktop/LIA/AGENTS.md:15).

Nota di metodo: analisi solo in lettura su `backend/server.js` (zone indicate nel brief più definizioni collegate: `RUNNERS`, summary, handoff, `spawnStream`, rotte `/api/task*`, `/api/loop`, `/api/tasks`), `backend/harness/runner.js` intero, `backend/harness/index.js` e `AGENTS.md`. Nessun codice sorgente modificato; unico file scritto: questo report.
