# Report aggiornamento graphify LIA - $(date '+%Y-%m-%d %H:%M:%S')

Inizio rigenerazione grafo con esclusioni backup e aggiunta nodi Chroma.
## Verifica orchestratore (2026-11-23)
- graphify update: 1.972/3.002 -> 2.439 nodi / 3.449 archi.
- Nodi collezioni Chroma aggiunti con merge-graphs (conteggi reali da chroma.sqlite3): 14 nodi collection:*, totale grafo 2.457 nodi / 3.505 archi, 288 comunita', GRAPH_REPORT.md e graph.html rigenerati.
- Presenti: council (17 nodi), amministratore (25), gestione_contesto (1), collection:* (14).
- Residuo noto: 104 nodi backup_cycle_* — la re-estrazione completa --code-only li elimina ma perde i nodi semantici/documentali (924 nodi soli), quindi tenuto il grafo completo; creato .graphifyignore cosi' la prossima estrazione completa li esclude senza perdere altro.
- Collezioni (doc): vault_eventi 12057, vault_grafo 8162, vault_ext_esl_islp 3663, vault_graphify 2669, vault_ext_chroma_datasets 2323, vault_skill_repo 455, vault_repo 342, vault_skill 155, vault_obsidian_v2 65, vault_obsidian_canonico 65, vault_instagram 12, vault_youtube_test 2, vault_instagram_test 2, vault_lessico 0.
