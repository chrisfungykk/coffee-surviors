"""Third-job preview and advancement for an authenticated, row-locked account."""

import json
import time

from psycopg.types.json import Jsonb

from scripts import phase3


def _pending(con, account, cid):
    # A checkpoint can survive a loot receipt. Both must be settled before
    # the saved build changes. Never treat another character's run as ours.
    checkpoint = account['doc'].get('run.v1.' + cid)
    if checkpoint:
        snapshot = json.loads(checkpoint)
        if isinstance(snapshot, dict) and snapshot.get('v') == 1:
            return {'kind': 'checkpoint', 'stage': snapshot.get('stage')}
    params = (account['id'], cid)
    run = con.execute(
        'SELECT id,stage FROM localro.runs WHERE account=%s AND character_id=%s '
        'AND result IS NULL ORDER BY started DESC, id LIMIT 1', params
    ).fetchone()
    if run:
        return {'kind': 'expedition', 'run': run['id'], 'stage': run['stage']}
    # Tower "pending" receipts already applied their save. A NULL status
    # identifies an active floor that still depends on the entry snapshot.
    floor = con.execute(
        'SELECT id FROM localro.tower_runs WHERE account=%s AND character_id=%s '
        'AND status IS NULL', params
    ).fetchone()
    if floor:
        return {'kind': 'tower', 'run': floor['id'], 'stage': 'endless'}
    return None


def _preview(con, account, char, settings):
    source = char.get('job')
    base = char.get('level', 1)
    job_level = char.get('jobLevel', 1)
    paths = [p for p in phase3.THIRD_JOBS.values() if p['source'] == source]
    gender = (char.get('look') or {}).get('gender', 'm')
    matching = [p for p in paths if 'gender' not in p or p['gender'] == gender]
    wave = paths[0]['wave'] if paths else None
    enabled_jobs = settings.get('jobs') or {}
    targets = [p['id'] for p in matching if enabled_jobs.get(p['id']) is not False]
    reason = pending = None
    if source in phase3.THIRD_JOBS or 'localThirdJob' in char:
        reason = 'already'
    elif not phase3.enabled(settings, 'thirdJob'):
        reason = 'disabled'
    elif not phase3.enabled(settings, 'mentor'):
        reason = 'mentorDisabled'
    elif source == 'high_novice':
        reason = 'highNovice'
    elif source in ('taekwon', 'star_gladiator', 'soul_linker'):
        reason = 'taekwon'
    elif not paths or char.get('promotion'):
        reason = 'source'
    elif not phase3.enabled(settings, wave):
        reason = 'waveDisabled'
    elif not matching:
        reason = 'gender'
    elif not targets or enabled_jobs.get(source) is False:
        reason = 'jobDisabled'
    elif base != 99:
        reason = 'level'
    elif job_level != 70:
        reason = 'jobLevel'
    else:
        pending = _pending(con, account, char['id'])
        if pending:
            reason = 'pendingRun'
    return {'ok': True, 'rev': account['rev'], 'eligible': reason is None,
            'source': source, 'base': base, 'jobLevel': job_level, 'wave': wave,
            'reason': reason, 'targets': targets if reason is None else [],
            **({'pending': pending} if pending else {})}


def handle(con, account, body, settings, Reject, *, choose):
    """Both routes use the same eligibility check under authenticate's FOR UPDATE.

    A preview never writes. A choose rechecks the live account and configuration,
    then writes the backup and the new revision in the caller's transaction.
    """
    cid = body.get('char')
    if not isinstance(cid, str) or not cid:
        raise Reject('bad', field='thirdjob.char')
    doc = dict(account['doc'])
    chars = json.loads(doc.get('characters.v1', '[]'))
    char = next((c for c in chars if c['id'] == cid), None)
    if char is None:
        raise Reject('missing', 404, field='thirdjob.char')

    if choose:
        if type(body.get('rev')) is not int or body['rev'] < 0:
            raise Reject('bad', field='thirdjob.rev')
        if body['rev'] != account['rev']:
            raise Reject('conflict', 409, field='thirdjob.rev', rev=account['rev'])
        if not isinstance(body.get('job'), str) or body['job'] not in phase3.THIRD_JOBS:
            raise Reject('bad', field='thirdjob.job')
    preview = _preview(con, account, char, settings)
    if not choose:
        return preview
    reason = preview['reason']
    if reason in ('already', 'pendingRun'):
        raise Reject('conflict', 409, field='thirdjob.' + reason, rev=account['rev'])
    if reason:
        raise Reject('authority', 403, field='thirdjob.' + reason)
    job = body['job']
    if job not in preview['targets']:
        raise Reject('authority', 403, field='thirdjob.job')

    backup = con.execute(
        'INSERT INTO localro.migrations(account,version,before_doc) VALUES(%s,%s,%s) '
        'ON CONFLICT DO NOTHING RETURNING version',
        (account['id'], 'thirdjob:v1:' + cid, Jsonb(doc)),
    ).fetchone()
    if not backup:
        raise Reject('conflict', 409, field='thirdjob.already', rev=account['rev'])

    char['localThirdJob'] = {
        'version': 1, 'source': char['job'], 'job': job, 'baseLevel': char['level'],
        'baseJobLevel': char['jobLevel'], 'at': int(time.time() * 1000),
    }
    char.update(job=job, jobLevel=1, jobExp=0)
    doc['characters.v1'] = json.dumps(chars, ensure_ascii=False, separators=(',', ':'))
    row = con.execute(
        'UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s AND rev=%s RETURNING rev',
        (Jsonb(doc), account['id'], account['rev']),
    ).fetchone()
    if not row:
        raise Reject('conflict', 409, field='thirdjob.rev')
    return {'ok': True, 'rev': row['rev'], 'doc': doc}
