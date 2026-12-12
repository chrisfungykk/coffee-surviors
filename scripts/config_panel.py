"""Casual 1234-gated game configuration panel mounted on standalone.py (/config)."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import time

from aiohttp import web
from psycopg.types.json import Jsonb

from scripts import debug_controller, environment, phase3

ROOT = Path(__file__).resolve().parents[1]
CLIENT_DIR = ROOT / 'client'
ADMIN_DIR = ROOT / 'admin'
COOKIE_NAME = 'coffee30_config_gate'
SESSION_TTL = 12 * 3600
RATE_WINDOW = 60
RATE_LIMIT = 12

ALLOWED_CLIENT_ASSETS = {'config-panel.css', 'config-panel.js'}
ALLOWED_ADMIN_ASSETS = {
    'talents.json', 'rewards.json', 'skill-library.json',
    'item-library.json', 'art.json', 'monsters.png', 'ms008.png',
}

_attempts = {}


def _expected_code():
    return os.environ.get('COFFEE_CONFIG_CODE', '1234')


def _client_ip(request):
    return request.remote or 'unknown'


def _rate_limited(ip):
    now = time.time()
    hist = [t for t in _attempts.get(ip, []) if now - t < RATE_WINDOW]
    _attempts[ip] = hist
    if len(hist) >= RATE_LIMIT:
        return True
    hist.append(now)
    return False


def _token_digest(token):
    return hashlib.sha256(token.encode('utf8')).hexdigest()


def _valid_session(con, request):
    token = request.cookies.get(COOKIE_NAME)
    if not token or not isinstance(token, str):
        return False
    digest = _token_digest(token)
    row = con.execute(
        'SELECT 1 FROM localro.config_gate_sessions WHERE digest=%s AND expires > now()',
        (digest,),
    ).fetchone()
    return row is not None


def _require_session(con, request):
    if not _valid_session(con, request):
        raise web.HTTPUnauthorized(
            text=json.dumps({'error': 'locked'}),
            content_type='application/json',
        )


def register(app, connect, rules, accepts_origin, public_origin):
    async def page(_request):
        resp = web.FileResponse(CLIENT_DIR / 'config.html')
        resp.headers['Cache-Control'] = 'no-cache'
        resp.headers['Content-Security-Policy'] = "default-src 'self'; img-src 'self' data:"
        return resp

    async def asset(request):
        name = request.match_info['file']
        if name in ALLOWED_CLIENT_ASSETS:
            path = CLIENT_DIR / name
        elif name in ALLOWED_ADMIN_ASSETS:
            path = ADMIN_DIR / name
        else:
            raise web.HTTPNotFound()
        if not path.is_file():
            raise web.HTTPNotFound()
        return web.FileResponse(path)

    async def session_status(request):
        with connect() as con:
            unlocked = _valid_session(con, request)
        return web.json_response({'unlocked': unlocked})

    async def unlock(request):
        if not accepts_origin(request.headers.get('Origin'), request.host, public_origin):
            return web.json_response({'error': 'origin'}, status=403)
        ip = _client_ip(request)
        if _rate_limited(ip):
            return web.json_response({'error': 'rate_limit'}, status=429)
        try:
            body = await request.json()
        except Exception:
            return web.json_response({'error': 'bad_json'}, status=400)
        code = str(body.get('code', '')) if isinstance(body, dict) else ''
        if not hmac.compare_digest(code, _expected_code()):
            return web.json_response({'error': 'wrong_code'}, status=401)
        token = secrets.token_urlsafe(32)
        digest = _token_digest(token)
        with connect() as con:
            con.execute('DELETE FROM localro.config_gate_sessions WHERE expires <= now()')
            con.execute(
                "INSERT INTO localro.config_gate_sessions(digest, expires, ip) VALUES(%s, now() + (%s || ' seconds')::interval, %s)",
                (digest, SESSION_TTL, ip),
            )
            con.commit()
        resp = web.json_response({'ok': True})
        resp.set_cookie(
            COOKIE_NAME,
            token,
            max_age=SESSION_TTL,
            httponly=True,
            samesite='Strict',
            path='/api/config-panel',
            secure=(request.scheme == 'https'),
        )
        return resp

    async def logout(request):
        token = request.cookies.get(COOKIE_NAME)
        if token:
            with connect() as con:
                con.execute('DELETE FROM localro.config_gate_sessions WHERE digest=%s', (_token_digest(token),))
                con.commit()
        resp = web.json_response({'ok': True})
        resp.del_cookie(COOKIE_NAME, path='/api/config-panel')
        return resp

    async def state(request):
        with connect() as con:
            _require_session(con, request)
            env = environment.read(con)
            audits = con.execute(
                'SELECT id, revision, ip, changed_keys, note, changed_at::text FROM localro.config_audit ORDER BY id DESC LIMIT 30'
            ).fetchall()
        return web.json_response({
            'revision': env['revision'],
            'phase3Defaults': phase3.DEFAULTS,
            'phase3Release': phase3.RELEASE,
            'talentVersions': env['talentVersions'],
            'settings': env['settings'],
            'editableKeys': sorted(environment.EDITABLE),
            'defaults': environment.DEFAULT,
            'refineDefault': environment.REFINE,
            'auditRecent': [dict(r) for r in audits],
        })

    async def update_config(request):
        if not accepts_origin(request.headers.get('Origin'), request.host, public_origin):
            return web.json_response({'error': 'origin'}, status=403)
        try:
            body = await request.json()
        except Exception:
            return web.json_response({'error': 'bad_json'}, status=400)
        if not isinstance(body, dict) or not isinstance(body.get('changes'), dict):
            return web.json_response({'error': 'bad_payload'}, status=400)
        revision = body.get('revision')
        changes = body['changes']
        note = str(body.get('note', ''))[:200]
        ip = _client_ip(request)
        try:
            with connect() as con:
                _require_session(con, request)
                before = environment.read(con, lock=True)
                before_slice = {k: before['settings'].get(k) for k in changes}
                updated = environment.update(con, changes, rules, revision)
                after_slice = {k: updated['settings'].get(k) for k in changes}
                if updated['revision'] != before['revision']:
                    con.execute(
                        'INSERT INTO localro.config_audit(revision, ip, changed_keys, before_slice, after_slice, note) VALUES(%s,%s,%s,%s,%s,%s)',
                        (updated['revision'], ip, Jsonb(sorted(changes.keys())), Jsonb(before_slice), Jsonb(after_slice), note),
                    )
                con.commit()
        except environment.Invalid as exc:
            status = 409 if '重新載入' in str(exc) else 400
            return web.json_response({'error': str(exc)}, status=status)
        return web.json_response({'revision': updated['revision'], 'settings': updated['settings']})

    async def reset_config(request):
        if not accepts_origin(request.headers.get('Origin'), request.host, public_origin):
            return web.json_response({'error': 'origin'}, status=403)
        try:
            body = await request.json()
        except Exception:
            return web.json_response({'error': 'bad_json'}, status=400)
        if not isinstance(body, dict):
            return web.json_response({'error': 'bad_payload'}, status=400)
        keys = body.get('keys', '*')
        revision = body.get('revision')
        if keys == '*':
            target_keys = list(environment.EDITABLE)
        elif isinstance(keys, list) and all(isinstance(k, str) and k in environment.EDITABLE for k in keys):
            target_keys = keys
        else:
            return web.json_response({'error': 'invalid_keys'}, status=400)
        ip = _client_ip(request)
        try:
            with connect() as con:
                _require_session(con, request)
                before = environment.read(con, lock=True)
                changes = {}
                for k in target_keys:
                    default_val = environment.DEFAULT[k]
                    if isinstance(default_val, dict):
                        changes[k] = {sub_k: None for sub_k in before['settings'].get(k, {})}
                    else:
                        changes[k] = default_val
                before_slice = {k: before['settings'].get(k) for k in target_keys}
                updated = environment.update(con, changes, rules, revision)
                after_slice = {k: updated['settings'].get(k) for k in target_keys}
                if updated['revision'] != before['revision']:
                    con.execute(
                        'INSERT INTO localro.config_audit(revision, ip, changed_keys, before_slice, after_slice, note) VALUES(%s,%s,%s,%s,%s,%s)',
                        (updated['revision'], ip, Jsonb(sorted(target_keys)), Jsonb(before_slice), Jsonb(after_slice), 'reset'),
                    )
                con.commit()
        except environment.Invalid as exc:
            status = 409 if '重新載入' in str(exc) else 400
            return web.json_response({'error': str(exc)}, status=status)
        return web.json_response({'revision': updated['revision'], 'settings': updated['settings']})

    app.router.add_get('/config', page)
    app.router.add_get('/config-assets/{file}', asset)
    app.router.add_get('/api/config-panel/session', session_status)
    app.router.add_post('/api/config-panel/unlock', unlock)
    app.router.add_post('/api/config-panel/logout', logout)
    app.router.add_get('/api/config-panel/state', state)
    app.router.add_post('/api/config-panel/update', update_config)
    app.router.add_post('/api/config-panel/reset', reset_config)
    debug_controller.register(app, connect, accepts_origin, _require_session, _client_ip, public_origin)
