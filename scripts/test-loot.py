"""Loot contracts against a disposable HTTP/PostgreSQL deployment only."""
import concurrent.futures
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT=Path(__file__).resolve().parents[1]

class LootContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get('COFFEE_ISOLATED_TEST')=='1'
        cls.base=os.environ.get('COFFEE_UI_URL','http://127.0.0.1:8786').rstrip('/')+'/api/'
        spec=importlib.util.spec_from_file_location('loot_fixture',ROOT/'scripts/test-native-pipe.py')
        fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
        cls.doc=fixture.document(False)
        cls.doc.pop('stages-seen.v1.pipe-qa-0')
        cls.cid=json.loads(cls.doc['characters.v1'])[0]['id']
        cls.name='lootqa'+secrets.token_hex(4);cls.password=secrets.token_hex(16)
        status,cls.account=cls.call('register',dict(name=cls.name,password=cls.password,doc=cls.doc))
        assert status==200,cls.account
        cls.token=cls.account['token']

    @classmethod
    def call(cls,action,body=None,token=None,method=None):
        headers={'Content-Type':'application/json'}
        if token:headers['x-session']=token
        req=Request(cls.base+action,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
        try:
            with urlopen(req,timeout=30) as r:return r.status,json.load(r)
        except HTTPError as e:
            with e:return e.code,json.load(e)

    def snapshot(self):
        status,value=self.call('save',token=self.token);self.assertEqual(status,200,value);return value

    def start(self,stage='prontera'):
        key='loot-'+secrets.token_hex(12)
        status,value=self.call('run',dict(stage=stage,char=self.cid,key=key,mult=1),self.token)
        self.assertEqual(status,200,value);return key

    def test_01_summon_gear_card_atomic_replay_and_relogin(self):
        before=self.snapshot();key=self.start()
        body=dict(op='loot',key=key,secs=1,kills={'poring':2,'dragon_fly':1,'chonchon':6},dr={'poring':[1,1],'dragon_fly':[1,0]})
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results=list(pool.map(lambda _:self.call('op',body,self.token),range(2)))
        self.assertTrue(all(s==200 for s,r in results),results)
        first=next(r for s,r in results if not r.get('again'));again=next(r for s,r in results if r.get('again'))
        self.assertEqual(first['granted'],again['granted']);self.assertEqual(len(first['granted']['gear']),2)
        self.assertEqual(len(first['granted']['cards']),1)
        self.assertEqual(first['rev'],before['rev']+1)
        account=json.loads(first['doc']['account.v1']);ids={g['uid'] for g in first['granted']['gear']}
        self.assertTrue(ids<={g['uid'] for g in account['inventory']})
        card=str(first['granted']['cards'][0]);self.assertEqual(account['cards'][card],1)
        self.assertEqual(self.snapshot()['doc'],first['doc'])
        self.assertEqual(self.call('op',body|{'secs':2},self.token)[0],409)
        self.assertEqual(self.call('save',dict(doc=first['doc'],rev=first['rev'],wid='loot-save-'+secrets.token_hex(8)),self.token,'PUT')[0],200)
        self.assertEqual(self.call('logout',{},self.token)[0],200)
        self.assertEqual(self.call('save',token=self.token)[0],401)
        status,login=self.call('login',dict(name=self.name,password=self.password));self.assertEqual(status,200,login)
        type(self).token=login['token'];self.assertEqual(login['doc'],first['doc'])

    def test_02_other_original_summon_registries(self):
        for stage,mobs in [('byalan',{'kraken_leg':1}),('geffen',{'argiope_egg':1,'argiope_spawn':1,'kobold_banner':1,'kobold_runner':1})]:
            with self.subTest(stage=stage):
                status,value=self.call('op',dict(op='loot',key=self.start(stage),secs=0,kills=mobs,dr={}),self.token)
                self.assertEqual(status,200,value)

    def test_03_rejections_do_not_grant_or_write(self):
        for kills,dr,seconds in [({'kraken_leg':1},{},0),({'unknown':1},{},0),({'chonchon':-1},{},0),({'poring':1},{'poring':[2,0]},0),({'poring':1},{},900)]:
            with self.subTest(kills=kills,seconds=seconds):
                key=self.start();before=self.snapshot()
                self.assertEqual(self.call('op',dict(op='loot',key=key,secs=seconds,kills=kills,dr=dr),self.token)[0],400)
                self.assertEqual(self.snapshot()['doc'],before['doc']);self.assertEqual(self.snapshot()['rev'],before['rev'])
        body=dict(op='loot',key=self.start(),secs=0,kills={},dr={})
        self.assertEqual(self.call('op',body)[0],401)
        status,other=self.call('register',dict(name='lootqa'+secrets.token_hex(4),password=secrets.token_hex(16),doc={}))
        self.assertEqual(status,200);self.assertEqual(self.call('op',body,other['token'])[0],403)

    def test_04_geffen_boss_jewels_in_account_and_replay(self):
        stages=[('geffen',['gef_argiope','kobold_axe','kobold_hammer','kobold_mace','kobold_leader'],3),
                ('goblin_camp',['goblin_leader','goblin_king'],2),('goblin_throne',['goblin_king_t'],3)]
        for stage,bosses,count in stages:
            with self.subTest(stage=stage):
                before=json.loads(self.snapshot()['doc']['account.v1']).get('jewels',{})
                body=dict(op='loot',key=self.start(stage),secs=0,kills=dict.fromkeys(bosses,1),dr={})
                status,reply=self.call('op',body,self.token)
                self.assertEqual(status,200,reply)
                granted=reply['granted']['jewels'];self.assertEqual(sum(granted.values()),count)
                expected=dict(before)
                for key,n in granted.items():expected[key]=expected.get(key,0)+n
                self.assertEqual(json.loads(reply['doc']['account.v1'])['jewels'],expected)
                status,replay=self.call('op',body,self.token)
                self.assertEqual(status,200);self.assertTrue(replay['again'])
                self.assertEqual(replay['doc'],reply['doc']);self.assertEqual(replay['granted'],reply['granted'])

    def test_05_seeded_accurate_drops_pickup_gating_replay_and_tamper(self):
        # 1. Start a seeded run (sd: True) and verify retry returns the same seed.
        key='seeded-'+secrets.token_hex(12)
        req=dict(stage='prontera',char=self.cid,key=key,mult=1,sl=True,vd=True,sd=True)
        status,run_reply=self.call('run',req,self.token)
        self.assertEqual(status,200,run_reply)
        seed=run_reply.get('seed')
        self.assertIsInstance(seed,int)
        self.assertGreater(seed,0)
        status2,retry_reply=self.call('run',req,self.token)
        self.assertEqual(status2,200,retry_reply)
        self.assertEqual(retry_reply.get('seed'),seed)

        # 2. Arena stage must NOT receive a seed even if sd: True.
        arena_key='arena-'+secrets.token_hex(12)
        st_a,rep_a=self.call('run',dict(stage='mvp_arena',char=self.cid,key=arena_key,mult=1,sd=True),self.token)
        self.assertEqual(st_a,200,rep_a)
        self.assertNotIn('seed',rep_a)

        # 3. Simulate scripted kills + partial pickup-gating using the exact server seed.
        sim_script=f"""
import './scripts/native-host.mjs';
import {{readFileSync}} from 'node:fs';
import {{nativeTower}} from './native-engine.mjs';
const rules=JSON.parse(readFileSync('./client/rules.json','utf8'));
const mapMeta=JSON.parse(readFileSync('./client/assets/maps/endless/map.json','utf8'));
const map={{...mapMeta,walk:{{w:mapMeta.collision.w,h:mapMeta.collision.h,mask:new Uint8Array(readFileSync('./client/assets/maps/endless/'+mapMeta.collision.file))}},warps:[],fires:[],lights:[]}};
const doc={json.dumps(self.snapshot()['doc'])};
const game=nativeTower(doc,{json.dumps(self.cid)},123,map);
game.endless=null;game.stageId='prontera';game.script=rules.stages.prontera;
game.serverDrops=true;
game.dropCap={{mob:999999,card:999999,boss:{{mastering:999999}}}};
game.dropSeed={seed};
game.coffeeDropEco={json.dumps(run_reply.get('dropEconomy'))};
game.coffeeDropOv={json.dumps(run_reply.get('dropOverrides'))};
game.dropsIdx.clear();game.killsBy.clear();game.pickups=[];game.noEgg=new Set();
game.player.dead=false;game.player.x=200;game.player.y=200;game.stats.discovery=1.5;game.stats.pickupRadius=200;
game.updateLootLabels=()=>{{}};
for(const [mobId,count] of [['poring',400],['mastering',8]]){{
  const def=rules.monsters[mobId],cardId=rules.cardDrops[mobId]??null;
  for(let i=0;i<count;i++){{
    game.killsBy.set(mobId,(game.killsBy.get(mobId)??0)+1);
    game.mysteryDrop({{def,x:200,y:200,elite:false,dead:true}},cardId,1,1);
  }}
}}
const allDrops=game.pickups.filter(p=>p.kind==='drop'||p.kind==='egg');
const toTake=allDrops.filter((_,i)=>i%2===0).reverse();
const chosen=new Set(toTake);
const expectedGear=[],expectedCards=[],expectedEggs=[];
for(const pk of toTake){{
  pk.x=200;pk.y=180;pk.magnet=true;
  if(pk.kind==='drop'&&pk.value===0)expectedGear.push([pk.ref,pk.quality]);
  else if(pk.kind==='drop'&&pk.value===1)expectedCards.push(pk.ref);
  else if(pk.kind==='egg')expectedEggs.push(pk.ref);
}}
for(const pk of game.pickups)if(!chosen.has(pk)){{pk.x=99999;pk.y=99999;pk.magnet=false;}}
game.updatePickups(0.1);game.updatePickups(0.1);
const spawnedPoringGear=new Set(allDrops.filter(p=>p.dropMeta?.mob==='poring'&&p.dropMeta?.kind===0).map(p=>p.dropMeta.idx));
let forgedIdx=1;while(forgedIdx<=400&&spawnedPoringGear.has(forgedIdx))forgedIdx++;
console.log(JSON.stringify({{
  kills:Object.fromEntries(game.killsBy),
  dr:game.dropsOut(),
  totalSpawned:allDrops.length,
  takenCount:toTake.length,
  expectedGear:expectedGear.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),
  expectedCards:expectedCards.sort((a,b)=>a-b),
  expectedEggs:expectedEggs.sort((a,b)=>a-b),
  forgedIdx,
}}));
process.exit(0);
"""
        proc=subprocess.run(['node','--input-type=module','-e',sim_script],cwd=str(ROOT),capture_output=True,text=True,check=True)
        sim=json.loads(proc.stdout.strip().splitlines()[-1])
        self.assertGreater(sim['totalSpawned'],sim['takenCount'])
        self.assertGreater(sim['takenCount'],0)

        # 4. Settle the seeded run and verify granted equals ONLY the taken drops!
        body=dict(op='loot',key=key,secs=5,kills=sim['kills'],dr=sim['dr'],disc=1.5)
        status,res=self.call('op',body,self.token)
        self.assertEqual(status,200,res)
        got_gear=sorted([[g['itemId'],g['quality']] for g in res['granted']['gear']])
        got_cards=sorted(res['granted']['cards'])
        got_eggs=sorted(res['granted']['eggs'])
        self.assertEqual(got_gear,sim['expectedGear'])
        self.assertEqual(got_cards,sim['expectedCards'])
        self.assertEqual(got_eggs,sim['expectedEggs'])

        # 5. Replay same intent -> again: True with identical granted.
        status_r,replay=self.call('op',body,self.token)
        self.assertEqual(status_r,200,replay)
        self.assertTrue(replay.get('again'))
        self.assertEqual(replay['granted'],res['granted'])

        # 6. Tampered dr on same run -> 409 intent.
        status_t,tamper=self.call('op',body|{'dr':{}},self.token)
        self.assertEqual(status_t,409,tamper)

        # 7. Forged non-triggered drop index on a fresh seeded run -> 400 with no writes.
        bad_key='seeded-bad-'+secrets.token_hex(12)
        st_b,rep_b=self.call('run',dict(stage='prontera',char=self.cid,key=bad_key,mult=1,sl=True,vd=True,sd=True),self.token)
        self.assertEqual(st_b,200,rep_b)
        before=self.snapshot()
        # Out-of-range / duplicate index is guaranteed invalid for any seed.
        bad_body=dict(op='loot',key=bad_key,secs=5,kills={'poring':10},dr={'poring':[[1,1],[],[0,0]]},disc=0)
        st_bad,res_bad=self.call('op',bad_body,self.token)
        self.assertEqual(st_bad,400,res_bad)
        self.assertEqual(self.snapshot()['rev'],before['rev'])
        self.assertEqual(self.snapshot()['doc'],before['doc'])

if __name__=='__main__':unittest.main(verbosity=2)
