# LOOP-A Metodo 2 — Report Esecuzione

**Stato**: IN_CORSO  
**Inizio**: 2026-11-25  
**Brief**: `/Users/apple/Desktop/LIA/.handoffs/LOOP-A-metodo-brief2.md`

---

## 1. Collega registrazione (record_screen + extract_frames → review)

**Target**: `tools/frontend_loop_v5.py` — flusso ciclo dopo screenshot after

- [ ] Modifica `review_against_design_rules` per accettare parametro opzionale `frames`
- [ ] Dopo `take_screenshot(f"after_{cycle_num}")`, chiama `record_screen(...)`
- [ ] Chiama `extract_frames_from_video(...)` sul video
- [ ] Passa i frame alla review (includili nel prompt)
- [ ] Gestione errori: log e prosegui, mai crash del ciclo

**Punti codice esatti**:
- `record_screen` definita riga ~848
- `extract_frames_from_video` definita riga ~931
- Flusso ciclo: dopo Step 6 (screenshot after), prima Step 7 (design_review)

---

## 2. Fix etichette tool-name (CSS)

**File**: `frontend/src/styles.css`

**Regole da aggiungere/modificare**:
- `.tool-line .tool-name` → `white-space: nowrap; flex-shrink: 0;`
- `.tool-line` → `min-width: 0;`
- `.tool-title` → `flex: 1; min-width: 0;` (se non presente)

**Stato attuale (riga 917-952)**:
```css
.tool-line {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  ...
}
.tool-name {
  flex-shrink: 0;
  white-space: nowrap;
  ...
}
.tool-title {
  flex: 1;
  min-width: 0;
  ...
}
```

**Verifica**: Le regole `white-space: nowrap; flex-shrink: 0;` su `.tool-name` e `min-width: 0;` su `.tool-line` sono **già presenti**. Il fix potrebbe essere già applicato.

---

## 3. Gate 13005 — Review DESIGN_RULES

**Dati**:
- Pixel diff: 7,066% (watcher)
- Test frontend: 16/16 verdi (`node --test test/frontend-loop-gate.test.js test/frontend-bubbles.test.js`)
- Screenshot: `before_13005.png` / `after_13005.png`
- Modifica: `.input-box` bordo/padding/focus

**Criteri KEEP**:
- Rubric ≥ 4/5
- Nessun divieto violato (D1-D10)
- Pixel diff > 2% ✓
- Test passano ✓

**Reviewer model**: Diverso da `opencode/iceman-free` (worker 13005)

**Verdetto atteso**: KEEP

**Rollback se ROLLBACK**: Solo hunk 13005 in `styles.css` (bordo 2px→1px var(--border), padding/gap/focus-ring ai valori pre-13005)

---

## 4. Verifiche finali

- [ ] `python3 -m py_compile tools/frontend_loop_v5.py`
- [ ] Test frontend node (16/16 o più)
- [ ] Screenshot verifica etichette (se possibile)

---

## 5. Report finale

Da aggiornare a completamento con:
- Recording collegata (punti esatti codice)
- Fix etichette (regole modificate / già corrette)
- Verdetto 13005 (KEEP/ROLLBACK + punteggio reviewer + modello usato)
- Esiti test (conteggi reali)