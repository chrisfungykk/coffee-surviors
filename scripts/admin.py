"""Operator console and account setup on the separate administration listener."""
import asyncio
from collections import deque
import hashlib
import hmac
import ipaddress
import os
from pathlib import Path
import re
import secrets
import time

from aiohttp import web
from scripts import environment as env

ASSETS = Path(__file__).resolve().parents[1] / 'admin'
COOKIE = 'coffee10_operator'
SESSION_SECONDS = 12 * 60 * 60
NO_STORE = {'Cache-Control': 'no-store'}


def reply(data, status=200):
    return web.json_response(data, status=status, headers=NO_STORE)


def failure(message, status):
    return reply({'error': message}, status)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def current_user(con, key):
    if not key:
        return None
    row = con.execute('''SELECT a.username FROM localro.operator_sessions s
        JOIN localro.operator_account a ON a.id=s.account
        WHERE s.digest=%s AND s.expires>now()''', (digest(key),)).fetchone()
    return row['username'] if row else None


def new_session(con, username, secure):
    key = secrets.token_urlsafe(32)
    con.execute('DELETE FROM localro.operator_sessions WHERE expires<=now()')
    con.execute('''INSERT INTO localro.operator_sessions(digest,account,expires)
                   VALUES (%s,1,now() + %s * interval '1 second')''', (digest(key), SESSION_SECONDS))
    response = reply({'username': username})
    response.set_cookie(COOKIE, key, path='/api', httponly=True, samesite='Strict',
                        secure=secure, max_age=SESSION_SECONDS)
    return response


def account_access(con, action, body, key, secure, hash_password):
    if action == 'session':
        user = current_user(con, key)
        exists = con.execute('SELECT id FROM localro.operator_account WHERE id=1').fetchone()
        return reply({'setupRequired': exists is None, 'username': user})
    if action == 'logout':
        if key:
            con.execute('DELETE FROM localro.operator_sessions WHERE digest=%s', (digest(key),))
        result = reply({'ok': True})
        result.del_cookie(COOKIE, path='/api')
        return result
    name = body.get('username')
    password = body.get('password')
    if not isinstance(name, str) or not isinstance(password, str):
        return failure('請輸入管理員帳號與密碼。', 400)
    name = name.strip()
    if action == 'setup':
        if not re.fullmatch(r'[\w.-]{3,32}', name) or not 8 <= len(password) <= 128:
            return failure('帳號需為 3 至 32 個字，可用文字、數字、底線、句點或連字號。密碼需為 8 至 128 個字。', 400)
        created = con.execute('''INSERT INTO localro.operator_account(id,username,password_hash)
            VALUES(1,%s,%s) ON CONFLICT(id) DO NOTHING RETURNING username''',
            (name, hash_password(password))).fetchone()
        if not created:
            return failure('管理員已建立，請使用原帳號登入。', 409)
    else:
        if len(name) > 32 or len(password) > 128:
            return failure('帳號或密碼不正確。', 401)
        operator = con.execute('SELECT username,password_hash FROM localro.operator_account WHERE id=1').fetchone()
        if not operator:
            return failure('請先建立管理員。', 409)
        saved = operator['password_hash']
        valid = hmac.compare_digest(saved, hash_password(password, saved.split(':', 1)[0]))
        if not valid or name != operator['username']:
            return failure('帳號或密碼不正確。', 401)
    return new_session(con, name, secure)


def loopback_host(host):
    if host == 'localhost':
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def application(connect, rules, catalog, hash_password):
    from transfer_archive import MAX_BYTES, parse_archive, import_account
    token = os.environ.get('COFFEE_ADMIN_TOKEN', '')
    attempts = deque()
    routes = web.RouteTableDef()

    @routes.get('/console/{page:difficulty|equipment|cards|refine|skills|rewards|broadcast|players|patches}')
    @routes.get('/')
    async def index(request):
        return web.FileResponse(ASSETS/'index.html', headers={
            **NO_STORE, 'X-Frame-Options': 'DENY', 'Content-Security-Policy':
            "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; frame-src 'self'; base-uri 'none'; form-action 'self'"})

    @routes.get('/tree')
    async def tree(request):
        return web.FileResponse(ASSETS/'tree.html',headers={**NO_STORE,'Content-Security-Policy':
            "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'self'; object-src 'none'"})

    @routes.get('/build/{file}')
    async def game_ui(request):
        name=request.match_info['file']
        if name not in {'soul_linker-JI7_ZzFw.js','coffee-talents.mjs','coffee-rewards.mjs','main-hOcO6pzu.css'}:raise web.HTTPNotFound()
        return web.FileResponse(ASSETS.parent/'client/build'/name,headers=NO_STORE)

    @routes.get('/art/{group:items|cards|icons|stages}/{name}')
    async def art(request):
        name=request.match_info['name']
        if not re.fullmatch(r'[a-zA-Z0-9_-]+\.(png|jpg|webp)',name):raise web.HTTPNotFound()
        return web.FileResponse(ASSETS.parent/'client/assets'/request.match_info['group']/name)

    @routes.get('/art/minimap/endless.png')
    async def arena_map(request):
        return web.FileResponse(ASSETS.parent/'client/assets/maps/endless/minimap.png')

    @routes.get('/scene.jpg')
    async def scene(request):
        return web.FileResponse(ASSETS.parent/'client/assets/stages/prontera.jpg')

    @routes.route('*', '/api/{action}')
    async def api(request):
        action = request.match_info['action']
        origin = request.headers.get('Origin')
        if origin and origin != f'{request.scheme}://{request.host}':
            return failure('來源不符。', 403)
        if request.method == 'POST' and request.content_type != 'application/json':
            return failure('需要 JSON 請求。', 415)
        if action in ('session', 'login', 'logout', 'setup'):
            if request.method != ('GET' if action == 'session' else 'POST'):
                return failure('不支援此操作。', 405)
        if action == 'setup':
            if not loopback_host(request.url.host) or any(
                h in request.headers for h in ('Forwarded','X-Forwarded-For','X-Forwarded-Host')):
                return failure('請從主機的 localhost 後台建立第一個管理員帳號。', 403)
        if action in ('setup','login'):
            now = time.monotonic()
            while attempts and attempts[0] <= now - 60:
                attempts.popleft()
            if len(attempts) >= 12:
                return failure('嘗試次數過多，請稍後再試。', 429)
            attempts.append(now)
        supplied = request.headers.get('Authorization', '')
        legacy = len(token) >= 32 and hmac.compare_digest(('Bearer '+token).encode(), supplied.encode())
        key = request.cookies.get(COOKIE)
        try:
            if action in ('import-preview','import-player') and request.method=='POST':
                if not legacy:
                    with connect() as con:
                        if not current_user(con,key):return failure('請登入管理後台。',401)
                if request.content_length is None or request.content_length>256*1024:
                    request=request.clone(client_max_size=MAX_BYTES+65536)
            body = await request.json() if request.method == 'POST' else {}
            if not isinstance(body, dict):
                return failure('需要 JSON 物件。', 400)
            def execute():
                with connect() as con:
                    if action in ('session','login','logout','setup'):
                        return account_access(con, action, body, key, request.secure, hash_password)
                    if not legacy and not current_user(con, key):
                        return failure('請登入管理後台。', 401)
                    if request.method=='GET':
                        if action=='environment':
                            return reply({**env.read(con),**catalog(),'refineDefault':env.REFINE})
                        if action=='players':
                            page=int(request.query.get('page',0))
                            if not 0<=page<=100000:raise env.Invalid('頁碼無效')
                            return reply(env.players(con,request.query.get('q','')[:80],page))
                        if action=='patches':return reply({'folder':'patches/','files':env.patches(con)})
                        if action=='patch':
                            name=request.query.get('filename','')
                            if name not in {p['filename'] for p in env.patches(con) if p['state']!='missing'}:raise web.HTTPNotFound()
                            return reply({'content':(env.PATCHES/name).read_text('utf-8-sig')})
                    if request.method=='POST':
                        if action in ('import-preview','import-player'):
                            archive,summary=parse_archive(body.get('archive'))
                            if action=='import-preview':return reply(summary)
                            return reply(import_account(con,body,archive,summary,hash_password))
                        if action=='environment':
                            if type(body.get('revision')) is not int:raise env.Invalid('請重新載入設定版本')
                            return reply(env.update(con,body.get('changes'),rules,body['revision']))
                        if action=='gifts':return reply(env.gift(con,body,rules))
                        if action=='patches':
                            if not isinstance(body.get('content'),str):raise env.Invalid('缺少補丁內容')
                            return reply({'folder':'patches/','files':env.install_patches(con,rules,(body.get('filename'),body['content'].encode('utf8')))})
                    raise web.HTTPNotFound()
            return await asyncio.to_thread(execute)
        except (ValueError,UnicodeError) as exc:
            return failure(str(exc),400)

    app = web.Application(client_max_size=256*1024)
    app.add_routes(routes)
    app.router.add_static('/assets',ASSETS,show_index=False)
    return app
