#!/usr/bin/env python3
"""Test unitari per ig_web_saved (nessuna rete, nessun cookie reale)."""

import json
import os
import sqlite3
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import ig_web_saved as igw  # noqa: E402


class TestCryptoHelpers(unittest.TestCase):
    def test_derive_key_stable_and_16_bytes(self):
        k1 = igw.derive_key("password-di-prova")
        k2 = igw.derive_key("password-di-prova")
        self.assertEqual(k1, k2)
        self.assertEqual(len(k1), 16)
        self.assertNotEqual(k1, igw.derive_key("altra"))

    def test_expiry_conversion(self):
        # 1 gennaio 1970 in formato Chrome.
        self.assertEqual(igw.chrome_expiry_to_unix(11_644_473_600 * 1_000_000), 0)
        self.assertEqual(igw.chrome_expiry_to_unix(0), -1)
        self.assertEqual(igw.chrome_expiry_to_unix(None), -1)

    def test_plain_cookie_passthrough(self):
        self.assertEqual(igw.decrypt_cookie(b"valore", ".instagram.com", b"0" * 16), "valore")


class TestStorageState(unittest.TestCase):
    def test_build_storage_state_maps_fields(self):
        rows = [
            (".instagram.com", "sessionid", b"v10xx", "/", 11_644_473_600 * 1_000_000, 1, 1, 1),
            (".instagram.com", "vuoto", b"", "/", 0, 0, 0, -1),
        ]
        with mock.patch.object(igw, "decrypt_cookie", side_effect=lambda enc, host, key: "abc" if enc else ""):
            state = igw.build_storage_state(rows, b"0" * 16)
        self.assertEqual(len(state["cookies"]), 1)
        cookie = state["cookies"][0]
        self.assertEqual(cookie["name"], "sessionid")
        self.assertEqual(cookie["value"], "abc")
        self.assertEqual(cookie["sameSite"], "Lax")
        self.assertTrue(cookie["secure"])
        self.assertTrue(cookie["httpOnly"])
        self.assertEqual(cookie["expires"], 0)

    def test_cookie_header_filters_domains(self):
        state = {"cookies": [
            {"name": "sessionid", "value": "v", "domain": ".instagram.com"},
            {"name": "altro", "value": "x", "domain": ".example.com"},
            {"name": "vuoto", "value": "", "domain": ".instagram.com"},
        ]}
        self.assertEqual(igw.cookie_header(state), "sessionid=v")

    def test_import_cookies_writes_600(self):
        tmp = Path(tempfile.mkdtemp())
        db = tmp / "Cookies"
        con = sqlite3.connect(db)
        con.execute(
            "create table cookies (host_key text, name text, encrypted_value blob, path text, "
            "expires_utc integer, is_secure integer, is_httponly integer, samesite integer)"
        )
        con.execute(
            "insert into cookies values (?,?,?,?,?,?,?,?)",
            (".instagram.com", "sessionid", b"v10finto", "/", 0, 1, 1, 1),
        )
        con.commit()
        con.close()
        out = tmp / "state.json"
        with mock.patch.object(igw, "chrome_safe_storage_password", return_value="pw"), \
             mock.patch.object(igw, "decrypt_cookie", return_value="session-value"):
            result = igw.import_cookies(out_path=out, db_path=db)
        self.assertTrue(result["ok"])
        self.assertEqual(result["cookies"], 1)
        mode = stat.S_IMODE(os.stat(out).st_mode)
        self.assertEqual(mode, 0o600)
        saved = json.loads(out.read_text())
        self.assertEqual(saved["cookies"][0]["value"], "session-value")

    def test_import_cookies_without_sessionid_fails(self):
        tmp = Path(tempfile.mkdtemp())
        db = tmp / "Cookies"
        con = sqlite3.connect(db)
        con.execute(
            "create table cookies (host_key text, name text, encrypted_value blob, path text, "
            "expires_utc integer, is_secure integer, is_httponly integer, samesite integer)"
        )
        con.execute(
            "insert into cookies values (?,?,?,?,?,?,?,?)",
            (".instagram.com", "csrftoken", b"v10finto", "/", 0, 1, 1, 1),
        )
        con.commit()
        con.close()
        with mock.patch.object(igw, "chrome_safe_storage_password", return_value="pw"), \
             mock.patch.object(igw, "decrypt_cookie", return_value="x"):
            with self.assertRaises(RuntimeError):
                igw.import_cookies(out_path=tmp / "state.json", db_path=db)


class TestNormalize(unittest.TestCase):
    def test_wrapper_and_dedupe(self):
        items = [
            {"media": {"code": "A", "pk": 1, "media_type": 1, "owner": {"username": "u"},
                       "image_versions2": {"candidates": [{"url": "http://x/a.jpg"}]}}},
            {"media": {"code": "A", "pk": 1}},
            {"code": "B", "media_type": 2, "video_versions": [{"url": "http://x/b.mp4"}]},
            {"media": {"pk": 3}},
        ]
        posts = igw.normalize_items(items)
        self.assertEqual([p["code"] for p in posts], ["A", "B"])
        self.assertEqual(posts[0]["thumb"], "http://x/a.jpg")
        self.assertEqual(posts[1]["video_url"], "http://x/b.mp4")

    def test_write_manifest(self):
        tmp = Path(tempfile.mkdtemp()) / "sub" / "manifest.jsonl"
        count = igw.write_manifest([{"code": "A"}, {"code": "B"}], tmp)
        self.assertEqual(count, 2)
        lines = tmp.read_text().strip().splitlines()
        self.assertEqual(len(lines), 2)
        self.assertEqual(json.loads(lines[0])["code"], "A")


class TestSession(unittest.TestCase):
    def _state(self, tmp):
        path = tmp / "state.json"
        path.write_text(json.dumps({"cookies": [
            {"name": "sessionid", "value": "v", "domain": ".instagram.com"}
        ]}))
        return path

    def test_check_session_valid(self):
        tmp = Path(tempfile.mkdtemp())
        path = self._state(tmp)
        body = json.dumps({"user": {"username": "palumb_boss"}}).encode()
        with mock.patch.object(igw, "_request", return_value=(200, body)):
            result = igw.check_session(path, use_browser=False)
        self.assertTrue(result["valida"])
        self.assertIn("palumb_boss", result["motivo"])

    def test_check_session_expired(self):
        tmp = Path(tempfile.mkdtemp())
        path = self._state(tmp)
        with mock.patch.object(igw, "_request", return_value=(401, b"{}")):
            result = igw.check_session(path, use_browser=False)
        self.assertFalse(result["valida"])
        self.assertIn("401", result["motivo"])

    def test_browser_check_valid(self):
        tmp = Path(tempfile.mkdtemp())
        path = self._state(tmp)
        with mock.patch.object(igw, "_check_session_browser", return_value={"valida": True, "motivo": "login attivo come u", "http": 200}):
            result = igw.check_session(path)
        self.assertTrue(result["valida"])

    def test_browser_check_falls_back_on_error(self):
        tmp = Path(tempfile.mkdtemp())
        path = self._state(tmp)
        body = json.dumps({"user": {"username": "u"}}).encode()
        with mock.patch.object(igw, "_check_session_browser", side_effect=RuntimeError("boom")), \
             mock.patch.object(igw, "_request", return_value=(200, body)):
            result = igw.check_session(path)
        self.assertFalse(result["valida"])
        self.assertIn("errore browser", result["motivo"])

    def test_missing_state(self):
        with self.assertRaises(FileNotFoundError):
            igw.check_session(Path("/nonexistent/state.json"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
