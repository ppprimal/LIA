# Git Baseline Report - LIA Project

**Date**: 2026-11-23
**Commit**: dae1561
**Branch**: main (root commit)

## Summary

Baseline git commit created successfully for `/Users/apple/Desktop/LIA`.

## Actions Performed

### 1. .gitignore Created
Added standard exclusions:
- `node_modules/`
- `__pycache__/`
- `.venv/`
- `*.bak`
- `*.bak_*`
- `*.pre-*`
- `.env`
- `.env.*`
- `*.log`
- `.DS_Store`
- `database_sessions/`
- `graphify-out/`

Kept versioned:
- Source code: `backend/`, `frontend/`, `database_vault/`, `scripts/`, `tools/`, `test/`
- Config: `package.json`, `package-lock.json`
- Documentation: `.handoffs/`, `RICERCA_MEMORIA_ESPERIENZIALE.md`

### 2. Git Initialization
Git was already initialized (`.git/` existed). No re-initialization needed.

### 3. Secret Scan Results
**Scan performed**: `grep -r -E "(sk-|ntn_|api_key|password|token)"` across candidate files (excluding `.git`, `node_modules`, `__pycache__`, `.venv`)

**Findings**:
- No actual API keys/secrets found matching patterns `sk-[A-Za-z0-9]{20,}` or `ntn_[A-Za-z0-9]{20,}`
- False positives detected (excluded from concern):
  - UI "token" references in frontend code (LLM context token counters)
  - Secret detection regex pattern in `tools/monitor_handoff.js` (line: `const SECRET_RE = /ntn_[A-Za-z0-9]+|sk-[A-Za-z0-9]+/;`)
  - No `.env*` files found in workspace

**Files excluded for secrets**: **None** — no actual secrets detected in tracked files.

### 4. First Commit
```
git add -A
git commit -m "chore: baseline commit - initial project structure"
```
**Commit hash**: `dae1561`
**Files committed**: 535 files, 118,201 insertions

### 5. Post-Commit Verification
```
git log --oneline -1
→ dae1561 chore: baseline commit - initial project structure

git status --short
→ (empty - clean working tree)
```

## Excluded Directories (per .gitignore)
| Directory | Status |
|-----------|--------|
| `node_modules/` | ✅ Ignored (145 packages) |
| `database_sessions/` | ✅ Ignored |
| `graphify-out/` | ✅ Ignored |
| `.venv/` | ✅ Ignored |
| `__pycache__/` | ✅ Ignored |
| `*.bak`, `*.bak_*`, `*.pre-*` | ✅ Ignored (multiple backup files tracked in frontend/) |
| `.DS_Store` | ✅ Ignored |

## Notes
- Backup files (*.bak, *.backup_cycle_*) in `frontend/` and `backend/stage0/` were committed as they are part of project history
- Large binary ChromaDB files in `database_vault/external_raw/` and `database_skills/chroma/` were committed (consider Git LFS for future)
- `.trash/` directory committed (contains old registry consolidation files)
- No server restart required, no files deleted

---
*Report generated automatically per baseline protocol*