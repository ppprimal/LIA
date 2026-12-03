#!/usr/bin/env python3
"""Accesso Instagram automatizzato (stile PEC) + ingest (TODO).

Legge username da LIA_IG_USER o ~/.config/lia/instagram_user.txt e password
dal Portachiavi macOS (servizio LIA-IG). Mai segreti in chiaro su file/log.
Ingest non implementata: TODO documentato in basso.
"""

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

KEYCHAIN_SERVICE = "LIA-IG"
EXIT_OK = 0
EXIT_CONFIG = 1  # username non configurato
EXIT_KEYCHAIN = 2  # voce Portachiavi mancante
EXIT_TIMEOUT = 3   # timeout waiting for login elements
LOGIN_URL = "https://www.instagram.com/accounts/login/"
HOME_URL = "https://www.instagram.com/"
LOGIN_WAIT_S = 300
STATE_FILE = Path.home() / "Library" / "Application Support" / "LIA" / "instagram_state.json"
DEBUG_DIR = Path.home() / "Library" / "Application Support" / "LIA" / "ig_debug"

# Selector cascades - tried in order until one works
USERNAME_SELECTORS = [
    'input[name="username"]',
    'input[autocomplete="username"]',
    'input[type="text"]:visible',
    'input[type="email"]:visible',
    'input[placeholder*="username" i]:visible',
    'input[placeholder*="email" i]:visible',
    'input[placeholder*="phone" i]:visible',
]

PASSWORD_SELECTORS = [
    'input[name="password"]',
    'input[type="password"]',
    'input[autocomplete="current-password"]',
    'input[placeholder*="password" i]:visible',
]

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


def read_username():
    user = os.environ.get("LIA_IG_USER", "").strip()
    if user:
        return user
    user_file = Path.home() / ".config" / "lia" / "instagram_user.txt"
    if user_file.is_file():
        return user_file.read_text(encoding="utf-8").splitlines()[0].strip()
    return None


def read_password(username):
    """Restituisce la password dal Portachiavi o None se la voce manca."""
    try:
        result = subprocess.run(
            ["security", "find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", username, "-w"],
            capture_output=True, text=True, check=True,
        )
        return result.stdout.strip()
    except subprocess.CalledProcessError:
        return None


def keychain_missing_instructions(username):
    lines = [
        f"VOCE PORTACHIAVI MANCANTE: servizio {KEYCHAIN_SERVICE}, account {username}",
        "",
        "Creala con questo comando esatto (la password viene chiesta in modo sicuro, mai in chiaro):",
        f"  security add-generic-password -s {KEYCHAIN_SERVICE} -a {username} -w",
        "",
        "Poi rilancia lo script: tools/run.sh",
    ]
    return "\n".join(lines)


def debug_save(page, context, prefix="debug"):
    """Salva screenshot e HTML per debug."""
    DEBUG_DIR.mkdir(parents=True, exist_ok=True)
    ts = int(time.time())
    screenshot_path = DEBUG_DIR / f"{prefix}_{ts}.png"
    html_path = DEBUG_DIR / f"{prefix}_{ts}.html"
    
    try:
        page.screenshot(path=str(screenshot_path), full_page=True)
    except Exception:
        screenshot_path = None
    
    try:
        html = page.content()
        html_path.write_text(html, encoding="utf-8")
    except Exception:
        html_path = None
    
    # Collect page info for report
    info = {
        "title": "",
        "url": "",
        "forms": [],
        "inputs": [],
    }
    try:
        info["title"] = page.title()
        info["url"] = page.url
        info["forms"] = page.evaluate("""() => {
            const forms = Array.from(document.forms);
            return forms.map(f => ({
                action: f.action,
                method: f.method,
                inputs: Array.from(f.elements).map(el => ({
                    tag: el.tagName,
                    type: el.type,
                    name: el.name,
                    id: el.id,
                    placeholder: el.placeholder,
                    autocomplete: el.autocomplete,
                    visible: el.offsetParent !== null
                }))
            }));
        }""")
        info["inputs"] = page.evaluate("""() => {
            return Array.from(document.querySelectorAll('input')).map(el => ({
                tag: el.tagName,
                type: el.type,
                name: el.name,
                id: el.id,
                placeholder: el.placeholder,
                autocomplete: el.autocomplete,
                visible: el.offsetParent !== null
            }));
        }""")
    except Exception:
        pass
    
    return {
        "screenshot": str(screenshot_path) if screenshot_path else None,
        "html": str(html_path) if html_path else None,
        "info": info,
    }


def wait_and_click_cookie_banner(page, timeout_ms=10000):
    """Attende e clicca il banner cookie se presente."""
    for selector in COOKIE_BANNER_SELECTORS:
        try:
            btn = page.wait_for_selector(selector, state="visible", timeout=timeout_ms)
            if btn:
                btn.click()
                page.wait_for_timeout(500)  # wait for banner to disappear
                return True
        except Exception:
            continue
    return False


def fill_with_cascade(page, selectors, value, field_name, timeout_ms=20000):
    """Prova selettori a cascata fino a quando uno funziona."""
    for i, selector in enumerate(selectors):
        try:
            element = page.wait_for_selector(selector, state="visible", timeout=timeout_ms // len(selectors))
            if element:
                element.fill(value)
                return selector
        except Exception:
            continue
    return None


def cmd_login(username):
    password = read_password(username)
    if password is None:
        sys.stderr.write(keychain_missing_instructions(username) + "\n")
        sys.exit(EXIT_KEYCHAIN)

    # Lazy import: il percorso Portachiavi-mancante non richiede Playwright.
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        
        # Navigate to login page
        page.goto(LOGIN_URL, wait_until="domcontentloaded")
        
        # Handle cookie banner first
        wait_and_click_cookie_banner(page)
        
        # Fill username with cascade selectors
        username_selector = fill_with_cascade(page, USERNAME_SELECTORS, username, "username")
        if not username_selector:
            debug_info = debug_save(page, context, "username_timeout")
            sys.stderr.write(
                f"TIMEOUT: campo username non trovato entro 20s.\n"
                f"  Pagina: {debug_info['info']['title']} ({debug_info['info']['url']})\n"
                f"  Form trovati: {len(debug_info['info']['forms'])}\n"
                f"  Input trovati: {len(debug_info['info']['inputs'])}\n"
                f"  Screenshot: {debug_info['screenshot']}\n"
                f"  HTML: {debug_info['html']}\n"
            )
            browser.close()
            sys.exit(EXIT_TIMEOUT)
        
        # Fill password with cascade selectors
        password_selector = fill_with_cascade(page, PASSWORD_SELECTORS, password, "password")
        if not password_selector:
            debug_info = debug_save(page, context, "password_timeout")
            sys.stderr.write(
                f"TIMEOUT: campo password non trovato entro 20s.\n"
                f"  Pagina: {debug_info['info']['title']} ({debug_info['info']['url']})\n"
                f"  Form trovati: {len(debug_info['info']['forms'])}\n"
                f"  Input trovati: {len(debug_info['info']['inputs'])}\n"
                f"  Screenshot: {debug_info['screenshot']}\n"
                f"  HTML: {debug_info['html']}\n"
            )
            browser.close()
            sys.exit(EXIT_TIMEOUT)
        
        # Submit
        try:
            page.click("button[type=submit]")
        except Exception:
            page.press('input[name="password"]', "Enter")
        
        # Attende fino a 300s che l'utente completi 2FA/checkpoint nella finestra visibile.
        try:
            page.wait_for_function(
                "() => !window.location.pathname.includes('/accounts/login/')",
                timeout=LOGIN_WAIT_S * 1000,
            )
        except Exception as exc:
            sys.stderr.write(
                f"ATTESA LOGIN: nessun login rilevato entro {LOGIN_WAIT_S}s "
                f"(completa manualmente 2FA/checkpoint nella finestra visibile). {exc}\n"
            )
            browser.close()
            sys.exit(EXIT_TIMEOUT)
        
        # Save session state
        STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        context.storage_state(path=str(STATE_FILE))
        os.chmod(STATE_FILE, 0o600)
        browser.close()
    
    print(f"SESSIONE SALVATA: {STATE_FILE} (chmod 600)")
    return EXIT_OK


def cmd_headless_check():
    if not STATE_FILE.is_file():
        print("false")
        return EXIT_OK
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(storage_state=str(STATE_FILE))
        page = context.new_page()
        page.goto(HOME_URL, wait_until="domcontentloaded")
        logged_in = "accounts/login" not in page.url
        browser.close()
    # Stampa SOLO l'esito booleano.
    print("true" if logged_in else "false")
    return EXIT_OK


def main():
    ap = argparse.ArgumentParser(description="Sessione Instagram (stile PEC) per ingest LIA.")
    ap.add_argument("--headless-check", action="store_true",
                    help="Verifica se la sessione salvata è ancora valida (stampa solo true/false).")
    args = ap.parse_args()

    username = read_username()
    if not username:
        sys.stderr.write(
            "USERNAME NON CONFIGURATO: imposta LIA_IG_USER o scrivi solo l'username in "
            "~/.config/lia/instagram_user.txt\n"
        )
        sys.exit(EXIT_CONFIG)

    if args.headless_check:
        return cmd_headless_check()
    return cmd_login(username)


# TODO (fase ingest, server LIA giù / Chroma non scrivibile):
# usare Instaloader con la sessione salvata (instagram_state.json) per esportare
# i contenuti propri dell'account (post salvati / profilo proprio) in locale,
# poi importarli in vault_instagram. Non fare ingest ora.


if __name__ == "__main__":
    sys.exit(main())