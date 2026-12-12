"""Real HTTP, PostgreSQL and party WebSocket checks on a disposable database.

Run after prepare-client.py with COFFEE_ISOLATED_TEST=1. The settlement tests
send the game's Rw output, advancing the server clock for test rows only.
"""
import asyncio
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import secrets
import unittest
from unittest.mock import patch

from psycopg.types.json import Jsonb

suite = importlib.util.spec_from_file_location('advancement', Path(__file__).with_name('test-thirdjob.py'))
fixtures = importlib.util.module_from_spec(suite)
suite.loader.exec_module(fixtures)
game, chars = fixtures.game, fixtures.chars
save_doc, switches = fixtures.save_doc, fixtures.switches
T4, T5 = 'niflheim', 'splendide'


async def victory(doc, stage):
    # Exercise the real end-of-run projection with a controlled MVP report.
    # No client-supplied character stats, GS, or stage flags in the API request.
    script = """
      import {q} from './scripts/phase3-fixtures.mjs';
      import {readFileSync} from 'node:fs';
      q.cg(1);
      q.Uu(JSON.parse(readFileSync(0,'utf8')));
      const c=q.js().find(c=>c.id!=='sibling'),stage=process.argv[1],rules=q.pt[stage];
      q.Rw(c,{stage,kills:300,level:35,win:true,time:rules.runLength+5,
        mvps:[rules.bosses.at(-1).id],baseExp:125,jobExp:80,loot:[],cards:[],eggs:[]});
      process.stdout.write(JSON.stringify(q.Jc()));
    """
    proc = await asyncio.create_subprocess_exec(
        'node', '--input-type=module', '-e', script, stage, cwd=fixtures.ROOT,
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
    stdout, _ = await proc.communicate(json.dumps(doc).encode())
    if proc.returncode:
        raise RuntimeError('Settlement projection failed')
    return json.loads(stdout)


class Admission(fixtures.ThirdJobSession):
    def request_run(self, stage, **fields):
        return dict(char=self.cid, stage=stage, key=secrets.token_hex(12), sd=True, **fields)

    def count_runs(self):
        with game.connect() as con:
            return con.execute('SELECT count(*) AS n FROM localro.runs WHERE account=%s',
                               (self.aid,)).fetchone()['n']

    def age_run(self, rid, seconds):
        with game.connect() as con:
            con.execute("UPDATE localro.runs SET started=now()-%s*interval '1 second' "
                        "WHERE id=%s AND account=%s", (seconds,rid,self.aid))

    async def advance(self, sample='ready', **changes):
        self.seed(save_doc(sample, **changes))
        return await self.api(fixtures.CHOOSE, self.choice)

    async def test_niflheim_rank_equipment_predecessor_and_switch(self):
        for changes, reason in [
            ({'job':'knight', 'jobLevel':50}, 'trans'),
            ({'equipped':{}}, 'gs'),
            ({'mvpsDefeated':[]}, 'mvp'),
            ({'equipped':{'weapon':'missing'}}, 'equipment'),
        ]:
            self.seed(save_doc(**changes))
            denied = await self.api('run', self.request_run(T4, gs=999), status=403)
            self.assertIn(reason, denied['missing'])
        self.seed(self.before)
        with switches(phase2={'niflheim':False}):
            denied = await self.api('run', self.request_run(T4), status=403)
            self.assertEqual(denied['error'], 'stageDisabled')
        denied = await self.api('run', self.request_run(T4, t3=1), status=403)
        self.assertEqual((denied['gs'], denied['requiredGs']), (640,720))
        for invalid in [dict(t3=16), dict(speed=9), dict(t3=1,easy=True)]:
            await self.api('run', self.request_run(T4, **invalid), status=400)
        self.assertEqual(self.count_runs(), 0)
        await self.api('run', self.request_run(T4))
        self.assertEqual(self.count_runs(), 1)

    async def test_niflheim_clear_before_advancement(self):
        doc = save_doc('gs640')
        self.seed(doc)
        request = self.request_run(T4, speed=3)
        entered = await self.api('run', request)
        rid = entered['run']
        won = await victory(doc, T4)
        self.assertIn(T4, next(c for c in chars(won) if c['id']==self.cid)['stagesCleared'])
        forged = await self.save(won, self.rev, status=403)
        self.assertEqual(forged['field'], 'character.stagesCleared')
        early = await self.save(won, self.rev, run=rid, status=403)
        self.assertEqual(early['error'], 'clock')
        self.age_run(rid, 222)
        with switches(phase2={'niflheim':False}):
            self.assertEqual(await self.api('run', request), entered)
            reply = await self.api('op', dict(op='runstate',key=request['key']))
            self.assertEqual(reply, {'s':'open', **entered})
            receipt = await self.save(won, self.rev, run=rid)
        await self.api(fixtures.CHOOSE, {**self.choice,'rev':receipt['rev']})
        await self.api('run', self.request_run(T5))

    async def test_niflheim_clear_after_advancement_then_splendide(self):
        advanced = await self.advance('gs640')
        denied = await self.api('run', self.request_run(T5), status=403)
        self.assertEqual(denied['missing'], ['niflheim'])
        request = self.request_run(T4)
        rid = (await self.api('run', request))['run']
        won = await victory(advanced['doc'], T4)
        self.age_run(rid, 665)
        other = await self.api('run', self.request_run('glast_heim'))
        await self.save(won, advanced['rev'], run=other['run'], status=403)
        sibling = dict(won)
        roster = chars(sibling)
        next(c for c in roster if c['id']=='sibling')['stagesCleared'].append(T4)
        sibling['characters.v1'] = json.dumps(roster)
        await self.save(sibling, advanced['rev'], run=rid, status=403)
        receipt = await self.save(won, advanced['rev'], run=rid)
        request = self.request_run(T5, speed=2)
        entered = await self.api('run', request)
        self.age_run(entered['run'], 333)
        finished = await victory(won, T5)
        body = dict(doc=finished, rev=receipt['rev'], run=entered['run'], wid=secrets.token_hex(12))
        with switches(phase3={'splendide':False}):
            self.assertEqual(await self.api('run', request), entered)
            saved = await self.api('save', body, method='PUT')
            self.assertEqual(await self.api('save', body, method='PUT'), saved)
        self.assertEqual((await self.api('op', dict(op='runstate',key=request['key'])))['s'], 'done')
        persisted = next(c for c in chars(self.snapshot()[0]) if c['id']==self.cid)
        self.assertIn(T5, persisted['stagesCleared'])
        self.assertIn('nidhogg_shadow', persisted['mvpsDefeated'])

    async def test_splendide_authority_and_cross_character_history(self):
        await self.api('op', {'op':'stageAdmission'}, status=501)
        denied = await self.api('run', self.request_run(T5), status=403)
        self.assertEqual(denied['missing'], ['thirdJob'])
        advanced = await self.advance()
        doc = dict(advanced['doc'])
        roster = chars(doc)
        roster[0]['stagesCleared'].remove(T4)
        roster[1]['stagesCleared'].append(T4)
        self.assertIn('lord_of_death', roster[0]['mvpsDefeated'])
        self.seed({**doc, 'characters.v1':json.dumps(roster)})
        denied = await self.api('run', self.request_run(T5, stagesCleared=[T4]), status=403)
        self.assertEqual(denied['missing'], ['niflheim'])
        roster = chars(doc)
        roster[0]['localThirdJob']['source'] = 'wrong'
        self.seed({**doc, 'characters.v1':json.dumps(roster)})
        denied = await self.api('run', self.request_run(T5), status=403)
        self.assertIn('thirdJob', denied['missing'])
        roster = chars(doc)
        roster[1]['equipped'] = {'armor':roster[0]['equipped']['armor']}
        self.seed({**doc, 'characters.v1':json.dumps(roster)})
        denied = await self.api('run', self.request_run(T5), status=403)
        self.assertIn('equipment', denied['missing'])
        self.assertEqual(self.count_runs(), 0)
        # A legacy personal clear remains sufficient without the MVP index.
        roster = chars(doc)
        roster[0]['mvpsDefeated'].remove('lord_of_death')
        self.seed({**doc, 'characters.v1':json.dumps(roster)})
        await self.api('run', self.request_run(T5))

    async def test_splendide_639_and_equipment_override(self):
        await self.advance('gs639Cleared')
        request = self.request_run(T5, gs=999, job='rune_knight')
        denied = await self.api('run', request, status=403)
        self.assertEqual((denied['gs'], denied['requiredGs'], denied['missing']), (639,640,['gs']))
        self.assertEqual(self.count_runs(), 0)

    async def test_splendide_640_settings_and_parallel_retries(self):
        await self.advance()
        request = self.request_run(T5)
        original = {T5:{'mobHp':1.2,'jobExp':5}}
        with switches(stageRules=original, stages={T5:1.5}, economyRules={'cardMobRate':0.13}):
            first, retry = await asyncio.gather(self.api('run', request), self.api('run', request))
        self.assertEqual(first, retry)
        self.assertEqual(first['stageSnapshot']['stageRules'], original)
        self.assertEqual(first['stageSnapshot']['ceiling'], 1.5)
        self.assertEqual(first['dropEconomy']['cardMobRate'], 0.13)
        with switches(phase3={'splendide':False}, stageRules={T5:{'gsMin':950}}):
            self.assertEqual(await self.api('run', request), first)
            self.assertEqual(await self.api('op', dict(op='runstate',key=request['key'])), {'s':'open',**first})
            await self.api('run', {**request, 't3':1}, status=409)
            fresh = await self.api('run', self.request_run(T5), status=403)
            self.assertEqual(fresh['error'], 'stageDisabled')
        with switches(stageRules={T5:{'gsMin':950}}):
            denied = await self.api('run', self.request_run(T5), status=403)
            self.assertEqual(denied['requiredGs'], 950)
        self.assertEqual(self.count_runs(), 1)

    async def test_pickup_receipt_and_storage_with_features_disabled(self):
        game.environment.validate({'gearLibrary':{'2212':{'tier':5}},
                                   'cardLibrary':{'300299':{'tier':5}}}, game.RULES)
        for invalid in (0, 6, True, '5'):
            with self.assertRaises(game.environment.Invalid):
                game.environment.validate({'gearLibrary':{'2212':{'tier':invalid}}}, game.RULES)
        advanced = await self.advance()
        request = self.request_run(T5)
        with switches(economyRules={'cardBossRate':1,'eggBossRate':1}), patch.object(
                game.secrets, 'randbelow', return_value=10):
            run = await self.api('run',request)
        self.assertEqual(run['seed'],11)
        boss = 'nidhogg_shadow'
        body = dict(op='loot',key=request['key'],kills={boss:1},secs=665,
                    dr={boss:[[1],[1],[0],None,{'mob':1}]})
        await self.api('op',{**body,'secs':0},status=400)
        self.age_run(run['run'],665)
        await self.api('op',{**body,'kills':{boss:2}},status=400)
        await self.api('op',{**body,'dr':{boss:[1,1]}},status=400)
        self.assertEqual(self.snapshot()[1],advanced['rev'])
        won = await victory(advanced['doc'],T5)
        receipt = await self.save(won,advanced['rev'],run=run['run'])
        with switches(phase3={'t5Gear':False,'bossCards':False,'petEggs':False}):
            first, again = await asyncio.gather(self.api('op',body), self.api('op',body))
            self.assertEqual(int(first.get('again',False))+int(again.get('again',False)),1)
            self.assertEqual(first['rev'],receipt['rev']+1)
            self.assertEqual(first['rev'],again['rev'])
            self.assertEqual(first['granted'],again['granted'])
            awards = first['granted']
            self.assertEqual(awards['cards'],[300299])
            self.assertEqual(awards['eggs'],[99013])
            gear, = awards['gear']
            self.assertEqual((gear['tier'],gear['ilvl']),(5,100))
            jewel, = awards['jewels']
            uid = gear['uid']
            socket = await self.api('op',dict(op='jset',uid=uid,hole=0,key=jewel,wid=secrets.token_hex(12)))
            item = next(i for i in json.loads(socket['doc']['account.v1'])['inventory'] if i['uid']==uid)
            self.assertEqual(item['jewels'][0],jewel)
            await self.api('storage/deposit',dict(uid=uid))
            back = await self.api('storage/withdraw',dict(uid=uid))
            inventory = json.loads(back['doc']['account.v1'])['inventory']
            self.assertEqual([i for i in inventory if i['uid']==uid],[item])
            await self.api('storage/deposit',dict(card=300299,count=1))
            back = await self.api('storage/withdraw',dict(card=300299,count=1))
            self.assertEqual(json.loads(back['doc']['account.v1'])['cards']['300299'],1)
            await self.save(back['doc'],back['rev'])

    async def party(self, guest_doc):
        name = 'p3' + secrets.token_hex(6)
        guest = await self.api('register', dict(name=name,password=secrets.token_hex(16),doc={}), token='')
        uid = guest['id']
        self.addCleanup(self.cleanup,uid,name)
        self.set_guest(uid,guest_doc)

        async def join(token, char_name):
            ws = await self.client.ws_connect('/ws')
            self.addAsyncCleanup(ws.close)
            await ws.send_json(dict(t='hello',token=token,name=char_name))
            await self.until(ws,'welcome')
            return ws

        host = await join(self.token,chars(self.before)[0]['name'])
        peer = await join(guest['token'],chars(guest_doc)[0]['name'])
        await host.send_json(dict(t='partyInvite',id=uid))
        await self.until(peer,'partyAsk')
        await peer.send_json(dict(t='partyReply',ok=True))
        await self.until(host,'party')
        return guest,host,peer

    def set_guest(self,uid,doc):
        with game.connect() as con:
            con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(doc),uid))

    async def until(self,ws,kind):
        async with asyncio.timeout(20):
            async for message in ws:
                value = message.json()
                if value.get('t') == kind:
                    return value
                self.assertNotIn(value.get('t'),('partyStart','partyCheckEnd','partyErr'),value)
        self.fail('Missing '+kind)

    def cleanup_trip(self,gk):
        with game.connect() as con:
            con.execute('DELETE FROM localro.arena_trips WHERE id=%s AND %s=ANY(members)',(gk,self.aid))

    async def test_party_niflheim_preflight_and_last_ready(self):
        guest, host, peer = await self.party(save_doc(job='knight',jobLevel=50))
        go = dict(t='partyGo', trip={'stage':T4,'diff':{}})
        await host.send_json(go)
        blocked = await self.until(host,'partyCheckEnd')
        self.assertEqual(blocked['why'], 'stage')
        self.assertIn('trans', blocked['missing'])
        self.set_guest(guest['id'],self.before)
        await host.send_json(go)
        check = await self.until(host,'partyCheck')
        with switches(phase2={'niflheim':False}):
            await peer.send_json(dict(t='partyReady',ok=True))
            self.assertIn('disabled',(await self.until(host,'partyCheckEnd'))['missing'])
        with game.connect() as con:
            self.assertIsNone(con.execute('SELECT id FROM localro.arena_trips WHERE id=%s',
                                          (check['trip']['gk'],)).fetchone())
        self.assertEqual(self.count_runs(),0)

    async def test_party_splendide_recheck_snapshot_and_rejoin(self):
        doc = (await self.advance())['doc']
        guest, host, peer = await self.party(doc)
        weak = deepcopy(doc)
        weak['account.v1'] = save_doc('gs639Cleared')['account.v1']
        go = dict(t='partyGo',trip={'stage':T5,'diff':{}})
        await host.send_json(go)
        check = await self.until(host,'partyCheck')
        self.set_guest(guest['id'],weak)
        await peer.send_json(dict(t='partyReady',ok=True))
        denied = await self.until(host,'partyCheckEnd')
        self.assertEqual((denied['why'],denied['gs'],denied['requiredGs']),('stage',639,640))
        with game.connect() as con:
            self.assertIsNone(con.execute('SELECT id FROM localro.arena_trips WHERE id=%s',
                                          (check['trip']['gk'],)).fetchone())
        self.set_guest(guest['id'],doc)
        with switches(stageRules={T5:{'jobExp':7}}, economyRules={'dropRateMult':1.5}):
            await host.send_json(go)
            await self.until(host,'partyCheck')
            await peer.send_json(dict(t='partyReady',ok=True))
            trip = (await self.until(host,'partyStart'))['trip']
        gk = trip['gk']
        self.addCleanup(self.cleanup_trip,gk)
        with game.connect() as con:
            options = con.execute('SELECT options FROM localro.arena_trips WHERE id=%s',(gk,)).fetchone()['options']
            self.assertEqual([options[k] for k in ('mult','easy','speed','t3')], [1.5,False,1,0])
        request = self.request_run(T5,party=gk,mult=1.5)
        self.set_guest(guest['id'],weak)
        await self.api('run', request, token=guest['token'], status=403)
        self.set_guest(guest['id'],doc)
        with switches(phase3={'splendide':False},stageRules={T5:{'gsMin':950}}):
            a,b = await asyncio.gather(self.api('run', request), self.api('run',request,token=guest['token']))
            self.assertNotEqual(a['run'],b['run'])
            self.assertEqual(a['stageSnapshot'],b['stageSnapshot'])
            self.assertTrue(a['stageSnapshot']['phase3']['splendide'])
            self.assertEqual(a['stageSnapshot']['stageRules'][T5],{'jobExp':7})
            self.assertEqual(a['dropEconomy']['dropRateMult'],1.5)
            self.assertEqual(await self.api('run',request),a)
            duplicate = await self.api('run',self.request_run(T5,party=gk,mult=1.5),status=409)
            self.assertEqual(duplicate['error'],'intent')
            await self.api('run',{**request,'char':'sibling','key':'wrong-member'},status=403)
            await self.api('run',self.request_run(T5),status=403)
        self.assertEqual(self.count_runs(),1)


if __name__ == '__main__':
    unittest.main(verbosity=2)
