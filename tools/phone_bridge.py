#!/usr/bin/env python3
"""
Ponte telefono per LIA: il telefono diventa l'interfaccia, il PC esegue.

Principio: nessuna app da installare. Con `adb reverse` la porta 5000 del
PC diventa raggiungibile dal browser del telefono (127.0.0.1:5000), dove
gira la normale interfaccia LIA: da li' si detta con la tastiera vocale
del telefono e i task vengono eseguiti dal backend sul PC.

Uso:
  python3 tools/phone_bridge.py stato
  python3 tools/phone_bridge.py apri [--serial SERIAL]
  python3 tools/phone_bridge.py invia "testo del task" [--serial SERIAL]
  python3 tools/phone_bridge.py verifica [--serial SERIAL]

`invia` manda un task a LIA via API (sessione 'telefono') e stampa la
risposta finale: utile per comandi rapidi senza aprire il browser.
"""

import argparse
import json
import subprocess
import sys
import time
import urllib.request

LIA_URL = "http://127.0.0.1:5000"
DEFAULT_SERIAL = "GAV8C6IFPFIRQGTO"


def adb(serial, *args, timeout=60):
    cmd = ["adb"]
    if serial:
        cmd += ["-s", serial]
    cmd += list(args)
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    return res


def pick_serial(serial):
    if serial:
        return serial
    res = adb(None, "devices")
    devices = [ln.split()[0] for ln in res.stdout.splitlines()[1:]
               if ln.strip().endswith("device")]
    if not devices:
        raise RuntimeError("Nessun telefono collegato via adb")
    return DEFAULT_SERIAL if DEFAULT_SERIAL in devices else devices[0]


def stato(serial):
    serial = pick_serial(serial)
    model = adb(serial, "shell", "getprop", "ro.product.model").stdout.strip()
    print(json.dumps({"serial": serial, "modello": model,
                      "collegato": True}, ensure_ascii=False))
    return 0


def apri(serial):
    serial = pick_serial(serial)
    rev = adb(serial, "reverse", "tcp:5000", "tcp:5000")
    if rev.returncode != 0:
        raise RuntimeError("adb reverse fallito: " + rev.stderr.strip())
    intent = adb(serial, "shell", "am", "start", "-a",
                 "android.intent.action.VIEW", "-d", LIA_URL + "/")
    if intent.returncode != 0:
        raise RuntimeError("Apertura browser sul telefono fallita: "
                           + (intent.stderr or intent.stdout).strip())
    print(f"[+] Telefono {serial}: porta 5000 instradata, "
          f"interfaccia LIA aperta nel browser del telefono ({LIA_URL})")
    print("    Sul telefono: detti il task con la tastiera vocale, "
          "l'esecuzione avviene sul PC.")
    return 0


def verifica(serial):
    serial = pick_serial(serial)
    rules = adb(serial, "reverse", "--list").stdout
    ok_reverse = "tcp:5000 tcp:5000" in rules
    # niente wget/curl sul telefono: la prova e' Chrome in primo piano
    # con l'interfaccia LIA caricata (verificata anche a schermata).
    att = adb(serial, "shell", "dumpsys activity activities",
              timeout=30).stdout
    ok_pagina = "com.android.chrome" in att
    print(json.dumps({"serial": serial, "reverse_5000": ok_reverse,
                      "browser_aperto_sul_telefono": ok_pagina},
                     ensure_ascii=False))
    return 0 if ok_reverse else 1


def invia(testo, timeout_s=300):
    payload = json.dumps({"task": testo,
                          "sessionId": "telefono"}).encode()
    req = urllib.request.Request(LIA_URL + "/api/task", data=payload,
                                 headers={"Content-Type": "application/json"},
                                 method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.loads(r.read().decode())
    if not res.get("success"):
        raise RuntimeError("LIA ha rifiutato il task: " + str(res))
    seq, t0 = 0, time.time()
    while time.time() - t0 < timeout_s:
        time.sleep(2)
        with urllib.request.urlopen(
                f"{LIA_URL}/api/events?sessionId=telefono&since={seq}",
                timeout=30) as r:
            data = json.loads(r.read().decode())
        seq = data.get("lastSeq") or seq
        for e in data.get("events") or []:
            if e.get("event") == "done":
                print((e.get("data") or {}).get("text") or "")
                return 0
            if e.get("event") == "error":
                raise RuntimeError("Errore LIA: " + str(e.get("data")))
    raise RuntimeError(f"Nessuna risposta da LIA entro {timeout_s}s")


def main():
    parser = argparse.ArgumentParser(
        description="Ponte telefono per LIA (telefono = interfaccia, PC = esecuzione)")
    parser.add_argument("comando", choices=["stato", "apri", "invia", "verifica"])
    parser.add_argument("testo", nargs="?", help="Testo del task (solo per 'invia')")
    parser.add_argument("--serial", default=None,
                        help=f"Seriale adb (default: {DEFAULT_SERIAL} se collegato)")
    args = parser.parse_args()
    try:
        if args.comando == "stato":
            return stato(args.serial)
        if args.comando == "apri":
            return apri(args.serial)
        if args.comando == "verifica":
            return verifica(args.serial)
        if not args.testo:
            parser.error("con 'invia' serve il testo del task")
        return invia(args.testo)
    except Exception as exc:
        print(json.dumps({"error": f"{type(exc).__name__}: {exc}"},
                         ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
