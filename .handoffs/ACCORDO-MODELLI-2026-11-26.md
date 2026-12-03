# Accordo modelli — 2026-11-26 (decisione utente)

- **Amministrazione (solo qui Zen)**: modelli OpenCode Zen + muse-wonder (Muse) strutturano piani, scelgono ambienti, skill, repo, harness. Skill Karpathy.
- **Lavoro (solo NVIDIA)**: worker, reviewer, ricerca ed esecuzione delegata solo API NVIDIA (`nemotron-3.5-lightning-30b-a3b`, `nemotron-3.5-super-vl-120b-a12b`, `nemotron-3-ultra-550b-a55b`).
- **Rimosso**: Zen come subagenti del sistema di orchestrazione/delega. Council Zen disabilitato in `tools/frontend_loop_v5.py` (`zen_admin_only`); la review dei cicli è solo NVIDIA.
- **Giudice Muse**: resta solo dietro gate deterministici e budget (20/giorno), mai chiamato direttamente.
- Stato DB verificato oggi: tutti i modelli `opencode/*` con `attivo=0`, solo i 3 NVIDIA con `attivo=1`.
