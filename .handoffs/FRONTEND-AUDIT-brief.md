# Audit visivo frontend LIA — lista bug/errori/migliorie

## Obiettivo
Guardare il frontend come lo vede l'utente e produrre UNA lista concreta di problemi, non modifiche.

## Cosa devi fare
1. Osserva gli screenshot più recenti in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/screenshot/` (before/after degli ultimi cicli) e i frame di registrazione schermo se presenti. Se serve, cattura uno screenshot nuovo di `http://127.0.0.1:5000`.
2. Confronta ciò che VEDI con `frontend/DESIGN_RULES.md`: bug visivi, elementi rotti/appesi, spazi vuoti inutili, gerarchia, leggibilità, densità, coerenza, identità.
3. Segnala anche i bug funzionali visibili dall'interfaccia (es. stati di streaming che non si chiudono, pannelli vuoti, duplicati in lista conversazioni): descrivi sintomo e dove si vede, senza inventare cause nel codice.
4. Scrivi `/Users/apple/Desktop/LIA/.handoffs/FRONTEND-BUG-LIST.md` con 4 sezioni:
   - BUG VISIVI (schermata/elemento, cosa si vede, gravità alta/media/bassa)
   - ERRORI FUNZIONALI VISIBILI (sintomo, dove, gravità)
   - DA IMPLEMENTARE (funzioni assenti che l'interfaccia promette ma non fa)
   - DA MIGLIORARE/CORREGGERE (estetica e UX, in ordine di impatto visivo)
   Ogni voce: una riga, con riferimento allo screenshot/frame da cui l'hai vista.
5. NON modificare file del frontend. NON riavviare il server (porta 5000). Solo lettura + il file lista.

## Divieti
- Niente modifiche al frontend in questa task.
- Niente invenzioni: se non l'hai visto in uno screenshot, non scriverlo.
- Report finale breve: numero voci per sezione + percorso del file.
