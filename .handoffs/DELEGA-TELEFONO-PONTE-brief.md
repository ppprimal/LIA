# Brief delega — Ponte LIA sul telefono funzionante (direttive da telefono, esecuzione su PC)

Data brief: 2026-11-27. Delegato: LIA (harness opencode). Orchestratore: sessione Muse parallela.
NON interferire con l'altro operatore attivo su FIX-SEMANTICA: non toccare `backend/harness/`, route embeddings/semantica, non riavviare ne killare il server su porta 5000. Se il frontend risulta in modifica da altri (diff attivi non tuoi), fermati su quel file e dichiara il conflitto nel report.

## Contesto gia verificato dall'orchestratore (confermare una volta, non in loop)
- Telefono Xiaomi 15T collegato via USB e AUTORIZZATO: `adb devices` = `GAV8C6IFPFIRQGTO device`; `adb` in `/usr/local/bin/adb`. Telefono anche connesso via cavo/rete locale e in tailnet.
- Server LIA attivo su `127.0.0.1:5000` (HTTP 200).
- Tailscale: Mac `100.119.3.18`, telefono `xiaomi-15t 100.64.244.106`, ma `tailscale serve status` = `No serve config`: l'abilitazione Serve richiede un click dell'utente nel pannello admin Tailscale, NON aggirabile da te. Precedente lavoro PWA: `.handoffs/TELEFONO-LIA.md` e `.handoffs/TELEFONO-LIA-report.md`.
- Utente connesso sia via cavo (rete locale) sia via USB: il ponte deve funzionare ORA, non essere solo una guida.

## Obiettivo
Ponte FUNZIONANTE e dimostrato: l'utente apre LIA sul telefono, scrive una direttiva, LIA la esegue sul PC e la risposta si vede sul telefono. "Funzionante" = prova reale eseguita sul telefono fisico via adb (apertura pagina, invio direttiva innocua di prova es. stato/ora, risposta visibile + screenshot del telefono salvato in `.handoffs/`). Mai esporre LIA su internet pubblico: no Funnel, solo USB adb reverse, rete locale o tailnet privata.

## Passo 1 — RICERCA GITHUB PROFONDA OBBLIGATORIA (prima di agire, da riportare nel report)
Cercare su GitHub (repo, issue, docs ufficiali Android/Tailscale) e citare URL per ogni affermazione:
1. `adb reverse` per web app locali (documentazione Android e progetti GitHub che lo usano per dashboard/agenti locali): persistenza, cosa succede scollegando il cavo, limiti.
2. Progetti open source "telefono -> comandi/agente su PC" confrontabili (es. KDE Connect, scrcpy, soluzioni PWA + backend locale, Termux + SSH/tunnel inverso): cosa offrono, perche adatti o no qui.
3. Tailscale Serve su macOS: persistenza con `--bg`, perche qui resta il passo utente nel pannello (citando il report esistente e le fonti).
Tabella finale: opzione -> fonte -> pro/contro -> scelta motivata. Distinguere fatti citati da ipotesi.

## Passo 2 — Realizzare il ponte (strada primaria attesa, da confermare con la ricerca)
1. `adb reverse tcp:5000 tcp:5000`, verifica con `adb reverse --list`.
2. Sul telefono via adb: aprire in Chrome `http://127.0.0.1:5000/` (localhost del telefono inoltrato via USB al Mac). Se serve, usare la PWA/pagina LIA esistente; modifiche frontend solo minime, con backup, e solo se nessun altro operatore sta toccando quei file.
3. Prova end-to-end: inviare dal telefono una direttiva innocua e verificare risposta visibile; salvare screenshot del telefono (`adb exec-out screencap`) in `.handoffs/ponte-telefono-prova.png`.
4. Documentare il fallback: cosa succede togliendo l'USB e i passi (pochi) per rete locale/tailnet, incluso l'UNICO passo utente Tailscale se serve.

## Passo 3 — Report obbligatorio
Scrivere `/Users/apple/Desktop/LIA/.handoffs/DELEGA-TELEFONO-PONTE-report.md` con:
- Sezione Ricerca GitHub (fonti con URL).
- Comandi esatti e output reali, `adb reverse --list`, percorso screenshot e suo esito visivo descritto.
- Come l'utente usa il ponte ogni giorno (passi pochi), limiti noti, eventuale BLOCCO ESATTO con unico passo utente.
Rispondere in italiano, niente emoji, niente segreti nel report.
