"""Local-only mobile renderer smoke. No live account, service or persisted hero."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json
import os
import sys

root = Path(__file__).resolve().parents[1]
client = root / 'client'
out = root / 'var' / 'phase3-boss'
out.mkdir(parents=True,exist_ok=True)
bundle = 'build/main-B5fPZH1M.js'

# Appended only to this browser's response. Feed a synthetic no-save hero to
# the real stage launcher. Disable ordinary spawns to isolate the MVP.
smoke = """
window.shadowDeparture=()=>{
  const c={...OI('swordsman'),id:'dev',dev:true,name:'Mira',job:'swordsman',
    look:{gender:'f',hair:1,hairColor:0,cloth:0},stagesCleared:[],mvpsDefeated:[],record:{runs:0}};
  Gt.hide();
  EG(c,()=>{});
  const first=document.querySelector('#stg-list .stg-card.sel')?.dataset.i;
  ve('stages');
  Hg(c,'prontera');
  return first;
};
window.shadowSmoke=async (muted)=>{
  const c={...OI('rune_knight'),id:'dev',dev:true,name:'Mira',job:'rune_knight',
    level:107,jobLevel:50,look:{gender:'f',hair:1,hairColor:0,cloth:0},
    stats:{str:75,agi:50,vit:70,int:1,dex:60,luk:20},
    stagesCleared:['niflheim'],mvpsDefeated:[],record:{},slot:0,
    localThirdJob:{version:1,source:'lord_knight',job:'rune_knight',baseLevel:99,baseJobLevel:70,at:1797000000000}};
  const ids=['rk_dragonbreath','rk_sonicwave','rk_hundredspear','rk_ignitionbreak','rk_millenniumshield'];
  for(const skill of ids)c.talents['rune_knight.3.'+skill]=1;
  Eo({muted,fxQuality:'low'});
  await YV(c,null,{...An},'splendide');
  const g=W;
  g.spawnHold=true;
  await g.world3d.whenReady();
  g.walk.updateFlow(g.player.x,g.player.y);
  g.expNext=1e9;
  g.grantSkills([...ids,...g.freshChoices().map(card=>card.id)]);
  const boss=g.spawnBoss('nidhogg_shadow',g.player.x+110,g.player.y-108);
  const brain=g.bossBrains.get(boss);
  const cast=brain.cast.bind(brain);
  window.shadowFrames=[];
  brain.cast=(game,index,target)=>{
    cast(game,index,target);
    window.shadowFrames.push({index,time:game.time,hp:game.hp});
  };
  window.shadowState=()=>({slots:g.slots,attack:g.basicAttack,elapsed:g.time,
    hp:g.hp,frame:window.shadowFrames.at(-1),casts:window.shadowFrames.length,muted:Be.muted,
    bossHP:boss.hp,stage:g.stageId,job:g.classDef.id,worldMeter:g.hpBars.get(boss)?.g.visible});
  return window.shadowState();
};
"""


class Local(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_POST(self):
        self.rfile.read(int(self.headers.get('Content-Length','0')))
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/api/'):
            body = json.dumps({'settings':{},'revision':1,'ok':True}).encode()
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        try:
            super().do_GET()
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):
            pass

    def log_message(self,*args):
        pass


def capture(browser, agent, host, language, width, height, muted):
    context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,
        has_touch=True,user_agent=agent,locale=language,record_video_dir=out,
        record_video_size={'width':width,'height':height})
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:print(m.text[:260],flush=True) if m.type=='error' else None)
    page.add_init_script("localStorage.setItem('ro-survivors:settings',JSON.stringify({lang:'"+language+"'}))")
    script=(client/bundle).read_text('utf8')
    assert script.count('const r=z1.create(Es)')==1
    script=script.replace('const r=z1.create(Es)','window.shadowReady=true;const r=z1.create(Es)')+'\n'+smoke
    page.route('**/'+bundle+'*',lambda route:route.fulfill(content_type='text/javascript',body=script))
    success=False
    try:
        page.goto(host)
        page.locator('#login-gate-password').fill(os.environ['COFFEE_TEST_GATE'])
        page.locator('#login-gate-submit').tap()
        page.locator('#npc-options button').first.tap(timeout=45000)
        page.wait_for_function("window.shadowReady",timeout=120000)
        print('Game ready',language,flush=True)
        assert page.evaluate('shadowDeparture()')=='0'
        advanced=page.locator('#npc-text .diff-advanced')
        expect(advanced).to_be_visible()
        assert not advanced.evaluate('el=>el.open')
        advanced.locator('summary').tap()
        expect(advanced.locator('input').first).to_be_visible()
        advanced.locator('summary').tap()
        page.screenshot(path=out/(language+'-difficulty.png'))
        page.locator('#npc-options button').first.tap()
        status=page.evaluate('muted=>window.shadowSmoke(muted)',muted)
        print('Stage loaded',status,flush=True)
        assert len(status['slots'])==7 and status['attack'] not in status['slots'],status
        assert status['job']=='rune_knight' and status['stage']=='splendide'
        assert status['muted']==muted
        expect(page.locator('#skillbar .skill-slot:not(.basic)')).to_have_count(7)
        expect(page.locator('#boss-bar.shadow-encounter')).to_be_visible()
        assert page.evaluate("""()=>{
          const boss=document.querySelector('#boss-bar').getBoundingClientRect();
          const map=document.querySelector('#minimap').getBoundingClientRect();
          return boss.right < map.left;
        }""")
        for index in range(3):
            page.wait_for_function("""index=>{
              const s=window.shadowState();
              return s.frame?.index===index && s.elapsed-s.frame.time>1.15
            }""",arg=index,timeout=50000)
            assert page.evaluate('shadowState().worldMeter') is False
            assert page.locator('#boss-bar [data-shadow-cast]').get_attribute('data-shadow-cast')
            page.screenshot(path=out/(language+'-'+str(index)+'.png'))
            print(language,index,page.evaluate('shadowState()'),flush=True)
        assert not errors,errors
        success=True
    except Exception:
        print(page.locator('body').inner_text()[:450],errors,flush=True)
        page.screenshot(path=out/'failure.png')
        raise
    finally:
        video=page.video
        context.close()
        if success:
            video.save_as(out/(language+'.webm'))
        video.delete()


if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Local,directory=client))
    Thread(target=server.serve_forever,daemon=True).start()
    host='http://127.0.0.1:'+str(server.server_port)+'/'
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
            try:
                for spec in [('zh-TW',390,844,True),('en',844,390,False)]:
                    if '--portrait' in sys.argv and spec[0]=='en':
                        continue
                    capture(browser,p.devices['iPhone 13']['user_agent'],host,*spec)
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()
