"""City parties, expedition ready checks and the native host/replica transport."""
import asyncio
import secrets
from dataclasses import dataclass, field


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
    def __init__(self, save_trip, stages):
        self.save_trip = save_trip
        self.stages = stages
        self.characters = {}
        self.expiry = {}
        self.lobby = {}
        self.runs = {}
        self.people = {}
        self.groups = {}
        self.invites = {}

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
            await self.send(self.runs, [m['mid'] for m in mates], {'t': 'runJoin', 'm': self.describe(uid)})
            return True
        if hello.get('away'):
            return True
        self.cancel_expiry(uid)
        if group and self.characters.get(uid) != char['id']:
            await self.leave_group(uid)
            group = None
        self.characters[uid] = char['id']
        self.people[uid] = {'name': char['name'], 'job': char['job'], 'level': char.get('level', 1),
                            'jobLevel': char.get('jobLevel', 1), 'gender': char.get('look', {}).get('gender', 'm'),
                            'gs': char.get('gs',0), 'look': hello.get('look', {}), 'x': hello.get('x', 0),
                            'y': hello.get('y', 0), 'f': hello.get('f', 0)}
        others = [mid for mid in self.lobby if mid != uid]
        self.lobby[uid] = ws
        await ws.send_json({'t':'welcome','id':uid,'players':[self.describe(m) for m in others],'channel':1})
        await ws.send_json({'t':'friends','list':[],'asks':[]})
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

    async def cancel_check(self, group, why, name=''):
        if group.check_timer:
            group.check_timer.cancel()
            group.check_timer=None
        group.trip=None
        group.ready.clear()
        await self.send(self.lobby,group.members,{'t':'partyCheckEnd','why':why,'name':name})

    async def check_timeout(self, group, trip):
        if group.trip is trip and not group.running and not group.starting:
            await self.cancel_check(group,'timeout')

    async def expire(self, uid):
        self.expiry.pop(uid, None)
        if uid not in self.lobby and uid not in self.runs:
            await self.leave_group(uid)
            self.people.pop(uid, None)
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
        elif group.members:
            if group.leader == mid:
                group.leader = group.members[0]
            await self.update(group)

    async def detach(self, uid, ws):
        group = self.groups.get(uid)
        if self.runs.get(uid) is ws:
            del self.runs[uid]
            if group:
                active = [mid for mid in group.members if mid in self.runs]
                await self.send(self.runs, active, {'t':'runLeave','mid':uid})
                if active and group.host == uid:
                    group.host = active[0]
                    await self.send(self.runs, active, {'t':'runHost','mid':group.host})
        if self.lobby.get(uid) is ws:
            del self.lobby[uid]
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
        if self.runs.get(uid) is ws:
            if group and group.running and kind == 'run' and isinstance(data.get('d'),dict):
                await self.send(self.runs,[m for m in group.members if m!=uid],{'t':'run','from':uid,'d':data['d']})
            return
        if self.lobby.get(uid) is not ws:
            return
        if kind=='channels':
            await ws.send_json({'t':'channels','c':[{'id':1,'n':len(self.lobby)}],'me':1})
        elif kind=='profile' and isinstance(data.get('p'),dict):
            # Display the latest equipment change. Admission reads the saved character again.
            profile=data['p']
            changed=False
            for key in ('gs','level','jobLevel'):
                value=profile.get(key)
                if type(value) is int and 0<=value<=1000000 and self.people[uid][key]!=value:
                    self.people[uid][key]=value
                    changed=True
            if changed and group:await self.update(group)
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
            if not group:
                group=Party(leader,[leader])
                self.groups[leader]=group
            self.groups[uid]=group
            group.members.append(uid)
            await self.update(group)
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
            roster={mid:{'char':self.characters[mid],'name':self.people[mid]['name']} for mid in group.members}
            group.starting=True
            try:
                diff=await asyncio.to_thread(self.save_trip,trip,roster)
            except Exception:
                if group.trip is trip:
                    await self.cancel_check(group,'cancel')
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
