#!/usr/bin/env python3
"""Gate deterministico per il loop frontend LIA.

Un ciclo e' valido SOLO se il log JSON di opencode contiene:
1. almeno una chiamata github_search_repositories;
2. almeno una github_get_file_contents su una repo NON gia' usata.

Uso: frontend_loop_gate.py --log ciclo.json --used repos_used.txt [--register]
Exit: 0 ok (stampa owner/repo nuova), 2 niente search, 3 niente fetch,
4 tutte le repo fetchate sono gia' usate.
"""
import argparse
import json
import re
import sys


def parse_cycle(path):
    searched = False
    fetched = []
    for line in open(path, errors="ignore"):
        try:
            j = json.loads(line)
        except Exception:
            continue
        part = j.get("part") or {}
        tool = part.get("tool") or j.get("tool")
        inp = (part.get("state") or {}).get("input") or part.get("input") or {}
        cmd = str(inp.get("command") or "")
        if tool in ("github_search_repositories", "agent-reach_github_search"):
            searched = True
        if tool == "bash" and "agent-reach github search" in cmd:
            searched = True
        if tool == "github_get_file_contents":
            owner, repo = inp.get("owner"), inp.get("repo")
            if owner and repo:
                fetched.append(f"{owner}/{repo}")
        url = str(inp.get("url") or inp.get("path") or "")
        if tool in ("agent-reach_read", "webfetch") or (tool == "bash" and "agent-reach read" in cmd):
            m = re.search(r"github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)", url + " " + cmd)
            if m:
                fetched.append(m.group(1).removesuffix(".git"))
    return searched, fetched


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", required=True)
    ap.add_argument("--used", required=True)
    ap.add_argument("--register", action="store_true")
    ap.add_argument("--review-json")
    a = ap.parse_args()

    if a.review_json:
        try:
            r = json.load(open(a.review_json))
        except Exception as e:
            print(f"GATE_FAIL review: JSON non valido: {e}")
            return 5
        if "weighted_score" in r or "verdict" in r:
            # Formato v5 (design_review del frontend_loop_v5)
            ok = (
                isinstance(r.get("weighted_score"), (int, float)) and 0 <= r["weighted_score"] <= 5
                and r.get("verdict") in ("KEEP", "ROLLBACK")
                and isinstance(r.get("divieti_violati"), list)
            )
            if not ok:
                print("GATE_FAIL review v5: campi mancanti o fuori scala")
                return 5
            print(f"REVIEW_OK v5 verdict={r['verdict']} score={r['weighted_score']}")
            return 0
        ok = (
            isinstance(r.get("estetica"), (int, float)) and 1 <= r["estetica"] <= 10
            and isinstance(r.get("performance"), (int, float)) and 1 <= r["performance"] <= 10
            and isinstance(r.get("bug_visivi"), list)
            and r.get("verdetto") in ("migliore", "invariata", "spazzatura")
            and r.get("esito_correzione") in ("migliorata", "peggiorata", "neutra", "nessuna")
        )
        if not ok:
            print("GATE_FAIL review: campi valutazione mancanti o fuori scala")
            return 5
        print(f"REVIEW_OK verdetto={r['verdetto']} esito={r['esito_correzione']}")
        return 0

    used = set()
    try:
        used = {l.strip().lower() for l in open(a.used) if l.strip()}
    except FileNotFoundError:
        pass

    searched, fetched = parse_cycle(a.log)
    if not searched:
        print("GATE_FAIL: nessuna github_search_repositories nel ciclo")
        return 2
    if not fetched:
        print("GATE_FAIL: nessuna github_get_file_contents nel ciclo")
        return 3
    fresh = [f for f in fetched if f.lower() not in used]
    if not fresh:
        print(f"GATE_FAIL: repo gia' usate: {fetched}")
        return 4
    repo = fresh[0]
    if a.register:
        with open(a.used, "a") as fh:
            fh.write(repo + "\n")
    print(repo)
    return 0


if __name__ == "__main__":
    sys.exit(main())
