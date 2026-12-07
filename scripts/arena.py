"""Account-scoped reward for the Ms008 challenge in build 7e733d390."""
import json
import time

from psycopg.types.json import Jsonb

STAGE = 'mvp_arena'
PRIZE_CARD = 94147
MAIL_ID = 1
MAIL_KEY = 'ms008-prize-v1'
WEEKLY_MAIL_BASE_ID = 200000
WEEKLY_KAFRA = 500
WEEKLY_DUST = 30


def weekly_key():
    return 'ms008-weekly:' + time.strftime('%G-%V', time.gmtime())


def weekly_mail_id(key):
    # Deterministic positive int ID per ISO week
    year, week = key.split(':')[1].split('-')
    return WEEKLY_MAIL_BASE_ID + int(year) * 100 + int(week)


def make_weekly_letter(con, account_id):
    key = weekly_key()
    mid = weekly_mail_id(key)
    letter = {
        'id': mid, 'kind': 'gift', 'at': int(time.time() * 1000),
        'read': False, 'claimed': False,
        'title': {'es': 'Recompensa semanal de Ms008', 'en': "Ms008's Weekly Bounty", 'zh': 'Ms008 每週頭目賞金'},
        'body': {'es': 'Recompensa semanal por superar la Arena MVP.', 'en': 'Weekly reward for clearing the MVP Arena.', 'zh': '本週通關 Ms008 頭目競技場！請領取 500 卡普拉點數與 30 寶石粉塵。'},
        'attach': {'kafra': WEEKLY_KAFRA, 'jewelDust': WEEKLY_DUST, 'bound': True},
    }
    sent = con.execute('INSERT INTO localro.services(account,key,value) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING RETURNING key',
                       (account_id, key, Jsonb(letter))).fetchone()
    return sent is not None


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
    got_prize = make_letter(con, account['id'])
    got_weekly = make_weekly_letter(con, account['id'])
    return {'got': int(got_prize or got_weekly)}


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
    rows = con.execute("SELECT key, value FROM localro.services WHERE account=%s AND (key=%s OR key LIKE 'ms008-weekly:%%')",
                       (account['id'], MAIL_KEY)).fetchall()
    by_key = {r['key']: r['value'] for r in rows}
    if MAIL_KEY not in by_key and con.execute("""SELECT 1 FROM localro.runs r
            JOIN localro.arena_trips t ON t.id=r.request->>'party'
            WHERE r.account=%s AND r.stage=%s AND r.account=ANY(t.members) AND t.won LIMIT 1""",
            (account['id'], STAGE)).fetchone():
        make_letter(con, account['id'])
        row = con.execute('SELECT value FROM localro.services WHERE account=%s AND key=%s', (account['id'], MAIL_KEY)).fetchone()
        if row:
            by_key[MAIL_KEY] = row['value']
    visible_items = [(k, v) for k, v in by_key.items() if v and not v.get('deleted')]
    target_key, target_letter = None, None
    if action in ('claim', 'mail/delete', 'mail/read'):
        req_id = body.get('id')
        for k, v in visible_items:
            if v.get('id') == req_id:
                target_key, target_letter = k, v
                break
        if action in ('claim', 'mail/delete') and not target_letter:
            raise reject('missing', 404)
    if action == 'claim':
        if target_letter['claimed']:
            raise reject('missing', 409)
        doc = dict(account['doc'])
        bag = json.loads(doc.get('account.v1', '{}'))
        attach = target_letter.get('attach') or {}
        if attach.get('cards'):
            cards = bag.setdefault('cards', {})
            for cid, qty in attach['cards'].items():
                cards[str(cid)] = cards.get(str(cid), 0) + int(qty)
        if attach.get('kafra'):
            bag['kafra'] = int(bag.get('kafra') or 0) + int(attach['kafra'])
        if attach.get('jewelDust'):
            bag['jewelDust'] = int(bag.get('jewelDust') or 0) + int(attach['jewelDust'])
        doc['account.v1'] = json.dumps(bag, separators=(',', ':'), ensure_ascii=False)
        target_letter.update(claimed=True, read=True)
    elif action == 'mail/delete':
        if not target_letter['claimed']:
            raise reject('pending', 409)
        target_letter['deleted'] = True
    elif action == 'mail/read' and target_letter:
        target_letter['read'] = True
    if target_key and target_letter and action != 'mail':
        con.execute('UPDATE localro.services SET value=%s WHERE account=%s AND key=%s',
                    (Jsonb(target_letter), account['id'], target_key))
    if action == 'claim':
        return {'doc': doc}
    letters = [v for _, v in visible_items if not v.get('deleted')]
    return {'mail': letters, 'unread': sum(not x['read'] for x in letters), 'pending': sum(not x['claimed'] for x in letters)}
