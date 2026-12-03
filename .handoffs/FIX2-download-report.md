# FIX2 Download Report — Instagram Salvati

## Comando esatto scelto (da `instaloader --help`)

```bash
/usr/local/bin/instaloader \
  --sessionfile ~/.config/instaloader/session-palumb_boss \
  --count 15 \
  --no-compress-json \
  --resume-prefix resume_ \
  --dirname-pattern /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/{target} \
  --filename-pattern {shortcode}_{date_utc}_UTC \
  :saved
```

**Opzioni chiave:**
- `:saved` — target per i post salvati dell'account (richiede login)
- `--count 15` — limita a 15 post (applicabile a `:saved`)
- `--no-compress-json` — JSON pretty-formatted (non .xz) per ispezione offline
- `--resume-prefix resume_` — abilita checkpoint/ripresa (file `resume_*.txt`)
- `--dirname-pattern` — directory di output esplicita
- `--filename-pattern` — naming stabile per deduplicazione

**Rate-limit:** Instaloader non ha opzione `--rate-limit` nativa; si affida a `--request-timeout` (default 300s) e `--max-connection-attempts` (default 3). Pausa conservativa implicita tra richieste.

---

## Test sessione (sola lettura)

```bash
/usr/local/bin/instaloader --sessionfile ~/.config/instaloader/session-palumb_boss --count 1 --no-pictures --no-videos --no-metadata-json --no-captions :saved
```

**Esito:** `Login required.` — **SESSIONE SCADUTA**

Test con seconda sessione (`session-palumb_boss-fresh`, 3 nov): stesso errore `Login required.`

---

## BLOCCO ESATTO — Sessione non valida

**Non proseguire.** La sessione Instaloader è scaduta. L'utente deve eseguire **UN SOLO** login interattivo dal proprio terminale:

```bash
/usr/local/bin/instaloader --login palumb_boss :saved
```

- Verrà chiesta la password interattivamente (non scrivere password in file/chat)
- Creerà/aggiornerà `~/.config/instaloader/session-palumb_boss`
- Dopo il login, rilanciare questa tranche (o la tranche successiva)

**Non ritentare in loop. Non usare --password.**

---

## Stato download

- Post scaricati: **0** (blocco prima del download)
- File creati: **0**
- MB scaricati: **0**
- Shortcodes primi 15: **N/A**

---

## Come riprendere (dopo login utente)

1. Utente esegue il comando di login interattivo sopra
2. Rilanciare il comando di download esatto (riportato all'inizio)
3. Instaloader userà i file `resume_*.txt` in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/saved/` per riprendere da dove si era interrotto (qui: dall'inizio, nessun download parziale)

---

## Errori esatti

```
:saved: Login required.

Errors or warnings occurred:
:saved: Login required.
```

---

*Report generato automaticamente — tranche FIX2 bloccata in attesa di login utente*