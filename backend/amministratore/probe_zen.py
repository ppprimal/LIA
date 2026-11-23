#!/usr/bin/env python3
"""
Probe Zen models from OpenCode and update the amministratore.sqlite3 database.
Runs with minimal prompt, 120s timeout. Can be run in a slow loop (e.g., every 30 min).
"""

import sqlite3
import subprocess
import json
import time
import sys
from datetime import datetime
from pathlib import Path

DB_PATH = Path("/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3")
TIMEOUT = 120  # seconds
PROMPT = "rispondi solo: ok"
ZEN_PREFIX = "opencode/"


def get_zen_models():
    """Get list of Zen models from opencode models command."""
    try:
        result = subprocess.run(
            ["opencode", "models"],
            capture_output=True,
            text=True,
            timeout=30
        )
        if result.returncode != 0:
            print(f"Error running opencode models: {result.stderr}")
            return []
        
        models = []
        for line in result.stdout.strip().split('\n'):
            line = line.strip()
            if line.startswith(ZEN_PREFIX):
                models.append(line)
        return models
    except subprocess.TimeoutExpired:
        print("Timeout getting models from opencode")
        return []
    except Exception as e:
        print(f"Error getting models: {e}")
        return []


def probe_model(model_name):
    """Probe a single model with minimal prompt."""
    start_time = time.time()
    try:
        # Use opencode run with the model
        result = subprocess.run(
            ["opencode", "run", "-m", model_name, PROMPT],
            capture_output=True,
            text=True,
            timeout=TIMEOUT
        )
        elapsed_ms = int((time.time() - start_time) * 1000)
        
        if result.returncode == 0:
            output = result.stdout.strip().lower()
            if "ok" in output:
                return {
                    "success": True,
                    "latency_ms": elapsed_ms,
                    "error": None,
                    "output": result.stdout.strip()
                }
            else:
                return {
                    "success": False,
                    "latency_ms": elapsed_ms,
                    "error": f"Unexpected output: {result.stdout.strip()}",
                    "output": result.stdout.strip()
                }
        else:
            return {
                "success": False,
                "latency_ms": elapsed_ms,
                "error": result.stderr.strip() or f"Exit code {result.returncode}",
                "output": result.stdout.strip()
            }
    except subprocess.TimeoutExpired:
        elapsed_ms = int((time.time() - start_time) * 1000)
        return {
            "success": False,
            "latency_ms": elapsed_ms,
            "error": f"Timeout after {TIMEOUT}s",
            "output": ""
        }
    except Exception as e:
        elapsed_ms = int((time.time() - start_time) * 1000)
        return {
            "success": False,
            "latency_ms": elapsed_ms,
            "error": str(e),
            "output": ""
        }


def update_modelli_zen(conn, model_name, probe_result):
    """Update modelli_zen table with probe results."""
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    
    if probe_result["success"]:
        # Get current values for computing average
        cursor.execute("SELECT latenza_ms_media, successi FROM modelli_zen WHERE nome = ?", (model_name,))
        row = cursor.fetchone()
        if row:
            old_avg, old_successi = row
            old_avg = old_avg or 0
            old_successi = old_successi or 0
            new_avg = (old_avg * old_successi + probe_result["latency_ms"]) / (old_successi + 1)
            new_successi = old_successi + 1
        else:
            new_avg = probe_result["latency_ms"]
            new_successi = 1
        
        cursor.execute("""
            INSERT INTO modelli_zen (nome, provider, attivo, rate_limited, ultimo_errore, 
                                     latenza_ms_ultima, latenza_ms_media, successi, fallimenti, ultimo_probe)
            VALUES (?, 'opencode', 1, 0, NULL, ?, ?, ?, 0, ?)
            ON CONFLICT(nome) DO UPDATE SET
                attivo = 1,
                rate_limited = 0,
                ultimo_errore = NULL,
                latenza_ms_ultima = excluded.latenza_ms_ultima,
                latenza_ms_media = excluded.latenza_ms_media,
                successi = excluded.successi,
                ultimo_probe = excluded.ultimo_probe
        """, (model_name, probe_result["latency_ms"], new_avg, new_successi, now))
    else:
        error = probe_result["error"] or "Unknown error"
        rate_limited = 1 if "rate limit" in error.lower() or "429" in error else 0
        
        cursor.execute("""
            INSERT INTO modelli_zen (nome, provider, attivo, rate_limited, ultimo_errore, 
                                     latenza_ms_ultima, latenza_ms_media, successi, fallimenti, ultimo_probe)
            VALUES (?, 'opencode', 1, ?, ?, ?, 0, 0, 1, ?)
            ON CONFLICT(nome) DO UPDATE SET
                rate_limited = excluded.rate_limited,
                ultimo_errore = excluded.ultimo_errore,
                latenza_ms_ultima = excluded.latenza_ms_ultima,
                fallimenti = fallimenti + 1,
                ultimo_probe = excluded.ultimo_probe
        """, (model_name, rate_limited, error, probe_result["latency_ms"], now))
    
    conn.commit()


def populate_personalita(conn):
    """Populate personalita table with known data."""
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    
    known_data = [
        {
            "modello": "opencode/beam-free",
            "punti_forza": "Veloce per modelli Zen (~44s), gratuito, buon reasoning generale",
            "punti_deboli": "Rate limit occasionale, latenza variabile",
            "task_ideali": "Task di reasoning generico, analisi codice, debugging",
            "note": "Verificato OK ~44s da helicon",
            "aggiornata_il": now
        },
        {
            "modello": "opencode/big-pickle",
            "punti_forza": "Buon reasoning (~52s), gratuito",
            "punti_deboli": "Più lento di beam-free, rate limit occasionale",
            "task_ideali": "Task complessi che richiedono più contesto",
            "note": "Verificato OK ~52s da helicon",
            "aggiornata_il": now
        },
        {
            "modello": "opencode/deepseek-v4.1-flash-free",
            "punti_forza": "Modello deepseek, potenzialmente forte su codice",
            "punti_deboli": "Timeout >90s sospetto rate limit, non affidabile",
            "task_ideali": "Da verificare - attualmente non raccomandato",
            "note": "Timeout >90s (sospetto rate limit), da risondare",
            "aggiornata_il": now
        }
    ]
    
    for data in known_data:
        cursor.execute("""
            INSERT INTO personalita (modello, punti_forza, punti_deboli, task_ideali, note, aggiornata_il)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(modello) DO UPDATE SET
                punti_forza = excluded.punti_forza,
                punti_deboli = excluded.punti_deboli,
                task_ideali = excluded.task_ideali,
                note = excluded.note,
                aggiornata_il = excluded.aggiornata_il
        """, (data["modello"], data["punti_forza"], data["punti_deboli"], 
              data["task_ideali"], data["note"], data["aggiornata_il"]))
    
    # Mark other Zen models as "da sondare"
    zen_models = get_zen_models()
    for model in zen_models:
        cursor.execute("SELECT 1 FROM personalita WHERE modello = ?", (model,))
        if not cursor.fetchone():
            cursor.execute("""
                INSERT INTO personalita (modello, punti_forza, punti_deboli, task_ideali, note, aggiornata_il)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (model, "Da valutare", "Da valutare", "Da valutare", "Da sondare", now))
    
    conn.commit()


def main():
    print(f"[{datetime.now().isoformat()}] Starting Zen model probe...")
    
    if not DB_PATH.exists():
        print(f"Database not found at {DB_PATH}")
        sys.exit(1)
    
    conn = sqlite3.connect(DB_PATH)
    
    # Populate personalita first
    populate_personalita(conn)
    print("Populated personalita table")
    
    # Get Zen models
    zen_models = get_zen_models()
    print(f"Found {len(zen_models)} Zen models: {zen_models}")
    
    # Probe each model
    results = []
    for model in zen_models:
        print(f"Probing {model}...")
        result = probe_model(model)
        update_modelli_zen(conn, model, result)
        results.append({
            "model": model,
            "success": result["success"],
            "latency_ms": result["latency_ms"],
            "error": result["error"]
        })
        status = "OK" if result["success"] else f"FAIL ({result['error']})"
        print(f"  {model}: {status} ({result['latency_ms']}ms)")
        
        # Small delay between probes to avoid rate limiting
        time.sleep(2)
    
    conn.close()
    
    # Print summary
    print("\n=== PROBE SUMMARY ===")
    for r in results:
        status = "✓" if r["success"] else "✗"
        print(f"{status} {r['model']}: {r['latency_ms']}ms - {r['error'] or 'OK'}")
    
    return results


if __name__ == "__main__":
    main()