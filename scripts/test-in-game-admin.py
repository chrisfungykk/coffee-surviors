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
        self.assertIn('myRagnarok', html)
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
                    f'if (typeof {name} !== "string" || !{name}.includes("myRagnarok")) '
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

    def test_drop_rate_multiplier(self):
        # Server validation: economyRules.dropRateMult is accepted 0-10,
        # rejected outside that range or for non-numbers. environment.py
        # imports psycopg (absent from the system python), so stub just
        # the Jsonb name the validator never touches.
        import importlib.util
        import sys
        import types
        _psycopg = types.ModuleType('psycopg')
        _psycopg_types = types.ModuleType('psycopg.types')
        _psycopg_json = types.ModuleType('psycopg.types.json')
        _psycopg_json.Jsonb = lambda v: v
        _psycopg.types = _psycopg_types
        _psycopg_types.json = _psycopg_json
        sys.modules.setdefault('psycopg', _psycopg)
        sys.modules.setdefault('psycopg.types', _psycopg_types)
        sys.modules.setdefault('psycopg.types.json', _psycopg_json)
        spec = importlib.util.spec_from_file_location(
            'coffee_environment', ROOT / 'scripts' / 'environment.py')
        env = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(env)
        env._validate_economy_rules({'dropRateMult': 1})
        env._validate_economy_rules({'dropRateMult': 2.5})
        env._validate_economy_rules({'dropRateMult': 0})
        env._validate_economy_rules({'cardMobRate': 0.05, 'dropRateMult': 5})
        for bad in ({'dropRateMult': 11}, {'dropRateMult': -1},
                    {'dropRateMult': 'x'}, {'dropRateMult': None, 'nope': 1}):
            with self.assertRaises(env.Invalid, msg=str(bad)):
                env._validate_economy_rules(bad)
        # The multiplier must reach the node engine: the talent snapshot
        # carries economyRules, and configureTalents applies them.
        snap = env.talent_snapshot({'talents': {}, 'economyRules': {'dropRateMult': 2}})
        self.assertEqual(snap.get('economyRules'), {'dropRateMult': 2})
        native_api = (ROOT / 'scripts' / 'native-api.js').read_text('utf8')
        self.assertIn('if (settings.economyRules) coffeeApplyEconomyAndStages(settings)', native_api)
        # Engine: DT (the difficulty drop factor behind every kill roll
        # and the run request mult) is wrapped by the multiplier, clamped
        # to the 1..20 run_cap range; un() routes the egg base rates,
        # which the settings previously validated but never read.
        game_env = (ROOT / 'scripts' / 'game-environment.js').read_text('utf8')
        self.assertIn('coffeeOrigDT=DT', game_env)
        self.assertIn("if(typeof DT==='function'){const coffeeOrigDT=DT;DT=function(a){return Math.min(20,Math.max(1,coffeeOrigDT(a)*coffeeDropMult))};}", game_env)
        self.assertIn('coffeeOrigUn=un', game_env)
        self.assertIn("if(typeof un==='function'){const coffeeOrigUn=un;un=function(a){return a?coffeeEggBossRate:coffeeEggMobRate};}", game_env)
        self.assertIn('coffeeDropMult=eco.dropRateMult!=null?Math.min(10,Math.max(0,eco.dropRateMult)):1', game_env)
        self.assertIn('coffeeEggMobRate=eco.eggMobRate??coffeeBaseEconomy.eggMob', game_env)
        # Admin UI: a multiplier slider with a live tag, and the four
        # base rates shown as percent (stored 0-1), not bare 0-1 decimals.
        js = (ROOT / 'client' / 'in-game-admin.js').read_text('utf8')
        self.assertIn("label: '掉寶率倍率'", js)
        self.assertIn('min: 1, max: 5, step: 0.1', js)
        self.assertIn('掉寶率 ×', js)
        self.assertIn('實際：', js)
        self.assertIn("label: lbl + ' (%)'", js)
        self.assertIn('draft[k] * 100', js)
        self.assertIn('draft[k] = v / 100', js)
        self.assertNotIn("makeSection('基礎掉落率 (0 – 1)')", js)
        # Built bundle carries the wrapper and keeps the Dr declaration
        # the speed-drop-rates test pins.
        import glob
        bundles = glob.glob(str(ROOT / 'client' / 'build' / 'main-*.js'))
        self.assertTrue(bundles, 'no generated main bundle found')
        joined = ''.join(Path(b).read_text('utf8') for b in bundles)
        self.assertIn('coffeeOrigDT', joined)
        self.assertIn('function Dr(a){return DT(a)}', joined)


if __name__ == '__main__':
    unittest.main()
