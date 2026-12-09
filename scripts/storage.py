"""Kafra Storage (warehouse): account-wide long-term vault for gear and cards.

The account inventory (account.v1.inventory / account.v1.cards) is already
shared by every character on the account. The warehouse is a *separate* vault:
a place to park gear/cards you are keeping but not carrying in the active
inventory, so the active inventory stays clean and has headroom.

Storage lives in its own table (localro.storage) so a deposit/withdraw can be
validated server-side and applied atomically with the account-doc update, the
same way trading's commit_trade locks both accounts FOR UPDATE. Every
mutation bumps the account rev, so a stale client save gets a 409 with the
fresh doc (the client refreshes its save right after a storage transaction).
"""

import json

from psycopg.types.json import Jsonb

DEFAULT_CAPACITY = 200


def capacity(settings):
    """Storage capacity (entries) from economyRules, default 200."""
    econ = (settings or {}).get('economyRules') or {}
    cap = econ.get('storageCapacity')
    if type(cap) is int and 0 <= cap <= 100000:
        return cap
    return DEFAULT_CAPACITY


def _load_account(con, aid, Reject):
    row = con.execute(
        'SELECT doc,rev FROM localro.accounts WHERE id=%s FOR UPDATE', (aid,)
    ).fetchone()
    if not row:
        raise Reject('session', 401)
    return row


def _save_account(con, aid, doc):
    row = con.execute(
        'UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING rev',
        (Jsonb(doc), aid),
    ).fetchone()
    return row['rev']


def list_storage(con, aid):
    rows = con.execute(
        'SELECT uid,kind,item,count,stored_at FROM localro.storage '
        'WHERE account=%s ORDER BY stored_at',
        (aid,),
    ).fetchall()
    return [
        {
            'uid': r['uid'],
            'kind': r['kind'],
            'item': r['item'],
            'count': r['count'],
            'stored_at': r['stored_at'].isoformat() if r['stored_at'] else None,
        }
        for r in rows
    ]


def _used(con, aid):
    row = con.execute(
        'SELECT count(*) AS n FROM localro.storage WHERE account=%s', (aid,)
    ).fetchone()
    return row['n']


def _equipped_uids(doc):
    chars = json.loads(doc.get('characters.v1', '[]'))
    equipped = set()
    for c in chars:
        for uid in (c.get('equipped') or {}).values():
            if uid:
                equipped.add(uid)
    return equipped


def deposit(con, aid, body, RULES, settings, Reject):
    """Move a gear item or a card stack from the account into storage.

    body: {'uid': str} for gear, or {'card': int, 'count': int} for cards.
    """
    cap = capacity(settings)
    row = _load_account(con, aid, Reject)
    doc = dict(row['doc'])
    acc = json.loads(doc.get('account.v1', '{}'))
    if _used(con, aid) >= cap:
        raise Reject('conflict', 409, field='storage.capacity')

    if isinstance(body.get('card'), int):
        card_id = body['card']
        count = body.get('count')
        if type(count) is not int or count < 1:
            raise Reject('bad', field='storage.count')
        cards = acc.get('cards') or {}
        have = int(cards.get(str(card_id), 0))
        if have < count:
            raise Reject('authority', 403, field='storage.card')
        # Decrement the account card count.
        remaining = have - count
        if remaining <= 0:
            cards.pop(str(card_id), None)
        else:
            cards[str(card_id)] = remaining
        acc['cards'] = cards
        uid = 'card:%d' % card_id
        existing = con.execute(
            'SELECT count FROM localro.storage WHERE account=%s AND uid=%s',
            (aid, uid),
        ).fetchone()
        if existing:
            con.execute(
                'UPDATE localro.storage SET count=count+%s,stored_at=now() '
                'WHERE account=%s AND uid=%s',
                (count, aid, uid),
            )
        else:
            con.execute(
                'INSERT INTO localro.storage(account,uid,kind,item,count) '
                'VALUES(%s,%s,%s,%s,%s)',
                (aid, uid, 'card', None, count),
            )
    else:
        uid = body.get('uid')
        if not isinstance(uid, str) or not uid:
            raise Reject('bad', field='storage.uid')
        inventory = acc.get('inventory') or []
        item = next((i for i in inventory if isinstance(i, dict) and i.get('uid') == uid), None)
        if item is None:
            raise Reject('notFound', 404, field='storage.uid')
        if RULES['items'].get(str(item.get('itemId')), {}).get('starter'):
            raise Reject('authority', 403, field='storage.starter')
        if uid in _equipped_uids(doc):
            raise Reject('authority', 403, field='storage.equipped')
        # Remove from the account inventory and store the full item JSON.
        acc['inventory'] = [i for i in inventory if i.get('uid') != uid]
        con.execute(
            'INSERT INTO localro.storage(account,uid,kind,item,count) '
            'VALUES(%s,%s,%s,%s,%s) ON CONFLICT (account,uid) DO NOTHING',
            (aid, uid, 'gear', Jsonb(item), 1),
        )
        stored = con.execute(
            'SELECT 1 FROM localro.storage WHERE account=%s AND uid=%s', (aid, uid)
        ).fetchone()
        if not stored:
            # A row with this uid already exists (duplicate deposit); abort.
            raise Reject('conflict', 409, field='storage.uid')

    doc['account.v1'] = json.dumps(acc, ensure_ascii=False, separators=(',', ':'))
    rev = _save_account(con, aid, doc)
    return {
        'ok': True,
        'rev': rev,
        'doc': doc,
        'capacity': cap,
        'used': _used(con, aid),
        'storage': list_storage(con, aid),
    }


def withdraw(con, aid, body, RULES, settings, Reject):
    """Move a gear item or a card stack from storage back into the account.

    body: {'uid': str} for gear, or {'card': int, 'count': int} for cards.
    """
    cap = capacity(settings)
    row = _load_account(con, aid, Reject)
    doc = dict(row['doc'])
    acc = json.loads(doc.get('account.v1', '{}'))

    if isinstance(body.get('card'), int):
        card_id = body['card']
        count = body.get('count')
        if type(count) is not int or count < 1:
            raise Reject('bad', field='storage.count')
        uid = 'card:%d' % card_id
        stored = con.execute(
            'SELECT count FROM localro.storage WHERE account=%s AND uid=%s FOR UPDATE',
            (aid, uid),
        ).fetchone()
        if not stored or int(stored['count']) < count:
            raise Reject('notFound', 404, field='storage.card')
        remaining = int(stored['count']) - count
        if remaining <= 0:
            con.execute(
                'DELETE FROM localro.storage WHERE account=%s AND uid=%s', (aid, uid)
            )
        else:
            con.execute(
                'UPDATE localro.storage SET count=%s WHERE account=%s AND uid=%s',
                (remaining, aid, uid),
            )
        cards = acc.get('cards') or {}
        cards[str(card_id)] = int(cards.get(str(card_id), 0)) + count
        acc['cards'] = cards
    else:
        uid = body.get('uid')
        if not isinstance(uid, str) or not uid:
            raise Reject('bad', field='storage.uid')
        stored = con.execute(
            'SELECT item FROM localro.storage WHERE account=%s AND uid=%s AND kind=%s FOR UPDATE',
            (aid, uid, 'gear'),
        ).fetchone()
        if not stored or not isinstance(stored['item'], dict):
            raise Reject('notFound', 404, field='storage.uid')
        item = stored['item']
        inventory = acc.get('inventory') or []
        if any(isinstance(i, dict) and i.get('uid') == uid for i in inventory):
            raise Reject('conflict', 409, field='storage.uid')
        con.execute(
            'DELETE FROM localro.storage WHERE account=%s AND uid=%s', (aid, uid)
        )
        inventory.append(item)
        acc['inventory'] = inventory

    doc['account.v1'] = json.dumps(acc, ensure_ascii=False, separators=(',', ':'))
    rev = _save_account(con, aid, doc)
    return {
        'ok': True,
        'rev': rev,
        'doc': doc,
        'capacity': cap,
        'used': _used(con, aid),
        'storage': list_storage(con, aid),
    }
