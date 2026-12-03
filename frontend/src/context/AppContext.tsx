import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from 'react';
import {
  postTask,
  getEvents,
  getHarnesses,
  getTasks,
  getDbStatus,
  POLL_INTERVAL_MS,
  MAX_EMPTY_POLLS
} from '../lib/api';

export type Theme = 'dark' | 'light' | 'auto';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  taskId: string;
  harness?: string;
  status?: 'running' | 'completed' | 'failed' | 'queued';
  createdAt: number;
}

export interface Toast {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

interface AppState {
  sessionId: string;
  theme: Theme;
  focusHighlight: boolean;
  harnesses: any[];
  tasks: any[];
  messages: Record<string, Message[]>;
  lastSeq: number;
  runningTaskId: string | null;
  contextPct: number;
  activeTaskId: string | null;
  toasts: Toast[];
  commandOpen: boolean;
  dbStatus: any;
  loading: boolean;
}

interface AppActions {
  setSessionId: (sid: string) => void;
  setTheme: (t: Theme) => void;
  toggleFocusHighlight: () => void;
  addToast: (t: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
  openCommand: () => void;
  closeCommand: () => void;
  setActiveTask: (id: string | null) => void;
  submitTask: (task: string) => Promise<void>;
  fetchTasks: () => Promise<void>;
  fetchHarnesses: () => Promise<void>;
  fetchDbStatus: () => Promise<void>;
}

interface AppContextType extends AppState, AppActions {}

const AppContext = createContext<AppContextType | null>(null);

function resolveTheme(theme: Theme): 'dark' | 'light' {
  if (theme === 'auto') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return theme;
}

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', resolveTheme(theme));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const storedSid = localStorage.getItem('lia-session-id');
  const [state, setState] = useState<AppState>({
    sessionId: storedSid || 'lia_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    theme: ((localStorage.getItem('lia-theme') as Theme) || 'dark'),
    focusHighlight: localStorage.getItem('lia-focus-highlight') !== 'false',
    harnesses: [],
    tasks: [],
    messages: {},
    lastSeq: 0,
    runningTaskId: null,
    contextPct: 0,
    activeTaskId: null,
    toasts: [],
    commandOpen: false,
    dbStatus: null,
    loading: true
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const patch = useCallback((next: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => {
    setState(s => ({ ...s, ...(typeof next === 'function' ? next(s) : next) }));
  }, []);

  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const emptyPolls = useRef(0);
  const streamMessageId = useRef<Record<string, string>>({});

  const addToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
    patch({ toasts: [...state.toasts, { ...t, id }] });
    setTimeout(() => {
      patch({ toasts: state.toasts.filter(x => x.id !== id) });
    }, t.kind === 'error' ? 8000 : 4000);
  }, [state.toasts, patch]);

  const removeToast = useCallback((id: string) => {
    patch({ toasts: state.toasts.filter(x => x.id !== id) });
  }, [state.toasts, patch]);

  const setTheme = useCallback((t: Theme) => {
    patch({ theme: t });
    localStorage.setItem('lia-theme', t);
    applyTheme(t);
  }, [patch]);

  const toggleFocusHighlight = useCallback(() => {
    patch(s => ({ focusHighlight: !s.focusHighlight }));
  }, [patch]);

  const setSessionId = useCallback((sid: string) => {
    patch({ sessionId: sid, lastSeq: 0, runningTaskId: null, activeTaskId: null, messages: {} });
    localStorage.setItem('lia-session-id', sid);
    streamMessageId.current = {};
  }, [patch]);

  const setActiveTask = useCallback((id: string | null) => patch({ activeTaskId: id }), [patch]);

  const openCommand = useCallback(() => patch({ commandOpen: true }), [patch]);
  const closeCommand = useCallback(() => patch({ commandOpen: false }), [patch]);

  const fetchHarnesses = useCallback(async () => {
    try {
      const data = await getHarnesses();
      patch({ harnesses: data.harnesses || [] });
    } catch (e) {
      console.error('[harnesses]', e);
    }
  }, [patch]);

  const fetchDbStatus = useCallback(async () => {
    try {
      const data = await getDbStatus();
      patch({ dbStatus: data });
    } catch (e) {
      console.error('[db/status]', e);
    }
  }, [patch]);

  const fetchTasks = useCallback(async () => {
    try {
      const data = await getTasks();
      patch({ tasks: data.tasks || [] });
    } catch (e) {
      console.error('[tasks]', e);
    }
  }, [patch]);

  const submitTask = useCallback(async (task: string) => {
    const sid = state.sessionId;
    try {
      const res = await postTask(task, sid);
      const taskId: string = res.taskId;
      patch(s => ({
        runningTaskId: taskId,
        activeTaskId: taskId,
        messages: {
          ...s.messages,
          [taskId]: [
            ...(s.messages[taskId] || []),
            { id: 'msg_' + Date.now(), role: 'user', content: task, taskId, createdAt: Date.now() }
          ]
        }
      }));
      addToast({ kind: 'success', title: 'Task inviato', detail: taskId });
      emptyPolls.current = 0;
    } catch (e: any) {
      addToast({ kind: 'error', title: 'Invio task fallito', detail: String(e && e.message ? e.message : e) });
    }
  }, [state.sessionId, addToast]);

  const tick = useCallback(async () => {
    const s = stateRef.current;
    let data: any;
    try {
      data = await getEvents(s.sessionId, s.lastSeq);
    } catch (e) {
      console.error('[events]', e);
      return;
    }
    const { events = [] } = data;

    patch(st => {
      const nextMessages = { ...st.messages };
      let nextSeq = st.lastSeq;
      let nextRunning = st.runningTaskId;

      for (const ev of events) {
        const { event, d } = ev;
        const tid = (d && d.taskId) ? d.taskId : st.activeTaskId;
        if (!tid) continue;
        if (!nextMessages[tid]) nextMessages[tid] = [];
        if (typeof ev.seq === 'number' && ev.seq > nextSeq) nextSeq = ev.seq;

        switch (event) {
          case 'user':
            nextMessages[tid].push({
              id: 'ev_' + ev.seq,
              role: 'user',
              content: d.text || '',
              taskId: tid,
              createdAt: Date.now()
            });
            break;
          case 'token': {
            const delta = d.delta || '';
            let assistant = nextMessages[tid].find(m => m.role === 'assistant' && m.status === 'running');
            if (!assistant) {
              assistant = {
                id: 'msg_' + Date.now(),
                role: 'assistant',
                content: '',
                taskId: tid,
                harness: d.harness,
                status: 'running',
                createdAt: Date.now()
              };
              nextMessages[tid].push(assistant);
              streamMessageId.current[tid] = assistant.id;
            }
            assistant.content += delta;
            break;
          }
          case 'done':
          case 'finish': {
            const assistant = nextMessages[tid].find(m => m.role === 'assistant' && m.status === 'running');
            if (assistant) assistant.status = 'completed';
            nextRunning = null;
            if (d.summary) {
              nextMessages[tid].push({
                id: 'sum_' + Date.now(),
                role: 'system',
                content: 'Sintesi: ' + d.summary,
                taskId: tid,
                createdAt: Date.now()
              });
            }
            addToast({ kind: 'success', title: 'Task completato', detail: tid });
            break;
          }
          case 'error': {
            const assistant = nextMessages[tid].find(m => m.role === 'assistant' && m.status === 'running');
            if (assistant) assistant.status = 'failed';
            nextRunning = null;
            addToast({ kind: 'error', title: 'Task fallito', detail: d.message || String(d) });
            break;
          }
          case 'status': {
            nextMessages[tid].push({
              id: 'stat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 4),
              role: 'system',
              content: d.text || '',
              taskId: tid,
              createdAt: Date.now()
            });
            break;
          }
          case 'context':
            patch({ contextPct: d.pct ?? 0 });
            break;
          case 'harness':
            if (tid === st.activeTaskId) {
              const assistant = nextMessages[tid].find(m => m.role === 'assistant' && m.status === 'running');
              if (assistant) assistant.harness = d.harness;
            }
            break;
        }
      }

      return { lastSeq: nextSeq, runningTaskId: nextRunning, messages: nextMessages };
    });

    if (events.length === 0 && !s.runningTaskId) {
      emptyPolls.current += 1;
      if (emptyPolls.current >= MAX_EMPTY_POLLS) {
        if (pollTimer.current) { clearInterval(pollTimer.current); pollTimer.current = null; }
        emptyPolls.current = 0;
      }
    } else {
      emptyPolls.current = 0;
    }
  }, [addToast, patch]);

  const ensurePolling = useCallback(() => {
    if (pollTimer.current !== null) return;
    pollTimer.current = setInterval(tick, POLL_INTERVAL_MS);
  }, [tick]);

  const stopPolling = useCallback(() => {
    if (pollTimer.current !== null) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
    emptyPolls.current = 0;
  }, []);

  useEffect(() => {
    applyTheme(state.theme);
  }, [state.theme]);

  useEffect(() => {
    fetchHarnesses();
    fetchDbStatus();
    fetchTasks();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (state.theme === 'auto') applyTheme('auto'); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [fetchHarnesses, fetchDbStatus, fetchTasks, state.theme]);

  useEffect(() => {
    patch({ loading: false });
  }, [patch]);

  useEffect(() => {
    if (state.runningTaskId) ensurePolling(); else stopPolling();
  }, [state.runningTaskId, ensurePolling, stopPolling]);

  useEffect(() => {
    if (state.runningTaskId) return;
    const t = setInterval(fetchTasks, 2000);
    return () => clearInterval(t);
  }, [fetchTasks, state.runningTaskId]);

  const ctx: AppContextType = {
    ...state,
    setSessionId,
    setTheme,
    toggleFocusHighlight,
    addToast,
    removeToast,
    openCommand,
    closeCommand,
    setActiveTask,
    submitTask,
    fetchTasks,
    fetchHarnesses,
    fetchDbStatus
  };

  return <AppContext.Provider value={ctx}>{children}</AppContext.Provider>;
}

export const useApp = (): AppContextType => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve essere usato dentro AppProvider');
  return ctx;
};
