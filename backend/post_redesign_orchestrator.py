#!/usr/bin/env python3
"""Orchestratore post-redesign: attende la fine del task, applica il backend
modificato riavviando tramite launchd (KeepAlive) e riavvia il worker della coda."""
import json
import os
import subprocess
import time
import urllib.request

BASE = 'http://127.0.0.1:5000'
SESSION = 'redesign-frontend-zero-20261130'
TASK_ID = 'task_1795994227133_0oairt'
LOG = '/tmp/lia_post_redesign_orchestrator.log'
WORKER_LOG = '/tmp/lia_task_queue_worker.log'


def log(msg):
    line = time.strftime('%Y-%m-%d %H:%M:%S') + ' ' + msg
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(line + '\n')
    print(line, flush=True)


def get_json(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        return json.loads(r.read().decode('utf-8'))


def wait_redesign():
    log('attendo fine redesign ' + TASK_ID)
    for _ in range(180):  # max 30 min
        try:
            d = get_json(BASE + '/api/events?sessionId=' + SESSION)
            running = d.get('runningTaskId')
            events = [e for e in d.get('events', [])
                      if e.get('taskId') == TASK_ID
                      or (e.get('data') or {}).get('taskId') == TASK_ID]
            final = [e for e in events if e.get('event') in ('done', 'error')]
            if running is None and final:
                last = final[-1]
                log('redesign terminato: ' + last.get('event', '?'))
                text = str(last.get('data', {}).get('text', ''))[:2000]
                log('esito: ' + text.replace('\n', ' | '))
                return True
        except Exception as e:
            log('poll errore: ' + str(e)[:120])
        time.sleep(10)
    log('TIMEOUT: redesign non terminato entro 30 min')
    return False


def restart_server():
    out = subprocess.run(['pgrep', '-f', 'node /Users/apple/Desktop/LIA/backend/server.js'],
                         capture_output=True, text=True).stdout.split()
    # escludi il PID di questo script (non e node, ma per sicurezza filtra)
    pids = [p for p in out if p.isdigit()]
    if not pids:
        log('server non trovato, launchd dovrebbe riavviarlo')
        return
    for pid in pids:
        log('uccido server PID ' + pid + ' (launchd KeepAlive lo riavvierà)')
        subprocess.run(['kill', '-9', pid])
    for _ in range(30):
        time.sleep(2)
        try:
            get_json(BASE + '/api/db/status')
            log('server ripartito e risponde su /api/db/status')
            return
        except Exception:
            pass
    log('ATTENZIONE: server non risponde dopo il riavvio')


def start_worker():
    subprocess.run(['pkill', '-9', '-f', 'task_queue_worker'])
    time.sleep(1)
    with open(WORKER_LOG, 'w', encoding='utf-8') as f:
        f.write('')
    subprocess.Popen(
        ['nohup', 'node', '/Users/apple/Desktop/LIA/backend/task_queue_worker.js'],
        cwd='/Users/apple/Desktop/LIA/backend',
        stdout=open(WORKER_LOG, 'a'),
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    log('worker coda riavviato')


if __name__ == '__main__':
    log('=== orchestratore avviato ===')
    if wait_redesign():
        restart_server()
        start_worker()
        log('=== orchestratore completato ===')
    else:
        log('=== orchestratore interrotto: redesign non concluso ===')
