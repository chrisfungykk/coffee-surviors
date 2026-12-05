// Exercise the shipped training dialogs in Chromium using the game's headless world.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const fixture=String.raw`
export const jobs=Object.keys(yc);
let practice;
export async function openPractice(job,spec){
  practice?.game.destroy(); practice?.dialog.remove();
  const character={id:'training-qa',name:'Training',job,talents:{},spec,jobLevel:40,level:40,levelRules:5,look:{gender:'m',hair:0,hairColor:0,cloth:0},equipped:{}};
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
`;
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await b.newPage({viewport:{width:1440,height:920}}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4500);
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url()),name=decodeURIComponent(u.pathname.slice(1));
      if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/client/build/main-hOcO6pzu.css"><link rel="stylesheet" href="/client/training.css"><body></body>'});
      const file=path.resolve(root,name);
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
      if(name==='native-engine.mjs'){
        return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')+fixture});
      }
      return r.fulfill({path:file,contentType:({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]??'application/octet-stream'});
    });
    await p.goto('http://localhost/');
    const jobs=await p.evaluate(async()=>{window.qa=await import('/native-engine.mjs');return qa.jobs});
    for(const job of jobs){
      await p.evaluate(job=>qa.openPractice(job),job);
      const panel=p.locator('dialog[open]');
      assert.equal(await panel.locator('[data-t]').count(),0);
      assert.equal(await panel.locator('h2').innerText(),'裝備與精鍊');
      await panel.getByRole('button',{name:'取消'}).click();
      await p.evaluate(()=>qa.openRewards());await p.getByRole('button',{name:'選擇升級技能'}).click();
      await p.locator('.coffee-run-picks button').first().click();assert.equal((await p.evaluate(()=>qa.outcome())).picks,1,job);
    }
    assert.deepEqual(errors,[]);console.log('PASS equipment dialog and level picks for',jobs.length,'jobs');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
