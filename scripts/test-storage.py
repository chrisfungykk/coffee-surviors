"""Kafra Storage (warehouse) contracts against a real PostgreSQL test DB.

Runs the storage functions directly (no HTTP server) against a throwaway
database. Set STORAGE_TEST_DSN to a postgres DSN, e.g.
  postgresql://postgres@127.0.0.1:5432/coffee_storage_test
The database must already have standalone-schema.sql applied.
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

from scripts import storage

DSN = os.environ.get(
    'STORAGE_TEST_DSN',
    'postgresql://postgres@127.0.0.1:5432/coffee_storage_test',
)
RULES = json.loads((Path(__file__).resolve().parents[1] / 'client/rules.json').read_text('utf8'))


class Reject(Exception):
    def __init__(self, code, status=400, **extra):
        super().__init__(code)
        self.body = {'error': code, **extra}
        self.status = status


def connect():
    return psycopg.connect(DSN, row_factory=dict_row)


class StorageContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.aid = None
        with connect() as con:
            con.execute('DELETE FROM localro.storage')
            con.execute("DELETE FROM localro.accounts WHERE name='storagetest'")
            # Account: one normal gear item, one starter, one equipped item,
            # and a card stack. Character 'char-1' equips 'gear-equipped'.
            acc = {
                'inventory': [
                    {'uid': 'gear-normal', 'itemId': 1202, 'cards': [], 'quality': 3,
                     'affixes': [], 'tier': 3, 'ilvl': 35},
                    {'uid': 'gear-starter', 'itemId': 1101, 'cards': [], 'quality': 0,
                     'affixes': [], 'tier': 1, 'ilvl': 1},
                    {'uid': 'gear-equipped', 'itemId': 1202, 'cards': [], 'quality': 2,
                     'affixes': [], 'tier': 2, 'ilvl': 20},
                ],
                'cards': {'4011': 5},
                'kafra': 0, 'materials': {}, 'jewels': {}, 'dust': 0, 'unlocks': [],
            }
            doc = {
                'account.v1': json.dumps(acc),
                'characters.v1': json.dumps([
                    {'id': 'char-1', 'job': 'swordsman',
                     'equipped': {'weapon': 'gear-equipped'}},
                ]),
            }
            row = con.execute(
                "INSERT INTO localro.accounts(name,password_hash,doc) VALUES('storagetest','x',%s) RETURNING id",
                (Jsonb(doc),),
            ).fetchone()
            cls.aid = row['id']
            con.execute(
                "INSERT INTO localro.environment(id,settings) VALUES(1,%s) "
                "ON CONFLICT (id) DO UPDATE SET settings=EXCLUDED.settings",
                (Jsonb({'economyRules': {}}),),
            )

    @classmethod
    def tearDownClass(cls):
        with connect() as con:
            con.execute('DELETE FROM localro.storage')
            con.execute("DELETE FROM localro.accounts WHERE name='storagetest'")

    def _snapshot(self):
        with connect() as con:
            row = con.execute(
                'SELECT doc,rev FROM localro.accounts WHERE id=%s', (self.aid,)
            ).fetchone()
            return json.loads(row['doc'].get('account.v1', '{}')), row['rev']

    def _call(self, fn, body, settings=None):
        with connect() as con:
            result = fn(con, self.aid, body, RULES, settings or {}, Reject)
            return result

    def test_01_list_empty(self):
        with connect() as con:
            self.assertEqual(storage.list_storage(con, self.aid), [])
            self.assertEqual(storage.capacity({}), 200)

    def test_02_deposit_gear(self):
        acc_before, rev_before = self._snapshot()
        result = self._call(storage.deposit, {'uid': 'gear-normal'})
        self.assertTrue(result['ok'])
        self.assertEqual(result['rev'], rev_before + 1)
        self.assertEqual(result['used'], 1)
        self.assertEqual(len(result['storage']), 1)
        self.assertEqual(result['storage'][0]['uid'], 'gear-normal')
        self.assertEqual(result['storage'][0]['kind'], 'gear')
        acc_after, _ = self._snapshot()
        uids = [i['uid'] for i in acc_after['inventory']]
        self.assertNotIn('gear-normal', uids)
        self.assertIn('gear-starter', uids)

    def test_03_withdraw_gear(self):
        acc_before, rev_before = self._snapshot()
        result = self._call(storage.withdraw, {'uid': 'gear-normal'})
        self.assertTrue(result['ok'])
        self.assertEqual(result['rev'], rev_before + 1)
        self.assertEqual(result['used'], 0)
        acc_after, _ = self._snapshot()
        uids = [i['uid'] for i in acc_after['inventory']]
        self.assertIn('gear-normal', uids)

    def test_04_deposit_card_stack(self):
        result = self._call(storage.deposit, {'card': 4011, 'count': 3})
        self.assertTrue(result['ok'])
        self.assertEqual(result['used'], 1)
        self.assertEqual(result['storage'][0]['uid'], 'card:4011')
        self.assertEqual(result['storage'][0]['count'], 3)
        acc_after, _ = self._snapshot()
        self.assertEqual(acc_after['cards'].get('4011'), 2)

    def test_05_withdraw_card_stack(self):
        result = self._call(storage.withdraw, {'card': 4011, 'count': 2})
        self.assertTrue(result['ok'])
        self.assertEqual(result['storage'][0]['count'], 1)
        acc_after, _ = self._snapshot()
        self.assertEqual(acc_after['cards'].get('4011'), 4)

    def test_06_deposit_starter_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(storage.deposit, {'uid': 'gear-starter'})
        self.assertEqual(ctx.exception.status, 403)

    def test_07_deposit_equipped_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(storage.deposit, {'uid': 'gear-equipped'})
        self.assertEqual(ctx.exception.status, 403)

    def test_08_deposit_missing_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(storage.deposit, {'uid': 'no-such-item'})
        self.assertEqual(ctx.exception.status, 404)

    def test_09_withdraw_missing_rejected(self):
        with self.assertRaises(Reject) as ctx:
            self._call(storage.withdraw, {'uid': 'no-such-item'})
        self.assertEqual(ctx.exception.status, 404)

    def test_10_deposit_more_cards_than_owned(self):
        with self.assertRaises(Reject) as ctx:
            self._call(storage.deposit, {'card': 4011, 'count': 99})
        self.assertEqual(ctx.exception.status, 403)

    def test_11_capacity_enforced(self):
        # Capacity 1, but 1 card stack is already stored.
        with self.assertRaises(Reject) as ctx:
            self._call(
                storage.deposit, {'uid': 'gear-normal'},
                settings={'economyRules': {'storageCapacity': 1}},
            )
        self.assertEqual(ctx.exception.status, 409)


if __name__ == '__main__':
    unittest.main(verbosity=2)
