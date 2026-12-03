"""Run with COFFEE_ISOLATED_TEST=1 against a disposable Coffee database."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import secrets
import shutil
import sys
import tempfile
import unittest
import uuid
from unittest.mock import AsyncMock, patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import standalone as app
from scripts import admin,environment as env
from aiohttp.test_utils import make_mocked_request

class Environment(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get('COFFEE_ISOLATED_TEST')=='1'
        with app.connect() as con:cls.previous=env.read(con)['settings']
        spec=importlib.util.spec_from_file_location('loot_fixture',ROOT/'scripts/test-native-pipe.py')
        fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
        doc=fixture.document(False);doc.pop('stages-seen.v1.pipe-qa-0',None)
        cls.cid=json.loads(doc['characters.v1'])[0]['id']
        cls.account=app.dispatch('POST','register',{'name':'ops'+secrets.token_hex(4),'password':secrets.token_hex(12),'doc':doc},'')
    @classmethod
    def tearDownClass(cls):
        from psycopg.types.json import Jsonb
        with app.connect() as con:con.execute('UPDATE localro.environment SET settings=%s,revision=revision+1 WHERE id=1',(Jsonb(cls.previous),))
    def call(self,action,b,method='POST'):
        return app.dispatch(method,action,b,self.account['token'])
    def configure(self,**fields):
        with app.connect() as con:return env.update(con,fields,app.RULES)
    def trip(self,mult=1):
        key=uuid.uuid4().hex
        self.call('run',dict(stage='prontera',char=self.cid,key=key,mult=mult))
        return key
    def test_difficulty_and_loot(self):
        self.configure(difficulty=2,stages={'prontera':3})
        self.trip(3)
        with self.assertRaises(app.Reject) as exc:self.trip(4)
        self.assertEqual(exc.exception.body['error'],'difficultyLimit')
        self.configure(stages={'prontera':None})
        with self.assertRaises(app.Reject):self.trip(3)
        for chance in (0,100):
            self.configure(drops={'1202':chance,'2102':0})
            body=dict(op='loot',key=self.trip(),secs=1,kills={'poring':2},dr={'poring':[2,0]})
            reply=self.call('op',body)
            self.assertEqual([g['itemId'] for g in reply['granted']['gear']],[1202,1202] if chance else [])
            self.assertEqual(self.call('op',body)['granted'],reply['granted'])
    def test_gift_presence_and_claim(self):
        self.call('presence',{})
        body={'account':self.account['id'],'item':1202,'quantity':2,'requestId':str(uuid.uuid4())}
        with app.connect() as con:
            roster=env.players(con,self.account['name'])
            self.assertTrue(roster['rows'][0]['online'])
            mid=env.gift(con,body,app.RULES)['id']
            self.assertEqual(mid,env.gift(con,body,app.RULES)['id'])
        other=app.dispatch('POST','register',{'name':'ops'+secrets.token_hex(4),'password':secrets.token_hex(12),'doc':{}},'')
        self.assertFalse(any(x['id']==mid for x in app.dispatch('GET','mail',{},other['token'])['mail']))
        self.assertTrue(any(x['id']==mid for x in self.call('mail',{},'GET')['mail']))
        intent={'op':'mail','id':mid,'wid':uuid.uuid4().hex}
        first=self.call('op',intent)
        self.assertEqual(first['rev'],self.call('op',intent)['rev'])
        self.assertTrue(next(x for x in self.call('mail',{},'GET')['mail'] if x['id']==mid)['claimed'])
        with self.assertRaises(app.Reject):self.call('op',{**intent,'wid':uuid.uuid4().hex})
        with app.connect() as con:
            con.execute("UPDATE localro.sessions SET last_seen=now()-interval '2 minutes' WHERE account=%s",(self.account['id'],))
            self.assertFalse(env.players(con,self.account['name'])['rows'][0]['online'])
    def test_refine(self):
        from psycopg.types.json import Jsonb
        doc=dict(self.account['doc'])
        bag=json.loads(doc['account.v1'])
        item={'uid':'ops-test-sword','itemId':1202,'cards':[],'refine':0,'affixes':[]}
        bag['inventory']=[item];bag['materials']={'1010':10,'1011':10,'984':10,'985':10}
        doc['account.v1']=json.dumps(bag)
        for chance in (0,100):
            self.configure(refine={'1':chance})
            with app.connect() as con:
                con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(doc),self.account['id']))
            operation={'op':'refine','uid':item['uid'],'wid':uuid.uuid4().hex}
            reply=self.call('op',operation)
            self.assertEqual(reply['ok'],bool(chance))
            self.assertEqual(self.call('op',operation)['rev'],reply['rev'])
            stored=json.loads(self.call('save',{},'GET')['doc']['account.v1'])
            self.assertEqual(sum(stored['materials'].values()),39)
            self.assertEqual([x.get('refine') for x in stored['inventory'] if x['uid']==item['uid']],[1] if chance else [])
    def test_patch_and_public_bulletin(self):
        name='9999_qa_'+secrets.token_hex(4)+'.py'
        original=env.PATCHES
        with tempfile.TemporaryDirectory() as tmp,patch.object(env,'PATCHES',Path(tmp)):
            try:
                for file in original.glob('*.py'):shutil.copyfile(file,env.PATCHES/file.name)
                with app.connect() as con:
                    raw=b'PATCH = {"marquee":"weekend"}'
                    env.install_patches(con,app.RULES,(name,raw))
                    self.assertEqual(next(p for p in env.patches(con) if p['filename']==name)['state'],'installed')
                    rev=env.read(con)['revision']
                    env.install_patches(con,app.RULES)
                    self.assertEqual(rev,env.read(con)['revision'])
                    with self.assertRaises(env.Invalid):env.patch_data('0002_bad.py',b'PATCH = print(1)',app.RULES)
                    with self.assertRaises(env.Invalid):env.patch_data('../bad.py',raw,app.RULES)
                self.assertEqual(app.dispatch('GET','environment',{},'')['settings']['marquee'],'weekend')
            finally:
                with app.connect() as con:con.execute('DELETE FROM localro.environment_patches WHERE filename=%s',(name,))
    def test_operator_http(self):
        async def run():
            token=secrets.token_hex(32)
            with patch.dict(os.environ,COFFEE_ADMIN_TOKEN=token):
                webapp=admin.application(app.connect,app.RULES,lambda:app.native({},{'op':'adminCatalog'}))
            async def request(key):
                req=make_mocked_request('GET','/api/environment',headers={'Authorization':'Bearer '+key},app=webapp)
                match=await webapp.router.resolve(req);req._match_info=match
                return await match.handler(req)
            self.assertEqual((await request('wrong')).status,401)
            response=await request(token)
            self.assertEqual(response.status,200)
            self.assertEqual(json.loads(response.body)['items']['1101'],'長劍')
        asyncio.run(run())

if __name__=='__main__':unittest.main()
