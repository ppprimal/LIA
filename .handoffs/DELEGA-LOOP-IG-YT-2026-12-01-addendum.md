# Addendum delega loop IG+YT — archivio YouTube gia esistente

Per la Fase 4 (YouTube) parti da `~/Downloads/archivio_social/youtube/`:
- `transcript_status.jsonl`: 302 video, 259 ok, 43 errori (sottotitoli assenti).
- `transcripts/`: 558 file (.txt/.json per id video).
Indicizza QUESTE trascrizioni (SQLite + Markdown + Chroma `vault_youtube`)
prima di tentare nuove enumerazioni della playlist. I 43 errori sono
`bloccati: no_transcript`, non ritentare in loop. Non cancellare nulla.
