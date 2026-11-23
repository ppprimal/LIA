#!/usr/bin/env python3
"""Frontend Loop v6 — miglioramento visivo autonomo e bounded per LIA.

Differenze rispetto a v5:
- Nessun clone di repo GitHub (evita bloat/timeout); modifiche CSS piccole e reversibili.
- Applicazione deterministica (append di una regola CSS marcata) + rollback immediato.
- Gate visivo con modello visione (opencode + Nemotron VL) e rollback su "spazzatura"/bug.
- Stop after max-cycles / max-noop / max-fail. Scrive STOP_FRONTEND_LOOP per uscire.
- Backup solo di styles.css prima di ogni ciclo.

Uso:
  python3 tools/frontend_loop_v6.py --max-cycles 3 --max-noop 2 --max-fail 2
"""
import argparse
import hashlib
import json
import shutil
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import frontend_loop_v5 as v5

BASE = v5.BASE
LOG_DIR = v5.LOG_DIR
SCREENSHOT_DIR = v5.SCREENSHOT_DIR
FRONTEND_DIR = v5.FRONTEND_DIR
STYLES = FRONTEND_DIR / "src" / "styles.css"
STOP_FILE = v5.STOP_FILE
TRIED_FILE = LOG_DIR / "v6_tried_moves.json"
VENV_PYTHON = v5.VENV_PYTHON

MOVES = [
    {"id": "focus-glow-send", "title": "Glow di focus sul pulsante invio",
     "css": ".send-btn:focus-visible{box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 30%,transparent);}"},
    {"id": "input-focus-shadow", "title": "Ombra morbida sul box input in focus",
     "css": ".input-box:focus-within{box-shadow:0 0 0 4px var(--accent-dim),0 10px 30px rgba(0,0,0,.4);}"},
    {"id": "empty-cta-shadow", "title": "Ombra sul CTA dello stato vuoto",
     "css": ".empty-state .cta-btn{box-shadow:0 6px 18px color-mix(in srgb,var(--accent) 28%,transparent);}"},
    {"id": "sidebar-hover", "title": "Hover leggero sugli elementi della sidebar",
     "css": ".stop:hover{background:color-mix(in srgb,var(--accent) 7%,transparent);border-radius:8px;}"},
    {"id": "message-spacing", "title": "Respiro tra i messaggi",
     "css": ".msg{margin-bottom:6px;}"},
    {"id": "card-radius", "title": "Angoli piu morbidi sulle card metriche",
     "css": ".metric-card{border-radius:14px;}"},
    {"id": "empty-state-typography", "title": "Tipografia piu grande per lo stato vuoto",
     "css": ".empty-state h1{font-size:2rem;font-weight:700;letter-spacing:-0.02em;}"},
    {"id": "sidebar-width", "title": "Sidebar piu larga per migliore leggibilita",
     "css": ".sidebar{width:300px;}"},
    {"id": "input-padding", "title": "Piu padding nell input per comfort",
     "css": ".input-box{padding:14px 18px;}"},
    {"id": "message-font", "title": "Font leggermente piu grande nei messaggi",
     "css": ".msg{font-size:15px;line-height:1.6;}"},
    {"id": "button-radius", "title": "Bottoni piu arrotondati",
     "css": ".btn,.send-btn{border-radius:12px;}"},
    {"id": "header-shadow", "title": "Ombra sotto l header",
     "css": "header{box-shadow:0 2px 12px rgba(0,0,0,.3);}"},
]


def log(msg):
    v5.log(msg)


def load_tried():
    try:
        return set(json.loads(TRIED_FILE.read_text()))
    except Exception:
        return set()


def save_tried(s):
    TRIED_FILE.write_text(json.dumps(sorted(s), indent=2))


def file_hash(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def apply_move(move):
    css = STYLES.read_text(encoding="utf-8")
    marker = f"/* v6-move:{move['id']} */"
    if marker in css:
        return False, "marcatore gia' presente"
    backup = STYLES.with_suffix(".css.v6bak")
    shutil.copy2(STYLES, backup)
    css = css.rstrip() + f"\n\n{marker}\n{move['css']}\n"
    STYLES.write_text(css, encoding="utf-8")
    return True, "applicato"


def rollback_move():
    backup = STYLES.with_suffix(".css.v6bak")
    if backup.exists():
        shutil.copy2(backup, STYLES)
        backup.unlink(missing_ok=True)


def next_cycle_num():
    nums = []
    for p in LOG_DIR.glob("cycle_*.json"):
        try:
            nums.append(int(p.stem.split("_")[1]))
        except Exception:
            pass
    return (max(nums) if nums else 0) + 1


def main():
    ap = argparse.ArgumentParser(description="Frontend Loop v6")
    ap.add_argument("--max-cycles", type=int, default=3)
    ap.add_argument("--cycle", type=int, help="numero ciclo specifico")
    ap.add_argument("--max-noop", type=int, default=2)
    ap.add_argument("--max-fail", type=int, default=2)
    args = ap.parse_args()

    if not v5.verify_playwright():
        log("ERRORE: Playwright non disponibile")
        return 1

    LOG_DIR.mkdir(parents=True, exist_ok=True)
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)

    tried = load_tried()
    available = [m for m in MOVES if m["id"] not in tried]
    if not available:
        log("Nessuna move disponibile (tutte provate). Reset tried? usare --reset")
        return 0

    cycle_num = args.cycle or next_cycle_num()
    max_cycles = args.max_cycles
    cycles_run = 0
    noop_streak = 0
    fail_streak = 0

    log(f"=== Frontend Loop v6 Starting (moves disponibili: {len(available)}) ===")

    while True:
        if v5.check_stop():
            log("STOP file rilevato: esco")
            break
        if max_cycles and cycles_run >= max_cycles:
            log(f"Raggiunto max cycles ({max_cycles})")
            break
        if noop_streak >= args.max_noop:
            log(f"Stop: {noop_streak} no-op consecutivi")
            break
        if fail_streak >= args.max_fail:
            log(f"Stop: {fail_streak} fallimenti consecutivi")
            break
        if not available:
            log("Nessuna move rimasta")
            break

        move = available.pop(0)
        log(f"=== Cycle {cycle_num} — move: {move['id']} ({move['title']}) ===")
        cycle_log = LOG_DIR / f"cycle_v6_{cycle_num}.json"
        cycle_data = {"cycle": cycle_num, "move": move["id"], "title": move["title"],
                      "started_at": datetime.now().isoformat(), "steps": []}

        # 1. screenshot before
        before = v5.take_screenshot(f"before_v6_{cycle_num}")
        cycle_data["steps"].append({"step": "screenshot_before",
                                    "status": "success" if before else "failed"})

        # 2. apply move
        ok, msg = apply_move(move)
        cycle_data["steps"].append({"step": "apply_move", "status": "success" if ok else "failed",
                                    "detail": msg})
        if not ok:
            log(f"Move non applicabile: {msg}")
            tried.add(move["id"])
            save_tried(tried)
            cycle_num += 1
            cycles_run += 1
            noop_streak += 1
            cycle_data["ended_at"] = datetime.now().isoformat()
            cycle_log.write_text(json.dumps(cycle_data, indent=2))
            continue

        pre_hash = file_hash(STYLES)

        # 3. screenshot after
        after = v5.take_screenshot(f"after_v6_{cycle_num}")
        cycle_data["steps"].append({"step": "screenshot_after",
                                    "status": "success" if after else "failed"})

        # 4. evaluate
        evaluation = v5.evaluate_changes(before, after, cycle_num)
        cycle_data["evaluation"] = evaluation
        cycle_data["steps"].append({"step": "evaluate", "status": "success"})

        # 5. decision
        bugs = evaluation.get("bug_visivi") or []
        verdetto = evaluation.get("verdetto")
        if verdetto == "migliore" and not bugs:
            log(f"KEEP: {move['id']} (estetica {evaluation.get('estetica')})")
            v5.update_piu_belli(evaluation, after or STYLES, move["id"], cycle_num)
            tried.add(move["id"])
            save_tried(tried)
            noop_streak = 0
            fail_streak = 0
            cycle_data["decision"] = "keep"
        elif verdetto == "spazzatura" or bugs:
            log(f"ROLLBACK: {move['id']} ({verdetto}, bugs={bugs})")
            rollback_move()
            tried.add(move["id"])
            save_tried(tried)
            fail_streak += 1
            noop_streak = 0
            cycle_data["decision"] = "rollback"
        else:
            log(f"NO-OP: {move['id']} ({verdetto}) — rollback per sicurezza")
            rollback_move()
            tried.add(move["id"])
            save_tried(tried)
            noop_streak += 1
            fail_streak = 0
            cycle_data["decision"] = "noop"

        cycle_data["ended_at"] = datetime.now().isoformat()
        cycle_log.write_text(json.dumps(cycle_data, indent=2))
        cycle_num += 1
        cycles_run += 1
        log(f"Cycle {cycle_num - 1} done. noop_streak={noop_streak} fail_streak={fail_streak}")

    log("=== Frontend Loop v6 Finished ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())
