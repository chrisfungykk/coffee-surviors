"""Real HTTP + PostgreSQL tests for advancement. Use an isolated, prepared DB.

Set DATABASE_URL and COFFEE_ISOLATED_TEST=1. The test server binds to a random
loopback port. Feature overrides are scoped to this process, never stored in
the shared environment. Only accounts created by this suite are removed.
"""
import asyncio
from contextlib import contextmanager
from copy import deepcopy
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import unittest
from unittest.mock import patch

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import standalone as game
from scripts import phase3

LEGACY = json.loads((ROOT / 'scripts/fixtures/phase3/legacy.json').read_bytes())
PREVIEW = 'thirdjob'
CHOOSE = 'thirdjob/choose'


def chars(doc):
    return json.loads(doc['characters.v1'])


def save_doc(sample='ready', **overrides):
    fixture = LEGACY['samples'][sample]
    player = {**deepcopy(fixture['character']), **overrides}
    sibling = {**LEGACY['samples']['novice']['character'], 'id': 'sibling', 'name': 'Nia', 'slot': 1}
    return game.valid_doc({
        'characters.v1': json.dumps([player, sibling]),
        'account.v1': json.dumps(LEGACY['accounts'][fixture['loadout']]),
        'pets.v1': json.dumps({'pets': {'poring': 2}}),
    })


@contextmanager
def switches(**overrides):
    # Exercise the production switch resolution without changing other tests'
    # PostgreSQL settings. Every call still reads its real transaction.
    read = game.environment.read

    def overlay(con, *args, **kwargs):
        result = read(con, *args, **kwargs)
        result['settings'].update(overrides)
        return result

    with patch.object(game.environment, 'read', overlay):
        yield


class ThirdJobSession(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        if os.environ.get('COFFEE_ISOLATED_TEST') != '1':
            raise RuntimeError('Requires an isolated PostgreSQL test database')
        app = web.Application()
        app.router.add_route('*', '/api/{action:.*}', game.api)
        app.router.add_get('/ws', game.socket)
        self.client = TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        self.name = 'p3' + secrets.token_hex(6)
        self.password = secrets.token_hex(12)
        self.token = secrets.token_urlsafe()
        self.before = save_doc(exp=73, jobExp=7)
        self.cid = chars(self.before)[0]['id']
        self.rev = 7
        self.choice = dict(char=self.cid, job='rune_knight', rev=self.rev)
        with game.connect() as con:
            self.aid = con.execute(
                'INSERT INTO localro.accounts(name,password_hash,doc,rev) VALUES(%s,%s,%s,%s) RETURNING id',
                (self.name, game.password_hash(self.password), Jsonb(self.before), self.rev),
            ).fetchone()['id']
            self.session(con, self.token)
            con.execute("INSERT INTO localro.storage(account,uid,kind,count) VALUES(%s,'card:4001','card',4)",
                        (self.aid,))
        self.addCleanup(self.cleanup, self.aid, self.name)

    def session(self, con, token):
        con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',
                    (hashlib.sha256(token.encode()).hexdigest(), self.aid))

    def cleanup(self, aid, name):
        with game.connect() as con:
            self.assertTrue(con.execute(
                'SELECT id FROM localro.accounts WHERE id=%s AND name=%s FOR UPDATE',
                (aid, name)).fetchone())
            for table in ('sessions', 'writes', 'runs', 'tower_runs', 'services', 'migrations'):
                con.execute(f'DELETE FROM localro.{table} WHERE account=%s', (aid,))
            con.execute('DELETE FROM localro.accounts WHERE id=%s AND name=%s', (aid, name))

    def snapshot(self):
        with game.connect() as con:
            account = con.execute('SELECT doc,rev FROM localro.accounts WHERE id=%s',
                                  (self.aid,)).fetchone()
            migrations = con.execute(
                "SELECT version,before_doc FROM localro.migrations WHERE account=%s AND version LIKE 'thirdjob:%%'",
                (self.aid,)).fetchall()
            storage = con.execute('SELECT uid,count FROM localro.storage WHERE account=%s',
                                  (self.aid,)).fetchall()
        self.assertEqual(storage, [dict(uid='card:4001', count=4)])
        return account['doc'], account['rev'], migrations

    def seed(self, doc):
        with game.connect() as con:
            con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s', (Jsonb(doc), self.aid))

    async def api(self, action, body=None, *, method='POST', token=None, status=200):
        headers = {'x-session':self.token if token is None else token}
        async with self.client.request(method, '/api/' + action, headers=headers, json=body) as r:
            data = await r.json()
            self.assertIn(r.status, status if isinstance(status, tuple) else (status,),
                          (action, r.status, data.get('error'), data.get('field')))
            return data

    async def preview(self, cid=None):
        return await self.api(PREVIEW, {'char':cid or self.cid})

    async def save(self, doc, rev, *, status=200, **extra):
        body = dict(doc=doc, rev=rev, wid=secrets.token_hex(12), **extra)
        return await self.api('save', body, method='PUT', status=status)


class ThirdJob(ThirdJobSession):
    def assert_changed_once(self, before, result, target):
        doc, rev, backups = self.snapshot()
        original, sibling = chars(before)
        cid = original['id']
        self.assertEqual(backups, [dict(version='thirdjob:v1:' + cid, before_doc=before)])
        self.assertEqual(result, {'ok':True, 'rev':self.rev+1, 'doc':doc})
        self.assertEqual(rev, self.rev+1)
        current, other = chars(doc)
        self.assertEqual(sibling, other)
        self.assertEqual({**before, 'characters.v1':doc['characters.v1']}, doc)
        marker = current['localThirdJob']
        self.assertIs(type(marker.get('at')), int)
        self.assertGreater(marker['at'], 0)
        self.assertEqual(marker, dict(version=1, source=original['job'], job=target, baseLevel=99,
                                      baseJobLevel=70, at=marker['at']))
        self.assertEqual(current, {**original, 'job':target, 'jobLevel':1, 'jobExp':0,
                                   'localThirdJob':marker})

    async def test_session_and_request_validation(self):
        for action in [PREVIEW, CHOOSE]:
            await self.api(action, self.choice, token='', status=401)
            await self.api(action, {'char':'notMine'}, status=404)
            await self.api(action, {'char':False}, status=400)
            await self.api(action, method='GET', status=405)
        for field, value in [('rev', None), ('rev', '7'), ('rev', False), ('rev', -1),
                             ('job', 'unknown'), ('job', None), ('job', [])]:
            error = await self.api(CHOOSE, {**self.choice, field:value}, status=400)
            self.assertEqual(error['field'], 'thirdjob.' + field)
        await self.api(CHOOSE, {**self.choice, 'job':'mechanic'}, status=403)
        self.assertEqual(self.snapshot(), (self.before, self.rev, []))

    async def test_preview_and_choose_same_decision(self):
        for sample, changes, reason in [
            ('base98', {}, 'level'), ('job69', {}, 'jobLevel'),
            ('ready', {'job':'knight', 'jobLevel':50}, 'source'),
            ('ready', {'job':'soul_linker', 'jobLevel':50}, 'taekwon'),
            ('ready', {'job':'star_gladiator', 'jobLevel':50}, 'taekwon'),
            ('novice', {}, 'highNovice'), ('ninja', {}, 'jobLevel'),
            ('gunslinger', {}, 'jobLevel'),
            ('ninja', {'look':{'gender':'?'}, 'jobLevel':70}, 'gender'),
        ]:
            with self.subTest(sample=sample, reason=reason):
                doc = save_doc(sample, **changes)
                cid = chars(doc)[0]['id']
                self.seed(doc)
                preview = await self.preview(cid)
                self.assertFalse(preview['eligible'])
                self.assertEqual(preview['targets'], [])
                self.assertEqual(preview['reason'], reason)
                denied = await self.api(CHOOSE, {**self.choice, 'char':cid}, status=403)
                self.assertEqual(denied['field'], 'thirdjob.' + reason)
                self.assertEqual(self.snapshot(), (doc, self.rev, []))

    async def test_disabled_after_preview_and_wave_two(self):
        self.assertEqual((await self.preview())['targets'], ['rune_knight'])
        for override, reason in [
            ({'phase3':{'classic':False}}, 'waveDisabled'),
            ({'phase3':{'thirdJob':False}}, 'disabled'),
            ({'phase3':{'mentor':False}}, 'mentorDisabled'),
            ({'jobs':{'rune_knight':False}}, 'jobDisabled'),
        ]:
            with switches(**override):
                self.assertEqual((await self.preview())['reason'], reason)
                denied = await self.api(CHOOSE, self.choice, status=403)
                self.assertEqual(denied['field'], 'thirdjob.' + reason)
        self.assertEqual(self.snapshot(), (self.before, self.rev, []))
        next_wave = save_doc(job='champion')
        self.seed(next_wave)
        body = {**self.choice, 'job':'sura'}
        with switches(phase3={'second':False}):
            self.assertEqual((await self.preview())['reason'], 'waveDisabled')
            await self.api(CHOOSE, body, status=403)
        with switches(phase3={}):
            self.assertEqual((await self.preview())['eligible'], phase3.DEFAULTS['second'])
        with switches(phase3={'second':True}):
            self.assertEqual((await self.preview())['targets'], ['sura'])
            self.assert_changed_once(next_wave, await self.api(CHOOSE, body), 'sura')

    async def test_readonly_and_other_legacy_characters(self):
        # Authentication usually runs an old promotion migration. Neither of
        # these endpoints may spend a revision converting a sibling.
        doc = dict(self.before)
        roster = chars(doc)
        roster[1].update(job='swordsman', promotion='knight', jobLevel=50)
        doc['characters.v1'] = json.dumps(roster)
        self.seed(doc)
        preview = await self.preview()
        self.assertEqual(preview, dict(ok=True, rev=self.rev, eligible=True, reason=None,
                                       targets=['rune_knight'], source='lord_knight',
                                       base=99, jobLevel=70, wave='classic'))
        self.assertEqual(self.snapshot(), (doc, self.rev, []))  # cancelled
        self.assert_changed_once(doc, await self.api(CHOOSE, self.choice), 'rune_knight')

    async def test_two_sessions_race_and_old_save(self):
        second = secrets.token_urlsafe()
        with game.connect() as con:
            self.session(con, second)
        self.assertEqual(await self.preview(), await self.api(PREVIEW, self.choice, token=second))
        results = await asyncio.gather(*(
            self.api(CHOOSE, self.choice, token=token, status=(200,409)) for token in (self.token, second)
        ))
        committed, = [item for item in results if item.get('ok')]
        conflict, = [item for item in results if item.get('error') == 'conflict']
        self.assertEqual(conflict['rev'], committed['rev'])
        self.assertEqual(conflict['field'], 'thirdjob.rev')
        self.assert_changed_once(self.before, committed, 'rune_knight')
        await self.api(CHOOSE, self.choice, status=409)
        again = await self.api(CHOOSE, {**self.choice, 'rev':committed['rev']}, status=409)
        self.assertEqual(again['field'], 'thirdjob.already')
        stale = await self.save(self.before, self.rev, status=409)
        self.assertEqual(stale['rev'], committed['rev'])
        self.assertEqual(stale['doc'], committed['doc'])
        self.assert_changed_once(self.before, committed, 'rune_knight')

    async def test_rollback_after_backup_and_update(self):
        transactions = game.rule_transaction
        writes = []

        @contextmanager
        def fail_before_commit():
            with transactions() as con:
                yield con
                writes.append(con.execute(
                    'SELECT a.rev,m.before_doc FROM localro.accounts a JOIN localro.migrations m '
                    'ON a.id=m.account WHERE a.id=%s AND m.version=%s',
                    (self.aid, 'thirdjob:v1:' + self.cid)).fetchone())
                con.execute('SELECT 1/0')  # abort the actual database transaction

        with patch.object(game, 'rule_transaction', fail_before_commit):
            await self.api(CHOOSE, self.choice, status=500)
        self.assertEqual(writes, [dict(rev=self.rev + 1, before_doc=self.before)])
        self.assertEqual(self.snapshot(), (self.before, self.rev, []))
        self.assert_changed_once(self.before, await self.api(CHOOSE, self.choice), 'rune_knight')

    async def test_pending_snapshot_run_and_settlement(self):
        saved = {**self.before, 'run.v1.' + self.cid:json.dumps({'v':1, 'stage':'glast_heim'})}
        self.seed(saved)
        self.assertEqual((await self.preview())['pending']['kind'], 'checkpoint')
        await self.api(CHOOSE, self.choice, status=409)
        self.seed(self.before)
        # The character preview cannot be used as an authorization token. A
        # new run does not bump rev but changes eligibility before choose.
        self.assertTrue((await self.preview())['eligible'])
        key = secrets.token_hex(8)
        run = await self.api('run', {'stage':'glast_heim', 'char':self.cid, 'key':key})
        preview = await self.preview()
        self.assertEqual(preview['reason'], 'pendingRun')
        self.assertEqual(preview['pending'], dict(kind='expedition', stage='glast_heim', run=run['run']))
        denied = await self.api(CHOOSE, self.choice, status=409)
        self.assertEqual(denied['field'], 'thirdjob.pendingRun')
        self.assertEqual(self.snapshot(), (self.before, self.rev, []))
        settled = await self.save(self.before, self.rev, run=run['run'])
        self.assertTrue((await self.preview())['eligible'])
        await self.api(CHOOSE, self.choice, status=409)
        changed = await self.api(CHOOSE, {**self.choice, 'rev':settled['rev']})
        forged = dict(changed['doc'])
        roster = chars(forged)
        roster[0]['jobLevel'] += 1
        forged['characters.v1'] = json.dumps(roster)
        for old in [dict(run=run['run']), dict(rk={'key':key})]:
            denied = await self.save(forged, changed['rev'], status=400, **old)
            self.assertEqual(denied['field'], 'character.growth')
        self.assertEqual(self.snapshot()[:2], (changed['doc'], changed['rev']))

    async def test_open_tower_snapshot_and_start_race(self):
        floor = dict(id=secrets.token_hex(8), account=self.aid, character_id=self.cid,
                     seed=123, wave=1, initial=self.before, talent_rules={}, reward_rules={})
        with game.connect() as con:
            game.tower.insert_floor(con, floor, self.rev)
        preview = await self.preview()
        self.assertEqual(preview['pending'], dict(kind='tower', stage='endless', run=floor['id']))
        await self.api(CHOOSE, self.choice, status=409)
        with game.connect() as con:
            con.execute('UPDATE localro.tower_runs SET status=%s WHERE id=%s',
                        (Jsonb({'status':'pending'}), floor['id']))
        self.assert_changed_once(self.before, await self.api(CHOOSE, self.choice), 'rune_knight')
        # A worker booted with the previous revision must not publish that
        # snapshot after the promotion has already committed.
        with game.connect() as con:
            with self.assertRaisesRegex(RuntimeError, 'conflict'):
                game.tower.insert_floor(con, {**floor, 'id':secrets.token_hex(8)}, self.rev)
            rows = con.execute('SELECT initial FROM localro.tower_runs WHERE account=%s',
                               (self.aid,)).fetchall()
            self.assertEqual(rows, [{'initial':self.before}])

    async def test_unrelated_run_cannot_authorize_growth(self):
        run = await self.api('run', {'stage':'prontera', 'char':'sibling', 'key':secrets.token_hex(8)})
        self.assertTrue((await self.preview())['eligible'])
        changed = await self.api(CHOOSE, self.choice)
        doc = dict(changed['doc'])
        roster = chars(doc)
        roster[0]['jobLevel'] += 1
        doc['characters.v1'] = json.dumps(roster)
        await self.save(doc, changed['rev'], run=run['run'], status=400)
        self.assert_changed_once(self.before, changed, 'rune_knight')

    async def test_plain_save_cannot_create_edit_or_remove_marker(self):
        marker = dict(version=1, source='lord_knight', job='rune_knight', baseLevel=99,
                      baseJobLevel=70, at=1)
        for changes in [dict(localThirdJob=marker),
                        dict(localThirdJob=marker, job='rune_knight', jobLevel=1, jobExp=0)]:
            denied = await self.save(save_doc(**changes), self.rev, status=400)
            self.assertEqual(denied['field'], 'character.advancement')
        changed = await self.api(CHOOSE, self.choice)
        for value in [None, marker]:
            doc = dict(changed['doc'])
            roster = chars(doc)
            if value is None:
                del roster[0]['localThirdJob']
            else:
                roster[0]['localThirdJob'] = value
            doc['characters.v1'] = json.dumps(roster)
            denied = await self.save(doc, changed['rev'], status=400)
            self.assertEqual(denied['field'], 'character.advancement')
        self.assert_changed_once(self.before, changed, 'rune_knight')

    async def test_level_and_equipment_rejections(self):
        changed = await self.api(CHOOSE, self.choice)
        run = await self.api('run', {'stage':'glast_heim', 'char':self.cid, 'key':secrets.token_hex(8)})
        for edit, field in [(dict(level=151), 'character.level'),
                            (dict(equipped={'weapon':'missing'}), 'character.equipment')]:
            doc = dict(changed['doc'])
            roster = chars(doc)
            roster[0].update(edit)
            doc['characters.v1'] = json.dumps(roster)
            denied = await self.save(doc, changed['rev'], status=400, run=run['run'])
            self.assertEqual(denied['field'], field)
        self.assert_changed_once(self.before, changed, 'rune_knight')

    async def advance_and_reload(self, doc, target):
        self.seed(doc)
        cid = chars(doc)[0]['id']
        preview = await self.preview(cid)
        self.assertEqual(preview['targets'], [target])
        request = dict(char=cid, job=target, rev=preview['rev'])
        if preview['wave'] == 'expanded':
            with switches(phase3={'expanded':False}):
                await self.api(CHOOSE, request, status=403)
        if target in ('kagerou', 'oboro'):
            opposite = 'oboro' if target == 'kagerou' else 'kagerou'
            await self.api(CHOOSE, {**request, 'job':opposite}, status=403)
        result = await self.api(CHOOSE, request)
        self.assert_changed_once(doc, result, target)
        # Simulate a lost choose response and a later server-side feature
        # shutdown. Both ordinary read/write and a fresh login must still work.
        with switches(phase3={'thirdJob':False}):
            fresh = await self.api('save', method='GET')
            self.assertEqual(fresh['rev'], result['rev'])
            self.assertEqual(chars(fresh['doc']), chars(result['doc']))
            body = dict(doc=fresh['doc'], rev=fresh['rev'], wid=secrets.token_hex(12))
            receipt = await self.api('save', body, method='PUT')
            self.assertEqual(receipt['rev'], fresh['rev']+1)
            self.assertEqual(await self.api('save', body, method='PUT'), receipt)
            login = await self.api('login', dict(name=self.name, password=self.password), token='')
            self.assertEqual(login['rev'], receipt['rev'])
            self.assertEqual(login['doc'], result['doc'])
            self.assertEqual((await self.preview(cid))['reason'], 'already')

    async def test_advance_lord_knight(self):
        await self.advance_and_reload(self.before, 'rune_knight')

    async def test_direct_kagerou(self):
        await self.advance_and_reload(save_doc('ninja', jobLevel=70), 'kagerou')

    async def test_direct_oboro(self):
        look = {**LEGACY['samples']['ninja']['character']['look'], 'gender':'f'}
        await self.advance_and_reload(save_doc('ninja', jobLevel=70, look=look), 'oboro')

    async def test_direct_rebellion(self):
        await self.advance_and_reload(save_doc('gunslinger', jobLevel=70), 'rebellion')


if __name__ == '__main__':
    unittest.main(verbosity=2)
