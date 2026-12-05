"""Check real local save operations on disposable PostgreSQL accounts."""
import json
import os
from pathlib import Path
import secrets
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from psycopg.types.json import Jsonb
import standalone as game


class SaveAuthority(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get('COFFEE_ISOLATED_TEST') != '1':
            raise RuntimeError('Use a disposable database')
        cls.starters = json.loads((ROOT/'var/starter-projections.json').read_text('utf8'))

    def imported(self, doc):
        login = dict(name='qa'+secrets.token_hex(5), password=secrets.token_hex(12))
        account = game.dispatch('POST', 'register', {**login, 'doc':{}}, '')
        with game.connect() as con:
            con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s', (Jsonb(doc), account['id']))
        return login, game.dispatch('POST','login',login,'')

    def save(self, account, doc, **extra):
        body = dict(doc=doc, rev=account['rev'], wid=secrets.token_hex(12), **extra)
        return game.dispatch('PUT','save',body,account['token'])

    def test_old_wizard_settlement_then_refine_with_retries(self):
        # The player kept a previously accepted high-row build after a rules change.
        fixture=json.loads((ROOT/'var/gameplay-builds.json').read_text('utf8'))
        doc=next(row['after'] for row in fixture if row['job']=='wizard' and row['branch']==0).copy()
        c=json.loads(doc['characters.v1'])[0]
        c.update(level=35,jobLevel=5,jobExp=0,spec=0,talents={'wizard.0.s2af':1})
        doc['characters.v1']=json.dumps([c])
        bag=json.loads(doc['account.v1'])
        for i in range(639-len(bag['inventory'])):
            bag['inventory'].append(dict(itemId=1602,uid='vault-'+str(i),cards=[],affixes=[],tier=2,ilvl=35))
        bag['inventory'][-1]['refine']=8
        target=bag['inventory'][-1]['uid']
        bag['materials']['984']=9
        doc['account.v1']=json.dumps(bag)
        _,account=self.imported(doc)
        token=account['token']
        run_id=secrets.token_hex(12)
        with game.connect() as con:
            con.execute('INSERT INTO localro.runs(id,account,key,character_id,stage,request) VALUES(%s,%s,%s,%s,%s,%s)',
                        (run_id,account['id'],run_id,c['id'],'prontera',Jsonb({})))
        next_doc=account['doc'].copy()
        c=json.loads(next_doc['characters.v1'])[0]
        c.update(jobLevel=6,jobExp=1)
        next_doc['characters.v1']=json.dumps([c])
        body=dict(rev=account['rev'],wid=secrets.token_hex(12),doc=next_doc,run=run_id)
        receipt=game.dispatch('PUT','save',body,token)
        self.assertEqual(receipt,game.dispatch('PUT','save',body,token))
        self.assertEqual(receipt['rev'],account['rev']+1)
        intent=dict(op='refine',uid=target,wid=secrets.token_hex(12))
        result=game.dispatch('POST','op',intent,token)
        self.assertEqual(result,game.dispatch('POST','op',intent,token))
        saved=game.dispatch('GET','save',{},token)
        self.assertEqual(saved['rev'],receipt['rev']+1)
        final=json.loads(saved['doc']['account.v1'])
        self.assertEqual(final['materials']['984'],8)
        refined=next((i for i in final['inventory'] if i['uid']==target),None)
        if result['ok']:self.assertEqual(refined['refine'],9)
        else:self.assertIsNone(refined)

    def test_import_normalization_precedes_browser_save(self):
        doc = self.starters[0]['after'].copy()
        char = json.loads(doc['characters.v1'])[0]
        char.update(stagesCleared=['sunken_story'], starterGiven=False, equipped={})
        old_item = dict(uid='old-gear',itemId=1110,quality=3)
        doc['characters.v1'] = json.dumps([char])
        doc['account.v1'] = json.dumps(dict(inventory=[old_item],cards=None,materials=None,kafra=125))
        login, account = self.imported(doc)
        bag = json.loads(account['doc']['account.v1'])
        self.assertTrue(json.loads(account['doc']['characters.v1'])[0]['storyWeapon'])
        self.assertTrue(any(i.get('owner')==char['id'] for i in bag['inventory']))
        migrated = next(i for i in bag['inventory'] if i['uid']=='old-gear')
        self.assertTrue(migrated['tier'])
        self.assertIn('affixes',migrated)
        self.assertEqual(bag['kafra'],125)
        next_doc = account['doc'].copy()
        bag['inventory'][0]['safe'] = True
        next_doc['account.v1'] = json.dumps(bag)
        self.save(account,next_doc)
        self.assertEqual(game.dispatch('POST','login',login,'')['doc'],next_doc)
        with game.connect() as con:
            row=con.execute('SELECT before_doc FROM localro.migrations WHERE account=%s AND version=%s',
                            (account['id'],'save-load-1.0-v1')).fetchone()
            self.assertEqual(row['before_doc'],doc)

    def test_deletion_removes_only_the_selected_characters_equipment(self):
        doc = self.starters[0]['after'].copy()
        first = json.loads(doc['characters.v1'])[0]
        second = json.loads(self.starters[1]['after']['characters.v1'])[0]
        second['slot']=1
        first_bag = json.loads(doc['account.v1'])
        second_bag = json.loads(self.starters[1]['after']['account.v1'])
        first_bag['inventory'] += second_bag['inventory']
        first_bag.update(kafra=500,cards={'4001':3})
        first_bag['inventory'].append(dict(uid='bound-card',itemId=1110,cards=[4001],quality=3,owner=first['id']))
        doc['account.v1']=json.dumps(first_bag)
        doc['characters.v1']=json.dumps([first,second])
        _,account=self.imported(doc)
        next_doc=account['doc'].copy()
        chars=json.loads(next_doc['characters.v1'])
        next_doc['characters.v1']=json.dumps([c for c in chars if c['id']!=first['id']])
        bag=json.loads(next_doc['account.v1'])
        bag['inventory']=[i for i in bag['inventory'] if i.get('owner')!=first['id']]
        next_doc['account.v1']=json.dumps(bag)
        self.save(account,next_doc)
        current=game.dispatch('GET','save',{},account['token'])
        self.assertEqual(current['doc'],next_doc)
        self.assertEqual(bag['kafra'],500)
        self.assertGreater(len(bag['inventory']),0)
        with self.assertRaises(game.Reject) as caught:self.save(current|{'token':account['token']},{})
        self.assertEqual(caught.exception.status,403)
        self.save(current|{'token':account['token']},{},wipe=True)
        self.assertEqual(game.dispatch('GET','save',{},account['token'])['doc'],{})

    def test_character_saved_before_its_starter_equipment(self):
        _,account=self.imported(self.starters[0]['after'])
        doc=account['doc'].copy()
        char=json.loads(self.starters[1]['after']['characters.v1'])[0]
        char.update(slot=1,starterGiven=False,equipped={})
        chars=json.loads(doc['characters.v1'])+[char]
        doc['characters.v1']=json.dumps(chars)
        first=self.save(account,doc)
        loaded=game.native(doc,{'op':'normalizeLoad'})['doc']
        self.save(account|{'rev':first['rev']},loaded)
        posted=game.dispatch('GET','save',{},account['token'])
        self.assertEqual(posted['doc'],loaded)
        inventory=json.loads(loaded['account.v1'])['inventory']
        self.assertTrue(any(i.get('owner')==char['id'] for i in inventory))

    def test_accessory_is_paid_once_and_survives_a_save(self):
        doc = self.starters[0]['after'].copy()
        bag=json.loads(doc['account.v1'])
        bag['kafra']=501
        doc['account.v1']=json.dumps(bag)
        doc['pets.v1']=json.dumps({'pets':{'poring':{'intimacy':1000,'at':1}}})
        login,account=self.imported(doc)
        body={'op':'petAccessory','pet':'poring','wid':secrets.token_hex(12)}
        result=game.dispatch('POST','op',body,account['token'])
        self.assertEqual(result,game.dispatch('POST','op',body,account['token']))
        self.assertTrue(json.loads(result['doc']['pets.v1'])['pets']['poring']['acc'])
        self.assertEqual(json.loads(result['doc']['account.v1'])['kafra'],301)
        edited={**result['doc'],'run.v1.qa':json.dumps({'v':1})}
        self.save(result|{'token':account['token']},edited)
        self.assertEqual(game.dispatch('POST','login',login,'')['doc'],edited)


if __name__=='__main__':unittest.main(verbosity=2)
