// Run only against a disposable local web service with untouched Phase 3 defaults.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const {chromium} = require(process.env.COFFEE_PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const url = new URL(process.env.COFFEE_UI_URL);
assert.equal(process.env.COFFEE_ISOLATED_TEST, '1');
assert.equal(url.hostname, '127.0.0.1');

async function phaseTab(page) {
  await page.locator('#tabs button').filter({hasText:'Phase 3'}).click();
  return page.locator('.phase3-row input').evaluateAll(boxes =>
    Object.fromEntries(boxes.map(box => [box.name, box.checked])));
}

async function submit(page, path, button, status=200) {
  const reply = page.waitForResponse(r => new URL(r.url()).pathname === '/api/config-panel/'+path);
  await page.locator(button).click();
  const result = await reply;
  assert.equal(result.status(),status,path);
  return result.json();
}

async function checkToggles(page) {
  const state = async () => (await page.request.get(new URL('/api/config-panel/state',url).href)).json();
  const before = await state();
  assert.deepEqual(before.settings.phase3,{});
  const initial = await phaseTab(page);
  assert.equal(Object.keys(initial).length,17);
  assert.deepEqual(initial,before.phase3Defaults);
  const stale = await page.context().newPage();
  await stale.goto(page.url());
  await phaseTab(stale);
  const changed = {};
  for (const [name, value] of Object.entries(initial)) {
    await page.locator('.phase3-row input[name="'+name+'"]').click();
    changed[name] = !value;
  }
  const saved = await submit(page,'update','.phase3-actions .primary');
  assert.deepEqual(saved.settings.phase3, changed);
  assert.equal(saved.revision,before.revision+1);
  await stale.locator('.phase3-row input').first().click();
  await submit(stale,'update','.phase3-actions .primary',409);
  await stale.locator('.phase3-actions [role=status]').filter({hasText:'重新載入'}).waitFor();
  assert.deepEqual((await state()).settings.phase3,changed);
  await stale.close();
  await page.reload();
  assert.deepEqual(await phaseTab(page),changed);
  await page.screenshot({path:path.join(root,'var','phase3-settings.png'),fullPage:true});
  const reset = await submit(page,'reset','.phase3-actions .danger');
  assert.deepEqual(reset.settings.phase3,{});
  assert.equal(reset.revision,saved.revision+1);
  await page.reload();
  assert.deepEqual(await phaseTab(page),initial);
  console.log('PASS 17 defaults, explicit overrides, conflicting revision, reload, reset');
}

async function checkCharacters(page) {
  const credentials = {name:'p3cfg'+crypto.randomBytes(4).toString('hex'), password:crypto.randomBytes(12).toString('hex')};
  const starter = require('../var/starter-projections.json').find(f => f.job==='swordsman' && f.gender==='m');
  const registered = await page.request.post(new URL('/api/register',url).href,
    {data:{...credentials,doc:starter.after}});
  assert.equal(registered.status(),200);
  const {token} = await registered.json();
  const headers = {'x-session':token};
  await page.locator('#tabs button').filter({hasText:'角色除錯'}).click();
  await page.locator('tr').filter({hasText:credentials.name}).getByRole('button',{name:'檢視'}).click();
  const job = page.locator('.debug-grid select').first();
  const fields = page.locator('.debug-grid input');
  const [base,level,exp] = [fields.nth(0),fields.nth(1),fields.nth(2)];
  const apply = '#tab-content .topbar-actions button.primary';
  await job.selectOption('lord_knight');
  assert.equal(await base.getAttribute('max'),'99');
  assert.equal(await level.getAttribute('max'),'70');
  assert.ok(await job.locator('[value="rune_knight"]').isDisabled());
  await base.fill('99');
  await level.fill('70');
  const source = await submit(page,'debug/character',apply);
  const choice = await page.request.post(new URL('/api/thirdjob/choose',url).href,
    {headers,data:{job:'rune_knight',char:source.character.id,rev:source.rev}});
  assert.equal(choice.status(),200);
  const advanced = await choice.json();
  const marker = JSON.parse(advanced.doc['characters.v1'])[0].localThirdJob;
  await page.getByRole('button',{name:'重新載入帳號'}).click();
  await page.locator('.char-pill.active').filter({hasText:'rune_knight'}).waitFor();
  assert.equal(await job.locator('option:not(:disabled)').count(),1);
  assert.equal(await base.getAttribute('min'),'99');
  assert.equal(await base.getAttribute('max'),'150');
  assert.equal(await level.getAttribute('max'),'50');
  for(const [field,value] of [[base,'151'],[base,'98'],[level,'51']]) {
    const previous = await field.inputValue();
    await field.fill(value);
    await page.locator(apply).click();
    assert.equal(await field.evaluate(el=>el.validity.valid),false);
    await field.fill(previous);
  }
  await base.fill('150');
  await level.fill('50');
  const updated = await submit(page,'debug/character',apply);
  assert.equal(updated.rev,advanced.rev+1);
  await page.locator('.char-pill.active').filter({hasText:'Lv.150 / JLv.50'}).waitFor();
  await exp.fill('12');
  const last = await submit(page,'debug/character',apply);
  assert.equal(last.rev,updated.rev+1);
  const data = await (await page.request.get(new URL('/api/save',url).href,{headers})).json();
  const char = JSON.parse(data.doc['characters.v1'])[0];
  assert.deepEqual([char.job,char.level,char.jobLevel,char.exp],['rune_knight',150,50,12]);
  assert.deepEqual(char.localThirdJob,marker);
  await page.screenshot({path:path.join(root,'var','phase3-character.png'),fullPage:true});
  console.log('PASS Job 70, rank 4 job lock, invalid ranges, Base 150 / Job 50 and unrelated field edit');
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const context = await browser.newContext({viewport:{width:1280,height:900}});
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('/config',url).href);
    await page.fill('#code-input','1234');
    await page.locator('#unlock-form button').click();
    await page.locator('#workspace').waitFor();
    await checkToggles(page);
    await checkCharacters(page);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
