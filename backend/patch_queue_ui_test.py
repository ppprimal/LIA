#!/usr/bin/env python3
"""Aggiorna tq_4 sul disco dopo che il worker ha scritto lo stato di tq_2.
Il worker tiene in memoria una copia della coda e la riscrive a ogni task:
questo script aspetta quella scrittura prima di.patchare, cosi' la modifica non viene persa."""
import json
import time
from pathlib import Path

QUEUE = Path('/Users/apple/Desktop/LIA/backend/task_queue.jsonl')
LOG = Path('/tmp/lia_queue_patch.log')

NEW_TASK = (
    "FRONTEND LOOP + TEST ESTENSIVO DI TUTTI I COMANDI CON AGENT-DESKTOP, SCREENSHOT E REGISTRAZIONE SCHERMO. "
    "Sei LIA, agisci tu e non inventare risultati: riporta solo evidenze reali. "
    "PARTE 1 - LOOP: la funzionalita' esiste gia' in /Users/apple/Desktop/LIA/tools/ (frontend_loop_v5.py, "
    "frontend_loop_v6.py, frontend_loop_entrypoint.py, frontend_loop_gate.py). Usala davvero: cerca repository "
    "GitHub per il frontend in ordine decrescente di stelle (sort=stars), salvali in LOG/repos_used.txt, "
    "scaricali e sovrascrivi su LIA solo se sensati, fai screenshot prima e dopo, valuta quale sia piu bello, "
    "decidi cosa tenere (PIU_BELLI.md) e ripeti in loop. Usa frontend_loop_entrypoint.py perche' gestisce "
    "STOP_FRONTEND_LOOP (oggi contiene 'STOP': va azzerato per ripartire). La valutazione estetica deve "
    "privilegiare lo stile Cursor/liquid glass chiesto dall'utente. "
    "PARTE 2 - BUG: il frontend appena rifatto e' discretamente bello ma e' pieno di bug. Con agent-desktop "
    "(snapshot/click/type), screenshot e registrazione schermo devi verificare che funzioni TUTTO perfettamente "
    "su http://127.0.0.1:5000/: nuova conversazione, invio task, streaming di eventi/status/tool/token/done, "
    "palette comandi, allegati/file, tema chiaro/scuro, sidebar, pipeline, copia negli appunti, toast, modali, "
    "scroll, resize, responsive mobile, sessioni multiple e gestione errori di rete. Per ogni comando fai "
    "screenshot prima/dopo, controlla il risultato e gli errori della console. Registra un video dell'intera "
    "sessione e ANALIZZALO frame per frame (fluidita', jank, bug visivi) integrando i frame nella review come "
    "fa review_against_design_rules(frames=...). Correggi OGNI bug trovato nei file frontend, riprova e ripeti "
    "finche' tutto funziona perfettamente. "
    "NON modificare ne' riavviare il server sulla porta 5000. Rispondi in italiano, niente emoji."
)


def log(msg):
    with LOG.open('a', encoding='utf-8') as f:
        f.write(time.strftime('%Y-%m-%d %H:%M:%S') + ' ' + msg + '\n')


def read_jobs():
    return [json.loads(l) for l in QUEUE.read_text(encoding='utf-8').splitlines() if l.strip()]


if __name__ == '__main__':
    log('avviato, attendo che il worker scriva lo stato di tq_2')
    for _ in range(720):  # max 2 ore
        try:
            jobs = read_jobs()
            q2 = next((j for j in jobs if j.get('id') == 'tq_2'), None)
            q4 = next((j for j in jobs if j.get('id') == 'tq_4'), None)
            if q2 and q2.get('status') != 'pending' and q4 and NEW_TASK not in q4.get('task', ''):
                q4['task'] = NEW_TASK
                QUEUE.write_text('\n'.join(json.dumps(j, ensure_ascii=False) for j in jobs) + '\n', encoding='utf-8')
                log('tq_4 aggiornata sul disco con test estensivo agent-desktop/video')
                break
            if q4 and NEW_TASK in q4.get('task', ''):
                log('tq_4 gia aggiornata')
                break
        except Exception as e:
            log('errore: ' + str(e)[:160])
        time.sleep(10)
    else:
        log('timeout: tq_2 non ha cambiato stato')
