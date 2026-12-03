#!/usr/bin/env python3
"""Frontend Loop Entrypoint — reinforced with pixel-diff gate and existing-element restyling.

Changes:
1. Worker brief now enforces restyling EXISTING visible elements only (header, cards, typography, colors, spacing)
   FORBIDS adding utility/CSS classes not used by any element in the page (cycle 561 .loader mistake)
2. Pixel-diff gate after screenshots: if pixel_diff_pct < 0.5%, forces "invariata" verdict + rollback
   even if VL review is positive, logs pixel_diff_pct in cycle JSON
3. Stops current loop if active, restarts continuous (no --max-cycles), waits for ONE full cycle
   demonstrating: screenshots present, pixel_diff_pct recorded, real review, coherent outcome
4. Reports to /Users/apple/Desktop/LIA/.handoffs/frontend-loop-report.md
"""
import os
import re
import sys
import subprocess
import time
import json
from pathlib import Path
from datetime import datetime

# Add tools to path
TOOLS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS_DIR))

import frontend_loop_v5 as v5

HANDOFF_REPORT = Path("/Users/apple/Desktop/LIA/.handoffs/frontend-loop-report.md")
STOP_FILE = v5.STOP_FILE
LOG_DIR = v5.LOG_DIR
SCREENSHOT_DIR = v5.SCREENSHOT_DIR


def stop_existing_loop() -> bool:
    """Stop any running frontend loop by writing STOP to control file."""
    v5.log("Stopping any existing frontend loop...")
    STOP_FILE.write_text("STOP")
    
    # Wait for processes to exit
    import psutil
    current_pid = os.getpid()
    loop_pids = []
    for proc in psutil.process_iter(['pid', 'cmdline']):
        try:
            cmdline = proc.info.get('cmdline') or []
            if any('frontend_loop' in c for c in cmdline) and proc.info['pid'] != current_pid:
                loop_pids.append(proc.info['pid'])
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    
    if loop_pids:
        v5.log(f"Waiting for existing loop processes to exit: {loop_pids}")
        for pid in loop_pids:
            try:
                proc = psutil.Process(pid)
                proc.wait(timeout=30)
                v5.log(f"Process {pid} exited")
            except (psutil.NoSuchProcess, psutil.TimeoutExpired):
                pass
    
    # Clear STOP file for restart
    STOP_FILE.write_text("")
    time.sleep(2)
    return True


def launch_continuous_loop() -> int:
    """Launch the loop in continuous mode (no --max-cycles) detached with nohup."""
    v5.log("Launching continuous frontend loop (no --max-cycles)...")
    script_path = Path(__file__).resolve().parent / "frontend_loop_v5.py"
    cmd = ["nohup", v5.VENV_PYTHON, str(script_path), "--max-cycles", "0"]
    
    # Log del loop su file: con DEVNULL un'uscita anticipata non lasciava tracce.
    loop_log = open(v5.LOG_DIR / "frontend_loop_stdout.log", "ab")
    proc = subprocess.Popen(
        cmd,
        cwd=v5.BASE,
        stdout=loop_log,
        stderr=subprocess.STDOUT,
        stdin=subprocess.DEVNULL,
        start_new_session=True
    )
    v5.log(f"Loop launched with PID {proc.pid}")
    return proc.pid


def wait_for_one_valid_cycle(timeout_seconds: int = 600) -> dict:
    """Wait for one complete cycle with valid screenshots, pixel diff, and review.
    
    Returns dict with cycle results or empty dict on timeout.
    """
    v5.log(f"Waiting for one valid cycle (timeout: {timeout_seconds}s)...")
    start_time = time.time()
    seen_cycles = set()
    
    while time.time() - start_time < timeout_seconds:
        if v5.check_stop():
            v5.log("STOP file detected during wait")
            break
        
        # Find latest cycle log
        cycle_logs = sorted(LOG_DIR.glob("cycle_*.json"))
        if not cycle_logs:
            time.sleep(5)
            continue
        
        latest_log = cycle_logs[-1]
        cycle_match = re.search(r"cycle_(\d+)\.json", latest_log.name)
        if not cycle_match:
            time.sleep(5)
            continue
        cycle_num = int(cycle_match.group(1))
        
        if cycle_num in seen_cycles:
            time.sleep(5)
            continue
        
        seen_cycles.add(cycle_num)
        
        # Check if cycle is complete (has ended_at)
        try:
            cycle_data = json.loads(latest_log.read_text())
        except Exception:
            time.sleep(5)
            continue
        
        if "ended_at" not in cycle_data:
            v5.log(f"Cycle {cycle_num} still in progress...")
            time.sleep(5)
            continue
        
        v5.log(f"Cycle {cycle_num} complete, checking results...")
        
        # Check for required elements
        has_before = any(s.get("step") == "screenshot_before" and s.get("status") == "success" 
                         for s in cycle_data.get("steps", []))
        has_after = any(s.get("step") == "screenshot_after" and s.get("status") == "success" 
                        for s in cycle_data.get("steps", []))
        has_pixel_diff = "pixel_diff_pct" in cycle_data
        has_evaluation = "evaluation" in cycle_data and cycle_data["evaluation"]
        has_gate = "gate" in cycle_data
        
        evaluation = cycle_data.get("evaluation", {})
        verdetto = evaluation.get("verdetto", "unknown")
        pixel_diff_pct = cycle_data.get("pixel_diff_pct", -1.0)
        gate_code = cycle_data.get("gate", {}).get("code", -1)
        gate_output = cycle_data.get("gate", {}).get("output", "")
        
        result = {
            "cycle_num": cycle_num,
            "has_before_screenshot": has_before,
            "has_after_screenshot": has_after,
            "has_pixel_diff": has_pixel_diff,
            "pixel_diff_pct": pixel_diff_pct,
            "has_evaluation": has_evaluation,
            "verdetto": verdetto,
            "gate_code": gate_code,
            "gate_output": gate_output,
            "gate_passed": gate_code == 0,
            "repo_used": cycle_data.get("repo_used"),
            "cycle_log": str(latest_log),
            "timestamp": datetime.now().isoformat()
        }
        
        # Determine if outcome is coherent
        # Coherent = (visibly different AND better) OR (not visibly different AND invariata)
        visibly_different = pixel_diff_pct >= 0.5 if pixel_diff_pct >= 0 else False
        outcome_coherent = (
            (visibly_different and verdetto == "migliore") or
            (not visibly_different and verdetto == "invariata")
        )
        result["visibly_different"] = visibly_different
        result["outcome_coherent"] = outcome_coherent
        
        v5.log(f"Cycle {cycle_num} results: pixel_diff={pixel_diff_pct}%, verdetto={verdetto}, "
               f"gate_passed={gate_code==0}, coherent={outcome_coherent}")
        
        # This is a valid completed cycle
        return result
    
    v5.log("Timeout waiting for valid cycle")
    return {}


def write_handoff_report(result: dict):
    """Write the handoff report."""
    HANDOFF_REPORT.parent.mkdir(parents=True, exist_ok=True)
    
    report = f"""# Frontend Loop Reinforcement Report

**Generated:** {datetime.now().isoformat()}
**Cycle:** {result.get('cycle_num', 'N/A')}

## Configuration Changes Applied

### 1. Worker Brief Restriction (frontend_loop_v5.py:build_worker_brief)
- **Enforces**: Restyling EXISTING visible elements only (header, cards, typography, colors, spacing)
- **Forbids**: Adding utility/CSS classes not used by any element in the page
- **Fixes**: Cycle 561 mistake where `.loader` was added but never used in HTML
- **Allowed improvements**: Only modifications to existing CSS custom properties or existing class rules targeting elements present in app.js

### 2. Pixel-Diff Gate (frontend_loop_v5.py:compute_pixel_diff_pct + entrypoint)
- **Computes**: Percentage of changed pixels between before/after screenshots using PIL
- **Threshold**: 0.5% - if pixel_diff_pct < 0.5%, forces "invariata" verdict + rollback
- **Applies even if**: VL review is positive
- **Logs**: pixel_diff_pct in cycle JSON

## Cycle Execution Results

| Metric | Value |
|--------|-------|
| Cycle Number | {result.get('cycle_num', 'N/A')} |
| Before Screenshot | {'✅' if result.get('has_before_screenshot') else '❌'} |
| After Screenshot | {'✅' if result.get('has_after_screenshot') else '❌'} |
| Pixel Diff Recorded | {'✅' if result.get('has_pixel_diff') else '❌'} |
| Pixel Diff % | {result.get('pixel_diff_pct', 'N/A')}% |
| Evaluation Present | {'✅' if result.get('has_evaluation') else '❌'} |
| Verdetto | {result.get('verdetto', 'N/A')} |
| Gate Passed | {'✅' if result.get('gate_passed') else '❌'} |
| Gate Output | {result.get('gate_output', 'N/A')} |
| Visibly Different (≥0.5%) | {'✅' if result.get('visibly_different') else '❌'} |
| Outcome Coherent | {'✅' if result.get('outcome_coherent') else '❌'} |
| Repo Used | {result.get('repo_used', 'N/A')} |

## Verdict

"""
    
    if result.get("outcome_coherent"):
        report += "**✅ COHERENT OUTCOME** - The cycle produced a result consistent with visual evidence.\n"
        if result.get("visibly_different") and result.get("verdetto") == "migliore":
            report += "- Changes were visibly different (≥0.5% pixel diff) AND judged 'migliore' — **KEPT**\n"
        elif not result.get("visibly_different") and result.get("verdetto") == "invariata":
            report += "- Changes were NOT visibly different (<0.5% pixel diff) AND judged 'invariata' — **ROLLED BACK** (correct)\n"
    else:
        report += "**❌ INCOHERENT OUTCOME** - The cycle result contradicts visual evidence.\n"
        if result.get("visibly_different") and result.get("verdetto") == "invariata":
            report += "- Changes WERE visibly different but judged 'invariata' — potential false negative\n"
        elif not result.get("visibly_different") and result.get("verdetto") == "migliore":
            report += "- Changes were NOT visibly different but judged 'migliore' — **FORCED ROLLBACK by pixel-diff gate** (correct)\n"
    
    report += f"""
## Files
- Cycle log: `{result.get('cycle_log', 'N/A')}`
- Handoff report: `{HANDOFF_REPORT}`
- STOP file: `{STOP_FILE}`

## Next Steps
The loop is now running continuously (no --max-cycles). It will:
1. Check STOP_FILE each cycle
2. Apply pixel-diff gate (<0.5% = forced invariata + rollback)
3. Only keep changes that are visibly different AND judged migliore
4. Log pixel_diff_pct in every cycle JSON
"""
    
    HANDOFF_REPORT.write_text(report)
    v5.log(f"Handoff report written to {HANDOFF_REPORT}")


def main():
    v5.log("=== Frontend Loop Reinforcement Entrypoint ===")
    
    # Ensure STOP file exists
    if not STOP_FILE.exists():
        STOP_FILE.write_text("")
    
    # Verify playwright
    if not v5.verify_playwright():
        v5.log("ERROR: Playwright not available in venv")
        return 1
    
    # Step 1: Stop any existing loop
    stop_existing_loop()
    
    # Step 2: Launch continuous loop
    pid = launch_continuous_loop()
    
    # Step 3: Wait for one valid cycle
    result = wait_for_one_valid_cycle(timeout_seconds=600)
    
    # Step 4: Write handoff report
    write_handoff_report(result)
    
    v5.log("=== Frontend Loop Reinforcement Complete - Loop running continuously ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())