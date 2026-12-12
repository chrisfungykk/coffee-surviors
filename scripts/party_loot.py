"""PostgreSQL-backed Need/Greed rolls shared by the original game clients."""
import hashlib
import secrets
import time
import uuid

from psycopg.types.json import Jsonb

from scripts import environment


def locked_trip(con, account, key, reject):
    if not isinstance(key, str) or len(key) != 32:
        raise reject('run', 403)
    trip = con.execute('SELECT * FROM localro.arena_trips WHERE id=%s AND %s=ANY(members) FOR UPDATE',
                       (key, account['id'])).fetchone()
    if not trip or not trip['roster'] or trip['stage'] == 'mvp_arena':
        raise reject('run', 403)
    return trip


def save(con, trip):
    con.execute('UPDATE localro.arena_trips SET loot=%s WHERE id=%s', (Jsonb(trip['loot']), trip['id']))


def jewel_limits(key, uid, stage, rewards, easy):
    if stage not in environment.REWARDS['boss.emerald']['stages']:
        return {}
    rule = {**rewards.get('*', {}).get('boss.emerald', {}), **rewards.get(stage, {}).get('boss.emerald', {})}
    seed = int.from_bytes(hashlib.sha256(f'{key}:{uid}'.encode()).digest()[:4], 'big') or 1
    return {'jewelSeed': seed, 'jewelRate': rule.get('easyRate' if easy else 'normalRate')}


def run_jewels(run):
    request = run['request']
    return jewel_limits(request.get('party') or run['id'], run['account'], run['stage'],
                        run.get('reward_rules') or {}, request.get('easy', False))


def roll(con, account, run, body, native, cap, trip=None):
    state = (trip or {}).get('loot') or {}
    roll_settlement = not state.get('settlementRolled') and any(body['kills'].values())
    settings = environment.read(con)['settings']
    snap_row = con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                           (account['id'], 'run-drop-snapshot:' + run['id'])).fetchone()
    snap = snap_row['value'] if snap_row and isinstance(snap_row['value'], dict) else None
    snapshot = con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                           (account['id'], 'run-stage-snapshot:' + run['id'])).fetchone()
    rules = {
        'stageSnapshot': snapshot['value'] if snapshot else {'phase3':settings.get('phase3', {})},
        'cap': cap(run['stage'], run['request']) | run_jewels(run),
        'dropRates': snap['drops'] if snap else settings['drops'],
        'equipmentRates': snap['equipmentRates'] if snap else settings['equipmentRates'],
        'cardRates': snap['cardRates'] if snap else settings['cardRates'],
        'groupPool': trip is not None,
        'rollSettlement': roll_settlement,
    }
    if snap and isinstance(snap.get('seed'), int) and snap['seed'] > 0:
        rules['dropSeed'] = snap['seed']
        if snap.get('economy'):
            rules['dropEconomy'] = snap['economy']
    result = native(account['doc'], body | {'op':'loot'}, run | rules)
    if trip is not None:
        submit(con, trip, account['id'], result['granted'], roll_settlement, result.get('jewelReport'))
    return result


def submit(con, trip, uid, granted, roll_settlement=False, jewel_report=None):
    now = time.time()
    state = trip['loot']
    if state is None:
        state = trip['loot'] = {'reports': [], 'drops': [], 'picks': {}, 'claimed': [],
                                'wait': now + 30, 'until': None, 'result': None}
    if uid in state['reports'] or state['until'] is not None:
        return
    state['reports'].append(uid)
    if jewel_report is not None:
        state.setdefault('jewelReports', {})[str(uid)] = jewel_report
        counts = state.setdefault('jewelBosses', {})
        for mob, encounter in jewel_report['bosses'].items():
            counts[mob] = max(counts.get(mob, 0), encounter['count'])
    if roll_settlement:
        state['settlementRolled'] = True
    for gear in granted['gear']:
        state['drops'].append({'kind': 'gear', 'item': gear, 'ref': gear['itemId'], 'quality': gear['quality']})
    for kind in ('card', 'egg'):
        for ref in granted[kind+'s']:
            state['drops'].append({'kind': kind, 'ref': ref, 'quality': 0})
    advance(trip, now)
    save(con, trip)


def advance(trip, now):
    state = trip['loot']
    if not state or state['result'] is not None:
        return False
    changed = False
    members, drops = trip['members'], state['drops']
    if state['until'] is None and (len(state['reports']) == len(members) or now >= state['wait']):
        state['until'] = min(now, state['wait']) + 45
        changed = True
    if state['until'] is None:
        return changed
    picks = state['picks']
    if now < state['until'] and drops and any(len(picks.get(str(uid), {})) < len(drops) for uid in members):
        return changed
    state['result'] = []
    for index in range(len(drops)):
        rolls = []
        for member_idx, uid in enumerate(members):
            choice = picks.get(str(uid), {}).get(str(index), 'greed' if uid in state['reports'] else 'pass')
            rolls.append([member_idx, choice, 1 + secrets.randbelow(100)])
        eligible = [r for r in rolls if r[1] != 'pass']
        # Randomize ties as well as the roll itself.
        secrets.SystemRandom().shuffle(eligible)
        winner = max(eligible, key=lambda r: (r[1] == 'need', r[2]))[0] if eligible else -1
        state['result'].append({'win': winner, 'r': rolls})
    return True


def view(trip, uid):
    state = trip['loot'] or {}
    picks = state.get('picks', {})
    return {'personalJewels': bool(state.get('jewelBosses')), 'members': [{'idx': i, 'me': mid == uid, 'name': trip['roster'][str(mid)]['name'],
                         'done': mid in state.get('reports', [])} for i, mid in enumerate(trip['members'])],
            'picks': [picks.get(str(mid), {}) for mid in trip['members']],
            'drops': [{k: d[k] for k in ('kind','ref','quality')} | {'need': True} for d in state.get('drops', [])],
            'result': state.get('result'), 'ready': state.get('until') is not None,
            'left': max(0, int(((state.get('until') or state.get('wait') or 0) - time.time()) * 1000)),
            'needsLeft': 2 - list(picks.get(str(uid), {}).values()).count('need')}


def apply_picks(trip, uid, choices, reject):
    state = trip['loot']
    if not isinstance(choices, dict) or not state or state['until'] is None:
        raise reject('bad')
    if state['result'] is not None:
        return
    picks = dict(state['picks'].get(str(uid), {}))
    for index, choice in choices.items():
        if not isinstance(index,str) or not index.isascii() or not index.isdecimal() or len(index)>8 or str(int(index))!=index or int(index)>=len(state['drops']):
            raise reject('bad')
        if choice not in ('need', 'greed', 'pass') or index in picks and picks[index] != choice:
            raise reject('bad')
        picks[index] = choice
    if list(picks.values()).count('need') > 2:
        raise reject('bad')
    state['picks'][str(uid)] = picks


def claim(con, account, trip, native, mail=False):
    uid, state = account['id'], trip['loot']
    granted = {'gear': [], 'cards': [], 'eggs': []}
    idx = trip['members'].index(uid)
    for drop, result in zip(state['drops'], state['result']):
        if result['win'] == idx:
            field = {'gear':'gear','card':'cards','egg':'eggs'}[drop['kind']]
            granted[field].append(drop.get('item',drop['ref']))
    if uid not in state['claimed']:
        operation = {'op':'partyGrant','granted':granted}
        if state.get('jewelBosses'):
            options = trip.get('options') or {}
            easy = bool(options.get('easy'))
            limits = jewel_limits(trip['id'], uid, trip['stage'], options.get('rewardRules', {}), easy)
            personal = state.get('jewelReports', {}).get(str(uid), {})
            bosses = {mob:{'count':count, 'discs':personal.get('bosses', {}).get(mob, {}).get('discs', {})}
                      for mob,count in state['jewelBosses'].items()}
            operation['jewelRoll'] = {'seed':limits['jewelSeed'], 'percent':limits['jewelRate'], 'easy':easy,
                                      'bosses':bosses, 'discovery':personal.get('discovery', 0), 'mail':mail}
        if any(granted.values()) or 'jewelRoll' in operation:
            rolled = native(account['doc'], operation)
            # Persist the finalized item in the receipt too, so a retry or a
            # reconnect returns the same affixes as the player's inventory.
            if 'gear' in rolled:
                granted['gear'] = rolled['gear']
                fixed = {item['uid']:item for item in granted['gear']}
                for drop in state['drops']:
                    if drop['kind']=='gear' and drop['item']['uid'] in fixed:
                        drop['item'] = fixed[drop['item']['uid']]
            jewels = rolled.get('jewels', {})
            if jewels:
                if mail:
                    letter = {'kind':'gift', 'at':int(time.time()*1000), 'read':False, 'claimed':False,
                              'title':{'zh':'吉芬頭目寶石','en':'Geffen boss jewels'},
                              'body':{'zh':'隊伍結算的個人掉落。','en':'Your personal party drops.'}, 'attach':{'jewels':jewels}}
                    con.execute('INSERT INTO localro.gifts(request_id,account,item_id,quantity,letter) VALUES(%s,%s,0,%s,%s)',
                                (uuid.uuid4(),uid,sum(jewels.values()),Jsonb(letter)))
                state.setdefault('jewelReceipts', {})[str(uid)] = {'mail':True} if mail else {'jewels':jewels}
            account = con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',
                                  (Jsonb(rolled['doc']), uid)).fetchone()
        state['claimed'].append(uid)
        save(con, trip)
    return account, granted | state.get('jewelReceipts', {}).get(str(uid), {})


def recover(con, account, native):
    # Login holds the account row before locking trips, in the same order as claims.
    uid = account['id']
    rows = con.execute("""SELECT * FROM localro.arena_trips WHERE members @> ARRAY[%s]::bigint[]
                          AND loot IS NOT NULL AND NOT ((loot->'claimed') @> %s)
                          ORDER BY id FOR UPDATE""", (uid,Jsonb([uid]))).fetchall()
    for trip in rows:
        if advance(trip, time.time()):
            save(con, trip)
        if trip['loot']['result'] is not None:
            account, _ = claim(con, account, trip, native, mail=True)
    return account


def operation(con, account, body, native, validate, cap, reject, reply, stages):
    uid, op = account['id'], body['op']
    if op == 'gloot':
        run = con.execute('SELECT * FROM localro.runs WHERE account=%s AND key=%s FOR UPDATE',
                          (uid,body.get('key'))).fetchone()
        if not run or stages[run['stage']].get('season'):raise reject('run',403)
        trip = locked_trip(con, account, run['request'].get('party'), reject)
        if (run['result'] or {}).get('granted') is not None:raise reject('intent',409)
        if not trip['loot'] or uid not in trip['loot']['reports']:
            validate(run,body)
            roll(con,account,run,body,native,cap,trip)
    else:
        trip = locked_trip(con,account,body.get('gk'),reject)
    if advance(trip,time.time()):
        save(con,trip)
    if op == 'gpick':
        apply_picks(trip,uid,body.get('picks'),reject)
        advance(trip,time.time())
        save(con,trip)
    if op == 'gclaim':
        if not trip['loot'] or trip['loot']['result'] is None:raise reject('pending',409)
        account, granted = claim(con,account,trip,native)
        return reply(account) | {'granted':granted, 'view':view(trip,uid)}
    return {'view':view(trip,uid)}
