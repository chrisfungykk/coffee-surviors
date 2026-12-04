"""Run against a disposable PostgreSQL database with COFFEE_ISOLATED_TEST=1."""
import importlib.util
import json
import os
from pathlib import Path
import secrets
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import standalone as app


class PartyExpedition(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get('COFFEE_ISOLATED_TEST') == '1'
        spec = importlib.util.spec_from_file_location('fixture', ROOT/'scripts/test-native-pipe.py')
        fixture = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(fixture)
        cls.players = []
        for _ in range(3):
            name = 'party' + secrets.token_hex(4)
            password = secrets.token_hex(12)
            doc = fixture.document(False)
            char = json.loads(doc['characters.v1'])[0]
            a = app.dispatch('POST','register',{'name':name,'password':password,'doc':doc},'')
            cls.players.append((a,char,password))

    def test_admission_rolls_and_recovery(self):
        a, b, outsider = self.players
        key = secrets.token_hex(16)
        trip = {'stage':'prontera', 'diff':{}, 'gk':key}
        roster = {user['id']:{'name':char['name'],'char':char['id']} for user,char,_ in (a,b)}
        diff = app.save_party_trip(trip,roster)
        self.assertEqual(diff['count'],1)

        def api(player, op, **body):
            return app.dispatch('POST','op',{'op':op,**body},player[0]['token'])
        def enter(player, stage='prontera', **fields):
            return app.dispatch('POST','run',{'stage':stage,'party':key,'mult':1,'char':player[1]['id'],
                                              'key':secrets.token_hex(10),**fields},player[0]['token'])

        for player,stage,mult in ((outsider,'prontera',1),(a,'mvp_arena',1),(a,'prontera',2)):
            with self.assertRaises(app.Reject):
                enter(player,stage,mult=mult)
        ka,kb = secrets.token_hex(10),secrets.token_hex(10)
        enter(a,key=ka)
        enter(b,key=kb)
        with self.assertRaises(app.Reject):enter(a)
        with self.assertRaises(app.Reject):api(outsider,'gview',gk=key)
        with self.assertRaises(app.Reject):api(a,'loot',key=ka,kills={},secs=0)
        with self.assertRaises(app.Reject):api(a,'partyGrant',granted={})
        with self.assertRaises(app.Reject):api(a,'gloot',key=ka,secs=1,kills={},dr={'poring':[1,0]})
        report = dict(key=ka,secs=1,kills={'poring':3},dr={'poring':[0,3]})
        self.assertFalse(api(a,'gloot',**report)['view']['ready'])
        view = api(b,'gloot',key=kb,secs=0,kills={},dr={})['view']
        self.assertTrue(view['ready'])
        self.assertEqual(api(a,'gloot',**report)['view']['drops'],view['drops'])
        cards = [i for i,d in enumerate(view['drops']) if d['kind']=='card']
        self.assertEqual(len(cards),3)
        with self.assertRaises(app.Reject):api(a,'gpick',gk=key,picks={str(i):'need' for i in cards})
        with self.assertRaises(app.Reject):api(a,'gclaim',gk=key)
        picks = {str(i):'pass' for i in range(len(view['drops']))}
        api(a,'gpick',gk=key,picks=picks | {str(cards[0]):'need'})
        result = api(b,'gpick',gk=key,picks=picks | {str(cards[0]):'greed'})['view']['result']
        self.assertEqual(result[cards[0]]['win'],0)
        self.assertEqual(result[cards[1]]['win'],-1)

        # Winner reconnects after the roll and recovers even without a gclaim request.
        account,_,password = a
        current = app.dispatch('POST','login',{'name':account['name'],'password':password},'')
        grant = api(a,'gclaim',gk=key)
        self.assertEqual(grant['rev'], current['rev'])
        self.assertEqual(grant['doc'], current['doc'])
        self.assertEqual(len(grant['granted']['cards']),1)
        self.assertEqual(api(b,'gclaim',gk=key)['granted']['cards'],[])
        self.assertEqual(api(a,'gclaim',gk=key)['rev'],grant['rev'])

    def test_geffen_personal_jewels_and_offline_mail(self):
        from psycopg.types.json import Jsonb
        a,b,_=self.players
        party=secrets.token_hex(16)
        members=[p[0]['id'] for p in (a,b)]
        roster={str(p[0]['id']):{'name':p[1]['name'],'char':p[1]['id']} for p in (a,b)}
        options={'easy':False,'speed':1,'t3':0,'mult':1,'rewardRules':{}}
        with app.connect() as con:
            con.execute('INSERT INTO localro.arena_trips(id,members,stage,roster,options) VALUES(%s,%s,%s,%s,%s)',
                        (party,members,'goblin_throne',Jsonb(roster),Jsonb(options)))
        def call(p,op,**fields):
            return app.dispatch('POST','op',{'op':op,**fields},p[0]['token'])
        for player in (a,b):
            key=secrets.token_hex(10)
            app.dispatch('POST','run',dict(stage='goblin_throne',party=party,char=player[1]['id'],key=key,mult=1),player[0]['token'])
            view=call(player,'gloot',key=key,kills={'goblin_king_t':1},dr={},secs=0)['view']
        self.assertTrue(view['personalJewels'])
        self.assertTrue(all(d['kind']!='jewel' for d in view['drops']))
        for p in (a,b):call(p,'gpick',gk=party,picks={str(i):'pass' for i in range(len(view['drops']))})
        received=call(a,'gclaim',gk=party)
        self.assertEqual(sum(received['granted']['jewels'].values()),3)
        self.assertEqual(call(a,'gclaim',gk=party)['rev'],received['rev'])
        before=app.dispatch('GET','save',{},b[0]['token'])
        app.dispatch('POST','login',dict(name=b[0]['name'],password=b[2]),'')
        letters=app.dispatch('GET','mail',{},b[0]['token'])['mail']
        letter=next(x for x in letters if 'jewels' in x['attach'] and not x['claimed'])
        self.assertEqual(sum(letter['attach']['jewels'].values()),3)
        claim=call(b,'mail',id=letter['id'],wid=secrets.token_hex(12))
        bag=lambda reply:sum(json.loads(reply['doc']['account.v1']).get('jewels',{}).values())
        self.assertEqual(bag(claim)-bag(before),3)
        self.assertTrue(call(b,'gclaim',gk=party)['granted']['mail'])


if __name__ == '__main__':
    unittest.main()
