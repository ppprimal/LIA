# Brief 2 (follow-up): Helicon + fusione skill simili in database_skills

Si applica DOPO il brief database-skills.md, modificando ingest.py/query_skills.py e rieseguendo.

## Helicon
Helicon (/Applications/Helicon.app) e' un frontend per Muse: non ha SKILL.md propri,
risolve le skill tramite il catalogo di Muse. Quindi aggiungi alle radici di ingestione:
- helicon -> ~/.local/share/muse/skills (stesso percorso della radice `muse`, etichetta diversa).
Rapporto nel manifest conteggi grezzi anche per helicon.

## Fusione (solo dentro il database, MAI sui file originali)
Motivo: gli harness caricano le skill dai loro file nativi; fondere i file su disco li comprometterebbe.
Nel DB invece i duplicati rubano posti nei top-K della ricerca semantica. Regole:
1. Normalizza ogni documento: name (minuscolo, trim), description, body.
2. Gruppo = stesso name normalizzato.
3. Dentro un gruppo, fondi i documenti con testo normalizzato identico (hash sha256 di
   name+description+body normalizzati) OPPURE stessa description identica e stesso name:
   -> UN documento canonico.
4. Documento canonico:
   - body/testo embedding: quello del documento piu lungo del gruppo fuso.
   - metadata: name, description, path (del piu lungo), plus
     `harnesses` = elenco unito degli harness di origine, `paths` = tutti i path sorgente
     (JSON string), `merged_from` = numero di documenti fusi.
   - id: `merged:<name>:<hash breve>` stabile.
5. Documenti con stesso name ma description/body diversi restano separati (varianti vere:
   fonderle perderebbe istruzioni specifiche).
6. query_skills.py: output aggiunge `harnesses` (array) e `merged_from` (int) oltre ai campi attuali.
7. manifest.json aggiunge: `raw_total` (documenti trovati su disco, atteso 1829+104 helicon=1933),
   `collection_total` (documenti dopo fusione), `merged_groups` (gruppi con merged_from>1),
   `merged_away` (= raw_total - collection_total), per_harness grezzi invariati.

## Riverifica
- Riesegui ingestione completa.
- Query prova 1: "cercare informazioni su GitHub e fare ricerca web" -> in top-5 deve esserci
  `research` UNA sola volta anche se presente in claude/agents/opencode/helicon.
- Aggiorna verify.txt con le prove e i numeri raw vs fusi.
- Non modificare server.js/frontend/test.
