#!/usr/bin/env python3
"""Stage 0 bridge v2 - TRIAL (non in produzione).

Migliorie rispetto a query_vault.py:
  1. Un solo PersistentClient per path (prima ne venivano creati 4).
  2. Dedup a query-time sul testo normalizzato (tiene la distanza minore).
  3. Soglia di distanza per collezione (taglia il rumore a 0.50-0.55).
  4. skill_repo interrogato solo se il prompt parla di skill/repo/tool/handoff.
  5. Nuova collezione vault_obsidian_canonico (chiave "obsidian").
  6. Embedding calcolato una sola volta (come v1).

Input  (stdin):  {"prompt": "...", "k": 8}
Output (stdout): {"eventi":[], "sessioni_simili":[], "grafo":[], "skill_repo":[],
                  "obsidian":[], "confronti":{...}, "meta":{...}}
Errori -> {"errore": "..."} con exit 0.
"""
import json, os, re, sys, time, unicodedata, urllib.request
import chromadb

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
VAULT_CHROMA = "/Users/apple/Desktop/LIA/database_vault/chroma"
SESSIONS_CHROMA = "/Users/apple/Desktop/LIA/database_sessions/chroma"
TIMEOUT_SECONDS = 30

# Soglie cosine: piu' bassa = piu' simile. Tarate sulle misure del 2026-11-21.
MAX_DIST = {
    "vault_eventi": float(os.environ.get("LIA_MAX_DIST_EVENTI", 0.52)),
    "lia_sessions": float(os.environ.get("LIA_MAX_DIST_SESSIONI", 0.53)),
    "vault_grafo": float(os.environ.get("LIA_MAX_DIST_GRAFO", 0.55)),
    "vault_skill_repo": float(os.environ.get("LIA_MAX_DIST_SKILL", 0.50)),
    "vault_obsidian_canonico": float(os.environ.get("LIA_MAX_DIST_OBSIDIAN", 0.50)),
}

SKILL_GATE = re.compile(
    r"\b(skill|repo|repository|github|handoff|obsidian|plugin|mcp|harness|agente|agent|"
    r"tool|strument[oi]|installare|install|vault|memoria|protocollo|nota|note|wiki)\b",
    re.I,
)

_CLIENTS = {}


def get_client(path):
    """Un client per path, riusato per tutte le collezioni."""
    if path not in _CLIENTS:
        _CLIENTS[path] = chromadb.PersistentClient(path=path)
    return _CLIENTS[path]


def embed(text):
    payload = json.dumps({"model": MODEL, "input": [text], "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vec = (data.get("embeddings") or [None])[0]
    if not vec:
        raise RuntimeError("empty embedding")
    return vec


def norm_text(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return re.sub(r"\s+", " ", s).strip()


def query_collection(chroma_path, collection_name, query_embedding, k, oversample=3):
    """Query + dedup + soglia. Ritorna (hits, stats)."""
    t0 = time.time()
    stats = {"collezione": collection_name, "grezzi": 0, "unici": 0, "tenuti": 0,
             "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0}
    try:
        client = get_client(chroma_path)
        col = client.get_collection(collection_name)
        total = col.count()
        if total == 0:
            stats["secondi"] = round(time.time() - t0, 2)
            return [], stats
        want = min(max(k * oversample, k), total)
        res = col.query(query_embeddings=[query_embedding], n_results=want,
                        include=["metadatas", "documents", "distances"])
    except Exception:
        stats["secondi"] = round(time.time() - t0, 2)
        return [], stats

    metas = (res.get("metadatas") or [[]])[0]
    docs = (res.get("documents") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]
    stats["grezzi"] = len(docs)

    max_dist = MAX_DIST.get(collection_name, 0.55)
    seen = set()
    hits = []
    for m, d, dist in zip(metas, docs, dists):
        key = norm_text(d)
        if key in seen:
            stats["scartati_dup"] += 1
            continue
        seen.add(key)
        if dist > max_dist:
            stats["scartati_soglia"] += 1
            continue
        hits.append({"metadata": m, "document": d, "distance": dist})
        if len(hits) >= k:
            break

    stats["unici"] = len(seen)
    stats["tenuti"] = len(hits)
    stats["secondi"] = round(time.time() - t0, 2)
    return hits, stats


def main():
    t_start = time.time()
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            print(json.dumps({"errore": "stdin vuoto"}))
            return 0
        payload = json.loads(raw)
    except json.JSONDecodeError as e:
        print(json.dumps({"errore": f"JSON non valido: {e}"}))
        return 0

    prompt = payload.get("prompt", "")
    if not isinstance(prompt, str) or not prompt.strip():
        print(json.dumps({"errore": "prompt richiesto e non vuoto"}))
        return 0
    k = int(payload.get("k", 8))
    if k <= 0:
        k = 8
    if k > 20:
        k = 20

    t_emb = time.time()
    try:
        query_embedding = embed(prompt)
    except Exception as e:
        print(json.dumps({"errore": str(e)}))
        return 0
    emb_seconds = round(time.time() - t_emb, 2)

    vault_hits, s_eventi = query_collection(VAULT_CHROMA, "vault_eventi", query_embedding, k)
    session_hits, s_sessioni = query_collection(SESSIONS_CHROMA, "lia_sessions", query_embedding, k)
    grafo_hits, s_grafo = query_collection(VAULT_CHROMA, "vault_grafo", query_embedding, min(k, 5))

    # skill/repo e obsidian: solo se il prompt e' in quel dominio.
    gate = bool(SKILL_GATE.search(prompt))
    if gate:
        skill_hits, s_skill = query_collection(VAULT_CHROMA, "vault_skill_repo", query_embedding, min(k, 5))
        obs_hits, s_obs = query_collection(VAULT_CHROMA, "vault_obsidian_canonico", query_embedding, min(k, 5))
    else:
        skill_hits, obs_hits = [], []
        s_skill = {"collezione": "vault_skill_repo", "grezzi": 0, "unici": 0, "tenuti": 0,
                   "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}
        s_obs = {"collezione": "vault_obsidian_canonico", "grezzi": 0, "unici": 0, "tenuti": 0,
                 "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}

    eventi = [{
        "testo": h.get("document", "")[:500],
        "campo": (h.get("metadata") or {}).get("campo", ""),
        "fonte": (h.get("metadata") or {}).get("fonte", ""),
        "distanza": h.get("distance", 0.0),
    } for h in vault_hits]

    sessioni_simili = [{
        "testo": h.get("document", "")[:500],
        "esito": (h.get("metadata") or {}).get("esito", "sconosciuto"),
        "harness": (h.get("metadata") or {}).get("harness", ""),
        "distanza": h.get("distance", 0.0),
    } for h in session_hits]

    def flat(hits, limit=300):
        return [{"testo": h.get("document", "")[:limit],
                 "tipo": (h.get("metadata") or {}).get("tipo", ""),
                 "nome": (h.get("metadata") or {}).get("nome", ""),
                 "distanza": h.get("distance", 0.0)} for h in hits]

    grafo = flat(grafo_hits)
    skill_repo = flat(skill_hits)
    obsidian = flat(obs_hits)

    print(json.dumps({
        "eventi": eventi,
        "sessioni_simili": sessioni_simili,
        "grafo": grafo,
        "skill_repo": skill_repo,
        "obsidian": obsidian,
        "confronti": {"vault_eventi": len(eventi), "sessioni": len(sessioni_simili),
                      "vault_grafo": len(grafo), "vault_skill_repo": len(skill_repo),
                      "vault_obsidian_canonico": len(obsidian)},
        "meta": {"gate_skill": gate, "embed_secondi": emb_seconds,
                 "totale_secondi": round(time.time() - t_start, 2),
                 "soglie": MAX_DIST,
                 "stats": [s_eventi, s_sessioni, s_grafo, s_skill, s_obs]},
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:
        print(json.dumps({"errore": str(e)}))
        sys.exit(0)
