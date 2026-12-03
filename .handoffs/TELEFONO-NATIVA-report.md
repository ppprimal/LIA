# Report TELEFONO-NATIVA — Confronto PWA vs App Nativa

## 1. Stato reale (al momento del report)

- Esiste solo la PWA frontend/mobile in esecuzione sulla porta **5001**.
- Non esiste alcuna app nativa compilata o installata sul telefono.
- Non è presente alcuna icona dell'app nella home del telefono.
- Nessun wrapper nativo (Capacitor, Cordova, Tauri, ecc.) è stato integrato nel progetto.

## 2. Confronto in tabella: PWA installabile vs Wrapper nativo (es. Capacitor)

| Aspetto | PWA installabile ("Aggiungi a Home") | Wrapper nativo (Capacitor) |
|---------|--------------------------------------|----------------------------|
| **Costi** | Bassi: hosting web esistente, nessun account sviluppatore richiesto | Alti: account Apple Developer (99 $/anno) e Google Play (25 $ una tantum), macOS necessario per iOS |
| **Tempi** | Brevi: ore-giorni per configurare manifest + service worker e testare | Lunghi: giorni-settimane per build nativa, firma, review store (giorni-settimane su App Store) |
| **Limiti** | Nessun accesso completo alle API native (Bluetooth, NFC, contatti, push limitato su iOS), dipende dal browser, offline parziale | Accesso completo alle API native del telefono, notifiche push native, distribuzione tramite store |
| **Cosa cambia per l'utente** | Si installa dal browser con "Aggiungi a Home", nessuna icona ufficiale negli store, aggiornamenti automatici al ricaricamento | Icona reale nella home, download dagli store, aggiornamenti tramite store, esperienza "app vera" |

## 3. Passi esatti che richiedono il telefono fisico dell'utente

- Scaricare e installare l'app dallo store (App Store o Google Play) se si sceglie il wrapper nativo.
- Aprire il browser del telefono, navigare all'URL della PWA e selezionare "Aggiungi a Home" dal menu del browser per la PWA.
- Concedere permessi di sistema (fotocamera, microfono, posizione, notifiche) direttamente dalle impostazioni del telefono.
- Testare sul dispositivo reale: comportamento offline, push, gesture, consumo batteria e integrazione con le app native del telefono.
- Effettuare il login e l'inserimento di credenziali sensibili sul dispositivo fisico.

## 4. Cosa si può preparare da Mac senza telefono

- Scrivere e configurare il file `manifest.json` (nome, icone, start_url, display, theme_color).
- Configurare il service worker per la cache e l'accesso offline.
- Adattare il CSS/layout per schermi mobile (responsive design, viewport).
- Preparare le icone dell'app in tutte le risoluzioni richieste.
- Configurare il progetto Capacitor (se scelto): `npm install`, `npx cap init`, aggiunta piattaforme iOS/Android.
- Scrivere il codice delle funzionalità native (plugin Capacitor) e i build script.
- Firmare e preparare i pacchetti per l'invio agli store (richiede comunque il telefono per il test finale).
- Scrivere documentazione e istruzioni di installazione per l'utente.
