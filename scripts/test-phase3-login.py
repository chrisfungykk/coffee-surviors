"""Mobile login, recovery and lost registration replies using a local static
client and mocked API. No external service or real credentials are used.
"""
import asyncio
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from threading import Thread

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
QA = ROOT / 'var/phase3-login'


class Client(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except ConnectionError:
            # Closing a mobile tab aborts outstanding asset preloads.
            pass


def contrast(rgb):
    def linear(v):
        s = int(v) / 255
        return s / 12.92 if s <= .04045 else ((s+.055)/1.055)**2.4

    luminance = sum(linear(channel) * weight for channel,weight in zip(rgb,(.2126,.7152,.0722)))
    return 1.05 / (.05+luminance)


async def tap(button, edge):
    await expect(button).to_be_visible()
    await button.scroll_into_view_if_needed()
    box = await button.bounding_box()
    assert box['height'] >= 43.5, (button, box)
    x = 3 if edge == 'left' else box['width'] - 3 if edge == 'right' else box['width']/2
    await button.tap(position={'x':x,'y':box['height']/2})


async def session(url, browser, width, height, lang, edge):
    context = await browser.new_context(viewport={'width':width,'height':height},
        user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        locale=lang, is_mobile=True, has_touch=True, service_workers='block')
    page = await context.new_page()
    page.set_default_timeout(15000)
    errors, submissions, recoveries = [], [], []
    page.on('pageerror', lambda e:errors.append(str(e)))
    delayed, release = asyncio.Event(), asyncio.Event()

    async def mock(route):
        path = route.request.url.split('/api/')[-1].split('?')[0]
        if path == 'environment':
            return await route.fulfill(json=dict(settings={}, revision=1, talentVersions={}))
        if path == 'register':
            submissions.append(route.request.post_data_json)
            delayed.set()
            await release.wait()
            return await route.fulfill(status=503, json={'error':'server'})
        if path == 'recover/check':
            recoveries.append(route.request.post_data_json)
            return await route.fulfill(json={'ticket':'test-only'})
        return await route.fulfill(json={'ok':True})

    async def shot(name):
        await page.screenshot(path=QA/f'{width}-{lang}-{name}.png')

    await page.route('**/api/**',mock)
    if lang == 'en':
        await page.add_init_script("localStorage.setItem('ro-survivors:settings', JSON.stringify({lang:'en'}))")
    await page.goto(url)
    await page.locator('#login-gate-password').fill('1234')
    await tap(page.locator('#login-gate-submit'),edge)
    entry = page.locator('#npc-options button')
    await entry.first.wait_for(timeout=40000)
    await tap(entry.first,edge)
    login = page.locator('#sp-login')
    await expect(login).to_be_visible()
    await tap(page.locator('[data-sp-tab=register]'),edge)
    register = page.locator('#sp-register')
    await expect(register).to_be_visible()
    await expect(register.locator('[data-questions]')).to_be_hidden()
    await expect(register.locator('#sp-rq-declined')).to_contain_text(
        'the only way' if lang=='en' else '無法補設')
    await shot('register')
    for selector in ('#splash .sp-card .ro-title','#sp-register .sp-submit'):
        fill = await page.locator(selector).evaluate('(el)=>getComputedStyle(el).backgroundImage')
        colors = re.findall(r'rgb\((\d+), (\d+), (\d+)\)', fill)
        assert colors and min(contrast(color) for color in colors) >= 4.5, (selector,fill)

    name, password = 'QuestPlayer', 'qa-pass-123'
    for field, value in [('username',name),('password',password),('password2',password)]:
        await register.locator(f'[name={field}]').fill(value)
    await tap(register.locator('.sp-recovery-choice label').last,edge)
    await expect(register.locator('[data-questions]')).to_be_hidden()
    await tap(register.locator('.sp-recovery-choice label').first,edge)
    answers = register.locator('select')
    await expect(answers).to_have_count(5)
    await expect(answers.first).to_be_visible()
    finders = register.locator('.sp-find-answer')
    await expect(finders).to_have_count(2)
    await tap(finders.first,edge)
    finder = register.locator('.sp-answer-panel').first
    await finder.locator('input').fill('not-a-monster')
    await expect(finder.locator('button')).to_have_count(0)
    await finder.locator('input').fill('poring')
    await shot('search')
    await tap(finder.get_by_role('button',name='Poring', exact=True),edge)
    await expect(answers.nth(1)).to_have_value('poring')
    for i in (0,2,3,4):
        await answers.nth(i).select_option(index=1)
    ids = await answers.evaluate_all('options=>options.map(o=>o.value)')
    await tap(register.locator('button[type=submit]'),edge)
    await asyncio.wait_for(delayed.wait(),timeout=6)
    await expect(register.locator('button[type=submit]')).to_be_disabled()
    await expect(register.locator('.sp-register-status')).to_contain_text(
        'Waiting for confirmation' if lang=='en' else '正在等候')
    assert len(submissions)==1 and submissions[0]['answers']==ids
    release.set()
    retry = register.locator('.sp-register-status button')
    await expect(retry).to_contain_text(name)
    await expect(register.locator('[name=password]')).to_have_value(password)
    assert await answers.evaluate_all('options=>options.map(o=>o.value)')==ids
    await shot('retry')
    await tap(retry,edge)
    await expect(login.locator('[name=username]')).to_have_value(name)
    await tap(login.locator('#sp-forgot'),edge)
    recover = page.locator('#sp-recover')
    await expect(recover.locator('[name=username]')).to_have_value(name)
    await expect(recover.locator('.sp-find-answer')).to_have_count(2)
    for i, answer in enumerate(ids):
        await recover.locator('select').nth(i).select_option(value=answer)
    await tap(recover.locator('button[type=submit]'),edge)
    await expect(page.locator('#sp-reset')).to_be_visible()
    assert recoveries==[{'name':name,'answers':ids}]
    assert len(submissions)==1 and not errors,errors
    await context.close()
    print(f'PASS {width}x{height} {lang} {edge} taps, answers, delayed register and recovery',flush=True)


async def main():
    QA.mkdir(exist_ok=True,parents=True)
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(Client,directory=str(ROOT/'client')))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
            try:
                for args in [(390,844,'zh-TW','center'),(320,568,'zh-TW','left'),(844,390,'en','right')]:
                    await session(f'http://127.0.0.1:{server.server_port}/',browser,*args)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    asyncio.run(main())
