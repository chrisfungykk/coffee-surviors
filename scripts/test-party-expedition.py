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


if __name__ == '__main__':
    unittest.main()
