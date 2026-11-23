# Ricerca sessione OpenCode PEC — report verificato (orchestratore)

Data verifica: 2026-11-20. Sola lettura. Nessun valore di credenziale riportato.

## Dove OpenCode salva le sessioni
`/Users/apple/.local/share/opencode/opencode.db` (SQLite, tabelle
`session`/`message`/`part`, 2515 sessioni) + `storage/`. Testo in chiaro, non cifrato.

## Sessioni candidate (query titoli + conteggi parole in `part`)
| Sessione | Titolo | Parti | credenziali | password | namir | webmail | vault | chroma |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| ses_ea168ba90ffej0w0EOhecdzBEP | PEC dani | 4706 | 171 | 281 | 248 | 146 | 91 | 0 |
| ses_ec06ba3f8ffe0C6khKm347rtHH | Rintracciare PEC Daniela Zagaria | 221 | 2 | 10 | 5 | 8 | 0 | 0 |
| ses_ec062341effepo70rcOAtF1SO1 | PEC auto-lettura e riassunto WhatsApp bot | 141 | 8 | 13 | 7 | 4 | 7 | 0 |

La sessione in cui si parla di PEC/credenziali e' la prima: **PEC dani**.

## Esito delega LIA
Due tentativi (sessioni LIA pec-sessione-ricerca e pec-sessione-ricerca2):
entrambi hanno restituito una sessione non pertinente (firecrawl) e nessun report.
La sua stessa summary strutturata segnala il mismatch. Esito LIA: NON accettato.

## Credenziali: dove sono davvero
- Chiavi presenti solo per NOME in `~/agent_workspace/.env` (permessi 600):
  `PEC_ADDRESS`, `PEC_PASSWORD` (valori mai letti/mostrati in questa verifica).
- Skill `credential`: `/Users/apple/.config/opencode/skills/credential/SKILL.md`
  (politica: segreti solo in .env/Keychain 600, mai in chiaro nelle skill).

## Perche' "scappano" da Chroma
Chroma NON e' un vault: e' un database vettoriale per RAG, SQLite non cifrato.
`database_skills/ingest.py` indicizza TUTTI gli SKILL.md di 9 radici, a chunk da
1500 caratteri, e salva il TESTO dei chunk in `chroma.sqlite3`
(tabella fulltext `embedding_fulltext_search`). Chiunque legga il file puo'
recuperare i chunk con una query. Inoltre:
- skills Chroma: 3 chunk con "credenziali" (skill joho, credential, dreo-automation);
- vault Chroma (`database_vault/chroma`): 78 chunk "credenziali", 2 chunk
  "zagaria" provenienti da un documento chiamato "Rintracciare PEC Daniela Zagaria":
  le sessioni/chat vengono re-indicizzate nel vault.
Quindi il segreto non "esce" da Chroma: entra in Chroma (e in opencode.db, log,
backup) appena viene scritto in un documento indicizzato o detto in chat, e da li'
puo' essere richiamato in prompt verso modelli esterni.
