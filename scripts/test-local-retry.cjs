// Drive the shipped browser functions with local assets and controlled HTTP responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.COFFEE_PLAYWRIGHT_MODULE || '../var/qa/node_modules/playwright');
const root = path.resolve(__dirname, '../client');

async function verify() {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({viewport: {width: 720, height: 540}});
    const ids = [], requests = [];
    let response = 'broken';
    const mail = Array.from({length: 120}, (_, i) => ({
      id: i + 1, kind: 'notice', read: true, at: Date.now(),
      title: {es: 'Message ' + (i + 1)}, body: {es: 'Body ' + (i + 1)}
    }));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'coffee.test') return route.abort();
      if (url.pathname.startsWith('/api/')) {
        requests.push(url.pathname);
        if (url.pathname === '/api/mail') return route.fulfill({json: {mail, pending: 0}});
        if (url.pathname === '/api/op') {
          ids.push(route.request().postDataJSON().wid);
          if (response === 'hang') return;
          if (response === 'broken') return route.fulfill({body: '{', contentType: 'application/json'});
          if (response === 'empty') return route.fulfill({json: {}});
          return route.fulfill({json: {ok:true, rev:1, doc:{}}});
        }
        return route.fulfill({json: {ok: true}});
      }
      const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      if (url.pathname.endsWith('/main-B5fPZH1M.js')) {
        const source = fs.readFileSync(file, 'utf8'), start = source.lastIndexOf('LV().catch(');
        const end = source.indexOf(';export{', start);
        assert.ok(start > 0 && end > start);
        const fixture = 'window.qa={et,iT,Mb,io,OI,js,C9,Zs,Rt,login:()=>{se={id:1,token:"test"}}}';
        return route.fulfill({body: source.slice(0,start) + fixture + source.slice(end), contentType: 'text/javascript'});
      }
      return route.fulfill({path: file});
    });
    await page.addInitScript(() => {
      const schedule = window.setTimeout.bind(window);
      window.setTimeout = (fn, delay, ...args) => schedule(fn, delay === 30000 ? 400 : delay, ...args);
    });
    await page.goto('http://coffee.test/');
    await page.waitForFunction(() => window.qa);
    await page.evaluate(async () => {
      const guest = {...qa.OI('mage'), id:'guest-1', job:'mage', look:{gender:'m'}, name:'Guest Mage'};
      await qa.iT(guest.id, guest.name);
      qa.io(guest);
      qa.js();
    });
    await page.reload();
    await page.waitForFunction(() => window.qa);
    assert.ok(await page.evaluate(() => qa.js().some(c => c.name === 'Guest Mage') && !!qa.Mb('guest mage','guest-2')));
    assert.ok(!requests.some(p => p.includes('guest-name')));
    await page.evaluate(async () => {qa.login(); await qa.iT('qa','Account Mage');});
    assert.ok(requests.includes('/api/name'));
    const messages = await page.evaluate(() => [
      qa.Zs(new qa.Rt(403,{error:'authority'})),
      qa.Zs(new TypeError('Failed to fetch')),
      qa.Zs(new qa.Rt(503,{error:'maintenance'}))
    ]);
    assert.equal(new Set(messages).size, messages.length);

    const write = () => page.evaluate(async () => {
      try { return (await qa.et('POST','op',{op:'refine', uid:'wand'})).ok; }
      catch (error) { return error.name; }
    });
    assert.equal(await write(), 'SyntaxError');
    response = 'empty';
    assert.equal(await write(), 'Error');
    response = 'hang';
    assert.equal(await write(), 'AbortError');
    response = 'ok';
    assert.equal(await write(), true);
    assert.equal(new Set(ids).size, 1);
    assert.ok(ids[0]);
    assert.equal(await write(), true);
    assert.notEqual(ids.at(-1), ids[0]);
    await page.evaluate(() => {
      document.getElementById('splash').classList.add('hidden');
      qa.C9(() => {});
    });
    const last = page.locator('#mb-list [data-id="120"]');
    await last.click({timeout: 5000});
    assert.ok(await page.locator('#mb-list').evaluate(el => el.scrollTop > 0));
    assert.match(await page.locator('#mb-read').innerText(), /Body 120/);
    console.log('PASS guest save after reload, account name reservation, malformed response, timeout, retry ID and long mailbox navigation');
  } finally { await browser.close(); }
}
verify().catch(error => {console.error(error); process.exitCode = 1;});
