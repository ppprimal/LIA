# Instagram Terminale Fix — Stato Finale

## Esito test sessioni (2026-11-20)

| Sessione | Load | Accesso saved posts |
|----------|------|---------------------|
| `session-palumb_boss-fresh` | ✅ OK | ❌ 401 Unauthorized |
| `session-palumb_boss` | ✅ OK | ❌ 401 Unauthorized |

**Entrambe le sessioni caricano ma falliscono con 401** — il login da browser **non aggiorna** i file di sessione Instaloader (`~/.config/instaloader/session-*`).

---

## Cosa resta da fare (SOLO passo terminale utente)

Apri **la finestra Terminale già aperta** e lancia:

```bash
instaloader --login=palumb_boss
```

Quando chiede la password, **incollala** (non serve 2FA: il checkpoint browser è già sbloccato).

Questo comando:
1. Fa login interattivo con Instagram
2. **Salva/aggiorna** `~/.config/instaloader/session-palumb_boss` con i cookie freschi
3. Rende la sessione usabile da Instaloader (script, LIA, ecc.)

---

## Perché il login browser non basta

- Il browser salva i cookie **nel profilo Chrome/Safari**, non nel file `session-*` di Instaloader
- Instaloader usa un **file JSON separato** (`session-<username>`) che contiene `sessionid`, `ds_user_id`, `csrftoken`, ecc.
- Senza quel file aggiornato, **qualsiasi script Instaloader riceve 401** anche se l'account è sbloccato sul browser

---

## Dopo il login terminale

Una volta fatto `instaloader --login=palumb_boss`, puoi rilanciare LIA o lo script di export:

```bash
cd /Users/apple/Desktop/LIA
python3 -m lia_scripts export_instagram_saved --session palumb_boss
```

Oppure usa direttamente Instaloader per scaricare i salvati:

```bash
instaloader --sessionfile=~/.config/instaloader/session-palumb_boss --dirname-pattern=/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media :saved
```

---

## Note

- **Non serve riavviare LIA** — basta la sessione aggiornata
- Il percorso export: `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media/`
- L'indicizzazione in `vault_instagram` userà `database_vault/ingest_instagram.py`
