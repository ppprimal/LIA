#!/usr/bin/env python3
"""Controllo stato sessione Instaloader per il progetto LIA (IG Keeper).

Configurazione:
  - ambiente Python: /Users/apple/Desktop/LIA/.venv (instaloader 4.16.1)
  - sessionfile:     ~/.config/instaloader/session-palumb_boss
  - utente:          palumb_boss

Vincoli rispettati:
  - nessun --password, nessun login automatizzato, nessun cookie scritto a mano.
  - un unico controllo leggero; su sessione non valida si dichiara il blocco
    esatto e NON si tenta di aggirarlo.

Eseguire con: /Users/apple/Desktop/LIA/.venv/bin/python3 ig_instaloader_session.py
"""
from __future__ import annotations

import instaloader
from pathlib import Path

SESSIONFILE = Path.home() / ".config" / "instaloader" / "session-palumb_boss"
USERNAME = "palumb_boss"


def session_status() -> dict:
    """Restituisce {valida: bool, motivo, sessionfile, username}."""
    out = {
        "valida": False,
        "motivo": "sessione non caricata",
        "sessionfile": str(SESSIONFILE),
        "username": USERNAME,
        "sessionfile_esiste": SESSIONFILE.is_file(),
    }
    if not SESSIONFILE.is_file():
        out["motivo"] = "sessionfile mancante: nessuna sessione Instagram salvata"
        return out
    L = instaloader.Instaloader(
        download_pictures=False,
        download_videos=False,
        download_geotags=False,
        download_comments=False,
        save_metadata=False,
        compress_json=False,
    )
    try:
        L.load_session_from_file(USERNAME)
    except Exception as e:
        out["motivo"] = f"errore caricamento sessionfile: {type(e).__name__}: {e}"
        return out
    out["motivo"] = "test_login() ha restituito None: sessione scaduta / non autenticata"
    try:
        who = L.test_login()
    except Exception as e:
        out["motivo"] = f"eccezione durante test_login: {type(e).__name__}: {e}"
        who = None
    if who is not None:
        out["valida"] = True
        out["motivo"] = f"sessione autenticata come {who}"
    return out


def main() -> int:
    s = session_status()
    print("Instaloader sessione IG Keeper")
    print("  sessionfile:", s["sessionfile"])
    print("  sessionfile_esiste:", s["sessionfile_esiste"])
    print("  valida:", s["valida"])
    print("  motivo:", s["motivo"])
    if not s["valida"]:
        print("  BLOCCO_ESATTO: nessuna sessione Instagram valida; Instagram richiede")
        print("                 nuova autenticazione (401 / rate limit / token fb_dtsg")
        print("                 mancante). Login automatizzato vietato e nessuna")
        print("                 credenziale fornita: impossibile accedere a :saved e")
        print("                 ottenere URL firmate fresche -> HTTP 403 sui media.")
        return 1
    print("  OK: sessione valida, download dei salvati possibile.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
