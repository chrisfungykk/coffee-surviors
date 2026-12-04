"""Host-orchestrated restart of an explicitly isolated gameplay service."""
import argparse,hashlib,json,os,re,secrets,subprocess,time
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urlparse

def main():
 p=argparse.ArgumentParser();p.add_argument('--web',required=True);p.add_argument('--url',required=True);a=p.parse_args()
 assert re.fullmatch(r'coffee-full-qa-[a-f0-9]{8}-web',a.web)
 u=urlparse(a.url);assert u.scheme=='http' and u.hostname=='127.0.0.1'
 info=json.loads(subprocess.check_output(['docker','inspect',a.web]))[0]
 assert 'COFFEE_ISOLATED_TEST=1' in info['Config']['Env']
 before=info['State']['StartedAt'];root=Path(__file__).resolve().parents[1]
 def call(action,body=None,token=None,method=None):
  headers={'Content-Type':'application/json'}
  if token:headers['x-session']=token
  req=Request(a.url.rstrip('/')+'/api/'+action,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
  with urlopen(req,timeout=10) as r:assert r.status==200;return json.load(r)
 doc=json.loads((root/'var/starter-projections.json').read_text('utf8'))[0]['after']
 bag=json.loads(doc['account.v1']);bag['inventory'].append(dict(uid='restart-gear',itemId=1202,cards=[],quality=0,affixes=[],tier=1,ilvl=8));bag['kafra']=1000;bag['materials']={'1010':5,'984':5,'985':5};doc['account.v1']=json.dumps(bag)
 credentials={'name':'restartqa'+secrets.token_hex(3),'password':secrets.token_hex(16)}
 login=call('register',dict(**credentials,doc={}));token=login['token']
 seed="import json,sys;from standalone import connect;from psycopg.types.json import Jsonb;p=json.load(sys.stdin);con=connect();con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s',(Jsonb(p['doc']),p['id']));con.commit();con.close()"
 subprocess.run(['docker','exec','-i',a.web,'python','-c',seed],input=json.dumps({'id':login['id'],'doc':doc}),text=True,check=True)
 buy={'op':'buy','ore':1010,'count':1,'wid':'restart-'+secrets.token_hex(12)}
 receipt=call('op',buy,token);gear='restart-gear'
 refined=call('op',{'op':'refine','uid':gear,'wid':'restart-'+secrets.token_hex(12)},token);assert refined['ok']
 s=call('save',token=token);s['doc']['run.v1.restart-qa']=json.dumps({'v':1})
 saved=call('save',{'doc':s['doc'],'rev':s['rev'],'wid':'restart-'+secrets.token_hex(12)},token,'PUT')
 saved=call('save',token=token)
 subprocess.run(['docker','restart',a.web],check=True,stdout=subprocess.DEVNULL)
 deadline=time.monotonic()+40
 while True:
  try:restored=call('save',token=token);break
  except Exception:
   if time.monotonic()>deadline:raise
   time.sleep(.25)
 assert restored['doc']==saved['doc'] and restored['rev']==saved['rev']
 assert call('login',credentials)['doc']==saved['doc']
 replay=call('op',buy,token);assert replay['doc']==receipt['doc'] and replay['rev']==receipt['rev']
 assert call('save',token=token)==restored
 after=json.loads(subprocess.check_output(['docker','inspect',a.web]))[0]['State']['StartedAt'];assert after!=before
 report={'result':'PASS','restarted':True,'confirmedSaveRestored':True,'sessionRestored':True,'loginRestored':True,'receiptReplayNoDoubleGrant':True,'docSHA256':hashlib.sha256(json.dumps(restored['doc'],sort_keys=True).encode()).hexdigest()}
 (root/'var/gameplay-restart-results.json').write_text(json.dumps(report,indent=2),'utf8');print('PASS isolated process restart, save/login/session restoration and original transaction receipt replay')
if __name__=='__main__':main()
