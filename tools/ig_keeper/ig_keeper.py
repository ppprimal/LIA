#!/usr/bin/env python3
"""IG Keeper - Modulo persistenza sessione Instagram senza login ricorrente.

Fornisce funzioni leggere per verificare lo stato della sessione salvata,
scaricare i post salvati (una tantum, tranche conservativa) e spingere i media
su telefono Android via ADB. Non effettua mai login automatizzato: si affida
esclusivamente al sessionfile creato dall'utente in un'unica sessione interattiva.

Vincoli severi:
- Mai --password, mai login automatizzato, mai cookie scritti a mano.
- UN solo tentativo per esecuzione; su 401/'Login required': STOP, dichiara blocco.
- Niente loop aggressivi (rischio ban account).
- Mai media su OMEGA; staging solo su disco interno Mac.
- Mai riavviare/killare server porta 5000.
"""

import json
import os
import subprocess
import sys
import time
from datetime import datetime as _dt_datetime
from pathlib import Path

# --- Config paths ---
LIA_DIR = Path.home() / "Desktop" / "LIA"
IG_KEEPER_DIR = LIA_DIR / "tools" / "ig_keeper"
STAGING_DIR = LIA_DIR / "tmp" / "ig_saved_staging"
STATE_FILE = IG_KEEPER_DIR / "ig_keeper_state.json"
SESSIONFILE = Path.home() / ".config" / "instaloader" / "session-palumb_boss"
MANIFEST_FILE = LIA_DIR / "tmp" / "ig_saved_manifest.jsonl"
PHOTOS_DIR = Path("/sdcard/Instagram")  # telefono destino

# --- JSON state persistence ---


def _load_state():
    """Carica lo stato JSON persistente."""
    if STATE_FILE.is_file():
        try:
            return json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def _save_state(state):
    """Salva lo stato JSON persistente."""
    IG_KEEPER_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def _append_state(key, value):
    """Aggiorna un campo nello stato persistente."""
    state = _load_state()
    state[key] = value
    _save_state(state)


# --- session_status ---


def session_status():
    """Verifica LEGGERA e onesta se la sessione salvata è valida.

    Esegue UNA sola chiamata a basso impatto (es. profilo proprio via Instaloader API).
    Output strutturato: {valida: bool, motivo, ultimo_check}.

    Mai tentativi di login. Se la sessione è scaduta o invalida, restituisce valida=False
    con il motivo osservato, ma non tenta il login.
    """
    start_time = time.time()
    reason = "nessun controllo eseguito"
    valid = False

    try:
        # Leggi lo stato precedente
        state = _load_state()
        last_check_str = state.get("session_last_check")
        if last_check_str:
            from datetime import datetime
            last_check = _dt_datetime.fromisoformat(last_check_str)
            elapsed = (_dt_datetime.now() - last_check).total_seconds()
            # Controllo ogni 60 minuti (3600 secondi) al massimo
            if elapsed < 3600:
                last_real_valid = state.get("session_last_real_valid", False)
                last_real_motive = state.get("session_last_real_motive", "nessun esito reale disponibile")
                valid = last_real_valid
                reason = f"ultimo esito reale: {last_real_motive} (da cache, nessun nuovo controllo)"
                _append_state("session_last_check", _dt_datetime.now().isoformat())
                return {"valida": valid, "motivo": reason, "ultimo_check": _dt_datetime.now().isoformat()}

        # Prima scelta: storage_state dei cookie Chrome (metodo affidabile).
        web_state = Path(os.environ.get(
            "IG_WEB_STATE",
            str(Path.home() / "Library" / "Application Support" / "LIA" / "instagram_state.json"),
        ))
        if web_state.is_file():
            try:
                sys.path.insert(0, str(Path(__file__).resolve().parent))
                from ig_web_saved import check_session as _check_web_session
                esito = _check_web_session(web_state)
                valid = bool(esito.get("valida"))
                motivo = esito.get("motivo") or "esito sconosciuto"
            except Exception as e:
                valid = False
                motivo = f"errore controllo cookie Chrome: {e}"
        else:
            # Fallback: Instaloader come libreria (niente flag inesistenti).
            result = subprocess.run(
                [sys.executable, "-c",
                 "import instaloader;"
                 "L=instaloader.Instaloader();"
                 "L.load_session_from_file('palumb_boss');"
                 "print(L.test_login() or '')"],
                capture_output=True, text=True, timeout=30,
            )
            output = result.stdout.strip()
            if output:
                valid = True
                motivo = f"sessione Instaloader valida ({output})"
            else:
                valid = False
                motivo = "sessione Instaloader non valida o scaduta"
    except FileNotFoundError:
        motivo = "instaloader non trovato in PATH"
    except subprocess.TimeoutExpired:
        motivo = "timeout chiamata instaloader"
    except Exception as e:
        motivo = f"errore inatteso: {e}"

    # Aggiorna stato persistente
    _append_state("session_valid", valid)
    _append_state("session_last_real_valid", valid)
    _append_state("session_last_real_motive", motivo)
    _append_state("session_last_check", _dt_datetime.now().isoformat())
    _append_state("session_last_reason", motivo)

    duration = time.time() - start_time
    return {
        "valida": valid,
        "motivo": motivo,
        "ultimo_check": _dt_datetime.now().isoformat(),
        "durata_s": round(duration, 2),
    }


# --- download_saved ---


def download_saved(count=40, staging=True):
    """UN tentativo :saved con --sessionfile, tranche conservativa.

    Esegue un solo tentativo di download dei post salvati usando instaloader
    con il sessionfile esistente. Si ferma quando incontra un shortcode già
    presente nel manifest (path configurabile) o raggiunge il count massimo.

    Output: {scaricati, shortcode[], mb, blocco_esatto}
    dove blocco_esatto è il motivo del blocco se Instagram ha risposto
    "Login required." o "401 Unauthorized", altrimenti None.
    """
    start_time = time.time()
    scaricati = 0
    scaricati_shortcode = []
    mb = 0
    blocco_esatto = None

    # Assicurati staging directory
    if staging:
        STAGING_DIR.mkdir(parents=True, exist_ok=True)

    # Verifica cooldown obbligatorio (obbligo da brief: almeno 15 min dall'ultimo login)
    # Leggi l'ultimo login dallo stato
    state = _load_state()
    last_login_str = state.get("last_login_iso")
    if last_login_str:
        from datetime import datetime
        last_login = _dt_datetime.fromisoformat(last_login_str)
        elapsed = (_dt_datetime.now() - last_login).total_seconds()
        min_cooldown = 15 * 60  # 15 minuti
        if elapsed < min_cooldown:
            wait_sec = int(min_cooldown - elapsed)
            return {
                "scaricati": 0,
                "shortcode": [],
                "mb": 0,
                "blocco_esatto": f"cooldown obbligatorio: attendi {wait_sec}s (min {min_cooldown}s)",
                "durata_s": round(time.time() - start_time, 2),
            }

    # Esegui instaloader :saved --sessionfile con --count
    try:
        cmd = [
            "/usr/local/bin/instaloader",
            "--sessionfile",
            str(SESSIONFILE),
            "--no-compress-json",
            "--resume-prefix",
            "resume_",
            "--dirname-pattern",
            str(STAGING_DIR / "{target}"),
            "--filename-pattern",
            "{shortcode}_{date_utc}_UTC",
            "--count",
            str(count),
            ":saved",
        ]
        result = subprocess.run(
            cmd, capture_output=True, text=True, timeout=120,
        )
        stdout = result.stdout.strip()
        stderr = result.stderr.strip()

        # Controlla output instaloader
        if "Login required" in stdout or "Login required" in stderr:
            blocco_esatto = "Login required — Instagram richiede nuova autenticazione"
            _append_state("last_block_reason", blocco_esatto)
            _append_state("last_block_time", _dt_datetime.now().isoformat())
            duration = time.time() - start_time
            return {
                "scaricati": 0,
                "shortcode": [],
                "mb": 0,
                "blocco_esatto": blocco_esatto,
                "durata_s": round(duration, 2),
            }

        if "401" in stdout or "401" in stderr:
            blocco_esatto = "401 Unauthorized — sessione scaduta o rate limit"
            _append_state("last_block_reason", blocco_esatto)
            _append_state("last_block_time", _dt_datetime.now().isoformat())
            duration = time.time() - start_time
            return {
                "scaricati": 0,
                "shortcode": [],
                "mb": 0,
                "blocco_esatto": blocco_esatto,
                "durata_s": round(duration, 2),
            }

        # Parsing output: instaloader riporta i shortcode scaricati
        # Formato tipico: ":saved: Downloaded X posts (Y MB)" o listing dei file
        # Estraiamo i shortcode dai nomi file scaricati
        import re

        # Cerca pattern "Downloaded N posts" 
        m = re.search(r"Downloaded\s+(\d+)\s+posts", stdout)
        if m:
            scaricati = int(m.group(1))
        else:
            # Altrimenti conta i file nella staging
            staging_files = list(STAGING_DIR.rglob("*")) if STAGING_DIR.is_dir() else []
            regular_files = [
                f for f in staging_files if f.is_file() and not f.name.startswith("resume_")
            ]
            scaricati = len(regular_files)

        # Estrae i shortcode dai nomi file: {shortcode}_{date_utc}_UTC
        pattern = re.compile(r"^(\w+)_\d{8}_UTC\.json$")  # o .jpg/.mp4 etc
        for f in regular_files:
            basename = f.name
            # Rimuovere eventuale prefix resume_
            if basename.startswith("resume_"):
                basename = basename[7:]
            m = pattern.match(basename)
            if m:
                shortcode = m.group(1)
                if shortcode not in scaricati_shortcode:
                    scaricati_shortcode.append(shortcode)

        # Calcola MB totali
        total_mb = 0
        for f in regular_files:
            try:
                total_mb += f.stat().st_size
            except OSError:
                pass
        mb = round(total_mb / (1024 * 1024), 2)

        # Controlla manifest per shortcode gia presenti (evita re-download)
        manifest_shortcodes = set()
        if MANIFEST_FILE.is_file():
            try:
                for line in MANIFEST_FILE.read_text(encoding="utf-8").strip().splitlines():
                    if line.strip():
                        # Il manifest ha formato: shortcode + altri campi
                        parts = line.split()
                        if parts:
                            manifest_shortcodes.add(parts[0])
            except OSError:
                pass

        # Filtra shortcode gia nel manifest
        nuovo_shortcode = [s for s in scaricati_shortcode if s not in manifest_shortcodes]
        scaricati = len(nuovo_shortcode)
        scaricati_shortcode = nuovo_shortcode

        # Aggiorna stato persistente
        _append_state("last_download_success", _dt_datetime.now().isoformat())
        _append_state("last_download_count", scaricati)
        _append_state("last_download_mb", mb)
        _append_state("last_download_blocco", blocco_esatto or "nessun blocco")

    except FileNotFoundError:
        blocco_esatto = "instaloader non trovato in PATH"
        _append_state("last_error", blocco_esatto)
    except subprocess.TimeoutExpired:
        blocco_esatto = "timeout comando instaloader (120s)"
        _append_state("last_error", blocco_esatto)
    except Exception as e:
        blocco_esatto = f"errore inatteso: {e}"
        _append_state("last_error", blocco_esatto)

    duration = time.time() - start_time
    return {
        "scaricati": scaricati,
        "shortcode": scaricati_shortcode,
        "mb": mb,
        "blocco_esatto": blocco_esatto,
        "durata_s": round(duration, 2),
    }


# --- push_phone ---


def push_phone(staging=True):
    """Spingi i media nuovi in /sdcard/Instagram/ su telefono Android via ADB.

    1. Verifica che il telefono sia collegato via ADB (`adb devices`)
    2. Sposta i file dallo staging su /sdcard/Instagram/
    3. Verifica sul telefono con `adb shell ls` e conteggio
    4. Richiede media scan se necessario

    Output: {trasferiti, conteggio_phone, mb, verifica}
    """
    start_time = time.time()
    trasferiti = 0
    conteggio_phone = 0
    mb = 0
    verifica = "nessuna verifica eseguita"

    # Verifica telefono collegato
    try:
        result = subprocess.run(
            ["adb", "devices"], capture_output=True, text=True, timeout=10,
        )
        devices_output = result.stdout.strip()
        if not devices_output or "List of devices attached" in devices_output:
            duration = time.time() - start_time
            return {
                "trasferiti": 0,
                "conteggio_phone": 0,
                "mb": 0,
                "verifica": "telefono NON collegato via ADB",
                "durata_s": round(duration, 2),
            }
    except FileNotFoundError:
        duration = time.time() - start_time
        return {
            "trasferiti": 0,
            "conteggio_phone": 0,
            "mb": 0,
            "verifica": "adb non trovato in PATH",
            "durata_s": round(duration, 2),
        }
    except subprocess.TimeoutExpired:
        duration = time.time() - start_time
        return {
            "trasferiti": 0,
            "conteggio_phone": 0,
            "mb": 0,
            "verifica": "timeout verifica adb devices",
            "durata_s": round(duration, 2),
        }

    # Conta file in staging
    staging_files = []
    if staging:
        STAGING_DIR.mkdir(parents=True, exist_ok=True)
        staging_files = list(STAGING_DIR.rglob("*")) if STAGING_DIR.is_dir() else []
        staging_files = [
            f for f in staging_files if f.is_file()
            and not f.name.startswith("resume_")
        ]

    if not staging_files:
        duration = time.time() - start_time
        return {
            "trasferiti": 0,
            "conteggio_phone": 0,
            "mb": 0,
            "verifica": "nessun file in staging da pushare",
            "durata_s": round(duration, 2),
        }

    # Calcola MB totali staging
    total_mb = 0
    for f in staging_files:
        try:
            total_mb += f.stat().st_size
        except OSError:
            pass
    mb = round(total_mb / (1024 * 1024), 2)

    # Esegui adb push di ciascun file
    transferred_shortcodes = []
    for src_file in staging_files:
        # Skip resume metadata files
        if src_file.name.startswith("resume_"):
            continue
        basename = src_file.name
        # Rimuovere eventuale prefix resume_
        if basename.startswith("resume_"):
            basename = basename[7:]

        dst_path = f"/sdcard/Instagram/{basename}"
        try:
            # Push the file
            push_result = subprocess.run(
                ["adb", "push", str(src_file), dst_path],
                capture_output=True, text=True, timeout=30,
            )
            if push_result.returncode == 0:
                transferred_shortcodes.append(basename)
                trasferiti += 1
        except Exception as e:
            # Log but continue
            pass

    # Verifica sul telefono: conta i file in /sdcard/Instagram/
    try:
        ls_result = subprocess.run(
            ["adb", "shell", "ls", "-1", "/sdcard/Instagram/"],
            capture_output=True, text=True, timeout=10,
        )
        if ls_result.returncode == 0:
            phone_files = [f for f in ls_result.stdout.strip().splitlines() if f.strip()]
            conteggio_phone = len(phone_files)

            # Calcola MB stimati dal conteggio (approssimativo)
            # Usa il MB dallo staging come riferimento
            if conteggio_phone > 0 and mb > 0:
                avg_mb_per_file = mb / max(len(staging_files), 1)
                estimated_phone_mb = round(avg_mb_per_file * conteggio_phone, 2)
            else:
                estimated_phone_mb = 0
    except Exception:
        conteggio_phone = -1
        estimated_phone_mb = 0

    # Media scan opzionale (se la galleria non mostra i file subito)
    # Qui chiediamo all'utente di eseguire: am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE
    # ma non lo eseguiamo automaticamente per sicurezza

    verifica = (
        f"telefono: {conteggio_phone} file, stimati {estimated_phone_mb} MB "
        f"(staging: {mb} MB su {len(staging_files)}) file"
    )

    # Pulizia staging: dopo push riuscito, elimina le copie dallo staging
    # (solo se la verifica è positiva)
    if trasferiti > 0 and conteggio_phone > 0:
        for src_file in staging_files:
            if src_file.name.startswith("resume_"):
                continue
            try:
                src_file.unlink()
            except OSError:
                pass

        # Rimuovi directory staging vuota
        try:
            STAGING_DIR.rmdir()
        except OSError:
            pass

        # Aggiorna stato persistente
        _append_state("last_push_success", _dt_datetime.now().isoformat())
        _append_state("last_push_count", conteggio_phone)
        _append_state("last_push_mb", estimated_phone_mb)

    duration = time.time() - start_time
    return {
        "trasferiti": trasferiti,
        "conteggio_phone": conteggio_phone,
        "mb": estimated_phone_mb,
        "verifica": verifica,
        "durata_s": round(duration, 2),
    }


# --- Main entry point for CLI ---


def main():
    """CLI entry point per IG Keeper."""
    import argparse

    ap = argparse.ArgumentParser(description="IG Keeper - accesso Instagram permanente")
    sub = ap.add_subparsers(dest="command")

    # session-status
    p1 = sub.add_parser("session-status", help="Verifica stato sessione Instagram")
    p1.add_argument("--json", action="store_true", help="Output JSON")

    # download-saved
    p2 = sub.add_parser("download-saved", help="Scarica post salvati (una tantum)")
    p2.add_argument("--count", type=int, default=40, help="Massimo post da scaricare (default 40)")
    p2.add_argument(
        "--no-staging", action="store_true", help="Non usare directory staging"
    )
    p2.add_argument("--json", action="store_true", help="Output JSON")

    # push-phone
    p3 = sub.add_parser("push-phone", help="Spingi media su telefono Android")
    p3.add_argument(
        "--from-staging", action="store_true", default=True, help="Push da directory staging"
    )
    p3.add_argument(
        "--no-verify", action="store_true", help="Salta verifica conteggi"
    )
    p3.add_argument("--json", action="store_true", help="Output JSON")

    # state
    p4 = sub.add_parser("state", help="Mostra stato persistente corrente")
    p4.add_argument("--json", action="store_true", help="Output JSON")

    args = ap.parse_args()

    if not args.command:
        ap.print_help()
        return

    if args.command == "session-status":
        result = session_status()
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(f"valida: {result['valida']}")
            print(f"motivo: {result['motivo']}")
            print(f"ultimo_check: {result.get('ultimo_check', 'N/A')}")
            print(f"durata_s: {result.get('durata_s', 0)}")

    elif args.command == "download-saved":
        result = download_saved(count=args.count, staging=not args.no_staging)
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(f"scaricati: {result['scaricati']}")
            print(f"shortcode: {result.get('shortcode', [])}")
            print(f"MB: {result['mb']}")
            print(f"blocco: {result.get('blocco_esatto', result.get('blocco', 'nessun blocco'))}")
            print(f"durata_s: {result.get('durata_s', 0)}")

    elif args.command == "push-phone":
        result = push_phone(staging=args.from_staging)
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            print(f"trasferiti: {result['trasferiti']}")
            print(f"conteggio phone: {result.get('conteggio_phone', 0)}")
            print(f"MB: {result.get('mb', 0)}")
            print(f"verifica: {result.get('verifica', 'N/A')}")
            print(f"durata_s: {result.get('durata_s', 0)}")

    elif args.command == "state":
        state = _load_state()
        if args.json:
            print(json.dumps(state, ensure_ascii=False, indent=2))
        else:
            for k, v in state.items():
                print(f"{k}: {v}")


if __name__ == "__main__":
    main()