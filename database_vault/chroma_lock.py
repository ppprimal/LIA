"""Lock advisory condiviso per l'accesso multi-processo a Chroma.

ChromaDB PersistentClient non e' sicuro quando piu' processi aprono la
stessa cartella: uno scrittore (ingest_*.py) e lettori spawnati per
richiesta (backend/stage0/query_vault.py) causavano SIGSEGV in
chromadb_rust_bindings.abi3.so (crash in ~/Library/Logs/DiagnosticReports).

Regola: un solo processo alla volta apre il vault Chroma.
- Scrittori: acquire_chroma_lock() senza timeout (attende).
- Lettori: acquire_chroma_lock(timeout=...) e, se scade, degradano a
  risultati vuoti senza aprire Chroma.

Path override con LIA_CHROMA_LOCK_FILE (usato dai test).
"""
import fcntl
import os
import time
from contextlib import contextmanager

DEFAULT_LOCK_FILE = "/Users/apple/Desktop/LIA/database_vault/.chroma_vault.lock"


def lock_path():
    return os.environ.get("LIA_CHROMA_LOCK_FILE") or DEFAULT_LOCK_FILE


class ChromaLockBusy(Exception):
    """Il lock non e' stato ottenuto entro il timeout."""


def acquire_chroma_lock(timeout=None, poll_seconds=0.25):
    """Acquisisce il lock e restituisce l'fd (tenerlo aperto = lock tenuto).

    Solleva ChromaLockBusy se il timeout scade prima dell'acquisizione.
    Il lock si rilascia chiudendo l'fd o alla terminazione del processo.
    """
    path = lock_path()
    fd = os.open(path, os.O_CREAT | os.O_RDWR, 0o644)
    deadline = None if timeout is None else time.monotonic() + timeout
    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return fd
        except BlockingIOError:
            if deadline is not None and time.monotonic() >= deadline:
                os.close(fd)
                raise ChromaLockBusy(f"lock Chroma occupato: {path}")
            time.sleep(poll_seconds)


@contextmanager
def chroma_lock(timeout=None, poll_seconds=0.25):
    """Lock esclusivo su file. timeout=None attende all'infinito."""
    fd = acquire_chroma_lock(timeout=timeout, poll_seconds=poll_seconds)
    try:
        yield lock_path()
    finally:
        try:
            fcntl.flock(fd, fcntl.LOCK_UN)
        except OSError:
            pass
        os.close(fd)
