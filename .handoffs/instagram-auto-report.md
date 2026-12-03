# Instagram Session Auto-Login Fix Report

**Date:** 2025-11-25  
**Script:** `tools/instagram_session.py`  
**Issue:** Page.fill timeout waiting for locator `input[name=username]` on Instagram login page - real page differs (cookie banner, new markup, redirect)

---

## Fix Summary

Implemented robust login handling with:
1. **Cookie banner handling** - Detects and dismisses cookie consent banners before filling fields
2. **Cascading selectors** - Multiple fallback selectors for username/password fields
3. **Timeout debug capture** - Saves screenshot + HTML on field detection failure with page diagnostics
4. **Exit codes** - New `EXIT_TIMEOUT=3` for timeout scenarios

---

## Changes Made

### 1. Cookie Banner Handling (`wait_and_click_cookie_banner`)

```python
COOKIE_BANNER_SELECTORS = [
    'button:has-text("Accept")',
    'button:has-text("Allow all")',
    'button:has-text("Allow All")',
    'button:has-text("Accept All")',
    'button:has-text("Consenti")',
    'button:has-text("Accetta")',
    'button:has-text("Accetta tutti")',
    '[role="button"]:has-text("Accept")',
    '[role="button"]:has-text("Allow")',
]
```

- Runs **before** field filling
- Tries each selector with 10s timeout
- Clicks first visible match, waits 500ms for dismissal
- Supports English and Italian variants

### 2. Cascading Selectors for Username

```python
USERNAME_SELECTORS = [
    'input[name="username"]',                    # Original Instagram
    'input[autocomplete="username"]',            # Modern autocomplete
    'input[type="text"]:visible',                # First visible text input
    'input[type="email"]:visible',               # First visible email input
    'input[placeholder*="username" i]:visible',  # Placeholder contains "username"
    'input[placeholder*="email" i]:visible',     # Placeholder contains "email"
    'input[placeholder*="phone" i]:visible',     # Placeholder contains "phone"
]
```

### 3. Cascading Selectors for Password

```python
PASSWORD_SELECTORS = [
    'input[name="password"]',                     # Original Instagram
    'input[type="password"]',                     # Any password field
    'input[autocomplete="current-password"]',     # Modern autocomplete
    'input[placeholder*="password" i]:visible',   # Placeholder contains "password"
]
```

### 4. Timeout Debug Capture (`debug_save`)

On field detection failure (20s total timeout):
- **Saves screenshot** to `~/Library/Application Support/LIA/ig_debug/debug_{timestamp}.png`
- **Saves HTML** to `~/Library/Application Support/LIA/ig_debug/debug_{timestamp}.html`
- **Logs diagnostics** to stderr (no credentials):
  - Page title
  - Final URL
  - Number of forms found
  - Number of input elements found
  - Paths to debug files

Example error output:
```
TIMEOUT: campo username non trovato entro 20s.
  Pagina: Instagram (https://www.instagram.com/accounts/login/)
  Form trovati: 1
  Input trovati: 4
  Screenshot: /Users/.../ig_debug/debug_1700900000.png
  HTML: /Users/.../ig_debug/debug_1700900000.html
```

### 5. New Exit Code

| Code | Constant | Meaning |
|------|----------|---------|
| 0 | `EXIT_OK` | Success |
| 1 | `EXIT_CONFIG` | Username not configured |
| 2 | `EXIT_KEYCHAIN` | Keychain entry missing |
| **3** | **`EXIT_TIMEOUT`** | **Field detection timeout** |

---

## Test Results

### Existing Tests (10/10 PASS)

```
✓ instagram: run.sh esiste e e' eseguibile
✓ instagram: run.sh attiva venv correttamente
✓ instagram: senza voce Portachiavi esce con codice dedicato (2) e messaggio chiaro
✓ instagram: username letto da file ~/.config/lia/instagram_user.txt
✓ instagram: username mancante esce con codice configurazione (1)
✓ instagram: nessun segreto nei log (password mai stampata)
✓ instagram: nessun segreto hardcoded nel codice sorgente
✓ instagram: HEADLESS-CHECK stampa solo true/false
✓ instagram: istruzioni creazione Portachiavi sono stateate
✓ instagram: file STATE_FILE crea directory corretta
```

### New Selector Tests (10/10 PASS)

```
✓ instagram: selector cascade - standard Instagram markup
✓ instagram: selector cascade - autocomplete only (no name attr)
✓ instagram: selector cascade - placeholder only (no name, no autocomplete)
✓ instagram: cookie banner selectors defined
✓ instagram: debug save function exists
✓ instagram: timeout exit code defined
✓ instagram: fill_with_cascade function exists
✓ instagram: wait_and_click_cookie_banner function exists
✓ instagram: selector order - username tries name first, then autocomplete, then visible text/email
✓ instagram: selector order - password tries name first, then type=password
```

**Total: 20/20 tests passing**

---

## Verification Commands

```bash
# Run all tests
node --test test/test-instagram-session.test.js test/test-instagram-selectors.test.js

# Test headless check (requires saved session)
python tools/instagram_session.py --headless-check

# Manual login (requires keychain entry)
LIA_IG_USER=your_username python tools/instagram_session.py
```

---

## Files Modified

| File | Change |
|------|--------|
| `tools/instagram_session.py` | Complete rewrite of login logic with cascading selectors, cookie handling, debug capture |
| `test/test-instagram-selectors.test.js` | **NEW** - 10 tests for selector cascades and new functions |

---

## Backward Compatibility

✅ All existing tests pass without modification  
✅ Same CLI interface (`--headless-check`, env vars, keychain)  
✅ Same `STATE_FILE` location and format  
✅ Same exit codes 0, 1, 2 (added new code 3)  
✅ No server restart required (stateless script)

---

## Debug Directory

```
~/Library/Application Support/LIA/ig_debug/
├── debug_1700900000.png   # Full-page screenshot on timeout
├── debug_1700900000.html  # Page HTML on timeout
└── ...
```

---

## Security Notes

- ✅ **No credentials in logs** - Password never printed (verified by test)
- ✅ **No hardcoded secrets** - Verified by test
- ✅ **Keychain only** - Password read from macOS Keychain
- ✅ **chmod 600** - Session file permissions restricted
- ✅ **Debug HTML/Screenshots** - Contain no credentials (only page structure)

---

## Future Improvements (TODO)

- [ ] Add integration test with real Instagram (requires credentials)
- [ ] Add support for 2FA app detection
- [ ] Implement ingest phase (Instaloader + Chroma)
- [ ] Add retry logic for flaky network conditions