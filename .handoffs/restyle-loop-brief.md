# Brief: loop di restyling grafico LIA — stop-slop, galleria di riferimenti, look-and-fix

Obiettivo utente: il frontend di LIA è "osceno". LIA deve andare in LOOP sul restyling ispirandosi a siti/harness esteticamente forti e di tendenza, con verifica visiva a ogni ciclo. Prima la preparazione (questo brief), poi il loop riparte sotto Amministratore.

## Fonti fondamentali (verificate dall'orchestratore, da scaricare/studiare)
Regole e metodo:
- stop-slop (hardikpandya/stop-slop): 8 regole anti-slop, divieti UI (pill ovunque, glow viola/magenta, card a cascata senza scopo, statistiche finte, emoji-icone).
- Hallmark (Nutlope/hallmark): 21 temi, 57 "slop-test gates" da usare come checklist di review.
- taste-skill (Leonxlnx/taste-skill, design-taste-frontend): art direction da galleria curata + house style senza ornamenti + loop look-and-fix su screenshot a più larghezze con rubric. È IL pattern da seguire.
- Impeccable (Paul Bakaus): comandi /audit /critique /polish per la review.
- Anthropic frontend-design skill: direzione estetica esplicita prima del codice.
- antislop-ui (miqdadbadjuber/anti-slop) e anti-ui-slop (github/awesome-copilot): regole UI + WCAG.
Repo/sistemi da cui prendere pattern (non copiare codice a caso, estrarre principi):
- shadcn/ui, radix-ui/primitives, cmdk (palette comandi), sonner (toast), magic-ui (motion sobrio), Awesome DESIGN.md (design system file di brand noti), UI/UX Pro Max Skill, Open Design.

## Tranche 1 — preparazione (questo task)
1. Galleria riferimenti: crea /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/DESIGN_REFS/ e scarica screenshot (Playwright, 1400x900 e 900x700) di almeno 12 superfici di tendenza: es. linear.app, vercel.com, raycast.com, arc.net, app di harness/agent note (pagine pubbliche), 2-3 vincitori Awwwards recenti, dashboard shadcn di esempio. Solo ispirazione interna. In DESIGN_REFS/INDEX.md: per ognuno URL, data, cosa copiare (layout, tipografia, palette, densità, motion) e cosa NON copiare.
2. Regole: scrivi frontend/DESIGN_RULES.md (o backend/amministratore/design-rules.md, scegli e motiva): fusione delle fonti sopra in checklist operativa italiana: divieti assoluti (già attivi: no gradienti viola/blu, no glassmorphism, no hover:scale, no emoji-icone, no pill decorative, no glow neon, no statistiche finte, no tre card identiche), obblighi (gerarchia tipografica netta, whitespace intenzionale, bordi crisp, una sola idea visiva per schermata, densità da app di lavoro vera, motion solo funzionale), rubric di review con punteggio (leggibilità, gerarchia, densità, coerenza, identità) e soglia per tenere una modifica.
3. Patch del loop (tools/frontend_loop_v5.py): ogni ciclo deve (a) pescare una "direction card" da INDEX.md (idea, composizione, palette, tipografia — mai due cicli di fila la stessa), (b) implementare un incremento VISIBILE coerente con la card, (c) screenshot prima/dopo (Playwright come ora), (d) review contro DESIGN_RULES con modello diverso dall'esecutore (rotazione Zen/NVIDIA; Council sui casi dubbi; giudice Muse solo via gate+budget 20/giorno), (e) tenere solo se: review >= soglia rubric, diff pixel >2%, test frontend verdi; altrimenti rollback esistente. Registra card usata e punteggi nel cycle_N.json.
4. Test: frontend-loop-gate + bubbles verdi; syntax check; un ciclo di PROVA a secco (dry-run documentato nel report, senza tenere modifiche se la review non passa).

## Vincoli
- Mai riavviare server LIA né il loop launchctl (riavvia solo l'orchestratore): a fine tranche scrivi nel report "pronto per riavvio loop" e fermati.
- Niente install sul disco interno: screenshot e asset su OMEGA.
- Report incrementale subito: .handoffs/restyle-loop-report.md con elenco riferimenti scaricati (file presenti), regole create, patch applicate, esito ciclo di prova.
