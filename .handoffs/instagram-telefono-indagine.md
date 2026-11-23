# Indagine: come furono scaricati post Instagram nella galleria del telefono

## Contesto verificato dall'orchestratore
- Telefono Android connesso ora via USB debugging: `adb devices` = `GAV8C6IFPFIRQGTO device`.
- Utente: un agente OpenCode in passato scaricò molti post Instagram nella galleria del telefono; non è aggiornato ai nuovi salvati.
- Utente stupito che da ChromaDB non emerga nulla al riguardo. Va spiegato con prove, non ipotesi.

## Task per LIA (solo indagine, nessuna cancellazione, nessun login, nessuna password)
1. **ChromaDB**: interroga TUTTE le collezioni del vault (elenco reale da API/codice) con query semantiche e keyword: instagram+telefono, instaloader, galleria, DCIM, adb, download media, salvati. Riporta per ogni query: collezione, n. risultati, id/titolo dei top doc. Se zero risultati, dillo e prova query alternative prima di concludere.
2. **Sessioni OpenCode / log su disco**: cerca nelle sessioni e nei workspace noti (`~/.local/share/opencode`, `~/agent_workspace`, `~/Desktop/IA_Sync` o equivalenti reali trovati, OMEGA) tracce di: `instaloader`, `adb push`, `/sdcard/DCIM`, `/sdcard/Pictures`, download `.mp4/.jpg` Instagram, script Instagram. Riporta path file, data, id sessione se presente.
3. **Telefono via adb (sola lettura metadati)**: elenca cartelle foto/video rilevanti (DCIM, Pictures, Download, Instagram se esiste): conteggio file, intervallo date, ultimi 20 file per data (solo nome/data/dimensione). Identifica quale cartella contiene i download Instagram e fino a che data sono aggiornati.
4. **Mac**: cerca cartelle/file media Instagram scaricati e gli script che li hanno prodotti (path, data modifica, righe chiave del comando/metodo).
5. **Conclusione obbligatoria nel report**: metodo esatto usato in passato (tool/script/flusso), prove puntuali, perché Chroma non lo restituiva (mai ingerito? collezione sbagliata? query?), e se il metodo è riutilizzabile oggi per i nuovi salvati senza credenziali (solo telefono/browser già loggato dall'utente).

## Output
Scrivi `.handoffs/instagram-telefono-indagine-report.md` (max ~80 righe, tabelle conteggi incluse).
Divieti: non riavviare il server LIA, non cancellare/spostare file, non usare né chiedere password, non fare login Instagram.
