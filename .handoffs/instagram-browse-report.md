# Report Instagram Browse - Loop B tranche 1b

**Stato**: COMPLETATO
**Inizio**: 2026-11-25T21:00:00Z
**Fine**: 2026-11-25T21:05:00Z
**Obiettivo**: Processare 3 post dalla coda (solo metadati testuali, indicizzazione Chroma)

## Conteggio Chroma PRIMA
- Collection: `vault_instagram`
- Documenti: **12**

## Post processati (3/3)

### 1. https://www.instagram.com/p/DgErE-7FeKn/
- **Autore**: gittrend.io
- **Caption**: Download from 1,800+ sites with one hotkey. More like this → gittrend.io #opensource #download #productivity #tools...
- **Data**: 2 giorni fa
- **Tipo**: reel
- **Like**: 497
- **Commenti**: 28
- **Condivisioni**: 12

### 2. https://www.instagram.com/p/DfuECLXkwJ-/
- **Autore**: dariofontanel.ai
- **Caption**: Commenta con "cli" per la guida CLI Anything è un tool gratuito che ti permette di collegare qualsiasi servizio a Claude...
- **Data**: 5 ore fa
- **Tipo**: carousel
- **Like**: 240
- **Commenti**: 147
- **Condivisioni**: 1

### 3. https://www.instagram.com/p/DgJztFJBMWr/
- **Autore**: gittrend.io
- **Caption**: Download from 1,800+ sites with one hotkey. More like this → gittrend.io #opensource #download #productivity #tools...
- **Data**: 14 ore fa
- **Tipo**: reel
- **Like**: 1.421
- **Commenti**: 221
- **Condivisioni**: 54

## Aggiornamento stato_salvati.json
- ✅ 3 permalink spostati da `queue_permalinks` a `processed_permalinks`
- ✅ 3 entry aggiunte a `posts_data` con metadati estratti
- ✅ `last_updated` aggiornato a 2026-11-25T20:25:22.830999Z
- ✅ `current_index` = 15 (totale processed)
- ✅ Coda rimanente: 23 permalink

## Conteggio Chroma DOPO
- Collection: `vault_instagram`
- Documenti: **15** (+3)

## Errori
Nessuno.

## Note
- Ollama embedding `embeddinggemma-2:740m` caldo (0,04s/embedding) — usato senza ritardi
- Nessun download media, solo metadati testuali visibili via browse
- Sessione Chrome già loggata, niente credenziali richieste
---

## Tranche 2b — Backfill SQLite (15 vecchi → 10 reali backfillati)

**Inizio backfill:** 2026-11-25T21:15:00Z

### SQLite PRIMA
- Posts: **3** (solo tranche 2: DgKX78pB-_L, DgIJozRgg2k, DgIZc0GmtB6)
- Analyses: **3**

### Backfill eseguito (10/10)
1. https://www.instagram.com/p/Df53snpDKZU/ — gittrend.io (reel)
2. https://www.instagram.com/p/Df8kTuNGXIM/ — gittrend.io (reel)
3. https://www.instagram.com/p/Df7ftL_DvsE/ — gittrend.io (reel)
4. https://www.instagram.com/p/DfidQ53htc5/ — marcelodesignxh (reel)
5. https://www.instagram.com/p/ClhZzI0uH8W/ — saved (post)
6. https://www.instagram.com/p/CzR2DtwOpwz/ — saved (post)
7. https://www.instagram.com/reel/CuvYouwLExQ/ — saved (reel)
6. https://www.instagram.com/p/DgErE-7FeKn/ — gittrend.io (reel)
7. https://www.instagram.com/p/DfuECLXkwJ-/ — dariofontanel.ai (carousel)
8. https://www.instagram.com/p/DgJztFJBMWr/ — gittrend.io (reel)

*Nota: 5 post in coda (DcuOxVnvO7U, DeKHO5QRNob, DbWoB3SSAKA, DbJ4JnRkZBn, DZijIFQlQeo) hanno dati in posts_data ma non sono ancora in processed — non backfillati.*

### SQLite DOPO
- Posts: **13** (+10)
- Analyses: **13** (+10, con nota "backfill: analisi da caption, contenuto visivo non ancora letto")

**Fine backfill:** 2026-11-25T21:16:00Z
---

## Tranche 2 — Batch 5 post (in corso)

**Inizio tranche 2:** 2026-11-25T21:10:00Z

### Post 1/5 — https://www.instagram.com/p/DgKX78pB-_L/
- **Autore:** giovanni_beggiato_ai
- **Caption:** Commenta "GRATIS" e ti mando in privato il link, gratis 👇 CLI-Anything è una repo open source che permette a Claude Code di controllare qualsiasi software, anche senza un MCP. Analizza lo strumento e costruisce da solo il collegamento. #claude #claudecode #mcp #opensource #aitools
- **Data:** 9 ore fa (≈2026-11-25T11:39:00Z)
- **Tipo:** reel
- **Like:** 383
- **Commenti:** 182
- **Condivisioni:** 197
- **Screenshot:** ✅ /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/screenshot/DgKX78pB-_L.png
- **Nota Markdown:** ✅ /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/note/DgKX78pB-_L.md
- **SQLite posts:** ✅ INSERT (id: post-DgKX78pB-_L)
- **SQLite analyses:** ✅ INSERT (id: analysis-DgKX78pB-_L)
- **Chroma vault_instagram:** ✅ ADD (id: ig-browse_manual-0-50188efa)
- **stato_salvati.json:** ✅ Aggiornato (processed=16, queue=22)


### Post 2/5 — https://www.instagram.com/p/DgIJozRgg2k/
- **Autore:** gianma.ai
- **Caption:** Commenta "CODE" e ti mando la skill del progetto 👀🤖 #intelligenzaartificiale #aitool #claudeai #vibecoding #anthropic
- **Data:** 1 giorno fa (≈2026-11-24T20:42:00Z)
- **Tipo:** reel
- **Like:** 446
- **Commenti:** 980
- **Condivisioni:** 138
- **Screenshot:** ✅ /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/screenshot/DgIJozRgg2k.png
- **Nota Markdown:** ✅ /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/note/DgIJozRgg2k.md
- **SQLite posts:** ✅ INSERT (id: post-DgIJozRgg2k)
- **SQLite analyses:** ✅ INSERT (id: analysis-DgIJozRgg2k)
- **Chroma vault_instagram:** ✅ ADD (id: ig-browse_manual-1-a2773c77)
- **stato_salvati.json:** ✅ Aggiornato (processed=17, queue=21)

