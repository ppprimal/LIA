# DISCO-residuo-report
Report occupazione disco — SOLO LETTURA. Nessuna cancellazione, nessuno spostamento eseguito.
Tutte le dimensioni sono misurate con `du -sh` / `df -h` reali.

## Stato disco (misure attuali)

| Disco | Totale | Usato | Libero (df) | Uso | Note |
|-------|--------|-------|-------------|-----|------|
| Interno (`/`, /dev/disk1s5s1) | 233 GiB | ~12-151 GiB (df incoerente su APFS) | **6.8 GiB** (df) | 65% | Criticamente pieno. Task segnala ~8.5 GB liberi; scarto di misura APFS, in ogni caso < 10 GB liberi. |
| Esterno OMEGA (`/Volumes/OMEGA_rw`, /dev/disk2s1, NTFS-3G) | 466 GiB | 205 GiB | **261 GiB** | 44% | Lento (HDD USB). Vincoli task: niente modelli GGUF, niente tool uv, niente DB attivi su OMEGA. |

## Occupazioni residue voce per voce

| # | Elemento | Percorso | Dimensione misurata | Spostabile su OMEGA senza rischi? | Rischi concreti | Guadagno |
|---|----------|----------|---------------------|-----------------------------------|-----------------|----------|
| 1 | MEGA (sync MEGAsync attivo) | `~/MEGA` | **15 G** | NO (sconsigliato) | MEGAsync ha il sync attivo su path locale; spostare su HDD NTFS-3G esterno e lento corrompe/Interrompe il sync, genera conflitti file e errori MEGAsync. Serve riconfigurare la cartella sync di MEGAsync; NTFS-3G non è adatto a sync attivo. | 15 G |
| 2 | Adobe Creative Cloud Libraries | `~/Library/Application Support/Adobe/Creative Cloud Libraries` | **3.6 G** | NO (sconsigliato) | Le app Adobe si aspettano la cache CC Libraries locale; NTFS-3G non è supportato da Adobe e un disco esterno lento rompe il sync delle librerie e può generare errori nelle app Creative Cloud in esecuzione. | 3.6 G |
| 3 | opencode.db (attivo) | `~/.local/share/opencode/opencode.db` | **5.1 G** (mtime 2026-12-01 21:37, in uso) | NO | DB attivo di OpenCode; SQLite su NTFS-3G esterno è pericoloso (corruzione) e lento. Task vincola OMEGA: niente DB attivi. Spostarlo rompe OpenCode/server LIA. | 5.1 G |
|   | opencode.db (obsoleto) | `~/.config/openwork/opencode-v2/state/opencode.db` | 6.7 M (mtime 31 ott) | SÌ (ma irrilevante) | File piccolo e non attivo; trascurabile. | 0.007 G |
| 4 | agent_workspace (residuo, totale) | `~/agent_workspace` | **15 G** | NO in blocco | Contiene path assoluti attesi da tool (graphify, memory_vault, opsdeck, LIA). Spostamento in blocco rompe riferimenti. Inoltre rizzo-flow contiene modelli GGUF (vietati su OMEGA). Solo sottocartelle inattive e non-GGUF si potrebbero valutare singolarmente, previa verifica. | fino a 15 G (solo parti selezionate) |
|   ├─ rizzo-flow (modello GGUF) | `~/agent_workspace/rizzo-flow/models/rizzo-flow/spark-x2.5-4b-rizzo-flow-lora-q8_0.gguf` | **4.1 G** | NO | Task vieta espressamente modelli GGUF su OMEGA (lento + vincolo). | 4.1 G |
|   ├─ memory_vault | `~/agent_workspace/memory_vault` | 1.5 G | NO (attivo) | Memoria attiva dell'agente; spostamento rompe i riferimenti di memoria/skill. | 1.5 G |
|   ├─ opsdeck / free_llm_hub / design_repos / ... | varie | 1.2-1.5 G ciascuna | SOLO se inattive | Richiede verifica caso per caso che nessun tool punti a quei path. | varie |
| 5 | ~/.lia | `~/.lia` | **606 M** | NO (sconsigliato) | Contiene `auth_token`, sessioni, workspaces e config di LIA in uso; spostamento rompe autenticazione e sessioni attive (incluso il server LIA sulla porta 5000, che non va fermato). | 606 M |
| 6 | Database Chroma | `/Volumes/OMEGA_rw/cora/chroma_db.sqlite` (+ shm/wal) | **51 M** | N/A (già su OMEGA) | Intoccabile per task. Già residente su OMEGA; non spostare, non toccare. | 0 G (già su OMEGA) |
| 7 | Modello Handy ripristinato | `~/Library/Application Support/com.pais.handy/models/parakeet-ultra-Q8_0.gguf` | **740.363.168 byte (~706 MiB)**, SHA256 verificato vs HF `handy-computer/parakeet-ultra-gguf` | NO | Modello GGUF attivo per Handy (dettatura); va sull'interno dove Handy lo si aspetta. Non spostare su OMEGA (GGUF vietato + Handy non lo troverebbe). | N/A (ripristinato, non da liberare) |

## Sintesi

- Spazio recuperabile **senza rischi**: quasi nulla. Tutte le voci grandi sono o attive (opencode.db 5.1 G, ~/.lia 606 M, agent_workspace in uso), o con vincoli espliciti (GGUF su OMEGA vietato, DB attivi su OMEGA vietato), o inadatte a NTFS-3G esterno lento (MEGA sync 15 G, Adobe CC Libraries 3.6 G).
- L'unico margine è l'agente_workspace, ma solo su sottocartelle **inattive e non-GGUF**, da selezionare una a una con verifica che nessun tool faccia riferimento ai relativi path assoluti.
- Nessuna operazione di cancellazione o spostamento è stata eseguita in questa task: solo misure `du`/`df` reali e analisi dei rischi.

## Raccomandazione

Per liberare spazio sull'interno (criticamente pieno, < 10 GB liberi) senza rischi, procedere per sottrazione di contenuti **inattivi** dentro `~/agent_workspace` (es. report, archivi, clone vecchi) mai di modelli GGUF, DB attivi o cartelle sync di MEGAsync/Adobe. Evitare OMEGA per tutto ciò che è attivo o è un modello GGUF.
