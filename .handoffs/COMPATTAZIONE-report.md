# COMPATTAZIONE sessioni Helicon — diagnosi e report

**Obiettivo 7 (SESSIONI-obiettivi):** la compattazione delle sessioni Helicon non funziona (errore disco/tecnico). Disco interno ora: 18 GiB liberi.
**Stato:** NESSUNA modifica al codice LIA effettuata (causa non nel codice LIA). Server porta 5000 non toccato (nessun kill/riavvio).

---

## 1. Cosa invoca la compattazione

La compattazione delle sessioni Helicon è un'operazione esposta dal **binario Helicon.app** (`/Applications/Helicon.app`), non da codice LIA/Muse.

- Binario Helicon: `/Applications/Helicon.app/Contents/MacOS/helicon` + `node` (Electron-like).
- Server embedded: `/Applications/Helicon.app/Contents/Resources/resources/server.cjs` (contiene riferimenti a `compact` e `session`).
- Operazione IPC: `session/compact`.

Evidenza diretta (`.handoffs/handoff-nuova-chat-2026-11-17.md:24-26`):
- `session/compact rejected: run_active` — rifiutato se c'è un turno attivo.
- Funziona solo **tra un turno e l'altro**.
- Sessioni inattive da molto → `sessionNotLoaded` (va riaperta prima).
- In passato 4 compattazioni manuali andate a buon fine (ultima a sequence 21552).

**Codice LIA:** `backend/harness/gestione_contesto.js` (`compatta()`, `maybeCompact()`, `applyCompaction()`) compatta il **contesto conversazione LIA** (`conv.messages`), NON le sessioni Helicon DB. Nessun richiamo a `session/compact` o a `helicon.db` in scrittura risulta nel codice LIA/Muse (`loop2_canonical.py` legge `helicon.db` solo in read-only, `sorgente_preservata_non_fusa`).

**Conclusione:** l'invocazione di compattazione sessioni Helicon risiede nel **binario Helicon**, fuori portata di modifica LIA.

---

## 2. Riproduzione errore (sola lettura)

Eseguita diagnosi read-only su `~/Library/Application Support/app.helicon.desktop/helicon.db`:

| Verifica | Risultato |
|---|---|
| `PRAGMA integrity_check` | `ok` (nessuna corruzione) |
| `journal_mode` | `wal` |
| `freelist_count` | `0` |
| `page_count` / `page_size` | 5682 / 4096 |
| Dimensioni DB | 22.863.872 byte |
| WAL (`helicon.db-wal`) | 5.673.272 byte |
| Tabelle | sessions(16), turns(607), projects(8), attachments(38), usage(7964), settings, shell_runs, projects |

Disco attuale:
- Interno `/`: 18 GiB liberi (era ~0–2 GB, ~94% usato — vedi handoff-nuova-chat:15).
- `/Volumes/OMEGA_rw`: 260 GiB liberi.
- Percorsi scrittura LIA su OMEGA_rw (`LIA_LOGS/`, `LIA_NOTTE_2026-11-18/VAULT/`): verificati scrivibili.

**Non è stato possibile riprodurre l'errore "disco pieno" in lettura** perché il disco ora ha spazio libero e il DB è integro. L'errore era condizionato allo stato passato del disco.

---

## 3. Causa radice identificata

**Causa principale (errore disco):** condizione di **disco interno pieno in passato** (~0–2 GB liberi, ~94% uso). Durante `session/compact`, Helicon scrive sul DB SQLite `helicon.db` (checkpoint WAL, scrittura pagine). Con disco pieno → errore `SQLITE_IOERR` / "no space left on device", percepito come "errore disco/tecnico" della compattazione.

**Causa operazionale (non un bug, concausa di "non funziona"):** `session/compact` è vincolata allo stato della sessione:
- rifiuta con `run_active` durante un turno attivo;
- restituisce `sessionNotLoaded` per sessioni inattive da molto;
- deve essere eseguita a turno chiuso (Stop → Compatta).

**Non è una causa nel codice LIA:** non esiste codice LIA/Muse che invochi la compattazione sessioni Helicon; non c'è path/format errato da correggere in LIA.

---

## 4. Decisione sul fix

Per task: "correggi SOLO se la causa è nel codice LIA; se è nel binario Helicon/Muse, documenta causa e workaround".

- Causa **non nel codice LIA** → **nessuna modifica al codice LIA**.
- Binario Helicon non modificabile da LIA e non oggetto del task.
- Nessun riavvio del server porta 5000 eseguito.

---

## 5. Workaround consigliato

1. **Mantenere spazio libero su disco interno** (oggi 18 GiB liberi): se il disco torna vicino al pieno, la compattazione SQLite di Helicon può fallire di nuovo con errore disco.
2. **Eseguire la compattazione solo tra turni, a turno chiuso:** utente ferma il turno attivo (Stop), poi lancia `session/compact`. Non invocarla durante un turno attivo (evita `run_active`).
3. **Per sessioni `sessionNotLoaded`:** riaprire la sessione in Helicon prima di compattare.
4. **Monitorare:** tenere d'occhio lo spazio interno e la crescita di `helicon.db-wal`; un WAL molto grande indica scritture pendenti che beneficiano di una compattazione a turno chiuso.

---

## 6. File e percorsi consultati

- `/Applications/Helicon.app` (binario Helicon, `server.cjs`)
- `~/Library/Application Support/app.helicon.desktop/helicon.db` (DB sessioni Helicon, integrità OK)
- `/Users/apple/Desktop/LIA/backend/harness/gestione_contesto.js` (compattazione contesto LIA, non Helicon)
- `/Users/apple/Desktop/LIA/.handoffs/handoff-nuova-chat-2026-11-17.md:24-26` (evidenza `session/compact` Helicon)
- `/Users/apple/Desktop/LIA/database_vault/loop2_canonical.py:402` (lettura read-only `helicon.db`)

Report scritto in `.handoffs/COMPATTAZIONE-report.md`. Nessun file di codice LIA modificato. Server porta 5000 intatto.
