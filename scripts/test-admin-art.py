"""Real HTTP operator artwork regression; no database or player data is used."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import unittest

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import admin


def no_database():
    raise AssertionError('Artwork requests must not access the database')


def application():
    return admin.application(no_database, {}, lambda: {}, lambda password: 'unused')


class Artwork(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = TestClient(TestServer(application()))
        await self.client.start_server()

    async def asyncTearDown(self):
        await self.client.close()

    async def test_every_catalog_card_is_a_real_png(self):
        cards = json.loads((ROOT / 'admin/art.json').read_text('utf8'))['cards']
        self.assertEqual(len(cards), 119)
        for card, url in cards.items():
            with self.subTest(card=card, url=url):
                response = await self.client.get(url)
                self.assertEqual(response.status, 200, url)
                self.assertEqual(response.content_type, 'image/png')
                data = await response.read()
                self.assertTrue(data.startswith(b'\x89PNG\r\n\x1a\n'))
                expected = (ROOT / 'client/assets' / url.removeprefix('/art/')).read_bytes()
                self.assertEqual(hashlib.sha256(data).digest(), hashlib.sha256(expected).digest())

    async def test_neighbor_artwork_groups_still_work(self):
        for group in ('items', 'icons', 'stages', 'fxtex'):
            name = next(p.name for p in (ROOT/'client/assets'/group).iterdir() if p.suffix in ('.png', '.jpg'))
            response = await self.client.get('/art/' + group + '/' + name)
            self.assertEqual(response.status, 200, group)
            self.assertTrue(response.content_type.startswith('image/'))

    async def test_unrelated_paths_and_groups_remain_rejected(self):
        for url in ('/art/parts/body_wizard_m.png', '/art/cards/.env',
                    '/art/cards/%2e%2e%2fstandalone.py', '/art/cards/x%5c4001.png',
                    '/art/cards/not-a-real-card.png'):
            response = await self.client.get(url)
            self.assertEqual(response.status, 404, url)


def browser_application():
    app = application()

    async def gallery(request):
        kind = request.match_info['kind']
        if kind not in ('cards', 'gear', 'pets', 'monsters'):
            raise web.HTTPNotFound()
        text = '''<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<title>目錄圖片驗收</title><link rel="stylesheet" href="/assets/admin.css">
<style>body{padding:24px}main{max-width:1400px;margin:auto}.page-heading{margin-bottom:16px}</style>
<main><header class="page-heading"><h1>卡片目錄</h1><img width="54" height="54" src="/art/cards/4001.png"></header><section id="resource-cards"></section></main>
<dialog id="editor"><form id="edit-form"><h2 id="edit-title"></h2><button id="edit-close" type="button">關閉</button><div id="edit-art"></div><div id="edit-body"></div><p id="edit-error"></p><button id="edit-confirm"></button><button id="edit-cancel" type="button">取消</button></form></dialog>
<script>const $=id=>document.getElementById(id);const env={settings:{}};const activePage='cardbook';const pages={cardbook:['遊戲設定','卡片目錄']};</script>
<script src="/assets/catalog.js"></script><script src="/assets/collections.js"></script>
<script>(async()=>{[artBook,collectionBook]=await Promise.all(['/assets/art.json','/assets/item-library.json'].map(async url=>(await fetch(url)).json()));renderResources('cards');window.artReady=true})().catch(error=>{window.artError=error.message;console.error(error)})</script></html>'''
        return web.Response(text=text, content_type='text/html')

    app.router.add_get('/qa/gallery/{kind}', gallery)
    return app


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--serve', action='store_true')
    parser.add_argument('--port', type=int, default=8860)
    args = parser.parse_args()
    if args.serve:
        web.run_app(browser_application(), host='0.0.0.0', port=args.port, access_log=None)
    else:
        unittest.main(argv=[sys.argv[0]], verbosity=2)
