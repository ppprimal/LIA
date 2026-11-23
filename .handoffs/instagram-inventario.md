# Brief per LIA — Instagram salvati: inventario locale e vault dedicato (delegato)

Contesto: LIA eredita la visione CORA da `/Users/apple/Desktop/Pietro/02_Documenti/CORA_VISIONE_DIRETTIVE.md`. Orchestratore = watcher; esegui tu.

Task (solo inventario, nessuna azione su Instagram):
1. Cerca SOLO dati già presenti in locale: cartelle Download/export Instagram (es. `~/Downloads`, `~/Documents`, Desktop, OMEGA), file come `saved_posts`, export Meta (ZIP/JSON/HTML), cartelle con video/post salvati. Non aprire browser loggati, non estrarre cookie, non chiedere password, non fare login per conto dell'utente.
2. Se trovi dati: crea collection Chroma dedicata `vault_instagram` nello store esistente `/Users/apple/Desktop/LIA/database_vault/chroma` (symlink OMEGA), stesso embedding `embeddinggemma-2:740m` delle altre collection (mai mescolare modelli). Indicizza metadati testuali (caption, data, autore se presenti nei file locali), redazione segreti fail-closed prima dello store. Riporta conteggio documenti.
3. Se NON trovi dati locali accessibili: fermati, non inventare accessi, e scrivi il blocker esatto in `/Users/apple/Desktop/LIA/.handoffs/instagram-blocker.md` (cosa manca: es. export da fare dall'app Instagram, percorso atteso).
4. Mai segreti in chiaro. Non riavviare il server LIA.

Consegna: elenco percorsi trovati (o nessuno), collection creata sì/no con conteggio, path del report.
