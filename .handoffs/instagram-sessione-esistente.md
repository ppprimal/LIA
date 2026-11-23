# Brief per LIA — Instagram salvati via sessione utente già esistente + YouTube (delegato)

Fatti verificati dal watcher:
- Esiste già una sessione Instaloader creata dall'utente con login interattivo: `~/.config/instaloader/session-palumb_boss-fresh` (e `session-palumb_boss`). NON serve nessuna password e NON devi chiederla/gestirla. Usa solo il file di sessione già presente, in sola lettura, senza copiarlo in vault o in altri percorsi.
- Sono aperti per l'utente: pagina login Instagram nel browser e terminale con `instaloader --login=palumb_boss` pronto, come fallback se la sessione è scaduta.
- Per YouTube: nel vault Obsidian esiste skill "OAuth Gemini opencode plugin" (plugin Google OAuth per Gemini/OpenCode, NON scope YouTube) e riferimenti YouTube nei cluster skill (Skill_Unificate/Cluster_Creative,_3D,_Games_e_Media.md). Valuta tu cosa è davvero utilizzabile.

Task Instagram:
1. Testa la sessione esistente con Instaloader in modalità sola lettura dei metadati dei post salvati (niente password). Se la sessione è valida: scarica i salvati (metadati + media) in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media/` e indicizza i metadati testuali redatti fail-closed in `vault_instagram` con `database_vault/ingest_instagram.py` (adattalo se serve alla sorgente instaloader). Riporta conteggi: post trovati, media scaricati (n. e MB), documenti in vault.
2. Se la sessione è scaduta/bloccata (feedback_required o login error): FERMATI, non riprovare in loop, e scrivi nel blocker che il gate utente è già aperto (browser + terminale) e che riproverai alla sua conferma. Non dichiarare successo senza conteggi reali.

Task YouTube:
3. Leggi la skill OAuth e il cluster media: stabilisci se esiste un metodo già collaudato per i salvati/Watch Later (API YouTube con OAuth utente interattivo, Takeout, o altro). Prepara `database_vault/ingest_youtube.py` alla sorgente reale disponibile e scrivi in `.handoffs/youtube-gate.md` l'UNICA azione utente necessaria (o "nessuna" se un metodo locale già funziona). Nessun cookie estratto da te.

Non riavviare il server LIA. Consegna: esiti con conteggi reali per Instagram, gate YouTube in 3 righe.
