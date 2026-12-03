# Valutazione embedding — misure reali (2026-11-23, orchestratore)

## Correzione preliminare (importante)
Il vettore reale di `embeddinggemma-2:740m` e **768 dimensioni** (misurato su /api/embed e su peek di ogni collezione). Il "512" e il campo interno `embedding_length`; l'output (`embedding_length_out`) e 768. Le schede prefatti che parlavano di "proiezione 768->512" erano sbagliate: non esiste alcuno spazio a 512. I database Chroma di LIA sono tutti a 768d.

## Stato collezioni (riconteggiato, peek dimensione)
14 collezioni, TOTALE 29.960 doc, tutte 768d:
vault_eventi 12057 · vault_grafo 8162 · vault_ext_esl_islp 3663 · vault_graphify 2669 · vault_ext_chroma_datasets 2323 · vault_skill_repo 455 · vault_repo 330 · vault_skill 155 · vault_obsidian_v2 65 · vault_obsidian_canonico 65 · vault_instagram 12 · test 2+2 · vault_lessico 0.
Nota: vault_eventi misurava 18.849 in una lettura precedente e 12.057 ora: la collezione e stata ricostruita/deduplicata dai lavori recenti (auto-ingest/loop2_organize). Il valore attuale verificato due volte e 12.057.

## Throughput misurato (embeddinggemma, istanza principale)
- Testi brevi: batch=1 → 4,8 doc/s; batch 16-64 → ~15 doc/s.
- Documenti lunghi (codice ~1200-2000 char): 1,9 doc/s (1000 doc in 537s), anche in batch — il collo e la lunghezza + carico condiviso (loop frontend attivo).
- Costi di re-indicizzazione stimati da queste misure: vault_eventi ~1,5-2h a 1,9 doc/s (meno se testi brevi/in batch ottimizzato); intero vault 29.960 doc: mezza giornata di macchina a pieno carico. Fattibile ma non gratis: va pianificato a finestre.

## Spazio disco (il vincolo vero)
- Interno: 233Gi, **~0,7-2 GiB liberi** (critico, oscilla). ~/.ollama/models = 3,6G (spark-x2.5-4b 2,6G + embeddinggemma 1,3G).
- OMEGA: 466Gi, 274 GiB liberi — ma e un mount macFUSE sincrono: scrittura streaming ~1,7 MB/s, operazioni per-file ~0,03 MB/s, e **chmod vietato** → Ollama NON puo tenere i modelli direttamente su OMEGA (pull fallisce alla finalizzazione: verificato con qwen3-embedding).
- Soluzione verificata: immagine disco APFS sparsa su OMEGA (`/Volumes/OMEGA_rw/ollama_models.sparseimage`, 12G, montata in /Volumes/OLLAMA_IMG): dentro, Ollama funziona normalmente (qwen3-embedding:0.6b scaricato e registrato, 639MB). L'immagine resta su OMEGA ma si comporta come disco locale.

## Candidati (dimensioni da registry Ollama, misurate senza download)
| Modello | Disco | Dim | Note |
|---|---|---|---|
| nomic-embed-text | 274 MB | 768 | leggero, inglese-centrico |
| qwen3-embedding:0.6b | 639 MB | 1024 | multilingua, gia sull'immagine di test |
| mxbai-embed-large | 670 MB | 1024 | buono inglese/codice |
| bge-m3 | 1.158 MB | 1024 | multilingua forte (italiano), retrieval ibrido |
| snowflake-arctic-embed2 | 1.160 MB | 1024 | multilingua |
| qwen3-embedding:4b | 2.497 MB | 2560 | qualita alta, pesante |
| qwen3-embedding:8b | 4.677 MB | 4096 | massimo, molto pesante |

## Test comparativo testa-a-testa: NON eseguito (motivo misurato)
Una seconda istanza Ollama da CLI su questa macchina gira solo CPU: qwen3-embedding non risponde nemmeno a un singolo embedding breve in 280s. Il confronto qualitativo richiede che il modello nuovo giri sull'istanza App (GPU/Metal), che oggi legge i modelli dal disco interno pieno. Quindi il confronto e rimandato DOPO il passo infrastrutturale qui sotto; qualsiasi numero inventato oggi sarebbe falso.

## Raccomandazione (in ordine)
1. **Non toccare embeddinggemma adesso**: e coerente in tutto il vault (768d), funziona, Stage0 produce hit pertinenti. Il problema non e il modello attuale, e dove mettere quelli nuovi.
2. **Passo infrastrutturale (una tantum, delegabile a LIA con riavvio Ollama fatto dall'orchestratore)**: spostare i modelli Ollama sull'immagine APFS su OMEGA — symlink `~/.ollama/models` -> `/Volumes/OLLAMA_IMG/models` (immagine montata all'avvio), riavvio app Ollama, verifica che embeddinggemma risponda identico. Libera anche ~3,6G sul disco interno critico.
3. **Poi** scaricare bge-m3 (prima scelta per italiano+codice) e/o qwen3-embedding:4b sull'immagine e costruire collezioni parallele `*_bge` partendo da vault_eventi, con set fisso di query A/B (italiano, coding, instagram) contro le collezioni gemma: si cambia modello solo dove l'A/B vince in modo netto.
4. **Da non fare**: modelli sul disco interno (660MB liberi: un pull lo riempie e mette a rischio il sistema — gia successo oggi con un pull interrotto, ripulito); modelli diretti su OMEGA FUSE (chmod fallisce); re-indicizzazione totale in una volta sola (ore di Ollama condiviso col loop: a tranche per collezione).

## Asset gia pronti per il passo 2-3
- Immagine: /Volumes/OMEGA_rw/ollama_models.sparseimage (montata: /Volumes/OLLAMA_IMG) con qwen3-embedding:0.6b registrato.
- Dataset di test: /Volumes/OMEGA_rw/LIA_PREFATTI/codesearchnet/codesearchnet_python.jsonl (1000 coppie) e collezione prefatti_codesearchnet_test (gemma, distanze query 0,46-0,64).
