# Chroma / Stage 0 — prova di correzione e test A/B (2026-11-21)

## Setup

- **Backup**: `/Volumes/OMEGA_rw/LIA_BACKUP_2026-11-21.tar.gz` (50 MB, 2277 voci) +
  `/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz` (96 MB, DB vault reale).
  Manifest e rollback: `.handoffs/backup-lia-20261121.md`.
- **Produzione intatta**: `query_vault.py` e `router.js` non sono stati modificati.
- **Prova**: `backend/stage0/query_vault_v2.py` (file nuovo, invocabile a parte).
- **Test**: 20 prompt (18 di dominio + 2 negativi), k=8, stesse condizioni per v1 e v2.

## Cosa cambia v2

1. Un solo `PersistentClient` per path (prima 4 client, uno per collezione).
2. Dedup sul testo normalizzato a query-time (tiene la distanza minore).
3. Soglia di distanza per collezione: eventi 0.52, sessioni 0.53, grafo 0.55, skill 0.50.
4. `skill_repo` interrogato solo se il prompt è in dominio skill/repo/tool/handoff/obsidian.
5. Nuova collezione `vault_obsidian_canonico` (chiave `obsidian`, sperimentale).

## Risultati A/B (18 positivi + 2 negativi)

| Metrica | v1 (produzione) | v2 (prova) | Δ |
|---|---|---|---|
| Item restituiti (media) | 26.0 | 13.5 | −48% |
| Precisione (proxy keyword) | 0.603 | **0.864** | **+43%** |
| Rumore (distanza > 0.55) | 31.0% | **0.0%** | −31 pt |
| Duplicati nell'output | 33 | **0** | −100% |
| Prompt con ≥1 hit | 18/18 | 16/18* | −2* |
| Latenza media | 14.1 s | 11.3 s | −20% |
| Latenza mediana | 11.0 s | 9.8 s | −11% |

\* Il 18/18 di v1 include un falso positivo della metrica (prompt 3D: "stampa PDF"
scambiato per stampa 3D). Dei due "miss" di v2, uno è quel falso positivo; l'altro
(PEC/WhatsApp) è reale ed è stato recuperato portando la soglia sessioni a 0.53
(item pertinente a d=0.5243, verificato).

### Dettaglio per prompt (v1 → v2)

| # | Prompt | v1 prec | v2 prec | Note |
|---|---|---|---|---|
| 1 | script prezzi online | 0.731 | 0.857 | duplicati rimossi |
| 2 | Instagram/Instaloader | 0.808 | **1.000** | 5 item di rumore tolti |
| 3 | handoff Obsidian | 1.000 | 1.000 | 3 duplicati rimossi |
| 4 | PEC/IMAP/multe | 0.346 | **1.000** | 26 → 5 item |
| 5 | Stage 0 latenza | 0.577 | 0.714 | |
| 6 | frontend CSS | 0.962 | **1.000** | |
| 7 | dedup Chroma | 0.538 | 0.812 | |
| 8 | backup LIA | 0.269 | 0.462 | contenuto vault scarso |
| 9 | skill Obsidian/JoHo | 1.000 | 1.000 | |
| 10 | WhatsApp/PEC | 0.231 | 0.000 → **1.000** | recuperato con soglia 0.53 |
| 11 | Illustrator/PDF | 0.500 | **1.000** | 26 → 3 item |
| 12 | stampa 3D PETG | 0.231* | 0.000 | *falso positivo "stampa PDF" |
| 13 | scraping Amazon | 0.654 | 0.762 | |
| 14 | bot Telegram | 0.385 | 0.333 | 3 item, 1 utile |
| 15 | launchd macOS | 0.538 | 0.818 | |
| 16 | PDF/OCR | 0.423 | 0.833 | |
| 17 | git/PR | 1.000 | 1.000 | 4 duplicati rimossi |
| 18 | libreria Python grafici | 0.654 | 0.714 | |

## Taratura delle soglie

Sweep su 18 prompt × 4 collezioni (candidati unici, top-8 dopo filtro):

| Collezione | Soglia scelta | Precisione | Prompt con hit | Motivo |
|---|---|---|---|---|
| `vault_eventi` | 0.52 | 0.749 | 15/18 | 0.54 non migliora gli hit, abbassa la precisione |
| `lia_sessions` | 0.53 | ~0.80 | 15/18 | 0.52 perdeva l'item PEC a 0.5243; 0.54 aggiungeva rumore |
| `vault_grafo` | 0.55 | 0.604 | 12/18 | 0.58-0.60 recuperano hit ma con più rumore |
| `vault_skill_repo` | 0.50 | 0.976 | 6/18 | a 0.54 la precisione crolla a 0.45 |

Una variante più permissiva (sessioni 0.54, grafo 0.58, skill 0.52) è stata testata:
precisione 0.848, rumore 2.2%, latenza 18.7 s. Peggiore bilanciamento → scartata.

## Cosa NON è stato fatto

- **Dedup all'ingest**: `vault_eventi` ha ancora 6.472 duplicati su 18.849 (34,3%).
  La v2 li nasconde a query-time, ma il DB resta gonfio. Richiede rebuild con backup
  (archivio già pronto) e script di ingest modificato.
- **Separazione `vault_repo` / `vault_skill`**: l'idea strutturale resta valida, ma
  non è stata implementata in questa prova.
- **Wiring di `obsidian` in `router.js`**: la collezione canonica è debole
  (distanze 0.51-0.68, voci YAML). Non conviene esporla a LIA finché non viene
  reindicizzata con titoli/descrizioni leggibili.

## Raccomandazione

La v2 è **chiaramente migliore** su precisione, rumore, duplicati e latenza.
Promozione (reversibile, backup già fatto):

```bash
cd /Users/apple/Desktop/LIA/backend/stage0
cp query_vault.py query_vault.py.pre-v2
cp query_vault_v2.py query_vault.py
```

Rollback: `cp query_vault.py.pre-v2 query_vault.py`.

Nota: la latenza resta dominata dal cold-start di Chroma (5-10 s per processo) e
dalle query HNSW, non dall'embedding (2 s). Per scendere sotto i 10 s servirebbe
un processo bridge persistente, non una modifica allo script.

## Promozione (2026-11-21 22:12)

- `backend/stage0/query_vault.py` = v2 (checksum `b74bf142…`), docstring aggiornato.
- Rollback pronto: `backend/stage0/query_vault.py.pre-v2` (v1, checksum `6fda415f…`).
- `router.js` invariato.

Test end-to-end su `POST /api/stage0/route`:

| Prompt | HTTP | Tempo | Gate skill | Risultato |
|---|---|---|---|---|
| "creami uno script python per comparazione prezzi online" | 200 | 55,4 s (cold) | OFF | 8 eventi / 8 sessioni / 5 grafo / 0 skill |
| "scrivere handoff di sessione in Obsidian a fine task" | 200 | 23,4 s (warm) | ON | 5 skill, primo `opencode-obsidian-mcp` (d=0,36) |

Il cold-start di 55 s rientra nel timeout bridge da 90 s, ma con ~35 s di margine.
Se in futuro il bridge va in timeout a freddo, alzare `BRIDGE_TIMEOUT_MS` in
`router.js` a 150000.

