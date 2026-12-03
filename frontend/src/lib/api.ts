export type EventType =
  | 'user' | 'token' | 'harness' | 'skills' | 'context'
  | 'status' | 'warning' | 'error' | 'summary' | 'done' | 'finish';

export interface LiaEvent {
  event: EventType;
  data: any;
  seq: number;
}

export interface Harness {
  id: string;
  name: string;
  description: string;
}

export interface TaskRecord {
  id: string;
  sessionId: string;
  task: string;
  status: string;
  verificationMissing?: string[];
}

const BASE = '';

export async function postTask(task: string, sessionId: string) {
  const res = await fetch(`${BASE}/api/task`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, sessionId })
  });
  if (!res.ok) throw new Error(`POST /api/task ${res.status}`);
  return res.json();
}

export async function getEvents(sessionId: string, since = 0) {
  const url = new URL(`${BASE}/api/events`);
  url.searchParams.set('sessionId', sessionId);
  url.searchParams.set('since', String(since));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET /api/events ${res.status}`);
  return res.json() as Promise<{ events: LiaEvent[]; total: number; lastSeq: number; runningTaskId: string | null }>;
}

export async function getHarnesses() {
  const res = await fetch(`${BASE}/api/harnesses`);
  if (!res.ok) throw new Error(`GET /api/harnesses ${res.status}`);
  return res.json() as Promise<{ harnesses: Harness[] }>;
}

export async function getTasks() {
  const res = await fetch(`${BASE}/api/tasks`);
  if (!res.ok) throw new Error(`GET /api/tasks ${res.status}`);
  return res.json() as Promise<{ tasks: TaskRecord[] }>;
}

export async function getDbStatus() {
  const res = await fetch(`${BASE}/api/db/status`);
  if (!res.ok) throw new Error(`GET /api/db/status ${res.status}`);
  return res.json();
}

export const POLL_INTERVAL_MS = 250;
export const MAX_EMPTY_POLLS = 12;
