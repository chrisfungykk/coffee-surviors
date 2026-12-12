"""Character debug controller mounted under /api/config-panel/debug/*."""
import copy
import json
import os
from pathlib import Path

from aiohttp import web
from psycopg.types.json import Jsonb
from scripts import phase3

ROOT = Path(__file__).resolve().parents[1]
TALENTS_PATH = ROOT / 'admin' / 'talents.json'

STAT_KEYS = ('str', 'agi', 'vit', 'int', 'dex', 'luk')
ALLOWED_CHANGE_KEYS = {'job', 'spec', 'level', 'jobLevel', 'exp', 'jobExp', 'stats', 'clearTalents'}
BOUNDS = {
    'exp': (0, 1_000_000_000),
    'jobExp': (0, 1_000_000_000),
    'stat': (1, 99),
}


class DebugInvalid(ValueError):
    """Raised when debug controller input fails validation."""


class DebugConflict(ValueError):
    """Raised on optimistic concurrency (rev) mismatch."""


class DebugNotFound(ValueError):
    """Raised when target account or character does not exist."""


def is_enabled():
    val = os.environ.get('COFFEE_DEBUG_CONTROLLER', '1').strip().lower()
    return val not in ('0', 'false', 'off', 'no')


def load_job_catalog():
    data = json.loads(TALENTS_PATH.read_text('utf8'))
    specs_by_job = {}
    for node_key in data.get('nodes', {}):
        parts = node_key.split('.', 2)
        if len(parts) >= 2 and parts[1].isdigit():
            specs_by_job.setdefault(parts[0], set()).add(int(parts[1]))
    jobs = []
    for j in data.get('jobs', []):
        jid = j.get('id')
        if not isinstance(jid, str):
            continue
        base_cap, job_cap = phase3.level_caps(jid)
        jobs.append({
            'id': jid,
            'name': j.get('name', jid),
            'rank': j['rank'],
            'baseLevelCap': base_cap,
            'jobLevelCap': job_cap,
            'specs': sorted(specs_by_job.get(jid, {0, 1, 2})),
        })
    return jobs


_JOB_CATALOG = load_job_catalog()
_VALID_JOBS = {j['id'] for j in _JOB_CATALOG}
BOUNDS['level'] = (1, max(j['baseLevelCap'] for j in _JOB_CATALOG))
BOUNDS['jobLevel'] = (1, max(j['jobLevelCap'] for j in _JOB_CATALOG))


def _effective_job(character):
    return character.get('promotion') or character.get('job')


def _check_int(value, lo, hi, field_name):
    if type(value) is not int or not (lo <= value <= hi):
        raise DebugInvalid(f'{field_name} 必須為 {lo} 至 {hi} 的整數')
    return value


def validate_changes(changes, character=None):
    if not isinstance(changes, dict) or not changes:
        raise DebugInvalid('changes 必須為非空物件')
    unknown = set(changes.keys()) - ALLOWED_CHANGE_KEYS
    if unknown:
        raise DebugInvalid(f'不支援的欄位：{", ".join(sorted(unknown))}')

    out = {}
    current = _effective_job(character) if character is not None else None
    job = changes.get('job', current)
    bounds = BOUNDS.copy()
    if character is not None or 'job' in changes:
        if not isinstance(job, str) or job not in _VALID_JOBS:
            raise DebugInvalid('無效的職業 ID')
        if character is not None and job != current and (
            job in phase3.THIRD_JOBS or current in phase3.THIRD_JOBS or 'localThirdJob' in character
        ):
            raise DebugInvalid('三轉職業只能透過轉職導師變更')
        base_cap, job_cap = phase3.level_caps(job)
        bounds['level'] = (99 if job in phase3.THIRD_JOBS else 1, base_cap)
        bounds['jobLevel'] = (1, job_cap)
    if 'job' in changes:
        out['job'] = job

    if 'spec' in changes:
        spec = changes['spec']
        if spec is None:
            out['spec'] = None
        elif type(spec) is int and spec in (0, 1, 2):
            out['spec'] = spec
        else:
            raise DebugInvalid('spec 必須為 null 或 0、1、2')

    for field in ('level', 'jobLevel', 'exp', 'jobExp'):
        lo, hi = bounds[field]
        if field in changes:
            out[field] = _check_int(changes[field], lo, hi, field)
        elif character is not None and field in ('level', 'jobLevel'):
            # A job-only change must not carry over levels above its new cap.
            _check_int(character.get(field, 1), lo, hi, field)

    if 'stats' in changes:
        stats = changes['stats']
        if not isinstance(stats, dict) or not stats:
            raise DebugInvalid('stats 必須為非空物件')
        bad_stats = set(stats.keys()) - set(STAT_KEYS)
        if bad_stats:
            raise DebugInvalid(f'未知的能力值欄位：{", ".join(sorted(bad_stats))}')
        lo, hi = BOUNDS['stat']
        out['stats'] = {k: _check_int(v, lo, hi, f'stats.{k}') for k, v in stats.items()}

    if 'clearTalents' in changes:
        if type(changes['clearTalents']) is not bool:
            raise DebugInvalid('clearTalents 必須為布林值')
        out['clearTalents'] = changes['clearTalents']

    return out


def _char_snapshot(c):
    stats = c.get('stats') if isinstance(c.get('stats'), dict) else {}
    talents = c.get('talents') if isinstance(c.get('talents'), dict) else {}
    return {
        'job': _effective_job(c),
        'spec': c.get('spec'),
        'level': c.get('level'),
        'jobLevel': c.get('jobLevel'),
        'exp': c.get('exp', 0),
        'jobExp': c.get('jobExp', 0),
        'stats': {k: stats.get(k, 1) for k in STAT_KEYS},
        'talentsCount': len(talents),
    }


def _safe_character_view(c):
    stats = c.get('stats') if isinstance(c.get('stats'), dict) else {}
    talents = c.get('talents') if isinstance(c.get('talents'), dict) else {}
    return {
        'id': c.get('id'),
        'name': c.get('name', ''),
        'slot': c.get('slot'),
        'job': _effective_job(c),
        'spec': c.get('spec'),
        'level': c.get('level', 1),
        'jobLevel': c.get('jobLevel', 1),
        'exp': c.get('exp', 0),
        'jobExp': c.get('jobExp', 0),
        'stats': {k: stats.get(k, 1) for k in STAT_KEYS},
        'talentsCount': len(talents),
    }


def apply_character_changes(character, validated):
    before = _char_snapshot(character)
    old_job = _effective_job(character)
    old_spec = character.get('spec')

    if 'job' in validated and validated['job'] != old_job:
        character['job'] = validated['job']
        character.pop('promotion', None)
    if 'spec' in validated:
        if validated['spec'] is None:
            character.pop('spec', None)
        else:
            character['spec'] = validated['spec']
    for field in ('level', 'jobLevel', 'exp', 'jobExp'):
        if field in validated:
            character[field] = validated[field]
    if 'stats' in validated:
        cur_stats = character.get('stats') if isinstance(character.get('stats'), dict) else {}
        cur_stats = copy.deepcopy(cur_stats)
        for k in STAT_KEYS:
            cur_stats.setdefault(k, 1)
        cur_stats.update(validated['stats'])
        character['stats'] = cur_stats

    job_or_spec_changed = (_effective_job(character) != old_job) or (character.get('spec') != old_spec)
    should_clear = validated.get('clearTalents')
    if should_clear is True or (job_or_spec_changed and should_clear is not False):
        character['talents'] = {}

    after = _char_snapshot(character)
    return before, after


def search_accounts(con, query='', page=0):
    if type(page) is not int or not (0 <= page <= 10000):
        raise DebugInvalid('頁碼無效')
    q = (query or '').strip()[:80]
    recent = "s.expires>now() AND s.last_seen>now()-interval '90 seconds'"
    rows = con.execute(
        f"""SELECT a.id, a.name, a.rev, a.doc->>'characters.v1' AS characters,
                   EXISTS(SELECT 1 FROM localro.sessions s WHERE s.account=a.id AND {recent}) AS online
            FROM localro.accounts a
            WHERE (%s = '' OR strpos(lower(a.name), lower(%s)) > 0
                   OR strpos(lower(COALESCE(a.doc->>'characters.v1', '')), lower(%s)) > 0)
            ORDER BY online DESC, a.id DESC
            LIMIT 26 OFFSET %s""",
        (q, q, q, page * 25),
    ).fetchall()
    out = []
    for r in rows[:25]:
        raw = r.get('characters')
        try:
            chars = json.loads(raw) if raw else []
        except (TypeError, ValueError):
            chars = []
        summaries = []
        if isinstance(chars, list):
            for c in chars:
                if isinstance(c, dict) and isinstance(c.get('id'), str):
                    summaries.append({
                        'id': c['id'],
                        'name': c.get('name', ''),
                        'job': _effective_job(c),
                        'spec': c.get('spec'),
                        'level': c.get('level', 1),
                        'jobLevel': c.get('jobLevel', 1),
                    })
        out.append({
            'id': r['id'],
            'name': r['name'],
            'rev': r['rev'],
            'online': bool(r['online']),
            'characters': summaries,
        })
    return {'rows': out, 'more': len(rows) > 25}


def get_account_detail(con, account_id):
    if type(account_id) is not int or account_id <= 0:
        raise DebugInvalid('無效的帳號 ID')
    row = con.execute(
        "SELECT id, name, rev, doc->>'characters.v1' AS characters FROM localro.accounts WHERE id=%s",
        (account_id,),
    ).fetchone()
    if not row:
        raise DebugNotFound('找不到帳號')
    try:
        chars = json.loads(row['characters']) if row['characters'] else []
    except (TypeError, ValueError):
        chars = []
    safe_chars = [_safe_character_view(c) for c in chars if isinstance(c, dict) and isinstance(c.get('id'), str)]
    return {'id': row['id'], 'name': row['name'], 'rev': row['rev'], 'characters': safe_chars}


def update_character(con, account_id, expected_rev, character_id, changes, ip, note=''):
    if type(account_id) is not int or account_id <= 0:
        raise DebugInvalid('無效的帳號 ID')
    if type(expected_rev) is not int or expected_rev < 0:
        raise DebugInvalid('無效的版本號 (rev)')
    if not isinstance(character_id, str) or not character_id:
        raise DebugInvalid('無效的角色 ID')
    clean_note = str(note or '')[:200]

    row = con.execute(
        'SELECT id, name, doc, rev FROM localro.accounts WHERE id=%s FOR UPDATE',
        (account_id,),
    ).fetchone()
    if not row:
        raise DebugNotFound('找不到帳號')
    if row['rev'] != expected_rev:
        raise DebugConflict('帳號資料已變更，請重新載入後再試')

    doc = copy.deepcopy(row['doc']) if isinstance(row['doc'], dict) else {}
    try:
        chars = json.loads(doc.get('characters.v1', '[]'))
    except (TypeError, ValueError):
        chars = []
    if not isinstance(chars, list):
        raise DebugInvalid('角色資料格式異常')

    target = next((c for c in chars if isinstance(c, dict) and c.get('id') == character_id), None)
    if target is None:
        raise DebugNotFound('找不到指定角色')

    validated = validate_changes(changes, target)
    before_state, after_state = apply_character_changes(target, validated)
    doc['characters.v1'] = json.dumps(chars, ensure_ascii=False)
    updated = con.execute(
        'UPDATE localro.accounts SET doc=%s, rev=rev+1 WHERE id=%s RETURNING rev',
        (Jsonb(doc), account_id),
    ).fetchone()
    con.execute(
        """INSERT INTO localro.debug_audit(account_id, character_id, ip, before_state, after_state, note)
           VALUES(%s, %s, %s, %s, %s, %s)""",
        (account_id, character_id, ip, Jsonb(before_state), Jsonb(after_state), clean_note),
    )
    return {
        'ok': True,
        'accountId': account_id,
        'rev': updated['rev'],
        'character': _safe_character_view(target),
        'before': before_state,
        'after': after_state,
    }


def recent_audit(con, limit=30):
    rows = con.execute(
        """SELECT d.id, d.account_id, a.name AS account_name, d.character_id, d.ip,
                  d.before_state, d.after_state, d.note, d.changed_at::text AS changed_at
           FROM localro.debug_audit d
           LEFT JOIN localro.accounts a ON a.id = d.account_id
           ORDER BY d.id DESC LIMIT %s""",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


def register(app, connect, accepts_origin, require_session, client_ip, public_origin):
    def _ensure_enabled():
        if not is_enabled():
            raise web.HTTPForbidden(
                text=json.dumps({'error': 'debug_disabled'}),
                content_type='application/json',
            )

    async def meta(request):
        with connect() as con:
            require_session(con, request)
        return web.json_response({
            'enabled': is_enabled(),
            'jobs': _JOB_CATALOG,
            'statKeys': list(STAT_KEYS),
            'bounds': BOUNDS,
        })

    async def accounts(request):
        _ensure_enabled()
        try:
            page = int(request.query.get('page', '0'))
        except ValueError:
            return web.json_response({'error': '頁碼無效'}, status=400)
        q = request.query.get('q', '')
        try:
            with connect() as con:
                require_session(con, request)
                data = search_accounts(con, q, page)
        except DebugInvalid as exc:
            return web.json_response({'error': str(exc)}, status=400)
        return web.json_response(data)

    async def account_detail(request):
        _ensure_enabled()
        try:
            aid = int(request.match_info['id'])
        except ValueError:
            return web.json_response({'error': '無效的帳號 ID'}, status=400)
        try:
            with connect() as con:
                require_session(con, request)
                data = get_account_detail(con, aid)
        except DebugInvalid as exc:
            return web.json_response({'error': str(exc)}, status=400)
        except DebugNotFound as exc:
            return web.json_response({'error': str(exc)}, status=404)
        return web.json_response(data)

    async def mutate_character(request):
        _ensure_enabled()
        if not accepts_origin(request.headers.get('Origin'), request.host, public_origin):
            return web.json_response({'error': 'origin'}, status=403)
        try:
            body = await request.json()
        except Exception:
            return web.json_response({'error': 'bad_json'}, status=400)
        if not isinstance(body, dict):
            return web.json_response({'error': 'bad_payload'}, status=400)
        ip = client_ip(request)
        try:
            with connect() as con:
                require_session(con, request)
                res = update_character(
                    con,
                    body.get('accountId'),
                    body.get('rev'),
                    body.get('characterId'),
                    body.get('changes'),
                    ip,
                    body.get('note', ''),
                )
                con.commit()
        except DebugInvalid as exc:
            return web.json_response({'error': str(exc)}, status=400)
        except DebugNotFound as exc:
            return web.json_response({'error': str(exc)}, status=404)
        except DebugConflict as exc:
            return web.json_response({'error': str(exc)}, status=409)
        return web.json_response(res)

    async def audit(request):
        _ensure_enabled()
        with connect() as con:
            require_session(con, request)
            rows = recent_audit(con)
        return web.json_response({'rows': rows})

    app.router.add_get('/api/config-panel/debug/meta', meta)
    app.router.add_get('/api/config-panel/debug/accounts', accounts)
    app.router.add_get('/api/config-panel/debug/account/{id}', account_detail)
    app.router.add_post('/api/config-panel/debug/character', mutate_character)
    app.router.add_get('/api/config-panel/debug/audit', audit)
