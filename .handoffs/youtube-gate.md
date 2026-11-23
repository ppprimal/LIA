# YouTube Gate — Stato e Azione Utente

## Valutazione OAuth/Plugin

| Skill/Risorsa | Utilizzabile per YouTube Data API? |
|---------------|-----------------------------------|
| `joho-google-oauth` (JoHo dashboard opsdeck 8787) | **NO** — Scope: login dashboard JoHo, non YouTube API |
| Skill "OAuth Gemini opencode plugin" | **NO** — Scope: Google OAuth per Gemini/OpenCode, non YouTube |
| Cluster Creative/3D/Games/Media in vault | **NO** — Solo riferimenti, nessun codice/API YouTube |

**Conclusione**: Nessun metodo OAuth/locale già collaudato per YouTube Salvati/Watch Later.

## Sorgenti Disponibili

| Sorgente | Stato |
|----------|-------|
| Google Takeout (`/Volumes/OMEGA_rw/LIA_YOUTUBE_TAKEOUT/`) | **ASSENTE** (directory non esiste) |
| File utente JSON/CSV | **ASSENTE** |
| Script `ingest_youtube.py` | **PRONTO** (testato dry-run OK) |
| Collection `vault_youtube` | **NON CREATA** (nessuna sorgente) |

## UNA Azione Utente Richiesta

### Google Takeout (Consigliato)
```bash
# 1. Vai su https://takeout.google.com/
# 2. Deseleziona tutto, seleziona solo "YouTube e YouTube Music"
# 3. Scegli: Cronologia visualizzazioni, Watch Later, Playlist salvate
# 4. Formato: JSON
# 5. Scarica ed estrai in:
/Volumes/OMEGA_rw/LIA_YOUTUBE_TAKEOUT/
```

### Oppure File Utente
```bash
# Crea file JSON con i tuoi video salvati:
[
  {"title": "Video Title", "channel": "@channel", "timestamp": "2024-01-15T10:30:00Z", "url": "https://youtube.com/watch?v=abc123", "video_id": "abc123"}
]
# Salva come: /path/to/tuo_file.json
```

## Comando LIA Dopo Aver Preparato la Sorgente

```bash
# Con Google Takeout:
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_youtube.py

# Con file utente:
/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_vault/ingest_youtube.py --user-file /path/to/tuo_file.json
```

---

**Gate YouTube: CHIUSO** — serve export Google Takeout o file utente.
*Generato automaticamente da LIA*
