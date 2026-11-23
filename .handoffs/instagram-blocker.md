# Instagram & YouTube Blocker - Handoff

## Blocker
Mancano i dati di origine per Instagram Salvati e YouTube Salvati/Watch Later.
Nessun login/cookie/credenziale viene gestito dagli script: l'utente deve fornire UNO dei seguenti export locali.

---

## Instagram — UNA azione richiesta

**Opzione A: Export Meta (consigliato)**
1. App Instagram → Impostazioni → La tua attività → Scarica le tue informazioni
2. Seleziona **Salvati** (Saved)
3. Scarica l'archivio ZIP
4. Estrailo in: `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`

**Opzione B: Sessione Instaloader (generata DALL'UTENTE sul PROPRIO terminale)**
```bash
pip install instaloader
instaloader --login=your_username
# Inserisci password interattivamente (mai passare allo script)
# Il file sessione viene creato in ~/.config/instaloader/session-your_username
```
Poi passa il percorso allo script: `--instaloader-session ~/.config/instaloader/session-your_username`

---

## YouTube — UNA azione richiesta

**Opzione A: Google Takeout (consigliato)**
1. Vai su https://takeout.google.com/
2. Deseleziona tutto, seleziona solo **YouTube e YouTube Music**
3. Scegli: Cronologia visualizzazioni, Watch Later, Playlist salvate
4. Scarica ed estrai in: `/Volumes/OMEGA_rw/LIA_YOUTUBE_TAKEOUT/`

**Opzione B: File utente (JSON/CSV)**
Crea un file con i tuoi video salvati (title, channel, timestamp, url, video_id):
```json
[
  {"title": "Video Title", "channel": "@channel", "timestamp": "2024-01-15T10:30:00Z", "url": "https://youtube.com/watch?v=abc123", "video_id": "abc123"}
]
```
Poi: `--user-file /path/to/your_file.json`

---

## Comandi LIA da lanciare DOPO aver preparato la sorgente

```bash
# Instagram (usa venv LIA)
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_instagram.py

# YouTube (usa venv LIA)
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_youtube.py
```

Entrambi gli script:
- Creano collection `vault_instagram` / `vault_youtube` con embedding `embeddinggemma-2:740m`
- Indicizzano **soli metadati testuali** (titolo, canale, data, caption, permalink) **redatti fail-closed**
- **NON scaricano media**, **NON usano cookie**, **NON chiedono password**
- Se nessuna sorgente trovata: escono con messaggio chiaro, collection NON creata vuota

---

## Test a secco (già pronto, nessun dato reale richiesto)

```bash
# Instagram dry-run
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_instagram.py --dry-run

# YouTube dry-run
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_youtube.py --dry-run
```

Crea collection di test (`vault_instagram_test`, `vault_youtube_test`) con 2 record sintetici ciascuna per verificare che lo script funzioni end-to-end senza toccare i vault reali.