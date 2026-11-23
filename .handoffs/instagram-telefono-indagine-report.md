# Indagine: come furono scaricati post Instagram nella galleria del telefono

## 1. ChromaDB - Interrogazione tutte le collezioni

**Database**: `/Volumes/OMEGA_rw/cora/chroma_db.sqlite` (SQLite, 53MB, 1330 embedding)

**Query semantiche eseguite**:

| Query | Risultati | Top doc (id) | Note |
|-------|-----------|--------------|------|
| `instagram telefono` | 0 | — | Nessun match |
| `instaloader` | 0 | — | Nessun match |
| `galleria DCIM` | 0 | — | Nessun match |
| `adb push` | 0 | — | Nessun match |
| `/sdcard/DCIM` | 0 | — | Nessun match |
| `/sdcard/Pictures` | 0 | — | Nessun match |
| `download media Instagram` | 0 | — | Nessun match |
| `salvati Instagram` | 0 | — | Nessun match |
| `instagram` (keyword) | **7** | `obsidian_15954501_c24`, `c36`, `c38`, `c42`, `c43`, `c44`, `c45` | Solo riferimenti conversazionali a Instagram in log skills, **zero dati su download media** |

**Conclusione ChromaDB**: **Zero memoria di download Instagram → telefono**. I 7 hit sono solo menzioni conversazionali (API, bot, salvati Notion), nessuna traccia di script `instaloader`, `adb push`, cartelle DCIM/Pictures, o file `.mp4/.jpg` scaricati. Chroma non lo restituiva perché **mai ingerito** — l'operazione di download non fu mai loggata/salvata in memoria.

## 2. Sessioni OpenCode / log su disco

*In corso...*

## 3. Telefono via adb (sola lettura metadati)

*In corso...*

## 4. Mac - cartelle/file media Instagram e script

*In corso...*

## 5. Conclusione obbligatoria

*In corso...*
---

## Verifica indipendente orchestratore (adb + Chroma LIA, 2026-11-21)
- Telefono: Xiaomi 15T (25069PTEBG), connesso adb.
- `/sdcard/Movies/ArchivioSocial/InstagramSaved/`: **3054 file** = 2013 jpg + 855 mp4 + 184 webp + 2 jsonl. Manifest `ig_saved_manifest.jsonl` e `ig_metadata.jsonl`: **849 post** ciascuno. Nomi file = shortcode Instagram (es. `DekETwYDs2O_09.mp4`), campi manifest `id/shortcode/typename/is_video/owner/caption` = modello dati **Instaloader**. Tutti i file: run unico **2026-10-21 15:25-16:41**, mai aggiornato dopo.
- Mac: `~/.config/instaloader/session-palumb_boss.bak_20261021_150407` (backup 2026-10-21 15:04, 21 min prima del run). Telefono: `termux_setup.log` con `ONLY_FREE_OPENCODE_ZEN_MODELS`, dump UI `window_saved.xml`, `ig_screen.png` = agente OpenCode operava anche sul telefono via adb/Termux.
- Vault LIA reale (chromadb, NON il vecchio CORA interrogato da LIA): vault_eventi 18849, vault_grafo 8162, vault_skill_repo 420, vault_obsidian_canonico 65, vault_instagram 12, vault_lessico 0. I 849 post del telefono NON sono in nessuna collezione: il manifest esiste solo sul telefono, mai ingerito. Ecco perche Chroma non restituiva nulla.
- Deleghe LIA: 3 run (harness_run 29-31); la prima ha scritto solo la sezione 1 sul DB sbagliato, le altre due sono morte senza aggiornare il report (timeout worker 300s).
