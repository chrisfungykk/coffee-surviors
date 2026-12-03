"""Operator HTTP listener, published only on the host loopback interface."""
import asyncio
import hmac
import os
from pathlib import Path
from aiohttp import web
from scripts import environment as env

ASSETS=Path(__file__).resolve().parents[1]/'admin'

def application(connect,rules,catalog):
    token=os.environ.get('COFFEE_ADMIN_TOKEN','')
    routes=web.RouteTableDef()

    @routes.get('/')
    async def index(request):
        return web.FileResponse(ASSETS/'index.html',headers={'Cache-Control':'no-store','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'"})

    @routes.route('*','/api/{action}')
    async def api(request):
        expected='Bearer '+token
        supplied=request.headers.get('Authorization','')
        if len(token)<32:
            return web.json_response({'error':'後台尚未載入管理金鑰，請從 1.0 專案重新執行 Start-Coffee。'},status=503)
        if not hmac.compare_digest(expected.encode(),supplied.encode()):
            return web.json_response({'error':'管理金鑰與目前執行的後台不符。請使用啟動此服務的專案 .env 中的 COFFEE_ADMIN_TOKEN。'},status=401)
        origin=request.headers.get('Origin')
        if origin and origin!=f'{request.scheme}://{request.host}':
            raise web.HTTPForbidden()
        action=request.match_info['action']
        try:
            body=await request.json() if request.method=='POST' else {}
            if not isinstance(body,dict): raise env.Invalid('需要 JSON 物件')
            def execute():
                with connect() as con:
                    if request.method=='GET':
                        if action=='environment':
                            return {**env.read(con),**catalog(),'refineDefault':env.REFINE}
                        if action=='players':
                            page=int(request.query.get('page',0))
                            if not 0<=page<=100000:raise env.Invalid('頁碼無效')
                            return env.players(con,request.query.get('q','')[:80],page)
                        if action=='patches':return {'folder':'patches/','files':env.patches(con)}
                        if action=='patch':
                            name=request.query.get('filename','')
                            if name not in {p['filename'] for p in env.patches(con) if p['state']!='missing'}:raise web.HTTPNotFound()
                            return {'content':(env.PATCHES/name).read_text('utf-8-sig')}
                    if request.method=='POST':
                        if action=='environment':
                            if type(body.get('revision')) is not int:raise env.Invalid('請重新載入設定版本')
                            return env.update(con,body.get('changes'),rules,body['revision'])
                        if action=='gifts':return env.gift(con,body,rules)
                        if action=='patches':
                            if not isinstance(body.get('content'),str):raise env.Invalid('缺少補丁內容')
                            return {'folder':'patches/','files':env.install_patches(con,rules,(body.get('filename'),body['content'].encode('utf8')))}
                    raise web.HTTPNotFound()
            return web.json_response(await asyncio.to_thread(execute),headers={'Cache-Control':'no-store'})
        except (ValueError,UnicodeError) as exc:
            return web.json_response({'error':str(exc)},status=400)
    app=web.Application(client_max_size=256*1024)
    app.add_routes(routes)
    app.router.add_static('/assets',ASSETS,show_index=False)
    return app
