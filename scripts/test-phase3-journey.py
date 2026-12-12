"""Real third-job promotion and early settlement on an isolated, loopback server.

Use the isolated web container on 127.0.0.1:18787. Set PHASE3_WEB to override
its Docker name. Run with --checkpoint to settle a saved run from the plaza.
Playwright serves static assets from this same checkout for slow bind mounts.
"""
import os
import sys
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, json
checkpoint='--checkpoint' in sys.argv
second='--second' in sys.argv
lang='en' if second else 'zh-TW'
target='sura' if second else 'rune_knight'
root=Path('var/mentor-second' if second else 'var/mentor-checkpoint' if checkpoint else 'var/mentor')
root.mkdir(exist_ok=True,parents=True)
host='http://127.0.0.1:18787/'
seed="""
import os
if os.getenv("COFFEE_ISOLATED_TEST")!="1":raise SystemExit("Disposable container required")
import standalone as app,json,secrets
from psycopg.types.json import Jsonb
data=json.load(open('scripts/fixtures/phase3/legacy.json'))
s=data['samples']['ready']
if 'niflheim' not in s['character']['stagesCleared']:
    s['character']['stagesCleared'].append('niflheim')
login=dict(name='ph3'+secrets.token_hex(4),password=secrets.token_hex(12))
reg=app.dispatch('POST','register',{**login,'doc':{}},'')
app.dispatch('POST','logout',{},reg['token'])
doc={'characters.v1':json.dumps([s['character']]),'account.v1':json.dumps(data['accounts'][s['loadout']])}
import sys
if sys.argv[-1]=='sura':
    import subprocess
    js="import {phase3Fixture} from './scripts/phase3-fixtures.mjs';console.log(JSON.stringify(phase3Fixture('champion',{cleared:true}).doc))"
    doc=json.loads(subprocess.check_output(['node','--input-type=module','-e',js]))
invested=json.loads(doc['characters.v1'])[0]['talents']
with app.connect() as con:con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(Jsonb(app.valid_doc(doc)),reg['id']))
print(json.dumps(dict(login,invested=invested)))
"""
login=json.loads(subprocess.check_output(['docker','exec',os.getenv('PHASE3_WEB','coffee-p3-mentor'),'python','-c',seed,target]))
with sync_playwright() as p:
    b=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page=b.new_page(viewport={'width':844,'height':390} if second else {'width':390,'height':844},is_mobile=True,has_touch=True,locale=lang,user_agent=p.devices['iPhone 13']['user_agent'])
    page.add_init_script("localStorage.setItem('ro-survivors:settings',JSON.stringify({lang:'"+lang+"'}))")
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda e:e.accept())
    page.add_locator_handler(page.locator('#acc-decline'),lambda el:el.tap())
    page.add_locator_handler(page.get_by_role('button',name=('Not now' if second else '現在不要'),exact=True),lambda el:el.tap())
    page.on('response',lambda r:errors.append((r.status,urlparse(r.url).path)) if r.status>=400 else None)
    def shot(tag):
        page.wait_for_timeout(700)
        page.screenshot(path=root/(tag+'.png'))
        print(tag,errors,flush=True)
    try:
        page.route('**/build/main-B5fPZH1M.js',lambda r:r.fulfill(content_type='text/javascript',body=Path('client/build/main-B5fPZH1M.js').read_text('utf8')+'\nwindow.p3={char:()=>js()[0],start:Zi,game:()=>W,save:Ys,meta:()=>Kt(se.id),pause:_c,checkpoint:Ah,review:j3,leave:Ws,doc:Jc};'))
        def asset(route):
            f=(Path('client')/unquote(urlparse(route.request.url).path).lstrip('/')).resolve()
            if f.is_relative_to(Path('client/assets').resolve()) and f.is_file():
                route.fulfill(path=f)
            else:route.continue_()
        page.route('**/assets/**',asset)
        page.goto(host)
        page.locator('#login-gate-password').fill('1234')
        page.locator('#login-gate-submit').tap()
        page.locator('#npc-options button').first.tap(timeout=90000)
        page.locator('#sp-login [name=username]').fill(login['name'])
        page.locator('#sp-login [name=password]').fill(login['password'])
        page.locator('#sp-login button[type=submit]').tap()
        page.locator('#sp-play').tap(timeout=180000)
        page.locator('#acc-decline').wait_for(state='hidden')
        shot('roster')
        page.get_by_text('Mira',exact=True).first.tap()
        page.get_by_role('button',name=('Play' if second else '開始遊戲'),exact=True).tap()
        page.wait_for_timeout(1500)
        shot('plaza')
        page.get_by_text('Ms008',exact=True).wait_for(timeout=90000)
        page.wait_for_timeout(1500)
        shot('captain')
        page.locator('.p3-talk').filter(has_text=('Third Job Mentor' if second else '三轉導師')).tap()
        page.get_by_text(('Review changes' if second else '查看轉職內容'),exact=True).wait_for(timeout=90000)
        shot('eligible')
        page.get_by_text(('Review changes' if second else '查看轉職內容'),exact=True).tap()
        shot('confirm')
        page.locator('#npc-options button').first.tap()
        page.get_by_text(('Review changes' if second else '查看轉職內容'),exact=True).tap()
        def lose(route):
            r=route.fetch()
            assert r.ok, r.status
            route.abort('failed')
        page.route('**/api/thirdjob/choose',lose,times=1)
        page.locator('#npc-options button').last.tap()
        page.get_by_text(('View character' if second else '查看角色'),exact=True).wait_for(timeout=60000)
        shot('success')
        page.get_by_text(('View character' if second else '查看角色'),exact=True).tap()
        shot('sheet')
        c=page.evaluate('()=>p3.char()')
        assert c['job']==target and c['jobLevel']==1 and c['talents']==login['invested']
        page.get_by_role('button',name=('Back to Prontera' if second else '返回普隆德拉'),exact=True).tap()
        page.locator('.p3-talk').filter(has_text=('Expedition Captain' if second else '遠征隊長')).tap()
        stage=page.locator('#stg-list .stg-card').filter(has_text=('Splendide' if second else '斯普倫迪德'))
        stage.tap()
        details=page.locator('#stg-detail').inner_text()
        assert '640' in details
        assert page.locator('#stg-detail .p3-conditions .stg-req.ok').count()==3
        assert ("Nidhoggur's Shadow" if second else "尼德霍格的影子") in page.locator('.stg-banner-text').inner_text()
        if not second:
            for name in ['龍蠅','坦尼獅','舞獅']:
                assert name in details,details
        shot('stage')
        page.locator('#stg-go').tap()
        page.locator('#npc-text .diff').wait_for()
        shot('difficulty')
        page.locator('#npc-options button.primary').tap()
        page.wait_for_function('()=>p3.game()?.time>0.4',timeout=90000)
        assert page.evaluate("()=>p3.game().stageId==='splendide'")
        shot('meadow')
        if not second:
            assert page.evaluate('()=>p3.game().third.mounted')
            page.locator('#third-hud button').tap()
            assert not page.evaluate('()=>p3.game().third.mounted')
            shot('foot')
        page.wait_for_function("()=>p3.game().kills>0 || p3.game().state!=='playing'",timeout=60000)
        page.locator('#touch-ui .tc-pause').tap()
        shot('paused')
        if checkpoint:
            page.locator('#btn-quit').tap()
            page.wait_for_function('()=>!p3.game()&&p3.checkpoint(p3.char().id)')
            page.wait_for_selector('#lobby-ui:not(.hidden)')
            page.locator('#loading').wait_for(state='hidden')
            page.evaluate('()=>p3.review(p3.char())')
            page.locator('#npc-options button').first.wait_for()
            shot('checkpoint')
            page.locator('#npc-options button').first.tap()
        else:
            page.locator('#btn-endrun').tap()
            page.locator('#npc-options button').first.tap()
            page.locator('#btn-endrun').tap()
        shot('preview')
        assert 'Base EXP' in page.locator('#npc-text').inner_text()
        with page.expect_response(lambda r:r.url.endswith('/api/op') and r.request.post_data_json.get('op')=='loot',timeout=90000) as op:
            page.locator('#npc-options button').last.tap()
        assert op.value.ok, op.value.text()[:100]
        result=op.value.json()
        char=json.loads(result['doc']['characters.v1'])[0]
        assert char['job']==target and char['record']['runs']==c['record']['runs']+1
        assert char['exp']>0 and char['talents']==c['talents'],char['exp']
        page.wait_for_function('()=>!p3.meta().claim&&!p3.meta().late')
        shot('settled')
        page.reload()
        page.wait_for_function("job=>window.p3&&p3.char()?.job===job",arg=target,timeout=120000)
        assert page.evaluate('()=>p3.char().exp')==char['exp']
        assert not page.evaluate('()=>p3.checkpoint(p3.char().id)')
        assert not errors,errors
        print('PASS promotion recovery, early settlement, reload',char['exp'])
    except Exception:
        shot('failure')
        print(page.locator('body').inner_text()[-500:])
        raise
    finally:
        b.close()
