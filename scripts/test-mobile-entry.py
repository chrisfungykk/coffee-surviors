"""Check the real login gate against a local server. Requires Playwright Chromium.

Optional zxing-cpp and Pillow decode the generated phone link independently.
Run from the repository root with COFFEE_UI_URL=http://127.0.0.1:<port>.
"""
from pathlib import Path
import io
import os
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'var' / 'mobile-entry'
URL = urlsplit(os.environ['COFFEE_UI_URL'])
assert URL.hostname == '127.0.0.1' and URL.scheme == 'http' and URL.port
LOCAL = f'http://127.0.0.1:{URL.port}/'
SITE = f'http://quest.test:{URL.port}/'
MAIN = '/build/main-B5fPZH1M.js'
IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/123.0.0.0 Mobile Safari/537.36'


def desktop(browser):
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, locale='zh-TW')
    requests = []
    page.on('request', lambda r: requests.append(urlsplit(r.url)))
    # Even an authenticated desktop session must stop before module loading.
    page.add_init_script("sessionStorage.setItem('ro_survivors_login_gate','1')")
    page.goto(SITE + '?token=DO_NOT_FORWARD#private')
    link = page.locator('.phone-link')
    expect(link.locator('bdi')).to_have_text(SITE)
    image = link.locator('img')
    expect(image).to_be_visible()
    expect(page.locator('#login-gate-form')).to_have_count(0)
    page.screenshot(path=OUT / 'handoff.png')
    try:
        import zxingcpp
        from PIL import Image
    except ImportError:
        print('QR decode skipped (install zxing-cpp and Pillow)')
    else:
        result = zxingcpp.read_barcode(Image.open(io.BytesIO(image.screenshot())))
        assert result and result.text == SITE
        print('PASS independently decoded origin-only QR')
    page.set_viewport_size({'width': 390, 'height': 844})
    page.evaluate("localStorage.setItem('ro-survivors:settings',JSON.stringify({lang:'en'}))")
    page.route('**/vendor/qrcode*.mjs', lambda r: r.abort())
    page.reload()
    expect(link).to_contain_text('Open this address')
    expect(link.locator('bdi')).to_have_text(SITE)
    page.goto(LOCAL)
    expect(link).to_contain_text('這台電腦')
    expect(link.locator('img')).to_have_count(0)
    assert not [r for r in requests if r.path == MAIN or r.path.startswith('/api/')]
    assert not [r for r in requests if r.scheme in ('http', 'https') and r.hostname not in ('quest.test', '127.0.0.1')]
    page.context.close()
    print('PASS desktop lock, narrow window, saved session, QR fallback, loopback')


def phone(browser, name, agent, width, height, lang):
    page = browser.new_page(viewport={'width': width, 'height': height},
                            is_mobile=True, has_touch=True, user_agent=agent, locale=lang)
    requests, errors = [], []
    page.on('request', lambda r: requests.append(urlsplit(r.url).path))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(f"localStorage.setItem('ro-survivors:settings',JSON.stringify({{lang:'{lang}'}}))")
    page.goto(LOCAL)
    field, button = page.locator('#login-gate-password'), page.locator('#login-gate-submit')
    expect(field).to_be_visible()
    for control in (field, button):
        assert control.bounding_box()['height'] >= 44
    assert not any('/vendor/qrcode' in path for path in requests)
    page.screenshot(path=OUT / f'{name}-gate.png')
    field.fill('wrong')
    button.tap()
    expect(page.locator('#login-gate-error')).to_contain_text('錯誤')
    assert MAIN not in requests
    field.fill('1234')
    button.tap()
    expect(page.locator('#login-gate')).to_have_count(0)
    expect(page.locator('#sp-version')).to_contain_text('myRagnarok', timeout=45000)
    assert requests.count(MAIN) == 1
    page.screenshot(path=OUT / f'{name}-start.png')
    signin = page.locator('#npc-options button').first
    expect(signin).to_have_text('我已有帳號' if lang == 'zh-TW' else 'I have an account')
    assert signin.bounding_box()['height'] >= 44
    signin.tap()
    expect(page.locator('#sp-login')).to_be_visible()
    page.screenshot(path=OUT / f'{name}-signin.png')
    expect(page.locator('#sp-login input[name=username]')).to_be_editable()
    assert not page.evaluate("document.body.scrollWidth > innerWidth")
    page.reload()
    expect(page.locator('#sp-version')).to_contain_text('myRagnarok', timeout=45000)
    expect(page.locator('#login-gate')).to_have_count(0)
    assert not errors, errors
    page.context.close()
    print(f'PASS {name} entry, invalid code, loaded game and authenticated reload')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--host-resolver-rules=MAP quest.test 127.0.0.1',
                                          '--no-proxy-server', '--enable-unsafe-swiftshader'])
        try:
            desktop(browser)
            phone(browser, 'iphone', IOS, 390, 844, 'zh-TW')
            phone(browser, 'android', ANDROID, 844, 390, 'en')
        finally:
            browser.close()
