"""Test dell'indice locale dei salvati Instagram."""

import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import ig_index  # noqa: E402


def _post(code="AAA111bbbCC", **kw):
    base = {
        "code": code,
        "pk": "123",
        "media_type": 2,
        "taken_at": int(dt.datetime(2026, 11, 27, 10, 0).timestamp()),
        "owner": "palumb_boss",
        "caption": "Claude Code e il file CLAUDE.md: cosa ha detto davvero Boris Cherny",
        "like_count": 42,
        "thumb": "https://example.invalid/t.jpg",
        "video_url": "https://example.invalid/v.mp4",
    }
    base.update(kw)
    return base


class TestIndex(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "ig.sqlite"
        self.conn = ig_index.connect(self.db)

    def tearDown(self):
        self.conn.close()
        self.tmp.cleanup()

    def test_ingest_e_stats(self):
        n = ig_index.ingest(self.conn, [_post(), _post("BBB222cccDD", media_type=1, video_url=None)])
        self.assertEqual(n, 2)
        s = ig_index.stats(self.conn)
        self.assertEqual(s["totale"], 2)
        self.assertEqual(s["per_tipo"]["video"], 1)
        self.assertEqual(s["per_tipo"]["immagine"], 1)

    def test_ingest_ignora_senza_code(self):
        self.assertEqual(ig_index.ingest(self.conn, [{"caption": "x"}]), 0)

    def test_upsert_non_perde_owner(self):
        ig_index.ingest(self.conn, [_post()])
        ig_index.ingest(self.conn, [_post(owner=None, caption="nuova didascalia")])
        row = ig_index.resolve(self.conn, "AAA111bbbCC")
        self.assertEqual(row["owner"], "palumb_boss")
        self.assertEqual(row["caption"], "nuova didascalia")

    def test_resolve_formati(self):
        ig_index.ingest(self.conn, [_post()])
        refs = [
            "https://www.instagram.com/p/AAA111bbbCC/",
            "https://www.instagram.com/reel/AAA111bbbCC/?igsh=abc",
            "https://instagram.com/reels/AAA111bbbCC",
            "https://www.instagram.com/tv/AAA111bbbCC/",
            "ig:AAA111bbbCC",
            "AAA111bbbCC",
        ]
        for ref in refs:
            self.assertEqual(ig_index.resolve(self.conn, ref)["code"], "AAA111bbbCC", ref)

    def test_resolve_sconosciuto(self):
        self.assertIsNone(ig_index.resolve(self.conn, "https://www.instagram.com/p/ZZZZZZZZZZZ/"))
        self.assertIsNone(ig_index.resolve(self.conn, "non un link"))

    def test_extract_shortcodes_multipli_e_dedupe(self):
        testo = (
            "guarda https://www.instagram.com/reel/AAA111bbbCC/ e anche "
            "https://www.instagram.com/p/BBB222cccDD/ e di nuovo /reel/AAA111bbbCC/"
        )
        self.assertEqual(ig_index.extract_shortcodes(testo), ["AAA111bbbCC", "BBB222cccDD"])

    def test_search_and(self):
        ig_index.ingest(
            self.conn,
            [
                _post(),
                _post("BBB222cccDD", caption="Ricetta pasta e pomodoro", owner="altro"),
            ],
        )
        self.assertEqual([p["code"] for p in ig_index.search(self.conn, "claude code")], ["AAA111bbbCC"])

    def test_search_fallback_or(self):
        ig_index.ingest(self.conn, [_post()])
        self.assertEqual([p["code"] for p in ig_index.search(self.conn, "claude parola-che-non-esiste")], ["AAA111bbbCC"])

    def test_search_filtri(self):
        ig_index.ingest(
            self.conn,
            [
                _post(),
                _post("BBB222cccDD", media_type=1, owner="altro", caption="claude code guida"),
            ],
        )
        self.assertEqual(len(ig_index.search(self.conn, "claude code")), 2)
        self.assertEqual(len(ig_index.search(self.conn, "claude code", owner="@palumb_boss")), 1)
        self.assertEqual(len(ig_index.search(self.conn, "claude code", media_type=1)), 1)
        self.assertEqual(ig_index.search(self.conn, "claude code", days=1), [])

    def test_search_vuota(self):
        ig_index.ingest(self.conn, [_post()])
        self.assertEqual(ig_index.search(self.conn, "   "), [])

    def test_card_contiene_metadati(self):
        ig_index.ingest(self.conn, [_post()])
        testo = ig_index.card(ig_index.resolve(self.conn, "AAA111bbbCC"))
        self.assertIn("https://www.instagram.com/p/AAA111bbbCC/", testo)
        self.assertIn("@palumb_boss", testo)
        self.assertIn("video", testo)
        self.assertIn("2026-11-27", testo)
        self.assertIn("Claude Code", testo)

    def test_card_autore_assente(self):
        ig_index.ingest(self.conn, [_post(owner=None, caption="")])
        testo = ig_index.card(ig_index.resolve(self.conn, "AAA111bbbCC"))
        self.assertIn("autore non disponibile", testo)
        self.assertIn("(nessuna didascalia)", testo)

    def test_context_block(self):
        ig_index.ingest(self.conn, [_post(), _post("BBB222cccDD", caption="claude code secondo")])
        blocco = ig_index.context_block(ig_index.search(self.conn, "claude code"))
        self.assertTrue(blocco.startswith("CONTESTO INSTAGRAM"))
        self.assertIn("[1]", blocco)
        self.assertIn("[2]", blocco)

    def test_media_senza_url(self):
        ig_index.ingest(self.conn, [_post(thumb=None, video_url=None)])
        self.assertIsNone(ig_index.thumb(self.conn, "AAA111bbbCC"))
        self.assertIsNone(ig_index.media(self.conn, "AAA111bbbCC"))

    def test_fts_ignora_accenti(self):
        ig_index.ingest(self.conn, [_post(caption="Perché il modello sbaglia")])
        self.assertEqual([p["code"] for p in ig_index.search(self.conn, "perche")], ["AAA111bbbCC"])

    def test_permalink(self):
        self.assertEqual(ig_index.permalink("X"), "https://www.instagram.com/p/X/")

    def test_cli_build_resolve(self):
        import subprocess
        import os

        src = Path(self.tmp.name) / "posts.json"
        src.write_text(__import__("json").dumps([_post()]))
        env = dict(os.environ)
        env["LIA_IG_DB"] = str(self.db)
        env["PYTHONPATH"] = str(Path(__file__).resolve().parents[1])
        r = subprocess.run(
            [sys.executable, str(Path(__file__).resolve().parents[1] / "ig_index.py"), "build", "--source", str(src)],
            capture_output=True, text=True, env=env,
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        r2 = subprocess.run(
            [sys.executable, str(Path(__file__).resolve().parents[1] / "ig_index.py"), "resolve", "AAA111bbbCC", "--card"],
            capture_output=True, text=True, env=env,
        )
        self.assertEqual(r2.returncode, 0, r2.stderr)
        self.assertIn("@palumb_boss", r2.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
