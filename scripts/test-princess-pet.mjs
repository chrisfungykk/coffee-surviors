// Verify Ms008 against the town avatar and keep legacy pet ownership.
// Pass --bake to regenerate the atlas and portrait with the native Pixi renderer.
import {createRequire} from 'node:module';
import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.COFFEE_PLAYWRIGHT_MODULE||'playwright');
const script=readFileSync('client/build/main-B5fPZH1M.js','utf8')+'\nexport {fc,Ta,tV,eV,aV,sV,aE,y5,M1,Aa,Wo,Eo,re,Tt,N_,yg,OI,Ia,_e,ww,Zn,Uu,cg,fg};';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
 const page=await browser.newPage();
 await page.route('**/*',route=>{
   const path=new URL(route.request().url()).pathname;
   const file=resolve('client',path.slice(1)||'index.html');
   if(path.endsWith('/main-B5fPZH1M.js'))return route.fulfill({contentType:'application/javascript',body:script});
   if(!file.startsWith(resolve('client')+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile())return route.fulfill({status:404});
   return route.fulfill({path:file});
 });
 await page.goto('http://localhost/',{waitUntil:'domcontentloaded'});
 const rendered=await page.evaluate(async()=>{
   const {re,fc,Ta,_e,tV,eV,aV,sV,aE,y5}=await import('/build/main-B5fPZH1M.js');
   if(!re.manifest)await re.load(()=>{});
   const avatar=new fc(_e(tV),await Ta(eV,aV,sV)),sprite=avatar.sprite;
   if(!sprite.sheets.shield||!sprite.sheets.headgear.length||!sprite.sheets.weapon)throw Error('Ms008 equipment missing');
   const app=new y5();
   await app.init({width:256,height:256,autoStart:false,antialias:false,backgroundAlpha:0,preference:'webgl',resolution:1});
   app.stage.addChild(sprite);sprite.position.set(128,192);
   const pad=document.createElement('canvas');pad.width=pad.height=256;
   const ctx=pad.getContext('2d',{willReadFrequently:true});
   const frames=[],actions={},tiles=[],unique=new Map();
   let left=1,top=1,height=0;
   for(const [action,pose] of [['idle',avatar.idleAction],['walk','walk']]){
     const dirs=[];
     sprite.play(pose);
     for(let dir=0;dir<8;dir++){
       sprite.dir=dir;
       const act=sprite.sheets.body.action(pose),count=act.dirs[dir].length,delay=act.delay;
       const indices=[];dirs.push(indices);
       actions[action]={delay,dirs,sounds:{}};
       for(let index=0;index<count;index++){
         sprite.time=(index+.5)*delay;sprite.refresh();app.render();
         ctx.clearRect(0,0,256,256);ctx.drawImage(app.canvas,0,0);
         const key=pad.toDataURL();
         if(unique.has(key)){indices.push(unique.get(key));continue}
         const pixels=ctx.getImageData(0,0,256,256).data;
         let x=256,y=256,right=-1,bottom=-1;
         for(let i=3;i<pixels.length;i+=4)if(pixels[i]){
           const px=(i>>>2)%256,py=i>>>10;x=Math.min(x,px);y=Math.min(y,py);
           right=Math.max(right,px);bottom=Math.max(bottom,py);
         }
         if(x<=0||y<=0||right===255||bottom===255||right<x)throw Error('Empty or cropped avatar');
         const w=right-x+1,h=bottom-y+1;
         if(left+w>=1024){left=1;top+=height+1;height=0}
         unique.set(key,frames.length);indices.push(frames.length);
         frames.push([left,top,w,h,128-x,192-y]);tiles.push(ctx.getImageData(x,y,w,h));
         left+=w+1;height=Math.max(height,h);
       }
     }
   }
   pad.width=1024;pad.height=top+height+1;
   tiles.forEach((tile,i)=>ctx.putImageData(tile,frames[i][0],frames[i][1]));
   const png=pad.toDataURL().split(',')[1];
   pad.width=tiles[0].width;pad.height=tiles[0].height;ctx.putImageData(tiles[0],0,0);
   return {png,portrait:pad.toDataURL().split(',')[1],definition:{image:'pet_ms008.png',frames,actions},source:{eV,aV,sV,aE}};
 });
 const {definition,source}=rendered;
 console.log(source,definition.frames.length,definition.actions.idle.dirs.map(a=>a.length),definition.actions.walk.dirs.map(a=>a.length));
 assert.equal(source.aE,'Ms008');
 const paths=['client/assets/sprites/pet_ms008.png','admin/ms008.png','client/assets/sprites/pet_ms008.json'];
 const assets=[Buffer.from(rendered.png,'base64'),Buffer.from(rendered.portrait,'base64'),Buffer.from(JSON.stringify(definition)+'\n')];
 if(process.argv.includes('--bake')){
   paths.forEach((f,i)=>writeFileSync(f,assets[i]));
 }else{
   paths.forEach((f,i)=>assert.ok(readFileSync(f).equals(assets[i]),'Sprite differs from NPC renderer: '+f));
 }
 const result=await page.evaluate(async()=>{
   const {M1,Aa,Wo,Eo,re,Tt,N_,yg,OI,Ia,_e,ww,Zn,Uu,cg,fg}=await import('/build/main-B5fPZH1M.js');
   Eo({lang:'zh-TW'});
   const id='npc_princess',name=Aa(id),sheet=Wo(id);
   if(!re.sheetInfo(sheet))await re.load(()=>{});
   await re.loadSheets([sheet]);
   const pet=new M1(id,0,0);
   pet.update(0.1,150,0);const follows=pet.moving&&pet.sprite.actionName==='walk'&&pet.x>-30;
   pet.update(0.1,pet.x,pet.y);const rests=pet.sprite.actionName==='idle';
   const image=new Image();image.src=Tt(sheet);await image.decode();
   const c={...OI('mage'),look:{gender:'m'},id:'pettest',job:'mage'};
   const collection={pets:{[id]:{intimacy:250,at:1,copies:1}}};
   cg(1);Uu({'pets.v1':JSON.stringify(collection)});ww(collection);
   const baseline=Ia(_e('mage'));yg(c).applyStats(baseline);
   c.pet=id;
   const effects=[250,1000].map(intimacy=>{
      collection.pets[id].intimacy=intimacy;ww(collection);
      const stats=Ia(_e('mage'));yg(c).applyStats(stats);
      return [stats.luk-baseline.luk,Number((stats.critChance-baseline.critChance).toFixed(4))];
   });
   const owned=Zn(c)===id&&fg(id)===id&&N_(collection).some(p=>p.id===id);
   const secret=!N_({pets:{}}).some(p=>p.id===id);
   return {name,sheet,owned,secret,effects,follows,rests,width:image.naturalWidth};
 });
 console.log(result);
 assert.equal(result.name,'Ms008');
 assert.equal(result.sheet,'pet_ms008');
 for(const dirs of Object.values(definition.actions).map(a=>a.dirs))assert.equal(dirs.length,8);
 assert.ok(result.width>0&&result.owned&&result.secret&&result.follows&&result.rests);
 assert.deepEqual(result.effects[0],[2,.005]);
 assert.deepEqual(result.effects[1],[3,.01]);
} finally {await browser.close()}
process.exit(0);
