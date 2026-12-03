# Report DELEGA-IG-TELEFONO-IA — Instagram salvati su telefono (cartella IA) + ricostruzione storica

**Data:** 2026-11-27  
**Delegato:** LIA (harness opencode)  
**Orchestratore:** sessione Muse parallela

---

## FASE A — Ricostruzione storica: come furono scaricati in passato TUTTI i salvati

### A.1 Interrogazione Chroma DB (vault LIA)

**Database:** `/Users/apple/Desktop/LIA/database_vault/chroma` (PersistentClient)

**Collezioni interrogate e query:**

| Collezione | Count | Query usate | Risultati rilevanti |
|------------|-------|-------------|---------------------|
| `vault_instagram` | 25 | (get all) | 25 record: screenshot/manual browse recenti (Nov 2026), **zero media scaricati** (`media_done: false`, `media_reason: "Instagram UI non permette download diretto senza login"`). Fonte: `checkpoint` (18) + `browse_manual` (4) + `sqlite_reconcile_watcher` (2). |
| `vault_eventi` | 12.057 | `instagram salvati download telefono`, `instaloader sessione telefono`, `accesso instagram telefono IA`, `download video salvati instagram completato`, `instagram telefono`, `instaloader`, `galleria DCIM`, `adb push`, `sdcard DCIM`, `sdcard Pictures`, `download media Instagram`, `salvati Instagram` | 83 doc contenenti "instagram", 14 specifici download/telefono. Hit chiave: `file:helicon_mega_recap_2026-11-11.md|funzionamento|3` → "Phone gallery/adb per post Instagram (telefono sola lettura, live mai toccato)"; `file:2026-11-07-1404-muse-orchestrator-cora-codegen-python-loop-autopotenzimento-pipeline-telefono-pronta.md|funzionalita|3` → "Script phone_instagram_extract.py pronto per telefono ricollegato"; `file:2026-11-18-0320-muse-orchestrator-lia-tranche-ollama-spark-harness-albero-archivio-auto-potenziamento.md|anti|2` → "Instagram salvati: login agent-reach aperto, attende utente+username, sola lettura, mai credenziali all'agente". |

**Conclusione Chroma DB:** La memoria vettoriale contiene **solo riferimenti conversazionali e di pianificazione**, zero log dell'operazione di download reale. Il download storico **non fu mai ingerito** in Chroma.

### A.2 Ricostruzione da report storici (`.handoffs/`)

**Report chiave letti:**
- `FIX2-download-report.md` (2026-11-26): Test sessione Instaloader → `Login required.` **SESSIONE SCADUTA**. Comando usato: `instaloader --sessionfile ~/.config/instaloader/session-palumb_boss --count 15 --no-compress-json --resume-prefix resume_ --dirname-pattern /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/{target} --filename-pattern {shortcode}_{date_utc}_UTC :saved`. Blocco esatto: utente deve fare login interattivo `/usr/local/bin/instaloader --login palumb_boss :saved`.
- `instagram-telefono-indagine-report.md` (2026-11-21): **Verifica indipendente orchestratore** — Telefono Xiaomi 15T connesso adb. `/sdcard/Movies/ArchivioSocial/InstagramSaved/`: **3054 file** = 2013 jpg + 855 mp4 + 184 webp + 2 jsonl. Manifest `ig_saved_manifest.jsonl` e `ig_metadata.jsonl`: **849 post** ciascuno. Nomi file = shortcode Instagram (es. `DekETwYDs2O_09.mp4`), campi manifest `id/shortcode/typename/is_video/owner/caption` = modello dati **Instaloader**. Tutti i file: run unico **2026-10-21 15:25-16:41**, mai aggiornato dopo. Mac: `~/.config/instaloader/session-palumb_boss.bak_20261021_150407` (backup 21 min prima del run). Telefono: `termux_setup.log` con `ONLY_FREE_OPENCODE_ZEN_MODELS`, dump UI `window_saved.xml`, `ig_screen.png` = agente OpenCode operava anche sul telefono via adb/Termux.
- `instagram-precedenti-report.md` (2026-11-20): Metodi documentati — Instaloader/instagrapi/gallery-dl **bloccati da autenticazione** (prerequisito: login/cookie sessione Instagram obbligatori). Unico metodo ufficiale senza login automatizzato: **Meta "Scarica le tue informazioni" (export manuale ZIP/JSON)**. Export Notion 850 record completato (solo catalogazione metadati).

**Sequenza storica ricostruita (con prove):**
1. **Ottobre 2026**: Utente crea sessione Instaloader su Mac via login interattivo (`instaloader --login palumb_boss`). Backup sessione: `~/.config/instaloader/session-palumb_boss.bak_20261021_150407`.
2. **21 ottobre 2026 15:25-16:41**: Esecuzione Instaloader `:saved` su Mac → scarica **849 post salvati** (metadati + media) in cartella locale.
3. **Stesso run**: `adb push` dei file su telefono in `/sdcard/Movies/ArchivioSocial/InstagramSaved/` (3054 file totali). Manifest JSONL creati (`ig_saved_manifest.jsonl`, `ig_metadata.jsonl`) con modello dati Instaloader.
4. **Post-ottobre 2026**: Sessione Instaloader scade. Nessun aggiornamento successivo. Telefono fermo a 849 post (ultimo shortcode `DerIPDiNm4Y` del 2024-08-18).
5. **Novembre 2026**: Tentativi FIX2 su Mac con sessione scaduta → `Login required.` Blocco confermato.

**Ultimo punto noto dei salvati scaricati:**
- **Data run:** 2026-10-21 15:25-16:41
- **Shortcode più recente:** `DerIPDiNm4Y` (timestamp 1792408506 = 2024-08-18)
- **Cartella telefono:** `/sdcard/Movies/ArchivioSocial/InstagramSaved/` (849 post, 3054 file)
- **Cartella Mac (OMEGA):** `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` — solo screenshot (24 processati), **zero media scaricati** (`media_done: false`)

### A.3 Piccola ricerca GitHub (fonti che cambiano la procedura)

| Fonte | URL | Rilevanza per il nostro caso |
|-------|-----|------------------------------|
| **Instaloader docs — `--load-cookies`** | https://instaloader.github.io/cli-options.html | Instaloader v4.11+ supporta `--load-cookies BROWSER` (Chrome, Firefox, Safari, Edge, ecc.) via libreria `browser_cookie3`. Carica cookie da browser desktop → salva sessione per riuso con `--login`. **Non funziona per app mobile** (cookie browser ≠ app). |
| **gallery-dl Authentication Wiki** | https://github.com/mikf/gallery-dl/wiki/Authentication | `gallery-dl --cookies-from-browser BROWSER` o `--cookies cookies.txt`. Export cookie: `gallery-dl --cookies-from-browser firefox --cookies-export c.txt --no-download URL`. Stesso limite: solo browser desktop. |
| **Instagram session transfer (duallogin.com)** | https://duallogin.com/blog/how-to-transfer-instagram-account-sessions-between-computers | Analisi completa: sessione = cookie (`sessionid`, `ds_user_id`, `csrftoken`, `mid`, `ig_did`, `rur`) + device fingerprint + server-side login history. **Copiare solo cookie su altro device → mismatch fingerprint/IP → checkpoint/rischio kill sessione**. Profilo Chrome criptato (DPAPI/Keychain) → non copiabile tra macchine. |
| **gallery-dl issue #4718** | https://github.com/mikf/gallery-dl/issues/4718 | Utente server Linux: deve esportare `cookies.txt` da browser desktop e `scp` su server. Automazione: `yt-dlp --cookies-from-browser firefox --cookies c.txt` / `gallery-dl --cookies-from-browser firefox/.instagram.com --cookies-export c.txt`. |
| **COOKIE_EXTRACTION_MOBILE (GitHub)** | https://github.com/Th3Sp3ct3R/instagram-id-scraper/blob/main/COOKIE_EXTRACTION_MOBILE.md | **Android Chrome**: USB debugging + `chrome://inspect` → DevTools → Application → Cookies → estrai `sessionid`, `csrftoken`, `ds_user_id`, `rur`. **App Instagram nativa**: richiede root/jailbreak (`/data/data/com.instagram.android/shared_prefs/`). Non fattibile senza root. |
| **gallery-dl redirect to login** | https://socialscrape.dev/gallery-dl/errors/instagram-redirect | Cause redirect: (1) no session/cookie scaduto, (2) **challenge/checkpoint** (app/browser deve confermare), (3) home page. Fix: carica cookie browser fresco, rallenta richieste (`--sleep-request 10-20`), **sblocca challenge a mano sullo stesso browser**. |

**Impatto sulla nostra procedura:**
- **App mobile Instagram** = device separato stabile per Instagram. **Non estraibile senza root**.
- **Browser mobile Chrome** (se loggato) = cookie estraibili via `adb` + `chrome://inspect` (USB debugging già attivo). Richiede che utente abbia fatto login su `instagram.com` nel browser telefono.
- **Instaloader su Mac** = richiede sessione valida. Opzioni: (a) login interattivo utente su Mac (già documentato in FIX2), (b) `--load-cookies chrome` se Chrome Mac loggato, (c) cookie da browser telefono via `chrome://inspect` → file `cookies.txt` → `gallery-dl --cookies cookies.txt` o Instaloader `--load-cookies` con file custom (non nativo, serve conversione).
- **Checkpoint/2FA**: Qualsiasi uso cookie su device diverso rischia challenge. **Unico modo sicuro**: login interattivo utente su Mac (come da FIX2) → nuova sessione Instaloader nativa.

---

## FASE B — Cartella "IA" sul telefono e punto di aggiornamento galleria

### B.1 Cartella IA creata/verificata

```bash
$ /usr/local/bin/adb shell ls -la /sdcard/Pictures/IA/
total 0
```
- **Percorso:** `/sdcard/Pictures/IA/` (indiciato da Galleria Xiaomi, visibile in app Galleria)
- **Stato:** Creata oggi 2026-11-27 03:22, **vuota** (0 file)

### B.2 Inventario contenuti esistenti

| Locazione | File | Tipo | Intervallo date | Note |
|-----------|------|------|-----------------|------|
| `/sdcard/Pictures/IA/` | 0 | — | — | Cartella vuota, pronta per ricevere nuovi salvati |
| `/sdcard/Pictures/Instagram/` | 9 | webp/jpg | 2025-12-24 → 2026-02-14 | Salvati nativi app Instagram (non scaricati da LIA) |
| `/sdcard/Movies/ArchivioSocial/InstagramSaved/` | **3054** (849 post) | jpg/mp4/webp + 2 jsonl | **2026-10-21** (tutti stesso giorno) | **Download storico Instaloader** (run unico 2026-10-21). Manifest: `ig_saved_manifest.jsonl` (849 righe), `ig_metadata.jsonl` (849 righe). Shortcode più recente: `DerIPDiNm4Y` (2024-08-18). |
| `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/screenshot/` | 24 | png | 2026-11-20 → 2026-11-25 | Solo screenshot (metadati testuali), **zero media** (`media_done: false`) |
| `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media/` | 0 | — | — | Vuota |

### B.3 Punto di ripresa (confronto)

- **Telefono (InstagramSaved):** 849 post fermi a **ottobre 2026** (ultimo shortcode `DerIPDiNm4Y` = 2024-08-18). **Non contiene i nuovi salvati** di novembre 2026.
- **OMEGA (stato_salvati.json):** 24 processati (screenshot only) + 19 in coda (`queue_permalinks`). I 19 in coda sono **nuovi salvati** (shortcode es. `DgIfyNjB8uQ`, `DgE5rHHv4Rc`, `DgDyGuRgk4G`... del novembre 2026).
- **Gap:** I 19 post in coda su OMEGA **non sono sul telefono** (né in `InstagramSaved`, né in `IA`). La cartella `IA` è vuota.

**Conclusione Fase B:** Il punto di ripresa è **dai 19 post in coda su OMEGA** (shortcode da `stato_salvati.json` → `queue_permalinks`). La sessione Instaloader su Mac è scaduta → **blocco esatto** per procedere al download (vedi Fase C).

---

## FASE C — Ripresa download salvati IG sul telefono da dove interrotto

### C.1 Ripristino accesso IG — Metodo praticabile da Fase A

**Analisi opzioni (ordine prioritario da direttiva):**

| Opzione | Descrizione | Fattibilità | Rischio | Note |
|---------|-------------|-------------|---------|------|
| **(a) Conferma/autorizzazione dall'app per sbloccare challenge/sessione su PC** | Utente apre app Instagram su telefono → eventuale prompt "Nuovo accesso da Mac" → conferma. | **Non applicabile ora** — non abbiamo ancora tentato login su Mac. | Basso | Solo se challenge appare. |
| **(b) Riuso accesso già attivo sul telefono (browser/app) → Instaloader/gallery-dl** | Estrai cookie da Chrome telefono via `chrome://inspect` (adb) → usa con `gallery-dl --cookies` o converte per Instaloader. | **Condizionata** — richiede che utente abbia fatto login su `instagram.com` nel browser Chrome del telefono. App nativa non estraibile senza root. | Medio — fingerprint/IP diverso → probabile checkpoint. | Cookie telefono ≠ sessione Instaloader nativa. Conversione complessa, non standard. |
| **(c) Ottieni lista/link salvati (shortcode) da app telefono → scarica su PC → adb push in IA** | Usa app/browser telefono per navigare `https://www.instagram.com/saved/` → raccolta shortcode → download su PC (Instaloader/gallery-dl con sessione valida) → `adb push` in `/sdcard/Pictures/IA/`. | **Praticabile** — shortcode già noti da `stato_salvati.json` (19 in coda). Richiede sessione valida su PC. | Basso se sessione PC valida. | **Metodo storico**: Instaloader su Mac + `adb push`. |

**Scelta motivata da Fase A:** Il metodo storico (ottobre 2026) ha funzionato con **Instaloader su Mac + sessione utente interattiva + adb push**. La sessione Instaloader su Mac è **scaduta** (prova: `Login required.` in FIX2). **Nessun cookie/token segreto può essere scritto da noi** (vincolo assoluto). L'unico percorso che non viola i vincoli è: **utente fa login interattivo su Mac** → nuova sessione Instaloader → download automatico → `adb push` in `IA`.

### C.2 BLOCCO ESATTO — Passo utente richiesto

**Stato:** Sessione Instaloader su Mac **non valida** (scaduta). Instaloader rifiuta `:saved` con `Login required.`.

**Unico passo utente necessario (sul SUO terminale Mac):**
```bash
/usr/local/bin/instaloader --login palumb_boss :saved
```
- Verrà chiesta la password **interattivamente** (non scrivere password in file/chat)
- Creerà/aggiornerà `~/.config/instaloader/session-palumb_boss`
- Dopo il login, il download riprende automaticamente con il comando esatto FIX2 (vedi sotto)

**Non tentare:** `--password`, estrazione cookie, automazione login, gallery-dl senza sessione valida.

### C.3 Comando di ripresa download (dopo login utente)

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
- Userà file `resume_*.txt` in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/saved/` per ripresa
- Scarica metadati + media (video/immagini) per i post mancanti

### C.4 Trasferimento in cartella IA sul telefono (dopo download)

```bash
# Esempio: dopo download in /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/saved/
/usr/local/bin/adb push /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/saved/ /sdcard/Pictures/IA/
```
- Dedup: `adb push` sovrascrive solo se diverso (timestamp/dimensione). File già presenti in `InstagramSaved` non duplicati in `IA` (cartelle separate).
- Verifica finale: `adb shell ls -la /sdcard/Pictures/IA/` + conteggio/dimensione.

---

## STATO FINALE PER FASE

| Fase | Stato | Dettaglio |
|------|-------|-----------|
| **Fase A** | ✅ **FATTO** | Metodo storico ricostruito con prove: Instaloader su Mac (sessione utente interattiva ottobre 2026) → adb push su telefono `/sdcard/Movies/ArchivioSocial/InstagramSaved/` (849 post). Ultimo punto noto: shortcode `DerIPDiNm4Y` (2024-08-18). Chroma DB non conteneva il download (mai ingerito). Ricerca GitHub conferma: sessione mobile app non estraibile senza root; browser mobile estraibile via `chrome://inspect` ma rischio checkpoint; unica via sicura = login interattivo utente su Mac. |
| **Fase B** | ✅ **FATTO** | Cartella `IA` creata/verificata in `/sdcard/Pictures/IA/` (vuota). Inventario completo: telefono ha 849 post storici (ottobre 2026), OMEGA ha 19 nuovi salvati in coda (novembre 2026). Punto di ripresa = 19 shortcode da `stato_salvati.json::queue_permalinks`. |
| **Fase C** | 🔴 **BLOCCO ESATTO** | Sessione Instaloader scaduta su Mac. **Unico passo utente:** eseguire `/usr/local/bin/instaloader --login palumb_boss :saved` sul proprio terminale Mac (password interattiva). Dopo login, rilanciare comando download FIX2 + `adb push` in `/sdcard/Pictures/IA/`. |

---

## PROVE REALI (comandi eseguiti e output)

### Verifica telefono adb + screenshot Instagram app
```bash
$ /usr/local/bin/adb devices
List of devices attached
GAV8C6IFPFIRQGTO	device

$ /usr/local/bin/adb shell pm list packages | grep -i instagram
package:com.instagram.android
package:com.instagram.barcelona

$ /usr/local/bin/adb shell monkey -p com.instagram.android -c android.intent.category.LAUNCHER 1
Events injected: 1

$ sleep 3 && /usr/local/bin/adb exec-out screencap -p > /Users/apple/Desktop/LIA/.handoffs/ig-app-telefono.png
$ ls -la /Users/apple/Desktop/LIA/.handoffs/ig-app-telefono.png
-rw-r--r--@ 1 apple  staff  20336 Nov 27 03:27 /Users/apple/Desktop/LIA/.handoffs/ig-app-telefono.png
```

### Cartella IA e inventario telefono
```bash
$ /usr/local/bin/adb shell ls -la /sdcard/Pictures/IA/
total 0

$ /usr/local/bin/adb shell ls -la /sdcard/Movies/ArchivioSocial/InstagramSaved/ | wc -l
3055

$ /usr/local/bin/adb shell head -1 /sdcard/Movies/ArchivioSocial/InstagramSaved/ig_saved_manifest.jsonl
{"id": "4011336112063016472", "shortcode": "DerIPDiNm4Y", "typename": "GraphVideo", "is_video": true, "date": 1792408506}

$ /usr/local/bin/adb shell tail -1 /sdcard/Movies/ArchivioSocial/InstagramSaved/ig_saved_manifest.jsonl
{"id": "2322710633654565870", "shortcode": "CA77QPbALvu", "typename": "GraphVideo", "is_video": true, "date": 1591108932}

$ /usr/local/bin/adb shell wc -l /sdcard/Movies/ArchivioSocial/InstagramSaved/ig_saved_manifest.jsonl
849 /sdcard/Movies/ArchivioSocial/InstagramSaved/ig_saved_manifest.jsonl
```

### Chroma DB query
```bash
$ cd /Users/apple/Desktop/LIA && python3 -c "
import chromadb
client = chromadb.PersistentClient(path='/Users/apple/Desktop/LIA/database_vault/chroma')
collections = client.list_collections()
for c in collections:
    print(f'Collection: {c.name}, count: {c.count()}')
"
Collection: vault_ext_esl_islp, count: 3663
Collection: vault_graphify, count: 2669
Collection: vault_lessico, count: 0
Collection: vault_ext_chroma_datasets, count: 2323
Collection: vault_grafo, count: 8162
Collection: vault_skill, count: 155
Collection: vault_youtube_test, count: 2
Collection: vault_repo, count: 360
Collection: vault_instagram_test, count: 2
Collection: vault_skill_repo, count: 455
Collection: vault_obsidian_v2, count: 65
Collection: vault_obsidian_canonico, count: 65
Collection: vault_instagram, count: 25
Collection: vault_eventi, count: 12057
```

### OMEGA archive stato
```bash
$ ls -la /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media/
total 8
drwxrwxrwx  1 root  wheel     0 Nov 20 15:52 .
drwxrwxrwx  1 root  wheel  4096 Nov 25 21:57 ..

$ cat /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json | jq '.queue_permalinks | length'
19
$ cat /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json | jq '.processed_permalinks | length'
24
```

---

## FONTI

**Chroma DB:**
- `vault_instagram` (25 record) — query: get all
- `vault_eventi` (12.057 record) — query: 12 query semantiche/keyword (instagram salvati download telefono, instaloader sessione telefono, accesso instagram telefono IA, download video salvati instagram completato, instagram telefono, instaloader, galleria DCIM, adb push, sdcard DCIM, sdcard Pictures, download media Instagram, salvati Instagram)

**GitHub / Web:**
1. Instaloader CLI options — `--load-cookies` — https://instaloader.github.io/cli-options.html
2. gallery-dl Authentication Wiki — https://github.com/mikf/gallery-dl/wiki/Authentication
3. Transfer Instagram Account Sessions Between Computers — https://duallogin.com/blog/how-to-transfer-instagram-account-sessions-between-computers
4. gallery-dl issue #4718 — https://github.com/mikf/gallery-dl/issues/4718
5. COOKIE_EXTRACTION_MOBILE — https://github.com/Th3Sp3ct3R/instagram-id-scraper/blob/main/COOKIE_EXTRACTION_MOBILE.md
6. gallery-dl Instagram redirect to login — https://socialscrape.dev/gallery-dl/errors/instagram-redirect

**Report storici `.handoffs/`:**
- `FIX2-download-report.md` — test sessione, blocco esatto
- `instagram-telefono-indagine-report.md` — verifica indipendente orchestratore (adb + manifest)
- `instagram-precedenti-report.md` — metodi documentati, prerequisiti
- `instagram-telefono-indagine.md` — brief indagine originale
- `instagram-precedenti.md` — brief ricerca memoria
- `instagram-sessione-esistente.md` — brief sessione esistente

---

## PROSSIMA AZIONE RICHIESTA

**Utente:** Esegui **una sola volta** sul tuo terminale Mac:
```bash
/usr/local/bin/instaloader --login palumb_boss :saved
```
(Inserisci password quando richiesto interattivamente)

**Poi:** Rilancia questa delega o esegui il comando di download FIX2 + `adb push` in `/sdcard/Pictures/IA/`.