// Real rendering and original start/save/finish paths; disposable service only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.COFFEE_PLAYWRIGHT_MODULE||'../var/qa/node_modules/playwright');
const root=path.resolve(__dirname,'..'),url=process.env.COFFEE_UI_URL;
assert.ok(url&&process.env.COFFEE_ISOLATED_TEST==='1');
const phones=[
  {viewport:{width:390,height:844},locale:'zh-TW',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'},
  {viewport:{width:844,height:390},locale:'en',userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/123.0.0.0 Mobile Safari/537.36'}
];
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});const results=[];try{
 for(const phone of phones){
 const lang=phone.locale;
 const fixture=structuredClone(JSON.parse(fs.readFileSync(path.join(root,'var/starter-projections.json'),'utf8')).find(x=>x.job==='mage'&&x.gender==='m').after);const chars=JSON.parse(fixture['characters.v1']);chars[0].level=99;chars[0].jobLevel=50;chars[0].record={runs:0,wins:0,totalKills:0,bestTime:0,bestLevel:0,bestKills:0,totalTime:0};chars[0].stagesCleared=[];chars[0].mvpsDefeated=[];fixture['characters.v1']=JSON.stringify(chars);if(process.env.COFFEE_UI_INCENSE==='1'){const a=JSON.parse(fixture['account.v1']);a.materials['7555']=2;fixture['account.v1']=JSON.stringify(a);}
 const credentials={name:'stageui'+crypto.randomBytes(4).toString('hex'),password:crypto.randomBytes(16).toString('hex')};
 const setup=await browser.newContext();const registered=await setup.request.post(new URL('/api/register',url).href,{data:{...credentials,doc:fixture}});assert.equal(registered.status(),200);const identity=await registered.json();await setup.close();
 const source=fs.readFileSync(path.join(root,'client/build/main-B5fPZH1M.js'),'utf8')+'\nexport const coffeeStageUI={char:()=>js()[0],start:Zi,finish:Pc,game:()=>W,save:Ys,wait:a1,light:uT,doc:Jc,meta:()=>Kt(se.id)};';
 // Expeditions and Tower need their own eligible characters and entry flows.
 const ordinary=Object.keys(JSON.parse(fs.readFileSync(path.join(root,'client/rules.json'),'utf8')).stages)
   .filter(id=>!['endless','niflheim','splendide'].includes(id));
 const stages=process.env.COFFEE_UI_STAGES?.split(',')??ordinary;
 assert.ok(stages.length&&stages.every(stage=>ordinary.includes(stage)),'Expected an ordinary, arena or story stage');
 for(const stage of stages){const context=await browser.newContext({...phone,isMobile:true,hasTouch:true});const page=await context.newPage(),errors=[],bad=[],consoleErrors=[];try{page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleErrors.push(m.text())});
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push({path:new URL(r.url()).pathname,status:r.status()})});
  await page.addInitScript(lang=>localStorage.setItem('ro-survivors:settings',JSON.stringify({lang})),lang);
  await page.addLocatorHandler(page.getByRole('button',{name:/^(現在不要|Not now)$/}),b=>b.tap());
  await page.route('**/build/main-B5fPZH1M.js',r=>r.fulfill({contentType:'text/javascript',body:source}));
  await page.goto(url);
  await page.locator('#login-gate-password').fill('1234');
  await page.locator('#login-gate-submit').tap();
  await page.getByRole('button',{name:lang==='en'?'I have an account':'我已有帳號',exact:true}).tap();
  await page.locator('#sp-login [name=username]').fill(credentials.name);
  await page.locator('#sp-login [name=password]').fill(credentials.password);
  const loggedIn=page.waitForResponse(r=>r.url().endsWith('/api/login'));
  await page.locator('#sp-login button[type=submit]').tap();
  assert.equal((await loggedIn).status(),200);
  await page.evaluate(async()=>{window.coffeeStageUI=(await import('/build/main-B5fPZH1M.js')).coffeeStageUI});
  await page.waitForFunction(()=>{const b=document.getElementById('sp-play');return b&&((!b.disabled&&!/載入|Loading/i.test(b.textContent))||b.textContent.includes('無法'))},{},{timeout:45000});
  if((await page.locator('#sp-play').textContent()).includes('無法'))throw new Error('Asset preload failed');let incenseFirst=null;const incenseRequests=[];if(process.env.COFFEE_UI_INCENSE==='1'){await page.evaluate(()=>coffeeStageUI.light(true));await page.route('**/api/run',async route=>{const body=route.request().postDataJSON();incenseRequests.push(body);if(!incenseFirst){const r=await route.fetch();assert.equal(r.status(),200);incenseFirst=await r.json();return route.abort('failed')}return route.continue()});}
  const requested=page.waitForResponse(r=>r.url().endsWith('/api/run')&&r.request().method()==='POST',{timeout:30000});await page.evaluate(stage=>{window.stageStart=coffeeStageUI.start(coffeeStageUI.char(),undefined,undefined,stage)},stage);const reply=await requested;assert.equal(reply.status(),200,stage+' run');if(process.env.COFFEE_UI_INCENSE==='1'){const response=await reply.json();assert.equal(response.used,1);assert.equal(incenseRequests.length,2);assert.deepEqual(incenseRequests[0],incenseRequests[1]);assert.equal(response.run,incenseFirst.run);assert.equal(JSON.parse(await page.evaluate(()=>coffeeStageUI.doc()['account.v1'])).materials['7555'],1);await page.evaluate(()=>coffeeStageUI.save());const confirmed=await page.request.get(new URL('/api/save',url).href,{headers:{'x-session':identity.token}});assert.equal(confirmed.status(),200);assert.equal(JSON.parse((await confirmed.json()).doc['account.v1']).materials['7555'],1);console.log('PASS incense consumed once, lost entry reply replayed, material projection saved');}
  await page.waitForFunction(()=>!!coffeeStageUI.game(),{},{timeout:45000});await page.waitForTimeout(800);const state=await page.evaluate(()=>({stage:coffeeStageUI.game().stageId,state:coffeeStageUI.game().state,hp:coffeeStageUI.game().hp,player:!!coffeeStageUI.game().player}));assert.equal(state.stage,stage);assert.ok(state.player&&Number.isFinite(state.hp));
  assert.ok(await page.evaluate(()=>navigator.maxTouchPoints>0&&document.documentElement.scrollWidth<=innerWidth+1));
  if(['prontera','prt_castle','mvp_arena'].includes(stage))await page.screenshot({path:path.join(root,'var/gameplay-ui-'+stage+'-'+lang+'.png')});
  await page.evaluate(()=>{const g=coffeeStageUI.game();g.player.dead=false;g.hp=g.stats.maxHp;g.state='paused';coffeeStageUI.finish(false,true)});
  await page.waitForFunction(()=>!coffeeStageUI.meta().claim&&!coffeeStageUI.meta().late,{},{timeout:30000});assert.deepEqual(errors,[],stage+' page exceptions');assert.deepEqual(bad,[],stage+' failed requests');results.push({lang,stage,result:'PASS',state});console.log('PASS rendered entry/abandon/save',lang,stage);
 }catch(e){results.push({lang,stage,result:'FAIL',error:e.message,errors,bad});console.error('FAIL',lang,stage,JSON.stringify({message:e.message,errors,bad,consoleErrors}));await page.screenshot({path:path.join(root,'var/gameplay-ui-failed-'+stage+'-'+lang+'.png')});fs.writeFileSync(path.join(root,'var/gameplay-ui-partial.json'),JSON.stringify(results,null,2));}finally{await context.close()}}
 }
 fs.writeFileSync(path.join(root,'var/gameplay-ui-results.json'),JSON.stringify(results,null,2));assert.ok(results.every(x=>x.result==='PASS'),'Stage rendering/entry failures');console.log('PASS '+results.length+' selected ordinary/story/arena rendered entries');
}finally{await browser.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
