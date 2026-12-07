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

    def test_generated_changelog_strings_evaluate(self):
        # node --check alone cannot catch this: a stray backtick inside the
        # changelog template literals is syntactically valid JS (division +
        # tagged template) but throws ReferenceError at import time
        # (e.g. `/config` backticks made hV evaluate `...` / config`...`),
        # which left the game stuck on "Cargando..." with no error UI.
        import glob
        import re
        bundles = glob.glob(str(ROOT / 'client' / 'build' / 'main-*.js'))
        self.assertTrue(bundles, 'no generated main bundle found')
        for bundle in bundles:
            src = Path(bundle).read_text('utf8')
            for name in ('g3', 'pV', 'hV'):
                start = src.find(f'{name}=`')
                self.assertNotEqual(start, -1, f'{bundle}: {name} not found')
                # The assignment ends at the first backtick after the opening
                # one that is not backslash-escaped (the text contains
                # escaped backticks such as \`[New]\`, which must be skipped).
                end = -1
                for m in re.finditer(r'`', src[start + 4:]):
                    if src[start + 4 + m.start() - 1] != '\\':
                        end = start + 4 + m.start()
                        break
                self.assertNotEqual(end, -1, f'{bundle}: {name} unterminated')
                stmt = src[start:end + 1]
                # The changelog strings are ~150 KB each: pass them via a
                # temp file, not the command line (ARG_MAX).
                import tempfile
                check = (
                    stmt + ';\n'
                    f'if (typeof {name} !== "string" || !{name}.includes("Coffee 2.0")) '
                    f'throw new Error("{name} did not evaluate to the changelog string");\n'
                )
                with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as tmp:
                    tmp.write(check)
                    tmp_path = tmp.name
                try:
                    res = subprocess.run(['node', tmp_path], capture_output=True, text=True)
                finally:
                    Path(tmp_path).unlink(missing_ok=True)
                self.assertEqual(res.returncode, 0, f'{bundle}: {name}: {res.stderr[:500]}')

    def test_news_follows_game_language_no_lang_tabs(self):
        # Reverted 2026-12-07: the news popup shows the changelog for the
        # game language (Be.lang), with no language tabs of its own.
        env = (ROOT / 'scripts' / 'game-environment.js').read_text('utf8')
        self.assertNotIn('coffeeNewsChangelog', env)
        self.assertNotIn('coffee-news-lang-tabs', env)
        self.assertNotIn('coffee-news-lang', env)
        import glob
        bundles = glob.glob(str(ROOT / 'client' / 'build' / 'main-*.js'))
        self.assertTrue(bundles, 'no generated main bundle found')
        for bundle in bundles:
            src = Path(bundle).read_text('utf8')
            self.assertIn('Be.lang==="es"?g3:Be.lang==="zh-TW"?pV:hV', src)
            self.assertNotIn('coffeeNewsChangelog', src)
            self.assertNotIn('coffee-news-lang-tabs', src)

    def test_language_zh_tw_default_english_only(self):
        # User choice 2026-12-07: default zh-TW, only English besides it;
        # other languages hidden from the selector.
        import re
        shared = (ROOT / 'reference' / 'shared.js').read_text('utf8')
        qy = re.search(r'QY=\[.*?\]', shared).group(0)
        self.assertIn('"zh-TW"', qy)
        self.assertIn('"en"', qy)
        self.assertNotIn('"es"', qy)
        self.assertNotIn('"pt-BR"', qy)
        self.assertNotIn('"ja"', qy)
        # aD: English stays English, everything else defaults to zh-TW.
        import tempfile
        check = (
            shared[shared.index('function aD(t)'):shared.index('const kA')] +
            '\nfor (const [input, want] of [["en-US","en"],["en","en"],["zh-HK","zh-TW"],["zh-TW","zh-TW"],["es","zh-TW"],["ja","zh-TW"],["pt-BR","zh-TW"],["","zh-TW"]]) {'
            ' if (aD(input) !== want) throw new Error("aD(" + input + ")=" + aD(input) + " want " + want); }\n'
        )
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as tmp:
            tmp.write(check)
            tmp_path = tmp.name
        try:
            res = subprocess.run(['node', tmp_path], capture_output=True, text=True)
        finally:
            Path(tmp_path).unlink(missing_ok=True)
        self.assertEqual(res.returncode, 0, res.stderr[:500])
        # Saved settings with a hidden language fall back to zh-TW.
        self.assertIn('if(s.lang!=="zh-TW"&&s.lang!=="en")s.lang="zh-TW"', shared)
        # Built bundles carry the same restricted list (shared.js ships
        # in the soul_linker chunk, not the main bundle).
        import glob
        chunks = glob.glob(str(ROOT / 'client' / 'build' / '*.js'))
        self.assertTrue(chunks, 'no generated client chunks found')
        joined = ''.join(Path(c).read_text('utf8') for c in chunks)
        self.assertIn('QY=[{id:"zh-TW",name:"繁體中文"},{id:"en",name:"English"}]', joined)

    def test_idle_timeout_removed(self):
        # User choice 2026-12-07: no 5-minute idle kick in the plaza.
        main_src = (ROOT / 'reference' / 'main.js').read_text('utf8')
        self.assertNotIn('Dv=window.setInterval', main_src)
        self.assertNotIn('XB()<CV', main_src)
        import glob
        bundles = glob.glob(str(ROOT / 'client' / 'build' / 'main-*.js'))
        self.assertTrue(bundles, 'no generated main bundle found')
        for bundle in bundles:
            src = Path(bundle).read_text('utf8')
            self.assertNotIn('Dv=window.setInterval', src)
            self.assertNotIn('XB()<CV', src)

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
