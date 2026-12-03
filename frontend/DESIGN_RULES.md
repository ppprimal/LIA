# DESIGN_RULES — Checklist Operativa Restyling LIA

> **Fonte**: Fusione stop-slop (8 regole) + Hallmark (21 temi, 57 gate) + taste-skill (art direction + house style + look-and-fix loop) + Impeccable (/audit /critique /polish) + Anthropic frontend-design + 13 riferimenti DESIGN_REFS
> **Applicabilità**: Ogni ciclo del frontend_loop_v5.py deve passare questa rubric prima di tenere le modifiche
> **Soglia minima**: 4.0/5.0 su media pesata | Diff pixel > 2% | Test frontend verdi

---

## ⛔ DIVIETI ASSOLUTI (Hard Blocks — auto-reject se presenti)

| # | Regola | Origine | Verifica Automatica |
|---|--------|---------|---------------------|
| D1 | **Niente gradienti viola/blu/magenta** su testo, bordi, background | stop-slop #1, DESIGN_REFS 11/13 | `grep -r "linear-gradient.*(purple\|violet\|magenta\|#8b5cf6\|#a855f7\|#d946ef)"` |
| D2 | **Niente glassmorphism / backdrop-blur** pesante (bg opacity < 0.8 + blur > 4px) | stop-slop #2, DESIGN_REFS 10/13 | `grep -r "backdrop-filter\|backdrop-filter.*blur\([5-9]\|[1-9][0-9]\)" ` |
| D3 | **Niente hover:scale / translateY + box-shadow combo** su card/interactive | stop-slop #3, DESIGN_REFS 10/13 | `grep -r "hover:scale\|hover:translate-y.*shadow\|transform.*scale.*shadow"` |
| D4 | **Niente emoji come icone UI** (solo lucide/heroicons/tabler SVG inline) | stop-slop #4, DESIGN_REFS 11/13 | `grep -r "[\u{1F300}-\u{1FAFF}]" --include="*.tsx" --include="*.css"` |
| D5 | **Niente pill decorative / badge arrotondati** per stati non critici | stop-slop #5, DESIGN_REFS 12/13 | `grep -r "rounded-full\|rounded-\[9999px\]\|badge.*px-2.*py-0.5"` |
| D6 | **Niente glow/neon/ombra colorata** (box-shadow con colore non neutro) | stop-slop #6, DESIGN_REFS 10/13 | `grep -r "shadow-.*\(purple\|blue\|pink\|cyan\|#8b5cf6\|#06b6d4\)"` |
| D7 | **Niente statistiche/metriche fake** in UI (es. "1M+ users", "99.9% uptime") | stop-slop #7, DESIGN_REFS 9/13 | `grep -r "1M+\|99\.9%\|\d+[KMB]+\s*users\|fake.*stat"` |
| D8 | **Niente 3+ card identiche in fila** (features grid, stats row) | stop-slop #8, DESIGN_REFS 11/13 | Visual review: max 2 card same layout per viewport |
| D9 | **Niente gradient text** su heading/title (text-transparent bg-gradient) | Hallmark, DESIGN_REFS 11/13 | `grep -r "bg-gradient.*text-transparent\|bg-clip-text.*gradient"` |
| D10 | **Niente motion "delight" non funzionale** (particelle, wave, confetti, cursor trail) | taste-skill, DESIGN_REFS 10/13 | `grep -r "animate-.*particle\|cursor-trail\|confetti"` |

---

## ✅ OBBLIGHI (Must-Have — pena reject se assenti)

| # | Regola | Origine | Verifica |
|---|--------|---------|----------|
| O1 | **Gerarchia tipografica netta**: max 5 livelli (H1-H3, body, caption, mono), scale ratio ≤ 1.5 | taste-skill, DESIGN_REFS 13/13 | Token check: `--text-xs` `--text-sm` `--text-base` `--text-lg` `--text-xl` `--text-2xl` `--text-3xl` max |
| O2 | **Whitespace intenzionale**: spacing system 4px base, scale [4,8,12,16,24,32,48]; no valori arbitari | DESIGN_REFS 13/13 | `grep -r "p-[3579]\|m-[3579]\|gap-[3579]\|space-y-[3579]"` → reject |
| O3 | **Bordi crisp 1px**: `border` / `border-[color]` solo neutri (--border, --muted-foreground/20), no shadow come border | DESIGN_REFS 11/13 | `grep -r "border-2\|border-\[2px\]\|shadow.*border"` |
| O4 | **Una sola idea visiva per schermata**: un focus primario, tutto il resto supporta | taste-skill, DESIGN_REFS 11/13 | Visual review: conta "visual anchors" per route |
| O5 | **Densità da app di lavoro vera**: table row ≤ 44px, card padding ≤ 16px, toolbar height ≤ 40px | DESIGN_REFS 12/13 | Misura su screenshot 1400×900 |
| O6 | **Motion solo funzionale**: duration ≤ 200ms, easing `cubic-bezier(0.2, 0.8, 0.2, 1)` o `ease-out`, `prefers-reduced-motion` respected | taste-skill, DESIGN_REFS 10/13 | `grep -r "transition.*[3-9][0-9][0-9]ms\|transition-all\|animate-"` |
| O7 | **Palette: neutro scuro + 1 solo accento semantico** (--primary per CTA, --success/--warning/--destructive per stati) | DESIGN_REFS 13/13 | Conteggio colori unici in `--primary` `--accent` → max 1 non-semantico |
| O8 | **Accessibilità WCAG AA**: contrast ratio ≥ 4.5:1 (testo), ≥ 3:1 (UI), focus visible 2px offset | antislop-ui, anti-ui-slop | `npm run test:a11y` o axe-core check |
| O9 | **Componenti composti, non duplicati**: usa Radix/shadcn primitives, no reimplementazione | shadcn/ui, radix-ui | `grep -r "className.*rounded.*border.*bg.*p-"` → suggest composition |
| O10 | **Zero decorative elements**: ogni pixel ha funzione (informazione, azione, navigazione, feedback) | taste-skill, Arc.net pattern | Visual audit: conta elementi non cliccabili/non informativi |

---

## 📊 RUBRIC DI REVIEW (Punteggio 1-5 per criterio, media pesata)

| Criterio | Peso | Descrizione | Soglia Tenere Modifica |
|----------|------|-------------|------------------------|
| **Leggibilità** | 25% | Contrasto, line-height, font-size, misura colonna ≤ 75ch, no all-caps body | ≥ 4.0 |
| **Gerarchia** | 25% | Heading structure, visual weight, focal point chiaro, scanning pattern F/Z | ≥ 4.0 |
| **Densità** | 20% | Information density appropriata per task (non marketing), whitespace funzionale | ≥ 3.5 |
| **Coerenza** | 15% | Token usage, component patterns, motion language, palette adherence | ≥ 4.0 |
| **Identità** | 15% | "Sembra LIA" non generico, personalità attraverso scelte non ornamenti | ≥ 3.5 |

**SOGLIA GLOBALE**: Media pesata ≥ **4.0 / 5.0**  
**CONDIZIONI AGGIUNTIVE**: Diff pixel > 2% vs baseline | `npm run test` exit 0 | Nessun DIVIETO ASSOLUTO violato

### Calcolo Punteggio
```
Score = (Leggibilità×0.25) + (Gerarchia×0.25) + (Densità×0.20) + (Coerenza×0.15) + (Identità×0.15)
```

### Esempio Scheda Review (cycle_N.json)
```json
{
  "cycle": 3,
  "direction_card": "card_07_typography_hierarchy",
  "screenshots": {"before": "cycle_03_before.png", "after": "cycle_03_after.png"},
  "pixel_diff_pct": 3.2,
  "tests_passed": true,
  "review": {
    "reviewer": "zen-3b",
    "scores": {"leggibilità": 4.5, "gerarchia": 4.0, "densità": 3.5, "coerenza": 4.5, "identità": 4.0},
    "weighted_score": 4.1,
    "verdict": "KEEP",
    "notes": "Heading scale improved, card density better. One minor: button focus ring 1px→2px needed."
  },
  "action": "kept"
}
```

---

## 🎴 DIRECTION CARDS (da INDEX.md — mai due cicli uguali di fila)

| ID | Titolo | Focus | Palette | Tipografia | Composizione |
|----|--------|-------|---------|------------|--------------|
| card_01 | Sidebar Navigation Density | Linear/GitHub | --muted borders | Inter compact | Collapsible panels |
| card_02 | Hero → Dashboard Transition | Vercel/Arc | --primary only | Clamp heading | Asymmetric layout |
| card_03 | Table/Data Density | GitHub/Supabase | Semantic only | Mono 13px | Row height 40px |
| card_04 | Command Palette UX | Raycast/Cron | --accent focus | SF Pro/Inter | Centered modal |
| card_05 | Form/Input System | shadcn/Notion | --ring focus | Label 13px | Inline validation |
| card_06 | Empty/Loading States | Linear/Stripe | --muted fg | Body 15px | Actionable CTA |
| card_07 | Typography Hierarchy | Arc/Figma | Neutral only | Scale 1.25 | 5 levels max |
| card_08 | Motion Language | Raycast/Vercel | None | N/A | 150ms ease-out |
| card_09 | Color Token Audit | All refs | 1 accent + semantic | N/A | CSS vars only |
| card_10 | Accessibility Pass | WCAG + antislop | High contrast | Relative units | Focus visible |

**Regola rotazione**: `used_cards` array in stato loop, `next_card = shuffle(remaining).pop()`

---

## 🔄 LOOK-AND-FIX LOOP (per ciclo)

1. **PICK** direction card da INDEX.md (non usata ciclo precedente)
2. **IMPLEMENT** incremento VISIBILE coerente con card (min 1 file modificato, max 5)
3. **CAPTURE** screenshot before/after (Playwright 1400×900 + 900×700)
4. **REVIEW** contro DESIGN_RULES con modello diverso dall'esecutore:
   - Rotazione: `zen-3b` → `nvidia-main` → `council` (se score 3.5-4.0)
5. **DECIDE**:
   - `KEEP` se: weighted_score ≥ 4.0 **E** pixel_diff > 2% **E** tests pass **E** no DIVIETI
   - `ROLLBACK` altrimenti (git checkout -- .)
6. **LOG** card usata, punteggi, verdict in `cycle_N.json`

---

## 🛡️ GATE DI SICUREZZA (pre-commit nel loop)

```bash
# Eseguito automaticamente da frontend_loop_v5.py prima di review
npm run lint          # ESLint + Prettier
npm run typecheck     # tsc --noEmit
npm run test          # Vitest/Playwright
npm run test:a11y     # axe-core (se configurato)
# Custom checks:
node scripts/check-design-rules.js  # Verifica DIVIETI ASSOLUTI via regex
node scripts/pixel-diff.js          # Confronta screenshot before/after
```

---

## 📝 NOTE OPERATIVE

- **Path regole**: `frontend/DESIGN_RULES.md` (questo file) — riferimento unico per loop e review
- **Path galleria**: `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/DESIGN_REFS/` — solo lettura
- **Path cicli**: `frontend/loop-cycles/cycle_N.json` — uno per ciclo
- **Modelli review**: Configurati in `tools/frontend_loop_v5.py` sezione `REVIEW_MODELS`
- Nessun harness esterno aggiuntivo nel frontend LIA.
- **Rollback**: Sempre `git checkout -- .` su working tree, mai `git reset --hard` (preserva history)

---

*Generato 2026-11-24 da Tranche 1 brief | Fonte: stop-slop + Hallmark + taste-skill + 13 DESIGN_REFS*