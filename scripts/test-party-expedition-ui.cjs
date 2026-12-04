// Two independent Chrome sessions against a disposable, running deployment.
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {chromium} = require(process.env.COFFEE_PLAYWRIGHT_MODULE||'../var/qa/node_modules/playwright');

const url = process.env.COFFEE_UI_URL;
assert.ok(url && process.env.COFFEE_ISOLATED_TEST === '1', 'Requires a disposable Coffee service');
const api = action => new URL('/api/' + action, url).href;

async function createPlayer(browser) {
  const context = await browser.newContext({locale:'zh-TW', viewport:{width:880,height:640}, serviceWorkers:'block'});
  const page = await context.newPage();
  const name = 'mpqa'+randomBytes(4).toString('hex');
  const password = randomBytes(16).toString('hex');
  const response = await context.request.post(api('register'),{data:{name,password,doc:{}}});
  assert.equal(response.status(),200);
  const user = await response.json();
  // Only these test pages expose game objects for position-independent interaction and clock acceleration.
  const fixture = 'export const expeditionQA={player:()=>js()[0],city:os,lobby:()=>ce,game:()=>W,session:()=>Kt(se.id)};';
  await page.route('**/build/main-B5fPZH1M.js',async route => {
    const response = await route.fetch();
    await route.fulfill({response, body:await response.text()+'\n'+fixture});
  });
  await page.goto(url);
  await page.getByRole('button',{name:'我已有帳號',exact:true}).click();
  await page.locator('#sp-login [name=username]').fill(name);
  await page.locator('#sp-login [name=password]').fill(password);
  await page.locator('#sp-login button[type=submit]').click();
  await page.evaluate(async()=>window.qa=(await import('/build/main-B5fPZH1M.js')).expeditionQA);
  await page.waitForFunction(()=>{try{return !!qa.session().sent.length}catch{return false}});
  await page.addLocatorHandler(page.getByRole('button',{name:'現在不要',exact:true}),b=>b.click());
  await page.locator('#sp-play').click();
  await page.getByRole('button',{name:'建立',exact:true}).click();
  await page.locator('#cc-name').fill('Party'+name.slice(4));
  await page.locator('#cc-ok').click();
  await page.waitForFunction(()=>qa.player()?.record);
  const start = page.getByRole('button',{name:'開始遊戲',exact:true});
  if(await start.isVisible())await start.click();
  await page.evaluate(()=>qa.lobby()||qa.city(qa.player().id));
  await page.waitForFunction(()=>!!qa.lobby()?.myId);
  return {page,user,context};
}

async function depart(leader, guest) {
  await leader.evaluate(()=>qa.lobby().npcs.find(n=>n.id==='captain').onTalk());
  await leader.locator('#stg-list .stg-card').first().click();
  await leader.locator('#stg-go').click();
  await leader.locator('#npc-text [data-bank="1"]').click();
  await leader.locator('#npc-options button.primary').click();
  await guest.waitForFunction(()=>qa.lobby()?.tripAsk);
  await guest.locator('#npc-options button.primary').click();
  for(const page of [leader,guest]){
    await page.waitForFunction(()=>qa.game()?.stageId==='prontera' && qa.game().coop?.started &&
      qa.game().coop.mates.size===1 && qa.game().state!=='over' && qa.game().time>1,null,{timeout:90000});
  }
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try {
    const a = await createPlayer(browser), b = await createPlayer(browser);
    await a.page.waitForFunction(id=>qa.lobby().others.has(id),b.user.id);
    await a.page.evaluate(id=>qa.lobby().net.send({t:'partyInvite',id}),b.user.id);
    await b.page.waitForFunction(()=>qa.lobby().partyAsk);
    await b.page.evaluate(()=>qa.lobby().replyParty(true));
    for(const {page} of [a,b])await page.waitForFunction(()=>qa.lobby()?.partyMembers().length===2);
    await depart(a.page,b.page);
    assert.ok(await a.page.evaluate(()=>qa.game().coop.isHost));
    assert.ok(await b.page.evaluate(()=>qa.game().coop.replica));
    await b.page.evaluate(()=>{window.oldPartySocket=qa.game().coop.link.ws;oldPartySocket.close()});
    await b.page.waitForFunction(()=>qa.game().coop.link.ws!==oldPartySocket && qa.game().coop.status==='online' &&
      qa.game().coop.mates.size===1);
    await a.page.evaluate(()=>{
      const g=qa.game();
      const poring=g.spawnEnemy('poring',1,false,{x:g.player.x+80,y:g.player.y});
      g.killEnemy(poring);
      if(!g.dropsOut().poring?.[0])g.dropMystery(poring,0,0,null);
      g.nextBoss=g.script.bosses.length;
      g.spawnBoss('mastering',g.player.x+100,g.player.y);
    });
    await b.page.waitForFunction(()=>qa.game().enemies.some(e=>e.def.id==='mastering'&&!e.dead));
    await a.page.evaluate(()=>{const g=qa.game();g.killEnemy(g.enemies.find(e=>e.def.id==='mastering'&&!e.dead))});
    await a.page.waitForFunction(()=>qa.game().closeAt>=0);
    await b.page.waitForFunction(()=>qa.game().mvpsKilled.includes('mastering'));
    await a.page.evaluate(()=>{const g=qa.game();g.closeAt=g.time});
    await a.page.locator('#go-server-loot [data-c="need"]').first().click();
    await b.page.locator('#go-server-loot [data-all="pass"]').click();
    const otherDrops=a.page.locator('#go-server-loot [data-all="pass"]');
    if(await otherDrops.isVisible())await otherDrops.click();
    for(const {page} of [a,b]){
      await page.locator('#btn-restart:not(:disabled)').click();
      await page.waitForFunction(()=>!!qa.lobby()?.myId);
    }
    for(const {page,user,context} of [a,b]){
      await page.waitForFunction(()=>qa.lobby()?.partyMembers().length===2);
      const response=await context.request.get(api('save'),{headers:{'x-session':user.token}});
      const doc=(await response.json()).doc, char=JSON.parse(doc['characters.v1'])[0];
      assert.ok(char.mvpsDefeated.includes('mastering') && char.stagesCleared.includes('prontera'));
      assert.equal(char.record.wins,1);
    }
    await depart(a.page,b.page);
    console.log('PASS two-player city, expedition guide, reconnect, MVP clear, roll, save and second departure');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
