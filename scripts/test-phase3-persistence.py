"""End-to-end v3.0 persistence checks against a prepared, isolated PostgreSQL test DB.

Use DATABASE_URL for the disposable DB and COFFEE_ISOLATED_TEST=1. The app's
HTTP handler runs on a temporary loopback port. No changes to shared settings.
"""
import asyncio
import json
import os
from pathlib import Path
import secrets
import sys
import unittest

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import standalone as game

FIXTURES = ROOT / 'scripts/fixtures/phase3'
LEGACY = json.loads((FIXTURES / 'legacy.json').read_text('utf8'))


async def project(doc, *, growth=False):
    command = ['node', str(FIXTURES / 'project-save.mjs')]
    if growth:
        command.append('--glast')
    proc = await asyncio.create_subprocess_exec(*command, stdin=asyncio.subprocess.PIPE,
                                                stdout=asyncio.subprocess.PIPE)
    stdout, _ = await proc.communicate(json.dumps(doc).encode())
    if proc.returncode:
        raise RuntimeError('Native save projection failed')
    return json.loads(stdout)


def decoded(doc):
    return {key: json.loads(text) for key, text in doc.items()}


class Phase3Persistence(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        if os.environ.get('COFFEE_ISOLATED_TEST') != '1':
            raise RuntimeError('Requires an isolated test database')
        app = web.Application()
        app.router.add_route('*', '/api/{action:.*}', game.api)
        self.client = TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)

    def remove_account(self, aid, name):
        # Scope cleanup to the randomly named account created by this test.
        with game.connect() as con:
            self.assertIsNotNone(con.execute(
                'SELECT id FROM localro.accounts WHERE id=%s AND name=%s FOR UPDATE',
                (aid, name)).fetchone())
            for table in ('sessions', 'writes', 'runs', 'services', 'migrations'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=%s', (aid,))
            con.execute('DELETE FROM localro.accounts WHERE id=%s AND name=%s', (aid, name))

    async def api(self, method, action, body=None, token='', *, expected=200):
        headers = {'x-session': token}
        async with self.client.request(method, '/api/' + action, headers=headers, json=body) as response:
            payload = await response.json()
            self.assertEqual(response.status, expected, (action, payload.get('error'), payload.get('field')))
            return payload

    async def test_legacy_saves_and_extended_job_settlement(self):
        for name, sample in LEGACY['samples'].items():
            with self.subTest(name=name):
                login = dict(name='p3' + secrets.token_hex(6), password=secrets.token_hex(12))
                registered = await self.api('POST', 'register', {**login, 'doc': {}})
                self.addCleanup(self.remove_account, registered['id'], login['name'])
                await self.api('POST', 'logout', {}, registered['token'])
                char = sample['character']
                original = {'characters.v1': [char], 'account.v1': LEGACY['accounts'][sample['loadout']]}
                seed = game.valid_doc({key: json.dumps(value) for key, value in original.items()})
                with game.connect() as con:
                    con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',
                                (Jsonb(seed), registered['id']))

                signed_in = await self.api('POST', 'login', login)
                token = signed_in['token']
                self.assertEqual(decoded(signed_in['doc']), original)
                client_doc = await project(signed_in['doc'])
                self.assertEqual(decoded(client_doc), original)
                body = dict(doc=client_doc, rev=signed_in['rev'], wid=secrets.token_hex(12))
                receipt = await self.api('PUT', 'save', body, token)
                self.assertEqual(receipt['rev'], signed_in['rev'] + 1)
                self.assertEqual(await self.api('PUT', 'save', body, token), receipt)
                saved = await self.api('GET', 'save', token=token)
                self.assertEqual(saved['rev'], receipt['rev'])
                self.assertEqual(decoded(saved['doc']), original)
                if name in ('gunslinger', 'ninja'):
                    await self.check_growth(saved, char, login, token)
                print('Verified', name, 'Base', char['level'], 'Job', char['jobLevel'],
                      'points', sum(char['talents'].values()), flush=True)

    async def check_growth(self, saved, char, login, token):
        request = dict(char=char['id'], stage='glast_heim', key=secrets.token_hex(12), mult=1)
        run = await self.api('POST', 'run', request, token)
        self.assertEqual((await self.api('POST', 'run', request, token))['run'], run['run'])
        doc = await project(saved['doc'], growth=True)
        grown = decoded(doc)['characters.v1'][0]
        self.assertEqual(grown['jobLevel'], 51)
        self.assertGreater(grown['jobExp'], 0)
        for field in ('id', 'job', 'level', 'equipped', 'talents', 'spec', 'localSecondJob'):
            self.assertEqual(grown[field], char[field])
        self.assertEqual(decoded(doc)['account.v1'], decoded(saved['doc'])['account.v1'])

        # The same projection is invalid as an ordinary save without a run.
        body = dict(rev=saved['rev'], doc=doc, wid=secrets.token_hex(12))
        rejected = await self.api('PUT', 'save', body, token, expected=400)
        self.assertEqual(rejected.get('field'), 'character.growth')
        self.assertEqual((await self.api('GET', 'save', token=token))['rev'], saved['rev'])
        body['run'] = run['run']
        receipt = await self.api('PUT', 'save', body, token)
        self.assertEqual(receipt['rev'], saved['rev'] + 1)
        self.assertEqual(await self.api('PUT', 'save', body, token), receipt)
        stale = dict(rev=saved['rev'], doc=saved['doc'], wid=secrets.token_hex(12))
        conflict = await self.api('PUT', 'save', stale, token, expected=409)
        self.assertEqual(conflict['rev'], receipt['rev'])
        await self.api('POST', 'logout', {}, token)
        restored = await self.api('POST', 'login', login)
        self.assertEqual(restored['rev'], receipt['rev'])
        self.assertEqual(decoded(restored['doc']), decoded(doc))
        self.assertEqual(decoded(await project(restored['doc'])), decoded(doc))
        print('Settled', char['job'], 'Job 51, carry', grown['jobExp'], flush=True)


if __name__ == '__main__':
    unittest.main(verbosity=2)
