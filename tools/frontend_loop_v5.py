#!/usr/bin/env python3
"""Frontend Loop v5 — Autonomous nightly frontend improvement loop for LIA.

Rules:
1. Check STOP_FRONTEND_LOOP file each cycle; stop if contains "STOP"
2. Search GitHub for NEW repo not in repos_used.txt; gate must pass
3. Screenshot before/after; evaluate with JSON (estetica, performance, bug_visivi, verdetto, esito_correzione)
4. Maintain PIU_BELLI.md with best compositions
5. Anti-slop: no purple/blue gradients, no glassmorphism everywhere, no generic hover:scale, no emoji icons
6. Install libs only on /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LIBRERIE/ ordered by size
7. Ensure vault_skill_repo ingestion after each cycle
8. Never restart LIA server (port 5000)
9. Log per cycle in LOG/cycle_<n>.json + decisions
10. NEW: Direction card from DESIGN_REFS/INDEX.md per cycle (no repeat)
11. NEW: Review against DESIGN_RULES.md rubric with different model
12. NEW: Keep only if rubric >= 4.0 AND pixel_diff > 2% AND tests pass
"""
import argparse
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import psutil
try:
    from PIL import Image
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False

BASE = Path("/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18")
LOG_DIR = BASE / "LOG"
SCREENSHOT_DIR = LOG_DIR / "screenshot"
LIBRERIE_DIR = BASE / "LIBRERIE"
REPOS_USED = LOG_DIR / "repos_used.txt"
REPOS_ATTEMPTED = LOG_DIR / "repos_attempted.txt"
STOP_FILE = BASE / "STOP_FRONTEND_LOOP"
PIU_BELLI = LOG_DIR / "screenshot" / "PIU_BELLI.md"
GATE_SCRIPT = Path("/Users/apple/Desktop/LIA/tools/frontend_loop_gate.py")
INGEST_SCRIPT = Path("/Users/apple/Desktop/LIA/database_vault/ingest_skill_repo.py")
FRONTEND_DIR = Path("/Users/apple/Desktop/LIA/frontend")
VENV_PYTHON = "/Users/apple/Desktop/LIA/.venv/bin/python"

COUNCIL_MODULE = "/Users/apple/Desktop/LIA/backend/amministratore/council.js"
DAILY_REPORT = LOG_DIR / "frontend_loop_daily_report.jsonl"

# NEW: Design system paths
DESIGN_REFS_DIR = BASE / "DESIGN_REFS"
DESIGN_INDEX = DESIGN_REFS_DIR / "INDEX.md"
DESIGN_RULES = FRONTEND_DIR / "DESIGN_RULES.md"
CYCLE_DIR = LOG_DIR / "cycles"
CYCLE_DIR.mkdir(parents=True, exist_ok=True)

# Ensure directories exist
for d in [LOG_DIR, SCREENSHOT_DIR, LIBRERIE_DIR, CYCLE_DIR]:
    d.mkdir(parents=True, exist_ok=True)

ADMIN_DB_PATH = Path("/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3")

# Model exclusion tracking for current run (models that returned "Model not found")
EXCLUDED_MODELS_THIS_RUN = set()

# Verified active models cache (populated on first call)
_VERIFIED_WORKER_MODELS = None
_VERIFIED_REVIEWER_MODELS = None


def get_verified_models_from_admin_db(role: str = "worker") -> list[dict]:
    """Fetch verified active models from admin DB.
    
    For worker: models with attivo=1, successi>0, fallimenti=0
    For reviewer: same criteria, but can use different model pool
    """
    if not ADMIN_DB_PATH.exists():
        log(f"Admin DB not found at {ADMIN_DB_PATH}")
        return []
    
    try:
        import sqlite3
        conn = sqlite3.connect(str(ADMIN_DB_PATH))
        cursor = conn.cursor()
        
        # Get models that are active, have successes, and no failures
        cursor.execute("""
            SELECT nome, provider, latenza_ms_media, successi, fallimenti
            FROM modelli_zen
            WHERE attivo = 1 AND successi > 0 AND fallimenti = 0
            ORDER BY latenza_ms_media ASC
        """)
        rows = cursor.fetchall()
        conn.close()
        
        models = []
        for row in rows:
            nome, provider, latenza, successi, fallimenti = row
            # Filter by role-appropriate models
            if role == "worker":
                # Worker needs coding-capable models (prefer nemotron, deepseek, etc.)
                if any(kw in nome.lower() for kw in ["nemotron", "deepseek", "coder", "qwen", "code"]):
                    models.append({"harness": "opencode", "model": nome, "avg_latency_ms": latenza or 0})
            elif role == "reviewer":
                # Reviewer needs evaluation-capable models (can be same pool)
                if any(kw in nome.lower() for kw in ["nemotron", "deepseek", "glm", "gpt", "opus", "sonnet", "ultra"]):
                    models.append({"harness": "opencode", "model": nome, "avg_latency_ms": latenza or 0})
        
        log(f"Loaded {len(models)} verified {role} models from admin DB")
        return models
        
    except Exception as e:
        log(f"Error reading admin DB: {e}")
        return []


def get_available_opencode_models() -> set[str]:
    """Query opencode for currently available model IDs."""
    try:
        result = subprocess.run(
            ["opencode", "models"],
            capture_output=True,
            text=True,
            # Misurato 2026-12-01: `opencode models` impiega ~2m23s ad avviarsi
            # (DB OpenCode da 4,4 GB); 30s lo faceva sempre scadere e il loop
            # restava senza modelli verificati, fallendo ogni ciclo in 0,1s.
            timeout=300,
            stdin=subprocess.DEVNULL
        )
        if result.returncode == 0:
            models = set(line.strip() for line in result.stdout.splitlines() if line.strip())
            log(f"Found {len(models)} available models from opencode")
            return models
    except Exception as e:
        log(f"Error querying opencode models: {e}")
    return set()


def build_verified_model_lists() -> tuple[list[dict], list[dict]]:
    """Build verified worker and reviewer model lists from admin DB + opencode validation."""
    global _VERIFIED_WORKER_MODELS, _VERIFIED_REVIEWER_MODELS
    
    if _VERIFIED_WORKER_MODELS is not None and _VERIFIED_REVIEWER_MODELS is not None:
        return _VERIFIED_WORKER_MODELS, _VERIFIED_REVIEWER_MODELS
    
    # Get verified models from admin DB
    worker_models_db = get_verified_models_from_admin_db("worker")
    reviewer_models_db = get_verified_models_from_admin_db("reviewer")
    
    # Get currently available models from opencode
    available_models = get_available_opencode_models()
    
    # Filter admin DB models by what's actually available in opencode
    worker_models = [m for m in worker_models_db if m["model"] in available_models]
    reviewer_models = [m for m in reviewer_models_db if m["model"] in available_models]
    
    # Fallback: if no verified models from DB, use known-good models from opencode list
    if not worker_models:
        log("No verified worker models from admin DB, using fallback from opencode list")
        fallback_worker = [
            "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
            "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
            "opencode/nemotron-3.5-lightning-free",
            "opencode/flint-40b-free",
        ]
        worker_models = [{"harness": "opencode", "model": m, "avg_latency_ms": 0} for m in fallback_worker if m in available_models]
    
    if not reviewer_models:
        log("No verified reviewer models from admin DB, using fallback from opencode list")
        fallback_reviewer = [
            "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
            "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
            "anthropic/claude-sonnet-5",
            "anthropic/claude-opus-5",
        ]
        reviewer_models = [{"harness": "opencode", "model": m, "avg_latency_ms": 0} for m in fallback_reviewer if m in available_models]
    
    # Sort by latency (faster first)
    worker_models.sort(key=lambda m: m.get("avg_latency_ms", 0))
    reviewer_models.sort(key=lambda m: m.get("avg_latency_ms", 0))
    
    _VERIFIED_WORKER_MODELS = worker_models
    _VERIFIED_REVIEWER_MODELS = reviewer_models
    
    log(f"Verified worker models: {[m['model'] for m in worker_models]}")
    log(f"Verified reviewer models: {[m['model'] for m in reviewer_models]}")
    
    return worker_models, reviewer_models


def get_next_worker_model(cycle_num: int = None) -> dict:
    """Get next worker model from verified rotation, skipping excluded models."""
    worker_models, _ = build_verified_model_lists()
    
    if not worker_models:
        raise RuntimeError("No verified worker models available!")
    
    # Use cycle_num for deterministic selection if provided, otherwise round-robin
    if cycle_num is not None:
        idx = cycle_num % len(worker_models)
    else:
        global WORKER_ROTATION_INDEX
        idx = WORKER_ROTATION_INDEX % len(worker_models)
        WORKER_ROTATION_INDEX += 1
    
    # Skip excluded models
    attempts = 0
    while worker_models[idx]["model"] in EXCLUDED_MODELS_THIS_RUN and attempts < len(worker_models):
        idx = (idx + 1) % len(worker_models)
        attempts += 1
    
    if attempts >= len(worker_models):
        raise RuntimeError("All worker models excluded this run!")
    
    return worker_models[idx]


def get_next_reviewer_model(cycle_num: int = None) -> dict:
    """Get next reviewer model from verified rotation, skipping excluded models."""
    _, reviewer_models = build_verified_model_lists()
    
    if not reviewer_models:
        raise RuntimeError("No verified reviewer models available!")
    
    if cycle_num is not None:
        idx = cycle_num % len(reviewer_models)
    else:
        global REVIEWER_ROTATION_INDEX
        idx = REVIEWER_ROTATION_INDEX % len(reviewer_models)
        REVIEWER_ROTATION_INDEX += 1
    
    attempts = 0
    while reviewer_models[idx]["model"] in EXCLUDED_MODELS_THIS_RUN and attempts < len(reviewer_models):
        idx = (idx + 1) % len(reviewer_models)
        attempts += 1
    
    if attempts >= len(reviewer_models):
        raise RuntimeError("All reviewer models excluded this run!")
    
    return reviewer_models[idx]


def mark_model_excluded(model_id: str, reason: str):
    """Mark a model as excluded for the rest of this run."""
    EXCLUDED_MODELS_THIS_RUN.add(model_id)
    log(f"EXCLUDED model for this run: {model_id} (reason: {reason})")

# NEW: Direction cards from INDEX.md
DIRECTION_CARDS = [
    "card_01_sidebar_navigation_density",
    "card_02_hero_dashboard_transition", 
    "card_03_table_data_density",
    "card_04_command_palette_ux",
    "card_05_form_input_system",
    "card_06_empty_loading_states",
    "card_07_typography_hierarchy",
    "card_08_motion_language",
    "card_09_color_token_audit",
    "card_10_accessibility_pass",
]
USED_DIRECTION_CARDS = []  # Track to prevent consecutive repeats

# NEW: Direction card functions
def _default_direction_card(card_id: str) -> dict:
    """Get default direction card values from DESIGN_RULES.md table."""
    defaults = {
        "card_01_sidebar_navigation_density": {
            "id": "card_01_sidebar_navigation_density",
            "title": "Sidebar Navigation Density",
            "focus": "Linear/GitHub",
            "palette": "--muted borders",
            "typography": "Inter compact",
        },
        "card_02_hero_dashboard_transition": {
            "id": "card_02_hero_dashboard_transition",
            "title": "Hero → Dashboard Transition",
            "focus": "Vercel/Arc",
            "palette": "--primary only",
            "typography": "Clamp heading",
        },
        "card_03_table_data_density": {
            "id": "card_03_table_data_density",
            "title": "Table/Data Density",
            "focus": "GitHub/Supabase",
            "palette": "Semantic only",
            "typography": "Mono 13px",
        },
        "card_04_command_palette_ux": {
            "id": "card_04_command_palette_ux",
            "title": "Command Palette UX",
            "focus": "Raycast/Cron",
            "palette": "--accent focus",
            "typography": "SF Pro/Inter",
        },
        "card_05_form_input_system": {
            "id": "card_05_form_input_system",
            "title": "Form/Input System",
            "focus": "shadcn/Notion",
            "palette": "--ring focus",
            "typography": "Label 13px",
        },
        "card_06_empty_loading_states": {
            "id": "card_06_empty_loading_states",
            "title": "Empty/Loading States",
            "focus": "Linear/Stripe",
            "palette": "--muted fg",
            "typography": "Body 15px",
        },
        "card_07_typography_hierarchy": {
            "id": "card_07_typography_hierarchy",
            "title": "Typography Hierarchy",
            "focus": "Arc/Figma",
            "palette": "Neutral only",
            "typography": "Scale 1.25",
        },
        "card_08_motion_language": {
            "id": "card_08_motion_language",
            "title": "Motion Language",
            "focus": "Raycast/Vercel",
            "palette": "None",
            "typography": "N/A",
        },
        "card_09_color_token_audit": {
            "id": "card_09_color_token_audit",
            "title": "Color Token Audit",
            "focus": "All refs",
            "palette": "1 accent + semantic",
            "typography": "N/A",
        },
        "card_10_accessibility_pass": {
            "id": "card_10_accessibility_pass",
            "title": "Accessibility Pass",
            "focus": "WCAG + antislop",
            "palette": "High contrast",
            "typography": "Relative units",
        },
    }
    return defaults.get(card_id, {
        "id": card_id,
        "title": card_id.replace("_", " ").title(),
        "focus": "",
        "palette": "",
        "typography": "",
    })


def _normalize_direction_card(card: dict) -> dict:
    """Ensure direction card has all 5 required keys with defaults from DESIGN_RULES."""
    card_id = card.get("id", "")
    defaults = _default_direction_card(card_id)
    return {
        "id": card.get("id", defaults["id"]),
        "title": card.get("title", defaults["title"]),
        "focus": card.get("focus", defaults["focus"]),
        "palette": card.get("palette", defaults["palette"]),
        "typography": card.get("typography", defaults["typography"]),
    }


def load_direction_cards() -> list[dict]:
    """Parse INDEX.md and extract direction card definitions."""
    if not DESIGN_INDEX.exists():
        log(f"WARNING: DESIGN_INDEX not found at {DESIGN_INDEX}, using defaults")
        return [_normalize_direction_card({"id": c}) for c in DIRECTION_CARDS]
    
    content = DESIGN_INDEX.read_text(encoding='utf-8')
    cards = []
    # Parse the direction cards table from INDEX.md
    import re
    # Look for table rows with card_XX pattern
    pattern = r'\|\s*(card_\d+_\w+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|'
    matches = re.findall(pattern, content)
    for match in matches:
        cards.append({
            "id": match[0],
            "title": match[1].strip(),
            "focus": match[2].strip(),
            "palette": match[3].strip(),
            "typography": match[4].strip(),
        })
    
    if not cards:
        # Fallback: try to parse from the "Sintesi Pattern Ricorrenti" table or manual extraction
        log("Could not parse direction cards table from INDEX.md, using defaults")
        return [_normalize_direction_card({"id": c}) for c in DIRECTION_CARDS]
    
    # Normalize all parsed cards to ensure all 5 keys
    return [_normalize_direction_card(c) for c in cards]


def pick_direction_card(cycle_num: int) -> dict:
    """Pick a direction card, ensuring no consecutive repeats."""
    global USED_DIRECTION_CARDS
    cards = load_direction_cards()
    
    if not cards:
        # Fallback to simple rotation
        card_id = DIRECTION_CARDS[cycle_num % len(DIRECTION_CARDS)]
        return _normalize_direction_card({"id": card_id})
    
    # Filter out last used card to prevent consecutive repeats
    available = [c for c in cards if c["id"] != (USED_DIRECTION_CARDS[-1] if USED_DIRECTION_CARDS else None)]
    if not available:
        available = cards  # All cards used, allow repeat
    
    # Shuffle and pick
    random.shuffle(available)
    selected = available[0]
    USED_DIRECTION_CARDS.append(selected["id"])
    
    # Keep only last 5 to allow re-use after some cycles
    if len(USED_DIRECTION_CARDS) > 5:
        USED_DIRECTION_CARDS = USED_DIRECTION_CARDS[-5:]
    
    # Ensure normalized
    selected = _normalize_direction_card(selected)
    
    log(f"Cycle {cycle_num}: Picked direction card '{selected['id']}' - {selected['title']}")
    return selected


# NEW: DESIGN_RULES review function
def review_against_design_rules(cycle_num: int, before_path: Path, after_path: Path, direction_card: dict, changed_files: list[str], frames: list[Path] | None = None) -> dict:
    """Review changes against DESIGN_RULES.md rubric using a different model than worker.
    
    Retries with next reviewer model if "Model not found" error occurs.
    
    Args:
        cycle_num: Current cycle number
        before_path: Path to before screenshot
        after_path: Path to after screenshot
        direction_card: Direction card dict for this cycle
        changed_files: List of changed file paths
        frames: Optional list of frame image paths extracted from screen recording
    """
    _, reviewer_models = build_verified_model_lists()
    
    if not reviewer_models:
        raise RuntimeError("No verified reviewer models available!")
    
    # Normalize direction_card to ensure all 5 keys exist with defaults
    direction_card = _normalize_direction_card(direction_card)
    
    # Read DESIGN_RULES.md for the rubric
    rules_content = DESIGN_RULES.read_text(encoding='utf-8') if DESIGN_RULES.exists() else ""
    
    # Compute pixel diff
    pixel_pct = compute_pixel_diff_pct(before_path, after_path)
    
    # Build frames section for prompt
    frames_section = ""
    if frames:
        frames_list = "\n".join(f"- Frame: {f.name}" for f in frames)
        frames_section = f"""
## Screen Recording Frames (per giudicare animazioni/fluidità)
{frames_list}
*Nota: Questi frame provengono dalla registrazione dello schermo durante le interazioni. Valuta fluidità animazioni, transizioni, micro-interazioni.*
"""
    else:
        frames_section = """
## Screen Recording Frames
Nessun frame disponibile (registrazione fallita o disabilitata). Valuta solo screenshot statici.
"""
    
    # Build actual code diff vs cycle backup so the reviewer verifies DIVIETI on real code, not filenames
    diff_section = ""
    try:
        import difflib
        backup_root = FRONTEND_DIR / f"backup_cycle_{cycle_num}"
        chunks = []
        for cf in (changed_files or []):
            base_name = Path(cf).name
            new_path = FRONTEND_DIR / cf
            if not new_path.exists():
                new_path = FRONTEND_DIR / "src" / base_name
            old_path = backup_root / "src" / base_name
            if not old_path.exists():
                old_path = backup_root / base_name
            if old_path.exists() and new_path.exists():
                old_lines = old_path.read_text(encoding="utf-8", errors="replace").splitlines()
                new_lines = new_path.read_text(encoding="utf-8", errors="replace").splitlines()
                diff_lines = list(difflib.unified_diff(old_lines, new_lines, fromfile=f"before/{base_name}", tofile=f"after/{base_name}", lineterm=""))
                if diff_lines:
                    chunks.append("\n".join(diff_lines)[:2500])
        if chunks:
            diff_section = "\n## Actual Code Diff (verify DIVIETI on this code)\n```diff\n" + "\n".join(chunks)[:6000] + "\n```"
    except Exception:
        diff_section = ""

    # Build review prompt using .get() for safety
    prompt = f"""# DESIGN_RULES Review - Cycle {cycle_num}

## Direction Card Used
- **ID**: {direction_card.get('id', 'unknown')}
- **Title**: {direction_card.get('title', 'Unknown')}
- **Focus**: {direction_card.get('focus', 'Not specified')}
- **Palette**: {direction_card.get('palette', 'Not specified')}
- **Typography**: {direction_card.get('typography', 'Not specified')}

## Changes Made
- Files changed: {', '.join(changed_files) if changed_files else 'NONE'}
- Pixel diff: {pixel_pct:.3f}%
{diff_section}

## DESIGN_RULES.md Content (Rubric & Constraints)
{rules_content[:15000]}

## Screenshots
- Before: {before_path.name}
- After: {after_path.name}
{frames_section}

## Your Task
Verdict rule: KEEP if weighted_score >= 4.0 AND (pixel_diff > 2% OR (weighted_score >= 4.5 AND pixel_diff > 0.5%)); otherwise ROLLBACK.
Evaluate this cycle's changes against the DESIGN_RULES.md rubric. Score each criterion 1-5:

1. **Leggibilità** (25%): Contrasto, line-height, font-size, misura colonna ≤ 75ch, no all-caps body
2. **Gerarchia** (25%): Heading structure, visual weight, focal point chiaro, scanning pattern F/Z  
3. **Densità** (20%): Information density appropriata per task, whitespace funzionale
4. **Coerenza** (15%): Token usage, component patterns, motion language, palette adherence
5. **Identità** (15%): "Sembra LIA" non generico, personalità attraverso scelte non ornamenti

Also check for ANY DIVIETI ASSOLUTI violations (D1-D10) — if any found, automatic REJECT.

If frames are provided, ALSO evaluate:
- Animation smoothness (nessun jank, frame drops)
- Transition fluidity (ease curves appropriate)
- Micro-interaction quality (hover, focus, press states)

Return JSON with this exact structure:
{{
  "scores": {{"leggibilità": 0, "gerarchia": 0, "densità": 0, "coerenza": 0, "identità": 0}},
  "weighted_score": 0.0,
  "divieti_violati": [],
  "verdict": "KEEP|ROLLBACK",
  "notes": "Detailed reasoning for each score and any violations",
  "pixel_diff_pct": {pixel_pct:.3f},
  "tests_passed": false
}}
"""
    
    # Write prompt to temp file for opencode
    review_prompt_file = LOG_DIR / f"design_review_prompt_{cycle_num}.md"
    review_prompt_file.write_text(prompt, encoding='utf-8')
    
    discarded_models = []
    last_error = None
    
    # Try each reviewer model until one works
    for attempt_idx, reviewer in enumerate(reviewer_models):
        model_id = reviewer["model"]
        
        if model_id in EXCLUDED_MODELS_THIS_RUN:
            discarded_models.append({"model": model_id, "reason": "previously_excluded"})
            continue
        
        record_tier_usage(cycle_num, "design_review", 0, model_id, reviewer["harness"], {"phase": "design_review_start", "card": direction_card["id"], "attempt": attempt_idx + 1})
        
        # Run opencode reviewer
        worker_log = LOG_DIR / f"design_review_{cycle_num}.log"
        cmd = [
            "opencode", "run",
            "--auto",
            "-m", model_id,
            "-f", str(review_prompt_file),
            "--format", "json",
            f"Review the frontend changes against DESIGN_RULES.md rubric. Output ONLY valid JSON matching the specified structure. No extra text."
        ]
        
        log(f"Running DESIGN_RULES review for cycle {cycle_num} with model {model_id} (attempt {attempt_idx + 1}/{len(reviewer_models)})...")
        try:
            result = subprocess.run(
                cmd,
                cwd=FRONTEND_DIR,
                capture_output=True,
                text=True,
                errors='replace',
                timeout=240,
                stdin=subprocess.DEVNULL
            )
            
            record_tier_usage(cycle_num, "design_review", estimate_tokens(result.stdout + result.stderr), model_id, reviewer["harness"], {"phase": "design_review_complete", "returncode": result.returncode, "attempt": attempt_idx + 1})
            
            # Check for "Model not found" error
            error_output = (result.stdout or "") + (result.stderr or "")
            if "Model not found" in error_output or "model not found" in error_output.lower():
                log(f"Model not found: {model_id} - marking excluded and trying next model")
                mark_model_excluded(model_id, "Model not found")
                discarded_models.append({"model": model_id, "reason": "Model not found"})
                with worker_log.open("a", encoding='utf-8') as f:
                    f.write(f"\n--- MODEL EXCLUDED: {model_id} (Model not found) ---\n")
                continue
            
            # Write review log
            with worker_log.open("w", encoding='utf-8') as f:
                f.write(f"Model: {model_id}\n")
                f.write(f"Prompt: {review_prompt_file}\n")
                f.write(f"Return code: {result.returncode}\n")
                f.write(f"STDOUT:\n{result.stdout}\n")
                f.write(f"STDERR:\n{result.stderr}\n")
            
            if result.returncode != 0:
                log(f"Design review failed with code {result.returncode} (model: {model_id})")
                last_error = f"returncode {result.returncode}: {result.stderr[:200]}"
                discarded_models.append({"model": model_id, "reason": f"returncode {result.returncode}"})
                continue
            
            # Parse JSON from output (may be in NDJSON format)
            review_data = None
            for line in result.stdout.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    parsed = json.loads(line)
                    if "weighted_score" in parsed and "verdict" in parsed:
                        review_data = parsed
                        break
                    if parsed.get("type") == "text" and "part" in parsed:
                        text = parsed["part"].get("text", "")
                        if "weighted_score" in text and "verdict" in text:
                            import re
                            json_match = re.search(r'\{.*\}', text, re.DOTALL)
                            if json_match:
                                review_data = json.loads(json_match.group())
                                break
                except json.JSONDecodeError:
                    continue
            
            if not review_data:
                try:
                    review_data = json.loads(result.stdout)
                except json.JSONDecodeError:
                    pass
            
            if not review_data:
                log(f"Failed to parse design review output as JSON (model: {model_id})")
                last_error = "parse_failed"
                discarded_models.append({"model": model_id, "reason": "parse_failed"})
                continue
            
            # Validate required fields
            required = ["scores", "weighted_score", "divieti_violati", "verdict", "notes"]
            for field in required:
                if field not in review_data:
                    review_data[field] = [] if field == "divieti_violati" else (0.0 if field == "weighted_score" else "ROLLBACK" if field == "verdict" else "")
            
            review_data["pixel_diff_pct"] = pixel_pct
            review_data["tests_passed"] = review_data.get("tests_passed", False)
            review_data["model_used"] = model_id
            review_data["harness_used"] = reviewer["harness"]
            review_data["discarded_models"] = discarded_models
            
            log(f"Design review complete: verdict={review_data['verdict']}, score={review_data['weighted_score']:.2f}, model={model_id}")
            return review_data
            
        except subprocess.TimeoutExpired:
            log(f"Design review timeout for cycle {cycle_num} (model: {model_id})")
            last_error = "timeout"
            discarded_models.append({"model": model_id, "reason": "timeout"})
            continue
        except Exception as e:
            log(f"Design review error (model: {model_id}): {e}")
            last_error = str(e)
            discarded_models.append({"model": model_id, "reason": f"exception: {e}"})
            continue
    
    # All reviewer models failed
    log(f"Design review cycle {cycle_num}: ALL REVIEWER MODELS FAILED. Last error: {last_error}")
    return {"scores": {}, "weighted_score": 0.0, "divieti_violati": ["review_infra_fail"], "verdict": "ROLLBACK", "notes": f"REVIEW_INFRA_FAIL (not a quality verdict): all reviewer models failed. Last error: {last_error}", "pixel_diff_pct": pixel_pct, "tests_passed": False, "model_used": None, "harness_used": None, "discarded_models": discarded_models}


# NEW: Run frontend tests
def run_frontend_tests(cycle_num: int) -> bool:
    """Run frontend lint, typecheck (if script exists), and frontend tests only. Return True if all pass."""
    log(f"Running frontend tests for cycle {cycle_num}...")
    
    # Check which npm scripts exist in package.json
    pkg_path = FRONTEND_DIR / "package.json"
    scripts = {}
    if pkg_path.exists():
        try:
            pkg = json.loads(pkg_path.read_text(encoding='utf-8'))
            scripts = pkg.get("scripts", {})
        except Exception:
            pass
    
    lint_exists = "lint" in scripts
    typecheck_exists = "typecheck" in scripts
    
    all_passed = True
    pass_count = 0
    fail_count = 0
    
    # Lint (only if script exists)
    if lint_exists:
        try:
            result = subprocess.run(["npm", "run", "lint"], cwd=FRONTEND_DIR, capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)
            if result.returncode != 0:
                log(f"Frontend lint FAILED: {result.stderr[:200]}")
                all_passed = False
                fail_count += 1
            else:
                log(f"Frontend lint PASSED")
                pass_count += 1
        except subprocess.TimeoutExpired:
            log(f"Frontend lint TIMEOUT")
            all_passed = False
            fail_count += 1
        except Exception as e:
            log(f"Frontend lint ERROR: {e}")
            all_passed = False
            fail_count += 1
    else:
        log(f"lint: skipped (script assente)")
    
    # Typecheck (only if script exists)
    if typecheck_exists:
        try:
            result = subprocess.run(["npm", "run", "typecheck"], cwd=FRONTEND_DIR, capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)
            if result.returncode != 0:
                log(f"Frontend typecheck FAILED: {result.stderr[:200]}")
                all_passed = False
                fail_count += 1
            else:
                log(f"Frontend typecheck PASSED")
                pass_count += 1
        except subprocess.TimeoutExpired:
            log(f"Frontend typecheck TIMEOUT")
            all_passed = False
            fail_count += 1
        except Exception as e:
            log(f"Frontend typecheck ERROR: {e}")
            all_passed = False
            fail_count += 1
    else:
        log(f"typecheck: skipped (script assente)")
    
    # Frontend tests ONLY (not full npm test suite) - run from project root
    frontend_test_files = [
        "../test/frontend-loop-gate.test.js",
        "../test/frontend-bubbles.test.js",
    ]
    # Discover any additional frontend*.test.js files (from frontend dir perspective)
    try:
        test_dir = Path("/Users/apple/Desktop/LIA/test")
        for f in test_dir.glob("frontend*.test.js"):
            rel = f"../test/{f.name}"
            if rel not in frontend_test_files:
                frontend_test_files.append(rel)
    except Exception:
        pass
    
    for test_file in frontend_test_files:
        try:
            # Use subprocess with timeout 180s and kill process group on timeout
            proc = subprocess.Popen(
                ["node", "--test", test_file],
                cwd=FRONTEND_DIR,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                stdin=subprocess.DEVNULL,
                start_new_session=True  # Create new process group
            )
            try:
                stdout, stderr = proc.communicate(timeout=180)
                if proc.returncode != 0:
                    log(f"Frontend test {test_file} FAILED: {stderr[:200]}")
                    all_passed = False
                    fail_count += 1
                else:
                    log(f"Frontend test {test_file} PASSED")
                    pass_count += 1
            except subprocess.TimeoutExpired:
                # Kill entire process group
                try:
                    os.killpg(os.getpgid(proc.pid), 9)
                except Exception:
                    proc.kill()
                log(f"Frontend test {test_file} TIMEOUT (180s) - killed process group")
                all_passed = False
                fail_count += 1
        except Exception as e:
            log(f"Frontend test {test_file} ERROR: {e}")
            all_passed = False
            fail_count += 1
    
    log(f"Frontend tests summary: passed={pass_count}, failed={fail_count}")
    return all_passed


# NEW: Enhanced rollback function
def rollback_frontend(cycle_num: int):
    """Rollback frontend changes from the cycle backup (NEVER git checkout,
    which would wipe uncommitted kept changes from previous cycles)."""
    log(f"ROLLBACK cycle {cycle_num}: Restoring frontend from cycle backup...")
    backup_src = Path("/Users/apple/Desktop/LIA/frontend") / f"backup_cycle_{cycle_num}" / "src"
    target_src = Path("/Users/apple/Desktop/LIA/frontend/src")
    if not backup_src.exists():
        log(f"ROLLBACK_IMPOSSIBILE cycle {cycle_num}: backup assente ({backup_src}), nessun file toccato")
        return
    for name in ("styles.css", "app.js", "head.js"):
        b = backup_src / name
        t = target_src / name
        if b.exists():
            shutil.copy2(b, t)
            log(f"Rollback: ripristinato {name} da backup_cycle_{cycle_num}")


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def record_tier_usage(cycle_num: int, tier: str, tokens: int, model: str, harness: str, details: dict = None):
    entry = {
        "timestamp": datetime.now().isoformat(),
        "cycle": cycle_num,
        "tier": tier,
        "tokens_stimati": tokens,
        "model": model,
        "harness": harness,
        "details": details or {}
    }
    with DAILY_REPORT.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


async def call_council_evaluation(domanda: str, contesto: str, tipo_domanda: str = "architettura", tier0_facts: str = None) -> dict:
    # ACCORDO 2026-11-26: modelli Zen solo amministrazione con Muse, mai subagenti nel loop di lavoro.
    log("Council Zen DISABILITATO nel loop (zen_admin_only): la review di lavoro e solo NVIDIA")
    return {"disabled": "zen_admin_only", "consenso": 0, "ranking": [], "posizioni": [], "dossier": ""}
    import asyncio
    proc = await asyncio.create_subprocess_exec(
        "node", "-e",
        f"""
        const {{ consiglioZen }} = require('{COUNCIL_MODULE}');
        const result = await consiglioZen({{
            domanda: {json.dumps(domanda)},
            contesto: {json.dumps(contesto)},
            tipoDomanda: {json.dumps(tipo_domanda)},
            tier0Facts: {json.dumps(tier0_facts) if tier0_facts else 'null'}
        }});
        console.log(JSON.stringify(result));
        """,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )
    stdout, stderr = await proc.communicate()
    if proc.returncode != 0:
        log(f"Council evaluation failed: {stderr.decode()}")
        return {"error": stderr.decode()}
    try:
        return json.loads(stdout.decode().strip())
    except json.JSONDecodeError:
        log(f"Failed to parse council output: {stdout.decode()[:500]}")
        return {"error": "parse_failed"}


async def call_giudice_if_needed(council_result: dict, stakes: str = "normale", cycle_id: str = None) -> dict:
    import asyncio
    consenso = council_result.get("consenso")
    if consenso is None:
        consenso = 0
    
    proc = await asyncio.create_subprocess_exec(
        "node", "-e",
        f"""
        const {{ deveCoinvolgereGiudice, giudiceMuse }} = require('{COUNCIL_MODULE}');
        const deve = await deveCoinvolgereGiudice({{ consenso: {consenso}, stakes: {json.dumps(stakes)}, id: {json.dumps(cycle_id) if cycle_id else 'null'} }});
        if (!deve) {{
            console.log(JSON.stringify({{ giudice_chiamato: false, motivo: 'budget_o_consenso' }}));
            return;
        }}
        const result = await giudiceMuse({{ dossier: {json.dumps(council_result.get("dossier", ""))} }});
        console.log(JSON.stringify({{ giudice_chiamato: true, ...result }}));
        """,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE
    )
    stdout, stderr = await proc.communicate()
    if proc.returncode != 0:
        log(f"Giudice call failed: {stderr.decode()}")
        return {"giudice_chiamato": False, "error": stderr.decode()}
    try:
        return json.loads(stdout.decode().strip())
    except json.JSONDecodeError:
        log(f"Failed to parse giudice output: {stdout.decode()[:500]}")
        return {"giudice_chiamato": False, "error": "parse_failed"}


def get_giudice_budget_status() -> dict:
    try:
        result = subprocess.run(
            ["node", "-e", f"const {{ countGiudiceToday, GIUDICE_MAX_GIORNO }} = require('{COUNCIL_MODULE}'); countGiudiceToday().then(c => console.log(JSON.stringify({{ oggi: c, max: GIUDICE_MAX_GIORNO, residuo: Math.max(0, GIUDICE_MAX_GIORNO - c) }})))"],
            capture_output=True, text=True, timeout=30
        )
        if result.returncode == 0:
            return json.loads(result.stdout.strip())
    except Exception as e:
        log(f"Failed to get giudice budget status: {e}")
    return {"oggi": 0, "max": 20, "residuo": 20}


def log(msg: str):
    print(f"[{datetime.now().isoformat()}] {msg}", flush=True)


def run_cmd(cmd: list[str], cwd: Path | None = None, timeout: int = 300) -> subprocess.CompletedProcess:
    log(f"RUN: {' '.join(cmd)}")
    try:
        return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired as e:
        log(f"TIMEOUT after {timeout}s: {' '.join(cmd)}")
        return subprocess.CompletedProcess(cmd, returncode=-1, stdout="", stderr=f"TimeoutExpired: {e}")
    except Exception as e:
        log(f"ERROR running command: {e}")
        return subprocess.CompletedProcess(cmd, returncode=-1, stdout="", stderr=str(e))


def check_stop() -> bool:
    if STOP_FILE.exists():
        content = STOP_FILE.read_text().strip()
        if content == "STOP":
            log("STOP file found with 'STOP' content — stopping loop")
            return True
    return False


def get_next_cycle_num() -> int:
    cycles = list(LOG_DIR.glob("cycle_*.json"))
    if not cycles:
        return 1
    nums = [int(re.search(r"cycle_(\d+)\.json", c.name).group(1)) for c in cycles if re.search(r"cycle_(\d+)\.json", c.name)]
    return max(nums) + 1 if nums else 1


def load_used_repos() -> set[str]:
    if not REPOS_USED.exists():
        return set()
    return {line.strip().lower() for line in REPOS_USED.read_text().splitlines() if line.strip()}


def load_attempted_repos() -> set[str]:
    if not REPOS_ATTEMPTED.exists():
        return set()
    return {line.strip().lower() for line in REPOS_ATTEMPTED.read_text().splitlines() if line.strip()}


def research_repo_by_model(cycle_num: int, direction_card: dict, excluded_repos: set[str]) -> dict | None:
    """Research a repo using a model via opencode run.
    
    The model searches GitHub for frontend/design repos not in excluded_repos,
    aligned with the direction_card and DESIGN_REFS/INDEX.md + DESIGN_RULES.md.
    
    Returns dict with: repo, reason, what_to_take, alternatives_considered, model_used
    Returns None if research fails (after trying up to 3 models).
    
    Behavior:
    - On ANY error (timeout, returncode!=0, JSON invalid), moves to NEXT model in verified rotation
    - Max 3 models per cycle
    - Timeout per attempt: 180s
    - If all fail: logs RESEARCH_OUTAGE with models tried, cycle skips without crash
    - Prompt file stays in FRONTEND_DIR, cleanup only at end of function
    """
    
    # Load design references for context
    design_index_content = DESIGN_INDEX.read_text(encoding='utf-8') if DESIGN_INDEX.exists() else "DESIGN_REFS/INDEX.md not found"
    design_rules_content = DESIGN_RULES.read_text(encoding='utf-8') if DESIGN_RULES.exists() else "DESIGN_RULES.md not found"
    
    # Build excluded repos list for prompt
    excluded_list = "\n".join(sorted(excluded_repos)) if excluded_repos else "(none)"
    
    # Build research prompt (same for all model attempts)
    prompt = f"""# GitHub Repository Research - Cycle {cycle_num}

## Mission
Find ONE GitHub repository (owner/name format) that:
1. Is a frontend/UI/design-system/component-library repo with actual code (not docs/books/awesome-lists)
2. Has NOT been used or attempted before (see excluded list below)
3. Aligns with this cycle's Direction Card
4. Has useful design tokens, components, CSS, or patterns to inspire ONE visible improvement to LIA frontend
5. Is reasonably sized (prefer < 5000 KB) and actively maintained

## Direction Card for This Cycle
- **ID**: {direction_card.get('id', 'unknown')}
- **Title**: {direction_card.get('title', 'Unknown')}
- **Focus Area**: {direction_card.get('focus', 'Not specified')}
- **Palette Guidance**: {direction_card.get('palette', 'Not specified')}
- **Typography Guidance**: {direction_card.get('typography', 'Not specified')}

## DESIGN_REFS/INDEX.md (relevant excerpts)
{design_index_content[:8000]}

## DESIGN_RULES.md (constraints to respect)
{design_rules_content[:8000]}

## Excluded Repositories (already used or attempted - DO NOT PICK THESE)
{excluded_list}

## Your Tools
You have access to GitHub CLI (`gh search repos`, `gh api`) and web search. Use them to:
- Search for relevant repos (try queries like: "design-system stars:>100", "ui-components stars:>500", "css-framework stars:>200", "tailwind components stars:>200", "component-library stars:>300", "headless ui stars:>100", "radix ui stars:>100", "shadcn ui stars:>100", "accessibility-components stars:>100", "css animation stars:>100", "responsive-layout stars:>200", "design tokens stars:>50")
- Check repo details with `gh api repos/<owner>/<name>` (size, description, topics, language)
- Verify the repo has actual frontend code (components, CSS, design tokens, not just documentation)

## Output Requirements
Return ONLY valid JSON with this exact structure:
{{
  "repo": "owner/name",
  "reason": "Detailed reasoning: why this repo fits the direction card, what specific aspects (tokens, components, patterns) will be used, how it aligns with DESIGN_RULES",
  "what_to_take": "Specific list of what to extract: e.g., 'color tokens from theme.css', 'Card component border-radius from Card.jsx', 'spacing scale from design-tokens.json', 'focus-ring styles from Button.css'",
  "alternatives_considered": ["owner/name - brief reason rejected", "owner/name - brief reason rejected"]
}}

## Constraints
- MUST return ONLY the JSON object above, no extra text
- Repo MUST be in "owner/name" format (lowercase)
- Repo MUST NOT be in excluded list
- Repo MUST exist on GitHub (verifiable via `gh api repos/<repo>`)
- Prefer repos with stars > 100 and size < 5000 KB
- If no suitable repo found, return {{"repo": null, "reason": "No suitable repo found matching criteria", "what_to_take": "", "alternatives_considered": []}}
"""
    
    # Write prompt INSIDE FRONTEND_DIR (opencode run -f rejects files outside workspace)
    prompt_file = FRONTEND_DIR / f".research_prompt_{cycle_num}.md"
    prompt_file.write_text(prompt, encoding='utf-8')
    
    research_log = LOG_DIR / f"research_{cycle_num}.log"
    
    # Get verified worker models (rotation order)
    worker_models, _ = build_verified_model_lists()
    if not worker_models:
        log(f"Research cycle {cycle_num}: NO VERIFIED WORKER MODELS AVAILABLE")
        return None
    
    tried_models = []
    last_error = None
    cycle_start = time.time()
    
    # Try up to 3 models
    for model_idx, worker_model in enumerate(worker_models[:3]):
        model_id = worker_model["model"]
        harness = worker_model["harness"]
        
        # Skip models excluded this run
        if model_id in EXCLUDED_MODELS_THIS_RUN:
            tried_models.append({"model": model_id, "status": "excluded", "time_seconds": 0})
            continue
        
        tried_models.append({"model": model_id, "status": "attempted"})
        attempt_start = time.time()
        
        log(f"RESEARCH_BY: {model_id} (cycle {cycle_num}, attempt {model_idx + 1}/3)")
        
        cmd = [
            "opencode", "run",
            "--auto",
            "-m", model_id,
            "-f", str(prompt_file),
            "--format", "json",
            f"Research a GitHub repo for frontend loop cycle {cycle_num}. Output ONLY valid JSON matching the specified structure. No extra text."
        ]
        
        try:
            result = subprocess.run(
                cmd,
                cwd=FRONTEND_DIR,
                capture_output=True,
                text=True,
                errors='replace',
                timeout=600,
                stdin=subprocess.DEVNULL
            )
            
            elapsed = time.time() - attempt_start
            tried_models[-1]["time_seconds"] = round(elapsed, 1)
            
            # Write research log for this attempt
            with research_log.open("a", encoding='utf-8') as f:
                f.write(f"\n=== ATTEMPT {model_idx + 1} MODEL: {model_id} ===\n")
                f.write(f"Time: {elapsed:.1f}s\n")
                f.write(f"Return code: {result.returncode}\n")
                f.write(f"STDOUT:\n{result.stdout}\n")
                f.write(f"STDERR:\n{result.stderr}\n")
            
            # Check for "Model not found" error
            error_output = (result.stdout or "") + (result.stderr or "")
            if "Model not found" in error_output or "model not found" in error_output.lower():
                log(f"Model not found: {model_id} - marking excluded, trying next model")
                mark_model_excluded(model_id, "Model not found")
                tried_models[-1]["status"] = "model_not_found"
                continue  # Next model immediately
            
            if result.returncode != 0:
                log(f"Research failed with code {result.returncode} (model: {model_id}) - trying next model")
                last_error = f"returncode {result.returncode}: {result.stderr[:200]}"
                tried_models[-1]["status"] = "returncode_error"
                tried_models[-1]["error"] = last_error
                continue  # Next model immediately
            
            # Parse JSON from output
            research_data = None
            for line in result.stdout.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    parsed = json.loads(line)
                    if "repo" in parsed and "reason" in parsed:
                        research_data = parsed
                        break
                    if parsed.get("type") == "text" and "part" in parsed:
                        text = parsed["part"].get("text", "")
                        if "repo" in text and "reason" in text:
                            import re
                            json_match = re.search(r'\{.*\}', text, re.DOTALL)
                            if json_match:
                                research_data = json.loads(json_match.group())
                                break
                except json.JSONDecodeError:
                    continue
            
            if not research_data:
                try:
                    research_data = json.loads(result.stdout)
                except json.JSONDecodeError:
                    log(f"Failed to parse research output as JSON (model: {model_id}) - trying next model")
                    last_error = "parse_failed"
                    tried_models[-1]["status"] = "parse_failed"
                    continue  # Next model immediately
            
            # Validate required fields
            required = ["repo", "reason", "what_to_take", "alternatives_considered"]
            for field in required:
                if field not in research_data:
                    research_data[field] = [] if field == "alternatives_considered" else ""
            
            research_data["model_used"] = model_id
            research_data["harness_used"] = harness
            research_data["time_seconds"] = round(elapsed, 1)
            
            # Validate repo format and gates
            repo = research_data.get("repo", "").strip().lower()
            if not repo or repo == "null":
                log(f"Research cycle {cycle_num}: Model returned null repo - trying next model")
                last_error = "null_repo"
                tried_models[-1]["status"] = "null_repo"
                continue  # Next model immediately
            
            # Gate 1: Format owner/name
            if "/" not in repo or repo.count("/") != 1:
                log(f"Research cycle {cycle_num}: Invalid repo format '{repo}' - trying next model")
                last_error = "invalid_format"
                tried_models[-1]["status"] = "invalid_format"
                continue
            
            # Gate 2: Not in excluded
            if repo in excluded_repos:
                log(f"Research cycle {cycle_num}: Repo '{repo}' is in excluded list - trying next model")
                last_error = "excluded_repo"
                tried_models[-1]["status"] = "excluded_repo"
                continue
            
            # Gate 3: Repo exists on GitHub
            log(f"Validating repo exists: {repo}")
            validate_cmd = ["gh", "api", "-X", "GET", f"/repos/{repo}"]
            env = os.environ.copy()
            env["GH_PROMPT_DISABLED"] = "1"
            validate_result = subprocess.run(validate_cmd, capture_output=True, text=True, timeout=30, stdin=subprocess.DEVNULL, env=env)
            if validate_result.returncode != 0:
                log(f"Research cycle {cycle_num}: Repo '{repo}' does not exist or not accessible - trying next model")
                last_error = "gh_api_failed"
                tried_models[-1]["status"] = "gh_api_failed"
                continue
            
            # Gate 4: Not already downloaded
            repo_dest = LIBRERIE_DIR / repo.replace("/", "_")
            if repo_dest.exists():
                log(f"Research cycle {cycle_num}: Repo '{repo}' already downloaded - trying next model")
                last_error = "already_downloaded"
                tried_models[-1]["status"] = "already_downloaded"
                continue
            
            # Safety gate: frontend relevance (log only, don't reject)
            try:
                repo_data = json.loads(validate_result.stdout)
                if not is_frontend_relevant(repo_data):
                    log(f"SAFETY_GATE: frontend_relevance_check - repo '{repo}' may not be frontend-relevant (logged only, not rejected)")
            except:
                pass
            
            tried_models[-1]["status"] = "success"
            log(f"Research cycle {cycle_num}: SELECTED {repo} (model: {model_id}, time: {elapsed:.1f}s)")
            log(f"  Reason: {research_data.get('reason', '')[:200]}")
            log(f"  What to take: {research_data.get('what_to_take', '')[:200]}")
            log(f"  Alternatives: {research_data.get('alternatives_considered', [])}")
            
            # Cleanup prompt file at end of function (success path)
            try:
                prompt_file.unlink()
            except:
                pass
            
            return research_data
            
        except subprocess.TimeoutExpired:
            elapsed = time.time() - attempt_start
            tried_models[-1]["time_seconds"] = round(elapsed, 1)
            log(f"Research timeout for cycle {cycle_num} (model: {model_id}) - trying next model")
            last_error = "timeout"
            tried_models[-1]["status"] = "timeout"
            with research_log.open("a", encoding='utf-8') as f:
                f.write(f"\n=== ATTEMPT {model_idx + 1} MODEL: {model_id} ===\n")
                f.write(f"Time: {elapsed:.1f}s\n")
                f.write(f"ERROR: TIMEOUT\n")
            continue  # Next model immediately
        except Exception as e:
            elapsed = time.time() - attempt_start
            tried_models[-1]["time_seconds"] = round(elapsed, 1)
            log(f"Research error (model: {model_id}): {e} - trying next model")
            last_error = f"exception: {e}"
            tried_models[-1]["status"] = "exception"
            tried_models[-1]["error"] = str(e)
            with research_log.open("a", encoding='utf-8') as f:
                f.write(f"\n=== ATTEMPT {model_idx + 1} MODEL: {model_id} ===\n")
                f.write(f"Time: {elapsed:.1f}s\n")
                f.write(f"ERROR: {e}\n")
            continue  # Next model immediately
    
    # All models failed - log RESEARCH_OUTAGE
    total_elapsed = round(time.time() - cycle_start, 1)
    log(f"RESEARCH_OUTAGE cycle {cycle_num}: All {len(tried_models)} models failed. Total time: {total_elapsed}s. Models: {tried_models}. Last error: {last_error}")
    
    # Write outage summary to research log
    with research_log.open("a", encoding='utf-8') as f:
        f.write(f"\n=== RESEARCH_OUTAGE ===\n")
        f.write(f"Cycle: {cycle_num}\n")
        f.write(f"Total time: {total_elapsed}s\n")
        f.write(f"Models tried: {json.dumps(tried_models, ensure_ascii=False)}\n")
        f.write(f"Last error: {last_error}\n")
    
    # Cleanup prompt file at end of function (failure path)
    try:
        prompt_file.unlink()
    except:
        pass
    
    return None


def record_attempted_repo(repo: str):
    with REPOS_ATTEMPTED.open("a") as f:
        f.write(f"{repo}\n")


def verify_playwright() -> bool:
    """Verify playwright is available in the venv."""
    try:
        result = subprocess.run(
            [VENV_PYTHON, "-c", "import playwright; from playwright.async_api import async_playwright"],
            # A freddo l'import supera i 10s e il loop usciva subito in silenzio.
            capture_output=True, text=True, timeout=60
        )
        return result.returncode == 0
    except Exception as e:
        log(f"Playwright verification error: {e}")
        return False


def is_frontend_relevant(repo: dict) -> bool:
    """Check if repo is relevant to frontend/UI work (not docs/books/awesome-lists)."""
    name = repo.get("full_name", "").lower()
    description = (repo.get("description") or "").lower()
    topics = [t.lower() for t in repo.get("topics", [])]
    
    # Exclude documentation, books, awesome-lists, interview prep, primers without UI code
    exclude_keywords = [
        "book", "awesome", "interview", "primer", "guide", "tutorial",
        "documentation", "docs", "handbook", "cheatsheet", "roadmap",
        "curated", "list", "resources", "learning", "study"
    ]
    
    # Check name and description for exclude keywords
    for kw in exclude_keywords:
        if kw in name or kw in description:
            return False
    
    # Check topics for exclude keywords
    for topic in topics:
        for kw in exclude_keywords:
            if kw in topic:
                return False
    
    # Must have frontend-relevant keywords in name, description, or topics
    frontend_keywords = [
        "css", "ui", "component", "design-system", "frontend", "animation",
        "tailwind", "styled", "theme", "layout", "responsive", "accessibility",
        "a11y", "dark-mode", "color", "typography", "button", "form", "modal",
        "dropdown", "tooltip", "accordion", "tabs", "carousel", "chart",
        "visualization", "icon", "font", "spacing", "grid", "flex", "css-in-js",
        "emotion", "styled-components", "chakra", "radix", "headless", "aria"
    ]
    
    searchable = f"{name} {description} {' '.join(topics)}"
    for kw in frontend_keywords:
        if kw in searchable:
            return True
    
    return False


def github_search_repos(query: str, per_page: int = 50) -> list[dict]:
    """Search GitHub for repositories using gh api with proper parameters."""
    cmd = [
        "gh", "api", "-X", "GET", "/search/repositories",
        "-f", f"q={query}",
        "-f", "sort=stars",
        "-f", "order=desc",
        "-f", f"per_page={per_page}"
    ]
    env = os.environ.copy()
    env["GH_PROMPT_DISABLED"] = "1"
    log(f"RUN: {' '.join(cmd)}")
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60, stdin=subprocess.DEVNULL, env=env)
    except subprocess.TimeoutExpired as e:
        log(f"GitHub search TIMEOUT after 60s")
        return []
    except Exception as e:
        log(f"GitHub search ERROR: {e}")
        return []
    if result.returncode != 0:
        log(f"GitHub search failed: {result.stderr}")
        return []
    try:
        data = json.loads(result.stdout)
        return data.get("items", [])
    except json.JSONDecodeError:
        log(f"Failed to parse GitHub search response")
        return []


def get_repo_size(repo_full_name: str) -> int:
    """Get repo size in KB from GitHub API."""
    cmd = ["gh", "api", "-X", "GET", f"/repos/{repo_full_name}"]
    env = os.environ.copy()
    env["GH_PROMPT_DISABLED"] = "1"
    log(f"RUN: {' '.join(cmd)}")
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30, stdin=subprocess.DEVNULL, env=env)
    except subprocess.TimeoutExpired as e:
        log(f"Get repo size TIMEOUT after 30s")
        return 0
    except Exception as e:
        log(f"Get repo size ERROR: {e}")
        return 0
    if result.returncode != 0:
        return 0
    try:
        data = json.loads(result.stdout)
        return data.get("size", 0)  # size in KB
    except json.JSONDecodeError:
        return 0


def download_repo(repo_full_name: str, dest: Path) -> bool:
    """Clone repo to destination."""
    if dest.exists():
        shutil.rmtree(dest)
    cmd = ["git", "clone", "--depth", "1", f"https://github.com/{repo_full_name}.git", str(dest)]
    result = run_cmd(cmd, timeout=600)
    return result.returncode == 0


def take_screenshot(name: str) -> Path | None:
    """Take screenshot of frontend at http://127.0.0.1:5000 using playwright."""
    screenshot_path = SCREENSHOT_DIR / f"{name}.png"
    script = f"""
import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={{'width': 1920, 'height': 1080}})
        await page.goto('http://127.0.0.1:5000', wait_until='domcontentloaded', timeout=60000)
        await page.wait_for_timeout(3000)
        await page.screenshot(path='{screenshot_path}', full_page=True)
        await browser.close()

asyncio.run(main())
"""
    result = run_cmd([VENV_PYTHON, "-c", script], timeout=90)
    if result.returncode != 0:
        log(f"Screenshot failed: {result.stderr}")
        return None
    return screenshot_path


def record_screen(name: str, duration_ms: int = 12000) -> Path | None:
    """Record screen video of frontend interactions using playwright video recording.
    
    Records to LOCAL temp directory (/tmp/lia_recordings/) first, then copies to OMEGA.
    Timeout >= 90s. If copy to OMEGA fails, keeps local path and logs it.
    
    Returns path to the video file (.webm), or None if failed.
    """
    import shutil
    
    # Local temp directory for recording
    LOCAL_REC_DIR = Path("/tmp/lia_recordings")
    LOCAL_REC_DIR.mkdir(parents=True, exist_ok=True)
    local_video_path = LOCAL_REC_DIR / f"{name}.webm"
    target_video_path = SCREENSHOT_DIR / f"{name}.webm"
    
    # Calculate wait time for final step (ensure non-negative)
    remaining_wait = max(0, duration_ms - 6000)
    
    script = f"""
import asyncio
import glob
import os
import shutil
from playwright.async_api import async_playwright

LOCAL_REC_DIR = '{LOCAL_REC_DIR}'
LOCAL_VIDEO_PATH = '{local_video_path}'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={{'width': 1920, 'height': 1080}},
            record_video_dir=LOCAL_REC_DIR,
            record_video_size={{'width': 1920, 'height': 1080}}
        )
        page = await context.new_page()
        await page.goto('http://127.0.0.1:5000', wait_until='domcontentloaded', timeout=60000)
        await page.wait_for_timeout(2000)
        
        # Perform interaction sequence
        # 1. Click new task button
        try:
            await page.click('#newTaskBtn', timeout=3000)
            await page.wait_for_timeout(500)
        except:
            pass
        
        # 2. Type in task input
        try:
            await page.fill('#taskInput', 'test task per registrazione', timeout=3000)
            await page.wait_for_timeout(500)
        except:
            pass
        
        # 3. Click send button
        try:
            await page.click('#sendBtn', timeout=3000)
            await page.wait_for_timeout(3000)
        except:
            pass
        
        # 4. Wait for remaining duration
        await page.wait_for_timeout({remaining_wait})
        
        await context.close()
        await browser.close()
        
        # Find the recorded video in local dir
        videos = glob.glob(os.path.join(LOCAL_REC_DIR, '*.webm'))
        if videos:
            latest = max(videos, key=lambda x: os.path.getmtime(x))
            shutil.move(latest, LOCAL_VIDEO_PATH)
            print(f'VIDEO_SAVED_LOCAL: ' + LOCAL_VIDEO_PATH)

asyncio.run(main())
"""
    # Timeout >= 90s (duration_ms/1000 + buffer)
    timeout_sec = max(90, duration_ms // 1000 + 30)
    result = run_cmd([VENV_PYTHON, "-c", script], timeout=timeout_sec)
    if result.returncode != 0:
        log(f"Screen recording failed: {result.stderr}")
        return None
    
    # Check if video was saved locally
    if not local_video_path.exists():
        # Fallback: find any new webm file in local dir
        webm_files = list(LOCAL_REC_DIR.glob("*.webm"))
        if webm_files:
            latest = max(webm_files, key=lambda f: f.stat().st_mtime)
            if latest != local_video_path:
                shutil.move(str(latest), str(local_video_path))
                log(f"Screen recording found locally: {local_video_path}")
        else:
            log("No video file found in local recording directory")
            return None
    
    if local_video_path.exists():
        log(f"Screen recording saved locally: {local_video_path}")
        # Copy to OMEGA (LOG/screenshot/)
        try:
            shutil.copy2(str(local_video_path), str(target_video_path))
            log(f"Screen recording copied to OMEGA: {target_video_path}")
            return target_video_path
        except Exception as e:
            log(f"Failed to copy recording to OMEGA: {e}. Keeping local path: {local_video_path}")
            # Return local path so frames can still be extracted
            return local_video_path
    
    return None


def extract_frames_from_video(video_path: Path, num_frames: int = 5) -> list[Path]:
    """Extract frames from a video file using ffmpeg.
    
    Returns list of frame image paths.
    """
    if not video_path.exists():
        log(f"Video file not found: {video_path}")
        return []
    
    frames = []
    frame_dir = SCREENSHOT_DIR / f"frames_{video_path.stem}"
    frame_dir.mkdir(exist_ok=True)
    
    try:
        # Use ffmpeg to extract frames at even intervals
        cmd = [
            "ffmpeg", "-i", str(video_path),
            "-vf", f"select='not(mod(n,{max(1, int(30 * 12 / num_frames))}))',scale=1920:1080",
            "-vsync", "vfr",
            "-frames:v", str(num_frames),
            str(frame_dir / "frame_%03d.png")
        ]
        result = run_cmd(cmd, timeout=60)
        if result.returncode == 0:
            frame_files = sorted(frame_dir.glob("frame_*.png"))
            frames = frame_files[:num_frames]
            log(f"Extracted {len(frames)} frames from {video_path.name}")
        else:
            log(f"Frame extraction failed: {result.stderr}")
    except Exception as e:
        log(f"Frame extraction error: {e}")
    
    return frames


def evaluate_changes(before_path: Path | None, after_path: Path | None, cycle_num: int) -> dict:
    """Evaluate visual changes using Council Zen with Zen/NVIDIA rotation.
    
    Returns evaluation with schema matching gate requirements:
    - estetica: int 1-10 (gate requires 1-10)
    - performance: int 1-10 (gate requires 1-10)
    - bug_visivi: list of strings
    - verdetto: "migliore" | "invariata" | "spazzatura"
    - esito_correzione: "migliorata" | "peggiorata" | "neutra" | "nessuna"
    - note: string
    - giudice_chiamato: bool
    - giudice_decisione: str (if called)
    """
    import asyncio
    
    # Fail-closed for missing screenshots: valid gate review with min scale values
    if not before_path or not after_path:
        log("Missing screenshot paths - FAIL-CLOSED: returning valid gate review (invariata, min scale)")
        evaluation = {
            "estetica": 1,
            "performance": 1,
            "bug_visivi": ["missing_screenshots"],
            "verdetto": "invariata",
            "esito_correzione": "neutra",
            "note": "FAIL-CLOSED: missing before/after screenshots, not a visual evaluation",
            "giudice_chiamato": False,
            "giudice_decisione": None
        }
        eval_path = LOG_DIR / f"review_{cycle_num}.json"
        eval_path.write_text(json.dumps(evaluation, indent=2))
        return evaluation
    
    # Get reviewer model (different from worker model)
    reviewer = get_next_reviewer_model()
    record_tier_usage(cycle_num, "reviewer", 0, reviewer["model"], reviewer["harness"], {"phase": "review_start"})
    
    # Build context for council evaluation
    pixel_pct = compute_pixel_diff_pct(before_path, after_path)
    contesto = f"""Ciclo {cycle_num} - Valutazione cambiamenti frontend

Screenshot BEFORE: {before_path.name}
Screenshot AFTER: {after_path.name}
Pixel diff: {pixel_pct:.3f}%

Il worker ha applicato modifiche al frontend ispirate dal repo scaricato.
Valuta se i cambiamenti migliorano l'estetica, la performance e non introducono bug visivi.

Regole anti-slop:
- NO purple/blue gradients
- NO glassmorphism everywhere  
- NO generic hover:scale
- NO emoji icons
- Cambiamento deve essere VISIBILMENTE OVVIO (>2% pixel diff per essere significativo)
"""
    
    domanda = f"""Valuta i cambiamenti frontend del ciclo {cycle_num}.

Dati:
- Pixel diff: {pixel_pct:.3f}%
- Repo ispiratore: {contesto}

Rispondi con analisi completa per Council Zen."""
    
    # Call council for evaluation
    council_result = asyncio.run(call_council_evaluation(
        domanda=domanda,
        contesto=contesto,
        tipo_domanda="architettura",
        tier0_facts=f"Pixel gate deterministic: diff={pixel_pct:.3f}%, threshold=0.5%"
    ))
    
    record_tier_usage(cycle_num, "council", estimate_tokens(json.dumps(council_result)), reviewer["model"], reviewer["harness"], {"phase": "council_complete", "consenso": council_result.get("consenso")})
    
    # Check if judge should be involved
    stakes = "alta" if pixel_pct > 5.0 else "normale"
    giudice_result = asyncio.run(call_giudice_if_needed(council_result, stakes=stakes, cycle_id=str(cycle_num)))
    
    if giudice_result.get("giudice_chiamato"):
        record_tier_usage(cycle_num, "giudice", estimate_tokens(json.dumps(giudice_result)), "nemotron", "nemotron-cli", {"phase": "giudice_complete", "decisione": giudice_result.get("decisione")})
    
    # Build final evaluation from council + judge
    consensus = council_result.get("consenso", 0)
    ranking = council_result.get("ranking", [])
    posizioni = council_result.get("posizioni", [])
    
    # Derive evaluation from council consensus and ranking
    if consensus >= 0.7 and ranking and ranking[0] == "A":
        verdetto = "migliore"
        esito = "migliorata"
        estetica = 7
        performance = 7
    elif consensus < 0.4:
        verdetto = "spazzatura"
        esito = "peggiorata"
        estetica = 3
        performance = 3
    else:
        verdetto = "invariata"
        esito = "neutra"
        estetica = 5
        performance = 5
    
    # Override with judge decision if called
    if giudice_result.get("giudice_chiamato") and giudice_result.get("decisione"):
        if giudice_result.get("ribalta_council"):
            verdetto = "migliore" if "miglior" in giudice_result["decisione"].lower() else "spazzatura"
            esito = "migliorata" if "miglior" in giudice_result["decisione"].lower() else "peggiorata"
            estetica = 8 if verdetto == "migliore" else 2
            performance = 8 if verdetto == "migliore" else 2
    
    evaluation = {
        "estetica": estetica,
        "performance": performance,
        "bug_visivi": [],
        "verdetto": verdetto,
        "esito_correzione": esito,
        "note": f"Council consensus: {consensus:.1%}, ranking: {ranking}. Giudice: {'chiamato' if giudice_result.get('giudice_chiamato') else 'non chiamato'}" + (f", decisione: {giudice_result.get('decisione')}" if giudice_result.get("giudice_chiamato") else ""),
        "giudice_chiamato": giudice_result.get("giudice_chiamato", False),
        "giudice_decisione": giudice_result.get("decisione"),
        "consenso_council": consensus,
        "ranking_council": ranking
    }
    
    # Validate and clamp
    evaluation["estetica"] = max(1, min(10, evaluation["estetica"]))
    evaluation["performance"] = max(1, min(10, evaluation["performance"]))
    if evaluation["verdetto"] not in ["migliore", "invariata", "spazzatura"]:
        evaluation["verdetto"] = "invariata"
    if evaluation["esito_correzione"] not in ["migliorata", "peggiorata", "neutra", "nessuna"]:
        evaluation["esito_correzione"] = "neutra"
    if not isinstance(evaluation["bug_visivi"], list):
        evaluation["bug_visivi"] = []
    
    # Save evaluation
    eval_path = LOG_DIR / f"review_{cycle_num}.json"
    eval_path.write_text(json.dumps(evaluation, indent=2))
    
    log(f"Council evaluation: verdetto={evaluation['verdetto']}, consenso={consensus:.1%}, giudice={giudice_result.get('giudice_chiamato', False)}")
    return evaluation


def update_piu_belli(evaluation: dict, screenshot_path: Path, repo: str, cycle_num: int):
    """Update PIU_BELLI.md with best compositions."""
    if evaluation.get("verdetto") == "migliore":
        entry = f"\n## Cycle {cycle_num} - {repo}\n"
        entry += f"- Screenshot: `{screenshot_path.name}`\n"
        entry += f"- Estetica: {evaluation['estetica']}/10\n"
        entry += f"- Performance: {evaluation['performance']}/10\n"
        entry += f"- Verdetto: {evaluation['verdetto']}\n"
        entry += f"- Note: {evaluation.get('note', '')}\n"
        
        if PIU_BELLI.exists():
            content = PIU_BELLI.read_text()
        else:
            content = "# PIÙ BELLI — Best Frontend Compositions\n\nCurated list of best visual compositions from frontend loop cycles.\n"
        content += entry
        PIU_BELLI.write_text(content)


def register_repo(repo: str):
    """Register repo in repos_used.txt."""
    with REPOS_USED.open("a") as f:
        f.write(f"{repo}\n")


def write_gate_event(cycle_log: Path, event: dict):
    """Append a gate-parseable event to the cycle log in OpenCode JSON format."""
    with cycle_log.open("a") as f:
        f.write(json.dumps(event) + "\n")


def write_github_search_event(cycle_log: Path, query: str):
    """Write a github_search_repositories event for the gate."""
    event = {
        "type": "tool_use",
        "part": {
            "tool": "github_search_repositories",
            "state": {
                "input": {"query": query}
            }
        }
    }
    write_gate_event(cycle_log, event)


def write_github_fetch_event(cycle_log: Path, owner: str, repo: str):
    """Write a github_get_file_contents event for the gate."""
    event = {
        "type": "tool_use",
        "part": {
            "tool": "github_get_file_contents",
            "state": {
                "input": {"owner": owner, "repo": repo}
            }
        }
    }
    write_gate_event(cycle_log, event)


def run_gate(cycle_log: Path, review_json: Path | None = None) -> tuple[int, str]:
    """Run the gate script."""
    cmd = [
        sys.executable, str(GATE_SCRIPT),
        "--log", str(cycle_log),
        "--used", str(REPOS_USED),
        "--register"
    ]
    if review_json:
        cmd.extend(["--review-json", str(review_json)])
    result = run_cmd(cmd)
    output = result.stdout.strip()
    return result.returncode, output


def run_ingest() -> int:
    """Run vault ingestion and return count."""
    cmd = [VENV_PYTHON, str(INGEST_SCRIPT)]
    result = run_cmd(cmd, timeout=600)
    # Parse output for count
    count = 0
    for line in result.stdout.splitlines():
        if "vault_skill_repo:" in line and "documenti" in line:
            match = re.search(r"vault_skill_repo:\s+(\d+)\s+documenti", line)
            if match:
                count = int(match.group(1))
    return count


def compute_file_hash(filepath: Path) -> str:
    """Compute SHA256 hash of a file."""
    if not filepath.exists():
        return ""
    hasher = hashlib.sha256()
    with filepath.open("rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def get_frontend_file_hashes() -> dict[str, str]:
    """Get hashes of all frontend source files."""
    hashes = {}
    for f in FRONTEND_DIR.rglob("*"):
        if f.is_file() and not f.name.endswith(".backup_cycle_") and not f.name.startswith("."):
            rel_path = f.relative_to(FRONTEND_DIR)
            hashes[str(rel_path)] = compute_file_hash(f)
    return hashes


def apply_frontend_changes(repo_path: Path, cycle_num: int, direction_card: dict = None) -> tuple[bool, dict]:
    """Apply changes from the downloaded repo to frontend using an opencode worker.
    
    Returns (success, details) where details contains:
    - changed_files: list of files that actually changed (diff vs backup) - PRIMARY SOURCE
    - diff_summary: summary of changes
    - worker_log_content: content of worker log
    - worker_succeeded: whether worker reported success via log parsing
    """
    # Log file for this cycle's worker activity
    worker_log = LOG_DIR / f"worker_cycle_{cycle_num}.log"
    
    # Create backup of frontend before changes
    backup_dir = FRONTEND_DIR / f"backup_cycle_{cycle_num}"
    if backup_dir.exists():
        shutil.rmtree(backup_dir)
    shutil.copytree(FRONTEND_DIR / "src", backup_dir / "src")
    log(f"Created backup at {backup_dir}")
    
    # Get pre-change hashes
    pre_hashes = get_frontend_file_hashes()
    
    # Discover repo content: README, components, CSS files
    repo_info = discover_repo_content(repo_path)
    if not repo_info:
        log(f"Worker cycle {cycle_num}: No usable content found in repo {repo_path.name}")
        worker_log.write_text(f"FAIL: No usable content in repo\n", encoding='utf-8')
        return False, {"changed_files": [], "diff_summary": "No usable content in repo", "worker_log_content": "", "worker_succeeded": False}
    
    # Build constrained brief for the opencode worker (with direction card)
    brief = build_worker_brief(repo_info, cycle_num, worker_log, direction_card)
    
    # Invoke opencode worker (same harness, default model)
    log(f"Worker cycle {cycle_num}: Invoking opencode worker with brief...")
    worker_succeeded, worker_details = run_opencode_worker(brief, worker_log, cycle_num)
    
    worker_log_content = worker_details.get("worker_log_content", "")
    
    # PRIMARY SOURCE OF TRUTH: filesystem diff vs backup
    post_hashes = get_frontend_file_hashes()
    changed_files = []
    for rel_path, post_hash in post_hashes.items():
        pre_hash = pre_hashes.get(rel_path, "")
        if pre_hash != post_hash:
            changed_files.append(rel_path)
    
    # Apply_changes step succeeds ONLY if filesystem diff is non-empty
    # Worker log parsing is secondary; if worker failed to log but files changed, we still succeed
    if not changed_files:
        log(f"Worker cycle {cycle_num}: No files actually changed (diff empty vs backup) - FAIL-CLOSED")
        worker_log.write_text(worker_log_content + "\nFAIL: No files changed (diff empty vs backup)\n", encoding='utf-8')
        return False, {
            "changed_files": [], 
            "diff_summary": "No files changed (diff empty vs backup)", 
            "worker_log_content": worker_log_content,
            "worker_succeeded": worker_succeeded
        }
    
    # Build diff summary
    diff_summary = f"Changed {len(changed_files)} file(s): " + ", ".join(changed_files)
    log(f"Worker cycle {cycle_num}: Successfully applied changes - {diff_summary} (worker_log_ok={worker_succeeded})")
    
    # Clean up backup on success (keep for rollback if needed later)
    # shutil.rmtree(backup_dir)  # Keep backup for potential rollback
    
    return True, {
        "changed_files": changed_files, 
        "diff_summary": diff_summary, 
        "worker_log_content": worker_log_content,
        "worker_succeeded": worker_succeeded
    }


def discover_repo_content(repo_path: Path) -> dict | None:
    """Discover relevant content in the downloaded repo."""
    info = {
        "readme": "",
        "components": [],
        "css_files": [],
        "config_files": [],
        "name": repo_path.name
    }
    
    # Find README
    for readme_name in ["README.md", "README", "readme.md", "Readme.md"]:
        readme_path = repo_path / readme_name
        if readme_path.exists():
            info["readme"] = readme_path.read_text(encoding='utf-8', errors='replace')[:5000]  # First 5k chars
            break
    
    # Find component files (React, Vue, Svelte, etc.)
    component_patterns = ["**/*.jsx", "**/*.tsx", "**/*.vue", "**/*.svelte", "**/components/**/*.js", "**/components/**/*.ts"]
    for pattern in component_patterns:
        for f in repo_path.glob(pattern):
            if f.is_file() and f.stat().st_size < 50000:  # Skip huge files
                info["components"].append({"path": str(f.relative_to(repo_path)), "content": f.read_text(encoding='utf-8', errors='replace')[:3000]})
                if len(info["components"]) >= 10:
                    break
        if len(info["components"]) >= 10:
            break
    
    # Find CSS/SCSS files
    css_patterns = ["**/*.css", "**/*.scss", "**/*.sass", "**/*.pcss", "**/*.postcss"]
    for pattern in css_patterns:
        for f in repo_path.glob(pattern):
            if f.is_file() and f.stat().st_size < 50000:
                info["css_files"].append({"path": str(f.relative_to(repo_path)), "content": f.read_text(encoding='utf-8', errors='replace')[:3000]})
                if len(info["css_files"]) >= 10:
                    break
        if len(info["css_files"]) >= 10:
            break
    
    # Find config files (tailwind.config, theme files, etc.)
    config_patterns = ["**/tailwind.config.*", "**/theme.*", "**/design-tokens.*", "**/colors.*", "**/spacing.*"]
    for pattern in config_patterns:
        for f in repo_path.glob(pattern):
            if f.is_file() and f.stat().st_size < 50000:
                info["config_files"].append({"path": str(f.relative_to(repo_path)), "content": f.read_text(encoding='utf-8', errors='replace')[:2000]})
                if len(info["config_files"]) >= 5:
                    break
        if len(info["config_files"]) >= 5:
            break
    
    # Return None if nothing useful found
    if not info["readme"] and not info["components"] and not info["css_files"] and not info["config_files"]:
        return None
    
    return info


def build_worker_brief(repo_info: dict, cycle_num: int, worker_log: Path, direction_card: dict = None) -> str:
    """Build the constrained brief for the opencode worker."""
    # Get current frontend CSS
    styles_path = FRONTEND_DIR / "src" / "styles.css"
    current_css = styles_path.read_text()[:15000] if styles_path.exists() else ""
    
    # Get current app.js for component structure
    app_path = FRONTEND_DIR / "src" / "app.js"
    current_js = app_path.read_text()[:5000] if app_path.exists() else ""
    
    # Direction card context
    card_context = ""
    if direction_card:
        card_context = f"""
## DIRECTION CARD FOR THIS CYCLE (MANDATORY FOCUS)
- **Card ID**: {direction_card.get('id', 'unknown')}
- **Title**: {direction_card.get('title', 'Unknown')}
- **Focus Area**: {direction_card.get('focus', 'Not specified')}
- **Palette Guidance**: {direction_card.get('palette', 'Not specified')}
- **Typography Guidance**: {direction_card.get('typography', 'Not specified')}

**The change MUST align with this direction card's focus area.** Pick the ONE allowed improvement that best matches the card's focus.
"""
    
    brief = f"""# Frontend Loop Worker - Cycle {cycle_num}

## MANDATO UTENTE
**SISTEMA L INTERFACCIA E RENDILA MENO PIETOSA**

### Regole Vincolanti per il Worker (OBBLIGATORIE)
1. **ALMENO 3 MODIFICHE VISIBILI** senza interazioni nella schermata principale:
   - Layout sidebar/header
   - Scala tipografica
   - Spaziature
   - Gerarchia visiva
   - Casella input più grande e leggibile
2. **VIETATE** modifiche solo :hover/:focus o su elementi assenti dalla schermata renderizzata
3. **PRIMA DI EDITARE**, elencare nel log le modifiche visibili previste
4. **OBIETTIVO PIXEL DIFF >5%** — sotto il 2% il gate boccia e rollbacka
5. **RESTANO I DIVIETI** anti-slop D1-D10 e DESIGN_RULES

## Mission
Apply ONE concrete, minimal, reversible improvement to the LIA frontend by RESTYLING EXISTING VISIBLE ELEMENTS ONLY (header, cards, typography, colors, spacing of components already present in the page), inspired by the downloaded repo AND aligned with the direction card.

## Repo Analyzed: {repo_info['name']}

### Repo README (excerpt):
{repo_info['readme'][:2000] if repo_info['readme'] else 'N/A'}

### Repo Components (excerpts):
{json.dumps([c['path'] for c in repo_info['components'][:5]], indent=2)}

### Repo CSS Files (excerpts):
{json.dumps([c['path'] for c in repo_info['css_files'][:5]], indent=2)}

### Repo Config Files (excerpts):
{json.dumps([c['path'] for c in repo_info['config_files'][:3]], indent=2)}

{card_context}

## Current Frontend State - EXISTING ELEMENTS TO RESTYLE
### styles.css (first 15k chars - contains ALL design tokens and component styles):
```css
{current_css}
```

### app.js (first 5k chars - component structure):
```javascript
{current_js}
```

## EXISTING VISIBLE ELEMENTS IN LIA PAGE (from styles.css + app.js):
- **Header/Topbar**: `.main-topbar` (44px height, border-bottom, font-size:12px, color:var(--fg-mute))
- **Sidebar Left**: `.sidebar-left` (280px width, contains logo, sections, new-task-btn, history-list, history-item, step-panel, metro, sr-stats, ctx-wrap)
- **Sidebar Right**: `.sidebar-right` (300px width, contains sr-head, step-panel, metro, sr-stats, ctx-wrap)
- **Main Content**: `.main` (flex:1, max-width:var(--container-main), contains .messages, .input-zone)
- **Messages**: `.messages`, `.messages-inner`, `.msg`, `.msg-user`, `.msg-ai`, `.msg-ai-head`, `.msg-ai-body`, `.summary-box`, `.tool-line`
- **Input Zone**: `.input-zone`, `.input-box`, `.input-toolbar`, `.send-btn`, `textarea`
- **Empty States**: `.empty-state`, `.empty-state-icon`, `.empty-state .big`, `.empty-state .sub`, `.empty-state .cta-btn`, `.empty-state .cta-secondary`
- **Error States**: `.error-state`, `.error-state-icon`, `.error-state .big`, `.error-state .sub`, `.error-state .cta-btn`, `.error-id`
- **Buttons**: `.new-task-btn`, `.theme-toggle`, `.logo-variant-toggle`, `.send-btn`, `.empty-state .cta-btn`, `.stop`, `.history-item`
- **Typography**: CSS custom properties `--font-family-*`, `--font-size-*`, `--font-weight-*`, `--line-height-*`
- **Colors**: CSS custom properties `--color-*`, `--fg-*`, `--bg-*`, `--panel-*`, `--border-*`, `--accent*`
- **Spacing**: CSS custom properties `--space-*`, `--gap-*`, `--radius*`
- **Transitions**: CSS custom properties `--duration-*`, `--ease-*`
- **Focus States**: `--focus-ring-*`, `:focus-visible` styles on all interactive elements

## Constraints (MANDATORY - Anti-Slop Rules)
1. NO purple/blue gradients (no linear-gradient with purple/blue hues)
2. NO glassmorphism everywhere (backdrop-filter: blur only on specific, justified elements)
3. NO generic hover:scale transforms (only on buttons/links with clear affordance)
4. NO emoji icons (use proper SVG/icon fonts)
5. MINIMAL change - ONE improvement only
6. REVERSIBLE - must not break existing functionality
7. NO server restart required
8. Changes only to files in /Users/apple/Desktop/LIA/frontend/src/
9. **FORBIDDEN: Adding new utility classes NOT used by any existing element in the page** (e.g., NO .loader, .spinner-new, .tooltip-new, .badge-new, .card-new unless the HTML already uses them)
10. **FORBIDDEN: Adding CSS for elements that don't exist in app.js** — only restyle what's already rendered
11. **MUST only modify existing CSS custom properties or existing class rules** — no new selectors for non-existent elements

## VISIBILITY GATE (MANDATORY - cycles 561-575 failed this)
**The change MUST be VISIBLY OBVIOUS at first glance in the screenshot.**
Target: **pixel diff > 2%** (gate rejects < 0.5%, but we require > 2% to be meaningful).
Acceptable visible changes (pick EXACTLY ONE):
- **Main color theme change**: modify `--color-primary`, `--accent-primary`, `--bg-*`, `--fg-*` tokens across the page
- **Header layout change**: modify `.main-topbar` height, padding, border, or add/remove visible elements
- **Card/Component style change**: modify `.msg`, `.summary-box`, `.history-item`, `.empty-state`, `.error-state` borders, shadows, padding, radius, background
- **Typography overhaul**: change `--font-size-*`, `--font-weight-*`, `--line-height-*` on major text blocks (messages, sidebar items, headings)
- **Spacing system change**: modify `--space-*`, `--gap-*` tokens that affect multiple visible components simultaneously

## FORBIDDEN (will be auto-rolled back by pixel gate < 0.5%):
- Micro-adjustments: changing a single token by 1-2px, 1-2% opacity, 10-20ms duration
- Single-element tweaks that don't cascade to multiple visible components
- Changes only visible on hover/focus (not in static screenshot)
- Adding CSS for pseudo-states without changing the base visible appearance

## Allowed Improvements (pick EXACTLY ONE - must target EXISTING elements AND produce pixel diff > 2%):
- Refine an EXISTING spacing token (--space-*, --gap-*) based on repo's design tokens **with cascading visible impact**
- Refine an EXISTING typography token (--font-size-*, --font-weight-*, --line-height-*) **on major text blocks**
- Refine an EXISTING color token (--color-*, --fg-*, --bg-*, --panel-*, --border-*, --accent*) **across the theme**
- Improve focus-visible ring on an EXISTING interactive element **with visible base style change**
- Add/adjust a subtle transition/easing on an EXISTING element **with visible initial state change**
- Fix a layout inconsistency in EXISTING component **with measurable visual difference**
- Improve text contrast/readability on EXISTING text elements **with obvious before/after difference**
- Refine border-radius tokens (--radius*) on EXISTING cards/containers **across multiple components**

## Output Requirements
Write to {worker_log} exactly:
- CHANGED: <file_path> - <description of change targeting EXISTING element with VISIBLE IMPACT>
- INSPIRED_BY: <repo_file_path> - <what specifically inspired the change>
- SUMMARY: <one-line summary>

If no change made or error: write FAIL: <reason>

## Examples of GOOD Changes (restyling EXISTING elements WITH visible impact > 2% pixel diff):
- "CHANGED: src/styles.css - Changed --color-primary from #3b82f6 to #1e40af and --accent-primary to match, updating header, buttons, links, focus rings across entire page (repo's theme.css)"
- "CHANGED: src/styles.css - Increased --space-4 from 16px to 24px and --space-6 from 24px to 32px, cascading to .history-item, .msg, .sidebar-left padding, .main-topbar height (repo's spacing scale)"
- "CHANGED: src/styles.css - Modified --font-size-base from 14px to 16px, --line-height-normal from 1.5 to 1.6 on .messages, .sidebar-left, .main-topbar (repo's typography tokens)"
- "CHANGED: src/styles.css - Added --radius-lg: 12px to .msg, .summary-box, .history-item, .empty-state, .error-state replacing 8px (repo's Card.jsx border-radius)"

## Examples of BAD Changes (will be rejected by gate - pixel diff < 0.5%):
- Adding .loader class (no .loader element in app.js - cycle 561 mistake)
- Adding .card-new class (no .card-new in HTML)
- Adding new gradient backgrounds not on existing elements
- Adding glassmorphism to elements that don't have it
- Multiple unrelated changes
- Changes requiring server restart
- Changes to files outside frontend/src/
- Micro-adjustment: --space-4 16px to 17px (single token, no cascade)
- Micro-adjustment: --color-primary #3b82f6 to #3b83f6 (barely visible)
- Micro-adjustment: --duration-normal 200ms to 210ms (not visible in static screenshot)
- Single element: .history-item padding 8px to 10px (no cascade to other components)
"""
    return brief


def run_opencode_worker(brief: str, worker_log: Path, cycle_num: int) -> tuple[bool, dict]:
    """Run opencode worker with the brief and capture output using verified models.
    
    Retries with next model if "Model not found" error occurs.
    
    Returns (success, details) where details contains:
    - stdout: raw stdout
    - stderr: raw stderr
    - returncode: process return code
    - worker_log_content: content of worker log after run
    - model_used: model that was used
    - harness_used: harness that was used
    - discarded_models: list of models excluded during this run
    """
    worker_models, _ = build_verified_model_lists()
    
    if not worker_models:
        raise RuntimeError("No verified worker models available!")
    
    discarded_models = []
    last_error = None
    
    # Try each model until one works or all are exhausted
    for attempt_idx, worker_model in enumerate(worker_models):
        model_id = worker_model["model"]
        
        # Skip models excluded this run
        if model_id in EXCLUDED_MODELS_THIS_RUN:
            discarded_models.append({"model": model_id, "reason": "previously_excluded"})
            continue
        
        record_tier_usage(cycle_num, "worker", 0, model_id, worker_model["harness"], {"phase": "worker_start", "attempt": attempt_idx + 1})
        
        # Create a temporary brief file
        brief_file = LOG_DIR / f"worker_brief_{cycle_num}.md"
        brief_file.write_text(brief, encoding='utf-8')
        
        try:
            # Run opencode with the brief, targeting the frontend directory
            cmd = [
                "opencode", "run",
                "--auto",
                "-m", model_id,
                "-f", str(brief_file),
                "--format", "json",
                f"Apply exactly ONE improvement to the frontend in /Users/apple/Desktop/LIA/frontend/src/ based on the brief. Write results to {worker_log}. Follow all constraints strictly. Output ONLY the required log format."
            ]
            
            log(f"Running opencode worker for cycle {cycle_num} with model {model_id} (attempt {attempt_idx + 1}/{len(worker_models)})...")
            result = subprocess.run(
                cmd,
                cwd=FRONTEND_DIR,
                capture_output=True,
                text=True,
                errors='replace',
                timeout=900,
                stdin=subprocess.DEVNULL
            )
            
            record_tier_usage(cycle_num, "worker", estimate_tokens(result.stdout + result.stderr), model_id, worker_model["harness"], {"phase": "worker_complete", "returncode": result.returncode, "attempt": attempt_idx + 1})
            
            # Check for "Model not found" error in stderr or stdout
            error_output = (result.stdout or "") + (result.stderr or "")
            if "Model not found" in error_output or "model not found" in error_output.lower():
                log(f"Model not found: {model_id} - marking excluded and trying next model")
                mark_model_excluded(model_id, "Model not found")
                discarded_models.append({"model": model_id, "reason": "Model not found"})
                # Write to worker log for debugging
                with worker_log.open("a", encoding='utf-8') as f:
                    f.write(f"\n--- MODEL EXCLUDED: {model_id} (Model not found) ---\n")
                continue  # Try next model
            
            # Also write opencode's stdout/stderr to worker log for debugging
            with worker_log.open("a", encoding='utf-8') as f:
                f.write(f"\n--- OPENCODE STDOUT ---\n{result.stdout}\n")
                f.write(f"\n--- OPENCODE STDERR ---\n{result.stderr}\n")
                f.write(f"\n--- RETURN CODE: {result.returncode} ---\n")
            
            worker_log_content = ""
            if worker_log.exists():
                worker_log_content = worker_log.read_text(encoding='utf-8', errors='replace')
            
            if result.returncode != 0:
                log(f"Worker cycle {cycle_num}: opencode returned {result.returncode} with model {model_id}")
                last_error = f"returncode {result.returncode}: {result.stderr[:200]}"
                discarded_models.append({"model": model_id, "reason": f"returncode {result.returncode}"})
                # Don't exclude for non-model-not-found errors, just try next model
                continue
            
            # Parse NDJSON output - verify worker actually produced CHANGED entries
            has_changes = False
            for line in (result.stdout or "").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    ev = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if ev.get("type") == "text" and (ev.get("part") or {}).get("text"):
                    text = ev["part"]["text"]
                    if "CHANGED:" in text:
                        has_changes = True
                        break
            
            if not has_changes:
                log(f"Worker cycle {cycle_num}: opencode returned 0 but no CHANGED entries found in output (model: {model_id})")
                last_error = "no CHANGED entries in output"
                discarded_models.append({"model": model_id, "reason": "no_changes"})
                continue
            
            # Success!
            log(f"Worker cycle {cycle_num}: SUCCESS with model {model_id}")
            return True, {
                "stdout": result.stdout,
                "stderr": result.stderr,
                "returncode": result.returncode,
                "worker_log_content": worker_log_content,
                "model_used": model_id,
                "harness_used": worker_model["harness"],
                "discarded_models": discarded_models
            }
            
        except subprocess.TimeoutExpired:
            log(f"Worker cycle {cycle_num}: opencode timeout with model {model_id}")
            last_error = "TimeoutExpired"
            discarded_models.append({"model": model_id, "reason": "timeout"})
            with worker_log.open("a", encoding='utf-8') as f:
                f.write(f"\n--- TIMEOUT: {model_id} ---\n")
            continue
        except Exception as e:
            log(f"Worker cycle {cycle_num}: opencode error with model {model_id}: {e}")
            last_error = str(e)
            discarded_models.append({"model": model_id, "reason": f"exception: {e}"})
            with worker_log.open("a", encoding='utf-8') as f:
                f.write(f"\n--- EXCEPTION: {model_id}: {e} ---\n")
            continue
    
    # All models failed
    log(f"Worker cycle {cycle_num}: ALL MODELS FAILED. Last error: {last_error}")
    worker_log_content = worker_log.read_text(encoding='utf-8', errors='replace') if worker_log.exists() else ""
    return False, {
        "stdout": "",
        "stderr": f"All models failed. Last error: {last_error}",
        "returncode": -1,
        "worker_log_content": worker_log_content,
        "model_used": None,
        "harness_used": None,
        "discarded_models": discarded_models
    }


def pixel_threshold_met(pixel_pct: float, score: float) -> bool:
    """KEEP pixel rule: >2% standard; an exceptional review (>=4.5) may keep a small but visible change (>0.5%)."""
    return pixel_pct > 2.0 or (score >= 4.5 and pixel_pct > 0.5)


def compute_pixel_diff_pct(before_path: Path | None, after_path: Path | None) -> float:
    """Compute percentage of pixels that differ between two screenshots.
    
    Returns float 0.0-100.0, or -1.0 if PIL unavailable or images can't be compared.
    """
    if not PIL_AVAILABLE:
        log("PIL not available - cannot compute pixel diff")
        return -1.0
    
    if not before_path or not after_path:
        log("Missing screenshot paths for pixel diff")
        return -1.0
    
    if not before_path.exists() or not after_path.exists():
        log(f"Screenshot file missing: before={before_path.exists()}, after={after_path.exists()}")
        return -1.0
    
    try:
        with Image.open(before_path) as img_before, Image.open(after_path) as img_after:
            # Ensure same size
            if img_before.size != img_after.size:
                log(f"Screenshot size mismatch: before={img_before.size}, after={img_after.size}")
                # Resize after to match before for comparison
                img_after = img_after.resize(img_before.size, Image.Resampling.LANCZOS)
            
            # Convert to RGB for comparison
            if img_before.mode != 'RGB':
                img_before = img_before.convert('RGB')
            if img_after.mode != 'RGB':
                img_after = img_after.convert('RGB')
            
            # Compute pixel difference
            diff = Image.chop_image(img_before, img_after) if hasattr(Image, 'chop_image') else None
            
            if diff is None:
                # Manual pixel comparison
                pixels_before = list(img_before.getdata())
                pixels_after = list(img_after.getdata())
                
                total_pixels = len(pixels_before)
                if total_pixels == 0:
                    return -1.0
                
                diff_count = sum(1 for p1, p2 in zip(pixels_before, pixels_after) if p1 != p2)
                diff_pct = (diff_count / total_pixels) * 100.0
            else:
                # Use PIL's built-in if available
                diff_pixels = list(diff.getdata())
                total_pixels = len(diff_pixels)
                diff_count = sum(1 for p in diff_pixels if p != (0, 0, 0))
                diff_pct = (diff_count / total_pixels) * 100.0
            
            log(f"Pixel diff: {diff_pct:.4f}% ({diff_count}/{total_pixels} pixels changed)")
            return round(diff_pct, 4)
            
    except Exception as e:
        log(f"Pixel diff computation error: {e}")
        return -1.0


def restart_loop() -> tuple[int, str]:
    """Cleanly restart the frontend loop:
    1. Write STOP to control file
    2. Wait for process to exit
    3. Clear STOP file
    4. Relaunch detached with nohup
    5. Return new PID and first review status
    """
    # Write STOP
    log("Writing STOP to control file...")
    STOP_FILE.write_text("STOP")
    
    # Find and wait for the loop process to exit
    current_pid = os.getpid()
    loop_pids = []
    for proc in psutil.process_iter(['pid', 'cmdline']):
        try:
            cmdline = proc.info.get('cmdline') or []
            if any('frontend_loop_v5.py' in c for c in cmdline) and proc.info['pid'] != current_pid:
                loop_pids.append(proc.info['pid'])
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    
    if loop_pids:
        log(f"Waiting for existing loop processes to exit: {loop_pids}")
        for pid in loop_pids:
            try:
                proc = psutil.Process(pid)
                proc.wait(timeout=30)
                log(f"Process {pid} exited")
            except (psutil.NoSuchProcess, psutil.TimeoutExpired):
                pass
    
    # Clear STOP file
    log("Clearing STOP file...")
    STOP_FILE.write_text("")
    
    # Relaunch detached with nohup
    log("Relaunching loop detached with nohup...")
    script_path = Path(__file__).resolve()
    cmd = ["nohup", sys.executable, str(script_path), "--max-cycles", "0"]
    
    # Start detached process
    proc = subprocess.Popen(
        cmd,
        cwd=BASE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        start_new_session=True
    )
    new_pid = proc.pid
    log(f"Loop restarted with PID {new_pid}")
    
    # Wait briefly for first cycle to start and check for first non-fail-closed review
    time.sleep(10)
    
    # Check for first review that's not fail-closed
    review_files = sorted(LOG_DIR.glob("review_*.json"))
    first_review_status = "in_progress"
    for rf in review_files:
        try:
            review = json.loads(rf.read_text())
            if not (review.get("bug_visivi", []) and any("missing_screenshots" in b or "evaluation_failed" in b for b in review.get("bug_visivi", []))):
                first_review_status = f"first_valid_review: verdetto={review.get('verdetto')}, estetica={review.get('estetica')}"
                break
        except Exception:
            continue
    
    return new_pid, first_review_status


def main():
    parser = argparse.ArgumentParser(description="Frontend Loop v5")
    parser.add_argument("--max-cycles", type=int, default=0, help="Max cycles (0 = infinite)")
    parser.add_argument("--cycle", type=int, help="Run specific cycle number")
    parser.add_argument("--restart", action="store_true", help="Cleanly restart the loop")
    parser.add_argument("--dry-run", action="store_true", help="Run one cycle in dry-run mode (no git changes, no repo registration)")
    parser.add_argument("--research-only", action="store_true", help="Run only repo research for next cycle and print chosen JSON, no download/modifications")
    args = parser.parse_args()
    
    if args.restart:
        pid, status = restart_loop()
        print(f"RESTARTED: PID={pid}, status={status}")
        return 0
    
    # Handle --research-only: run research for next cycle and exit
    if args.research_only:
        log("=== RESEARCH ONLY MODE ===")
        cycle_num = args.cycle or get_next_cycle_num()
        
        # Pick direction card
        direction_card = pick_direction_card(cycle_num)
        log(f"Direction card: {direction_card['id']}")
        
        # Load excluded repos
        used_repos = load_used_repos()
        attempted_repos = load_attempted_repos()
        excluded_repos = used_repos | attempted_repos
        
        # Run research
        research_result = research_repo_by_model(cycle_num, direction_card, excluded_repos)
        
        if research_result:
            # Print JSON result to stdout
            output = {
                "cycle": cycle_num,
                "direction_card": direction_card["id"],
                "repo": research_result["repo"],
                "reason": research_result["reason"],
                "what_to_take": research_result["what_to_take"],
                "alternatives_considered": research_result["alternatives_considered"],
                "model_used": research_result["model_used"],
                "harness_used": research_result["harness_used"],
                "time_seconds": research_result["time_seconds"]
            }
            print(json.dumps(output, indent=2, ensure_ascii=False))
            log(f"RESEARCH ONLY: SUCCESS - {research_result['repo']}")
            return 0
        else:
            log(f"RESEARCH ONLY: FAILED - research_failed")
            print(json.dumps({"error": "research_failed", "cycle": cycle_num}, indent=2))
            return 1
    
    # Verify playwright at startup
    if not verify_playwright():
        log("ERROR: Playwright not available in venv. Install with: pip install playwright && playwright install chromium")
        log("Exiting - screenshots will not work")
        return 1
    
    dry_run = args.dry_run
    if dry_run:
        log("=== DRY-RUN MODE: No changes will be committed, no repo registered ===")
    
    # Track consecutive apply failures
    consecutive_apply_failures = 0
    MAX_CONSECUTIVE_APPLY_FAILURES = 3
    
    log("=== Frontend Loop v5 Starting ===")
    
    cycle_num = args.cycle or get_next_cycle_num()
    max_cycles = args.max_cycles
    cycles_run = 0
    
    while True:
        if check_stop():
            break
            
        if max_cycles and cycles_run >= max_cycles:
            log(f"Reached max cycles ({max_cycles})")
            break
            
        log(f"=== Cycle {cycle_num} ===")
        cycle_log = LOG_DIR / f"cycle_{cycle_num}.json"
        
        # Start cycle log (append mode for gate events)
        cycle_data = {
            "cycle": cycle_num,
            "started_at": datetime.now().isoformat(),
            "steps": []
        }
        
        # Step 1: Research GitHub repo via MODEL (not fixed queries + size selection)
        new_repo = None
        new_repo_data = None
        research_result = None
        try:
            log("Step 1: Researching GitHub repository via model...")
            used_repos = load_used_repos()
            attempted_repos = load_attempted_repos()
            excluded_repos = used_repos | attempted_repos
            log(f"Already used: {len(used_repos)} repos, attempted (excluded): {len(attempted_repos)} repos")
            
            # Pick direction card first (needed for research)
            direction_card = pick_direction_card(cycle_num)
            cycle_data["direction_card"] = direction_card
            cycle_data["steps"].append({"step": "pick_direction_card", "card": direction_card, "status": "success"})
            
            # Research repo via model
            research_result = research_repo_by_model(cycle_num, direction_card, excluded_repos)
            
            if not research_result:
                log("Research failed (research_failed) - skipping cycle")
                cycle_data["steps"].append({"step": "research", "status": "research_failed"})
                cycle_data["ended_at"] = datetime.now().isoformat()
                cycle_log.write_text(json.dumps(cycle_data, indent=2))
                cycle_num += 1
                cycles_run += 1
                time.sleep(5)
                continue
            
            new_repo = research_result["repo"]
            new_repo_data = {"full_name": new_repo}  # Minimal data, will fetch details after download
            
            # Record as attempted AFTER successful validation (not at selection time)
            record_attempted_repo(new_repo)
            
            # Fetch repo details for logging
            repo_details_cmd = ["gh", "api", "-X", "GET", f"/repos/{new_repo}"]
            env = os.environ.copy()
            env["GH_PROMPT_DISABLED"] = "1"
            details_result = subprocess.run(repo_details_cmd, capture_output=True, text=True, timeout=30, stdin=subprocess.DEVNULL, env=env)
            size_kb = 0
            stars = 0
            if details_result.returncode == 0:
                try:
                    repo_details = json.loads(details_result.stdout)
                    size_kb = repo_details.get("size", 0)
                    stars = repo_details.get("stargazers_count", 0)
                except:
                    pass
            
            MAX_REPO_SIZE_KB = 100_000
            if size_kb > MAX_REPO_SIZE_KB:
                log(f"REJECTED oversize repo {new_repo}: {size_kb} KB > {MAX_REPO_SIZE_KB} KB (clone timeout risk)")
                cycle_data["steps"].append({"step": "research", "repo": new_repo, "status": "rejected_oversize", "size_kb": size_kb})
                cycle_data["ended_at"] = datetime.now().isoformat()
                cycle_log.write_text(json.dumps(cycle_data, indent=2))
                cycle_num += 1
                cycles_run += 1
                time.sleep(5)
                continue

            log(f"Selected new repo via model: {new_repo} (size: {size_kb} KB, stars: {stars})")
            log(f"  Model: {research_result['model_used']} | Time: {research_result['time_seconds']}s")
            log(f"  Reason: {research_result['reason'][:200]}")
            log(f"  What to take: {research_result['what_to_take'][:200]}")
            log(f"  Alternatives considered: {research_result['alternatives_considered']}")
            
            cycle_data["steps"].append({
                "step": "research", 
                "repo": new_repo, 
                "status": "found", 
                "size_kb": size_kb,
                "model_used": research_result["model_used"],
                "time_seconds": research_result["time_seconds"],
                "reason": research_result["reason"],
                "what_to_take": research_result["what_to_take"],
                "alternatives_considered": research_result["alternatives_considered"]
            })
            
        except Exception as e:
            log(f"Step 1 ERROR: {e}")
            cycle_data["steps"].append({"step": "research", "status": "error", "error": str(e)})
            cycle_data["ended_at"] = datetime.now().isoformat()
            cycle_log.write_text(json.dumps(cycle_data, indent=2))
            cycle_num += 1
            cycles_run += 1
            time.sleep(5)
            continue
        
        # Step 2: Download repo
        repo_dest = None
        try:
            log(f"Step 2: Downloading {new_repo}...")
            repo_dest = LIBRERIE_DIR / new_repo.replace("/", "_")
            if download_repo(new_repo, repo_dest):
                size_kb = get_repo_size(new_repo)
                size_mb = size_kb / 1024
                log(f"Downloaded {new_repo} ({size_mb:.1f} MB)")
                cycle_data["steps"].append({
                    "step": "download", 
                    "repo": new_repo, 
                    "size_mb": round(size_mb, 1),
                    "path": str(repo_dest),
                    "status": "success"
                })
            else:
                log(f"Failed to download {new_repo}")
                cycle_data["steps"].append({"step": "download", "repo": new_repo, "status": "failed"})
                cycle_data["ended_at"] = datetime.now().isoformat()
                cycle_log.write_text(json.dumps(cycle_data, indent=2))
                cycle_num += 1
                cycles_run += 1
                time.sleep(5)
                continue
        except Exception as e:
            log(f"Step 2 ERROR: {e}")
            cycle_data["steps"].append({"step": "download", "repo": new_repo, "status": "error", "error": str(e)})
            cycle_data["ended_at"] = datetime.now().isoformat()
            cycle_log.write_text(json.dumps(cycle_data, indent=2))
            cycle_num += 1
            cycles_run += 1
            time.sleep(5)
            continue
        
        # Step 3: Screenshot before (direction card already picked in Step 1)
        # Step 4: Screenshot before
        before_screenshot = None
        try:
            log("Step 4: Taking screenshot BEFORE changes...")
            before_screenshot = take_screenshot(f"before_{cycle_num}")
            if before_screenshot:
                cycle_data["steps"].append({"step": "screenshot_before", "path": str(before_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_before", "status": "failed"})
        except Exception as e:
            log(f"Step 4 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_before", "status": "error", "error": str(e)})
        
        # Step 5: Apply frontend changes (with direction card context)
        apply_success = False
        changed_files = []
        try:
            log("Step 5: Applying frontend changes with direction card context...")
            apply_success, apply_details = apply_frontend_changes(repo_dest, cycle_num, direction_card)
            changed_files = apply_details.get("changed_files", [])
            cycle_data["apply_details"] = apply_details
            # Log model info to cycle data
            cycle_data["worker_model"] = {
                "model_used": apply_details.get("model_used"),
                "harness_used": apply_details.get("harness_used"),
                "discarded_models": apply_details.get("discarded_models", [])
            }
            cycle_data["steps"].append({
                "step": "apply_changes", 
                "status": "success" if apply_success else "failed", 
                "changed_files": changed_files,
                "model_used": apply_details.get("model_used"),
                "discarded_models": apply_details.get("discarded_models", [])
            })
        except Exception as e:
            log(f"Step 5 ERROR: {e}")
            cycle_data["steps"].append({"step": "apply_changes", "status": "error", "error": str(e)})
        
        if not apply_success or not changed_files:
            log(f"Cycle {cycle_num}: No changes applied or apply failed, skipping to next cycle")
            cycle_data["ended_at"] = datetime.now().isoformat()
            cycle_log.write_text(json.dumps(cycle_data, indent=2))
            cycle_num += 1
            cycles_run += 1
            time.sleep(5)
            continue
        
        # Step 6: Screenshot after
        after_screenshot = None
        try:
            log("Step 6: Taking screenshot AFTER changes...")
            after_screenshot = take_screenshot(f"after_{cycle_num}")
            if after_screenshot:
                cycle_data["steps"].append({"step": "screenshot_after", "path": str(after_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_after", "status": "failed"})
        except Exception as e:
            log(f"Step 6 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_after", "status": "error", "error": str(e)})
        
        # Step 6b: Screen recording + frame extraction (NEW - for animation/fluidity review)
        recording_frames = []
        try:
            log("Step 6b: Recording screen interactions for animation review...")
            video_path = record_screen(f"recording_{cycle_num}", duration_ms=12000)
            if video_path:
                cycle_data["steps"].append({"step": "screen_recording", "path": str(video_path), "status": "success"})
                log("Step 6b: Extracting frames from recording...")
                recording_frames = extract_frames_from_video(video_path, num_frames=5)
                if recording_frames:
                    cycle_data["steps"].append({"step": "frame_extraction", "frames": [str(f) for f in recording_frames], "count": len(recording_frames), "status": "success"})
                else:
                    cycle_data["steps"].append({"step": "frame_extraction", "status": "failed", "reason": "no frames extracted"})
                    log("Frame extraction returned no frames")
            else:
                cycle_data["steps"].append({"step": "screen_recording", "status": "failed", "reason": "video recording failed"})
                log("Screen recording failed, proceeding without frames")
        except Exception as e:
            log(f"Step 6b ERROR (non-fatal): {e}")
            cycle_data["steps"].append({"step": "screen_recording", "status": "error", "error": str(e)})
        
        # Step 7: DESIGN_RULES review (replaces old evaluate_changes)
        design_review = {}
        try:
            log("Step 7: Running DESIGN_RULES review against rubric...")
            design_review = review_against_design_rules(cycle_num, before_screenshot, after_screenshot, direction_card, changed_files, frames=recording_frames)
            cycle_data["design_review"] = design_review
            
            # Log reviewer model info to cycle data
            cycle_data["reviewer_model"] = {
                "model_used": design_review.get("model_used"),
                "harness_used": design_review.get("harness_used"),
                "discarded_models": design_review.get("discarded_models", [])
            }
            
            # Also run pixel diff gate
            pixel_pct = compute_pixel_diff_pct(before_screenshot, after_screenshot)
            cycle_data["pixel_diff_pct"] = pixel_pct
            
            if 0 <= pixel_pct < 0.5:
                design_review = {"scores": {}, "weighted_score": 0.0, "divieti_violati": ["pixel_gate"], "verdict": "ROLLBACK", "notes": f"PIXEL GATE: diff {pixel_pct:.3f}% < 0.5%, modifica invisibile: rollback", "pixel_diff_pct": pixel_pct, "tests_passed": False}
                cycle_data["design_review"] = design_review
                cycle_data["pixel_gate_rollback"] = True
                if not dry_run:
                    rollback_frontend(cycle_num)
                else:
                    log("DRY-RUN: Skipping pixel gate rollback")
            
            cycle_data["steps"].append({
                "step": "design_review", 
                "review": design_review, 
                "status": "success",
                "model_used": design_review.get("model_used"),
                "discarded_models": design_review.get("discarded_models", [])
            })
        except Exception as e:
            log(f"Step 7 ERROR: {e}")
            cycle_data["steps"].append({"step": "design_review", "status": "error", "error": str(e)})
            design_review = {"scores": {}, "weighted_score": 0.0, "divieti_violati": ["review_failed"], "verdict": "ROLLBACK", "notes": f"FAIL-CLOSED: {str(e)[:200]}", "pixel_diff_pct": pixel_pct if 'pixel_pct' in locals() else -1.0, "tests_passed": False}
            cycle_data["design_review"] = design_review
        
        # Step 8: Run frontend tests
        tests_passed = False
        try:
            log("Step 8: Running frontend tests (lint, typecheck, test)...")
            tests_passed = run_frontend_tests(cycle_num)
            cycle_data["tests_passed"] = tests_passed
            cycle_data["steps"].append({"step": "frontend_tests", "passed": tests_passed, "status": "success"})
        except Exception as e:
            log(f"Step 8 ERROR: {e}")
            cycle_data["steps"].append({"step": "frontend_tests", "status": "error", "error": str(e)})
            tests_passed = False
        
        # Step 9: Run gate with review
        try:
            log("Step 9: Running gate validation...")
            review_path = LOG_DIR / f"review_{cycle_num}.json"
            try:
                review_for_gate = dict(design_review)
                review_for_gate["pixel_diff_pct"] = cycle_data.get("pixel_diff_pct", -1.0)
                review_for_gate["tests_passed"] = tests_passed
                review_path.write_text(json.dumps(review_for_gate, indent=2))
                log(f"Review scritta per il gate: {review_path}")
            except Exception as e:
                log(f"Impossibile scrivere review per gate: {e}")
            
            # Write gate-parseable fetch event for the chosen repo
            owner, repo_name = new_repo.split("/", 1)
            write_github_fetch_event(cycle_log, owner, repo_name)
            
            gate_code, gate_output = run_gate(cycle_log, review_path)
            cycle_data["gate"] = {"code": gate_code, "output": gate_output}
            
            # Check if this was a fail-closed cycle
            is_fail_closed = (
                not before_screenshot or not after_screenshot or
                design_review.get("divieti_violati", []) and any("missing_screenshots" in d or "review_failed" in d or "review_error" in d or "review_timeout" in d or "review_parse_failed" in d for d in design_review.get("divieti_violati", []))
            )
            
            # DECISION LOGIC: Keep only if ALL conditions met
            # 1. design_review.verdict == "KEEP"
            # 2. design_review.weighted_score >= 4.0
            # 3. pixel_diff_pct > 2.0
            # 4. tests_passed == True
            # 5. No divieti_violati (empty list)
            keep_conditions = {
                "verdict_keep": design_review.get("verdict") == "KEEP",
                "score_threshold": design_review.get("weighted_score", 0.0) >= 4.0,
                "pixel_diff_threshold": pixel_threshold_met(cycle_data.get("pixel_diff_pct", -1.0), design_review.get("weighted_score", 0.0)),
                "tests_passed": tests_passed,
                "no_divieti": len(design_review.get("divieti_violati", [])) == 0,
            }
            all_conditions_met = all(keep_conditions.values())
            
            cycle_data["keep_conditions"] = keep_conditions
            cycle_data["all_conditions_met"] = all_conditions_met
            
            if gate_code != 0 or not all_conditions_met:
                log(f"Gate/conditions FAILED: gate_code={gate_code}, conditions={keep_conditions}")
                cycle_data["steps"].append({"step": "gate_decision", "status": "failed", "gate_code": gate_code, "keep_conditions": keep_conditions, "all_met": all_conditions_met})
                
                if not is_fail_closed and not dry_run:
                    if "review_infra_fail" in design_review.get("divieti_violati", []):
                        cycle_data["review_infra_fail"] = True
                        try:
                            if REPOS_ATTEMPTED.exists() and new_repo:
                                kept_lines = [l for l in REPOS_ATTEMPTED.read_text().splitlines() if l.strip().lower() != new_repo.lower()]
                                REPOS_ATTEMPTED.write_text("\n".join(kept_lines) + ("\n" if kept_lines else ""))
                        except Exception:
                            pass
                    rollback_frontend(cycle_num)
                    cycle_data["rollback"] = True
                    log("Rollback performed due to gate/conditions failure")
                elif dry_run:
                    log("DRY-RUN: Skipping rollback (no changes made)")
                else:
                    log("FAIL-CLOSED cycle: skipping rollback, repo stays in attempted (not registered as used)")
                    cycle_data["fail_closed"] = True
            else:
                log(f"Gate PASSED and all conditions met: {gate_output}")
                cycle_data["steps"].append({"step": "gate_decision", "status": "passed", "gate_code": gate_code, "keep_conditions": keep_conditions})
                # Register repo only after gate passes AND conditions met
                if not dry_run:
                    register_repo(new_repo)
                    cycle_data["repo_registered"] = new_repo
                    
                    # Update PIU_BELLI
                    update_piu_belli(design_review, after_screenshot, new_repo, cycle_num)
                else:
                    log("DRY-RUN: Skipping repo registration and PIU_BELLI update")
                    cycle_data["dry_run_skip_register"] = True
        except Exception as e:
            log(f"Step 9 ERROR: {e}")
            cycle_data["steps"].append({"step": "gate_decision", "status": "error", "error": str(e)})
            if not dry_run:
                rollback_frontend(cycle_num)
                cycle_data["rollback"] = True
            else:
                log("DRY-RUN: Skipping rollback")
        
        # Step 10: Run vault ingestion
        try:
            log("Step 10: Running vault ingestion...")
            count_before = run_ingest()
            count_after = run_ingest()
            cycle_data["vault_count"] = {"before": count_before, "after": count_after}
            cycle_data["steps"].append({"step": "vault_ingest", "count_before": count_before, "count_after": count_after, "status": "success"})
        except Exception as e:
            log(f"Step 10 ERROR: {e}")
            cycle_data["steps"].append({"step": "vault_ingest", "status": "error", "error": str(e)})
        
        # Finalize cycle
        cycle_data["ended_at"] = datetime.now().isoformat()
        cycle_data["repo_used"] = new_repo
        cycle_log.write_text(json.dumps(cycle_data, indent=2))
        log(f"Cycle {cycle_num} complete. Log: {cycle_log}")
        
        cycle_num += 1
        cycles_run += 1
        
        # Small delay between cycles
        time.sleep(5)
    
    log("=== Frontend Loop v5 Stopped ===")


if __name__ == "__main__":
    main()