"""Account-scoped reward for the Ms008 challenge in build 7e733d390."""
import json
import time

from psycopg.types.json import Jsonb

STAGE = 'mvp_arena'
PRIZE_CARD = 94147
MAIL_ID = 1
MAIL_KEY = 'ms008-prize-v1'


def award(con, account, run, kills, stage, reject):
    if run is None or run['stage'] != STAGE:
        raise reject('run', 403)
    elapsed = time.time() - run['started'].timestamp()
    if not isinstance(kills, dict) or any(type(n) is not int or n < 0 for n in kills.values()):
        raise reject('kills')
    if elapsed < max(b['t'] for b in stage['bosses']) or sum(kills.values()) > max(100, elapsed * 100):
        raise reject('clock')
    if any(kills.get(b['id'], 0) < 1 for b in stage['bosses']):
        raise reject('kills')
    trip = run['request'].get('party')
    if trip:
        con.execute('UPDATE localro.arena_trips SET won=true WHERE id=%s AND %s=ANY(members)',(trip,account['id']))
    return {'got': int(make_letter(con, account['id']))}


def make_letter(con, account_id):
    letter = {
        'id': MAIL_ID, 'kind': 'gift', 'at': int(time.time() * 1000),
        'read': False, 'claimed': False,
        'title': {'es': 'Desafío de Ms008', 'en': "Ms008's Challenge", 'zh': 'Ms008 的挑戰'},
        'body': {'es': 'Has vencido a todos los jefes.', 'en': 'You defeated every boss.', 'zh': '你擊敗了所有頭目。請領取巴風特卡片［獎品］。'},
        'attach': {'cards': {str(PRIZE_CARD): 1}, 'bound': True},
    }
    sent = con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING RETURNING key',
                       (account_id, MAIL_KEY, Jsonb(letter))).fetchone()
    return sent is not None


def mailbox(con, account, action, body, reject):
    row = con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',
                      (account['id'], MAIL_KEY)).fetchone()
    if not row and con.execute("""SELECT 1 FROM localro.runs r
            JOIN localro.arena_trips t ON t.id=r.request->>'party'
            WHERE r.account=%s AND r.stage=%s AND r.account=ANY(t.members) AND t.won LIMIT 1""",
            (account['id'],STAGE)).fetchone():
        make_letter(con,account['id'])
        row=con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s',(account['id'],MAIL_KEY)).fetchone()
    letter = row['value'] if row else None
    visible = letter and not letter.get('deleted')
    if action in ('claim', 'mail/delete'):
        if not visible or type(body.get('id')) is not int or body['id'] != MAIL_ID:
            raise reject('missing', 404)
    if action == 'claim':
        if letter['claimed']:
            raise reject('missing', 409)
        doc = dict(account['doc'])
        bag = json.loads(doc.get('account.v1', '{}'))
        cards = bag.setdefault('cards', {})
        cards[str(PRIZE_CARD)] = cards.get(str(PRIZE_CARD), 0) + 1
        doc['account.v1'] = json.dumps(bag, separators=(',', ':'), ensure_ascii=False)
        letter.update(claimed=True, read=True)
    elif action == 'mail/delete':
        if not letter['claimed']:
            raise reject('pending', 409)
        letter['deleted'] = True
    elif action == 'mail/read' and visible:
        letter['read'] = True
    if visible and action != 'mail':
        con.execute('UPDATE localro.services SET value=%s WHERE account=%s AND key=%s',
                    (Jsonb(letter), account['id'], MAIL_KEY))
    if action == 'claim':
        return {'doc': doc}
    letters = [letter] if visible and not letter.get('deleted') else []
    return {'mail': letters, 'unread': sum(not x['read'] for x in letters), 'pending': sum(not x['claimed'] for x in letters)}
