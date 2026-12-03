# Design Patterns per Frontend LIA — Liquid Glass

## Palette (dark theme profondo)
- bg: #0a0a0f (quasi nero con tinta blu)
- panel: rgba(20, 20, 30, 0.6) con backdrop-filter blur(20px)
- border: rgba(255, 255, 255, 0.08)
- accent: #6366f1 (indigo) con gradient a #8b5cf6 (violet) e #06b6d4 (cyan)
- text: #e2e8f0 (primario), #94a3b8 (secondario), #64748b (muto)
- glow: rgba(99, 102, 241, 0.3) per hover/active

## Liquid Glass (da liquidglass-tailwind + opaline)
- .glass-panel: backdrop-filter: blur(20px) saturate(1.5); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1);
- .glass-btn: backdrop-filter: blur(12px); background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; transition: all 0.2s ease; hover: background rgba(255,255,255,0.15), box-shadow 0 0 20px rgba(99,102,241,0.3);
- .glass-input: backdrop-filter: blur(8px); background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; focus: border-color accent, box-shadow 0 0 0 3px rgba(99,102,241,0.2);
- Specular highlight: ::before con linear-gradient(135deg, rgba(255,255,255,0.15) 0%, transparent 50%)

## Background animato
- Gradient mesh: radial-gradient multipli con colori accent, animati con @keyframes (slow drift)
- Opzionale: canvas three.js con particelle fluttuanti (punti luminosi)

## Layout
- Grid 3 colonne: 240px | 1fr | 280px (desktop), collapse a 1 colonna su mobile
- Banner: 1 riga, 36px, dismissible, glass panel
- Sidebar sinistra: glass panel, nav items con hover glow
- Chat area: messaggi con bolle (user: accent gradient, assistant: glass panel)
- Sidebar destra: pipeline metro con nodi animati

## Animazioni (motion-style, CSS)
- Ingresso messaggi: fade-in + slide-up (0.3s ease-out)
- Hover pulsanti: scale(1.02) + glow
- Pipeline nodi: pulse animation su stato attivo
- Sidebar collapse: width transition 0.3s

## Tipografia
- Font: Inter (Google Fonts) o system-ui fallback
- Heading: 600 weight, letter-spacing -0.02em
- Body: 400 weight, 1.6 line-height
- Mono: JetBrains Mono per code

## Effetti luce
- Glow su elementi attivi: box-shadow 0 0 20px rgba(accent, 0.4)
- Shimmer su loading: linear-gradient animato
- Gradient text per titoli: background-clip: text

## Componenti chiave
1. .app — grid layout glass
2. .system-banner — glass bar dismissible
3. .sidebar-left — glass panel con history
4. .sidebar-right — glass panel con pipeline
5. .messages — area chat scrollabile
6. .msg-user — bolla con gradient accent
7. .msg-ai — glass panel
8. .input-box — glass composer
9. .tool-line — glass chip per tool calls
10. .attached-file — glass chip per allegati
