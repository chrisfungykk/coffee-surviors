"""Mobile locale and planner regressions on a disposable local server."""
from pathlib import Path
import json
import os
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
out = root/'var/phase3-languages'
out.mkdir(exist_ok=True, parents=True)
url = os.environ['COFFEE_UI_URL'].rstrip('/')+'/'
assert urlsplit(url).hostname == '127.0.0.1'
release = json.loads((root/'admin/third-jobs.json').read_bytes())['release']


def mobile(browser, user_agent, language):
    page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True,
                            user_agent=user_agent, locale='en-US')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(9000)
    page.goto(url)
    if language:
        page.evaluate("lang=>localStorage.setItem('ro-survivors:settings',JSON.stringify({lang}))",language)
    english = language == 'en'
    lang = 'en' if english else 'zh-TW'
    try:
        expect(page.locator('#login-gate-submit')).to_have_text('登入')
        expect(page.locator('#talents-btn')).to_have_text('天賦')
        page.locator('#login-gate-password').fill(os.environ['COFFEE_TEST_GATE'])
        page.locator('#login-gate-submit').tap()
        page.locator('#npc-options button').first.tap(timeout=30000)
        expect(page.locator('html')).to_have_attribute('lang',lang)
        expect(page.locator('#sp-version')).to_contain_text('v'+release)
        expect(page.locator('#talents-btn')).to_have_text('Talents' if english else '天賦')
        page.screenshot(path=out/(lang+'-entry.png'))
        page.locator('#news-btn').tap()
        expect(page.locator('#news-body')).to_contain_text(('Third jobs' if release=='3.1' else 'Six more third jobs') if english else '三轉')
        tabs=page.locator('#news-tabs [role=tab]')
        expect(tabs.first).to_have_text('v'+release)
        page.locator('#news-popup').evaluate("""async popup=>{
            const effects=popup.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getTiming().iterations))
            await Promise.allSettled(effects.map(a=>a.finished))
        }""")
        assert tabs.first.bounding_box()['height']>=44
        if release=='3.2':
            tabs.nth(1).tap()
            expect(page.locator('#news-body')).to_contain_text('Third jobs' if english else '三轉與新世界')
            tabs.first.tap()
            expect(page.locator('#news-body')).to_contain_text('Four beats' if english else '四拍合奏')
        expect(tabs.first).to_have_attribute('aria-selected','true')
        page.screenshot(path=out/(lang+'-news.png'),animations='disabled')
        page.locator('#news-close').tap()
        expect(page.locator('#news-popup')).to_be_hidden()
        page.goto(url+'talents.html#lord_knight')
        expect(page.locator('html')).to_have_attribute('lang',lang)
        expect(page.locator('.jobhead')).to_contain_text('Lord Knight' if english else '騎士領主')
        page.locator('#chooser summary').tap()
        page.locator('#jobs [data-job=rune_knight]').tap()
        expect(page.locator('#job')).to_be_focused()
        expect(page.locator('.jobhead')).to_contain_text('Rune Knight' if english else '盧恩騎士')
        expect(page.locator('.calc')).to_contain_text('0/50')
        tile = page.locator('[data-t="rune_knight.3.rk_dragonbreath"]')
        assert min(tile.bounding_box()[k] for k in ('width','height')) >= 44
        tile.tap()
        expect(page.locator('.calc')).to_contain_text('0/50')
        expect(page.locator('#tip')).to_contain_text('Dragon Breath' if english else '龍之氣息')
        page.locator('[data-change="1"]').tap()
        expect(page.locator('.calc')).to_contain_text('1/50')
        tile.press('+')
        expect(page.locator('.calc')).to_contain_text('2/50')
        tile.press('-')
        expect(page.locator('.calc')).to_contain_text('1/50')
        page.screenshot(path=out/(lang+'-talents.png'))
        page.set_viewport_size({'width':844,'height':390})
        tile.press('Enter')
        page.screenshot(path=out/(lang+'-landscape.png'))
        tile.press('Escape')
        expect(page.locator('#tip')).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('#job img').evaluate_all('imgs=>imgs.every(i=>i.naturalWidth>0)')
        page.reload()
        expect(page.locator('.jobhead')).to_contain_text('Rune Knight' if english else '盧恩騎士')
        expect(page.locator('html')).to_have_attribute('lang',lang)
        print('PASS mobile language, news, inspection, touch, keyboard, landscape and reload',lang)
        assert not errors, errors
    except Exception:
        page.screenshot(path=out/'failure.png')
        print(page.locator('body').inner_text()[:480],errors)
        raise
    finally:
        page.context.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=['--enable-unsafe-swiftshader'])
        try:
            for language in (None,'en'):
                mobile(browser,playwright.devices['iPhone 13']['user_agent'],language)
        finally:
            browser.close()
