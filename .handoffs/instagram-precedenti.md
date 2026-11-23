# Brief per LIA — Precedenti Instagram nelle tue memorie (SOLO ricerca, nessun login/download)

Contesto: l'utente dice di aver già fatto molte volte su OpenCode la task "scaricare/visualizzare i salvati Instagram". Prima delega si è fermata: nessun file locale. Ora cerca TU nei tuoi vault cosa risulta già fatto, prima di dichiarare il blocker definitivo.

Task:
1. Interroga il vault Chroma `vault_eventi` (store `database_vault/chroma`, stesso bridge Python che usi per stage0: `backend/stage0/query_vault.py` o equivalente esistente) con query semantiche: "instagram salvati", "instagram download video salvati", "instaloader", "yt-dlp instagram", "instagram saved posts scaricare". Per ogni hit rilevante riporta: session_id/fonte, data se presente, metodo/tool usato, esito (successo/fallito/parziale), eventuali path di output citati.
2. Cerca anche testualmente negli estratti locali già presenti in LIA (database_sessions e file di sessione già estratti, grep su "instagram") senza nuove estrazioni massive.
3. Se emerge un metodo già riuscito: scrivi la ricetta esatta (comandi/tool, prerequisiti, dove finivano i file) e verifica se quel percorso di output esiste ancora in locale (solo ls). Se emerge che serviva login/cookie dell'utente: dillo esplicitamente.
4. Scrivi il risultato in `/Users/apple/Desktop/LIA/.handoffs/instagram-precedenti-report.md`. NON fare login, NON scaricare nulla, NON chiedere password, NON estrarre cookie in questa fase. Non riavviare il server LIA.

Consegna: path report + sintesi: metodo trovato sì/no, esiti passati, prerequisito utente se serve.
