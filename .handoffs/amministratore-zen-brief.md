# Amministratore LIA: Nemotron sceglie modello Zen, ambiente, skill, repo e personalita

## Idea approvata dall'orchestratore (con 2 correzioni vincolanti)
- I modelli OpenCode Zen gratuiti (beam-free, deepseek, nemotron, big-pickle...) sono i **worker di reasoning** principali: forti e a costo zero, ma lenti (40-52s a risposta, verificato da helicon) e soggetti a rate limit.
- L'**Amministratore** e Nemotron (API NVIDIA, veloce): NON esegue la task, decide. Un Python non puo valutare benchmark che cambiano: l'Amministratore legge lo stato vivo dei modelli Zen e decide da LLM.
- Correzione 1: la decisione deve essere UNA chiamata breve con contesto compatto + cache delle sonde (refresh periodico, non una sonda per task, altrimenti la latenza Zen esplode).
- Correzione 2: Python resta solo come validatore fail-closed: se la risposta dell'Amministratore non e JSON valido, si usa il default sicuro (opencode + ultimo modello noto buono). Mai bloccare una task per un parse fallito.

## Tranche 1 (QUESTA) — Registro vivo dei modelli Zen + personalita, solo aggiunte
1. Nuovo DB SQLite `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3` con tabelle:
   - `modelli_zen` (nome, provider, attivo, rate_limited, ultimo_errore, latenza_ms_ultima, latenza_ms_media, successi, fallimenti, ultimo_probe)
   - `personalita` (modello, punti_forza, punti_deboli, task_ideali, note, aggiornata_il)
2. Script `backend/amministratore/probe_zen.py`: elenca i modelli Zen disponibili (da `opencode models` o endpoint configurato), sonda ciascuno con prompt minimo ("rispondi solo: ok", timeout 120s perche i modelli lenti rispondono a 40-52s), aggiorna `modelli_zen`. Deve poter girare in loop lento (es. ogni 30 min) senza bloccare il server.
3. Popola `personalita` con i dati gia verificati: beam-free OK ~44s; big-pickle OK ~52s; deepseek-v4.1-flash-free timeout >90s (sospetto rate limit); gli altri `da sondare`.
4. Report `.handoffs/amministratore-zen-report.md`: modelli trovati, esito sonde, contenuto tabelle.

## Tranches successive (NON ora, le delega l'orchestratore dopo verifica)
- T2: nodo Amministratore in LangGraph prima della scelta harness: Nemotron riceve task + Stage0 + cache modelli + skill + repo top da vault_skill_repo e restituisce JSON {modello_zen, harness, skills, repos, personalita}; fallback: se tutti i Zen sono rate_limited, la task va a Nemotron/Aider come esecutore.
- T3: runner harness con `--model` scelto, rilevamento rate limit, marcatura nel DB, retry/fallback.
- T4: file personalita generato a ogni dispatch (`personalita/<modello>.md`) e aggiornamento statistiche a fine run (feedback empirico, probabilita solo da conteggi reali).

## Divieti
Non riavviare il server LIA. Non modificare router/harness/langgraph esistenti in questa tranche. Nessuna cancellazione. Sonde con prompt innocui, mai credenziali.
