"""Unit tests for the in-game admin & debug panel integration."""
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]


class InGameAdminTests(unittest.TestCase):
    def test_assets_exist_and_no_raw_json_textarea(self):
        js_path = ROOT / 'client' / 'in-game-admin.js'
        css_path = ROOT / 'client' / 'in-game-admin.css'
        self.assertTrue(js_path.is_file(), 'client/in-game-admin.js missing')
        self.assertTrue(css_path.is_file(), 'client/in-game-admin.css missing')

        js = js_path.read_text('utf8')
        self.assertNotIn('<textarea', js.lower())
        self.assertNotIn("createElement('textarea')", js)
        self.assertIn('/api/config-panel/', js)
        self.assertIn("type = 'range'", js)
        for tab_id in (
            'debug', 'global', 'stages', 'jobs', 'talents',
            'skills', 'rewards', 'drops', 'items', 'creatures', 'economy',
        ):
            self.assertIn(f"id: '{tab_id}'", js)

        res = subprocess.run(['node', '--check', str(js_path)], capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_generated_client_index_preserves_guards_and_v2_branding(self):
        html = (ROOT / 'client' / 'index.html').read_text('utf8')
        self.assertIn('./in-game-admin.css', html)
        self.assertIn('./in-game-admin.js', html)
        self.assertIn('./login-gate.js', html)
        self.assertIn('noindex, nofollow', html)
        self.assertIn('Coffee 2.0', html)
        self.assertIn('id="coffee-bulletin-close"', html)
        self.assertIn('bottom:calc(64px', html)
        self.assertIn('rgba(23,38,54,.72)', html)

    def test_marquee_auto_hides_after_15s(self):
        env = (ROOT / 'scripts' / 'game-environment.js').read_text('utf8')
        self.assertIn('coffeeMarqueeAutoHideTimer', env)
        self.assertIn('},15000)', env)
        self.assertIn('coffeeMarqueeAutoHidden', env)

    def test_generated_main_bundle_parses(self):
        import glob
        bundles = glob.glob(str(ROOT / 'client' / 'build' / 'main-*.js'))
        self.assertTrue(bundles, 'no generated main bundle found')
        for bundle in bundles:
            res = subprocess.run(['node', '--check', bundle], capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, f'{bundle}: {res.stderr[:500]}')

    def test_trigger_mounted_in_lobby_actions_not_fixed_overlay(self):
        js = (ROOT / 'client' / 'in-game-admin.js').read_text('utf8')
        css = (ROOT / 'client' / 'in-game-admin.css').read_text('utf8')
        self.assertIn("getElementById('lobby-actions')", js)
        self.assertIn("el('button', 'ro-btn')", js)
        self.assertNotIn('document.body.append(triggerBtn', js)
        self.assertNotIn('#iga-trigger {', css)

    def test_config_fallback_still_present(self):
        self.assertTrue((ROOT / 'client' / 'config.html').is_file())
        self.assertTrue((ROOT / 'client' / 'config-panel.js').is_file())
        self.assertTrue((ROOT / 'scripts' / 'config_panel.py').is_file())


if __name__ == '__main__':
    unittest.main()
