const fs = require('fs');
const path = require('path');
const http = require('http');

const QUEUE_FILE = path.join(__dirname, 'task_queue.jsonl');
const BASE_URL = 'http://127.0.0.1:5000';
const POLL_INTERVAL_MS = 5000;
const IDLE_SLEEP_MS = 10000;

function readQueue() {
  if (!fs.existsSync(QUEUE_FILE)) return [];
  const lines = fs.readFileSync(QUEUE_FILE, 'utf8').split('\n').filter(l => l.trim());
  const out = [];
  for (const line of lines) {
    try { out.push(JSON.parse(line)); } catch { /* skip corrupt line */ }
  }
  return out;
}

function writeQueue(jobs) {
  const tmp = QUEUE_FILE + '.tmp';
  fs.writeFileSync(tmp, jobs.map(j => JSON.stringify(j)).join('\n') + '\n');
  fs.renameSync(tmp, QUEUE_FILE);
}

function postTask(task, sessionId) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ task, sessionId });
    const req = http.request(`${BASE_URL}/api/task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 10000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve({ raw: data }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('postTask timeout')); });
    req.write(body);
    req.end();
  });
}

function getEvents(sessionId, since) {
  return new Promise((resolve, reject) => {
    const url = `${BASE_URL}/api/events?sessionId=${encodeURIComponent(sessionId)}&since=${since || 0}`;
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve({}); }
      });
    }).on('error', reject);
  });
}

function waitForTaskDone(sessionId, taskId) {
  return new Promise((resolve) => {
    let since = 0;
    const loop = () => {
      getEvents(sessionId, since).then(d => {
        const events = d.events || [];
        // FIX 2026-11-30: il done puo' NON essere l'ultimo evento (dopo arriva 'context').
        // Cerca in tutti gli eventi del batch, non solo nell'ultimo.
        const fin = events.find(e => {
          const tid = (e.data && e.data.taskId) || e.taskId;
          return (e.event === 'done' || e.event === 'error') && (!tid || tid === taskId);
        });
        if (fin) {
          since = d.lastSeq || since;
          return resolve({ event: fin.event, data: fin.data || {}, total: d.total });
        }
        since = d.lastSeq || since;
        setTimeout(loop, POLL_INTERVAL_MS);
      }).catch(() => setTimeout(loop, POLL_INTERVAL_MS));
    };
    loop();
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function run() {
  console.log('[task_queue_worker] avviato, coda in', QUEUE_FILE);
  while (true) {
    const jobs = readQueue();
    console.log(`[task_queue_worker] lettura coda: ${jobs.length} job`);
    const pending = jobs.filter(j => j.status === 'pending');
    console.log(`[task_queue_worker] pending: ${pending.length}`);
    if (pending.length === 0) {
      await sleep(IDLE_SLEEP_MS);
      continue;
    }
    const job = pending[0];
    console.log(`[task_queue_worker] eseguo task ${job.id}: ${job.task.slice(0, 120)}...`);
    try {
      console.log(`[task_queue_worker] invio POST /api/task per ${job.id}`);
      const res = await postTask(job.task, job.sessionId);
      console.log(`[task_queue_worker] task ${job.id} inviato, taskId=${res.taskId}`);
      const outcome = await waitForTaskDone(job.sessionId, res.taskId);
      console.log(`[task_queue_worker] task ${job.id} terminato: ${outcome.event}`);
      job.status = outcome.event === 'done' ? 'completed' : 'failed';
      job.completedAt = new Date().toISOString();
      job.outcome = outcome.data;
    } catch (e) {
      console.error(`[task_queue_worker] task ${job.id} fallito:`, String(e));
      job.status = 'failed';
      job.completedAt = new Date().toISOString();
      job.error = String(e);
    }
    writeQueue(jobs);
    console.log(`[task_queue_worker] task ${job.id} marcato ${job.status}`);
    await sleep(IDLE_SLEEP_MS);
  }
}

run().catch(e => { console.error('[task_queue_worker] errore fatale:', e); process.exit(1); });
