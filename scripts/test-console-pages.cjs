// Exercise the shipped pages in Chrome with an isolated catalog and save endpoint.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path');
const env=JSON.parse(execFileSync('node',['scripts/native-ledger.mjs'],{
  input:'{"doc":{},"body":{"op":"adminCatalog"}}', maxBuffer:8*1024*1024
}));
const pages={gearbook:'gearLibrary',cardbook:'cardLibrary',petbook:'petLibrary',mobbook:'monsterLibrary',refine:'refine',difficulty:'difficulty'};
env.revision=0;
env.settings={gearLibrary:{},cardLibrary:{},petLibrary:{},monsterLibrary:{},stages:{},stageMonsters:{},refine:{},difficulty:null};
env.refineDefault=[100,100,100,100,90,80,60,40,30,20];
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage(),errors=[],writes=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async r=>{
      const p=new URL(r.request().url()).pathname;
      if(p.startsWith('/console/'))return r.fulfill({path:'admin/index.html'});
      if(p.startsWith('/assets/'))return r.fulfill({path:path.join('admin',path.basename(p))});
      if(p==='/api/session')return r.fulfill({json:{username:'test'}});
      if(p==='/api/environment'){
        if(r.request().method()==='POST'){
          const {changes,revision}=r.request().postDataJSON();
          assert.equal(revision,env.revision++);
          writes.push(changes);
          Object.assign(env.settings,changes);
        }
        return r.fulfill({json:env});
      }
      return r.fulfill({status:204});
    });
    for(const [key,setting] of Object.entries(pages)){
      await page.goto('http://localhost/console/'+key);
      await page.locator('#console').waitFor();
      const nav=await page.locator('nav a').evaluateAll(a=>a.map(e=>e.pathname.split('/').pop()));
      assert.deepEqual(nav.sort(),[...Object.keys(pages),'dashboard','share','broadcast','patches','players'].sort());
      await page.locator('[data-page="'+key+'"] .asset-tile').first().click();
      await page.locator('#editor[open]').waitFor();
      const field=key==='refine'||key==='difficulty'?'input[type=number]':'input:not([type]),input[type=text]';
      await page.locator('#edit-body').locator(field).first().fill(key==='refine'?'88':key==='difficulty'?'3':'測試項目');
      await page.locator('#edit-confirm').click();
      await page.locator('#editor').waitFor({state:'hidden'});
      assert.ok(setting in writes.at(-1),key);
      console.log('PASS',key);
    }
    assert.deepEqual(errors,[]);
    assert.equal(writes.length,6);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
