"""Real HTTP/PostgreSQL gameplay contracts; requires a disposable deployment."""
import asyncio,concurrent.futures,copy,json,os,secrets,sys,unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request,urlopen
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from standalone import connect,RULES
from psycopg.types.json import Jsonb
import aiohttp
BASE='http://127.0.0.1:8786'
def call(action,body=None,token=None,method=None):
    headers={'Content-Type':'application/json'}
    if token:headers['x-session']=token
    req=Request(BASE+'/api/'+action,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
    try:
        with urlopen(req,timeout=40) as r:return r.status,json.load(r)
    except HTTPError as e:return e.code,json.load(e)
class Gameplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get('COFFEE_ISOLATED_TEST')=='1','Disposable DB only'
        cls.credentials={'name':'fullqa'+secrets.token_hex(4),'password':secrets.token_hex(12)}
        code,cls.login=call('register',cls.credentials|{'doc':{}});assert code==200,cls.login
        cls.aid=cls.login['id'];cls.token=cls.login['token']
        cls.starter=json.loads((ROOT/'var/starter-projections.json').read_text('utf8'))[0]['after']
    def setUp(self):
        self.install(self.starter)
    def install(self,doc):
        with connect() as con:con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),self.aid))
        self.state=self.ok('save');self.cid=json.loads(self.state['doc']['characters.v1'])[0]['id']
    def ok(self,action,body=None,method=None):
        status,value=call(action,body,self.token,method);self.assertEqual(status,200,(action,value));return value
    def op(self,op,**data):return self.ok('op',dict(op=op,wid='full-'+secrets.token_hex(12),**data))
    def bag(self):return json.loads(self.ok('save')['doc']['account.v1'])
    def funded(self):
        doc=copy.deepcopy(self.state['doc']);a=json.loads(doc['account.v1']);a.update(kafra=1000000,materials={'25761':10,'25762':10,'25763':10,'1010':20,'984':20,'985':20},cards={'4001':10},dust=10000,jewels={'g.int.0':5})
        a['inventory'] += [dict(uid='full-sell',itemId=1202,cards=[],quality=0,affixes=[],tier=1,ilvl=8),dict(uid='full-jewel',itemId=1202,cards=[],quality=3,affixes=[],tier=3,ilvl=35)]
        doc['account.v1']=json.dumps(a);self.install(doc)
    def test_01_auth_revision_concurrency(self):
        self.assertEqual(call('save')[0],401)
        self.assertEqual(call('register',self.credentials|{'doc':{}})[0],409)
        self.assertEqual(call('login',self.credentials|{'password':'WrongPassword123'})[0],401)
        import hashlib
        expired=secrets.token_hex(24)
        with connect() as con:con.execute("INSERT INTO localro.sessions(token,account,expires) VALUES(%s,%s,now()-interval '1 minute')",(hashlib.sha256(expired.encode()).hexdigest(),self.aid))
        self.assertEqual(call('save',token=expired)[0],401)
        s=self.ok('save');b=dict(doc=s['doc'],rev=s['rev'],wid='full-save-'+secrets.token_hex(8))
        with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda _:call('save',b,self.token,'PUT'),range(2)))
        self.assertEqual(results[0],results[1]);self.assertEqual(results[0][0],200)
        self.assertEqual(call('save',b|{'rev':-1},self.token,'PUT')[0],409)
        self.assertEqual(call('save',b|{'wid':'full-stale-'+secrets.token_hex(8)},self.token,'PUT')[0],409)
        restored=self.ok('login',self.credentials);self.assertEqual(restored['doc'],self.ok('save')['doc'])
        self.assertEqual(call('logout',{},restored['token'])[0],200);self.assertEqual(call('save',token=restored['token'])[0],401)
    def test_02_all_skill_builds_save_reconnect_and_reset(self):
        builds=json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8'));self.assertEqual(len(builds),69)
        for case in builds:
            with self.subTest(job=case['job'],branch=case['branch']):
                self.install(case['before']);s=self.state
                result=self.ok('save',dict(doc=case['after'],rev=s['rev'],wid='full-build-'+secrets.token_hex(8)),'PUT')
                saved=self.ok('save');self.assertEqual(json.loads(saved['doc']['characters.v1']),json.loads(case['after']['characters.v1']))
                if case['job'] in {c['job'] for c in json.loads(case['after']['characters.v1']) if c.get('localSecondJob')}:
                    b=dict(op='secondSpecReset',char=self.cid,wid='full-reset-'+secrets.token_hex(8));first=self.ok('op',b);self.assertEqual(self.ok('op',b),first)
                    c=json.loads(first['doc']['characters.v1'])[0];self.assertNotIn('spec',c);self.assertEqual(c['talents'],{})
        print('PASS 69 actual talent builds HTTP saved/read; 42 paid specialization resets',flush=True)
    def test_03_shop_refine_sell_atomic_replay(self):
        self.funded();before=self.bag();b=dict(op='buy',ore=1010,count=2,wid='full-buy-'+secrets.token_hex(8))
        first=self.ok('op',b);self.assertEqual(self.ok('op',b),first);self.assertEqual(self.bag()['kafra'],before['kafra']-30)
        self.assertEqual(call('op',b|{'count':3},self.token)[0],409)
        result=self.op('refine',uid='full-sell');self.assertTrue(result['ok']);self.assertEqual(next(i for i in self.bag()['inventory'] if i['uid']=='full-sell')['refine'],1)
        bought=self.op('buyWeapon',char=self.cid,id=1101);self.assertTrue(any(i.get('owner')==self.cid and i['itemId']==1101 for i in json.loads(bought['doc']['account.v1'])['inventory']))
        result=self.op('sell',uids=['full-sell'],cards=[['4001',2]]);self.assertGreater(result['gained'],0);self.assertFalse(any(i['uid']=='full-sell' for i in self.bag()['inventory']));self.assertEqual(self.bag()['cards']['4001'],8)
        snapshot=self.ok('save');status,_=call('op',dict(op='sell',uids=['full-jewel','missing'],cards=[],wid='full-reject-'+secrets.token_hex(8)),self.token);self.assertEqual(status,400);self.assertEqual(self.ok('save'),snapshot)
    def test_04_jewels_and_festival(self):
        self.funded();self.op('jcraft',spec='g.int');self.op('jset',uid='full-jewel',hole=0,key='g.int.0');self.op('junset',uid='full-jewel',hole=0);self.op('jbreak',jewels=[['g.int.0',1]])
        rev=self.ok('save')['rev'];info=self.ok('op',{'op':'gacha'});self.assertEqual(self.ok('save')['rev'],rev)
        result=self.op('gacha',ball=0,char=self.cid,count=3);self.assertEqual(len(result['got']),3);self.assertEqual(result['balls'][0],info['gacha']['balls'][0]-3)
        s=self.ok('save');doc=s['doc'];a=json.loads(doc['account.v1']);a['materials']['25764']=1000;doc['account.v1']=json.dumps(a);self.install(doc)
        # Fragment ids/costs come from the preserved rule fixture below.
        eco=json.loads((ROOT/'var/gameplay-economy.json').read_text('utf8'));s=self.ok('save');a=json.loads(s['doc']['account.v1']);a['materials'][str(eco['fragments'][0])]=1000;s['doc']['account.v1']=json.dumps(a);self.install(s['doc']);self.op('incense',ball=0,count=1)
    def test_05_all_stages_and_invalid_inputs(self):
        doc=copy.deepcopy(self.state['doc']);c=json.loads(doc['characters.v1'])[0];c.update(level=99,jobLevel=50);doc['characters.v1']=json.dumps([c]);self.install(doc)
        for stage in RULES['stages']:
            b=dict(stage=stage,char=self.cid,key='full-stage-'+secrets.token_hex(8),mult=1,speed=1,**({'storyProtocol':1} if RULES['stages'][stage].get('story') else {}))
            if stage in ('niflheim','splendide'):
                status,error=call('run',b,self.token)
                self.assertEqual(status,403)
                self.assertIn('thirdJob' if stage=='splendide' else 'trans',error['missing'])
                continue
            first=self.ok('run',b);self.assertEqual(self.ok('run',b)['run'],first['run'])
        for body in [dict(stage='missing',char=self.cid),dict(stage='prontera',char='foreign'),dict(stage='prontera',char=self.cid,mult=-1),dict(stage='mvp_arena',char=self.cid,mult=2)]:
            status,error=call('run',body|{'key':'full-bad-'+secrets.token_hex(8)},self.token)
            self.assertEqual(status,409 if body.get('stage')=='mvp_arena' else 400)
            if status==409:self.assertEqual(error['error'],'difficultyLimit')
        self.assertEqual(call('run',dict(stage='mvp_arena',char=self.cid,key='full-forged-party',party='not-owned'),self.token)[0],403)
    def test_06_presets_and_isolation(self):
        self.assertEqual(self.ok('presets?char='+self.cid)['presets'],[])
        data={'skills':['bash'],'talents':{},'stats':{'str':1}};self.ok('presets/save',dict(char=self.cid,slot=0,data=data));self.ok('presets/rename',dict(char=self.cid,slot=0,name='QA build'));slots=self.ok('presets',dict(char=self.cid))['presets'];self.assertEqual(slots[0]['slot'],0);self.assertEqual(len(slots),1);self.assertEqual(slots[0]['data'],data);self.assertEqual(slots[0]['name'],'QA build')
        self.assertEqual(call('presets',dict(char='foreign'),self.token)[0],404);self.assertEqual(call('presets/save',dict(char=self.cid,slot=10,data={}),self.token)[0],400)
        self.ok('presets/forget',dict(char=self.cid));self.assertEqual(self.ok('presets?char='+self.cid)['presets'],[])
    def test_07_tower_configuration(self):
        builds=json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8'));case=next(c for c in builds if c['job']=='wizard' and c['branch']==0);self.install(case['after']);info=self.ok('endless',dict(char=self.cid));self.assertTrue(info['eligible'])
        chosen=[s for s in case['pool'] if s not in case['fixed']][:max(0,case['max']-len(case['fixed']))];self.assertTrue(chosen)
        b=dict(char=self.cid,skills=chosen,wid='full-tower-'+secrets.token_hex(8));first=self.ok('endless/skills',b);self.assertEqual(self.ok('endless/skills',b),first);self.assertEqual(first['progress']['skills'],chosen)
        self.assertEqual(call('endless/skills',dict(char=self.cid,skills=['unknown'],wid='full-invalid-skills'),self.token)[0],400)
        doc=self.ok('save')['doc'];chars=json.loads(doc['characters.v1']);chars[0]['endless']['earned']=10000;doc['characters.v1']=json.dumps(chars);self.install(doc)
        eco=json.loads((ROOT/'var/gameplay-economy.json').read_text('utf8'));self.ok('endless/upgrade',dict(char=self.cid,id=eco['towerUp'],wid='full-tower-upgrade'));self.ok('endless/floors/reset',dict(char=self.cid,wid='full-tower-reset'))
    def test_08_arena_mail_reward_once(self):
        key='full-arena-'+secrets.token_hex(8);run=self.ok('run',dict(stage='mvp_arena',char=self.cid,key=key,mult=1,speed=1));kills={b['id']:1 for b in RULES['stages']['mvp_arena']['bosses']}
        self.assertEqual(call('arena-prize',dict(key=key,kills=kills),self.token)[0],400)
        with connect() as con:con.execute("UPDATE localro.runs SET started=now()-interval '2 hours' WHERE id=%s AND account=%s",(run['run'],self.aid))
        self.assertEqual(self.ok('arena-prize',dict(key=key,kills=kills))['got'],1);self.assertEqual(self.ok('arena-prize',dict(key=key,kills=kills))['got'],0)
        letters=self.ok('mail')['mail']
        self.assertEqual(len(letters),2)
        letter=next(row for row in letters if 'cards' in row['attach'])
        weekly=next(row for row in letters if 'jewelDust' in row['attach'])
        self.assertEqual(call('mail/delete',dict(id=letter['id']),self.token)[0],409)
        self.ok('mail/read',dict(id=letter['id']));b=dict(op='mail',id=letter['id'],wid='full-mail-'+secrets.token_hex(8));first=self.ok('op',b);self.assertEqual(self.ok('op',b),first);self.assertEqual(self.bag()['cards']['94147'],1)
        self.assertEqual(call('op',b|{'wid':'full-mail-again-'+secrets.token_hex(8)},self.token)[0],409)
        self.ok('mail/delete',dict(id=letter['id']))
        self.assertEqual(self.ok('mail')['mail'],[weekly])
        before=self.bag()
        weekly_claim=dict(b,id=weekly['id'],wid='full-weekly-'+secrets.token_hex(8))
        receipt=self.ok('op',weekly_claim)
        self.assertEqual(self.ok('op',weekly_claim),receipt)
        self.assertEqual(self.bag()['kafra'],before.get('kafra',0)+500)
        self.assertEqual(self.bag()['jewelDust'],before.get('jewelDust',0)+30)
        self.ok('mail/delete',dict(id=weekly['id']))
        self.assertEqual(self.ok('mail')['mail'],[])
    def test_09_cards_pet_and_character_stats_save(self):
        self.funded();s=self.ok('save');doc=copy.deepcopy(s['doc']);a=json.loads(doc['account.v1']);a['inventory'].append(dict(uid='full-card-gear',itemId=1110,cards=[None],quality=0,affixes=[],tier=1,ilvl=1));doc['account.v1']=json.dumps(a);doc['pets.v1']=json.dumps({'pets':{'poring':{'intimacy':1000,'at':1}}});self.install(doc)
        s=self.ok('save');doc=copy.deepcopy(s['doc']);a=json.loads(doc['account.v1']);a['cards']['4001']-=1;next(i for i in a['inventory'] if i['uid']=='full-card-gear')['cards']=[4001];doc['account.v1']=json.dumps(a)
        self.ok('save',dict(doc=doc,rev=s['rev'],wid='full-card-in-'+secrets.token_hex(8)),'PUT');self.assertEqual(self.bag()['cards']['4001'],9)
        s=self.ok('save');doc=copy.deepcopy(s['doc']);a=json.loads(doc['account.v1']);a['cards']['4001']+=1;next(i for i in a['inventory'] if i['uid']=='full-card-gear')['cards']=[None];doc['account.v1']=json.dumps(a);self.ok('save',dict(doc=doc,rev=s['rev'],wid='full-card-out-'+secrets.token_hex(8)),'PUT');self.assertEqual(self.bag()['cards']['4001'],10)
        s=self.ok('save');forged=copy.deepcopy(s['doc']);a=json.loads(forged['account.v1']);a['cards']['4001']+=1;forged['account.v1']=json.dumps(a);self.assertEqual(call('save',dict(doc=forged,rev=s['rev'],wid='full-card-forged'),self.token,'PUT')[0],403)
        result=self.op('petAccessory',pet='poring');self.assertTrue(json.loads(result['doc']['pets.v1'])['pets']['poring']['acc'])
        self.assertEqual(self.ok('login',self.credentials)['doc'],self.ok('save')['doc'])
    def test_10_tower_real_transport_resume_and_settle(self):
        case=next(c for c in json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8')) if c['job']=='wizard' and c['branch']==0);doc=copy.deepcopy(case['after']);chars=json.loads(doc['characters.v1']);chars[0]['mvpsDefeated']=[key for key,mob in RULES['monsters'].items() if mob.get('boss')];doc['characters.v1']=json.dumps(chars);self.install(doc)
        from tower import Worker
        async def run():
            async with aiohttp.ClientSession() as client:
                ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='start',token=self.token,charId=self.cid,wave=1));started=await ws.receive_json(timeout=25);self.assertEqual(started['t'],'started',started)
                reference=await Worker.start()
                try:
                    await reference.call(dict(op='start',doc=self.state['doc'],char=self.cid,seed=started['seed'],wave=1))
                    packet=dict(t='in',at=0,runs=[0,0,120],from_=0,checks=[]);packet['from']=packet.pop('from_');expected=await reference.call(packet|{'op':'in'});self.assertEqual(expected['ticks'],120)
                    await ws.send_json(packet)
                    for _ in range(80):
                        with connect() as con:r=con.execute('SELECT packets FROM localro.tower_runs WHERE id=%s AND account=%s',(started['run'],self.aid)).fetchone()
                        if r and len(r['packets'])==1:break
                        await asyncio.sleep(.1)
                    self.assertEqual(len(r['packets']),1);await ws.close()
                    ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='resume',token=self.token,run=started['run']));resumed=await ws.receive_json(timeout=25);self.assertEqual(resumed['t'],'resumed',resumed);self.assertEqual(resumed['ticks'],120)
                    await ws.send_json(dict(t='end',claim=expected['claim']));saved=await ws.receive_json(timeout=25);self.assertEqual(saved,{'t':'saved','status':'empty'});await ws.close()
                    ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='resume',token=self.token,run=started['run']));self.assertEqual(await ws.receive_json(timeout=25),saved);await ws.close()
                finally:await reference.close()
        asyncio.run(run())
    def test_11_discard_atomic_cards_replay_and_reconnect(self):
        self.funded();s=self.ok('save');doc=copy.deepcopy(s['doc']);a=json.loads(doc['account.v1']);item=next(i for i in a['inventory'] if i['uid']=='full-sell');item['itemId']=1110;item['cards']=[4001];a['cards']['4001']-=1;doc['account.v1']=json.dumps(a);self.install(doc)
        before=self.bag();b=dict(op='discard',uid='full-sell',wid='full-discard-'+secrets.token_hex(8))
        with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda _:call('op',b,self.token),range(2)))
        self.assertEqual(results[0][0],200,results);self.assertEqual(results[0],results[1]);after=self.bag();self.assertFalse(any(i['uid']=='full-sell' for i in after['inventory']));self.assertEqual(after['cards']['4001'],10);self.assertEqual(after['kafra'],before['kafra'])
        self.assertEqual(call('op',b|{'uid':'full-jewel'},self.token)[0],409)
        s=self.ok('save');a=json.loads(s['doc']['account.v1']);next(i for i in a['inventory'] if i['uid']=='full-jewel')['safe']=True;s['doc']['account.v1']=json.dumps(a);self.install(s['doc']);self.assertEqual(call('op',dict(op='discard',uid='full-jewel',wid='full-discard-safe'),self.token)[0],400)
        equipped=next(iter(json.loads(self.state['doc']['characters.v1'])[0]['equipped'].values()));self.assertEqual(call('op',dict(op='discard',uid=equipped,wid='full-discard-equipped'),self.token)[0],400)
        self.assertEqual(self.ok('login',self.credentials)['doc'],self.ok('save')['doc'])
    def test_12_tower_cleared_floor_rewards_replay(self):
        import subprocess
        case=next(c for c in json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8')) if c['job']=='wizard' and c['branch']==0);doc=copy.deepcopy(case['after']);chars=json.loads(doc['characters.v1']);c=chars[0];c['stats']={key:99 for key in c['stats']};c['mvpsDefeated']=[key for key,m in RULES['monsters'].items() if m.get('boss')];c['endless']={'earned':100000,'spent':0,'ups':json.loads((ROOT/'var/tower-max-upgrades.json').read_text('utf8')),'skills':case['pool'][:case['max']]};doc['characters.v1']=json.dumps(chars);bag=json.loads(doc['account.v1']);
        for item in bag['inventory']:item.update(refine=10,quality=4,ilvl=99,tier=3)
        doc['account.v1']=json.dumps(bag);self.install(doc);before=self.bag()
        async def run():
            async with aiohttp.ClientSession() as client:
                ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='start',token=self.token,charId=self.cid,wave=1));started=await ws.receive_json(timeout=25);self.assertEqual(started['t'],'started',started)
                generated=await asyncio.to_thread(subprocess.run,['node',str(ROOT/'scripts/test-tower-clear-input.mjs')],input=json.dumps(dict(doc=self.state['doc'],char=self.cid,seed=started['seed'])),capture_output=True,text=True,timeout=45)
                self.assertEqual(generated.returncode,0,generated.stderr[-1500:]);reference=json.loads(generated.stdout);self.assertGreater(reference['claim']['cleared'],0)
                await ws.send_json(reference['input'])
                for _ in range(150):
                    with connect() as con:r=con.execute('SELECT packets,status FROM localro.tower_runs WHERE id=%s AND account=%s',(started['run'],self.aid)).fetchone()
                    if r and (r['packets'] or r['status']):break
                    await asyncio.sleep(.1)
                self.assertIsNone(r['status'],r);self.assertEqual(len(r['packets']),1)
                await ws.send_json(dict(t='end',claim=reference['claim']));saved=await ws.receive_json(timeout=25);self.assertEqual(saved,{'t':'saved','status':'pending'});await ws.close()
                after=self.ok('save');char=json.loads(after['doc']['characters.v1'])[0];self.assertGreater(char['endless']['earned'],100000);self.assertGreaterEqual(char['endless']['best'],1)
                self.assertEqual(len(json.loads(after['doc']['account.v1'])['inventory']),len(before['inventory'])+len(reference['loot']))
                ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='resume',token=self.token,run=started['run']));self.assertEqual(await ws.receive_json(timeout=25),saved);await ws.close();self.assertEqual(self.ok('save'),after)
                print('PASS original tower clear, deterministic checks, points/loot, receipt replay',flush=True)
        asyncio.run(run())
    def test_13_tower_forged_claim_and_rewritten_input_rejected(self):
        case=next(c for c in json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8')) if c['job']=='wizard' and c['branch']==0);doc=copy.deepcopy(case['after']);chars=json.loads(doc['characters.v1']);chars[0]['mvpsDefeated']=[key for key,m in RULES['monsters'].items() if m.get('boss')];doc['characters.v1']=json.dumps(chars);self.install(doc);before=self.ok('save')
        async def run():
            async with aiohttp.ClientSession() as client:
                for attack in ['claim','input']:
                    ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='start',token=self.token,charId=self.cid,wave=1));started=await ws.receive_json(timeout=25);self.assertEqual(started['t'],'started',started)
                    if attack=='claim':await ws.send_json(dict(t='end',claim={'wave':1,'cleared':50,'points':999999,'bestWave':50,'score':999999}))
                    else:
                        packet={'t':'in','at':0,'runs':[0,0,120],'from':0,'checks':[]};await ws.send_json(packet)
                        for _ in range(80):
                            with connect() as con:r=con.execute('SELECT packets FROM localro.tower_runs WHERE id=%s AND account=%s',(started['run'],self.aid)).fetchone()
                            if r and r['packets']:break
                            await asyncio.sleep(.1)
                        self.assertEqual(len(r['packets']),1);await ws.send_json(packet|{'runs':[1024,0,120]})
                    reply=await ws.receive_json(timeout=25);self.assertEqual(reply['t'],'error',reply);await ws.close();self.assertEqual(self.ok('save'),before)
                    with connect() as con:row=con.execute('SELECT status FROM localro.tower_runs WHERE id=%s AND account=%s',(started['run'],self.aid)).fetchone()
                    self.assertEqual(row['status']['status'],'error')
        asyncio.run(run())
    def test_14_festival_incense_entry_atomic_replay_and_projection(self):
        self.funded();s=self.ok('save');a=json.loads(s['doc']['account.v1']);a['materials']['7555']=2;s['doc']['account.v1']=json.dumps(a);self.install(s['doc']);b=dict(stage='louyang',char=self.cid,key='full-incense-'+secrets.token_hex(8),mult=1,speed=1,inc=True,incenseProtocol=1)
        self.assertEqual(call('run',{k:v for k,v in b.items() if k!='incenseProtocol'},self.token)[0],426);before=self.ok('save');self.assertEqual(call('op',dict(op='runIncense',wid='full-private-incense'),self.token)[0],501);self.assertEqual(self.ok('save'),before)
        with concurrent.futures.ThreadPoolExecutor(2) as pool:entries=list(pool.map(lambda _:call('run',b,self.token),range(2)))
        self.assertEqual(entries[0][0],200,entries);self.assertEqual(entries[0],entries[1]);first=entries[0][1];self.assertEqual(first.get('used'),1,first);self.assertEqual(first['inc'],1);self.assertEqual(json.loads(first['doc']['account.v1'])['materials']['7555'],1)
        replay=self.ok('run',b);self.assertEqual(replay['run'],first['run']);self.assertEqual(self.bag()['materials']['7555'],1)
        saved=self.ok('save');self.ok('save',dict(doc=first['doc'],rev=saved['rev'],wid='full-incense-save'),'PUT')
        self.assertEqual(call('run',b|{'inc':False},self.token)[0],409)
        other=self.ok('run',b|{'stage':'prontera','key':'full-incense-other-'+secrets.token_hex(8)});self.assertEqual(other.get('used',0),0);self.assertEqual(self.bag()['materials']['7555'],1)
        second=self.ok('run',b|{'key':'full-incense-second-'+secrets.token_hex(8)});self.assertEqual(second['used'],1);self.assertNotIn('7555',self.bag()['materials'])
        empty=self.ok('run',b|{'key':'full-incense-empty-'+secrets.token_hex(8)});self.assertEqual(empty['used'],0);self.assertEqual(empty['inc'],0)
    def test_15_all_promotions_preserve_three_inherited_talent_builds(self):
        import importlib.util,subprocess
        spec=importlib.util.spec_from_file_location('promotion_cases',ROOT/'scripts/test-second-jobs.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        builds=json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8'));completed=0
        for job,base in module.JOBS.items():
            for branch in range(3):
                with self.subTest(job=job,inherited_branch=branch):
                    original=copy.deepcopy(next(b for b in builds if b['job']==base and b['branch']==branch)['after']);c=json.loads(original['characters.v1'])[0];old_id=c['id'];c['id']='inherited-'+job+'-'+str(branch);original['characters.v1']=json.dumps([c]);a=json.loads(original['account.v1'])
                    for item in a['inventory']:
                        if item.get('owner')==old_id:item['owner']=c['id']
                    original['account.v1']=json.dumps(a);self.install(original);before=json.loads(self.state['doc']['characters.v1'])[0]
                    body=dict(stage='prt_castle',char=self.cid,key='inherited-'+secrets.token_hex(8),storyProtocol=1);run=self.ok('run',body)
                    generated=subprocess.run(['node',str(ROOT/'scripts/test-story-rules.mjs'),'--project'],input=json.dumps(dict(doc=self.state['doc'],char=self.cid,stage='prt_castle',offers=run['storyOffers'],promotion=job)),capture_output=True,text=True,timeout=25);self.assertEqual(generated.returncode,0,generated.stderr[-1000:]);doc=json.loads(generated.stdout)
                    self.ok('save',dict(doc=doc,rev=self.state['rev'],run=run['run'],wid='full-inherited-'+secrets.token_hex(8)),'PUT');saved=json.loads(self.ok('save')['doc']['characters.v1'])[0]
                    self.assertEqual(saved['job'],job);self.assertEqual(saved['talents'],before['talents']);self.assertEqual(saved['level'],before['level']);self.assertEqual(saved['equipped'],before['equipped']);self.assertEqual(saved['jobLevel'],1);self.assertEqual(saved['jobExp'],0);completed+=1
        self.assertEqual(completed,42);print('PASS all 14 promotions with three inherited first-job builds',flush=True)
    def test_16_character_isolation_name_release_and_explicit_wipe(self):
        second=copy.deepcopy(json.loads((ROOT/'var/starter-projections.json').read_text('utf8'))[2]['after']);s=self.ok('save');first_chars=json.loads(s['doc']['characters.v1']);second_chars=json.loads(second['characters.v1']);second_chars[0]['slot']=1;self.assertNotEqual(first_chars[0]['id'],second_chars[0]['id']);first_bag=json.loads(s['doc']['account.v1']);first_bag['inventory']+=json.loads(second['account.v1'])['inventory'];s['doc']['characters.v1']=json.dumps(first_chars+second_chars);s['doc']['account.v1']=json.dumps(first_bag);self.install(s['doc']);first_id,second_id=first_chars[0]['id'],second_chars[0]['id'];name='Rename'+secrets.token_hex(4)
        self.ok('name',dict(char=first_id,name=name));self.assertEqual(call('name',dict(char=second_id,name=name),self.token)[0],409)
        for cid in [first_id,second_id]:self.ok('run',dict(stage='prontera',char=cid,key='switch-'+secrets.token_hex(8)))
        s=self.ok('save');doc=copy.deepcopy(s['doc']);chars=json.loads(doc['characters.v1']);chars[0]['name']=name;doc['characters.v1']=json.dumps(chars);self.ok('save',dict(doc=doc,rev=s['rev'],wid='full-rename-save'),'PUT')
        s=self.ok('save');doc=copy.deepcopy(s['doc']);doc['characters.v1']=json.dumps([c for c in json.loads(doc['characters.v1']) if c['id']!=first_id]);bag=json.loads(doc['account.v1']);bag['inventory']=[i for i in bag['inventory'] if i.get('owner')!=first_id];doc['account.v1']=json.dumps(bag);self.ok('save',dict(doc=doc,rev=s['rev'],wid='full-delete-role'),'PUT');self.assertEqual(json.loads(self.ok('save')['doc']['characters.v1'])[0]['id'],second_id)
        self.ok('name',dict(char='future-character',name=name))
        s=self.ok('save');self.ok('save',dict(doc={},rev=s['rev'],wid='full-explicit-wipe',wipe=True),'PUT');self.assertEqual(self.ok('save')['doc'],{});self.ok('name',dict(char='after-wipe-character',name=name))
    def test_17_malformed_requests_duplicate_uids_and_no_partial_writes(self):
        self.funded();before=self.ok('save')
        operations=[dict(op='buy',ore=1010,count=0),dict(op='buy',ore=1010,count=True),dict(op='buy',ore='1010',count=1),dict(op='buy',ore=984,count=101),dict(op='refine',uid='missing'),dict(op='sell',uids=['full-sell','full-sell'],cards=[]),dict(op='sell',uids=[],cards=[['4001',-1]]),dict(op='jbreak',jewels=[['g.int.0',-1]]),dict(op='jset',uid='full-jewel',hole=-1,key='g.int.0'),dict(op='gacha',ball=None,char=self.cid)]
        for index,body in enumerate(operations):
            with self.subTest(operation=body['op'],case=index):self.assertEqual(call('op',body|{'wid':'malformed-'+secrets.token_hex(8)},self.token)[0],400);self.assertEqual(self.ok('save'),before)
        self.assertEqual(call('op',[],self.token)[0],400)
        doc=copy.deepcopy(before['doc']);bag=json.loads(doc['account.v1']);bag['inventory'].append(copy.deepcopy(bag['inventory'][0]));doc['account.v1']=json.dumps(bag);self.assertEqual(call('save',dict(doc=doc,rev=before['rev'],wid='full-duplicate-uid'),self.token,'PUT')[0],403);self.assertEqual(self.ok('save'),before)
        for field,bad in [('cards',None),('inventory',[None]),('inventory',{}),('materials',None),('jewels',[]),('unlocks',{})]:
            with self.subTest(field=field):
                doc=copy.deepcopy(before['doc']);bag=json.loads(doc['account.v1']);bag[field]=bad;doc['account.v1']=json.dumps(bag);status,value=call('save',dict(doc=doc,rev=before['rev'],wid='full-malformed-'+secrets.token_hex(8)),self.token,'PUT');self.assertEqual(status,400,(field,value));self.assertEqual(self.ok('save'),before)
    def test_18_insufficient_materials_reject_without_charge(self):
        doc=copy.deepcopy(self.state['doc']);bag=json.loads(doc['account.v1']);bag.update(kafra=0,materials={},cards={},dust=0,jewels={});doc['account.v1']=json.dumps(bag);self.install(doc);before=self.ok('save')
        operations=[dict(op='buy',ore=1010,count=1),dict(op='buyWeapon',char=self.cid,id=1101),dict(op='refine',uid=bag['inventory'][0]['uid']),dict(op='jcraft',spec='g.int'),dict(op='gacha',ball=0,char=self.cid),dict(op='incense',ball=0,count=1)]
        for body in operations:self.assertEqual(call('op',body|{'wid':'full-insufficient-'+secrets.token_hex(8)},self.token)[0],400);self.assertEqual(self.ok('save'),before)
    def test_19_all_equipment_projections_pass_shape_guards(self):
        from standalone import validate_projection
        cases=json.loads((ROOT/'var/equipment-fixtures.json').read_text('utf8'));self.assertEqual(len(cases),460)
        for case in cases:
            with self.subTest(job=case['job'],gender=case['gender'],slot=case['slot']):validate_projection(case['before'],case['unequipped']);validate_projection(case['unequipped'],case['after'])
        print('PASS 920 original equipment projections under current shape guards',flush=True)
    def test_20_tower_locked_floors_rejected_without_run(self):
        case=next(c for c in json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8')) if c['job']=='wizard' and c['branch']==0);doc=copy.deepcopy(case['after']);chars=json.loads(doc['characters.v1']);chars[0]['mvpsDefeated']=[key for key,m in RULES['monsters'].items() if m.get('boss')];doc['characters.v1']=json.dumps(chars);self.install(doc)
        with connect() as con:before_count=con.execute('SELECT count(*) n FROM localro.tower_runs WHERE account=%s',(self.aid,)).fetchone()['n']
        async def run():
            async with aiohttp.ClientSession() as client:
                for wave in [0,61,10001,'1',True]:
                    ws=await client.ws_connect(BASE+'/ws?endless=1');await ws.send_json(dict(t='start',token=self.token,charId=self.cid,wave=wave));reply=await ws.receive_json(timeout=25);self.assertEqual(reply['t'],'error',reply);await ws.close()
            with connect() as con:self.assertEqual(con.execute('SELECT count(*) n FROM localro.tower_runs WHERE account=%s',(self.aid,)).fetchone()['n'],before_count)
        asyncio.run(run())

if __name__=='__main__':unittest.main(verbosity=2)
