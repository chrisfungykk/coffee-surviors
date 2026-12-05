"""Verify the shipped console routes and settings using an in-memory transaction."""
import asyncio
import copy
import json
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import AsyncMock

from aiohttp import web
from aiohttp.test_utils import make_mocked_request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DATABASE_URL'] = ''
import standalone as game
from scripts import environment as env, admin


class Memory:
    def __init__(self):
        self.state = dict(revision=0, settings={'talents': {'legacy': {'maxRank': 5}}})

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def execute(self, query, args=None):
        if query.startswith('UPDATE localro.environment '):
            self.state['settings'] = copy.deepcopy(args[0].obj)
            self.state['revision'] += 1
        else:
            assert query.startswith('SELECT revision,settings FROM localro.environment')
        return self

    def fetchone(self):
        return copy.deepcopy(self.state)


async def check():
    db = Memory()
    token = secrets.token_hex(32)
    os.environ['COFFEE_ADMIN_TOKEN'] = token
    app = admin.application(lambda: db, game.RULES, lambda: {}, game.password_hash)

    async def request(path, method='GET', body=None):
        req = make_mocked_request(method, path, app=app, headers={
            'Host': 'localhost', 'Authorization': 'Bearer '+token, 'Content-Type': 'application/json'})
        req.json = AsyncMock(return_value=body or {})
        req._match_info = match = await app.router.resolve(req)
        try:
            return await match.handler(req)
        except web.HTTPException as error:
            return error

    for page in ('affixes','equipment','cards','skills','library','rewards','proposals','combat'):
        assert (await request('/console/'+page)).status == 404
        for method in ('GET','POST'):
            assert (await request('/api/'+page, method)).status == 404
    for path in ('/tree','/assets/tree.html','/assets/combat.js','/assets/practice.html','/assets/proposals.js'):
        assert (await request(path)).status == 404
    for action in ('workshop','check','propose'):
        req = make_mocked_request('POST','/api/training/'+action,headers={'Host':'localhost'},
                                  match_info={'action':'training/'+action})
        assert (await game.api(req)).status == 404
    for key in ('gradeAffixCounts','drops','cardRates','equipmentRates','jobs','skillLibrary',
                'skillSlots','talents','treeLayout','jobSkills','rewardRules'):
        result = await request('/api/environment','POST',dict(revision=0, changes={key:{},'difficulty':2}))
        assert result.status == 400 and db.state['revision'] == 0, key
        try:
            env.patch_data('0002_test.py', ('PATCH = '+repr({key:{}})).encode(),game.RULES)
        except env.Invalid:
            pass
        else:
            raise AssertionError(key)
    changes = {key: {next(iter(env.ITEMS[kind])): {'name':'Test'}} for key,kind in env.LIBRARIES.items()}
    changes.update(refine={'1':88}, difficulty=3)
    for key,value in changes.items():
        result = await request('/api/environment','POST',dict(revision=db.state['revision'],changes={key:value}))
        assert result.status == 200, (key,result.body)
    saved = json.loads((await request('/api/environment')).body)
    assert saved['revision'] == 6
    assert all(saved['settings'][key] == value for key,value in changes.items())
    assert db.state['settings']['talents'] == {'legacy':{'maxRank':5}}
    print('PASS retired routes, settings and patches, six writes and legacy data')


if __name__ == '__main__':
    asyncio.run(check())
