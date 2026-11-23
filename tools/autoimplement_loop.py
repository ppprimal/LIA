#!/usr/bin/env python3
"""Loop notturno di autoimplementazione LIA.

Lancia task di miglioramento su LIA via /api/task, uno alla volta.
Si ferma solo quando trova STOP file o raggiunge max-cycles.
Log in /Volumes/OMEGA_rw/LIA_LOGS/autoimplement_loop.log
"""
import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

ROOT = Path("/Users/apple/Desktop/LIA")
LOG = Path("/Volumes/OMEGA_rw/LIA_LOGS/autoimplement_loop.log")
TASKS_LOG = Path("/Volumes/OMEGA_rw/LIA_LOGS/tasks.jsonl")
STOP = Path("/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/STOP_AUTOIMPLEMENT")
TASKS_FILE = ROOT / ".handoffs" / "autoimplement_tasks.json"
LIA_TASK = Path("/private/var/folders/ps/d6fgn32n3p17c8wnp5hf0yr80000gn/T/opencode/lia_task.py")
VENV_PY = ROOT / ".venv" / "bin" / "python"

DEFAULT_TASKS = [
    "Leggi /Users/apple/Desktop/LIA/.handoffs/structural-fix-workorder.md e implementa il consolidamento del registry: un'unica fonte di verità tra RUNNERS e backend/harness/registry.json. Rimuovi dead code (evolution/proposals.js, bug stderrBuf duplicato). Testa con node --check.",
    "Implementa auto-update hook: dopo ogni task completato, schedula ingest debounced (5min) per store_sessions, ingest_grafo, ingest_skill_repo. Verifica che il timer funzioni.",
    "Crea un wrapper Code Mode per MCP: un modulo backend/mcp_code_mode.js che permette di comporre chiamate MCP in JS sandbox. Integra nel server come endpoint /api/mcp/code-mode.",
    "Aggiungi test di integrazione per /api/task con Stage 0: verifica che il contesto Stage 0 venga iniettato nel prompt. Usa node:test.",
    "Migliora il frontend: aggiungi animazioni di transizione tra messaggi, empty state con illustrazione SVG, sidebar collassabile. Modifica solo CSS/JS.",
    "Implementa Graphify Chroma collection: esegui graphify su /Users/apple/Desktop/LIA, crea ingest_graphify.py, indicizza in vault_graphify. Verifica conteggio.",
    "Ottimizza query_vault.py: aggiungi cache LRU per embedding (evita re-embedding dello stesso testo), aggiungi timeout per collezioni lente.",
    "Aggiungi endpoint /api/db/status che restituisce conteggi di tutte le collezioni Chroma e stato degli ingest.",
    "Implementa retry con backoff per il bridge Python in router.js (attualmente 90s timeout fisso).",
    "Aggiungi logging strutturato: ogni task produce un JSON log con taskId, harness, durata, esito. Salva in /Volumes/OMEGA_rw/LIA_LOGS/tasks.jsonl.",
]

def log(msg):
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a") as f:
        f.write(f"[{datetime.now().isoformat()}] {msg}\n")
    print(msg, flush=True)

def parse_harness(stdout, stderr=""):
    """Estrae il nome dell'harness dall'evento [harness] emesso da lia_task.py."""
    text = str(stdout or "") + "\n" + str(stderr or "")
    for line in text.splitlines():
        if line.startswith("[harness]"):
            name = line[len("[harness]"):].split("::", 1)[0].strip()
            if name:
                return name
    return "unknown"

def log_task_json(task_id, harness, durata, esito, log_path=None):
    """Scrive una riga JSON strutturata per ogni task in tasks.jsonl."""
    path = Path(log_path) if log_path else TASKS_LOG
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            try:
                if json.loads(line).get("taskId") == task_id:
                    return None
            except Exception:
                pass
    record = {
        "taskId": task_id,
        "harness": harness,
        "durata": round(float(durata), 3),
        "esito": esito,
    }
    with path.open("a") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record

def load_tasks():
    if TASKS_FILE.exists():
        try:
            return json.loads(TASKS_FILE.read_text())
        except Exception:
            pass
    return list(DEFAULT_TASKS)

def save_tasks(tasks):
    TASKS_FILE.write_text(json.dumps(tasks, indent=2, ensure_ascii=False))

def run_task(task, idx):
    sid = f"autoimpl-{idx}-{int(time.time())}"
    out = Path(f"/tmp/autoimpl_{idx}.md")
    cmd = [str(VENV_PY), str(LIA_TASK), sid, task, str(out), "600"]
    log(f"=== Task {idx}: {task[:80]}... ===")
    start = time.monotonic()
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=700, cwd=str(ROOT))
        durata = time.monotonic() - start
        esito = "ok" if r.returncode == 0 else ("timeout" if r.returncode == 2 else "error")
        log_task_json(sid, parse_harness(r.stdout, r.stderr), durata, esito)
        result = out.read_text() if out.exists() else "(no output)"
        log(f"Task {idx} completato. Output: {result[:500]}")
        return True, result
    except subprocess.TimeoutExpired:
        log_task_json(sid, "unknown", time.monotonic() - start, "timeout")
        log(f"Task {idx} TIMEOUT")
        return False, "TIMEOUT"
    except Exception as e:
        log_task_json(sid, "unknown", time.monotonic() - start, "error")
        log(f"Task {idx} ERRORE: {e}")
        return False, str(e)

def main():
    ap = argparse.ArgumentParser(description="Loop notturno autoimplementazione LIA")
    ap.add_argument("--max-cycles", type=int, default=0, help="0 = infinito")
    ap.add_argument("--max-fail", type=int, default=5, help="Max fallimenti consecutivi")
    args = ap.parse_args()

    tasks = load_tasks()
    idx = 0
    cycles = 0
    fail_streak = 0
    log("=== Autoimplement Loop START ===")

    while True:
        if STOP.exists():
            log("STOP file rilevato. Esco.")
            break
        if args.max_cycles and cycles >= args.max_cycles:
            log(f"Raggiunto max cycles ({args.max_cycles}). Esco.")
            break
        if fail_streak >= args.max_fail:
            log(f"Stop: {fail_streak} fallimenti consecutivi. Esco.")
            break
        if idx >= len(tasks):
            # Rigenera task dalla lista default
            tasks = list(DEFAULT_TASKS)
            idx = 0
            log("Task esauriti, riciclo lista default.")

        task = tasks[idx]
        ok, result = run_task(task, idx)
        cycles += 1
        if ok:
            fail_streak = 0
        else:
            fail_streak += 1

        idx += 1
        save_tasks(tasks)
        log(f"Ciclo {cycles} completato. fail_streak={fail_streak}")

        # Pausa tra task
        time.sleep(10)

    log("=== Autoimplement Loop FINISHED ===")

if __name__ == "__main__":
    main()
