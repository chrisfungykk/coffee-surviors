"""Phase 2 Rebirth contracts against a real PostgreSQL test DB.

Runs the rebirth functions directly (no HTTP server) against a throwaway
database. Set REBIRTH_TEST_DSN to a postgres DSN, e.g.
  postgresql://hatch:test-local-only@127.0.0.1:5432/coffee_rebirth_test
The database must already have standalone-schema.sql applied. The password
is a throwaway local-only test credential (same pattern as test-storage.py).
"""
import json
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from scripts import rebirth

DSN = os.environ.get(
    'REBIRTH_TEST_DSN',
    'postgresql://hatch:test-local-only@127.0.0.1:5432/coffee_rebirth_test',
)


class Reject(Exception):
    def __init__(self, code, status=400, **extra):
        super().__init__(code)
        self.body = {'error': code, **extra}
        self.status = status


def connect():
    return psycopg.connect(DSN, row_factory=dict_row)


def _char(cid, job, level=99, jobLevel=50, trial=True, **extra):
    c = {
        'id': cid, 'job': job, 'level': level, 'jobLevel': jobLevel,
        'exp': 0, 'jobExp': 0, 'stats': {'str': 50, 'agi': 30},
        'talents': {'knight.0.bash_dmg': 5}, 'spec': 0,
        'equipped': {'weapon': 'gear-equipped'},
        'stagesCleared': ['glast_heim'] + (['shadow_duel'] if trial else []),
        'mvpsDefeated': ['baphomet'],
        'localSecondJob': {'version': 1, 'base': 'swordsman',
                           'baseJobLevel': 50, 'baseJobExp': 0},
    }
    c.update(extra)
    return c


class RebirthContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.aid = None
        with connect() as con:
            con.execute(
                "DELETE FROM localro.migrations WHERE account IN "
                "(SELECT id FROM localro.accounts WHERE name='rebirthtest')")
            con.execute("DELETE FROM localro.accounts WHERE name='rebirthtest'")
            acc = {
                'inventory': [
                    {'uid': 'gear-equipped', 'itemId': 1202, 'cards': [],
                     'quality': 3, 'affixes': [], 'tier': 3, 'ilvl': 35},
                    {'uid': 'gear-spare', 'itemId': 1202, 'cards': [],
                     'quality': 2, 'affixes': [], 'tier': 2, 'ilvl': 20},
                ],
                'cards': {'4011': 5},
                'kafra': 7, 'materials': {}, 'jewels': {}, 'dust': 0,
                'unlocks': [],
            }
            doc = {
                'account.v1': json.dumps(acc),
                'characters.v1': json.dumps([
                    _char('char-knight', 'knight'),
                    _char('char-low', 'wizard', level=98),
                    _char('char-nojob', 'sage', jobLevel=49),
                    _char('char-notrial', 'hunter', trial=False),
                    _char('char-taekwon', 'star_gladiator'),
                    _char('char-ninja', 'ninja_master'),
                    _char('char-bard', 'bard'),
                    _char('char-trans', 'lord_knight', level=1, jobLevel=1),
                ]),
            }
            row = con.execute(
                "INSERT INTO localro.accounts(name,password_hash,doc) "
                "VALUES('rebirthtest','x',%s) RETURNING id",
                (Jsonb(doc),),
            ).fetchone()
            cls.aid = row['id']

    @classmethod
    def tearDownClass(cls):
        with connect() as con:
            con.execute(
                'DELETE FROM localro.migrations WHERE account=%s', (cls.aid,))
            con.execute("DELETE FROM localro.accounts WHERE name='rebirthtest'")

    def _snapshot(self):
        with connect() as con:
            row = con.execute(
                'SELECT doc,rev FROM localro.accounts WHERE id=%s', (self.aid,)
            ).fetchone()
            return row['doc'], row['rev']

    def _chars(self):
        doc, _ = self._snapshot()
        return {c['id']: c for c in json.loads(doc.get('characters.v1', '[]'))}

    def _call(self, fn, body, settings=None):
        with connect() as con:
            return fn(con, self.aid, body, settings or {}, Reject)

    def test_01_rebirth_happy_path(self):
        _, rev_before = self._snapshot()
        result = self._call(rebirth.rebirth, {'char': 'char-knight'})
        self.assertTrue(result['ok'])
        self.assertEqual(result['rev'], rev_before + 1)
        c = self._chars()['char-knight']
        self.assertEqual(c['job'], 'high_novice')
        self.assertEqual(c['level'], 1)
        self.assertEqual(c['jobLevel'], 1)
        self.assertEqual(c['talents'], {})
        self.assertEqual(c['stats'], {})
        self.assertEqual(c['equipped'], {})
        self.assertNotIn('spec', c)
        self.assertEqual(c['rebirthCount'], 1)
        self.assertEqual(c['localRebirth']['base'], 'knight')
        self.assertEqual(c['localRebirth']['trial'], 'shadow_duel')
        # Kept by design.
        self.assertIn('shadow_duel', c['stagesCleared'])
        self.assertIn('glast_heim', c['stagesCleared'])
        self.assertEqual(c['mvpsDefeated'], ['baphomet'])
        self.assertEqual(c['localSecondJob']['base'], 'swordsman')
        # Account untouched, equipped gear still in inventory.
        doc, _ = self._snapshot()
        acc = json.loads(doc.get('account.v1', '{}'))
        self.assertEqual(acc['kafra'], 7)
        self.assertEqual(acc['cards'], {'4011': 5})
        self.assertIn('gear-equipped',
                      [i['uid'] for i in acc['inventory']])
        # Migrations backup written.
        with connect() as con:
            row = con.execute(
                'SELECT count(*) AS n FROM localro.migrations '
                "WHERE account=%s AND version='rebirth:char-knight'",
                (self.aid,),
            ).fetchone()
        self.assertEqual(row['n'], 1)

    def test_02_rebirth_level_98_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-low'})
        self.assertEqual(ctx.exception.status, 403)

    def test_03_rebirth_joblevel_49_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-nojob'})
        self.assertEqual(ctx.exception.status, 403)

    def test_04_rebirth_no_trial_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-notrial'})
        self.assertEqual(ctx.exception.status, 403)

    def test_05_rebirth_taekwon_line_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-taekwon'})
        self.assertEqual(ctx.exception.status, 403)

    def test_06_rebirth_ninja_line_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-ninja'})
        self.assertEqual(ctx.exception.status, 403)

    def test_07_rebirth_already_transcendent_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-trans'})
        self.assertEqual(ctx.exception.status, 403)

    def test_08_rebirth_high_novice_again_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-knight'})
        self.assertEqual(ctx.exception.status, 403)

    def test_09_rebirth_missing_character(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'no-such-char'})
        self.assertEqual(ctx.exception.status, 404)

    def test_10_rebirth_unknown_account_401(self):
        with connect() as con:
            with self.assertRaises(Reject) as ctx:
                rebirth.rebirth(con, 999999999, {'char': 'char-knight'}, {}, Reject)
        self.assertEqual(ctx.exception.status, 401)

    def test_11_choose_job_happy_path(self):
        _, rev_before = self._snapshot()
        result = self._call(rebirth.choose_job,
                            {'char': 'char-knight', 'job': 'lord_knight'})
        self.assertTrue(result['ok'])
        self.assertEqual(result['rev'], rev_before + 1)
        c = self._chars()['char-knight']
        self.assertEqual(c['job'], 'lord_knight')
        self.assertEqual(c['jobLevel'], 1)
        self.assertEqual(c['localRebirth']['job'], 'lord_knight')

    def test_12_choose_job_wrong_line_rejected(self):
        # char-bard must first rebirth; rebirth it, then try a wrong line.
        self._call(rebirth.rebirth, {'char': 'char-bard'})
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.choose_job,
                       {'char': 'char-bard', 'job': 'paladin'})
        self.assertEqual(ctx.exception.status, 403)

    def test_13_choose_job_bard_lines(self):
        result = self._call(rebirth.choose_job,
                            {'char': 'char-bard', 'job': 'gypsy'})
        self.assertTrue(result['ok'])
        self.assertEqual(self._chars()['char-bard']['job'], 'gypsy')

    def test_14_choose_job_before_rebirth_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.choose_job,
                       {'char': 'char-low', 'job': 'high_wizard'})
        self.assertEqual(ctx.exception.status, 403)

    def test_15_choose_job_unknown_job_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.choose_job,
                       {'char': 'char-knight', 'job': 'rune_knight'})
        self.assertEqual(ctx.exception.status, 400)

    def test_16_rebirth_disabled_by_settings(self):
        # char-notrial is ineligible anyway; use a fresh eligible char via
        # settings toggle on char-taekwon is also ineligible — instead check
        # the toggle blocks before eligibility: rebirth a trans char with
        # the feature off must fail with the disabled field.
        with self.assertRaises(Reject) as ctx:
            self._call(rebirth.rebirth, {'char': 'char-trans'},
                       settings={'phase2': {'rebirth': False}})
        self.assertEqual(ctx.exception.body.get('field'), 'rebirth.disabled')


if __name__ == '__main__':
    unittest.main(verbosity=2)
