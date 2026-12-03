# Valutazione dettagliata di LIA — 2026-11-26

Metodo: prove eseguite oggi dall'orchestratore (suite test completa, probe HTTP live, query Chroma dirette, ispezione DB modelli e processi). Nessuna voce senza prova.

## 1. Cosa deve essere LIA (da Chroma DB e documenti)

- CORA (visione storica, da `CORA_VISIONE_DIRETTIVE.md`, sintesi di 1.292 estrazioni dal corpus Chroma, citazioni verificate 18/18): «infrastruttura potenziata, auto-evolvente e a lungo termine per agenti AI», che analizza tutte le sessioni OpenCode/Helicon, consolida conoscenza in ChromaDB, orchestra agenti via LangGraph, lavora in italiano, senza emoji, con divieti rigidi (mai riavviare il server, mai ricerca web non autorizzata).
- LIA (campione diretto da `vault_eventi`): «LIA deve analizzare sessioni opencode/antigravity/claude per estrarre esiti (successo/parziale/fallito) senza toccare server».
- In sintesi: amministratore che decide (harness, skill, repo), memoria semantica che impara dagli esiti, lavoro delegato ai modelli, verifiche deterministiche prima di ogni «fatto».

## 2. Obiettivi raggiunti (verificati oggi)

- Server vivo e veloce: `GET /` HTTP 200 in 0,002s; avvio automatico via LaunchAgent (`com.apple.lia-server`, KeepAlive) — si è riavviato da solo dopo la chiusura.
- Accettazione task immediata: `POST /api/task` risponde subito con harness consigliato e contesto ereditato (router `immediate-fallback`).
- Suite test: **375/384 passati** (89 suite) in un run unico salvato.
- Decisioni tracciate: 558 righe in `decisions.jsonl` (contatore da `/api/metrics`).
- Chroma DB reale e popolato (conteggi diretti): `vault_grafo` 8.162, `vault_eventi` 12.057, `vault_ext_esl_islp` 3.663, `vault_graphify` 2.669, `vault_ext_chroma_datasets` 2.323, `vault_repo` 359, `vault_skill_repo` 455, `vault_skill` 155, `vault_instagram` 25. Totale ~31.500 documenti in 14 collezioni.
- Amministratore modelli coerente col nuovo accordo: DB `amministratore.sqlite3` — tutti i modelli Zen `attivo=0`, solo 3 NVIDIA `attivo=1`.
- Loop frontend (quando è stato attivo): 1 KEEP reale verificato a hash (ciclo 13038, `styles.css` tenuto, pixel 14,17%, review 4,15) e rollback sicuri solo da backup del ciclo.
- Disco OMEGA: automount automatico a ogni avvio (`com.joho.omega-automount`, RunAtLoad + controllo ogni 20s).

## 3. Cosa sa fare (testato)

- Ricevere task in chat e instradarli subito (`/api/task`, `/api/harness/run` con harness opencode/aider/hermes/deepseek elencati da `/api/harnesses`).
- Delegare lavoro a worker OpenCode/NVIDIA e registrare decisioni con motivazione.
- Ricerca per parole chiave in Chroma (`where_document $contains` risponde: campioni estratti oggi da `vault_eventi`, `vault_grafo`, `vault_skill`).
- Gate deterministici sul frontend: pixel diff, review ≥4 con eccezione ≥4,5, test, rollback da backup (test gate verdi oggi).
- Scartare repo troppo grandi prima del clone (guard 100 MB, aggiunta oggi dopo il caso Mantine 346 MB).
- Generare liste da screenshot con modello vision (lista bug frontend: 11 voci verificate nel file).

## 4. Cosa non sa fare (provato)

- **Ricerca semantica vettoriale**: Ollama non risponde (`11434` → 000) e `POST /api/embeddings` restituisce «Cannot POST» — senza embedding, la ricerca per significato è morta; resta solo quella per parole chiave.
- **Instagram**: download Instaloader bloccato da Instagram (401 anti-bot); in Chroma solo 25 documenti, nessuna analisi completa dei ~1.000 salvati (scala reale mai enumerata: 38 noti).
- **Telefono**: PWA pronta ma `tailscale serve` senza configurazione attiva verificata; dal telefono LIA non è raggiungibile in modo provato.
- **Migliorare il frontend in modo visibile e continuo**: su 39 cicli recenti, 3 soli KEEP; il mandato «meno pietosa» non ha prodotto un miglioramento tenuto e misurato oltre il singolo 13038.
- **Chiudersi da sola in modo pulito**: alla chiusura restavano copie Electron dalla vecchia `LIA.app.bak-20261125` che si respawnavano; lo spegnimento del Mac via script non è riuscito (PC rimasto acceso, uptime verificato).

## 5. Bug (con prova)

1. **Streaming chat appeso** (gravità alta): in Electron resta «opencode al lavoro...» con bolla vuota mentre `/api/tasks` mostra gli stessi task `completed` — la vista non chiude lo stato.
2. **Route `/api/embeddings` mancante**: POST → «Cannot POST /api/embeddings» (era data per calda a 0,04–0,1s).
3. **Council: fallback NVIDIA non chiamato** quando Zen è in rate limit — test `Council Zen` fallito con «NVIDIA fallback not called» (rilevante col nuovo accordo: Zen fuori dal lavoro).
4. **`SQLITE_BUSY: database is locked`** nei test di supervisione — lock sul DB amministratore sotto concorrenza.
5. **Giudice Muse**: test fallito «Muse should receive the dossier» — il dossier non arriva come atteso nel test headless.
6. **`registraCompattazione` integration**: 2 test falliti sulla scrittura in `decisions.jsonl`.
7. **Cicli abortiti scrivono esito a metà**: ciclo 13040 chiuso per timeout clone senza campi finali (repo/pixel/verdict assenti nel JSON).
8. **Respawn copie Electron** dalla app di backup (`LIA.app.bak-20261125`): decine di processi `backend/server.js` duplicati osservati alla chiusura.
9. **Pannello PIPELINE vuoto** e **conversazioni duplicate** nella UI (lista bug visiva, 11 voci in `FRONTEND-BUG-LIST.md`).
10. **Calo `vault_eventi` mai spiegato**: da 18.849 a 12.057 documenti (−36%) senza causa accertata.

## 6. Limiti strutturali

- **Modelli**: Zen in rate limit cronico (4 modelli a zero risposte nei probe); NVIDIA via OpenCode lenta (~50–155s a chiamata: ricerca ciclo 13040 = 155,6s) — i cicli durano 10–15 minuti.
- **Dati**: disco interno a ~13 GiB liberi su 233; OMEGA è macFUSE (lento, già corrotto una volta in passato come NTFS).
- **Dipendenza Ollama**: freddo/spento = embedding e ricerche bloccati; nessun riscaldamento automatico verificato.
- **Contesto**: la ricerca archivio sincrona a Ollama freddo bloccava per minuti (mai provata la versione asincrona end-to-end).
- **Verifica umana**: la review vision guarda screenshot statici della pagina ferma; i bug che nascono usando la chat (streaming, pannelli) non li vede.
- **Scala Instagram ignota**: ~1.000 salvati dichiarati, 38 enumerati, 25 documenti in Chroma.

## 7. Esito test (run unico di oggi)

- Totale: 384 test, **375 pass, 9 fail**, 0 skip. Output salvato in `/tmp/lia_test_run.txt`.
- Falliti: Council Zen (fallback NVIDIA), Giudice Muse (dossier), Gate Giudice/supervisioni+logging (SQLITE_BUSY), 2× registraCompattazione, + subtest collegati.
- Avvertenza: un run intermedio ha dato conteggi diversi (flakiness) — vale solo il run unico salvato.
