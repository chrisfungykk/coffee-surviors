"""One local plaza and the original host/replica transport for Ms008 parties."""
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


class Plaza:
    def __init__(self, save_trip):
        self.save_trip = save_trip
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
            if not group or not group.running:
                return False
            self.runs[uid] = ws
            mates = [self.describe(mid) for mid in group.members if mid != uid and mid in self.runs]
            await ws.send_json({'t': 'runWelcome', 'me': uid, 'host': group.host, 'mates': mates})
            await self.send(self.runs, [m['mid'] for m in mates], {'t': 'runJoin', 'm': self.describe(uid)})
            return True
        if hello.get('away'):
            return True
        self.people[uid] = {'name': char['name'], 'job': char['job'], 'level': char.get('level', 1),
                            'jobLevel': char.get('jobLevel', 1), 'gender': char.get('look', {}).get('gender', 'm'),
                            'gs': 0, 'look': hello.get('look', {}), 'x': hello.get('x', 0),
                            'y': hello.get('y', 0), 'f': hello.get('f', 0)}
        others = [mid for mid in self.lobby if mid != uid]
        self.lobby[uid] = ws
        await ws.send_json({'t':'welcome','id':uid,'players':[self.describe(m) for m in others],'channel':1})
        await ws.send_json({'t':'friends','list':[],'asks':[]})
        await self.send(self.lobby, others, {'t':'join','p':self.describe(uid)})
        if group:
            if not any(m in self.runs for m in group.members) and group.running and not group.trip:
                group.running = False
            await self.update(group)
        return True

    async def leave_group(self, mid):
        group = self.groups.pop(mid, None)
        if not group:
            return
        group.members.remove(mid)
        await self.send(self.lobby, [mid], {'t':'party','p':None})
        if group.trip and not group.running:
            await self.send(self.lobby, group.members, {'t':'partyCheckEnd','why':'cancel'})
        group.trip = None
        group.ready.clear()
        if len(group.members) == 1:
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
                if not active:
                    group.trip = None
                    group.running = False
                    group.ready.clear()
                    for member in list(group.members):
                        if member not in self.lobby:
                            await self.leave_group(member)
                            self.people.pop(member, None)
        if self.lobby.get(uid) is ws:
            del self.lobby[uid]
            await self.send(self.lobby, self.lobby, {'t':'leave','id':uid})
            if not group or not group.running:
                await self.leave_group(uid)
        if uid not in self.groups and uid not in self.lobby and uid not in self.runs:
            self.people.pop(uid,None)
        self.invites.pop(uid,None)

    async def message(self, uid, ws, data):
        group = self.groups.get(uid)
        kind = data.get('t')
        if self.runs.get(uid) is ws:
            if group and kind == 'run' and isinstance(data.get('d'),dict):
                await self.send(self.runs,[m for m in group.members if m!=uid],{'t':'run','from':uid,'d':data['d']})
            return
        if self.lobby.get(uid) is not ws:
            return
        if kind=='channels':
            await ws.send_json({'t':'channels','c':[{'id':1,'n':len(self.lobby)}],'me':1})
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
        elif kind=='partyLeave':
            await self.leave_group(uid)
        elif kind=='partyKick' and group and group.leader==uid and data.get('mid') in group.members and data['mid']!=uid:
            await self.leave_group(data['mid'])
        elif kind=='partyLead' and group and group.leader==uid and data.get('mid') in group.members and not group.running:
            group.leader=data['mid']
            await self.update(group)
        elif kind=='partyGo' and group and group.leader==uid and not group.running and not group.trip:
            trip=data.get('trip')
            if not isinstance(trip,dict) or trip.get('stage')!='mvp_arena' or not isinstance(trip.get('diff'),dict):
                await ws.send_json({'t':'partyErr','why':'stage'})
                return
            group.trip={'stage':'mvp_arena','diff':{'bank':int(trip['diff'].get('bank')==1)},'gk':secrets.token_hex(16)}
            group.ready={uid}
            await self.send(self.lobby,group.members,{'t':'partyCheck','trip':group.trip,'ready':list(group.ready)})
        elif kind=='partyReady' and group and group.trip and not group.running:
            if data.get('ok') is not True:
                group.trip=None
                group.ready.clear()
                await self.send(self.lobby,group.members,{'t':'partyCheckEnd','why':'cancel'})
                return
            group.ready.add(uid)
            if group.ready!=set(group.members):
                await self.send(self.lobby,group.members,{'t':'partyCheck','trip':group.trip,'ready':list(group.ready)})
                return
            group.running=True
            group.host=group.leader
            try:
                await asyncio.to_thread(self.save_trip,group.trip['gk'],list(group.members))
            except Exception:
                group.running=False
                group.trip=None
                raise
            await self.send(self.lobby,group.members,{'t':'partyStart','trip':group.trip})
