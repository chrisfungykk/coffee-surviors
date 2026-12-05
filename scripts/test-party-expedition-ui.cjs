// Independent Chrome sessions against a disposable, running deployment.
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const {chromium} = require(process.env.COFFEE_PLAYWRIGHT_MODULE||'../var/qa/node_modules/playwright');

const url = process.env.COFFEE_UI_URL;
assert.ok(url && process.env.COFFEE_ISOLATED_TEST === '1', 'Requires a disposable Coffee service');
const api = action => new URL('/api/' + action, url).href;

// Optional local transport and prepared full-build fixtures on a private server.
const driver = process.env.COFFEE_PARTY_DRIVER && require(process.env.COFFEE_PARTY_DRIVER);
const builds = process.env.COFFEE_FULL_BUILDS && require(process.env.COFFEE_FULL_BUILDS);
async function call(context,method,action,options={}){
  if(!driver)return context.request.fetch(api(action),{method,...options});
  const reply=await driver.request(method,'/api/'+action,JSON.stringify(options.data),options.headers);
  return {status:()=>reply.status,json:()=>JSON.parse(reply.body)};
}
async function createPlayer(browser,job) {
  const context = await browser.newContext({locale:'zh-TW', viewport:{width:880,height:640}, serviceWorkers:'block'});
  const page = await context.newPage();
  const name = 'mpqa'+randomBytes(4).toString('hex');
  const password = randomBytes(16).toString('hex');
  const build=builds?.[job], doc=build?.doc??{};
  if(build){
    const c=JSON.parse(doc['characters.v1'])[0];
    c.name='P'+name.slice(4);
    doc['characters.v1']=JSON.stringify([c]);
  }
  const saves=[],errors=[];
  page.on('request',request=>{
    if(request.method()==='PUT' && request.url().endsWith('/api/save')){
      const body=request.postDataJSON();if(body.combat)saves.push(body);
    }
  });
  page.on('pageerror',error=>{errors.push(error.message);console.error(job,error.message)});
  const response = await call(context,'POST','register',{data:{name,password,declined:true,doc:{}}});
  assert.equal(response.status(),200);
  const user = await response.json();
  if(build)assert.equal((await driver.request('POST','/seed',JSON.stringify(doc),{'x-session':user.token})).status,200);
  // Only these test pages expose game objects for position-independent interaction and clock acceleration.
  const fixture = 'export const expeditionQA={player:()=>js()[0],city:os,lobby:()=>ce,game:()=>W,session:()=>Kt(se.id),damage:()=>({skills:[...W.dmgLog].map(([k,v])=>[k,[...v.values()].reduce((a,b)=>a+b,0)])}),tip:id=>o4(W,id),score:()=>Math.round(hl(js()[0]))};';
  if(driver)await driver.route(page,fixture);
  else await page.route('**/build/main-B5fPZH1M.js',async route => {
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
  if(build)await page.getByRole('button',{name:'開始遊戲',exact:true}).waitFor();
  else {
    await page.getByRole('button',{name:'建立',exact:true}).click();
    await page.locator('#cc-name').fill('Party'+name.slice(4));
    await page.locator('#cc-ok').click();
  }
  await page.waitForFunction(()=>qa.player()?.record);
  const start = page.getByRole('button',{name:'開始遊戲',exact:true});
  if(await start.isVisible())await start.click();
  await page.evaluate(()=>qa.lobby()||qa.city(qa.player().id));
  await page.waitForFunction(()=>!!qa.lobby()?.myId);
  console.log(job,'city');
  if(build){
    assert.equal(await page.evaluate(()=>qa.score()),build.score);
    assert.deepEqual(await page.evaluate(()=>qa.player().equipped),build.slots);
  }
  return {page,user,context,job,name,build,saves,errors};
}

async function depart(players) {
  const [leader,...guests]=players.map(p=>p.page);
  await leader.evaluate(()=>qa.lobby().npcs.find(n=>n.id==='captain').onTalk());
  await leader.locator('#stg-list .stg-card').first().click();
  await leader.locator('#stg-go').click();
  await leader.locator('#npc-text [data-bank="1"]').click();
  await leader.locator('#npc-options button.primary').click();
  for(const guest of guests){
    await guest.waitForFunction(()=>qa.lobby()?.tripAsk);
    await guest.locator('#npc-options button.primary').click();
  }
  for(const page of [leader,...guests]){
    await page.waitForFunction(count=>qa.game()?.stageId==='prontera' && qa.game().coop?.started &&
      qa.game().coop.mates.size===count && qa.game().state!=='over' && qa.game().time>1,guests.length,{timeout:90000});
  }
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try {
    const jobs=(process.env.COFFEE_QA_JOBS||'swordsman,mage').split(',');
    assert.ok(jobs.length>=2&&jobs.length<=3);
    const players=[];
    for(const job of jobs){
      if(builds)assert.ok(builds[job],job);
      players.push(await createPlayer(browser,job));
    }
    const [a,b]=players;
    for(const b of players.slice(1)){
      await a.page.waitForFunction(id=>qa.lobby().others.has(id),b.user.id);
      await a.page.evaluate(id=>qa.lobby().net.send({t:'partyInvite',id}),b.user.id);
      await b.page.waitForFunction(()=>qa.lobby().partyAsk);
      await b.page.evaluate(()=>qa.lobby().replyParty(true));
      await b.page.waitForFunction(()=>qa.lobby()?.partyMembers().length>1);
    }
    for(const {page} of players)await page.waitForFunction(n=>qa.lobby()?.partyMembers().length===n,players.length);
    await depart(players);
    assert.ok(await a.page.evaluate(()=>qa.game().coop.isHost));
    assert.ok(await b.page.evaluate(()=>qa.game().coop.replica));
    console.log('party started');
    const switchHost=!!builds&&process.env.COFFEE_QA_HOST_DROP==='1';
    if(builds){
      for(const {page,job} of players){
        const tip=await page.evaluate(job=>{
          const g=qa.game(),id='custom_'+job;
          const netHit=g.netHit.bind(g);
          window.remote=0;
          g.netHit=(e,value)=>{
            const hp=e.hp;netHit(e,value);
            if(hp>e.hp&&Number.isFinite(e.hp))window.remote+=hp-e.hp;
          };
          if(!g.skillLevel(id)){
            const pick=g.freshChoices().find(c=>c.id===id);
            if(!pick)throw Error('Missing '+id+' '+JSON.stringify([g.slots,g.freshChoices()]));
            g.choose(pick);
          }
          return qa.tip(id)
        },job);
        assert.ok(tip.includes('聯戰'+job));
      }
      await a.page.evaluate(()=>{
        const g=qa.game();
        const monster=g.spawnEnemy('poring',1,false,{x:g.player.x+64,y:g.player.y});
        monster.hp=monster.maxHp=1e9;monster.speed=0;window.qaTarget=monster;
      });
      for(const p of players){
        await p.page.waitForFunction(job=>qa.damage().skills.some(([id,v])=>id==='custom_'+job&&v>0),p.job);
        p.before=await p.page.evaluate(job=>Object.fromEntries(qa.damage().skills)['custom_'+job],p.job);
        console.log(p.job,'pre-reconnect',p.before);
      }
    }
    if(builds)await a.page.waitForFunction(()=>window.remote>0);
    const dropping=switchHost?a:b;
    const host=switchHost?b:a,guest=switchHost?a:b;
    const before=builds?await host.page.evaluate(()=>window.remote):0;
    await dropping.page.evaluate(()=>{window.oldPartySocket=qa.game().coop.link.ws;oldPartySocket.close()});
    await dropping.page.waitForFunction(count=>qa.game().coop.link.ws!==oldPartySocket && qa.game().coop.status==='online' &&
      qa.game().coop.mates.size===count,players.length-1);
    if(builds)for(const p of players){
      await p.page.waitForFunction(([job,v])=>Object.fromEntries(qa.damage().skills)['custom_'+job]>v,[p.job,p.before]);
    }
    if(builds){
      await host.page.waitForFunction(()=>qa.game().coop.isHost);
      await guest.page.waitForFunction(()=>qa.game().coop.replica);
      const hp=await host.page.evaluate(()=>window.remote);
      await host.page.waitForFunction(min=>window.remote>min,Math.max(before,hp));
      console.log('remote damage after reconnect at',host.job,await host.page.evaluate(()=>window.remote)-hp);
    }
    if(process.env.COFFEE_QA_SECONDS){
      const seconds=Number(process.env.COFFEE_QA_SECONDS);
      await host.page.waitForFunction(n=>qa.game().time>=n,seconds,{timeout:seconds*9000});
    }
    await host.page.evaluate(()=>{
      const g=qa.game();
      const poring=g.spawnEnemy('poring',1,false,{x:g.player.x+80,y:g.player.y});
      g.killEnemy(poring);
      if(!g.dropsOut().poring?.[0])g.dropMystery(poring,0,0,null);
      g.nextBoss=g.script.bosses.length;
      g.spawnBoss('mastering',g.player.x+58,g.player.y);
      const boss=g.enemies.find(e=>e.def.id==='mastering'&&!e.dead);
      boss.hp=boss.maxHp=1e8;
    });
    for(const guest of players.filter(p=>p!==host))await guest.page.waitForFunction(()=>qa.game().enemies.some(e=>e.def.id==='mastering'&&!e.dead));
    await host.page.evaluate(full=>{
      const g=qa.game(),boss=g.enemies.find(e=>e.def.id==='mastering'&&!e.dead);
      if(full)boss.hp=25;else g.killEnemy(boss);
    },!!builds);
    await host.page.waitForFunction(()=>qa.game().closeAt>=0);
    for(const guest of players.filter(p=>p!==host))await guest.page.waitForFunction(()=>qa.game().mvpsKilled.includes('mastering'));
    await host.page.evaluate(()=>{const g=qa.game();g.closeAt=g.time});
    await a.page.locator('#go-server-loot [data-c="need"]').first().click();
    for(const b of players.slice(1))await b.page.locator('#go-server-loot [data-all="pass"]').click();
    const otherDrops=a.page.locator('#go-server-loot [data-all="pass"]');
    if(await otherDrops.isVisible())await otherDrops.click();
    for(const {page} of players){
      await page.locator('#btn-restart:not(:disabled)').click();
      await page.waitForFunction(()=>!!qa.lobby()?.myId);
    }
    for(const {page,user,context} of players){
      await page.waitForFunction(n=>qa.lobby()?.partyMembers().length===n,players.length);
      const response=await call(context,'GET','save',{headers:{'x-session':user.token}});
      const doc=(await response.json()).doc, char=JSON.parse(doc['characters.v1'])[0];
      assert.ok(char.mvpsDefeated.includes('mastering') && char.stagesCleared.includes('prontera'));
      assert.equal(char.record.wins,1);
    }
    if(builds)for(const p of players){
      assert.deepEqual(p.errors,[]);
      assert.equal(p.saves.length,0,'settlement must not upload skill damage');
    }
    await depart(players);
    console.log('PASS',players.length,'player city, expedition guide, reconnect, MVP clear, roll, save and second departure');
  } finally {
    if(driver)console.log(driver.traffic);
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>driver?.child.stdin.end());
