#!/usr/bin/env python3
"""Stage 0 bridge v2 - in produzione dal 2026-11-21.

Migliorie rispetto alla v1 (backup in query_vault.py.pre-v2):
  1. Un solo PersistentClient per path (prima ne venivano creati 4).
  2. Dedup a query-time sul testo normalizzato (tiene la distanza minore).
  3. Soglia di distanza per collezione (taglia il rumore a 0.50-0.55).
   4. repo/skill interrogati solo se il prompt parla di skill/repo/tool/handoff.
   5. Nuova collezione vault_obsidian_canonico (chiave "obsidian").
   6. Embedding calcolato una sola volta (come v1).
    7. Tranche 2: vault_skill_repo split in vault_repo + vault_skill. Le chiavi
       "repo" e "skill" sono nuove; "skill_repo" resta unita per router.js.
    8. Database esterni (2026-11-22): vault_ext_chroma_datasets e
       vault_ext_esl_islp, interrogati solo se il prompt e' nei domini
       coding / design / stats. Gate separati in meta.
   9. Ottimizzazioni (2026-11-22):
      - Cache LRU su embed() per evitare di ri-embedare lo stesso testo.
      - Timeout per query a collezioni lente (fallback: risultati vuoti).

Input  (stdin):  {"prompt": "...", "k": 8}
Output (stdout): {"eventi":[], "sessioni_simili":[], "grafo":[], "skill_repo":[],
                   "repo":[], "skill":[], "obsidian":[], "ext_chroma_datasets":[],
                   "ext_esl_islp":[], "confronti":{...}, "meta":{...}}
Errori -> {"errore": "..."} con exit 0.
"""
import json, os, re, sys, time, unicodedata, urllib.request
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeoutError
import chromadb

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
VAULT_CHROMA = "/Users/apple/Desktop/LIA/database_vault/chroma"
SESSIONS_CHROMA = "/Users/apple/Desktop/LIA/database_sessions/chroma"
TIMEOUT_SECONDS = 30

# Timeout per singola query di collezione (secondi). Se una collezione e' lenta
# o bloccata, salta quella collezione invece di bloccare l'intera richiesta.
COLLECTION_TIMEOUT_SECONDS = float(os.environ.get("LIA_COLLECTION_TIMEOUT", "10"))

# Dimensione della cache LRU per gli embedding (numeri di testi distinti).
EMBED_CACHE_MAXSIZE = int(os.environ.get("LIA_EMBED_CACHE_SIZE", "512"))

# Soglie cosine: piu' bassa = piu' simile. Tarate sulle misure del 2026-11-21.
MAX_DIST = {
    "vault_eventi": float(os.environ.get("LIA_MAX_DIST_EVENTI", 0.52)),
    "lia_sessions": float(os.environ.get("LIA_MAX_DIST_SESSIONI", 0.53)),
    "vault_grafo": float(os.environ.get("LIA_MAX_DIST_GRAFO", 0.55)),
    "vault_skill_repo": float(os.environ.get("LIA_MAX_DIST_SKILL", 0.50)),
    "vault_repo": float(os.environ.get("LIA_MAX_DIST_SKILL", 0.50)),
    "vault_skill": float(os.environ.get("LIA_MAX_DIST_SKILL", 0.50)),
    "vault_obsidian_canonico": float(os.environ.get("LIA_MAX_DIST_OBSIDIAN", 0.50)),
    "vault_ext_chroma_datasets": float(os.environ.get("LIA_MAX_DIST_EXT_CD", 0.52)),
    "vault_ext_esl_islp": float(os.environ.get("LIA_MAX_DIST_EXT_ESL", 0.52)),
}

SKILL_GATE = re.compile(
    r"\b(skill|repo|repository|github|handoff|obsidian|plugin|mcp|harness|agente|agent|"
    r"tool|strument[oi]|installare|install|vault|memoria|protocollo|nota|note|wiki)\b",
    re.I,
)

CODING_GATE = re.compile(
    r"\b(coding|codice|codici|codifica|programmazione|programmare|python|javascript|"
    r"typescript|java|rust|debug|bug|funzione|function|libreria|library|framework|"
    r"api|sdk|npm|pip|git|algoritmo|algorithm|script|bash|refactor|compilare|build)\b",
    re.I,
)

DESIGN_GATE = re.compile(
    r"\b(design|ui|ux|interfaccia|interface|layout|colore|color|palette|font|"
    r"tipografia|typography|css|tailwind|figma|frontend|responsive|accessibilit[aà]|"
    r"accessibility|componente|component|wireframe|mockup|brand|logo|grafica|"
    r"animazione|animation)\b",
    re.I,
)

STATS_GATE = re.compile(
    r"\b(statistica|statistics|statistical|ml|machine learning|deep learning|"
    r"regressione|regression|classificazione|classification|dataset|data science|"
    r"feature engineering|pandas|numpy|scikit|sklearn|modello|model|"
    r"addestramento|training|cross validation|overfitting|probabilit[aà]|probability|"
    r"esplorativo|eda|variabile|campione|distribuzione)\b",
    re.I,
)

_CLIENTS = {}


def get_client(path):
    """Un client per path, riusato per tutte le collezioni."""
    if path not in _CLIENTS:
        _CLIENTS[path] = chromadb.PersistentClient(path=path)
    return _CLIENTS[path]


@lru_cache(maxsize=EMBED_CACHE_MAXSIZE)
def _embed_cached(text):
    """Embedding con cache LRU: stesso testo -> stesso vettore, nessuna nuova chiamata a Ollama."""
    payload = json.dumps({"model": MODEL, "input": [text], "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vec = (data.get("embeddings") or [None])[0]
    if not vec:
        raise RuntimeError("empty embedding")
    return tuple(vec)


def embed(text):
    """Restituisce l'embedding come lista, usando la cache LRU quando possibile."""
    return list(_embed_cached(text))


def norm_text(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return re.sub(r"\s+", " ", s).strip()


def query_collection_with_timeout(chroma_path, collection_name, query_embedding, k,
                                  oversample=3, timeout=COLLECTION_TIMEOUT_SECONDS):
    """Query con timeout. Se la collezione e' lenta/bloccata, restituisce hits vuoti e stats."""
    t0 = time.time()
    stats = {"collezione": collection_name, "grezzi": 0, "unici": 0, "tenuti": 0,
             "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "timeout": False}

    def _run():
        client = get_client(chroma_path)
        col = client.get_collection(collection_name)
        total = col.count()
        if total == 0:
            return [], 0
        want = min(max(k * oversample, k), total)
        res = col.query(query_embeddings=[query_embedding], n_results=want,
                        include=["metadatas", "documents", "distances"])
        metas = (res.get("metadatas") or [[]])[0]
        docs = (res.get("documents") or [[]])[0]
        dists = (res.get("distances") or [[]])[0]
        return list(zip(metas, docs, dists)), total

    try:
        with ThreadPoolExecutor(max_workers=1) as ex:
            future = ex.submit(_run)
            rows, total = future.result(timeout=timeout)
    except FutureTimeoutError:
        stats["timeout"] = True
        stats["secondi"] = round(time.time() - t0, 2)
        return [], stats
    except Exception:
        stats["secondi"] = round(time.time() - t0, 2)
        return [], stats

    max_dist = MAX_DIST.get(collection_name, 0.55)
    seen = set()
    hits = []
    for m, d, dist in rows:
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

    stats["grezzi"] = len(rows)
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

    vault_hits, s_eventi = query_collection_with_timeout(VAULT_CHROMA, "vault_eventi", query_embedding, k)
    session_hits, s_sessioni = query_collection_with_timeout(SESSIONS_CHROMA, "lia_sessions", query_embedding, k)
    grafo_hits, s_grafo = query_collection_with_timeout(VAULT_CHROMA, "vault_grafo", query_embedding, min(k, 5))

    # skill/repo e obsidian: solo se il prompt e' in quel dominio.
    gate = bool(SKILL_GATE.search(prompt))
    if gate:
        repo_hits, s_repo = query_collection_with_timeout(VAULT_CHROMA, "vault_repo", query_embedding, min(k, 5))
        skill_hits, s_skill = query_collection_with_timeout(VAULT_CHROMA, "vault_skill", query_embedding, min(k, 5))
        obs_hits, s_obs = query_collection_with_timeout(VAULT_CHROMA, "vault_obsidian_canonico", query_embedding, min(k, 5))
    else:
        repo_hits, skill_hits, obs_hits = [], [], []
        s_repo = {"collezione": "vault_repo", "grezzi": 0, "unici": 0, "tenuti": 0,
                  "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}
        s_skill = {"collezione": "vault_skill", "grezzi": 0, "unici": 0, "tenuti": 0,
                   "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}
        s_obs = {"collezione": "vault_obsidian_canonico", "grezzi": 0, "unici": 0, "tenuti": 0,
                   "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}

    # Database esterni: tre gate di dominio, due collezioni di destinazione.
    # vault_ext_chroma_datasets = cultura generale (Paul Graham, SciQ, Huberman, SOTU).
    # vault_ext_esl_islp = 5 libri di statistica/ML/data science.
    gate_coding = bool(CODING_GATE.search(prompt))
    gate_design = bool(DESIGN_GATE.search(prompt))
    gate_stats = bool(STATS_GATE.search(prompt))
    gate_ext_cd = gate_coding or gate_design or gate_stats
    gate_ext_book = gate_stats or gate_coding
    if gate_ext_cd:
        ext_cd_hits, s_ext_cd = query_collection_with_timeout(VAULT_CHROMA, "vault_ext_chroma_datasets",
                                                             query_embedding, min(k, 5))
    else:
        ext_cd_hits = []
        s_ext_cd = {"collezione": "vault_ext_chroma_datasets", "grezzi": 0, "unici": 0, "tenuti": 0,
                    "scartati_soglia": 0, "scartati_dup": 0, "secondi": 0.0, "gate": "off"}
    if gate_ext_book:
        ext_book_hits, s_ext_book = query_collection_with_timeout(VAULT_CHROMA, "vault_ext_esl_islp",
                                                                  query_embedding, min(k, 5))
    else:
        ext_book_hits = []
        s_ext_book = {"collezione": "vault_ext_esl_islp", "grezzi": 0, "unici": 0, "tenuti": 0,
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
    repo = flat(repo_hits)
    skill = flat(skill_hits)
    skill_repo = flat(sorted(repo_hits + skill_hits, key=lambda h: h.get("distance", 0.0)))
    obsidian = flat(obs_hits)
    ext_chroma_datasets = flat(ext_cd_hits, limit=400)
    ext_esl_islp = flat(ext_book_hits, limit=400)

    print(json.dumps({
        "eventi": eventi,
        "sessioni_simili": sessioni_simili,
        "grafo": grafo,
        "skill_repo": skill_repo,
        "repo": repo,
        "skill": skill,
        "obsidian": obsidian,
        "ext_chroma_datasets": ext_chroma_datasets,
        "ext_esl_islp": ext_esl_islp,
        "confronti": {"vault_eventi": len(eventi), "sessioni": len(sessioni_simili),
                      "vault_grafo": len(grafo), "vault_skill_repo": len(skill_repo),
                      "vault_repo": len(repo), "vault_skill": len(skill),
                      "vault_obsidian_canonico": len(obsidian),
                      "vault_ext_chroma_datasets": len(ext_chroma_datasets),
                      "vault_ext_esl_islp": len(ext_esl_islp)},
        "meta": {"gate_skill": gate, "gate_coding": gate_coding, "gate_design": gate_design,
                 "gate_stats": gate_stats, "gate_ext_chroma_datasets": gate_ext_cd,
                 "gate_ext_esl_islp": gate_ext_book,
                 "embed_secondi": emb_seconds,
                 "totale_secondi": round(time.time() - t_start, 2),
                 "soglie": MAX_DIST,
                 "cache_embed_maxsize": EMBED_CACHE_MAXSIZE,
                 "collection_timeout_seconds": COLLECTION_TIMEOUT_SECONDS,
                 "stats": [s_eventi, s_sessioni, s_grafo, s_repo, s_skill, s_obs,
                           s_ext_cd, s_ext_book]},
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
