"""Actual admin/player HTTP and old-database upgrade; isolated PostgreSQL only."""
import concurrent.futures,hashlib,json,os,secrets,sys,unittest,uuid
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import standalone as app
from psycopg import sql
from psycopg.types.json import Jsonb

def call(base,action,body=None,token=None,admin=False,origin=None):
 headers={'Content-Type':'application/json'}
 if token:headers['Authorization' if admin else 'x-session']=('Bearer ' if admin else '')+token
 if origin:headers['Origin']=origin
 req=Request(base+'/api/'+action,headers=headers,data=None if body is None else json.dumps(body).encode())
 try:
  with urlopen(req,timeout=30) as r:return r.status,json.load(r)
 except HTTPError as e:
  body=e.read()
  try:value=json.loads(body)
  except (ValueError,UnicodeError):value={'error':'http'}
  return e.code,value
class Backend(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  assert os.environ.get('COFFEE_ISOLATED_TEST')=='1'
  cls.admin=os.environ['COFFEE_ADMIN_TOKEN'];cls.operator='http://127.0.0.1:8789';cls.game='http://127.0.0.1:8786'
  with app.connect() as con:cls.before=app.environment.read(con)['settings']
 @classmethod
 def tearDownClass(cls):
  with app.connect() as con:con.execute('UPDATE localro.environment SET settings=%s,revision=revision+1 WHERE id=1',(Jsonb(cls.before),))
 def test_admin_authorization_origin_and_validation(self):
  self.assertEqual(call(self.operator,'environment')[0],401);self.assertEqual(call(self.operator,'environment',token='wrong',admin=True)[0],401)
  code,env=call(self.operator,'environment',token=self.admin,admin=True);self.assertEqual(code,200);self.assertIn('1101',env['items'])
  body={'revision':env['revision'],'changes':{'marquee':'must-not-save'}}
  self.assertEqual(call(self.operator,'environment',body,self.admin,True,'https://unrelated.example')[0],403)
  self.assertEqual(call(self.operator,'environment',body|{'revision':-1},self.admin,True)[0],400)
  for changes in [{'difficulty':100},{'drops':{'1202':-1}},{'refine':{'1':101}},{'unknown':1}]:self.assertEqual(call(self.operator,'environment',body|{'changes':changes},self.admin,True)[0],400)
  self.assertEqual(call(self.game,'op',{'op':'adminCatalog'},'wrong')[0],401)
  self.assertEqual(call(self.operator,'environment',token=self.admin,admin=True)[1]['settings'],env['settings'])
 def test_gift_concurrent_replay_claim_save_relogin(self):
  credentials={'name':'adminqa'+secrets.token_hex(3),'password':secrets.token_hex(16)};code,account=call(self.game,'register',credentials|{'doc':{}});self.assertEqual(code,200)
  body={'account':account['id'],'item':1202,'quantity':2,'requestId':str(uuid.uuid4())}
  with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda _:call(self.operator,'gifts',body,self.admin,True),range(2)))
  self.assertEqual(results[0],results[1]);self.assertEqual(results[0][0],200)
  self.assertEqual(call(self.operator,'gifts',body|{'quantity':3},self.admin,True)[0],400)
  mid=results[0][1]['id'];op={'op':'mail','id':mid,'wid':secrets.token_hex(12)}
  with concurrent.futures.ThreadPoolExecutor(2) as pool:replies=list(pool.map(lambda _:call(self.game,'op',op,account['token']),range(2)))
  self.assertEqual(replies[0],replies[1]);self.assertEqual(replies[0][0],200);saved=replies[0][1]
  inventory=json.loads(saved['doc']['account.v1'])['inventory'];self.assertEqual(len(inventory),2);self.assertEqual(len({x['uid'] for x in inventory}),2)
  self.assertEqual(call(self.game,'op',op|{'wid':secrets.token_hex(12)},account['token'])[0],409)
  self.assertEqual(call(self.game,'save',token=account['token'])[1]['doc'],saved['doc'])
  self.assertEqual(call(self.game,'login',credentials)[1]['doc'],saved['doc'])
  other=call(self.game,'register',{'name':'adminqa'+secrets.token_hex(3),'password':secrets.token_hex(16),'doc':{}})[1]
  self.assertEqual(call(self.game,'op',op|{'wid':secrets.token_hex(12)},other['token'])[0],404)
 def test_legacy_schema_upgrade_preserves_accounts_and_receipts(self):
  import psycopg
  name='coffee_legacy_qa_'+secrets.token_hex(4)
  with psycopg.connect(app.DSN,autocommit=True) as con:con.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)))
  try:
   with psycopg.connect(app.DSN,dbname=name,row_factory=app.dict_row) as con:
    con.execute((ROOT/'scripts/fixtures/pre-admin-schema.sql').read_text('utf8'))
    doc={'account.v1':'{"kafra":123,"inventory":[],"cards":{}}'}
    aid=con.execute('INSERT INTO localro.accounts(name,password_hash,doc,rev) VALUES(%s,%s,%s,7) RETURNING id',('synthetic',app.password_hash(secrets.token_hex(16)),Jsonb(doc))).fetchone()['id']
    con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,'synthetic-original-receipt','original-intent',Jsonb({'rev':7})))
    for _ in range(2):con.execute((ROOT/'standalone-schema.sql').read_text('utf8'))
    row=con.execute('SELECT doc,rev FROM localro.accounts WHERE id=%s',(aid,)).fetchone();self.assertEqual(row,{'doc':doc,'rev':7})
    self.assertEqual(con.execute('SELECT reply FROM localro.writes WHERE account=%s',(aid,)).fetchone()['reply'],{'rev':7})
    self.assertEqual(app.environment.read(con)['revision'],0)
    self.assertEqual(con.execute('SELECT count(*) n FROM localro.gifts').fetchone()['n'],0)
  finally:
   with psycopg.connect(app.DSN,autocommit=True) as con:con.execute(sql.SQL('DROP DATABASE {}').format(sql.Identifier(name)))
if __name__=='__main__':unittest.main(verbosity=2)
