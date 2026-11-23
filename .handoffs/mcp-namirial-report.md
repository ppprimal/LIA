# MCP Namirial/PEC — ricerca GitHub (verifica orchestratore, 2026-11-20)

## Esito delega LIA
Sessione LIA `namirial-mcp-ricerca`: FALLITA. Come `pec-sessione-ricerca`,
`pec-sessione-ricerca2` e `pec-recap-live`, ha restituito di nuovo il riepilogo
della sessione OpenCode `ses_f9b95e3e...` (firecrawl), non pertinente, senza
report. Il runner LIA/OpenCode ha un guasto sistematico nel recupero risultati.
Verifica quindi rifatta direttamente con `gh`.

## Verdetto
**Nessun MCP dedicato Namirial/PEC italiana esiste su GitHub.**
- `gh search repos "namirial mcp"` → 0 risultati.
- `gh search repos "pec mcp"` → solo progetti omonimi non pertinenti
  (e-SUS PEC sanitario brasiliano, Pecron, peck BSV).
- Repo Namirial esistenti: `pagopa/pn-ec-namirial-pec` (integrazione PagoPA SEND,
  non mailbox utente, non MCP), design system, client firma. Nessuno è un MCP.

## Alternativa attivabile: MCP IMAP generico
La PEC Namirial è una mailbox: un MCP IMAP generico può leggerla se il piano
casella abilita IMAP (da verificare sulle impostazioni casella, host/porta nel
portale webmail già aperto).
Candidati verificati con `gh repo view`:
| Repo | Stelle | Aggiornato | Note |
|---|---:|---|---|
| nikolausm/imap-mcp-server | 136 | 2026-11-16 | TypeScript, IMAP+SMTP multi-mailbox, credenziali cifrate AES-256 |
| randomparity/rusty-imap-mcp | 6 | 2026-11-17 | "Security first", piccolo/neonato |

## Piano di attivazione (5 step, non ancora eseguito)
1. Verificare nel portale Namirial che la casella abbia IMAP attivo e annotare host/porta/SSL.
2. Clonare `nikolausm/imap-mcp-server` in locale e leggere README/codice prima di avviarlo (mai install alla cieca).
3. L'UTENTE inserisce le credenziali nel vault cifrato dell'MCP (mai via chat, mai a LIA/orchestratore).
4. Registrare l'MCP nel client (LIA/OpenCode) puntando solo a lettura (search/read), invio disabilitato.
5. Test su una sola casella: elenco ultimi messaggi → recap in `~/Desktop/PEC-export/RECAP.md`, poi seconda casella.

## Stato lavori collegati
- `~/Desktop/PEC-export/{daniela,felice}/` e `RECAP.md` creati dall'orchestratore
  (la delega LIA `pec-recap-live` era fallita allo stesso modo, nessun file prodotto da LIA).
- Entrambe le PEC: login effettuato manualmente dall'utente in Chrome.
