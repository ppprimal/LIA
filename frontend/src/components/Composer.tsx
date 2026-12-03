import { useApp } from '../context/AppContext';
import { useState, useRef, useEffect } from 'react';
import styles from './Composer.module.css';

export function Composer() {
  const { submitTask } = useApp();
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }, [text]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t && !file) return;
    submitTask(t || '(allegato file)');
    setText('');
    setFile(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  return (
    <form className={styles.root} onSubmit={handleSubmit} aria-label="Compositore messaggi">
      <div className={styles.inner}>
        <textarea
          ref={textareaRef}
          className={styles.textarea}
          placeholder="Scrivi un task… (Enter invia, Shift+Enter a capo)"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) e.preventDefault();
          }}
          spellCheck={false}
        />
        {file && (
          <div className={styles.fileChip}>
            {file.name} · {Math.round(file.size / 1024)} KB
            <button type="button" className={styles.remove} onClick={() => setFile(null)} aria-label="Rimuovi allegato">×</button>
          </div>
        )}
        <input type="file" className={styles.fileInput} onChange={e => setFile(e.target.files?.[0] || null)} aria-label="Allega file" />
        <button type="submit" className={styles.send} disabled={!text.trim() && !file} aria-label="Invia">
          Invia
        </button>
      </div>
    </form>
  );
}
