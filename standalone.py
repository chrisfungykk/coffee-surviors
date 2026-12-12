"""Loopback deployment backend for the preserved Coffee 2.0 browser client."""
import asyncio
from collections import defaultdict, deque
import hashlib
import hmac
import json
import math
import os
from pathlib import Path
import re
import secrets
import subprocess
import time

from aiohttp import web, WSMsgType
import psycopg
import tower
from scripts import arena, party, party_loot, environment, admin, gear_affixes, config_panel, storage, rebirth, thirdjob, phase3
from scripts.dashboard import monitor
from scripts.deployment import accepts_origin, public_origin
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

ROOT=Path(__file__).resolve().parent
DSN=os.environ['DATABASE_URL']
PUBLIC_ORIGIN=public_origin(os.environ['COFFEE_PUBLIC_URL']) if os.environ.get('COFFEE_PUBLIC_URL') else None
BUILD='7e733d390'
LOCAL_VERSION='second-jobs-1'
limits=defaultdict(deque)
RULES=json.loads((ROOT/'client/rules.json').read_text('utf8'))

from contextlib import contextmanager
from contextvars import ContextVar

_rule_connection = ContextVar('rule_connection', default=None)

@contextmanager
def rule_transaction():
    with connect() as con:
        token=_rule_connection.set(con)
        try: yield con
        finally: _rule_connection.reset(token)

def native(doc,body,run=None):
    con=_rule_connection.get()
    talents=environment.talent_snapshot(environment.read(con)['settings']) if con is not None else {}
    result=subprocess.run(['node',str(ROOT/'scripts/native-ledger.mjs')],input=json.dumps({'doc':doc,'body':body,'run':run,'talents':talents},default=str),capture_output=True,text=True,encoding='utf8',timeout=20)
    if result.returncode:
        detail=result.stderr.strip()
        loot_field=detail if detail in ('loot.monster','loot.drops','loot.card') else None
        character_field=detail if body.get('op')=='secondJobsValidate' and detail in (
            'character.inventory','character.job','character.growth','character.specialization',
            'character.talents','character.advancement','character.equipment','character.level') else None
        if detail=='staleTalents':raise Reject(detail,409)
        code='bad' if loot_field or character_field else detail if detail in ('bad','missing','unsupported') else 'native'
        field={'storyValidate':'story.settlement','secondJobsValidate':'character.rules'}.get(body.get('op'))
        field=character_field or loot_field or field
        raise Reject(code,501 if code=='unsupported' else 400,**({'field':field} if field else {}))
    reply=json.loads(result.stdout)
    if body.get('op')=='secondJobsValidate' and (not isinstance(reply,dict) or type(reply.get('starterGrantsVersion')) is not int or reply['starterGrantsVersion']!=1):
        raise Reject('nativeVersion',503)
    if body.get('op')=='storyValidate' and (not isinstance(reply,dict) or type(reply.get('storyGrantsVersion')) is not int or reply['storyGrantsVersion']!=1):
        raise Reject('nativeVersion',503)
    return reply

def connect(): return psycopg.connect(DSN,row_factory=dict_row)

EXPEDITIONS=frozenset({'niflheim','splendide'})

def stage_snapshot(settings,stage):
    return {
        'phase2':settings['phase2'],
        'phase3':{**phase3.DEFAULTS,**settings['phase3']},
        'stageRules':{stage:settings['stageRules'].get(stage,{})},
        'ceiling':settings['stages'].get(stage,settings['difficulty']),
    }

def drop_rules(settings):
    economy=settings.get('economyRules') or {}
    return {
        'economy':{key:economy.get(key) for key in (
            'qualityWeights','cardMobRate','cardBossRate','eggMobRate','eggBossRate','dropRateMult')},
        'drops':settings['drops'],'cardRates':settings['cardRates'],
        'equipmentRates':settings['equipmentRates'],
    }

def require_admission(doc,body,member=None):
    result=native(doc,body)
    if not result.get('allowed'):
        missing=result.get('missing') or ['locked']
        code='stageDisabled' if 'disabled' in missing else 'stage'
        raise Reject(code,403,field='stage.'+missing[0],member=member,missing=missing,
                     gs=result.get('gs'),requiredGs=result.get('requiredGs'))
    return result

def validate_expedition_clears(con,previous,doc,claim=None):
    # Existing per-character clears are grandfathered. New clears require a
    # matching, unspent run and its final boss. Defeating that MVP in another
    # mode (or on a sibling) is not a clear.
    for char in json.loads(doc.get('characters.v1','[]')):
        cid=char['id']
        before=previous.get(cid,{}).get('stagesCleared') or []
        after=char.get('stagesCleared') or []
        if not isinstance(after,list):raise Reject('bad',field='character.stagesCleared')
        for stage in EXPEDITIONS:
            if (stage in before)==(stage in after):continue
            if stage not in after or not claim or claim['character_id']!=cid or claim['stage']!=stage:
                raise Reject('authority',403,field='character.stagesCleared')
            boss=RULES['stages'][stage]['bosses'][-1]
            mvps=char.get('mvpsDefeated')
            if not isinstance(mvps,list) or boss['id'] not in mvps:
                raise Reject('authority',403,field='character.mvpsDefeated')
            # Both timestamps use the DB clock. A party's world can start
            # before a slower peer connects and persists their individual run.
            request=claim['request']
            started=claim['started']
            if request.get('party'):
                started=con.execute("""SELECT min(started) AS first FROM localro.runs
                    WHERE stage=%s AND request ? 'party' AND request->>'party'=%s""",
                    (stage,request['party'])).fetchone()['first']
            elapsed=con.execute('SELECT EXTRACT(epoch FROM clock_timestamp()-%s) AS elapsed',
                                (started,)).fetchone()['elapsed']
            if elapsed*request.get('speed',1)+10<boss['t']:
                raise Reject('clock',403,field='character.stagesCleared')

def check_party_trip(trip,roster):
    if trip['stage'] in EXPEDITIONS:
        save_party_trip(trip,roster,preview=True)

def save_party_trip(trip,roster,*,preview=False):
    with rule_transaction() as con:
        # Take the same account lock order as trading. On the last ready,
        # all members must still qualify with the equipment they actually own.
        accounts=con.execute('SELECT id,doc FROM localro.accounts WHERE id=ANY(%s) ORDER BY id FOR SHARE',
                             (list(roster),)).fetchall()
        if not accounts or len(accounts)!=len(roster):raise Reject('stage',403)
        con.execute('SELECT id FROM localro.environment WHERE id=1 FOR SHARE')
        settings=environment.read(con)['settings']
        stage=trip['stage']
        for account in accounts:
            uid=account['id']
            admission=require_admission(account['doc'],{'op':'partyAdmission','stage':stage,
                'diff':trip['diff'],'settings':settings,'char':roster[uid]['char']},uid)
        if preview:return
        options={**admission['options'],'stageSnapshot':stage_snapshot(settings,stage),
                 'rewardRules':environment.stage_rewards(settings,stage),
                 'extraMonsters':settings['stageMonsters'].get(stage,[]),'dropRules':drop_rules(settings)}
        con.execute('INSERT INTO localro.arena_trips(id,members,stage,roster,options) VALUES(%s,%s,%s,%s,%s)',
                    (trip['gk'],list(roster),stage,Jsonb(roster),Jsonb(options)))
        return admission['diff']

plaza=party.Plaza(save_party_trip,{s for s,v in RULES['stages'].items() if s!='endless' and not v.get('story')},
                  connect,RULES['items'],check_trip=check_party_trip)
def password_hash(password,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1).hex()

def recovery_answers(body):
    answers=body.get('answers')
    if not isinstance(answers,list) or len(answers)!=5 or any(not isinstance(a,str) or not 1<=len(a)<=80 for a in answers):raise Reject('bad')
    return json.dumps(answers,ensure_ascii=False,separators=(',',':'))

class Reject(Exception):
    def __init__(self,code,status=400,**extra): self.body={'error':code,**extra}; self.status=status

def bounded(value,depth=0):
    if depth>32: raise Reject('bad')
    if isinstance(value,dict):
        if len(value)>10000: raise Reject('bad')
        for k,v in value.items():
            if not isinstance(k,str) or len(k)>200: raise Reject('bad')
            bounded(v,depth+1)
    elif isinstance(value,list):
        if len(value)>20000: raise Reject('bad')
        for v in value: bounded(v,depth+1)
    elif isinstance(value,str):
        if len(value)>4000000: raise Reject('bad')
    elif isinstance(value,(int,float)) and (not math.isfinite(value) or abs(value)>1e15): raise Reject('bad')
    elif value is not None and not isinstance(value,(bool,int,float)): raise Reject('bad')

def valid_doc(doc):
    if not isinstance(doc,dict) or len(doc)>300: raise Reject('bad',field='save.document')
    for k,v in doc.items():
        if not isinstance(k,str) or not re.fullmatch(r'[\w.-]{1,160}',k) or not isinstance(v,str): raise Reject('bad',field='save.entry')
        try: parsed=json.loads(v)
        except ValueError: raise Reject('bad',field='save.json') from None
        try: bounded(parsed)
        except Reject: raise Reject('bad',field='save.bounds') from None
        if k=='characters.v1':
            if not isinstance(parsed,list) or len(parsed)>15: raise Reject('bad',field='save.characters')
            ids=[c.get('id') for c in parsed if isinstance(c,dict)]
            if len(ids)!=len(parsed) or any(not isinstance(cid,str) for cid in ids) or len(set(ids))!=len(ids):
                raise Reject('bad',field='save.characterId')
    return doc

def client_reply(value):
    # The equipment UI reads uids even when no trading is available locally.
    return value|{'px':1,'trade':{'uids':[],'bound':[],'cards':{},'ores':{},'kafra':0}}

def save_reply(account):
    return client_reply({k:account[k] for k in ('id','name','rev','doc','recovery')})|{'pending':[]}

def validate_projection(old_doc,new_doc,story_items=(),wipe=False):
    old=json.loads(old_doc.get('account.v1','{}'));new=json.loads(new_doc.get('account.v1','{}'))
    if not isinstance(new,dict):raise Reject('bad')
    for field,kind in [('inventory',list),('cards',dict),('materials',dict),('jewels',dict),('unlocks',list)]:
        if field in new and not isinstance(new[field],kind):raise Reject('bad')
    if any(not isinstance(item,dict) for item in new.get('inventory',[])):raise Reject('bad')
    existing={c['id']:c for c in json.loads(old_doc.get('characters.v1','[]'))}
    chars={c['id']:c for c in json.loads(new_doc.get('characters.v1','[]'))}
    if wipe:
        if chars or any(new.get(k) for k in ('inventory','cards','kafra','materials','jewels','dust','unlocks','prizeEnd')):
            raise Reject('authority',403,field='wipe')
        return
    for field,default in [('kafra',0),('materials',{}),('jewels',{}),('dust',0),('unlocks',[])]:
        previous=old.get(field)
        current=new.get(field)
        if (default if previous is None else previous)!=(default if current is None else current):
            raise Reject('authority',403,field='account.'+field)
    before={x['uid']:x for x in old.get('inventory',[])}
    after={x['uid']:x for x in new.get('inventory',[])}
    removed_characters=existing.keys()-chars.keys()
    removed_uids=before.keys()-after.keys()
    if len(after)!=len(new.get('inventory',[])) or any(before[uid].get('owner') not in removed_characters for uid in removed_uids):
        raise Reject('authority',403,field='inventory.uids')
    story_grants={item['uid']:item for item in story_items}
    for uid,item in after.items():
        if uid in before:
            for field in ('itemId','quality','affixes','coffeeAffixCount','ilvl','tier','refine','owner','unid','jewels'):
                if item.get(field)!=before[uid].get(field):raise Reject('authority',403,field='inventory.'+field)
        else:
            if uid in story_grants:
                if item!=story_grants[uid]:raise Reject('authority',403,field='story.reward')
                continue
            definition=RULES['items'].get(str(item.get('itemId')),{})
            owner=item.get('owner')
            # The shipped character creator may supply a starter without an owner field.
            candidates=[c for cid,c in chars.items() if cid not in existing or
                        (not existing[cid].get('starterGiven') and c.get('starterGiven') is True)]
            if not definition.get('starter') or not candidates or owner is not None and not any(c['id']==owner for c in candidates):raise Reject('authority',403,field='inventory.grant')
            if item.get('quality',0)!=0 or item.get('affixes',[]):raise Reject('authority',403,field='starter.attributes')
    def total_cards(account,exclude=()):
        counts={}
        for key,count in account.get('cards',{}).items():
            if type(count) is not int or count<0:raise Reject('authority',403,field='cards.count')
            counts[str(key)]=count
        for item in account.get('inventory',[]):
            if item['uid'] in exclude:continue
            for card in item.get('cards',[]):
                if card:counts[str(card)]=counts.get(str(card),0)+1
        return {k:v for k,v in counts.items() if v}
    if total_cards(old,removed_uids)!=total_cards(new):raise Reject('authority',403,field='cards.total')

def authenticate(con,token,*,migrate=True):
    digest=hashlib.sha256(token.encode()).hexdigest()
    row=con.execute('SELECT a.* FROM localro.accounts a JOIN localro.sessions s ON s.account=a.id WHERE s.token=%s AND s.expires>now() FOR UPDATE OF a',(digest,)).fetchone()
    if not row: raise Reject('session',401)
    return upgrade_second_jobs(con,row) if migrate else row

def upgrade_second_jobs(con,a):
    chars=json.loads(a['doc'].get('characters.v1','[]'))
    if not any(c.get('promotion') and c.get('jobLevel',0)>=50 for c in chars):return a
    result=native(a['doc'],{'op':'secondJobsMigrate'})
    if not result['changed']:return a
    con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(a['id'],LOCAL_VERSION,Jsonb(a['doc'])))
    return con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result['doc']),a['id'])).fetchone()


def normalize_loaded_account(con,account):
    # The browser's first character-list read can migrate old affixes and grant
    # missed equipment. Perform those rolls once before handing out the save.
    if 'characters.v1' not in account['doc']:return account
    before_doc=account['doc']
    account,_=gear_affixes.repair(con,account,environment.read(con)['settings'],'系統',once=True)
    first=con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING RETURNING key',
                      (account['id'],'save-load-1.0-v1',Jsonb(True))).fetchone()
    if not first:return account
    result=native(account['doc'],{'op':'normalizeLoad'})
    if result['doc']!=before_doc:
        con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',
                    (account['id'],'save-load-1.0-v1',Jsonb(before_doc)))
    if result['doc']==account['doc']:return account
    return con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',
                       (Jsonb(result['doc']),account['id'])).fetchone()


def story_offer(con,account,run,legacy=False):
    key='story-offer:'+run['id']
    row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(account['id'],key)).fetchone()
    if row:return row['value']
    value=native(account['doc'],{'op':'storyOffers','stage':run['stage'],'char':run['character_id'],'skip':run['request'].get('skip') is True})
    if type(value.get('version')) is not int or value['version']!=1:raise Reject('nativeVersion',503)
    if legacy:value=value|{'legacy':True}
    claimed=con.execute('SELECT 1 FROM localro.services WHERE account=%s AND key=%s',
                        (account['id'],'story-claimed:'+run['character_id']+':'+run['stage'])).fetchone()
    if claimed:value=value|{'offers':[]}
    con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(account['id'],key,Jsonb(value)))
    return value


def client_drop_overrides(snap):
    drops=snap.get('drops') or {}
    card_rates=snap.get('cardRates') or {}
    equip_rates=snap.get('equipmentRates') or {}
    gear_block=[int(k) for k in drops.keys()]
    card_block=[int(k) for k in card_rates.keys()]
    equip_block={}
    kill_equip=[]
    for item_id,sources in equip_rates.items():
        iid=int(item_id)
        for src,grades in (sources or {}).items():
            if src=='@run':continue
            grade_list=[]
            for g,rate in (grades or {}).items():
                gi=int(g)
                grade_list.append(gi)
                if rate and rate>0:kill_equip.append({'id':iid,'mob':src,'grade':gi,'rate':rate})
            if grade_list:equip_block.setdefault(str(iid),{})[src]=grade_list
    kill_gear=[]
    for k,rule in drops.items():
        rate=rule if isinstance(rule,(int,float)) else rule.get('rate',0)
        scope='settlement' if isinstance(rule,(int,float)) else rule.get('scope','settlement')
        if scope=='kill' and rate>0:
            entry={'id':int(k),'rate':rate}
            if isinstance(rule,dict) and rule.get('quality') is not None:entry['quality']=rule['quality']
            kill_gear.append(entry)
    kill_card=[]
    for k,rule in card_rates.items():
        rate=rule if isinstance(rule,(int,float)) else rule.get('rate',0)
        scope='settlement' if isinstance(rule,(int,float)) else rule.get('scope','settlement')
        if scope=='kill' and rate>0:kill_card.append({'id':int(k),'rate':rate})
    if not (gear_block or card_block or equip_block or kill_gear or kill_card or kill_equip):return {}
    return {'gearBlock':gear_block,'cardBlock':card_block,'equipBlock':equip_block,'killGear':kill_gear,'killCard':kill_card,'killEquip':kill_equip}


def run_reply(con,account,run):
    result={'run':run['id'],'rewardRules':run.get('reward_rules',{}),'extraMonsters':run.get('extra_monsters',[]),'cap':run_cap(run['stage'],run['request']),'inc':0,'used':0,'incenseProtocolVersion':1}
    result['cap'].update(party_loot.run_jewels(run))
    snapshot=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                         (account['id'],'run-stage-snapshot:'+run['id'])).fetchone()
    if snapshot:result['stageSnapshot']=snapshot['value']
    snap_row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                         (account['id'],'run-drop-snapshot:'+run['id'])).fetchone()
    if snap_row and isinstance(snap_row['value'],dict) and isinstance(snap_row['value'].get('seed'),int):
        snap=snap_row['value']
        result['seed']=snap['seed']
        if snap.get('economy'):result['dropEconomy']=snap['economy']
        overrides=client_drop_overrides(snap)
        if overrides:result['dropOverrides']=overrides
    incense=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                        (account['id'],'run-incense:'+run['id'])).fetchone()
    if incense:
        result.update(incense['value'])
        if result['used']==1:result.update(save_reply(account))
    if RULES['stages'][run['stage']].get('story'):
        offered=story_offer(con,account,run)
        result|={'storyOffersVersion':offered['version'],'storyOffers':offered['offers']}
    return result

def dispatch(method,action,b,token):
    if action=='lobbies' and method=='GET':
        return {'lobbies':[{'id':1,'n':len(plaza.lobby),'up':True,'state':'normal'}]}
    with rule_transaction() as con:
        if action=='environment' and method=='GET':return environment.read(con)
        if action=='health':
            count=con.execute('SELECT count(*) AS n FROM localro.environment_patches').fetchone()['n']
            # The upstream build ID and migration key stay stable across game releases.
            return {'ok':True,'build':BUILD,'localVersion':LOCAL_VERSION,'gameVersion':phase3.RELEASE,
                    'database':'PostgreSQL','version':con.execute('SHOW server_version').fetchone()['server_version'],
                    'patchesInstalled':count,'publicUrl':PUBLIC_ORIGIN}
        if action=='recover/check' and method=='POST':
            name=b.get('name')
            if not isinstance(name,str) or not re.fullmatch(r'\w{3,16}',name):raise Reject('credentials',401)
            name_key=hashlib.sha256(name.casefold().encode()).hexdigest()
            answers=recovery_answers(b)
            # Failed checks roll back the main transaction. Count attempts in a
            # separate transaction so retries and simultaneous clients share the limit.
            with connect() as counter:
                counter.execute('DELETE FROM localro.recovery_attempts WHERE expires<=now()')
                budget=counter.execute("""INSERT INTO localro.recovery_attempts VALUES(%s,1,now()+interval '7 days')
                    ON CONFLICT(name_key) DO UPDATE SET used=least(localro.recovery_attempts.used+1,4)
                    RETURNING used,extract(epoch FROM expires)::bigint AS until""",(name_key,)).fetchone()
            if budget['used']>3:raise Reject('recoverLimit',429,until=budget['until']*1000)
            a=con.execute('SELECT id,answer_hash FROM localro.accounts WHERE lower(name)=lower(%s) FOR UPDATE',(name,)).fetchone()
            saved=(a and a['answer_hash']) or ('0'*32+':'+'0'*128)
            if not hmac.compare_digest(saved,password_hash(answers,saved.split(':')[0])) or not a:raise Reject('wrongAnswers',401,left=3-budget['used'])
            con.execute('DELETE FROM localro.recovery_attempts WHERE name_key=%s',(name_key,))
            ticket=secrets.token_urlsafe(32)
            con.execute("INSERT INTO localro.recovery_tickets VALUES(%s,%s,now()+interval '5 minutes') ON CONFLICT(account) DO UPDATE SET digest=excluded.digest,expires=excluded.expires",(a['id'],hashlib.sha256(ticket.encode()).hexdigest()))
            return {'ticket':ticket}
        if action in ('register','login','recover'):
            if method!='POST':raise Reject('method',405)
            name=b.get('name','');password=b.get('password','')
            if action!='recover' and (not isinstance(name,str) or not re.fullmatch(r'\w{3,16}',name)):raise Reject('bad')
            if not isinstance(password,str) or not 8<=len(password)<=128:raise Reject('bad')
            if action=='recover':
                ticket=b.get('ticket')
                if not isinstance(ticket,str) or not 32<=len(ticket)<=100:raise Reject('ticket',401)
                token_hash=hashlib.sha256(ticket.encode()).hexdigest()
                row=con.execute('SELECT a.id FROM localro.accounts a JOIN localro.recovery_tickets t ON t.account=a.id WHERE t.digest=%s FOR UPDATE OF a',(token_hash,)).fetchone()
                if not row or not con.execute('DELETE FROM localro.recovery_tickets WHERE digest=%s AND expires>now() RETURNING account',(token_hash,)).fetchone():raise Reject('ticket',401)
                a=con.execute('UPDATE localro.accounts SET password_hash=%s WHERE id=%s RETURNING *',(password_hash(password),row['id'])).fetchone()
                con.execute('DELETE FROM localro.sessions WHERE account=%s',(a['id'],))
            elif action=='register':
                doc=valid_doc(b.get('doc',{}))
                validate_expedition_clears(con,{},doc)
                try: a=con.execute('INSERT INTO localro.accounts(name,password_hash,doc) VALUES(%s,%s,%s) RETURNING *',(name,password_hash(password),Jsonb(doc))).fetchone()
                except psycopg.errors.UniqueViolation: raise Reject('nameTaken',409)
                if 'answers' in b:
                    a=con.execute("UPDATE localro.accounts SET answer_hash=%s,recovery='set' WHERE id=%s RETURNING *",(password_hash(recovery_answers(b)),a['id'])).fetchone()
                elif b.get('declined') is not True:
                    a=con.execute("UPDATE localro.accounts SET recovery='none' WHERE id=%s RETURNING *",(a['id'],)).fetchone()
            else:
                a=con.execute('SELECT * FROM localro.accounts WHERE lower(name)=lower(%s) FOR UPDATE',(name,)).fetchone()
                saved=a['password_hash'] if a else '0'*32+':'+'0'*128
                if not hmac.compare_digest(saved,password_hash(password,saved.split(':')[0])) or not a: raise Reject('credentials',401)
                pending=con.execute("""SELECT 1 FROM localro.services WHERE account=%s AND
                    (key='transfer-password-pending' OR (key LIKE 'transfer:%%' AND NOT EXISTS
                    (SELECT 1 FROM localro.services WHERE account=%s AND key='save-load-1.0-v1'))) LIMIT 1""",
                    (a['id'],a['id'])).fetchone()
                if pending:
                    if 'newPassword' not in b:return {'mustChangePassword':True}
                    replacement=b['newPassword']
                    if not isinstance(replacement,str) or not 8<=len(replacement)<=128 or replacement==password:
                        raise Reject('passwordChange',400)
                    con.execute('UPDATE localro.accounts SET password_hash=%s WHERE id=%s',(password_hash(replacement),a['id']))
                    con.execute('DELETE FROM localro.sessions WHERE account=%s',(a['id'],))
                    con.execute("DELETE FROM localro.services WHERE account=%s AND key='transfer-password-pending'",(a['id'],))
                elif 'newPassword' in b:raise Reject('passwordChange',409)
            if action=='register':native({}, {'op':'secondJobsValidate','next':doc,'jobRules':environment.read(con)['settings']['jobs']})
            a=normalize_loaded_account(con,upgrade_second_jobs(con,a))
            if action=='login':a=party_loot.recover(con,a,native)
            raw=secrets.token_urlsafe(32)
            con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',(hashlib.sha256(raw.encode()).hexdigest(),a['id']))
            con.execute('UPDATE localro.sessions SET last_seen=now() WHERE token=%s',(hashlib.sha256(raw.encode()).hexdigest(),))
            return save_reply(a)|{'token':raw}
        if action in ('visit','crash'): return {'ok':True}
        if action in ('thirdjob','thirdjob/choose'):
            if method!='POST':raise Reject('method',405)
            # Preview must never migrate another character. Choose owns exactly
            # one revision and holds the feature switches stable until commit.
            account=authenticate(con,token,migrate=False)
            choose=action=='thirdjob/choose'
            if choose:
                con.execute('SELECT id FROM localro.environment WHERE id=1 FOR SHARE')
            settings=environment.read(con)['settings']
            return thirdjob.handle(con,account,b,settings,Reject,choose=choose)
        a=authenticate(con,token); aid=a['id']
        if action=='presence' and method=='POST':
            con.execute('UPDATE localro.sessions SET last_seen=now() WHERE token=%s',(hashlib.sha256(token.encode()).hexdigest(),))
            resets=environment.reset_state(con,aid)
            if not resets:return {'ok':True}
            seen=b.get('skillSeen',0)
            ack=b.get('skillAck')
            if type(ack) is int and ack>0:
                for item in resets.values():
                    if item['revision']<=ack:item['ack']=True
                con.execute("UPDATE localro.services SET value=%s WHERE account=%s AND key='skill-resets'",(Jsonb(resets),aid))
            characters={c['id']:c for c in json.loads(a['doc'].get('characters.v1','[]'))}
            return {'ok':True,'skillResets':{cid:{**item,'talents':characters[cid].get('talents',{}),'spec':characters[cid].get('spec')} for cid,item in resets.items() if cid in characters and (not item.get('ack') or type(seen) is not int or item['revision']>seen)}}
        if action=='logout':
            con.execute('DELETE FROM localro.sessions WHERE token=%s',(hashlib.sha256(token.encode()).hexdigest(),));return {'ok':True}
        if action=='save' and method=='GET': return save_reply(normalize_loaded_account(con,a))
        if action=='save' and method=='PUT':
            wid=b.get('wid');digest=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid): raise Reject('bad',field='save.writeId')
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest: raise Reject('intent',409)
                return client_reply(old['reply'])
            if b.get('rev')!=a['rev']:
                base=b.get('rev')
                print(f'save_conflict code=revision wid={wid} base={base if type(base) is int else "invalid"} current={a["rev"]}',flush=True)
                raise Reject('conflict',409,rev=a['rev'],doc=a['doc'])
            if 'doc' in b: doc=valid_doc(b['doc'])
            else:
                patch=b.get('patch')
                if not isinstance(patch,dict): raise Reject('bad',field='save.patch')
                doc=dict(a['doc'])
                for k,v in patch.items():
                    if v is None: doc.pop(k,None)
                    else: doc[k]=v
                valid_doc(doc)
            environment.protect_allocations(doc,a['doc'],environment.reset_state(con,aid),b.get('skillSeen'))
            proof=None
            if b.get('run'):
                if not isinstance(b['run'],str) or not 1<=len(b['run'])<=80:raise Reject('bad',field='save.run')
                proof=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s',(b['run'],aid)).fetchone()
            elif isinstance(b.get('rk'),dict):
                if not isinstance(b['rk'].get('key'),str) or not 1<=len(b['rk']['key'])<=80:raise Reject('bad',field='save.runKey')
                proof=con.execute('SELECT * FROM localro.runs WHERE key=%s AND account=%s',(b['rk'].get('key'),aid)).fetchone()
            if b.get('run') and not proof:raise Reject('run',403)
            story_items=[]
            unfinished_story=None
            if b.get('wipe') is not True and b.get('run') and proof and RULES['stages'][proof['stage']].get('story'):
                offered=story_offer(con,a,proof,legacy=True)
                claim_key='story-claimed:'+proof['character_id']+':'+proof['stage']
                claimed=con.execute('SELECT 1 FROM localro.services WHERE account=%s AND key=%s',(aid,claim_key)).fetchone()
                validation=native(a['doc'],{'op':'storyValidate','next':doc,'char':proof['character_id'],'stage':proof['stage'],
                    'offer':offered,'consumed':bool(proof['result'] or claimed),'skip':proof['request'].get('skip') is True,'elapsed':max(0,time.time()-proof['started'].timestamp())})
                if offered.get('legacy') and validation['doc']!=doc:
                    con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',
                                (aid,'story-claim:'+proof['id'],Jsonb(doc)))
                doc=validation['doc'];story_items=validation['items']
                unfinished_story=validation.get('unfinishedStory')
                if story_items:con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(aid,claim_key,Jsonb({'run':proof['id'],'uids':[item['uid'] for item in story_items]})))
            validate_projection(a['doc'],doc,story_items,wipe=b.get('wipe') is True)
            # Checkpoints can be repeated, but only the final claim may credit
            # growth. Retries of an accepted write return its saved reply above.
            settlement=bool(b.get('run') and proof and proof['result'] is None)
            before_chars={c['id']:c for c in json.loads(a['doc'].get('characters.v1','[]'))}
            validate_expedition_clears(con,before_chars,doc,proof if settlement else None)
            native(a['doc'],{'op':'secondJobsValidate','next':doc,'jobRules':environment.read(con)['settings']['jobs'],
                             'castle':settlement and proof['stage']=='prt_castle','growth':settlement,
                             'growthChar':proof['character_id'] if proof else None,'storyItems':story_items})
            if b.get('wipe') is True:
                con.execute('DELETE FROM localro.names WHERE account=%s',(aid,))
            else:
                remaining={c['id'] for c in json.loads(doc.get('characters.v1','[]'))}
                removed=list(before_chars.keys()-remaining)
                if removed:con.execute('DELETE FROM localro.names WHERE account=%s AND character_id=ANY(%s)',(aid,removed))
            for character in json.loads(doc.get('characters.v1','[]')):
                before=before_chars.get(character['id'])
                if before and before['job']!=character['job']:
                    con.execute('INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(aid,LOCAL_VERSION+':'+character['id'],Jsonb(a['doc'])))
            if b.get('run'):
                run=con.execute('SELECT * FROM localro.runs WHERE id=%s AND account=%s FOR UPDATE',(b['run'],aid)).fetchone()
                if not run: raise Reject('run',403)
                con.execute('UPDATE localro.runs SET result=coalesce(result,%s) WHERE id=%s',(Jsonb({'settled':True}),run['id']))
            row=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(doc),aid)).fetchone()
            reply=client_reply({'rev':row['rev']})
            if unfinished_story:
                reply['unfinishedStory']=unfinished_story
                # Previously opened tabs only understand full-document corrections.
                if b.get('unfinishedStoryReceipt')!=1:reply['doc']=doc
            if proof and RULES['stages'][proof['stage']].get('story'):reply['storyItems']=story_items
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if action=='questions' and method=='POST':
            if a['recovery']=='declined':raise Reject('declined',403)
            if a['recovery']=='set':raise Reject('authority',403)
            con.execute("UPDATE localro.accounts SET answer_hash=%s,recovery='set' WHERE id=%s",(password_hash(recovery_answers(b)),aid))
            con.execute('DELETE FROM localro.recovery_tickets WHERE account=%s',(aid,))
            return {'ok':True}
        if action=='storage/list' and method=='POST':
            settings=environment.read(con)['settings']
            return {'ok':True,'capacity':storage.capacity(settings),'used':storage._used(con,aid),'storage':storage.list_storage(con,aid)}
        if action=='storage/deposit' and method=='POST':
            settings=environment.read(con)['settings']
            return storage.deposit(con,aid,b,RULES,settings,Reject)
        if action=='storage/withdraw' and method=='POST':
            settings=environment.read(con)['settings']
            return storage.withdraw(con,aid,b,RULES,settings,Reject)
        if action=='rebirth' and method=='POST':
            settings=environment.read(con)['settings']
            return rebirth.rebirth(con,aid,b,settings,Reject)
        if action=='rebirth/choose' and method=='POST':
            settings=environment.read(con)['settings']
            return rebirth.choose_job(con,aid,b,settings,Reject)
        if action=='questions/decline' and method=='POST':
            con.execute("UPDATE localro.accounts SET recovery='declined' WHERE id=%s AND answer_hash IS NULL",(aid,))
            return {'ok':True}
        if action in ('enter','env'):return {'ok':True}
        if action=='name':
            name=b.get('name');cid=b.get('char')
            if not isinstance(name,str) or not 1<=len(name)<=24 or not isinstance(cid,str):raise Reject('bad')
            try:
                con.execute('DELETE FROM localro.names WHERE account=%s AND character_id=%s',(aid,cid))
                con.execute('INSERT INTO localro.names VALUES(%s,%s,%s)',(name.casefold(),aid,cid))
            except psycopg.errors.UniqueViolation:raise Reject('nameTaken',409)
            return {'ok':True}
        if action=='run':
            stage=b.get('stage');cid=b.get('char');key=b.get('key') or secrets.token_hex(10)
            chars=json.loads(a['doc'].get('characters.v1','[]'))
            if not isinstance(stage,str) or not any(c['id']==cid for c in chars):raise Reject('bad')
            if RULES['stages'].get(stage,{}).get('story') and (type(b.get('storyProtocol')) is not int or b['storyProtocol']!=1):raise Reject('storyVersion',426)
            if b.get('inc') is True and RULES['stages'].get(stage,{}).get('season') and (type(b.get('incenseProtocol')) is not int or b['incenseProtocol']!=1):raise Reject('incenseVersion',426)
            old=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s',(aid,key)).fetchone()
            if old:
                if old['stage']!=stage or old['character_id']!=cid or old['request']!=b:raise Reject('intent',409)
                return run_reply(con,a,old)
            options={}
            if 'party' in b:
                if not isinstance(b['party'],str):raise Reject('run',403)
                run_cap(stage,b)
                trip=con.execute('SELECT * FROM localro.arena_trips WHERE id=%s AND stage=%s AND %s=ANY(members)',
                                 (b['party'],stage,aid)).fetchone()
                if not trip or (trip['roster'] and trip['roster'][str(aid)]['char']!=cid):raise Reject('run',403)
                options=trip['options'] or {}
                if options and (abs(options['mult']-b.get('mult',1))>1e-7
                                or any(b.get(k,default)!=options[k] for k,default in [('easy',False),('speed',1),('t3',0)])):
                    raise Reject('difficultyLimit',409)
                duplicate=con.execute("SELECT 1 FROM localro.runs WHERE account=%s AND request ? 'party' AND request->>'party'=%s",(aid,b['party'])).fetchone()
                if duplicate:raise Reject('intent',409)
            run_cap(stage,b)
            con.execute('SELECT id FROM localro.environment WHERE id=1 FOR SHARE')
            settings=environment.read(con)['settings']
            snapshot=options.get('stageSnapshot') or stage_snapshot(settings,stage)
            character=next(c for c in chars if c['id']==cid)
            _gate_err=rebirth.run_gate_error(stage,character.get('job'),snapshot)
            if _gate_err:raise Reject(*_gate_err)
            if stage in EXPEDITIONS:
                bits=b.get('t3',0)
                if type(b.get('speed',1)) is not int or b.get('speed',1) not in (1,2,3):
                    raise Reject('bad',field='stage.speed')
                if type(bits) is not int or not 0<=bits<=15 or bits and b.get('easy'):
                    raise Reject('bad',field='stage.difficulty')
                # A member can change gear between ready and the first run.
                # Recheck this character against the rules fixed for the party.
                require_admission(a['doc'],{'op':'stageAdmission','char':cid,'stage':stage,'t3':bits,
                                            'settings':snapshot})
            if stage=='prt_castle':
                paths=[j for j,v in environment.JOBS.items() if v.get('base')==character['job']]
                if not character.get('promotion') and paths and all(settings['jobs'].get(j) is False for j in paths):raise Reject('jobsLocked',409)
            ceiling=snapshot['ceiling']
            if (RULES['stages'][stage].get('arena') or RULES['stages'][stage].get('story')) and ceiling is None and b.get('mult',1)!=1:
                raise Reject('difficultyLimit',409,limit=1)
            if ceiling is not None and b.get('mult',1)>ceiling+1e-8:raise Reject('difficultyLimit',409,limit=ceiling)
            rid=secrets.token_urlsafe(24)
            extra=options.get('extraMonsters',[]) if 'party' in b else settings['stageMonsters'].get(stage,[])
            rewards=options.get('rewardRules',{}) if 'party' in b else environment.stage_rewards(settings,stage)
            con.execute('INSERT INTO localro.runs(id,account,key,character_id,stage,request,extra_monsters,reward_rules) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)',(rid,aid,key,cid,stage,Jsonb(b),Jsonb(extra),Jsonb(rewards)))
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(aid,'run-stage-snapshot:'+rid,Jsonb(snapshot)))
            stage_def=RULES['stages'][stage]
            if (b.get('sd') is True or stage_def.get('thirdOnly')) and not stage_def.get('arena') and not stage_def.get('story'):
                drop_snapshot={**(options.get('dropRules') or drop_rules(settings)),
                               'seed':secrets.randbelow(2**31-1)+1}
                con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(aid,'run-drop-snapshot:'+rid,Jsonb(drop_snapshot)))
            if 'inc' in b and type(b['inc']) is not bool:raise Reject('bad')
            if b.get('inc') is True and RULES['stages'][stage].get('season'):
                consumed=native(a['doc'],{'op':'runIncense'})
                receipt={key:consumed[key] for key in ('used','inc')}
                if receipt['used']==1:
                    a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',
                                  (Jsonb(consumed['doc']),aid)).fetchone()
                con.execute('INSERT INTO localro.services VALUES(%s,%s,%s)',(aid,'run-incense:'+rid,Jsonb(receipt)))
            current=con.execute('SELECT * FROM localro.runs WHERE id=%s',(rid,)).fetchone()
            return run_reply(con,a,current)
        if action=='arena-prize' and method=='POST':
            run=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s',(aid,b.get('key'))).fetchone()
            return arena.award(con,a,run,b.get('kills'),RULES['stages'][arena.STAGE],Reject)
        if action=='rare':
            run_id=b.get('run')
            run=con.execute('SELECT id,stage FROM localro.runs WHERE id=%s AND account=%s',(run_id,aid)).fetchone() if isinstance(run_id,str) else None
            rare_def=RULES['stages'].get(run['stage'],{}).get('rare') if run else None
            if not rare_def:return {'rare':False}
            key='run-rare:'+run['id']
            row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(aid,key)).fetchone()
            if row is not None:return {'rare':bool(row['value'])}
            chance=float(rare_def.get('chance',0))
            triggered=chance>0 and (secrets.randbelow(1000000)/1000000.0)<chance
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s) ON CONFLICT(account,key) DO NOTHING',(aid,key,Jsonb(triggered)))
            row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(aid,key)).fetchone()
            return {'rare':bool(row['value']) if row is not None else triggered}
        if method=='POST' and action in ('training/open','training/close'):
            key='damage-training'
            if action=='training/close':
                con.execute("DELETE FROM localro.services WHERE account=%s AND key=%s AND value->>'ticket'=%s",(aid,key,b.get('ticket')))
                return {'ok':True}
            character=next((c for c in json.loads(a['doc'].get('characters.v1','[]')) if c['id']==b.get('char')),None)
            if character is None:raise Reject('missing',404)
            room={'char':character['id'],'job':character['job'],'ticket':secrets.token_urlsafe(24)}
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s) ON CONFLICT(account,key) DO UPDATE SET value=EXCLUDED.value',(aid,key,Jsonb(room)))
            return {**room,**save_reply(a)}
        if action=='op':
            op=b.get('op')
            if op in ('storyValidate','storyOffers','normalizeLoad','runIncense','adminCatalog','adminGiftGear','partyGrant','partyAdmission','stageAdmission'):raise Reject('unsupported',501)
            if op in ('gloot','gpick','gview','gclaim'):
                return party_loot.operation(con,a,b,native,validate_run,run_cap,Reject,save_reply,RULES['stages'])
            if op=='tick':return {'ok':True}
            if op=='gacha' and 'ball' not in b:
                # oT reads status and does not apply a save projection. Viewing
                # the NPC must not advance the authoritative save revision.
                return {'gacha':native(a['doc'],b)['gacha']}
            if op=='runstate':
                r=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s',(aid,b.get('key'))).fetchone()
                if not r:return {'s':'open'}
                if r['result']:return {'s':'done'}
                return {'s':'open',**run_reply(con,a,r)}
            if op=='loot':
                r=con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s FOR UPDATE',(aid,b.get('key'))).fetchone()
                if not r:raise Reject('run',403)
                if r['request'].get('party') and not RULES['stages'][r['stage']].get('season'):raise Reject('run',403)
                intent=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
                if r['result'] and 'granted' in r['result']:
                    if r['result'].get('intent')!=intent:raise Reject('intent',409)
                    return save_reply(a)|{'granted':r['result']['granted'],'again':True}
                validate_run(r,b)
                party=r['request'].get('party')
                trip=party_loot.locked_trip(con,a,party,Reject) if party else None
                result=party_loot.roll(con,a,r,b,native,run_cap,trip)
                if trip:
                    result['granted'].update(gear=[],cards=[],eggs=[])
                a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result['doc']),aid)).fetchone()
                receipt={'granted':result['granted'],'intent':intent}
                con.execute('UPDATE localro.runs SET result=%s WHERE id=%s',(Jsonb(receipt),r['id']))
                return save_reply(a)|{'granted':result['granted']}
            wid=b.get('wid')
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid):raise Reject('bad')
            digest=hashlib.sha256(json.dumps(b,sort_keys=True,separators=(',',':')).encode()).hexdigest()
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest:raise Reject('intent',409)
                return client_reply(old['reply'])
            if op=='mail':
                result=environment.mailbox(con,a,'claim',b,Reject,arena.mailbox)
            elif op=='refine':
                result=native(a['doc'],b,{'refineRates':environment.read(con)['settings']['refine']})
            else:result=native(a['doc'],b)
            a=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result.pop('doc')),aid)).fetchone()
            reply=save_reply(a)|result
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if (action=='mail' and method=='GET') or (action in ('mail/read','mail/delete') and method=='POST'):
            return environment.mailbox(con,a,action,b,Reject,arena.mailbox)
        if action=='presets' or action.startswith('presets/'):
            cid=b.get('char');chars=json.loads(a['doc'].get('characters.v1','[]'))
            if not any(c['id']==cid for c in chars):raise Reject('missing',404)
            key='presets:'+cid
            row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(aid,key)).fetchone()
            slots=row['value'] if row else [None]*10
            if action=='presets':return {'presets':[value|{'slot':index} for index,value in enumerate(slots) if value is not None]}
            if action=='presets/forget':slots=[None]*10
            else:
                slot=b.get('slot')
                if type(slot) is not int or not 0<=slot<10:raise Reject('bad')
                if action=='presets/save':
                    value=b.get('data')
                    if value is not None and (not isinstance(value,dict) or len(json.dumps(value))>4096):raise Reject('tooBig')
                    slots[slot]={'data':value,'name':slots[slot].get('name') if slots[slot] else None,'at':int(time.time()*1000)} if value is not None else None
                elif action=='presets/rename':
                    value=b.get('name')
                    if not slots[slot] or value is not None and (not isinstance(value,str) or len(value)>40):raise Reject('bad')
                    slots[slot]['name']=value
                else:raise Reject('bad')
            con.execute('INSERT INTO localro.services VALUES(%s,%s,%s) ON CONFLICT(account,key) DO UPDATE SET value=EXCLUDED.value',(aid,key,Jsonb(slots)))
            return {'ok':True,'name':b.get('name')}
        if action=='endless':return {k:v for k,v in native(a['doc'],{'op':'towerInfo','char':b.get('char')}).items() if k!='doc'}
        if action.startswith('endless/'):
            operation={'endless/upgrade':'towerUpgrade','endless/skills':'towerSkills','endless/floors/reset':'towerReset'}.get(action)
            if not operation:raise Reject('bad')
            wid=b.get('wid')
            if not isinstance(wid,str) or not re.fullmatch('[a-zA-Z0-9_-]{8,80}',wid):raise Reject('bad')
            digest=hashlib.sha256(json.dumps({'action':action,**b},sort_keys=True,separators=(',',':')).encode()).hexdigest()
            old=con.execute('SELECT digest,reply FROM localro.writes WHERE account=%s AND wid=%s',(aid,wid)).fetchone()
            if old:
                if old['digest']!=digest:raise Reject('intent',409)
                return old['reply']
            result=native(a['doc'],b|{'op':operation})
            row=con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',(Jsonb(result.pop('doc')),aid)).fetchone()
            reply=save_reply(row)|result
            con.execute('INSERT INTO localro.writes VALUES(%s,%s,%s,%s)',(aid,wid,digest,Jsonb(reply)))
            return reply
        if action=='ladder':
            season_param=b.get('season','current')
            job_param=b.get('job','all')
            if season_param=='all':season='all'
            elif isinstance(season_param,str) and re.fullmatch(r'\d{4}-\d{2}',season_param):season=season_param
            else:season=time.strftime('%Y-%m',time.gmtime())
            sql=("SELECT tr.account,tr.character_id,tr.status,tr.initial->>'characters.v1' AS init_chars,"
                 "a.doc->>'characters.v1' AS curr_chars,extract(epoch FROM tr.created_at) AS ts "
                 "FROM localro.tower_runs tr JOIN localro.accounts a ON a.id=tr.account "
                 "WHERE tr.status IS NOT NULL AND tr.status->>'status' IN ('pending','claimed') "
                 "AND coalesce((tr.status->>'cleared')::int,0)>0")
            params=()
            if season!='all':
                sql+=" AND to_char(tr.created_at AT TIME ZONE 'UTC','YYYY-MM')=%s"
                params=(season,)
            best={}
            for r in con.execute(sql,params).fetchall():
                st_obj=r['status'] or {}
                score=int(st_obj.get('score') or 0)
                wave=int(st_obj.get('bestWave') or st_obj.get('wave') or 0)
                if wave<=0:continue
                cid=r['character_id']
                char_info=None
                for raw_chars in (r['curr_chars'],r['init_chars']):
                    if not raw_chars:continue
                    try:
                        for c in json.loads(raw_chars):
                            if isinstance(c,dict) and c.get('id')==cid:
                                char_info=c;break
                    except (ValueError,TypeError):pass
                    if char_info:break
                if not char_info:continue
                c_job=char_info.get('job','')
                if c_job=='bard' and (char_info.get('look') or {}).get('gender')=='f':c_job='dancer'
                c_name=char_info.get('name') or '?'
                key=(r['account'],cid)
                prev=best.get(key)
                if prev is None or (score,wave,-r['ts'])>(prev['score'],prev['wave'],-prev['ts']):
                    best[key]={'account':r['account'],'name':c_name,'job':c_job,'score':score,'wave':wave,'ts':r['ts']}
            entries=[e for e in best.values() if job_param=='all' or e['job']==job_param]
            entries.sort(key=lambda e:(-e['score'],-e['wave'],e['ts']))
            rows=[];me=[]
            for rank,e in enumerate(entries,1):
                item={'rank':rank,'name':e['name'],'job':e['job'],'score':e['score'],'wave':e['wave'],'mine':e['account']==aid}
                if rank<=100:rows.append(item)
                if e['account']==aid:me.append(item)
            return {'rows':rows,'me':me,'season':season}
        raise Reject('unsupported',501)

def run_cap(stage,request):
    if stage not in RULES['stages']:raise Reject('stage')
    definition=RULES['stages'][stage]
    mult=request.get('mult',1)
    if type(mult) not in (int,float) or not math.isfinite(mult) or not 1<=mult<=20:raise Reject('bad')
    if definition.get('arena'):
        if request.get('speed',1)!=1 or request.get('easy') or request.get('t3') or request.get('sl'):
            raise Reject('bad')
        return {'mob':0,'card':0,'boss':{}}
    # The wire format needs integer limits. Game balance imposes no per-run cap.
    unlimited=2**53-1
    return {'mob':unlimited,'card':unlimited,'boss':{m.get('group',key):unlimited for key,m in RULES['monsters'].items() if m.get('boss')}}

def validate_run(run,body):
    stage=RULES['stages'].get(run['stage'])
    if not stage:raise Reject('stage')
    seconds=body.get('secs');kills=body.get('kills')
    # The stage timer starts meteor rain. Players can survive it and finish later.
    if type(seconds) not in (int,float) or not math.isfinite(seconds) or seconds<0:
        raise Reject('bad',field='loot.seconds')
    if not isinstance(kills,dict):raise Reject('bad',field='loot.monster')
    elapsed=time.time()-run['started'].timestamp()
    speed=run['request'].get('speed',1)
    if type(speed) is not int or speed not in (1,2,3) or seconds>elapsed*speed+10:raise Reject('clock')
    # Membership (including skill summons) is checked by the original rule
    # registry in nativeTransaction before any loot or account write commits.
    if any(type(n) is not int or n<0 for n in kills.values()):raise Reject('kills')
    if sum(kills.values())>max(100,seconds*100):raise Reject('kills')
    if stage.get('thirdOnly'):
        # Splendide has one scheduled spawn per boss. The seed validates
        # each pickup roll, but it cannot prove that the boss had spawned.
        for boss in stage['bosses']:
            count=kills.get(boss['id'],0)
            if count>1 or count and seconds+10<boss['t']:raise Reject('kills')

async def api(request):
    try:
        origin=request.headers.get('Origin')
        if not accepts_origin(origin,request.host,PUBLIC_ORIGIN):raise Reject('origin',403)
        action=request.match_info['action']
        if action.startswith('training/') and action not in ('training/open','training/close'):raise Reject('missing',404)
        if request.method not in ('GET','POST','PUT'):raise Reject('method',405)
        if action in ('register','login','recover/check','recover'):
            q=limits[request.remote];now=time.monotonic()
            while q and q[0]<now-60:q.popleft()
            if len(q)>=24:raise Reject('rate',429)
            q.append(now)
        b=dict(request.query) if request.method=='GET' else await request.json()
        if not isinstance(b,dict):raise Reject('bad')
        bounded(b)
        value=await asyncio.to_thread(dispatch,request.method,action,b,request.headers.get('x-session',''))
        return web.json_response(value,headers={'Cache-Control':'no-store'})
    except Reject as e:
        return api_error(request,e)
    except (ValueError,TypeError,KeyError,OverflowError):
        return api_error(request,Reject('bad',field='request.format'))
    except Exception as e:
        print(f'api_error stage={request.match_info.get("action")} type={type(e).__name__}',flush=True)
        return web.json_response({'error':'server'},status=500)

def api_error(request,error):
    body=dict(error.body)
    if request.method=='PUT' and request.match_info.get('action')=='save' and error.status in (400,403):
        body.setdefault('field','save.request')
        body['reference']=secrets.token_hex(5)
        print(f"save_rejected status={error.status} error={body['error']} field={body['field']} reference={body['reference']}",flush=True)
    return web.json_response(body,status=error.status)

async def socket(request):
    if not accepts_origin(request.headers.get('Origin'),request.host,PUBLIC_ORIGIN):
        raise web.HTTPForbidden()
    if request.query.get('endless')=='1':return await tower.websocket(request,connect,authenticate,Reject,PUBLIC_ORIGIN)
    ws=web.WebSocketResponse(max_msg_size=1024*1024,heartbeat=30)
    await ws.prepare(request)
    monitor.track(ws)
    uid=None
    try:
        async for msg in ws:
            if msg.type!=WSMsgType.TEXT:continue
            data=json.loads(msg.data);bounded(data)
            if not isinstance(data,dict):raise Reject('bad')
            if uid is None:
                if data.get('t')!='hello' or not isinstance(data.get('token'),str):raise Reject('session')
                def auth():
                    with connect() as con:return authenticate(con,data['token'])
                account=await asyncio.to_thread(auth)
                uid=account['id']
                chars=json.loads(account['doc'].get('characters.v1','[]'))
                char=next((c for c in chars if c['name']==data.get('name')),None)
                if char and not data.get('run') and not data.get('away'):
                    def admission():
                        with rule_transaction():
                            return native(account['doc'],{'op':'partyAdmission','char':char['id']})
                    profile=await asyncio.to_thread(admission)
                    char=char|profile
                if not char or not await plaza.join(uid,ws,data,char):raise Reject('missing')
                monitor.track(ws, 'party' if data.get('run') else 'lobby', uid)
            else:
                await plaza.message(uid,ws,data)
    except (ValueError,TypeError,KeyError,Reject):
        await ws.close(code=1008)
    finally:
        if uid is not None:await plaza.detach(uid,ws)
    return ws

async def index(request):return web.FileResponse(ROOT/'client/index.html',headers={'Cache-Control':'no-cache'})

async def revalidate_client(request,response):
    if request.path in ('/','/index.html','/sw.js','/login-gate.js','/login-gate.css','/mobile.css',
                        '/build/main-B5fPZH1M.js','/build/soul_linker-JI7_ZzFw.js','/build/talents-C3qgea03.js',
                        '/build/coffee-talents.mjs','/build/coffee-skill-library.mjs','/build/coffee-rewards.mjs','/training.css'):
        response.headers['Cache-Control']='no-cache'
    elif request.path.startswith(('/assets/','/build/')):
        # Static game assets: safe to cache for an hour. Filenames are not
        # content-hashed and the ?v= query uses the upstream build id, which
        # does not change on our deploys, so a long max-age would serve stale
        # art after a deploy. Entry bundles stay no-cache above.
        response.headers['Cache-Control']='public, max-age=3600'

def main():
    with connect() as con:
        con.execute((ROOT/'standalone-schema.sql').read_text('utf8'))
        try:installed=environment.install_patches(con,RULES)
        except environment.Invalid as exc:
            print(f'ENVIRONMENT_PATCH_ERROR {exc}',flush=True)
            raise
    gear_affixes.migrate(connect)
    print(f'Environment patches verified: {len(installed)}',flush=True)
    app=web.Application(client_max_size=8*1024*1024)
    app.on_response_prepare.append(revalidate_client)
    config_panel.register(app,connect,RULES,accepts_origin,PUBLIC_ORIGIN)
    app.router.add_route('*','/api/{action:.*}',api)
    app.router.add_get('/ws',socket)
    app.router.add_get('/ws-run',socket)
    app.router.add_get('/',index)
    app.router.add_static('/',ROOT/'client',show_index=False)
    async def operators(_):
        from functools import lru_cache
        @lru_cache(maxsize=1)
        def catalog():return native({}, {'op':'adminCatalog'})
        runner=web.AppRunner(admin.application(connect,RULES,catalog,password_hash),access_log=None)
        await runner.setup()
        try:
            await web.TCPSite(runner,os.environ.get('COFFEE_ADMIN_HOST','127.0.0.1'),int(os.environ.get('COFFEE_ADMIN_PORT','8789'))).start()
            yield
        finally:await runner.cleanup()
    app.cleanup_ctx.append(operators)
    web.run_app(app,host=os.environ.get('COFFEE_HOST','0.0.0.0'),port=int(os.environ.get('COFFEE_PORT',8786)),access_log=None)

if __name__=='__main__':main()
