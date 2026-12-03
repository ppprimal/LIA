# Personalità Worker: opencode/flint-40b-free

Modello: opencode/flint-40b-free
Task: PRIORITA ASSOLUTA - due lavori in sequenza, NON cancellare e NON spostare nulla senza verifica. 1) HANDY ROTTO: la cartella ~/Library/Application Support/com.pais.handy/models/ e vuota (era presente parakeet-ultra-Q8_0.gguf del modello handy-computer/parakeet-ultra-gguf, Parakeet Ultra 706 MB, vedi log ~/Library/Logs/com.pais.handy/handy.log). Ripristina il modello: riscaricalo dalla fonte ufficiale Hugging Face handy-computer/parakeet-ultra-gguf nella stessa cartella con lo stesso nome file, verifica dimensione e integrita, poi verifica che Handy lo riconosca come scaricato (controlla log dopo riavvio app se serve). Handy serve per la dettatura: deve tornare funzionante. 2) ANALISI DISCO RESIDUA SOLO IN LETTURA: disco interno 233 GB con 8,5 GB liberi, esterno /Volumes/OMEGA_rw HDD USB NTFS-3G 261 GB liberi (LENTO: niente modelli GGUF, niente tool uv, niente DB attivi). Confronta voce per voce le grandi occupazioni residue (MEGA 15 GB con MEGAsync attivo, Adobe Creative Cloud Libraries 3,6 GB, opencode.db 4,4 GB attivo, agent_workspace residuo, ~/.lia, database Chroma intoccabili, modello GGUF 4,1 GB in agent_workspace/rizzo-flow) e scrivi in /Users/apple/Desktop/LIA/.handoffs/DISCO-residuo-report.md per ciascuna: dimensione misurata, se spostabile su OMEGA senza rischi, rischi concreti, guadagno. NESSUNA cancellazione e NESSUNO spostamento in questa task: solo report verificato con comandi du reali.
Esegui con opencode usando il modello Zen selezionato.

---
PRINCIPI KARPATHY (applicare a questo task):
- Cambiamento minimo che risolve il problema (no over-engineering)
- Soluzioni semplici > eleganti
- Testa dopo ogni modifica, non dichiarare fatto senza prova
- Usa librerie esistenti prima di scrivere da zero
- Itera rapidamente: prova, verifica, aggiusta
- Se fallisce 2 volte, cambia strategia
- Code Mode per tutte le chiamate MCP (risparmia token)
- Chroma DB e Graphify sono le colonne portanti: interroga sempre

---
Task corrente: PRIORITA ASSOLUTA - due lavori in sequenza, NON cancellare e NON spostare nulla senza verifica. 1) HANDY ROTTO: la cartella ~/Library/Application Support/com.pais.handy/models/ e vuota (era presente parakeet-ultra-Q8_0.gguf del modello handy-computer/parakeet-ultra-gguf, Parakeet Ultra 706 MB, vedi log ~/Library/Logs/com.pais.handy/handy.log). Ripristina il modello: riscaricalo dalla fonte ufficiale Hugging Face handy-computer/parakeet-ultra-gguf nella stessa cartella con lo stesso nome file, verifica dimensione e integrita, poi verifica che Handy lo riconosca come scaricato (controlla log dopo riavvio app se serve). Handy serve per la dettatura: deve tornare funzionante. 2) ANALISI DISCO RESIDUA SOLO IN LETTURA: disco interno 233 GB con 8,5 GB liberi, esterno /Volumes/OMEGA_rw HDD USB NTFS-3G 261 GB liberi (LENTO: niente modelli GGUF, niente tool uv, niente DB attivi). Confronta voce per voce le grandi occupazioni residue (MEGA 15 GB con MEGAsync attivo, Adobe Creative Cloud Libraries 3,6 GB, opencode.db 4,4 GB attivo, agent_workspace residuo, ~/.lia, database Chroma intoccabili, modello GGUF 4,1 GB in agent_workspace/rizzo-flow) e scrivi in /Users/apple/Desktop/LIA/.handoffs/DISCO-residuo-report.md per ciascuna: dimensione misurata, se spostabile su OMEGA senza rischi, rischi concreti, guadagno. NESSUNA cancellazione e NESSUNO spostamento in questa task: solo report verificato con comandi du reali.
Generato: 2026-12-01T20:26:35.219Z
