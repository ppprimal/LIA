#!/usr/bin/env python3
"""Valut ripetibile di ricerca semantica su Chroma DB con embedding gemma.

Legge SOLO (get_collection + query), non modifica, non cancella collezioni,
non tocca il server porta 5000. Esegue 10 domande con risposta attesa, misura
quante volte il documento atteso compare nei primi 3 risultati (recall@3).

Embedding: embeddinggemma-2:740m via Ollama locale (http://127.0.0.1:11434).
Collezioni valutate (quelle raggiungibili in sola lettura):
  - database_sessions/chroma  -> lia_sessions
  - database_skills/chroma    -> skills
  - database_scripts/chroma   -> lia_scripts

Nota: il vault principale (database_vault/chroma -> /Volumes/OMEGA_rw/...) non
e' raggiungibile (copia locale danneggiata, drive esterno lento/non montato):
le collezioni vault_eventi, vault_grafo, ecc. non sono valutabili in questa
esecuzione e vengono riportate come non disponibili.
"""
import json, os, sys, time, unicodedata, urllib.request, urllib.error
import chromadb

PY = "/Users/apple/Desktop/LIA/.venv/bin/python"
BASE = "/Users/apple/Desktop/LIA"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
MODEL = os.environ.get("LIA_EMBED_MODEL", "embeddinggemma-2:740m")
EMBED_TIMEOUT = float(os.environ.get("LIA_EMBED_TIMEOUT", "15"))
QUERY_TIMEOUT = float(os.environ.get("LIA_QUERY_TIMEOUT", "30"))
K = int(os.environ.get("LIA_VALUT_K", "3"))

DB_PATHS = {
    "lia_sessions": f"{BASE}/database_sessions/chroma",
    "skills": f"{BASE}/database_skills/chroma",
    "lia_scripts": f"{BASE}/database_scripts/chroma",
}

# 10 domande con risposta attesa (desunte da handoff e sessioni LIA).
# risposta_attesa: sottostringa che deve apparire in almeno uno dei top-K
# documenti restituiti dalla collezione indicata.
DOMANDE = [
    {"id": "V-01", "collezione": "skills",
     "domanda": "gestire errori come valori con Either e TaskEither senza try/catch in fp-ts",
     "atteso": "fp-errors",
     "fonte": "skill fp-errors (database_skills)"},
    {"id": "V-02", "collezione": "skills",
     "domanda": "convenzioni ader per stile codice, type hints, testing, documentazione CONVENTIONS.md",
     "atteso": "aider-conventions",
     "fonte": "skill aider-conventions (database_skills)"},
    {"id": "V-03", "collezione": "skills",
     "domanda": "generare descrizione strutturata PR analizzando cronologia commit con uso minimo di token",
     "atteso": "git-pr-review",
     "fonte": "skill git-pr-review (database_skills)"},
    {"id": "V-04", "collezione": "lia_sessions",
     "domanda": "ottimizzare performance CSS frontend rimuovendo transition:all generica su .stop-dot",
     "atteso": "code2care/c2.css",
     "fonte": "sessione frontend CSS performance (lia_sessions)"},
    {"id": "V-05", "collezione": "lia_sessions",
     "domanda": "estrarre intenzioni utente CORA da record sessioni rispondendo solo array JSON",
     "atteso": "intenzioni",
     "fonte": "sessione extract CORA intentions (lia_sessions)"},
    {"id": "V-06", "collezione": "lia_sessions",
     "domanda": "cercare repository GitHub su langgraph per orchestrazione agenti e analizzare i migliori",
     "atteso": "langgraph",
     "fonte": "sessione langgraph GitHub (lia_sessions)"},
    {"id": "V-07", "collezione": "lia_scripts",
     "domanda": "eseguire nel terminale localizzare canale Google Gmail invio mail gia configurato",
     "atteso": "Gmail",
     "fonte": "script task Google/Gmail (lia_scripts)"},
    {"id": "V-08", "collezione": "lia_scripts",
     "domanda": "task archivio script PEC-export cartella esportazione",
     "atteso": "PEC",
     "fonte": "script task PEC-export (lia_scripts)"},
    {"id": "V-09", "collezione": "lia_sessions",
     "domanda": "sessione completata senza tool usati finish_reason stop ripetizione",
     "atteso": "finish_reason",
     "fonte": "sessione completata (lia_sessions)"},
    {"id": "V-10", "collezione": "lia_sessions",
     "domanda": "transition esplicite width height border-color background box-shadow frontend index.html",
     "atteso": "transition",
     "fonte": "sessione frontend CSS (lia_sessions)"},
]


def norm(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return re.sub(r"\s+", " ", s).strip()


import re  # noqa: E402


_embed_cache = {}


def embed(text):
    if text in _embed_cache:
        return _embed_cache[text]
    payload = json.dumps({"model": MODEL, "input": [text], "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=EMBED_TIMEOUT) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vec = (data.get("embeddings") or [None])[0]
    if not vec:
        raise RuntimeError("embedding vuoto da Ollama")
    _embed_cache[text] = vec
    return vec


def open_client(path):
    return chromadb.PersistentClient(path=path,
                                     settings=chromadb.Settings(anonymized_telemetry=False))


def query_topk(collection, embedding, k):
    res = collection.query(
        query_embeddings=[embedding],
        n_results=k,
        include=["metadatas", "documents", "distances"],
    )
    docs = (res.get("documents") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    out = []
    for d, dist, m in zip(docs, dists, metas):
        out.append({"documento": d or "", "distanza": dist, "metadata": m or {}})
    return out


def main():
    t0 = time.time()
    risultati = []
    col_cache = {}

    def get_col(nome):
        if nome not in col_cache:
            path = DB_PATHS[nome]
            client = open_client(path)
            col_cache[nome] = client.get_collection(nome)
        return col_cache[nome]

    for q in DOMANDE:
        item = {"id": q["id"], "collezione": q["collezione"], "domanda": q["domanda"],
                "atteso": q["atteso"], "fonte": q["fonte"],
                "hit": False, "hit_posizione": None, "hit_distanza": None,
                "topk": [], "errore": None}
        try:
            vec = embed(q["domanda"])
            col = get_col(q["collezione"])
            hits = query_topk(col, vec, K)
            item["topk"] = [{"pos": i + 1, "distanza": round(h["distanza"], 4),
                             "documento": h["documento"][:160]}
                            for i, h in enumerate(hits)]
            atteso_n = norm(q["atteso"])
            for i, h in enumerate(hits):
                if atteso_n in norm(h["documento"]):
                    item["hit"] = True
                    item["hit_posizione"] = i + 1
                    item["hit_distanza"] = round(h["distanza"], 4)
                    break
        except Exception as e:
            item["errore"] = str(e)[:300]
        risultati.append(item)

    n_hit = sum(1 for r in risultati if r["hit"])
    n_err = sum(1 for r in risultati if r["errore"])
    recall = round(n_hit / len(DOMANDE) * 100, 1)

    report = {
        "modello_embedding": MODEL,
        "k": K,
        "totale_domande": len(DOMANDE),
        "hit_top3": n_hit,
        "recall_at_3_pct": recall,
        "errori": n_err,
        "totale_secondi": round(time.time() - t0, 2),
        "collezioni_valutate": list(DB_PATHS.keys()),
        "vault_principale": "NON_DISPONIBILE (copia locale danneggiata / drive OMEGA non raggiungibile)",
        "risultati": risultati,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    out_path = f"{BASE}/.handoffs/CHROMA-VALUT-report.json"
    try:
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        print(f"\n[JSON salvato] {out_path}")
    except Exception as e:
        print(f"\n[Impossibile salvare JSON] {e}")
    return 0 if recall >= 50 else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:
        print(json.dumps({"errore": str(e)}))
        sys.exit(1)
