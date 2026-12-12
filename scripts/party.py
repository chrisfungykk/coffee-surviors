"""City parties, expedition ready checks and the native host/replica transport."""
import asyncio
import json
import secrets
from dataclasses import dataclass, field
from psycopg.types.json import Jsonb


@dataclass
class Trade:
    a: int
    b: int
    allows: dict
    invs: dict
    offers: dict = field(default_factory=dict)
    states: dict = field(default_factory=dict)

    def __post_init__(self):
        for uid in (self.a, self.b):
            self.offers.setdefault(uid, {'gear': [], 'cards': [], 'ores': [], 'kafra': 0})
            self.states.setdefault(uid, {'lock': False, 'ok': False})

    def other(self, uid):
        return self.b if uid == self.a else self.a


@dataclass
class Party:
    leader: int
    members: list
    ready: set = field(default_factory=set)
    trip: dict | None = None
    running: bool = False
    host: int | None = None
    entered: set = field(default_factory=set)
    returned: set = field(default_factory=set)
    starting: bool = False
    check_timer: asyncio.TimerHandle | None = None


class Plaza:
    def __init__(self, save_trip, stages, connect=None, items=None, *, check_trip=None):
        self.connect = connect
        self.save_trip = save_trip
        self.check_trip = check_trip
        self.stages = stages
        self.items = items or {}
        self.characters = {}
        self.expiry = {}
        self.lobby = {}
        self.runs = {}
        self.people = {}
        self.profiles = {}
        self.groups = {}
        self.invites = {}
        self.trade_asks = {}
        self.trades = {}

    async def send(self, sockets, recipients, message):
        for member in list(recipients):
            sock = sockets.get(member)
            if sock is not None and not sock.closed:
                try:
                    await sock.send_json(message)
                except (ConnectionError, RuntimeError):
                    pass

    def describe(self, uid):
        return {**self.people[uid], 'id': uid, 'mid': uid, 'channel': 1,
                'online': uid in self.lobby, 'inRun': uid in self.runs}

    def friend_rows(self, uid):
        with self.connect() as con:
            return con.execute('SELECT * FROM localro.friendships WHERE sender=%s OR recipient=%s',(uid,uid)).fetchall()

    async def friends(self, uid, notify=False):
        if not self.connect:
            await self.send(self.lobby,[uid],{'t':'friends','list':[],'asks':[]})
            return
        rows=await asyncio.to_thread(self.friend_rows,uid)
        friends,asks=[],[]
        for row in rows:
            incoming=row['recipient']==uid
            other=row['sender'] if incoming else row['recipient']
            name=self.people.get(other,{}).get('name') or row['sender_name' if incoming else 'recipient_name']
            if row['accepted']:
                friends.append({'id':other,'name':name,'on':-1 if other in self.runs else int(other in self.lobby),'party':other in self.groups})
            elif incoming:asks.append(name)
            if notify and row['accepted'] and other in self.lobby:await self.friends(other)
        await self.send(self.lobby,[uid],{'t':'friends','list':friends,'asks':asks})

    def change_friend(self,uid,own,name,target,kind,accept):
        with self.connect() as con:
            if target is None:
                found=con.execute('SELECT account FROM localro.names WHERE name=%s',(name.casefold(),)).fetchone()
                if found:target=found['account']
            if target is None:
                row=con.execute('SELECT sender,recipient FROM localro.friendships WHERE (sender=%s AND lower(recipient_name)=lower(%s)) OR (recipient=%s AND lower(sender_name)=lower(%s))',(uid,name,uid,name)).fetchone()
                if row:target=row['sender'] if row['recipient']==uid else row['recipient']
            if target is None:return 'notFound',None
            if target==uid:return 'self',None
            con.execute('SELECT id FROM localro.accounts WHERE id IN (%s,%s) ORDER BY id FOR UPDATE',(uid,target)).fetchall()
            params=(uid,target,target,uid)
            pair='(sender=%s AND recipient=%s OR sender=%s AND recipient=%s)'
            row=con.execute('SELECT * FROM localro.friendships WHERE '+pair,params).fetchone()
            if kind=='friendRemove':
                con.execute('DELETE FROM localro.friendships WHERE '+pair,params)
                return 'removed',target
            if row and row['accepted']:return 'already',target
            if kind=='friendReply' and (not row or row['recipient']!=uid):return 'notFound',None
            if kind=='friendReply' and not accept:
                con.execute('DELETE FROM localro.friendships WHERE '+pair,params)
                return None,target
            for who,reason in ((uid,'full'),(target,'fullThem')):
                if con.execute('SELECT count(*) AS n FROM localro.friendships WHERE accepted AND (sender=%s OR recipient=%s)',(who,who)).fetchone()['n']>=40:return reason,None
            if kind=='friendReply':
                con.execute('UPDATE localro.friendships SET accepted=true WHERE '+pair,params)
                return 'added',target
            if row:return 'pending',None
            if con.execute('SELECT count(*) AS n FROM localro.friendships WHERE NOT accepted AND recipient=%s',(target,)).fetchone()['n']>=40:return 'pending',None
            con.execute('INSERT INTO localro.friendships(sender,recipient,sender_name,recipient_name) VALUES(%s,%s,%s,%s)',(uid,target,own,name))
            return 'sent',target

    async def update(self, group):
        members = [self.describe(mid) for mid in group.members]
        for mid in group.members:
            await self.send(self.lobby, [mid], {'t': 'party', 'p': {'me': mid, 'leader': group.leader, 'members': members}})

    async def join(self, uid, ws, hello, char):
        group = self.groups.get(uid)
        if hello.get('run'):
            if not group or not group.running or self.characters.get(uid) != char['id']:
                return False
            self.cancel_expiry(uid)
            group.entered.add(uid)
            group.returned.discard(uid)
            self.runs[uid] = ws
            mates = [self.describe(mid) for mid in group.members if mid != uid and mid in self.runs]
            await ws.send_json({'t': 'runWelcome', 'me': uid, 'host': group.host, 'mates': mates})
            await self.friends(uid,True)
            await self.send(self.runs, [m['mid'] for m in mates], {'t': 'runJoin', 'm': self.describe(uid)})
            return True
        if hello.get('away'):
            return True
        self.cancel_expiry(uid)
        if group and self.characters.get(uid) != char['id']:
            await self.leave_group(uid)
            group = None
        if self.characters.get(uid) != char['id']:
            self.profiles.pop(uid, None)
        self.characters[uid] = char['id']
        self.people[uid] = {'name': char['name'], 'job': char['job'], 'level': char.get('level', 1),
                            'jobLevel': char.get('jobLevel', 1), 'gender': char.get('look', {}).get('gender', 'm'),
                            'gs': char.get('gs',0), 'look': hello.get('look', {}), 'x': hello.get('x', 0),
                            'y': hello.get('y', 0), 'f': hello.get('f', 0)}
        others = [mid for mid in self.lobby if mid != uid]
        self.lobby[uid] = ws
        await ws.send_json({'t':'welcome','id':uid,'players':[self.describe(m) for m in others],'channel':1})
        await self.friends(uid,True)
        await self.send(self.lobby, others, {'t':'join','p':self.describe(uid)})
        if group:
            if group.running:
                group.returned.add(uid)
                self.finish_if_returned(group)
            if len(group.members)==1 and not group.running:
                await self.leave_group(uid)
            else:
                await self.update(group)
        return True

    def cancel_expiry(self, uid):
        timer = self.expiry.pop(uid, None)
        if timer:
            timer.cancel()

    def finish_if_returned(self, group):
        if group.running and all(m in group.returned for m in group.members):
            group.running = False
            group.trip = None
            group.ready.clear()
            group.entered.clear()
            group.returned.clear()

    async def cancel_check(self, group, why, name='', **details):
        if group.check_timer:
            group.check_timer.cancel()
            group.check_timer=None
        group.trip=None
        group.ready.clear()
        await self.send(self.lobby,group.members,{'t':'partyCheckEnd','why':why,'name':name,**details})

    def trip_roster(self, group):
        return {mid:{'char':self.characters[mid],'name':self.people[mid]['name']} for mid in group.members}

    async def admission_failed(self, group, trip, error):
        if group.trip is not trip:
            return
        body = getattr(error, 'body', {})
        if body.get('error') in ('stage', 'stageDisabled'):
            name = self.people.get(body.get('member'), {}).get('name', '')
            details = {k:body[k] for k in ('gs','requiredGs','missing') if k in body}
            await self.cancel_check(group, 'stage', name, **details)
        else:
            await self.cancel_check(group, 'cancel')

    async def check_timeout(self, group, trip):
        if group.trip is trip and not group.running and not group.starting:
            await self.cancel_check(group,'timeout')

    async def expire(self, uid):
        self.expiry.pop(uid, None)
        if uid not in self.lobby and uid not in self.runs:
            await self.leave_group(uid)
            self.people.pop(uid, None)
            self.profiles.pop(uid, None)
            self.characters.pop(uid, None)

    async def leave_group(self, mid):
        group = self.groups.pop(mid, None)
        if not group:
            return
        group.members.remove(mid)
        await self.send(self.lobby, [mid], {'t':'party','p':None})
        if group.trip and not group.running:
            await self.cancel_check(group,'gone',self.people[mid]['name'])
        if group.running and group.host==mid and group.members:
            group.host=next((m for m in group.members if m in self.runs),group.members[0])
            await self.send(self.runs,group.members,{'t':'runHost','mid':group.host})
        self.finish_if_returned(group)
        if len(group.members) == 1 and not group.running:
            last = group.members[0]
            self.groups.pop(last, None)
            await self.send(self.lobby, [last], {'t':'party','p':None})
            await self.friends(last,True)
        elif group.members:
            if group.leader == mid:
                group.leader = group.members[0]
            await self.update(group)
        await self.friends(mid,True)

    async def detach(self, uid, ws):
        group = self.groups.get(uid)
        if self.runs.get(uid) is ws:
            del self.runs[uid]
            await self.friends(uid,True)
            if group:
                active = [mid for mid in group.members if mid in self.runs]
                await self.send(self.runs, active, {'t':'runLeave','mid':uid})
                if active and group.host == uid:
                    group.host = active[0]
                    await self.send(self.runs, active, {'t':'runHost','mid':group.host})
        if self.lobby.get(uid) is ws:
            del self.lobby[uid]
            await self.cancel_trades_for(uid, 'gone')
            await self.friends(uid,True)
            await self.send(self.lobby, self.lobby, {'t':'leave','id':uid})
            if group and group.trip and not group.running:
                await self.leave_group(uid)
        if uid not in self.lobby and uid not in self.runs:
            self.invites.pop(uid,None)
            self.cancel_expiry(uid)
            if uid in self.groups:
                loop = asyncio.get_running_loop()
                self.expiry[uid] = loop.call_later(90, lambda: loop.create_task(self.expire(uid)))
            else:
                await self.expire(uid)

    async def message(self, uid, ws, data):
        group = self.groups.get(uid)
        kind = data.get('t')
        if kind=='chat' and (self.runs.get(uid) is ws or self.lobby.get(uid) is ws):
            ch=data.get('ch')
            message=data.get('text')
            if not isinstance(message,str) or not message.strip() or len(message)>500:return
            if ch=='party' and group:
                peers=group.members
            elif self.lobby.get(uid) is ws and ch in ('local','general','trade','cn','ind','jp'):
                peers=list(self.lobby)
            else:return
            payload={'t':'chat','ch':ch,'text':message,'name':self.people[uid]['name'],'id':uid,'c':1}
            for peer in peers:
                await self.send(self.runs if ch=='party' and peer in self.runs else self.lobby,[peer],payload)
            return
        if self.runs.get(uid) is ws:
            if group and group.running and kind == 'run' and isinstance(data.get('d'),dict):
                await self.send(self.runs,[m for m in group.members if m!=uid],{'t':'run','from':uid,'d':data['d']})
            return
        if self.lobby.get(uid) is not ws:
            return
        if kind in ('friendAdd','friendReply','friendRemove') and self.connect:
            name=data.get('name')
            if not isinstance(name,str) or not 1<=len(name)<=24:return
            own=self.people[uid]['name']
            target=next((mid for mid,p in self.people.items() if p['name'].casefold()==name.casefold()),None)
            result,other=await asyncio.to_thread(self.change_friend,uid,own,name,target,kind,data.get('ok') is True)
            if result:await self.send(self.lobby,[uid],{'t':'friendNote','what':result,'name':name})
            if other and result=='sent':await self.send(self.lobby,[other],{'t':'friendAsk','name':own})
            await self.friends(uid)
            if other:await self.friends(other)
        elif kind=='whisper':
            to=data.get('to');text=data.get('text')
            if not isinstance(to,str) or not isinstance(text,str) or not text.strip() or len(text)>500:return
            target=next((mid for mid in self.lobby if self.people[mid]['name'].casefold()==to.casefold()),None)
            if target is None:
                await ws.send_json({'t':'whisperErr','name':to})
            else:
                for recipient,peer in ((target,uid),(uid,target)):
                    await self.send(self.lobby,[recipient],{'t':'whisper','out':recipient==uid,'name':self.people[peer]['name'],'id':peer,'c':1,'text':text})
        elif kind=='channels':
            await ws.send_json({'t':'channels','c':[{'id':1,'n':len(self.lobby)}],'me':1})
        elif kind=='profile' and isinstance(data.get('p'),dict):
            # Display the latest equipment change. Admission reads the saved character again.
            profile=data['p']
            self.profiles[uid]=profile
            changed=False
            for key in ('gs','level','jobLevel'):
                value=profile.get(key)
                if type(value) is int and 0<=value<=1000000 and self.people[uid][key]!=value:
                    self.people[uid][key]=value
                    changed=True
            if changed and group:await self.update(group)
        elif kind=='look' and isinstance(data.get('look'),dict):
            self.people[uid]['look']=data['look']
        elif kind=='inspect':
            target=data.get('id')
            if type(target) is int and target in self.people and target in self.profiles:
                await ws.send_json({'t':'profile','id':target,'p':self.profiles[target],'name':self.people[target]['name'],'look':self.people[target]['look']})
            else:
                await ws.send_json({'t':'profile','id':target,'p':None})
        elif kind=='tradeReq':
            target=data.get('id')
            if not self.connect:
                await ws.send_json({'t':'tradeEnd','why':'unavailable'})
            elif type(target) is not int or target==uid:
                await ws.send_json({'t':'tradeEnd','why':'same' if target==uid else 'unavailable'})
            elif target not in self.lobby:
                await ws.send_json({'t':'tradeEnd','why':'gone'})
            elif uid in self.trades or target in self.trades or target in self.trade_asks:
                await ws.send_json({'t':'tradeEnd','why':'busy'})
            else:
                self.trade_asks[target]=uid
                await self.send(self.lobby,[target],{'t':'tradeAsk','id':uid,'name':self.people[uid]['name']})
        elif kind=='tradeReply':
            requester=self.trade_asks.pop(uid,None)
            if requester is None or requester!=data.get('id'):
                return
            if data.get('ok') is not True:
                await self.send(self.lobby,[requester],{'t':'tradeEnd','why':'declined'})
                return
            if requester not in self.lobby or requester in self.trades or uid in self.trades:
                why='gone' if requester not in self.lobby else 'busy'
                await self.send(self.lobby,[uid,requester],{'t':'tradeEnd','why':why})
                return
            allows,invs=await asyncio.to_thread(self.trade_allowances,requester,uid)
            if requester not in self.lobby or uid not in self.lobby or requester in self.trades or uid in self.trades:
                await self.send(self.lobby,[uid,requester],{'t':'tradeEnd','why':'gone'})
                return
            trade=Trade(requester,uid,allows,invs)
            self.trades[requester]=trade
            self.trades[uid]=trade
            await self.send(self.lobby,[requester],{'t':'tradeOpen','name':self.people[uid]['name'],'allow':allows[requester]})
            await self.send(self.lobby,[uid],{'t':'tradeOpen','name':self.people[requester]['name'],'allow':allows[uid]})
        elif kind=='tradeOffer' and uid in self.trades and isinstance(data.get('o'),dict):
            trade=self.trades[uid]
            if trade.states[uid]['lock']:
                return
            offer=self.sanitize_offer(trade,uid,data['o'])
            trade.offers[uid]=offer
            for side in (trade.a,trade.b):
                trade.states[side]={'lock':False,'ok':False}
            other=trade.other(uid)
            await self.send(self.lobby,[other],{'t':'tradeOffer','o':offer,'free':[]})
            await self.send_trade_state(trade)
        elif kind=='tradeLock' and uid in self.trades:
            trade=self.trades[uid]
            trade.states[uid]['lock']=True
            await self.send_trade_state(trade)
        elif kind=='tradeConfirm' and uid in self.trades:
            trade=self.trades[uid]
            other=trade.other(uid)
            if not (trade.states[uid]['lock'] and trade.states[other]['lock']):
                return
            trade.states[uid]['ok']=True
            await self.send_trade_state(trade)
            if trade.states[uid]['ok'] and trade.states[other]['ok']:
                self.trades.pop(trade.a,None)
                self.trades.pop(trade.b,None)
                settled=await asyncio.to_thread(self.commit_trade,trade)
                if settled:
                    await self.send(self.lobby,[trade.a],{'t':'tradeDone','give':trade.offers[trade.a],'get':trade.offers[trade.b]})
                    await self.send(self.lobby,[trade.b],{'t':'tradeDone','give':trade.offers[trade.b],'get':trade.offers[trade.a]})
                else:
                    await self.send(self.lobby,[trade.a,trade.b],{'t':'tradeEnd','why':'missing'})
        elif kind=='tradeCancel' and uid in self.trades:
            await self.cancel_trades_for(uid,'cancel')
        elif kind=='tradeChat' and uid in self.trades:
            text=data.get('text')
            if isinstance(text,str) and text.strip() and len(text)<=500:
                trade=self.trades[uid]
                await self.send(self.lobby,[trade.a,trade.b],{'t':'tradeChat','id':uid,'name':self.people[uid]['name'],'text':text})
        elif kind=='move' and all(type(data.get(k)) in (int,float) for k in ('x','y','f')):
            coords={k:data[k] for k in ('x','y','f')}
            self.people[uid].update(coords)
            await self.send(self.lobby,[m for m in self.lobby if m!=uid],{'t':'moves','m':[[uid,*coords.values()]]})
        elif kind=='partyInvite':
            target=data.get('id')
            if type(target) is int and target!=uid and target in self.lobby and target not in self.groups and (not group or group.leader==uid and len(group.members)<3 and not group.running):
                self.invites[target]=uid
                await self.send(self.lobby,[target],{'t':'partyAsk','id':uid,'name':self.people[uid]['name']})
        elif kind=='partyReply':
            leader=self.invites.pop(uid,None)
            if data.get('ok') is not True or leader not in self.lobby or group:
                return
            group=self.groups.get(leader)
            if group and (group.leader!=leader or len(group.members)>=3 or group.trip or group.running):
                return
            new_group=not group
            if new_group:
                group=Party(leader,[leader])
                self.groups[leader]=group
            self.groups[uid]=group
            group.members.append(uid)
            await self.update(group)
            if new_group:await self.friends(leader,True)
            await self.friends(uid,True)
        elif kind=='partyLeave' and not (group and group.starting):
            await self.leave_group(uid)
        elif kind=='partyKick' and group and not group.running and not group.starting and group.leader==uid and data.get('mid') in group.members and data['mid']!=uid:
            await self.leave_group(data['mid'])
        elif kind=='partyLead' and group and group.leader==uid and data.get('mid') in group.members and not group.trip:
            group.leader=data['mid']
            await self.update(group)
        elif kind=='partyGo' and group and group.leader==uid and not group.running and not group.trip:
            trip=data.get('trip')
            if not isinstance(trip,dict) or not isinstance(trip.get('stage'),str) or trip['stage'] not in self.stages or not isinstance(trip.get('diff'),dict):
                await ws.send_json({'t':'partyErr','why':'stage'})
                return
            away=next((mid for mid in group.members if mid not in self.lobby),None)
            if away is not None:
                await ws.send_json({'t':'partyCheckEnd','why':'away','name':self.people[away]['name']})
                return
            keys=('count','hp','damage','speed','events','pick','bank','easy','pace','bossUp','revenge','totem','caster')
            diff={k:v for k,v in trip['diff'].items() if k in keys and type(v) in (int,float)}
            group.trip={'stage':trip['stage'],'diff':diff,'gk':secrets.token_hex(16)}
            if self.check_trip:
                pending=group.trip
                group.starting=True
                try:
                    await asyncio.to_thread(self.check_trip,pending,self.trip_roster(group))
                except Exception as error:
                    await self.admission_failed(group,pending,error)
                    return
                finally:
                    group.starting=False
                if group.trip is not pending:
                    return
            group.ready={uid}
            loop=asyncio.get_running_loop()
            pending=group.trip
            group.check_timer=loop.call_later(45,lambda:loop.create_task(self.check_timeout(group,pending)))
            await self.send(self.lobby,group.members,{'t':'partyCheck','trip':group.trip,'ready':list(group.ready)})
        elif kind=='partyReady' and group and group.trip and not group.running and not group.starting:
            if data.get('ok') is not True:
                await self.cancel_check(group,'declined',self.people[uid]['name'])
                return
            group.ready.add(uid)
            if group.ready!=set(group.members):
                await self.send(self.lobby,group.members,{'t':'partyCheck','trip':group.trip,'ready':list(group.ready)})
                return
            trip=group.trip
            if group.check_timer:
                group.check_timer.cancel()
                group.check_timer=None
            roster=self.trip_roster(group)
            group.starting=True
            try:
                diff=await asyncio.to_thread(self.save_trip,trip,roster)
            except Exception as error:
                await self.admission_failed(group,trip,error)
                return
            finally:
                group.starting=False
            if group.trip is not trip or set(group.members)!=set(roster):
                return
            trip['diff']=diff
            group.running=True
            group.host=group.leader
            group.entered.clear()
            group.returned.clear()
            await self.send(self.lobby,group.members,{'t':'partyStart','trip':group.trip})

    async def cancel_trades_for(self, uid, why):
        removed = self.trade_asks.pop(uid, None)
        if removed is not None:
            await self.send(self.lobby, [removed], {'t': 'tradeEnd', 'why': why})
        for target, req in list(self.trade_asks.items()):
            if req == uid:
                del self.trade_asks[target]
                await self.send(self.lobby, [target], {'t': 'tradeEnd', 'why': why})
        trade = self.trades.pop(uid, None)
        if trade is not None:
            other = trade.other(uid)
            self.trades.pop(other, None)
            await self.send(self.lobby, [uid, other], {'t': 'tradeEnd', 'why': why})

    async def send_trade_state(self, trade):
        await self.send(self.lobby, [trade.a], {'t': 'tradeState', 'me': trade.states[trade.a], 'them': trade.states[trade.b], 'mv': 0, 'tv': 0})
        await self.send(self.lobby, [trade.b], {'t': 'tradeState', 'me': trade.states[trade.b], 'them': trade.states[trade.a], 'mv': 0, 'tv': 0})

    def trade_allowances(self, a, b):
        allows, invs = {}, {}
        with self.connect() as con:
            rows = con.execute('SELECT id,doc FROM localro.accounts WHERE id IN (%s,%s)', (a, b)).fetchall()
            by_id = {row['id']: row['doc'] for row in rows}
        for uid in (a, b):
            doc = by_id.get(uid, {})
            acc = json.loads(doc.get('account.v1', '{}'))
            chars = json.loads(doc.get('characters.v1', '[]'))
            equipped = {u for c in chars for u in (c.get('equipped') or {}).values() if u}
            uids = []
            inv_map = {}
            for item in acc.get('inventory', []):
                iuid = item.get('uid')
                if not iuid or iuid in equipped:
                    continue
                if self.items.get(str(item.get('itemId')), {}).get('starter'):
                    continue
                uids.append(iuid)
                inv_map[iuid] = item
            cards = [[int(k), int(v)] for k, v in (acc.get('cards') or {}).items() if str(k).isdigit() and type(v) is int and v > 0]
            ALLOWED_ORES = {984, 985, 1010, 1011}
            ores = [[int(k), min(999, int(v))] for k, v in (acc.get('materials') or {}).items() if str(k).isdigit() and int(k) in ALLOWED_ORES and type(v) is int and v > 0]
            kafra = max(0, int(acc.get('kafra') or 0))
            allows[uid] = {'uids': uids, 'cards': cards, 'ores': ores, 'kafra': kafra}
            invs[uid] = inv_map
        return allows, invs

    def sanitize_offer(self, trade, uid, raw):
        allow = trade.allows[uid]
        allowed_uids = set(allow['uids'])
        inv = trade.invs[uid]
        gear = []
        seen_uids = set()
        for entry in (raw.get('gear') if isinstance(raw.get('gear'), list) else []):
            iuid = entry.get('uid') if isinstance(entry, dict) else None
            if isinstance(iuid, str) and iuid in allowed_uids and iuid not in seen_uids and iuid in inv:
                seen_uids.add(iuid)
                gear.append(inv[iuid])
                if len(gear) >= 20:
                    break
        card_caps = {cid: cnt for cid, cnt in allow['cards']}
        cards = []
        seen_cards = set()
        for entry in (raw.get('cards') if isinstance(raw.get('cards'), list) else []):
            if isinstance(entry, list) and len(entry) == 2 and type(entry[0]) is int and type(entry[1]) is int:
                cid, cnt = entry
                if cid in card_caps and cid not in seen_cards and 1 <= cnt <= card_caps[cid]:
                    seen_cards.add(cid)
                    cards.append([cid, cnt])
        ore_caps = {oid: cnt for oid, cnt in allow.get('ores', [])}
        ores = []
        seen_ores = set()
        for entry in (raw.get('ores') if isinstance(raw.get('ores'), list) else []):
            if isinstance(entry, list) and len(entry) == 2 and type(entry[0]) is int and type(entry[1]) is int:
                oid, cnt = entry
                if oid in ore_caps and oid not in seen_ores and 1 <= cnt <= min(999, ore_caps[oid]):
                    seen_ores.add(oid)
                    ores.append([oid, cnt])
        raw_kafra = raw.get('kafra', 0)
        kafra = raw_kafra if type(raw_kafra) is int and 0 <= raw_kafra <= allow['kafra'] else 0
        return {'gear': gear, 'cards': cards, 'ores': ores, 'kafra': kafra}

    def commit_trade(self, trade):
        with self.connect() as con:
            rows = con.execute('SELECT id,doc FROM localro.accounts WHERE id IN (%s,%s) ORDER BY id FOR UPDATE', (trade.a, trade.b)).fetchall()
            if len(rows) != 2:
                return False
            docs = {r['id']: dict(r['doc']) for r in rows}
            accs = {uid: json.loads(docs[uid].get('account.v1', '{}')) for uid in (trade.a, trade.b)}
            chars_by = {uid: json.loads(docs[uid].get('characters.v1', '[]')) for uid in (trade.a, trade.b)}
            moving = {trade.a: [], trade.b: []}
            for uid in (trade.a, trade.b):
                offer = trade.offers[uid]
                acc = accs[uid]
                equipped = {u for c in chars_by[uid] for u in (c.get('equipped') or {}).values() if u}
                inv_by_uid = {item['uid']: item for item in acc.get('inventory', []) if isinstance(item, dict) and 'uid' in item}
                for item in offer['gear']:
                    iuid = item['uid']
                    live = inv_by_uid.get(iuid)
                    if live is None or iuid in equipped or self.items.get(str(live.get('itemId')), {}).get('starter'):
                        return False
                    moving[uid].append(live)
                cards = acc.get('cards') or {}
                for cid, cnt in offer['cards']:
                    if int(cards.get(str(cid), 0)) < cnt:
                        return False
                mats = acc.get('materials') or {}
                for oid, cnt in offer.get('ores', []):
                    if oid not in {984, 985, 1010, 1011} or int(mats.get(str(oid), 0)) < cnt:
                        return False
                if int(acc.get('kafra') or 0) < offer['kafra']:
                    return False
            for giver, receiver in ((trade.a, trade.b), (trade.b, trade.a)):
                offer = trade.offers[giver]
                g_acc, r_acc = accs[giver], accs[receiver]
                give_uids = {item['uid'] for item in moving[giver]}
                if give_uids:
                    g_acc['inventory'] = [i for i in g_acc.get('inventory', []) if i.get('uid') not in give_uids]
                    r_inv = r_acc.setdefault('inventory', [])
                    for item in moving[giver]:
                        transferred = dict(item)
                        transferred.pop('owner', None)
                        r_inv.append(transferred)
                if offer['cards']:
                    g_cards = g_acc.setdefault('cards', {})
                    r_cards = r_acc.setdefault('cards', {})
                    for cid, cnt in offer['cards']:
                        k = str(cid)
                        rem = int(g_cards.get(k, 0)) - cnt
                        if rem <= 0:
                            g_cards.pop(k, None)
                        else:
                            g_cards[k] = rem
                        r_cards[k] = int(r_cards.get(k, 0)) + cnt
                if offer.get('ores'):
                    g_mats = g_acc.setdefault('materials', {})
                    r_mats = r_acc.setdefault('materials', {})
                    for oid, cnt in offer['ores']:
                        k = str(oid)
                        rem = int(g_mats.get(k, 0)) - cnt
                        if rem <= 0:
                            g_mats.pop(k, None)
                        else:
                            g_mats[k] = rem
                        r_mats[k] = int(r_mats.get(k, 0)) + cnt
                if offer['kafra']:
                    g_acc['kafra'] = int(g_acc.get('kafra') or 0) - offer['kafra']
                    r_acc['kafra'] = int(r_acc.get('kafra') or 0) + offer['kafra']
            for uid in (trade.a, trade.b):
                docs[uid]['account.v1'] = json.dumps(accs[uid], ensure_ascii=False, separators=(',', ':'))
                con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s', (Jsonb(docs[uid]), uid))
            con.execute(
                'INSERT INTO localro.trade_history(party_a,party_b,offer_a,offer_b) VALUES(%s,%s,%s,%s)',
                (trade.a, trade.b, Jsonb(trade.offers[trade.a]), Jsonb(trade.offers[trade.b]))
            )
            return True
