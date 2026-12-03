# FIX ricerca semantica — brief per LIA (2026-11-27)

Prove dell'orchestratore (verificate oggi, non fidarti: riverifica):
- `curl http://127.0.0.1:11434/api/tags` -> connessione rifiutata (Ollama spento, binario presente in /usr/local/bin/ollama).
- `POST http://127.0.0.1:5000/api/embeddings` -> "Cannot POST /api/embeddings" (route mancante in backend).
- Oggi la ricerca su Chroma funziona solo per parole chiave (`where_document $contains`).

Direttive utente da applicare anche nel codice:
- Chroma e' memoria SEMPRE attiva, non uno strumento scelto da LangGraph: va interrogata molto piu' spesso (subagenti Nemotron, amministrazione, worker).
- Amministrazione = Muse + OpenCode Zen + Skill Karpathy (solo amministrazione); lavoro solo NVIDIA. Giudice = amministrazione stessa, stesso contesto.

Task (in ordine):
1. Implementa `POST /api/embeddings` nel backend: proxy verso Ollama `/api/embeddings` (modello gia' presente in locale, scoprilo con `ollama list`), validazione input, timeout, errore JSON chiaro se Ollama e' giu' (mai crash, mai risposta HTML di Express).
2. Ricerca semantica su Chroma: endpoint/funzione che data una query calcola l'embedding e cerca per similarita' nelle collezioni vault_*; fallback automatico a keyword `$contains` se l'embedding fallisce. NON deve bloccare: se Ollama e' freddo, rispondi subito col fallback e riscalda in background (ricerca asincrona, mai sincrona bloccante per minuti).
3. Punto di integrazione: il percorso task (stage0/router o equivalente) interroga Chroma SEMPRE a inizio task (task simili, errori passati, prompt riusciti), non solo se LangGraph lo sceglie.
4. Test: aggiungi/aggiorna test in `test/` per: route embeddings OK, route embeddings con Ollama giu' (errore JSON), ricerca semantica con fallback keyword. Suite esistente deve restare verde (run: `node --test test/*.test.js`).

VINCOLI ASSOLUTI:
- NON riavviare, killare o toccare il server LIA su porta 5000 (LaunchAgent com.apple.lia-server): al riavvio ci pensa l'orchestratore dopo aver verificato il diff.
- NON toccare il DB modelli salvo lettura. Zen solo amministrazione, lavoro solo NVIDIA.
- Backup prima di modificare file esistenti (copia .bak_orchestratore con data), modifiche minime, niente refactor non richiesti.
- Rispondi in italiano, niente emoji. Report finale SOLO con prove: comandi eseguiti e loro output reale (test, curl), file modificati con percorso. Se una cosa non riesci a farla, dillo e spiega il blocco: vietato dichiarare "fatto" senza prova.
