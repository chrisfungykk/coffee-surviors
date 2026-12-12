// Real HTTP stage denial. Exercise the bundled plaza callback and HUD using
// simulated party and combat events without running an entire second client.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {chromium} = require(process.env.COFFEE_PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname,'..');
const url = new URL(process.env.COFFEE_UI_URL);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(process.env.COFFEE_ISOLATED_TEST,'1');
const fixture = String.raw`
const hud={};
export function hint(current){
  coffeeSurvivalHint(hud,{state:'playing',level:1,exp:0,hp:85,stats:{maxHp:100},
    pickups:[{kind:'gem_blue'}],...current});
}
export function party(name){
  const log=[];
  const plaza={party:{setCheck:value=>log.push(value)},closeTripAsk(){log.push('closed')},
               chat:{system:text=>log.push(text)}};
  mU.prototype.onPartyCheckEnd.call(plaza,'stage',name,{missing:['gs','equipment'],gs:639,requiredGs:640});
  return log;
}
export async function deny(identity,lang){
  Be.lang=lang;
  se=identity;
  cg(se.id);
  Uu(se.doc);
  Ua(se.id,{sent:JSON.stringify(se.doc),rev:se.rev});
  const {admission}=await Z4('splendide',false,1,0,JSON.parse(se.doc['characters.v1'])[0].id);
  if(!admission)throw Error('Expected a stage refusal');
  coffeeShowStageRejection(admission);
  const meta=Kt(se.id);
  return {missing:admission.missing,run:meta.run,runKey:meta.runKey,runStage:meta.runStage};
}
`;
const source = fs.readFileSync(path.join(root,'native-engine.mjs'),'utf8') + fixture;
const html = fs.readFileSync(path.join(root,'client/index.html'),'utf8');
const panel = (id,end) => html.slice(html.indexOf('<div id="'+id+'"'),html.indexOf(end,html.indexOf('<div id="'+id+'"')));
const testPage = '<!doctype html><html class="touch"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<link rel="stylesheet" href="/build/main-hOcO6pzu.css"><link rel="stylesheet" href="/mobile.css"><body>'+
  panel('hud','<div id="buffs"').replace('class="hidden"','').replace('劍士','<span>Player</span> <small>Mage</small>')+'</div>'+
  panel('npc-dialog','<div class="btn-row pad" id="npc-options"')+
  '<div class="btn-row pad" id="npc-options"></div></div></div></body></html>';

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    for(const [width,height,lang] of [[390,844,'zh-TW'],[844,390,'en']]){
      const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,locale:lang});
      const errors=[],replies=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(new URL(r.url()).pathname==='/api/run')replies.push(r.status())});
      await page.route('**/feedback-test',r=>r.fulfill({contentType:'text/html',body:testPage}));
      await page.route('**/native-engine.mjs',r=>r.fulfill({contentType:'text/javascript',body:source}));
      await page.route('**/client/build/*',r=>r.continue({url:r.request().url().replace('/client/build/','/build/')}));
      await page.goto(new URL('/feedback-test',url).href);
      const doc = require('../var/starter-projections.json')[0].after;
      const account = await page.request.post(new URL('/api/register',url).href,{data:{
        name:'p3fb'+crypto.randomBytes(5).toString('hex'),password:crypto.randomBytes(12).toString('hex'),doc}});
      assert.equal(account.status(),200);
      const result = await page.evaluate(async ([identity,lang])=>{
        window.qa=await import('/native-engine.mjs');
        return qa.deny(identity,lang);
      },[await account.json(),lang]);
      assert.deepEqual(replies,[403]);
      assert.deepEqual([result.run,result.runKey,result.runStage],[undefined,undefined,undefined]);
      assert.deepEqual(result.missing,['thirdJob','niflheim','gs']);
      const text=page.locator('#npc-text'), close=page.locator('#npc-options button');
      assert.match(await text.innerText(),lang==='en'?/third job.*Niflheim.*640/:/三轉.*尼芙菲姆.*640/);
      await close.tap();
      const log=await page.evaluate(()=>qa.party('<b>Rin</b>'));
      assert.deepEqual(log,[null,'closed',await text.innerText()]);
      assert.match(log[2],/<b>Rin<\/b>.*639 \/ 640/);
      assert.equal(await text.locator('b').count(),0);
      await page.screenshot({path:path.join(root,'var','feedback-party-'+lang+'.png')});
      await close.tap();
      const header=page.locator('#hud-name');
      for(const [data,expected] of [
        [{time:1},lang==='en'?'Collect EXP gems':'靠近寶石拾取 EXP'],
        [{time:2,exp:1},lang==='en'?'EXP collected':'已拾取 EXP'],
        [{time:3,exp:1,hp:19},lang==='en'?'Low HP · Dodge!':'HP 低，先閃避'],
        [{time:6,exp:1},'Player Mage']
      ]){
        await page.evaluate(data=>qa.hint(data),data);
        assert.equal((await header.innerText()).trim(),expected);
        assert.ok(await header.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        if(data.hp)await page.screenshot({path:path.join(root,'var','feedback-hp-'+lang+'.png')});
      }
      assert.deepEqual(errors,[]);
      console.log('PASS',lang,width,height,'solo 403, party feedback, EXP prompt and low health');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
