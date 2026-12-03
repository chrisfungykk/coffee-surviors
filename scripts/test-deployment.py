"""Deployment URL selection, existing installations and concurrent first starts."""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from deployment import accepts_origin, public_origin

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('setup_environment', ROOT / 'scripts/setup-environment.py')
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)


class Deployment(unittest.TestCase):
    def test_startup_uses_token_from_selected_project(self):
        spec=importlib.util.spec_from_file_location('repair_db_test',ROOT/'scripts/repair-db.py')
        repair=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(repair)
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root/'.env').write_text('COFFEE_ADMIN_TOKEN='+'a'*64+'\n',encoding='utf8')
            def verify(compose):
                self.assertEqual(compose,['docker','compose','--env-file',str(root/'.env')])
                self.assertNotIn('COFFEE_ADMIN_TOKEN',os.environ)
                return 0
            with patch.object(repair,'ROOT',root),patch.dict(os.environ,COFFEE_ADMIN_TOKEN='b'*64),patch.object(sys,'argv',['repair-db.py','--startup']),patch.object(repair,'startup',verify):
                self.assertEqual(repair.main(),0)

    def test_upgrade_retains_existing_database_project(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            path=root/'.env'
            original=b'COFFEE_PORT=9123\nCOFFEE_DB_PASSWORD=old-password-in-this-fixture\n'
            path.write_bytes(original)
            with patch.dict(setup.os.environ,{'COMPOSE_PROJECT_NAME':''}), patch.object(setup,'installed_project',return_value='coffee-09') as discover:
                config=setup.prepare(root,upgrade=True)
                self.assertEqual(config['COMPOSE_PROJECT_NAME'],'coffee-09')
                self.assertTrue(path.read_bytes().startswith(original))
                self.assertEqual(setup.prepare(root,upgrade=True),config)
                discover.assert_called_once_with(root)

    def test_first_start_and_upgrade(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            with ThreadPoolExecutor(max_workers=3) as pool:
                configs = list(pool.map(lambda _: setup.prepare(root), range(3)))
            self.assertTrue(all(config == configs[0] for config in configs))
            self.assertEqual(configs[0]['COFFEE_PUBLIC_URL'], 'http://localhost:8788')
            path = root / '.env'
            old = b'# existing\r\nCOFFEE_PORT=9123\r\nCOFFEE_DB_PASSWORD=my-existing-credential'
            path.write_bytes(old)
            local = setup.prepare(root)
            self.assertEqual(local['COFFEE_PUBLIC_URL'], 'http://localhost:9123')
            self.assertTrue(path.read_bytes().startswith(old))
            upgraded = path.read_bytes().replace(b'http://localhost:9123', b'https://game.example.org')
            path.write_bytes(upgraded)
            self.assertEqual(setup.prepare(root)['COFFEE_ADMIN_TOKEN'], local['COFFEE_ADMIN_TOKEN'])
            self.assertEqual(path.read_bytes(), upgraded)

    def test_public_and_local_origin(self):
        domain = public_origin('https://Game.example.org:443/')
        self.assertTrue(accepts_origin(domain, 'web:8786', domain))
        self.assertTrue(accepts_origin('http://192.168.1.51:8788', '192.168.1.51:8788', domain))
        self.assertTrue(accepts_origin('http://localhost:8788', 'localhost:8788', domain))
        self.assertFalse(accepts_origin('https://game.example.org.evil.example', 'web:8786', domain))
        for bad in ('ws://game.example', 'https://game.example/sub', 'https://a@b', 'http://a:99999'):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                public_origin(bad)

    def test_preconfigured(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            settings = (ROOT / '.env.example').read_text('utf8').replace('http://localhost:8788', 'http://203.0.113.10:8788')
            (root / '.env').write_text(settings, 'utf8')
            conf = setup.prepare(root)
            self.assertEqual(conf['COFFEE_PUBLIC_URL'], 'http://203.0.113.10:8788')
            self.assertGreaterEqual(len(conf['COFFEE_DB_PASSWORD']), 32)


if __name__ == '__main__':
    unittest.main()
