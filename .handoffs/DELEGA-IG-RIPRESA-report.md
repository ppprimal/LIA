# Report delega — Ripresa download salvati IG (DELEGA-IG-RIPRESA)

Data esecuzione: 2026-11-27 21:14 CET. Delegato: LIA (opencode). Brief: `.handoffs/DELEGA-IG-RIPRESA-brief.md`.

## 1. Verifiche preliminari

- Sessionfile: `/Users/apple/.config/instaloader/session-palumb_boss` (mtime 2026-11-27 15:26, 231 byte, permessi 600) — presente, non modificato.
- Cooldown: login utente 15:26; esecuzione 21:14 → oltre 5 ore trascorse. Nessun `sleep` necessario (vincolo 1 rispettato).
- adb: `adb devices` → "List of devices attached" (vuoto). Telefono NON collegato (vincolo 2 rispettato): nessun push, nessuna cancellazione staging.
- Staging: `/Users/apple/Desktop/LIA/tmp/ig_saved_staging/` creato (vuoto prima del tentativo).
- Manifest 849 post sul telefono: non accessibile (adb vuoto); tranche conservativa `--count 40` adottata (vincolo 3).

## 2. Comando eseguito (UN SOLO tentativo)

```
/usr/local/bin/instaloader --sessionfile /Users/apple/.config/instaloader/session-palumb_boss --no-compress-json --resume-prefix resume_ --dirname-pattern /Users/apple/Desktop/LIA/tmp/ig_saved_staging/{target} --filename-pattern {shortcode}_{date_utc}_UTC --count 40 :saved
```

Eseguito via `long_task_runner.py --name ig_saved_ripresa --timeout 600`. PID 39638.

## 3. Output reale

```
:saved: Login required.

Errors or warnings occurred:
:saved: Login required.
```

Exit code: 1. Durata: ~5 minuti (task terminato 20:13 UTC / 21:13 CET). Log: `/Users/apple/agent_workspace/long_tasks/ig_saved_ripresa.log`.

## 4. Risultato download

- File scaricati: 0
- MB scaricati: 0
- Shortcode scaricati: nessuno (lista vuota)
- Staging post-tentativo: `/Users/apple/Desktop/LIA/tmp/ig_saved_staging/` vuoto (0 file).
- Push su telefono: NON eseguito (adb vuoto — blocco hardware dichiarato).
- Cancellazione staging: NON eseguita (vincolo 2: conservare staging).

## 5. BLOCCO ESATTO

`Login required.`

Instaloader, pur con sessionfile valido e non scaduto (mtime 15:26), ha rifiutato la query `:saved` con "Login required." Questo è il blocco esatto restituito dal target Instagram durante la sessione. Nessun secondo tentativo effettuato (vincolo 4). Nessun retry, nessun loop.

Nota: il brief originale prevedeva come blocco alternativo il 401 "Please wait a few minutes before you try again." (rate-limit temporaneo post-login). In questa esecuzione il blocco osservato è invece "Login required.", distinto dal rate-limit. Possibile causa: Instagram richiede una sessione con cookie/state aggiornato o challenge (2FA/device) non soddisfatto dal sessionfile salvato; oppure il sessionfile non contiene i token necessari per l'endpoint `:saved` (saved posts richiede sessione web autenticata completa). Non è stato tentato alcun login automatizzato (vincolo 5 rispettato).

## 6. Stato finale

- BLOCCO: download non avviato, 0 media su staging, 0 media su telefono via questa run.
- Staging conservato vuoto in `/Users/apple/Desktop/LIA/tmp/ig_saved_staging/`.
- Server porta 5000: non toccato. OMEGA: non toccato. Nessun processo ucciso/riavviato.
- adb: telefono non collegato — push impossibile; da ripetere quando il dispositivo sarà collegato (`adb devices` non vuoto) e dopo risoluzione del blocco "Login required.".

## 7. Azioni consigliate (non eseguite)

1. Verificare la sessione su Mac: ri-eseguire manualmente `/usr/local/bin/instaloader --login palumb_boss :saved` (interattivo, con eventuale challenge) per rinnovare il sessionfile, poi attendere il cooldown rate-limit.
2. Ricollegare il telefono via USB e verificare `adb devices`.
3. Ripetere questa delega con tranche `--count 40` dopo risoluzione dei punti 1-2.
4. Non scaricare mai su OMEGA (vincolo permanente).
No emoji. Nessun segreto incluso.