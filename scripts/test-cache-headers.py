"""Cache headers for static game assets (standalone.revalidate_client).

Static assets under /assets/ and /build/ get `public, max-age=3600` so repeat
loads serve from the browser/edge cache. Entry bundles, index and sw.js stay
no-cache (their filenames are not content-hashed), and API routes keep their
own no-store header.
"""
import asyncio
import importlib.util
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DATABASE_URL", "postgresql://test/test@localhost/test")

_spec = importlib.util.spec_from_file_location("standalone", ROOT / "standalone.py")
standalone = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(standalone)


def header_for(path):
    request = SimpleNamespace(path=path)
    response = SimpleNamespace(headers={})
    asyncio.run(standalone.revalidate_client(request, response))
    return response.headers.get("Cache-Control")


class TestCacheHeaders(unittest.TestCase):
    def test_assets_cached_one_hour(self):
        self.assertEqual(header_for("/assets/icons/ab_adoramus.png"), "public, max-age=3600")
        self.assertEqual(header_for("/assets/sprite-catalog.json"), "public, max-age=3600")
        self.assertEqual(header_for("/assets/manifest.json"), "public, max-age=3600")
        self.assertEqual(header_for("/build/main-hOcO6pzu.css"), "public, max-age=3600")

    def test_entry_points_stay_no_cache(self):
        for path in ("/", "/index.html", "/sw.js", "/build/main-B5fPZH1M.js",
                     "/build/soul_linker-JI7_ZzFw.js", "/build/coffee-talents.mjs",
                     "/training.css", "/login-gate.js", "/login-gate.css", "/mobile.css",
                     "/build/talents-C3qgea03.js"):
            self.assertEqual(header_for(path), "no-cache", path)

    def test_api_and_root_files_untouched(self):
        self.assertIsNone(header_for("/api/health"))
        self.assertIsNone(header_for("/config-panel.js"))
        self.assertIsNone(header_for("/robots.txt"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
