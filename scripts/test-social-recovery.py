"""Exercise production handlers against a disposable PostgreSQL database."""
import asyncio
import os
import secrets
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import standalone as app
from scripts.party import Plaza

class Socket:
    closed=False
    def __init__(self):self.messages=[]
    async def send_json(self,message):self.messages.append(message)
    def last(self,kind):return next(m for m in reversed(self.messages) if m['t']==kind)

async def verify():
    assert os.environ.get('COFFEE_ISOLATED_TEST')=='1'
    post=lambda action,body,token=None:app.dispatch('POST',action,body,token)
    names=['p'+secrets.token_hex(4) for _ in range(3)]
    answers=['one','two','three','four','five']
    users=[post('register',{'name':n,'password':'temporary-test','doc':{}}) for n in names]
    chars=[{'id':n,'name':n,'job':'mage'} for n in names]
    for u,n in zip(users,names):post('name',{'char':n,'name':n},u['token'])
    post('questions',{'answers':answers},users[0]['token'])
    for wrong in (answers[::-1],['bad']*5):
        try:post('recover/check',{'name':names[0],'answers':wrong})
        except app.Reject:pass
        else:raise AssertionError('Incorrect answers accepted')
    ticket=post('recover/check',{'name':names[0],'answers':answers})['ticket']
    post('recover',{'ticket':ticket,'password':'changed-test-password'})
    try:post('recover',{'ticket':ticket,'password':'another-test-password'})
    except app.Reject:pass
    else:raise AssertionError('Recovery ticket reused')
    assert post('login',{'name':names[0],'password':'changed-test-password'})['id']==users[0]['id']
    ids=[u['id'] for u in users]
    def plaza():return Plaza(None,set(),app.connect)
    p=plaza(); sockets=[Socket() for _ in ids]
    async def join(i):await p.join(ids[i],sockets[i],{},chars[i])
    async def send(i,t,**fields):await p.message(ids[i],sockets[i],{'t':t,**fields})
    await join(0);await send(0,'friendAdd',name=names[1]);await join(1)
    assert sockets[1].last('friends')['asks']==[names[0]]
    await send(1,'friendReply',name=names[0],ok=True)
    assert sockets[0].last('friends')['list'][0]['on']==1
    await p.detach(ids[1],sockets[1])
    assert sockets[0].last('friends')['list'][0]['on']==0
    p=plaza()
    for i in range(3):await join(i)
    assert sockets[1].last('friends')['list'][0]['name']==names[0]
    await send(0,'chat',ch='local',text='hello')
    assert all(ws.last('chat')['text']=='hello' for ws in sockets)
    await send(0,'whisper',to=names[1],text='private')
    assert sockets[0].last('whisper')['out'] and not sockets[1].last('whisper')['out']
    assert not any(m['t']=='whisper' for m in sockets[2].messages)
    await send(0,'partyInvite',id=ids[1]);await send(1,'partyReply',ok=True)
    assert sockets[0].last('friends')['list'][0]['party']
    await send(0,'chat',ch='party',text='party only')
    assert sockets[1].last('chat')['text']=='party only'
    assert sockets[2].last('chat')['text']=='hello'
    await send(1,'partyLeave')
    assert not sockets[0].last('friends')['list'][0]['party']
    await send(0,'friendRemove',name=names[1])
    assert not sockets[1].last('friends')['list']
    print('PASS recovery, single-use ticket, offline friend request, accept, reconnect, presence, removal, chat and private delivery')

if __name__=='__main__':asyncio.run(verify())
