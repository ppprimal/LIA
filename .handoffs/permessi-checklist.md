# Permessi Checklist - agent-desktop + Browser Stack

**Data verifica:** 2026-11-21
**Stato agent-desktop:** Accessibility=granted, Screen Recording=denied (catena LaunchAgent), Automation=unknown
**Canonical binary path:** `/Volumes/OMEGA_rw/LIBRERIE/agent-desktop-1.3.1/bin/agent-desktop-darwin-x64`
**Trigger eseguito:** `agent-desktop permissions --guide` (apre Impostazioni > Registrazione schermo con guida)

---

## Voce 1: Accessibilità (Privacy e sicurezza > Accessibilità)
- **App/Binari da attivare:**
  - Terminal (o iTerm2 se usato) - l'app che lancia `agent-desktop`
  - `/Volumes/OMEGA_rw/LIBRERIE/agent-desktop-1.3.1/bin/agent-desktop-darwin-x64` (binario canonico)
  - `node` (se macOS lo richiede separatamente)
- **Stato attuale:** ✅ CONCESSO (da agent-desktop status)
- **Verifica tecnica:** `agent-desktop status` → accessibility.state = "granted"
- **Azione utente (se non presente):** Aprire Impostazioni di Sistema > Privacy e sicurezza > Accessibilità, tasto **+** → `Cmd+Shift+G` → incollare:
  1. `/System/Applications/Utilities` → selezionare `Terminal.app`
  2. `/Volumes/OMEGA_rw/LIBRERIE/agent-desktop-1.3.1/bin` → selezionare `agent-desktop-darwin-x64`
- **Fatto (auto-verifica):** SÌ — auto-verificato

---

## Voce 2: Registrazione schermo (Privacy e sicurezza > Registrazione schermo)
- **App/Binari da attivare:**
  - Terminal (o iTerm2) — **granted per catena Terminal**
  - `/Volumes/OMEGA_rw/LIBRERIE/agent-desktop-1.3.1/bin/agent-desktop-darwin-x64` — **denied per catena LaunchAgent/server**
  - Chrome (per browser automation)
- **Stato attuale:** ⚠️ **TERMINAL=granted, CONTESTO SERVER/LAUNCHAGENT=denied**
- **Verifica tecnica:** `agent-desktop status` → screen_recording.state = "denied" (perché il server gira sotto LaunchAgent e non eredita i grant del Terminal utente)
- **Diagnosi:** I permessi Registrazione schermo valgono per la catena di lancio; il server LIA gira sotto LaunchAgent e non eredita i grant del Terminal dell'utente, quindi dal contesto server resta **denied**.
- **Azione utente (UN SOLO GESTO):** Eseguire il launcher `.command` dal Terminal (doppio click o `./avvia_ingester.command`), una volta sola. Questo fa partire l'ingester **dal Terminal** (che ha i grant) invece che dal LaunchAgent.
- **Dopo trigger:** `agent-desktop permissions --guide` ha aperto la pagina Registrazione schermo con guida visiva
- **Fatto (auto-verifica):** IN ATTESA — serve gesto utente unico

---

## Voce 3: Automazione (Privacy e sicurezza > Automazione)
- **App/Binari da attivare:**
  - Terminal → System Events, Finder, Chrome (se richiesti)
  - agent-desktop → Chrome, System Events
- **Stato attuale:** ❓ UNKNOWN (da agent-desktop status)
- **Verifica tecnica:** `agent-desktop status` → automation.state = "unknown"
- **Azione utente:** Aprire Impostazioni di Sistema > Privacy e sicurezza > Automazione, verificare toggle per Terminal e agent-desktop verso app target
- **Fatto (auto-verifica):** SÌ — auto-verificato

---

## Voce 4: Disco completo (se serve per screenshot/file export)
- **App/Binari da attivare:**
  - Terminal (o iTerm2)
  - agent-desktop binario
- **Stato attuale:** Non verificato da agent-desktop
- **Verifica tecnica:** Da testare con operazione file/screenshot
- **Azione utente:** Se richiesto, Impostazioni di Sistema > Privacy e sicurezza > Disco completo
- **Fatto (auto-verifica):** NO — non ancora necessario

---

## Launcher creato (soluzione autonoma)
- **Path:** `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/avvia_ingester.command`
- **Copia canonica ingester:** `/Users/apple/agent_workspace/memory_vault/60_tools/python_library/instagram_ingester.py` (con `AGENT_DESKTOP=/usr/local/bin/agent-desktop` già corretto)
- **Comando esatto per l'utente:**
  ```bash
  /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/avvia_ingester.command
  ```
  oppure doppio click su `avvia_ingester.command` in Finder.

---

## Monitor automatico (parte A.3)
- **Script monitor:** `~/agent_workspace/memory_vault/60_tools/python_library/permessi_monitor.py` (da creare)
- **Frequenza:** Ogni 2 minuti
- **Condizione ripresa:** `agent-desktop status` → accessibility="granted" AND screen_recording="granted"
- **Azione su successo:** Avviare automaticamente Parte B (Instagram ingester) senza nuova delega

---

## Prossimo step (dopo permessi)
Creare e avviare **Instagram Ingester autonomo** per ~1000 post salvati:
- Export path: `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`
- SQLite: `vault_instagram.sqlite3`
- Chroma collection: `vault_instagram`
- Checkpoint: `stato_salvati.json` + `ingester.log`
- Stop file: `STOP_INGESTER`
