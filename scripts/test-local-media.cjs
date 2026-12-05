// Run shipped touch handlers, audio nodes and sprite decoding in an isolated Chrome page.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.COFFEE_PLAYWRIGHT_MODULE||'../var/qa/node_modules/playwright');
const root=path.resolve(__dirname,'../client');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  try{
    const page=await browser.newPage({viewport:{width:800,height:600},hasTouch:true});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='coffee.test')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<meta charset=utf-8><div id="surface" style="position:fixed;inset:0;touch-action:none"></div>'});
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    await page.goto('http://coffee.test/');
    const result=await page.evaluate(async()=>{
      const {eQ:Touch,cU:sound,e:prefs,cL:assets}=await import('/build/soul_linker-JI7_ZzFw.js');
      const manifest=await (await fetch('/assets/manifest.json')).json();
      const sheets=Object.values(manifest.characters.bodies).flatMap(job=>Object.values(job).map(s=>s.json));
      for(const gear of Object.values(manifest.equipment.headgear).slice(0,3))sheets.push(...Object.values(gear));
      for(const name of sheets){
        const url='/assets/'+name, data=await (await fetch(url)).json(),img=new Image();
        img.src=new URL(data.image,new URL(url,location.href));await img.decode();
        for(const [x,y,w,h] of data.frames)if(x<0||y<0||x+w>img.width||y+h>img.height)throw Error('Frame outside atlas '+name);
      }
      assets.bgm.set('field','/assets/'+manifest.bgm.field);assets.sounds.set('poring_move','/assets/'+manifest.sounds.poring_move);
      prefs.master=1;prefs.sfx=1;prefs.music=1;sound.unlock();sound.music('field');
      const buffer=await sound.loadBuffer('poring_move');if(!buffer?.duration)throw Error('No effect audio');
      await sound.bgmEl.play();sound.play('poring_move');const gain=sound.channels.get('sfx').gain.value,volume=sound.bgmEl.volume;
      prefs.sfx=.5;prefs.music=.5;sound.applyVolumes();
      if(!(gain>0&&volume>0&&Math.abs(sound.channels.get('sfx').gain.value-gain*.5)<1e-6&&sound.bgmEl.volume===volume*.5))throw Error('Volume mismatch');
      window.motion={x:0,y:0};new Touch(document.getElementById('surface'),{move:motion,rotateBy(){},zoomBy(){},tap(){}});
      return sheets.length;
    });
    const cdp=await page.context().newCDPSession(page);
    for(const [type,x] of [['touchStart',90],['touchMove',160]]){
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[{x,y:420}]});
    }
    assert.ok(await page.evaluate(()=>motion.x>.5));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.deepEqual(await page.evaluate(()=>motion),{x:0,y:0});
    console.log('PASS touch movement and release, music and sound effect gain, decoded sprite sheets:',result);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
