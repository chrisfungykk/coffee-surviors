"""Unit tests for scripts/debug_controller.py."""
import json
import os
from pathlib import Path
import sys
import types
import unittest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

if 'aiohttp' not in sys.modules:
    try:
        import aiohttp  # noqa: F401
    except ImportError:
        aio = types.ModuleType('aiohttp')
        aio.web = types.SimpleNamespace()
        sys.modules['aiohttp'] = aio

if 'psycopg' not in sys.modules:
    try:
        import psycopg  # noqa: F401
    except ImportError:
        class _Jsonb:
            def __init__(self, obj):
                self.obj = obj
        psy = types.ModuleType('psycopg')
        psy_types = types.ModuleType('psycopg.types')
        psy_json = types.ModuleType('psycopg.types.json')
        psy_json.Jsonb = _Jsonb
        sys.modules['psycopg'] = psy
        sys.modules['psycopg.types'] = psy_types
        sys.modules['psycopg.types.json'] = psy_json

from scripts import debug_controller as dc


class _FakeResult:
    def __init__(self, row=None, rows=None):
        self._row = row
        self._rows = rows or []

    def fetchone(self):
        return self._row

    def fetchall(self):
        return self._rows


class _FakeCon:
    def __init__(self, account_row):
        self.account = account_row
        self.audits = []

    def execute(self, sql, params=()):
        s = ' '.join(sql.split())
        if s.startswith('SELECT id, name, doc, rev FROM localro.accounts'):
            aid = params[0]
            if self.account and self.account['id'] == aid:
                return _FakeResult(row=self.account)
            return _FakeResult(row=None)
        if s.startswith('UPDATE localro.accounts SET doc=%s, rev=rev+1'):
            doc_jsonb, aid = params
            assert aid == self.account['id']
            self.account['doc'] = doc_jsonb.obj
            self.account['rev'] += 1
            return _FakeResult(row={'rev': self.account['rev']})
        if s.startswith('INSERT INTO localro.debug_audit'):
            self.audits.append(params)
            return _FakeResult()
        raise AssertionError(f'Unexpected SQL: {s}')


class DebugControllerTests(unittest.TestCase):
    def test_job_catalog_loaded(self):
        jobs = dc.load_job_catalog()
        self.assertEqual(len(jobs), 25)
        ids = {j['id'] for j in jobs}
        self.assertIn('swordsman', ids)
        self.assertIn('wizard', ids)
        self.assertIn('gunslinger_master', ids)

    def test_validate_changes_accepts_valid_payload(self):
        out = dc.validate_changes({
            'job': 'wizard',
            'spec': 2,
            'level': 99,
            'jobLevel': 50,
            'exp': 0,
            'jobExp': 1234,
            'stats': {'str': 1, 'int': 99, 'dex': 80},
            'clearTalents': True,
        })
        self.assertEqual(out['job'], 'wizard')
        self.assertEqual(out['spec'], 2)
        self.assertEqual(out['stats']['int'], 99)

    def test_validate_changes_rejects_invalid_inputs(self):
        bad_cases = [
            {},
            {'unknownField': 1},
            {'job': 'not_a_job'},
            {'spec': 3},
            {'spec': True},
            {'level': 0},
            {'level': 100},
            {'level': True},
            {'jobLevel': 51},
            {'exp': -1},
            {'stats': {'str': 100}},
            {'stats': {'pow': 10}},
            {'clearTalents': 'yes'},
        ]
        for case in bad_cases:
            with self.subTest(case=case):
                with self.assertRaises(dc.DebugInvalid):
                    dc.validate_changes(case)

    def test_update_character_applies_and_audits(self):
        char = {
            'id': 'c1',
            'name': 'Tester',
            'job': 'mage',
            'spec': 0,
            'level': 10,
            'jobLevel': 10,
            'exp': 50,
            'jobExp': 20,
            'stats': {'str': 1, 'agi': 1, 'vit': 1, 'int': 20, 'dex': 10, 'luk': 1},
            'talents': {'mage.0.firebolt_dmg': 3},
        }
        con = _FakeCon({
            'id': 7,
            'name': 'qa_user',
            'rev': 4,
            'doc': {'characters.v1': json.dumps([char])},
        })
        res = dc.update_character(
            con, 7, 4, 'c1',
            {'job': 'wizard', 'spec': 1, 'level': 70, 'jobLevel': 40, 'stats': {'int': 90}},
            '127.0.0.1',
            'test wizard',
        )
        self.assertTrue(res['ok'])
        self.assertEqual(res['rev'], 5)
        self.assertEqual(res['character']['job'], 'wizard')
        self.assertEqual(res['character']['spec'], 1)
        self.assertEqual(res['character']['level'], 70)
        self.assertEqual(res['character']['stats']['int'], 90)
        # Job/spec changed -> talents automatically cleared
        self.assertEqual(res['character']['talentsCount'], 0)
        self.assertEqual(len(con.audits), 1)
        saved_chars = json.loads(con.account['doc']['characters.v1'])
        self.assertEqual(saved_chars[0]['talents'], {})

    def test_update_character_rev_conflict(self):
        con = _FakeCon({
            'id': 7,
            'name': 'qa_user',
            'rev': 5,
            'doc': {'characters.v1': '[]'},
        })
        with self.assertRaises(dc.DebugConflict):
            dc.update_character(con, 7, 4, 'c1', {'level': 20}, '127.0.0.1')

    def test_kill_switch(self):
        prev = os.environ.get('COFFEE_DEBUG_CONTROLLER')
        try:
            os.environ['COFFEE_DEBUG_CONTROLLER'] = '0'
            self.assertFalse(dc.is_enabled())
            os.environ['COFFEE_DEBUG_CONTROLLER'] = '1'
            self.assertTrue(dc.is_enabled())
        finally:
            if prev is None:
                os.environ.pop('COFFEE_DEBUG_CONTROLLER', None)
            else:
                os.environ['COFFEE_DEBUG_CONTROLLER'] = prev


if __name__ == '__main__':
    unittest.main()
