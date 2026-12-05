// Real shipped gallery scripts and real HTTP artwork; no mocked image responses.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.COFFEE_PLAYWRIGHT_MODULE||'../var/qa/node_modules/playwright');
const base=new URL(process.env.COFFEE_ART_URL||'http://127.0.0.1:18993/');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname));
const root=path.resolve(__dirname,'..');
fs.mkdirSync(path.join(root,'var'),{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1400,height:1000}}),errors=[],requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      if(new URL(response.url()).pathname.startsWith('/art/cards/'))requests.push({path:new URL(response.url()).pathname,status:response.status(),type:response.headers()['content-type']});
    });
    await page.goto(new URL('qa/gallery/cards',base).href);
    await page.waitForFunction(()=>window.artReady||window.artError);
    assert.equal(await page.evaluate(()=>window.artError),undefined);
    while(await page.locator('.more-assets').isVisible())await page.locator('.more-assets').click();
    assert.equal(await page.locator('.asset-tile').count(),119);
    await page.locator('img').evaluateAll(async images=>{
      for(const image of images)image.loading='eager';
      await Promise.all(images.map(image=>image.decode()));
      for(const image of images)if(!image.naturalWidth||!image.naturalHeight)throw Error('Empty artwork '+image.src);
    });
    assert.equal(await page.locator('img').count(),120);
    assert.equal(new Set(requests.map(r=>r.path)).size,110);
    assert.ok(requests.every(r=>r.status===200&&r.type.startsWith('image/png')));
    await page.screenshot({path:path.join(root,'var/card-art-gallery-verified.png'),fullPage:true});
    await page.locator('.asset-tile[data-id="4001"]').click();
    await page.locator('#editor[open]').waitFor();
    await page.locator('#edit-art img').evaluate(image=>image.decode());
    assert.ok(await page.locator('#edit-art img').evaluate(image=>image.naturalWidth>0));
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(root,'var/card-art-http-verification.json'),JSON.stringify({entries:119,uniqueImages:110,decodedImages:120,header:true,editorImage:true,realHttp:true,databaseUsed:false,imageFailures:requests.filter(r=>r.status!==200),errors},null,2));
    console.log('PASS 119 real gallery entries / 110 unique PNG HTTP responses; header, every card and editor artwork decode');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
