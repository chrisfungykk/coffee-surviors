"""Real authenticated WebSocket party lifecycle on disposable accounts."""
import asyncio,json,os,secrets,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from standalone import connect,password_hash
from psycopg.types.json import Jsonb
import aiohttp
class PartyFlow(unittest.IsolatedAsyncioTestCase):
 async def test_party_ready_transport_host_reconnect_and_rewards(self):
  self.assertEqual(os.environ.get('COFFEE_ISOLATED_TEST'),'1')
  fixture=json.loads((ROOT/'var/starter-projections.json').read_text('utf8'))[0]['after'];members=[]
  async with aiohttp.ClientSession() as client:
   for i in range(3):
    name='partyqa'+secrets.token_hex(4);pw=secrets.token_hex(12);doc=dict(fixture);chars=json.loads(doc['characters.v1']);chars[0]['name']='Party QA '+str(i);doc['characters.v1']=json.dumps(chars)
    with connect() as con:con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s)',(name,password_hash(pw),Jsonb(doc)))
    async with client.post('http://127.0.0.1:8786/api/login',json={'name':name,'password':pw}) as r:self.assertEqual(r.status,200);a=await r.json()
    a['name']=chars[0]['name'];a['cid']=chars[0]['id'];members.append(a)
   async def joined(a,run=False):
    ws=await client.ws_connect('http://127.0.0.1:8786/ws-run' if run else 'http://127.0.0.1:8786/ws')
    await ws.send_json(dict(t='hello',token=a['token'],name=a['name'],run=run,x=100,y=100,f=0));await until(ws,'runWelcome' if run else 'welcome');return ws
   async def until(ws,kind,**fields):
    async with asyncio.timeout(12):
     async for msg in ws:
      self.assertEqual(msg.type,aiohttp.WSMsgType.TEXT,str(msg));value=json.loads(msg.data)
      if value.get('t')==kind and all(value.get(k)==v for k,v in fields.items()):return value
    self.fail('Missing websocket message '+kind)
   lobby=[await joined(a) for a in members]
   for index in [1,2]:
    await lobby[0].send_json(dict(t='partyInvite',id=members[index]['id']));ask=await until(lobby[index],'partyAsk');self.assertEqual(ask['id'],members[0]['id']);await lobby[index].send_json(dict(t='partyReply',ok=True));party=await until(lobby[0],'party');self.assertEqual(len(party['p']['members']),index+1)
   async def party_state(ws,leader,count):
    for _ in range(12):
     value=await until(ws,'party');p=value.get('p')
     if p and p['leader']==leader and len(p['members'])==count:return p
    self.fail('Expected party membership/leader not observed')
   async def rejoin(index):
    await lobby[0].send_json(dict(t='partyInvite',id=members[index]['id']));await until(lobby[index],'partyAsk');await lobby[index].send_json(dict(t='partyReply',ok=True));await party_state(lobby[0],members[0]['id'],3)
   await lobby[0].send_json(dict(t='channels'));channels=await until(lobby[0],'channels');self.assertEqual(channels['me'],1);self.assertGreaterEqual(channels['c'][0]['n'],3)
   await lobby[1].send_json(dict(t='move',x=321,y=234,f=1));moves=await until(lobby[0],'moves');self.assertEqual(moves['m'][0],[members[1]['id'],321,234,1])
   await lobby[0].send_json(dict(t='partyLead',mid=members[2]['id']));await party_state(lobby[0],members[2]['id'],3)
   await lobby[2].send_json(dict(t='partyLead',mid=members[0]['id']));await party_state(lobby[0],members[0]['id'],3)
   await lobby[0].send_json(dict(t='partyKick',mid=members[2]['id']));
   for _ in range(12):
    if (await until(lobby[2],'party'))['p'] is None:break
   else:self.fail('Kicked member did not leave party')
   await party_state(lobby[0],members[0]['id'],2);await rejoin(2)
   await lobby[2].send_json(dict(t='partyLeave'));await party_state(lobby[0],members[0]['id'],2);await rejoin(2)
   await lobby[0].send_json(dict(t='partyGo',trip={'stage':'prontera','diff':{}}));await until(lobby[0],'partyErr',why='stage')
   await lobby[0].send_json(dict(t='partyGo',trip={'stage':'mvp_arena','diff':{'bank':1}}));await until(lobby[0],'partyCheck');await lobby[1].send_json(dict(t='partyReady',ok=False));await until(lobby[0],'partyCheckEnd',why='cancel')
   await lobby[0].send_json(dict(t='partyGo',trip={'stage':'mvp_arena','diff':{}}));await until(lobby[0],'partyCheck');await lobby[1].send_json(dict(t='partyReady',ok=True));await lobby[2].send_json(dict(t='partyReady',ok=True));trip=(await until(lobby[0],'partyStart'))['trip'];self.assertTrue(trip['gk'])
   for a in members:
    async with client.post('http://127.0.0.1:8786/api/run',headers={'x-session':a['token']},json=dict(stage='mvp_arena',char=a['cid'],key='party-'+secrets.token_hex(8),party=trip['gk'],mult=1,speed=1)) as r:self.assertEqual(r.status,200,await r.text())
   runs=[await joined(a,True) for a in members]
   await runs[0].send_json(dict(t='run',d={'k':'me','x':12,'y':24}));relayed=await until(runs[1],'run');self.assertEqual(relayed['from'],members[0]['id']);self.assertEqual(relayed['d']['x'],12)
   await runs[0].close();host=await until(runs[1],'runHost');self.assertEqual(host['mid'],members[1]['id'])
   runs[0]=await joined(members[0],True)
   await runs[1].send_json(dict(t='run',d={'k':'me','x':50,'y':80}));self.assertEqual((await until(runs[0],'run'))['from'],members[1]['id'])
   for ws in runs:await ws.close()
   # A completed party trip's postmaster reward must reach all participants once.
   with connect() as con:con.execute('UPDATE localro.arena_trips SET won=true WHERE id=%s',(trip['gk'],))
   for a in members:
    async with client.get('http://127.0.0.1:8786/api/mail',headers={'x-session':a['token']}) as r:self.assertEqual(r.status,200);mail=await r.json();self.assertEqual(mail['pending'],1)
   for ws in lobby:await ws.close()
   print('PASS channels, movement, leadership, kick/reinvite, leave/reinvite, ready, host recovery and member rewards',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
