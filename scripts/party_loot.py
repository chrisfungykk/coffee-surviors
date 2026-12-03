"""PostgreSQL-backed Need/Greed rolls shared by the original game clients."""
import secrets
import time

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


def roll(con, account, run, body, native, cap, trip=None):
    state = (trip or {}).get('loot') or {}
    roll_settlement = not state.get('settlementRolled') and any(body['kills'].values())
    settings = environment.read(con)['settings']
    rules = {'cap': cap(run['stage'], run['request']), 'dropRates': settings['drops'], 'cardRates': settings['cardRates'],
             'groupPool': trip is not None, 'rollSettlement': roll_settlement}
    result = native(account['doc'], body | {'op':'loot'}, run | rules)
    if trip is not None:
        submit(con, trip, account['id'], result['granted'], roll_settlement)
    return result


def submit(con, trip, uid, granted, roll_settlement=False):
    now = time.time()
    state = trip['loot']
    if state is None:
        state = trip['loot'] = {'reports': [], 'drops': [], 'picks': {}, 'claimed': [],
                                'wait': now + 30, 'until': None, 'result': None}
    if uid in state['reports'] or state['until'] is not None:
        return
    state['reports'].append(uid)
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
            choice = picks.get(str(uid), {}).get(str(index), 'pass')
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
    return {'members': [{'idx': i, 'me': mid == uid, 'name': trip['roster'][str(mid)]['name'],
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


def claim(con, account, trip, native):
    uid, state = account['id'], trip['loot']
    granted = {'gear': [], 'cards': [], 'eggs': []}
    idx = trip['members'].index(uid)
    for drop, result in zip(state['drops'], state['result']):
        if result['win'] == idx:
            field = {'gear':'gear','card':'cards','egg':'eggs'}[drop['kind']]
            granted[field].append(drop.get('item',drop['ref']))
    if uid not in state['claimed']:
        if any(granted.values()):
            doc = native(account['doc'], {'op':'partyGrant','granted':granted})['doc']
            account = con.execute('UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING *',
                                  (Jsonb(doc), uid)).fetchone()
        state['claimed'].append(uid)
        save(con, trip)
    return account, granted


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
            account, _ = claim(con, account, trip, native)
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
