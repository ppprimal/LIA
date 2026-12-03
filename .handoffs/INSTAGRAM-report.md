# Report OBIETTIVO 4 — Instagram: accesso, download salvati, indicizzazione Chroma

Data: 2026-12-01. Delegato: LIA (opencode). Provenienza: SESSIONI-obiettivi OBIETTIVO 4.

---

## 1. Stato accesso Instagram (Instaloader)

Un unico accesso a basso ritmo effettuato, poi stop (nessun hammering, nessuna password, nessun secondo tentativo).

Comando eseguito:
```
/Users/apple/Desktop/LIA/.venv/bin/python3 tools/ig_keeper/ig_instaloader_session.py
```
(usa sessionfile `~/.config/instaloader/session-palumb_boss`, utente `palumb_boss`, solo `test_login()`)

Output reale:
```
sessionfile: /Users/apple/.config/instaloader/session-palumb_boss
sessionfile_esiste: True
valida: False
motivo: test_login() ha restituito None: sessione scaduta / non autenticata
Errore sottostante: The start page did not contain the token fb_dtsg.
BLOCCO_ESATTO: nessuna sessione Instagram valida; Instagram richiede
                 nuova autenticazione (401 / rate limit / token fb_dtsg
                 mancante). Login automatizzato vietato.
```

Verdetto: **401 / rate limit persiste. Sessione scaduta. Blocco esatto confermato.** Nessun accesso a `:saved` e nessun download avviato.

---

## 2. Cartelle e ingest presenti in locale

- `/Users/apple/Desktop/IA`: presente (cartella IA).
- `vault_instagram` / `vault_youtube`: NON presenti come cartelle (né in `Desktop/LIA`, né in `Desktop`).
- Ingest esistenti (riusabili, non ricreati):
  - `database_vault/ingest_instagram.py` → Chroma collection `vault_instagram` (embedding `embeddinggemma-2:740m` via Ollama `127.0.0.1:11434`), store `database_vault/chroma` (symlink su `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma`). Accetta Meta-export JSON oppure `--instaloader-session`.
  - `tools/ig_keeper/ig_index.py` → indice locale SQLite (`~/Library/Application Support/LIA/ig_saved.sqlite`), comandi `build`/`stats`/`search`.
  - `tools/ig_keeper/ig_instaloader_session.py` → controllo sessione (già eseguito sopra).

File di sessione Instaloader presenti in `~/.config/instaloader/`:
- `session-palumb_boss` (aggiornata 2026-11-30 23:36 — ma NON valida, vedi §1)
- `session-palumb_boss-fresh`, `session-palumb_boss.bak_20261021_150407`

---

## 3. File già scaricati (su disco, non da ridownloadare)

### a) Archivio già scaricato — `/Users/apple/Downloads/archivio_social/state/`

| File | Righe/record | Contenuto |
|------|-------------|-----------|
| `ig_metadata.jsonl` | 849 | post già scaricati: id, shortcode, date, media_type, owner, caption, files, bytes |
| `ig_done.txt` | 849 | id post processati |
| `ig_saved_manifest.jsonl` | 849 | manifest: id, shortcode, typename, date |
| `ig_metadata_fixed.jsonl` | 849 | variante metadati |
| `ig_metadata_phone.jsonl` | 849 | variante telefono |

### b) Esportazione Instagram su disco esterno — `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`

| File | Nota |
|------|------|
| `stato_salvati.json` | `total_estimated`: 38; `queue_permalinks` e `processed_permalinks` (run precedente) |
| `vault_instagram.sqlite3` | vault SQLite presente (61 KB) |
| `media/` | directory vuota |
| `ingester.log` | run precedente (2026-11-21): navigazione alla pagina salvati fallita (clipboard helper assente) |

---

## 4. Indicizzazione in Chroma (questa sessione)

**Indicizzati ora: 0.** Nessuna scrittura effettuata su Chroma.

Motivi:
1. `ingest_instagram.py` non ha sorgente utilizzabile al momento:
   - nessun Meta-export JSON in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`;
   - sessione Instaloader non valida (401, §1) → `get_saved_posts` non eseguibile.
2. Vault Chroma non accessibile da questo processo: `chromadb.PersistentClient(path='database_vault/chroma')` si è bloccato in hang (due tentativi, interrotti). Presente lock `database_vault/.chroma_vault.lock`; `chroma_db.sqlite` senza tabelle. Probabile DB/vault occupato da altro processo (server LIA o ingester). Non forzato per rispetto del vincolo "niente hammering" e "mai toccare il server porta 5000".

Stato indice già presente (locale, NON Chroma):
- `~/Library/Application Support/LIA/ig_saved.sqlite` (via `ig_index.py stats`): **1126 post indicizzati** (video 818, carosello 288, immagine 20), ultimo post 2026-11-29, copertine in cache: 0.

Contenuto già scaricato ma NON ancora in Chroma:
- `/Users/apple/Downloads/archivio_social/state/ig_metadata.jsonl`: 849 record da indicizzare in `vault_instagram` una volta sbloccato l'accesso.

---

## 5. Blocco esatto (resta)

1. **Instaloader 401 / rate limit:** sessione `palumb_boss` scaduta, manca token `fb_dtsg`. Serve **login interattivo dell'utente sul proprio terminale** (`instaloader --login palumb_boss`, nessuna password allo script, nessuna credenziale in chat/file), poi attendere che Instagram rimuova il rate limit temporaneo. Solo dopo si può rieseguire `test_login()` e, se valido, scaricare `:saved`.
2. **Vault Chroma bloccato/inaccessibile:** `database_vault/chroma` (symlink OMEGA) non risponde al client (hang). Serve sbloccare/verificare il vault Chroma (o usare un percorso Chroma raggiungibile non symlinkato su OMEGA) prima di poter scrivere nella collection `vault_instagram`.
3. **Nessuna sorgente per l'ingest:** serve un Meta-export JSON di "Post Instagram salvati" posto in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` oppure una sessione Instaloader valida (punto 1).

---

## 6. Cosa serve per sbloccare e completare

- Login interattivo Instagram utente + attesa fine rate limit → nuova sessione Instaloader valida.
- Sblocco/verifica accesso vault Chroma (`database_vault/chroma`).
- Mettere il Meta-export JSON dei salvati in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` (o usare sessionfile valido con `ingest_instagram.py --instaloader-session`).
- Lanciare `ingest_instagram.py` (senza `--dry-run`) per popolare `vault_instagram` solo con i record non già presenti (dedup su id già implementato nello script).
- Non scaricare in massa ciò che è già in `ig_metadata.jsonl` / `ig_done.txt` / `ig_saved_manifest.jsonl` (849 record già presenti su disco).

---

Nessun file cancellato, nessun server LIA (porta 5000) toccato, nessun richiesta ripetuta aggressiva effettuata.
