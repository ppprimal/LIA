# Piano disco verificato da Muse (1 dic 2026) - esecuzione delegata a LIA

## Situazione misurata (du/df reali, non stime)
- Disco interno: 233 GB, **221 MB liberi (100%)**. Volume esterno disponibile: `/Volumes/OMEGA_rw` 466 GB, **261 GB liberi**.
- Voci grandi misurate: `/Users/apple/agent_workspace` 19 GB; `/Users/apple/MEGA` 15 GB; `/usr/local` 20 GB (Homebrew); `/Users/apple/Library/Application Support` 19 GB (Google 5,4 + Adobe 4,1 + Notion 1,8 + Cursor 1,7); `/Users/apple/.local` 9,1 GB di cui `share/opencode/opencode.db` 4,4 GB e cache `share/uv` 2,0 GB; `/Users/apple/.cache` 991 MB; `/Users/apple/.cargo` 1,3 GB; `/Users/apple/.lia` 1,3 GB; Desktop 3,3 GB.

## Classificazione Muse
- **NON SPOSTARE**: `/usr/local` (Homebrew si rompe), `opencode.db` attivo, collezioni Chroma `database_vault`, `Application Support` di app attive, swap/sistema.
- **SI PUÒ SPOSTARE (rigenerabile)**: `~/.local/share/uv` 2,0 GB (cache pacchetti Python), `~/.cache` 991 MB, parte registry di `~/.cargo`.
- **DA DECIDERE CON L'UTENTE (non toccare ora)**: `MEGA` 15 GB (cartella sync cloud), `agent_workspace` 19 GB (progetti: rizzo-flow 4,1, opencode_source 2,1, memory_vault 1,9, opsdeck 1,3, free_llm_hub 1,2, design_repos 1,1, minimal-js-env 1,0), app `Antigravity.app` 456 MB + `Antigravity IDE.app` 746 MB (utente le ha già rimosse dal progetto).

## Cosa deve fare LIA (solo questo, in ordine)
1. Crea `/Volumes/OMEGA_rw/LIA-offload/` se manca.
2. Sposta `~/.local/share/uv` in `/Volumes/OMEGA_rw/LIA-offload/uv` con `rsync -a`, verifica con `du -sh` su entrambe le copie e conteggio file; solo se i numeri coincidono, cancella l'originale e crea il symlink `~/.local/share/uv -> /Volumes/OMEGA_rw/LIA-offload/uv`. Riporta GB liberati misurati con `df -h /System/Volumes/Data` prima/dopo.
3. Stessa procedura per `~/.cache` **solo** per le sottocartelle più grandi di 100 MB che elenchi nel report (niente symlink se una sottocartella è di un'app attiva in questo momento: in quel caso copiala soltanto e segnalala).
4. Per `agent_workspace`: **solo copia di verifica** `rsync -a` verso `/Volumes/OMEGA_rw/LIA-offload/agent_workspace/` e report di esito/dimensioni. NON cancellare l'originale: la decisione è dell'utente.
5. Non toccare altro. Mai riavviare il server porta 5000.
6. Nel messaggio finale: GB liberi prima/dopo (da `df`), cosa hai spostato con verifica, cosa hai solo copiato, errori incontrati. Se un comando fallisce per spazio (ENOSPC), fermati e dichiaralo invece di ruotare modelli all'infinito.
