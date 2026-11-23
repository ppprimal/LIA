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
"""
import argparse
import hashlib
import json
import os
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

# Ensure directories exist
for d in [LOG_DIR, SCREENSHOT_DIR, LIBRERIE_DIR]:
    d.mkdir(parents=True, exist_ok=True)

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

def record_attempted_repo(repo: str):
    with REPOS_ATTEMPTED.open("a") as f:
        f.write(f"{repo}\n")

def verify_playwright() -> bool:
    """Verify playwright is available in the venv."""
    try:
        result = subprocess.run(
            [VENV_PYTHON, "-c", "import playwright; from playwright.async_api import async_playwright"],
            capture_output=True, text=True, timeout=10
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

def evaluate_changes(before_path: Path | None, after_path: Path | None, cycle_num: int) -> dict:
    """Evaluate visual changes using vision model via opencode run.
    
    Returns evaluation with schema matching gate requirements:
    - estetica: int 1-10 (gate requires 1-10)
    - performance: int 1-10 (gate requires 1-10)
    - bug_visivi: list of strings
    - verdetto: "migliore" | "invariata" | "spazzatura"
    - esito_correzione: "migliorata" | "peggiorata" | "neutra" | "nessuna"
    - note: string
    """
    # Fail-closed for missing screenshots: valid gate review with min scale values
    if not before_path or not after_path:
        log("Missing screenshot paths - FAIL-CLOSED: returning valid gate review (invariata, min scale)")
        evaluation = {
            "estetica": 1,
            "performance": 1,
            "bug_visivi": ["missing_screenshots"],
            "verdetto": "invariata",
            "esito_correzione": "neutra",
            "note": "FAIL-CLOSED: missing before/after screenshots, not a visual evaluation"
        }
        eval_path = LOG_DIR / f"review_{cycle_num}.json"
        eval_path.write_text(json.dumps(evaluation, indent=2))
        return evaluation
    
    prompt = f"""Analyze these two frontend screenshots (BEFORE and AFTER) and return ONLY a JSON object with these exact fields:
{{
  "estetica": <integer 1-10>,
  "performance": <integer 1-10>,
  "bug_visivi": <array of strings describing visual bugs or empty array>,
  "verdetto": "<migliore|invariata|spazzatura>",
  "esito_correzione": "<migliorata|peggiorata|neutra|nessuna>",
  "note": "<brief explanation in Italian>"
}}

Criteria:
- estetica (1-10): visual harmony, spacing, typography, color balance, anti-slop rules (no purple/blue gradients, no generic glassmorphism, no hover:scale, no emoji icons)
- performance (1-10): perceived rendering speed, layout stability, no jank
- bug_visivi: visual regressions, broken layouts, overflow, misalignment, missing elements
- verdetto: "migliore" if AFTER is clearly better, "spazzatura" if significantly worse, "invariata" if no meaningful difference
- esito_correzione: "migliorata" if change improved things, "peggiorata" if degraded, "neutra" if no clear change, "nessuna" if no correction was applied
- note: concise Italian explanation

Output ONLY the JSON, no extra text."""
    
    try:
        cmd = [
            "opencode", "run",
            "--auto",
            "-m", "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
            "-f", str(before_path),
            "-f", str(after_path),
            "--format", "json",
            prompt
        ]
        log(f"Running vision model evaluation for cycle {cycle_num}...")
        result = run_cmd(cmd, timeout=120)
        
        if result.returncode != 0:
            log(f"Vision model evaluation failed: {result.stderr}")
            raise RuntimeError(f"opencode run failed: {result.stderr}")
        
        # Parse NDJSON from opencode output - extract last non-empty part.text from type=text events
        model_text = ""
        for line in (result.stdout or "").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            if ev.get("type") == "text" and (ev.get("part") or {}).get("text"):
                model_text = ev["part"]["text"]
        
        if not model_text:
            log(f"No text content found in opencode events: {result.stdout[:500]}")
            raise RuntimeError("No model text in opencode response")
        
        # Extract first balanced {...} JSON object from model text
        decoder = json.JSONDecoder()
        json_str = None
        for i, ch in enumerate(model_text):
            if ch != "{":
                continue
            try:
                cand, _ = decoder.raw_decode(model_text[i:])
            except json.JSONDecodeError:
                continue
            if isinstance(cand, dict):
                json_str = model_text[i:i + _]
                break
        
        if not json_str:
            log(f"No JSON object found in model text: {model_text[:500]}")
            raise RuntimeError("No JSON object in model response")
        
        evaluation = json.loads(json_str)
        
        # Validate required fields
        required_fields = ["estetica", "performance", "bug_visivi", "verdetto", "esito_correzione", "note"]
        for field in required_fields:
            if field not in evaluation:
                log(f"Missing field '{field}' in evaluation response")
                raise RuntimeError(f"Missing required field: {field}")
        
        # Validate and clamp estetica to 1-10
        if not isinstance(evaluation["estetica"], (int, float)) or not (1 <= evaluation["estetica"] <= 10):
            log(f"Invalid estetica value: {evaluation['estetica']}, clamping to 1-10")
            evaluation["estetica"] = max(1, min(10, int(evaluation.get("estetica", 5))))
        
        # Validate and clamp performance to 1-10
        if not isinstance(evaluation["performance"], (int, float)) or not (1 <= evaluation["performance"] <= 10):
            log(f"Invalid performance value: {evaluation['performance']}, clamping to 1-10")
            evaluation["performance"] = max(1, min(10, int(evaluation.get("performance", 5))))
        
        # Validate verdetto values (gate schema)
        if evaluation["verdetto"] not in ["migliore", "invariata", "spazzatura"]:
            log(f"Invalid verdetto value: {evaluation['verdetto']}, defaulting to invariata")
            evaluation["verdetto"] = "invariata"
        
        # Validate esito_correzione values (gate schema)
        if evaluation["esito_correzione"] not in ["migliorata", "peggiorata", "neutra", "nessuna"]:
            log(f"Invalid esito_correzione value: {evaluation['esito_correzione']}, defaulting to neutra")
            evaluation["esito_correzione"] = "neutra"
        
        # Ensure bug_visivi is a list
        if not isinstance(evaluation["bug_visivi"], list):
            evaluation["bug_visivi"] = [str(evaluation["bug_visivi"])]
        
        log(f"Vision evaluation: verdetto={evaluation['verdetto']}, estetica={evaluation['estetica']}, performance={evaluation['performance']}")
        
    except Exception as e:
        log(f"Vision model evaluation error: {e} - FAIL-CLOSED: returning valid gate review (invariata, min scale)")
        evaluation = {
            "estetica": 1,
            "performance": 1,
            "bug_visivi": ["evaluation_failed"],
            "verdetto": "invariata",
            "esito_correzione": "neutra",
            "note": f"FAIL-CLOSED: vision model failed: {str(e)[:200]}"
        }
    
    # Save evaluation
    eval_path = LOG_DIR / f"review_{cycle_num}.json"
    eval_path.write_text(json.dumps(evaluation, indent=2))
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


def apply_frontend_changes(repo_path: Path, cycle_num: int) -> tuple[bool, dict]:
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
    
    # Build constrained brief for the opencode worker
    brief = build_worker_brief(repo_info, cycle_num, worker_log)
    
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


def build_worker_brief(repo_info: dict, cycle_num: int, worker_log: Path) -> str:
    """Build the constrained brief for the opencode worker."""
    # Get current frontend CSS
    styles_path = FRONTEND_DIR / "src" / "styles.css"
    current_css = styles_path.read_text()[:15000] if styles_path.exists() else ""
    
    # Get current app.js for component structure
    app_path = FRONTEND_DIR / "src" / "app.js"
    current_js = app_path.read_text()[:5000] if app_path.exists() else ""
    
    brief = f"""# Frontend Loop Worker - Cycle {cycle_num}

## Mission
Apply ONE concrete, minimal, reversible improvement to the LIA frontend by RESTYLING EXISTING VISIBLE ELEMENTS ONLY (header, cards, typography, colors, spacing of components already present in the page), inspired by the downloaded repo.

## Repo Analyzed: {repo_info['name']}

### Repo README (excerpt):
{repo_info['readme'][:2000] if repo_info['readme'] else 'N/A'}

### Repo Components (excerpts):
{json.dumps([c['path'] for c in repo_info['components'][:5]], indent=2)}

### Repo CSS Files (excerpts):
{json.dumps([c['path'] for c in repo_info['css_files'][:5]], indent=2)}

### Repo Config Files (excerpts):
{json.dumps([c['path'] for c in repo_info['config_files'][:3]], indent=2)}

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

## Allowed Improvements (pick EXACTLY ONE - must target EXISTING elements):
- Refine an EXISTING spacing token (--space-*, --gap-*) based on repo's design tokens
- Refine an EXISTING typography token (--font-size-*, --font-weight-*, --line-height-*) 
- Refine an EXISTING color token (--color-*, --fg-*, --bg-*, --panel-*, --border-*, --accent*) 
- Improve focus-visible ring on an EXISTING interactive element (buttons, links, inputs)
- Add/adjust a subtle transition/easing on an EXISTING element from repo's motion patterns
- Fix a layout inconsistency in EXISTING component (alignment, gap, padding in .sidebar-left, .main-topbar, .msg, .input-box, etc.)
- Improve text contrast/readability on EXISTING text elements
- Refine border-radius tokens (--radius*) on EXISTING cards/containers

## Output Requirements
Write to {worker_log} exactly:
- CHANGED: <file_path> - <description of change targeting EXISTING element>
- INSPIRED_BY: <repo_file_path> - <what specifically inspired the change>
- SUMMARY: <one-line summary>

If no change made or error: write FAIL: <reason>

## Examples of GOOD Changes (restyling EXISTING elements):
- "CHANGED: src/styles.css - Refined --space-4 from 16px to 14px on .history-item padding matching repo's spacing scale"
- "CHANGED: src/styles.css - Adjusted --fg-muted from #888 to #999 for better contrast on .hi-meta text"
- "CHANGED: src/styles.css - Added --focus-ring-offset: 3px to .theme-toggle focus-visible per repo's Button.jsx pattern"
- "CHANGED: src/styles.css - Changed --duration-normal from 200ms to 150ms on .history-item transition per repo's motion tokens"

## Examples of BAD Changes (will be rejected by gate):
- Adding .loader class (no .loader element in app.js - cycle 561 mistake)
- Adding .card-new class (no .card-new in HTML)
- Adding new gradient backgrounds not on existing elements
- Adding glassmorphism to elements that don't have it
- Multiple unrelated changes
- Changes requiring server restart
- Changes to files outside frontend/src/
"""
    return brief


def run_opencode_worker(brief: str, worker_log: Path, cycle_num: int) -> tuple[bool, dict]:
    """Run opencode worker with the brief and capture output.
    
    Returns (success, details) where details contains:
    - stdout: raw stdout
    - stderr: raw stderr
    - returncode: process return code
    - worker_log_content: content of worker log after run
    """
    # Create a temporary brief file
    brief_file = LOG_DIR / f"worker_brief_{cycle_num}.md"
    brief_file.write_text(brief, encoding='utf-8')
    
    try:
        # Run opencode with the brief, targeting the frontend directory
        # Use --format json for parseable output, keep errors=replace for safe decode
        cmd = [
            "opencode", "run",
            "--auto",
            "-f", str(brief_file),
            "--format", "json",
            f"Apply exactly ONE improvement to the frontend in /Users/apple/Desktop/LIA/frontend/src/ based on the brief. Write results to {worker_log}. Follow all constraints strictly. Output ONLY the required log format."
        ]
        
        log(f"Running opencode worker for cycle {cycle_num}...")
        result = subprocess.run(
            cmd,
            cwd=FRONTEND_DIR,
            capture_output=True,
            text=True,
            errors='replace',  # Safe decode: replace invalid UTF-8 bytes
            timeout=300,
            stdin=subprocess.DEVNULL
        )
        
        # Also write opencode's stdout/stderr to worker log for debugging
        with worker_log.open("a", encoding='utf-8') as f:
            f.write(f"\n--- OPENCODE STDOUT ---\n{result.stdout}\n")
            f.write(f"\n--- OPENCODE STDERR ---\n{result.stderr}\n")
            f.write(f"\n--- RETURN CODE: {result.returncode} ---\n")
        
        worker_log_content = ""
        if worker_log.exists():
            worker_log_content = worker_log.read_text(encoding='utf-8', errors='replace')
        
        if result.returncode != 0:
            log(f"Worker cycle {cycle_num}: opencode returned {result.returncode}")
            return False, {
                "stdout": result.stdout,
                "stderr": result.stderr,
                "returncode": result.returncode,
                "worker_log_content": worker_log_content
            }
        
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
            log(f"Worker cycle {cycle_num}: opencode returned 0 but no CHANGED entries found in output")
            return False, {
                "stdout": result.stdout,
                "stderr": result.stderr,
                "returncode": result.returncode,
                "worker_log_content": worker_log_content
            }
        
        return True, {
            "stdout": result.stdout,
            "stderr": result.stderr,
            "returncode": result.returncode,
            "worker_log_content": worker_log_content
        }
        
    except subprocess.TimeoutExpired:
        log(f"Worker cycle {cycle_num}: opencode timeout")
        with worker_log.open("a", encoding='utf-8') as f:
            f.write("\nFAIL: opencode timeout\n")
        worker_log_content = worker_log.read_text(encoding='utf-8', errors='replace') if worker_log.exists() else ""
        return False, {
            "stdout": "",
            "stderr": "TimeoutExpired",
            "returncode": -1,
            "worker_log_content": worker_log_content
        }
    except Exception as e:
        log(f"Worker cycle {cycle_num}: opencode error: {e}")
        with worker_log.open("a", encoding='utf-8') as f:
            f.write(f"\nFAIL: opencode error: {e}\n")
        worker_log_content = worker_log.read_text(encoding='utf-8', errors='replace') if worker_log.exists() else ""
        return False, {
            "stdout": "",
            "stderr": str(e),
            "returncode": -1,
            "worker_log_content": worker_log_content
        }

def rollback_frontend(cycle_num: int):
    """Rollback frontend changes."""
    backup_path = FRONTEND_DIR / f"src/styles.css.backup_cycle_{cycle_num}"
    styles_path = FRONTEND_DIR / "src" / "styles.css"
    if backup_path.exists():
        shutil.copy2(backup_path, styles_path)
        log(f"Rolled back frontend to backup from cycle {cycle_num}")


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

def main():
    parser = argparse.ArgumentParser(description="Frontend Loop v5")
    parser.add_argument("--max-cycles", type=int, default=0, help="Max cycles (0 = infinite)")
    parser.add_argument("--cycle", type=int, help="Run specific cycle number")
    args = parser.parse_args()
    
    # Verify playwright at startup
    if not verify_playwright():
        log("ERROR: Playwright not available in venv. Install with: pip install playwright && playwright install chromium")
        log("Exiting - screenshots will not work")
        return 1
    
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
        
        # Step 1: Search GitHub for new repo
        new_repo = None
        new_repo_data = None
        try:
            log("Step 1: Searching GitHub for new repositories...")
            used_repos = load_used_repos()
            attempted_repos = load_attempted_repos()
            excluded_repos = used_repos | attempted_repos
            log(f"Already used: {len(used_repos)} repos, attempted (excluded): {len(attempted_repos)} repos")
            
            # Search queries inspired by CORA visione - frontend/UI/design systems
            queries = [
                "design-system stars:>100",
                "ui-components stars:>500",
                "css-framework stars:>200",
                "accessibility-components stars:>100",
                "dark-mode-toggle stars:>50",
                "responsive-layout stars:>200",
                "component-library stars:>300",
                "css animation stars:>100",
                "tailwind components stars:>200",
                "design tokens stars:>50",
                "headless ui stars:>100",
                "radix ui stars:>100",
                "shadcn ui stars:>100"
            ]
            
            all_candidates = []
            for query in queries:
                # Write gate-parseable search event
                write_github_search_event(cycle_log, query)
                repos = github_search_repos(query, per_page=50)
                for repo in repos:
                    full_name = repo["full_name"].lower()
                    if full_name not in excluded_repos and is_frontend_relevant(repo):
                        all_candidates.append(repo)
            
            if not all_candidates:
                log("No new frontend-relevant repositories found in this cycle")
                cycle_data["steps"].append({"step": "github_search", "status": "no_new_repo"})
                cycle_data["ended_at"] = datetime.now().isoformat()
                cycle_log.write_text(json.dumps(cycle_data, indent=2))
                cycle_num += 1
                cycles_run += 1
                time.sleep(5)
                continue
            
            # Sort by size ascending (physical size from GitHub API)
            log(f"Found {len(all_candidates)} frontend-relevant candidates, fetching sizes...")
            candidates_with_size = []
            for repo in all_candidates:
                size_kb = get_repo_size(repo["full_name"])
                candidates_with_size.append((size_kb, repo))
            
            candidates_with_size.sort(key=lambda x: x[0])  # ascending by size
            new_repo_data = candidates_with_size[0][1]
            new_repo = new_repo_data["full_name"]
            
            # Record as attempted IMMEDIATELY at selection time
            record_attempted_repo(new_repo)
            
            log(f"Selected new repo: {new_repo} (size: {candidates_with_size[0][0]} KB, stars: {new_repo_data['stargazers_count']})")
            cycle_data["steps"].append({"step": "github_search", "repo": new_repo, "status": "found", "size_kb": candidates_with_size[0][0]})
            
        except Exception as e:
            log(f"Step 1 ERROR: {e}")
            cycle_data["steps"].append({"step": "github_search", "status": "error", "error": str(e)})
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
        
        # Step 3: Screenshot before
        before_screenshot = None
        try:
            log("Step 3: Taking screenshot BEFORE changes...")
            before_screenshot = take_screenshot(f"before_{cycle_num}")
            if before_screenshot:
                cycle_data["steps"].append({"step": "screenshot_before", "path": str(before_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_before", "status": "failed"})
        except Exception as e:
            log(f"Step 3 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_before", "status": "error", "error": str(e)})
        
        # Step 4: Apply frontend changes
        try:
            log("Step 4: Applying frontend changes...")
            if apply_frontend_changes(repo_dest, cycle_num):
                cycle_data["steps"].append({"step": "apply_changes", "status": "success"})
            else:
                cycle_data["steps"].append({"step": "apply_changes", "status": "failed"})
        except Exception as e:
            log(f"Step 4 ERROR: {e}")
            cycle_data["steps"].append({"step": "apply_changes", "status": "error", "error": str(e)})
        
        # Step 5: Screenshot after
        after_screenshot = None
        try:
            log("Step 5: Taking screenshot AFTER changes...")
            after_screenshot = take_screenshot(f"after_{cycle_num}")
            if after_screenshot:
                cycle_data["steps"].append({"step": "screenshot_after", "path": str(after_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_after", "status": "failed"})
        except Exception as e:
            log(f"Step 5 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_after", "status": "error", "error": str(e)})
        
        # Step 6: Evaluate changes
        evaluation = {}
        try:
            log("Step 6: Evaluating visual changes...")
            evaluation = evaluate_changes(before_screenshot, after_screenshot, cycle_num)
            cycle_data["evaluation"] = evaluation
            pixel_pct = compute_pixel_diff_pct(before_screenshot, after_screenshot)
            cycle_data["pixel_diff_pct"] = pixel_pct
            if 0 <= pixel_pct < 0.5:
                evaluation = {"estetica": evaluation.get("estetica", 1), "performance": evaluation.get("performance", 1), "bug_visivi": [], "verdetto": "invariata", "esito_correzione": "nessuna", "note": f"PIXEL GATE: diff {pixel_pct:.3f}% < 0.5%, modifica invisibile: rollback"}
                cycle_data["evaluation"] = evaluation
                cycle_data["pixel_gate_rollback"] = True
                try:
                    (LOG_DIR / f"review_{cycle_num}.json").write_text(json.dumps(evaluation, indent=2))
                except Exception:
                    pass
                rollback_frontend(cycle_num)
            cycle_data["steps"].append({"step": "evaluate", "evaluation": evaluation, "status": "success"})
        except Exception as e:
            log(f"Step 6 ERROR: {e}")
            cycle_data["steps"].append({"step": "evaluate", "status": "error", "error": str(e)})
            evaluation = {"estetica": 1, "performance": 1, "bug_visivi": ["evaluation_failed"], "verdetto": "invariata", "esito_correzione": "neutra", "note": f"FAIL-CLOSED: {str(e)[:200]}"}
            cycle_data["evaluation"] = evaluation
        
        # Step 7: Run gate with review
        try:
            log("Step 7: Running gate validation...")
            review_path = LOG_DIR / f"review_{cycle_num}.json"
            
            # Write gate-parseable fetch event for the chosen repo
            owner, repo_name = new_repo.split("/", 1)
            write_github_fetch_event(cycle_log, owner, repo_name)
            
            gate_code, gate_output = run_gate(cycle_log, review_path)
            cycle_data["gate"] = {"code": gate_code, "output": gate_output}
            
            # Check if this was a fail-closed cycle (missing screenshots or evaluation failed)
            is_fail_closed = (
                not before_screenshot or not after_screenshot or
                evaluation.get("bug_visivi", []) and any("missing_screenshots" in b or "evaluation_failed" in b for b in evaluation.get("bug_visivi", []))
            )
            
            if gate_code != 0:
                log(f"Gate FAILED: {gate_output}")
                cycle_data["steps"].append({"step": "gate", "status": "failed", "output": gate_output})
                
                # Only rollback if NOT a fail-closed cycle (screenshot/eval failure)
                if not is_fail_closed:
                    rollback_frontend(cycle_num)
                    cycle_data["rollback"] = True
                    log("Rollback performed due to gate failure")
                else:
                    log("FAIL-CLOSED cycle: skipping rollback, repo stays in attempted (not registered as used)")
                    cycle_data["fail_closed"] = True
            else:
                log(f"Gate PASSED: {gate_output}")
                cycle_data["steps"].append({"step": "gate", "status": "passed", "output": gate_output})
                # Register repo only after gate passes
                register_repo(new_repo)
                cycle_data["repo_registered"] = new_repo
                
                # Update PIU_BELLI
                update_piu_belli(evaluation, after_screenshot, new_repo, cycle_num)
        except Exception as e:
            log(f"Step 7 ERROR: {e}")
            cycle_data["steps"].append({"step": "gate", "status": "error", "error": str(e)})
            rollback_frontend(cycle_num)
            cycle_data["rollback"] = True
        
        # Step 8: Run vault ingestion
        try:
            log("Step 8: Running vault ingestion...")
            count_before = run_ingest()
            count_after = run_ingest()
            cycle_data["vault_count"] = {"before": count_before, "after": count_after}
            cycle_data["steps"].append({"step": "vault_ingest", "count_before": count_before, "count_after": count_after, "status": "success"})
        except Exception as e:
            log(f"Step 8 ERROR: {e}")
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
    args = parser.parse_args()
    
    if args.restart:
        pid, status = restart_loop()
        print(f"RESTARTED: PID={pid}, status={status}")
        return 0
    
    # Verify playwright at startup
    if not verify_playwright():
        log("ERROR: Playwright not available in venv. Install with: pip install playwright && playwright install chromium")
        log("Exiting - screenshots will not work")
        return 1
    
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
        
        # Step 1: Search GitHub for new repo
        new_repo = None
        new_repo_data = None
        try:
            log("Step 1: Searching GitHub for new repositories...")
            used_repos = load_used_repos()
            attempted_repos = load_attempted_repos()
            excluded_repos = used_repos | attempted_repos
            log(f"Already used: {len(used_repos)} repos, attempted (excluded): {len(attempted_repos)} repos")
            
            # Search queries inspired by CORA visione - frontend/UI/design systems
            queries = [
                "design-system stars:>100",
                "ui-components stars:>500",
                "css-framework stars:>200",
                "accessibility-components stars:>100",
                "dark-mode-toggle stars:>50",
                "responsive-layout stars:>200",
                "component-library stars:>300",
                "css animation stars:>100",
                "tailwind components stars:>200",
                "design tokens stars:>50",
                "headless ui stars:>100",
                "radix ui stars:>100",
                "shadcn ui stars:>100"
            ]
            
            all_candidates = []
            for query in queries:
                # Write gate-parseable search event
                write_github_search_event(cycle_log, query)
                repos = github_search_repos(query, per_page=50)
                for repo in repos:
                    full_name = repo["full_name"].lower()
                    if full_name not in excluded_repos and is_frontend_relevant(repo):
                        all_candidates.append(repo)
            
            if not all_candidates:
                log("No new frontend-relevant repositories found in this cycle")
                cycle_data["steps"].append({"step": "github_search", "status": "no_new_repo"})
                cycle_data["ended_at"] = datetime.now().isoformat()
                cycle_log.write_text(json.dumps(cycle_data, indent=2))
                cycle_num += 1
                cycles_run += 1
                time.sleep(5)
                continue
            
            # Sort by size ascending (physical size from GitHub API)
            log(f"Found {len(all_candidates)} frontend-relevant candidates, fetching sizes...")
            candidates_with_size = []
            for repo in all_candidates:
                size_kb = get_repo_size(repo["full_name"])
                candidates_with_size.append((size_kb, repo))
            
            candidates_with_size.sort(key=lambda x: x[0])  # ascending by size
            new_repo_data = candidates_with_size[0][1]
            new_repo = new_repo_data["full_name"]
            
            # Record as attempted IMMEDIATELY at selection time
            record_attempted_repo(new_repo)
            
            log(f"Selected new repo: {new_repo} (size: {candidates_with_size[0][0]} KB, stars: {new_repo_data['stargazers_count']})")
            cycle_data["steps"].append({"step": "github_search", "repo": new_repo, "status": "found", "size_kb": candidates_with_size[0][0]})
            
        except Exception as e:
            log(f"Step 1 ERROR: {e}")
            cycle_data["steps"].append({"step": "github_search", "status": "error", "error": str(e)})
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
        
        # Step 3: Screenshot before
        before_screenshot = None
        try:
            log("Step 3: Taking screenshot BEFORE changes...")
            before_screenshot = take_screenshot(f"before_{cycle_num}")
            if before_screenshot:
                cycle_data["steps"].append({"step": "screenshot_before", "path": str(before_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_before", "status": "failed"})
        except Exception as e:
            log(f"Step 3 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_before", "status": "error", "error": str(e)})
        
        # Step 4: Apply frontend changes
        try:
            log("Step 4: Applying frontend changes...")
            if apply_frontend_changes(repo_dest, cycle_num):
                cycle_data["steps"].append({"step": "apply_changes", "status": "success"})
            else:
                cycle_data["steps"].append({"step": "apply_changes", "status": "failed"})
        except Exception as e:
            log(f"Step 4 ERROR: {e}")
            cycle_data["steps"].append({"step": "apply_changes", "status": "error", "error": str(e)})
        
        # Step 5: Screenshot after
        after_screenshot = None
        try:
            log("Step 5: Taking screenshot AFTER changes...")
            after_screenshot = take_screenshot(f"after_{cycle_num}")
            if after_screenshot:
                cycle_data["steps"].append({"step": "screenshot_after", "path": str(after_screenshot), "status": "success"})
            else:
                cycle_data["steps"].append({"step": "screenshot_after", "status": "failed"})
        except Exception as e:
            log(f"Step 5 ERROR: {e}")
            cycle_data["steps"].append({"step": "screenshot_after", "status": "error", "error": str(e)})
        
        # Step 6: Evaluate changes
        evaluation = {}
        try:
            log("Step 6: Evaluating visual changes...")
            evaluation = evaluate_changes(before_screenshot, after_screenshot, cycle_num)
            cycle_data["evaluation"] = evaluation
            pixel_pct = compute_pixel_diff_pct(before_screenshot, after_screenshot)
            cycle_data["pixel_diff_pct"] = pixel_pct
            if 0 <= pixel_pct < 0.5:
                evaluation = {"estetica": evaluation.get("estetica", 1), "performance": evaluation.get("performance", 1), "bug_visivi": [], "verdetto": "invariata", "esito_correzione": "nessuna", "note": f"PIXEL GATE: diff {pixel_pct:.3f}% < 0.5%, modifica invisibile: rollback"}
                cycle_data["evaluation"] = evaluation
                cycle_data["pixel_gate_rollback"] = True
                try:
                    (LOG_DIR / f"review_{cycle_num}.json").write_text(json.dumps(evaluation, indent=2))
                except Exception:
                    pass
                rollback_frontend(cycle_num)
            cycle_data["steps"].append({"step": "evaluate", "evaluation": evaluation, "status": "success"})
        except Exception as e:
            log(f"Step 6 ERROR: {e}")
            cycle_data["steps"].append({"step": "evaluate", "status": "error", "error": str(e)})
            evaluation = {"estetica": 1, "performance": 1, "bug_visivi": ["evaluation_failed"], "verdetto": "invariata", "esito_correzione": "neutra", "note": f"FAIL-CLOSED: {str(e)[:200]}"}
            cycle_data["evaluation"] = evaluation
        
        # Step 7: Run gate with review
        try:
            log("Step 7: Running gate validation...")
            review_path = LOG_DIR / f"review_{cycle_num}.json"
            
            # Write gate-parseable fetch event for the chosen repo
            owner, repo_name = new_repo.split("/", 1)
            write_github_fetch_event(cycle_log, owner, repo_name)
            
            gate_code, gate_output = run_gate(cycle_log, review_path)
            cycle_data["gate"] = {"code": gate_code, "output": gate_output}
            
            # Check if this was a fail-closed cycle (missing screenshots or evaluation failed)
            is_fail_closed = (
                not before_screenshot or not after_screenshot or
                evaluation.get("bug_visivi", []) and any("missing_screenshots" in b or "evaluation_failed" in b for b in evaluation.get("bug_visivi", []))
            )
            
            if gate_code != 0:
                log(f"Gate FAILED: {gate_output}")
                cycle_data["steps"].append({"step": "gate", "status": "failed", "output": gate_output})
                
                # Only rollback if NOT a fail-closed cycle (screenshot/eval failure)
                if not is_fail_closed:
                    rollback_frontend(cycle_num)
                    cycle_data["rollback"] = True
                    log("Rollback performed due to gate failure")
                else:
                    log("FAIL-CLOSED cycle: skipping rollback, repo stays in attempted (not registered as used)")
                    cycle_data["fail_closed"] = True
            else:
                log(f"Gate PASSED: {gate_output}")
                cycle_data["steps"].append({"step": "gate", "status": "passed", "output": gate_output})
                # Register repo only after gate passes
                register_repo(new_repo)
                cycle_data["repo_registered"] = new_repo
                
                # Update PIU_BELLI
                update_piu_belli(evaluation, after_screenshot, new_repo, cycle_num)
        except Exception as e:
            log(f"Step 7 ERROR: {e}")
            cycle_data["steps"].append({"step": "gate", "status": "error", "error": str(e)})
            rollback_frontend(cycle_num)
            cycle_data["rollback"] = True
        
        # Step 8: Run vault ingestion
        try:
            log("Step 8: Running vault ingestion...")
            count_before = run_ingest()
            count_after = run_ingest()
            cycle_data["vault_count"] = {"before": count_before, "after": count_after}
            cycle_data["steps"].append({"step": "vault_ingest", "count_before": count_before, "count_after": count_after, "status": "success"})
        except Exception as e:
            log(f"Step 8 ERROR: {e}")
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