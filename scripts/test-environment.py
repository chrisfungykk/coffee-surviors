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
    def setUp(self):
        with app.connect() as con:
            settings=env.read(con)['settings']
            env.update(con,{key:{item:None for item in settings[key]} for key in ('drops','cardRates')},app.RULES)
    def trip(self,mult=1,stage='prontera'):
        key=uuid.uuid4().hex
        self.call('run',dict(stage=stage,char=self.cid,key=key,mult=mult))
        return key
    def test_geffen_jewel_rate_snapshot(self):
        stage='goblin_throne'
        with app.connect() as con:previous=env.read(con)['settings']['rewardRules'].get(stage)
        try:
            self.configure(rewardRules={stage:{'boss.emerald':{'normalRate':0}}})
            stopped=self.trip(stage=stage)
            self.configure(rewardRules={stage:{'boss.emerald':{'normalRate':100}}})
            guaranteed=self.trip(stage=stage)
            for key,total in [(stopped,0),(guaranteed,3)]:
                result=self.call('op',dict(op='loot',key=key,kills={'goblin_king_t':1},secs=0,dr={}))
                self.assertEqual(sum(result['granted'].get('jewels',{}).values()),total)
        finally:self.configure(rewardRules={stage:previous})

    def test_stage_monster_snapshot_and_native_drops(self):
        self.configure(stageMonsters={'prontera':['zombie']})
        try:
            key=self.trip()
            self.configure(stageMonsters={'prontera':None})
            body=dict(op='loot',key=key,secs=1,kills={'zombie':2},dr={'zombie':[2,1]})
            result=self.call('op',body)['granted']
            self.assertEqual(result['cards'],[4038])
            self.assertEqual(len(result['gear']),2)
            self.assertTrue(all(item['itemId'] in {2212,2608} for item in result['gear']))
            self.assertEqual(self.call('op',body)['granted'],result)
            with self.assertRaises(app.Reject) as rejection:self.call('op',body|{'key':self.trip()})
            self.assertEqual(rejection.exception.body.get('field'),'loot.monster')
        finally:self.configure(stageMonsters={'prontera':None})

    def test_talent_setting_validation(self):
        node='mage.1.energy_coat';parent='mage.1.coldbolt_dmg'
        self.configure(talents={node:dict(requires=[dict(id=parent,rank=2)],points=1,maxRank=8,values={'stat.damageReduction':0.27})})
        try:
            rule=self.call('environment',{},'GET')['settings']['talents'][node]
            self.assertEqual(rule['requires'],[dict(id=parent,rank=2)])
            for invalid in ({'maxRank':0},{'values':{'unused':1}},{'requires':[dict(id=node,rank=1)]}):
                with self.assertRaises(env.Invalid):self.configure(talents={node:invalid})
            with self.assertRaises(env.Invalid):self.configure(talents={parent:{'maxRank':1}})
        finally:self.configure(talents={node:None})

    def test_difficulty_and_loot(self):
        self.configure(difficulty=2,stages={'prontera':3})
        self.trip(3)
        with self.assertRaises(app.Reject) as exc:self.trip(4)
        self.assertEqual(exc.exception.body['error'],'difficultyLimit')
        self.configure(stages={'prontera':None})
        with self.assertRaises(app.Reject):self.trip(3)
        for chance in (0,100):
            self.configure(drops={'1202':{'rate':chance,'scope':'kill'},'2102':0})
            body=dict(op='loot',key=self.trip(),secs=1,kills={'poring':2},dr={'poring':[2,0]})
            reply=self.call('op',body)
            self.assertEqual([g['itemId'] for g in reply['granted']['gear']],[1202,1202] if chance else [])
            self.assertEqual(self.call('op',body)['granted'],reply['granted'])
    def test_settlement_equipment_and_cards(self):
        self.configure(drops={'2254':100,'1202':{'rate':100,'scope':'run'}},cardRates={'4001':100,'4002':0})
        def collect(kills,dr):
            body=dict(op='loot',key=self.trip(),secs=1,kills=kills,dr=dr)
            reply=self.call('op',body)
            self.assertEqual(self.call('op',body)['granted'],reply['granted'])
            return reply['granted']
        for report in ({},{'poring':[0,0]},{'poring':[0,2]}):
            result=collect({'poring':2},report)
            self.assertCountEqual([x['itemId'] for x in result['gear']],[1202,2254])
            self.assertEqual(result['cards'],[4001])
        self.assertEqual(collect({},{}),{'gear':[],'cards':[],'eggs':[]})
        self.configure(drops={'2254':{'rate':100,'scope':'kill'},'1202':0},cardRates={'4001':{'rate':100,'scope':'kill'}})
        result=collect({'poring':2},{})
        self.assertEqual(result['gear'],[])
        self.assertEqual(result['cards'],[4001,4001])
        body=dict(op='loot',key=self.trip(stage='payon'),secs=1,kills={'angeling':1},dr={})
        self.assertEqual([g['itemId'] for g in self.call('op',body)['granted']['gear']],[2254])
        self.configure(cardRates={'4001':0})
        self.assertEqual(collect({'poring':2},{'poring':[2,2]})['cards'],[])
        self.configure(cardRates={'4001':None})
        self.assertEqual(collect({'poring':2},{'poring':[0,2]})['cards'],[4001,4001])
        for rule in ({'scope':'invalid','rate':100},{'scope':'kill','rate':101}):
            with self.assertRaises(env.Invalid):self.configure(cardRates={'4001':rule})
        with self.assertRaises(env.Invalid):self.configure(cardRates={'999999':100})

    def test_shared_settlement_is_rolled_once(self):
        self.configure(drops={'2254':100},cardRates={'4001':100})
        first=self.account
        other=app.dispatch('POST','register',{'name':'team'+secrets.token_hex(4),'password':secrets.token_hex(12),'doc':first['doc']},'')
        for first_kills in (0,1):
            key=uuid.uuid4().hex
            roster={p['id']:{'name':p['name'],'char':self.cid} for p in (first,other)}
            app.save_party_trip({'stage':'prontera','diff':{},'gk':key},roster)
            for player,kills in ((first,first_kills),(other,3)):
                run=uuid.uuid4().hex
                app.dispatch('POST','run',dict(stage='prontera',party=key,mult=1,char=self.cid,key=run),player['token'])
                body=dict(op='gloot',key=run,secs=1,kills={'poring':kills},dr={})
                view=app.dispatch('POST','op',body,player['token'])['view']
                self.assertEqual(app.dispatch('POST','op',body,player['token'])['view']['drops'],view['drops'])
            self.assertEqual([d['ref'] for d in view['drops'] if d['kind']=='gear'],[2254])
            self.assertEqual([d['ref'] for d in view['drops'] if d['kind']=='card'],[4001])

    def test_dark_snake_lord_mail(self):
        name='snake'+secrets.token_hex(4);password=secrets.token_hex(12)
        target=app.dispatch('POST','register',{'name':name,'password':password,'doc':{}},'')
        body={'account':target['id'],'pet':'dark_snake_lord','requestId':str(uuid.uuid4())}
        def send(data):
            with app.connect() as con:return env.gift(con,data,app.RULES)['id']
        def claim(mid):
            request={'op':'mail','id':mid,'wid':uuid.uuid4().hex}
            result=app.dispatch('POST','op',request,target['token'])
            self.assertEqual(result['rev'],app.dispatch('POST','op',request,target['token'])['rev'])
            return json.loads(result['doc']['pets.v1'])['pets']['dark_snake_lord']
        mid=send(body)
        self.assertEqual(send(body),mid)
        self.assertFalse(any(x['id']==mid for x in self.call('mail',{},'GET')['mail']))
        with self.assertRaises(app.Reject):self.call('op',{'op':'mail','id':mid,'wid':uuid.uuid4().hex})
        letter=next(x for x in app.dispatch('GET','mail',{},target['token'])['mail'] if x['id']==mid)
        self.assertEqual(letter['attach']['pets'],[{'item':9148,'id':'dark_snake_lord'}])
        pet=claim(mid)
        self.assertEqual(pet['intimacy'],250)
        self.assertEqual(claim(send({**body,'requestId':str(uuid.uuid4())})),pet)
        saved=app.dispatch('POST','login',{'name':name,'password':password},'')['doc']
        self.assertEqual(json.loads(saved['pets.v1'])['pets']['dark_snake_lord'],pet)
        with self.assertRaises(env.Invalid):send({**body,'pet':'unknown'})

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

    def test_overtime_loot_still_uses_server_clock(self):
        key=self.trip()
        seconds=app.RULES['stages']['prontera']['runLength']+61
        body=dict(op='loot',key=key,secs=seconds,kills={'poring':1},dr={'poring':[1,0]})
        with self.assertRaises(app.Reject) as exc:self.call('op',body)
        self.assertEqual(exc.exception.body['error'],'clock')
        with app.connect() as con:
            con.execute("UPDATE localro.runs SET started=now()-(%s * interval '1 second') WHERE account=%s AND key=%s",
                        (seconds,self.account['id'],key))
        reply=self.call('op',body)
        self.assertEqual(self.call('op',body)['granted'],reply['granted'])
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
    def test_operator_account_lifecycle(self):
        username='op'+secrets.token_hex(6)
        password=secrets.token_urlsafe(16)
        async def run():
            with patch.dict(os.environ,COFFEE_ADMIN_TOKEN=''):
                webapp=admin.application(app.connect,app.RULES,lambda:{},app.password_hash)
            async def request(method,path,body=None,cookie=None,extra=None):
                headers={'Host':'127.0.0.1:8789','Content-Type':'application/json',**(extra or {})}
                if cookie:headers['Cookie']=admin.COOKIE+'='+cookie
                req=make_mocked_request(method,'/api/'+path,headers=headers,app=webapp)
                req.json=AsyncMock(return_value=body or {})
                match=await webapp.router.resolve(req);req._match_info=match
                return await match.handler(req)
            credentials={'username':username,'password':password}
            initial=await request('GET','session')
            self.assertTrue(json.loads(initial.body)['setupRequired'])
            self.assertEqual((await request('GET','environment')).status,401)
            self.assertEqual((await request('POST','setup',credentials,extra={'Host':'example.test'})).status,403)
            self.assertEqual((await request('POST','setup',credentials,extra={'Origin':'http://other.test'})).status,403)
            self.assertEqual((await request('POST','setup',{**credentials,'password':'123'})).status,400)
            created=await request('POST','setup',credentials)
            self.assertEqual(created.status,200)
            cookie=created.cookies[admin.COOKIE]
            self.assertTrue(cookie['httponly']);self.assertEqual(cookie['samesite'],'Strict')
            self.assertEqual((await request('POST','setup',credentials)).status,409)
            self.assertEqual((await request('GET','environment',cookie=cookie.value)).status,200)
            self.assertEqual((await request('POST','logout',cookie=cookie.value)).status,200)
            self.assertEqual((await request('GET','environment',cookie=cookie.value)).status,401)
            self.assertEqual((await request('POST','login',{**credentials,'password':'incorrect'})).status,401)
            login=await request('POST','login',credentials)
            self.assertEqual(login.status,200)
            key=login.cookies[admin.COOKIE].value
            state=json.loads((await request('GET','session',cookie=key)).body)
            self.assertEqual(state,{'username':username,'setupRequired':False})
            with app.connect() as con:
                row=con.execute('SELECT password_hash FROM localro.operator_account WHERE id=1').fetchone()
                self.assertNotEqual(row['password_hash'],password)
                con.execute("UPDATE localro.operator_sessions SET expires=now()-interval '1 second' WHERE digest=%s",(admin.digest(key),))
            self.assertEqual((await request('GET','environment',cookie=key)).status,401)
        try:asyncio.run(run())
        finally:
            with app.connect() as con:con.execute('DELETE FROM localro.operator_account WHERE username=%s',(username,))

    def test_operator_http(self):
        async def run():
            token=secrets.token_hex(32)
            with patch.dict(os.environ,COFFEE_ADMIN_TOKEN=token):
                webapp=admin.application(app.connect,app.RULES,lambda:app.native({},{'op':'adminCatalog'}),app.password_hash)
            async def request(key):
                req=make_mocked_request('GET','/api/environment',headers={'Authorization':'Bearer '+key},app=webapp)
                match=await webapp.router.resolve(req);req._match_info=match
                return await match.handler(req)
            self.assertEqual((await request('wrong')).status,401)
            response=await request(token)
            self.assertEqual(response.status,200)
            self.assertEqual(json.loads(response.body)['items']['1101'],'長劍')
            self.assertEqual(json.loads(response.body)['cards']['4001'],'波利卡片')
            self.assertEqual(set(json.loads(response.body)['cards']),set(app.RULES['cardIds']))
            with patch.dict(os.environ,COFFEE_ADMIN_TOKEN=''):
                webapp=admin.application(app.connect,app.RULES,lambda:{},app.password_hash)
            self.assertEqual((await request(token)).status,401)
        asyncio.run(run())

if __name__=='__main__':unittest.main()
