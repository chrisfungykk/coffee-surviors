"""Render each third job in the real mobile client on a loopback server.

Uses a synthetic, non-saving character. This verifies loading and posing rather
than gear eligibility or progression. The database and combat tests cover those.
"""
import json
import os
from pathlib import Path
import runpy
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
client=root/'client'
out=root/'var/phase3-roster'
out.mkdir(exist_ok=True,parents=True)
jobs=json.loads((root/'admin/third-jobs.json').read_bytes())['jobs']
book=json.loads((root/'admin/third-skills.json').read_bytes())['jobs']
server_class=runpy.run_path(str(root/'scripts/test-phase3-boss-ui.py'))['Local']

scene="""
window.showHero=async ({job,ids,gender})=>{
  if(W)cl();
  Gt.hide();
  const c={...OI(job.id),id:'dev',dev:true,name:'Mira',job:job.id,
    level:107,jobLevel:50,look:{gender,hair:1,hairColor:0,cloth:0},
    stats:{str:50,agi:40,vit:60,int:50,dex:60,luk:20},
    stagesCleared:['niflheim'],mvpsDefeated:[],record:{},slot:0,
    localThirdJob:{version:1,source:job.source,job:job.id,baseLevel:99,baseJobLevel:70,at:1797000000000}};
  for(const skill of ids)c.talents[job.id+'.3.'+skill]=1;
  Eo({muted:true,fxQuality:'high'});
  await YV(c,null,{...An},'splendide');
  const g=W;
  g.spawnHold=true;
  await g.world3d.whenReady();
  g.walk.updateFlow(g.player.x,g.player.y);
  g.expNext=1e9;
  g.grantSkills([...ids,...g.freshChoices().map(card=>card.id)]);
  const target=g.spawnEnemy('spl_naga',1,false,{x:g.player.x+84,y:g.player.y-113});
  target.hp=target.maxHp=1e9;
  g.rebuildGrid();
  if(job.id==='warlock')coffeeThirdState(g).spheres=4;
  g.touchMove={x:.25,y:.35};
  window.rosterStatus=()=>({slots:g.slots,job:g.classDef.id,elapsed:g.time,stage:g.stageId});
  return window.rosterStatus();
};
"""


def render():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(server_class,directory=client))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,
                has_touch=True,user_agent=p.devices['iPhone 13']['user_agent'],locale='zh-TW')
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda r:errors.append(r.url) if r.status>=400 and '/assets/' in r.url else None)
            bundle='build/main-B5fPZH1M.js'
            script=(client/bundle).read_text('utf8').replace('const r=z1.create(Es)',
                'window.rosterReady=true;const r=z1.create(Es)')+'\n'+scene
            page.route('**/'+bundle+'*',lambda r:r.fulfill(content_type='text/javascript',body=script))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('#login-gate-password').fill(os.environ['COFFEE_TEST_GATE'])
            page.locator('#login-gate-submit').tap()
            page.locator('#npc-options button').first.tap(timeout=60000)
            page.wait_for_function('window.rosterReady',timeout=120000)
            for i,job in enumerate(jobs):
                key=job['id']
                gender=job.get('gender') or ('m' if i%2==0 else 'f')
                state=page.evaluate('data=>showHero(data)',dict(job=job,gender=gender,ids=book[key]))
                assert state['job']==key and state['stage']=='splendide' and len(state['slots'])==7,state
                page.wait_for_function('rosterStatus().elapsed>0.65',timeout=45000)
                page.screenshot(path=out/(key+'.png'))
                if job.get('mountedBody'):
                    page.locator('#third-hud button').tap()
                    page.wait_for_timeout(300)
                    page.screenshot(path=out/(key+'-foot.png'))
                assert not errors,(key,errors[:6])
                print('PASS',key,gender,flush=True)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    render()
