# Quarantena reversibile CORA su OMEGA (solo infrastruttura-morta)

## Perimetro autorizzato (SOLO questo)
Sposta in `/Volumes/OMEGA_rw/QUARANTENA_CORA_2026-11-21/cora-omega/` tutto il contenuto di `/Volumes/OMEGA_rw/cora/`, **TRANNE** questi 3 file che restano al loro posto (sorgente già ingerita in vault_eventi):
- `chroma_db.sqlite`, `chroma_db.sqlite-wal`, `chroma_db.sqlite-shm`

## Divieti assoluti
- NON toccare `~/Desktop/CORA-Electron` (ha processi attivi, decisione utente pendente).
- NON cancellare nulla: solo `mv` reversibile, sullo stesso volume OMEGA.
- NON riavviare il server LIA. NON toccare il vault LIA (`LIA_NOTTE_2026-11-18`).

## Log obbligatorio
Scrivi `/Volumes/OMEGA_rw/QUARANTENA_CORA_2026-11-21/QUARANTENA_LOG.md` con: data, percorso origine, elenco voci spostate, voci escluse e motivo, dimensione totale spostata, comandi esatti di ripristino (mv inverso per ogni voce).

## Report
Scrivi `.handoffs/cora-quarantena-report.md`: n. voci spostate, `du -sh` della quarantena, `ls` dell'origine dopo lo spostamento (devono restare solo i 3 file sqlite).
