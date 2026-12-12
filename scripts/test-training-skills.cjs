// Exercise the shipped training dialogs in Chromium using the game's headless world.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.COFFEE_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const {jobs}=require('../admin/talents.json');
const fixture=String.raw`
let practice;
export async function openPractice(job,lang){
  practice?.game.destroy(); practice?.dialog.remove();
  Be.lang=lang;
  const route=coffeeThirdJobs.find(j=>j.id===job);
  const character={id:'training-qa',name:'Training',job,talents:{},jobLevel:40,level:route?125:40,levelRules:5,look:{gender:route?.gender??'m',hair:0,hairColor:0,cloth:0},equipped:{}};
  if(route)character.localThirdJob={version:1,source:route.source,job,at:1796990400000,baseLevel:99,baseJobLevel:70};
  const doc={'characters.v1':JSON.stringify([character]),'account.v1':JSON.stringify({inventory:[],cards:{},materials:{},unlocks:[],kafra:0})};
  const base='/client/assets/maps/endless/',meta=await (await fetch(base+'map.json')).json();
  const map={...meta,walk:{w:meta.collision.w,h:meta.collision.h,mask:new Uint8Array(await (await fetch(base+meta.collision.file)).arrayBuffer())},warps:meta.warps??[],fires:[],lights:[],name:'endless',ambient:null};
  const game=nativeTower(doc,character.id,141,map);game.endless=null;
  const draft={...BI(character),inventory:[],cards:{}},dialog=document.createElement('dialog');dialog.className='coffee-training-dialog';document.body.append(dialog);
  practice={original:structuredClone(draft),draft,doc,game,dialog,startLevel:1,level:2,skillPicks:0,credit:{chests:0,gold:0},emptyChests:0};
  game.level=2;coffeeEditor(practice);
}
export function openRewards(companion){
  const g=practice.game;
  if(companion){
    g.grantSkills([companion]);const card=g.upgradeChoices().find(c=>c.id===companion);
    if(!card)throw Error('Missing companion upgrade '+companion);
    practice.offer={type:'skill',cards:[card]};
  }
  coffeeRunEditor(practice);
}
export function outcome(){const g=practice.game;return {picks:practice.skillPicks,slots:g.slots,passives:[...g.passiveRank]}}
export function trainingDialogs(){
  return [coffeeDpsBreakdown,coffeeTargetPresetDialog,coffeePetTrialDialog,coffeeExitPrompt].map(open=>{
    open(practice);
    const title=practice.dialog.querySelector('h2').textContent;
    coffeeResume(practice);
    return title;
  });
}
`;
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
   for(const [width,height,lang] of [[390,844,'zh-TW'],[844,390,'en']]){
    const p=await b.newPage({viewport:{width,height},locale:lang,isMobile:true,hasTouch:true,
      userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/123.0.0.0 Mobile Safari/537.36'}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url()),name=decodeURIComponent(u.pathname.slice(1));
      if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/client/build/main-hOcO6pzu.css"><link rel="stylesheet" href="/client/training.css"><body></body>'});
      const file=path.resolve(root,name);
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
      if(name==='native-engine.mjs'){
        return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')+fixture});
      }
      return r.fulfill({path:file,contentType:({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]??'application/octet-stream'});
    });
    await p.goto('http://localhost/');
    await p.evaluate(async()=>{window.qa=await import('/native-engine.mjs')});
    for(const {id:job,rank} of jobs){
      await p.evaluate(([job,lang])=>qa.openPractice(job,lang),[job,lang]);
      const panel=p.locator('dialog[open]');
      assert.equal(await panel.locator('[data-t]').count(),0);
      assert.equal(await panel.locator('h2').innerText(),lang==='en'?'Equipment and refining':'裝備與精鍊');
      await panel.getByRole('button',{name:lang==='en'?'Cancel':'取消'}).tap();
      if(job==='rune_knight')assert.deepEqual(await p.evaluate(()=>qa.trainingDialogs()),lang==='en'
        ? ['DPS by skill','Targets','Try a pet during training','Leave training?']
        : ['技能 DPS 明細','測試目標設定','試裝寵物（離開後復原）','離開傷害測試副本']);
      await p.evaluate(()=>qa.openRewards());
      assert.equal(await panel.locator('.coffee-run-loadout').first().locator('li').count(),rank+3,job);
      const select=panel.getByRole('button',{name:lang==='en'?'Pick a skill':'選擇升級技能',exact:true});
      assert.ok((await select.boundingBox()).height>=44,job);
      await select.tap();
      const first=p.locator('.coffee-run-picks button').first();
      assert.ok((await first.boundingBox()).height>=44,job);
      assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),job+' panel overflow');
      if(job==='rune_knight'){
        await first.evaluate(el=>el.scrollIntoView({block:'center'}));
        await p.screenshot({path:path.join(root,'var','training-'+lang+'.png')});
        await first.focus();await p.keyboard.press('Enter');
      }else await first.tap();
      assert.equal((await p.evaluate(()=>qa.outcome())).picks,1,job);
    }
    assert.deepEqual(errors,[]);console.log('PASS',lang,width,height,'equipment dialog, skill slots and level picks for',jobs.length,'jobs');
    await p.close();
   }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
