# Brief per LIA — Ingest completo del vecchio vault CORA in vault_eventi (delegato)

Contesto: prima di qualsiasi quarantena/cancellazione CORA, l'utente vuole la prova che il vecchio store CORA sia dentro LIA. Il tuo report precedente conteneva un errore: il vault LIA vive in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma` (symlink da `database_vault/chroma`), NON in `/Volumes/OMEGA_rw/cora`. Correggi e procedi.

Task:
1. Inventaria il vecchio store: `/Volumes/OMEGA_rw/cora/chroma_db*` e contenuti testuali CORA in `/Volumes/OMEGA_rw/cora` (collection, conteggi documenti, tipi di record). Sola lettura sul vecchio store.
2. Ingest in `vault_eventi` (store LIA attuale, embedding embeddinggemma-2:740m, mai mescolare modelli): importa i record testuali del vecchio vault CORA che NON sono già presenti in vault_eventi (dedup per id/contenuto), redazione segreti fail-closed prima dello store. Checkpoint riprendibile e conteggi prima/dopo. Se il vecchio store usa un embedding diverso, re-indicizza i TESTI con il modello corrente, non copiare vettori.
3. Verifica: query semantiche campione su temi CORA (almeno 5) con hit dal vecchio corpus; conteggio finale vault_eventi; elenco di cosa NON è importabile (binari, media, vettori senza testo) e perché.
4. Aggiorna `/Users/apple/Desktop/LIA/.handoffs/cora-cancellazione-report.md`: correggi la sede del vault LIA, aggiorna la classificazione di `/Volumes/OMEGA_rw/cora` alla luce dell'ingest (coperto solo se la verifica passa), e i documenti `~/Desktop/Pietro/02_Documenti/CORA/` restano unico-a-rischio finché non sono in un vault.
5. NON cancellare/spostare nulla. Non riavviare il server LIA.

Consegna: conteggi prima/dopo, esito verifiche, report aggiornato.
