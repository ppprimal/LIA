# Backup LIA — 2026-11-21 (pre-prova Chroma v2)

## Archivi creati

| Archivio | Percorso | Dimensione | Contenuto |
|---|---|---|---|
| LIA completo | `/Volumes/OMEGA_rw/LIA_BACKUP_2026-11-21.tar.gz` | 50 MB | tutto `~/Desktop/LIA` tranne `.venv`, `node_modules`, `__pycache__`, `.DS_Store` |
| Vault Chroma | `/Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz` | 96 MB | `database_vault/chroma` reale (143 MB) |

**Nota importante:** `~/Desktop/LIA/database_vault/chroma` è un **symlink** a
`/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma`.
Per questo il database del vault è salvato nel secondo archivio: il primo contiene solo il link.

Verifica: il primo archivio contiene `backend/stage0/query_vault.py`, `router.js`,
`backend/server.js`, `package.json`; il secondo contiene `chroma.sqlite3` e le directory HNSW.

## Checksum dei file (post-promozione 2026-11-21 22:12)

```
6fda415fc5b4a0f2547423f800541809226bf7b39d3c703523f5f00f46d18683  backend/stage0/query_vault.py.pre-v2  (v1 originale = rollback)
b74bf14230b63159154405f2d0a5e20690a5cc1075655c86b6efd723d46a8621  backend/stage0/query_vault.py        (v2 PROMOSSA in produzione)
6e64e8f740260594f81044b96beba739d23683be728954f065741849e520a15c  backend/stage0/query_vault_v2.py     (copia sorgente della prova)
5a26b4c50cf64264701b25ba8b5fc0ef4dda9b85dfbcbbca140685ca7684d168  backend/stage0/router.js             (invariato)
```

## Cosa è stato promosso

Dal 2026-11-21 22:12 la produzione usa la **v2**: `query_vault.py` è la copia di
`query_vault_v2.py` (solo il docstring è stato aggiornato). `router.js` è invariato.

Modifiche in v2:
1. un solo `PersistentClient` per path (prima 4);
2. dedup sul testo normalizzato a query-time;
3. soglie di distanza per collezione (eventi 0.52, sessioni 0.53, grafo 0.55, skill 0.50);
4. `skill_repo` interrogato solo se il prompt è in dominio skill/repo/tool/handoff;
5. nuova collezione `vault_obsidian_canonico` (chiave `obsidian`, sperimentale).

## Rollback

```bash
cd /Users/apple/Desktop/LIA/backend/stage0
cp query_vault.py.pre-v2 query_vault.py
```

Il file `query_vault.py.pre-v2` è la v1 originale (checksum `6fda415f…`).
In alternativa, ripristino completo dagli archivi:

```bash
cd /Users/apple/Desktop
tar -xzf /Volumes/OMEGA_rw/LIA_BACKUP_2026-11-21.tar.gz
cd /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT
tar -xzf /Volumes/OMEGA_rw/LIA_VAULT_CHROMA_BACKUP_2026-11-21.tar.gz
```

## Avvertenza

`/Volumes/OMEGA_rw/BACKUP_LIA_2026-11-21_FAILED_rsync/` è un tentativo **incompleto**
(rsync non funziona su questo volume macFUSE: rifiuta i file temporanei `.nome.XXXX`).
Non usarlo per il ripristino.
