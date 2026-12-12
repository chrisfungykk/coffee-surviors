"""Cross-release rehearsal on an isolated database with the application schema.

Run against 3.1, dump the test database, restore into a fresh test database,
then run against 3.2 there. Run with --off on a second DB pair for an explicit
override. This writes only disposable fixtures. No real login is required.
"""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import runpy
import secrets
import subprocess
import sys

from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
if os.getenv('COFFEE_ISOLATED_TEST') != '1':
    raise SystemExit('Requires COFFEE_ISOLATED_TEST=1')
import standalone as game
from scripts import phase3
from scripts import environment

OFF = '--off' in sys.argv
release = phase3.RELEASE
assert release in ('3.1', '3.2')
victory = runpy.run_path(str(ROOT / 'scripts/test-phase3-admission.py'))['victory']


def sample(job):
    js = """import {phase3Fixture} from './scripts/phase3-fixtures.mjs';
        console.log(JSON.stringify(phase3Fixture(process.argv[1],{cleared:true}).doc))"""
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js, job], cwd=ROOT))


def session(con, aid):
    raw = secrets.token_urlsafe(24)
    con.execute('INSERT INTO localro.sessions(token,account) VALUES(%s,%s)',
                (hashlib.sha256(raw.encode()).hexdigest(), aid))
    return raw


def promote(token, job, doc, rev):
    cid = json.loads(doc['characters.v1'])[0]['id']
    return game.dispatch('POST','thirdjob/choose',dict(char=cid, job=job, rev=rev),token)


def setup():
    with game.connect() as con:
        con.execute('CREATE TABLE phase3_rehearsal (job text PRIMARY KEY, aid bigint, before_doc jsonb, rev int)')
        flags = environment.read(con)['settings']['phase3']
        assert not flags
        if OFF:
            environment.update(con, {'phase3': {'second': False}}, game.RULES)
    for job in ['lord_knight', 'champion']:
        doc = sample(job)
        with game.connect() as con:
            aid = con.execute('INSERT INTO localro.accounts(name,password_hash,doc,rev) VALUES(%s,%s,%s,4) RETURNING id',
                ('upgrade'+secrets.token_hex(4),game.password_hash(secrets.token_urlsafe()),Jsonb(doc))).fetchone()['id']
            token = session(con, aid)
        if job == 'lord_knight':
            promote(token,'rune_knight',doc,4)
        else:
            assert game.dispatch('POST','thirdjob',{'char':'p3-champion'},token)['reason']=='waveDisabled'
        with game.connect() as con:
            con.execute('INSERT INTO phase3_rehearsal SELECT %s,id,doc,rev FROM localro.accounts WHERE id=%s',(job,aid))
    print('PASS 3.1 fixture prepared, explicit off', OFF)


def verify():
    with game.connect() as con:
        flags = environment.read(con)['settings']['phase3']
        assert flags == ({'second':False} if OFF else {})
        rows = con.execute('SELECT * FROM phase3_rehearsal ORDER BY job DESC').fetchall()
        assert len(rows)==2
    for row in rows:
        with game.connect() as con:
            token = session(con, row['aid'])
        def api(action, body, method='POST'):
            return game.dispatch(method,action,body,token)
        saved = api('save',{},'GET')
        assert saved['doc']==row['before_doc'] and saved['rev']==row['rev']
        cid = 'p3-'+row['job']
        if row['job']=='champion':
            preview=api('thirdjob',{'char':cid})
            if OFF:
                assert preview['reason']=='waveDisabled'
                continue
            assert preview['targets']==['sura']
            saved=promote(token,'sura',saved['doc'],saved['rev'])
        original=json.loads(saved['doc']['characters.v1'])[0]
        assert original['job']==('sura' if row['job']=='champion' else 'rune_knight')
        for stage in ['niflheim','splendide']:
            run=api('run',dict(char=cid,stage=stage,key=secrets.token_hex(12),sd=True))
            doc=asyncio.run(victory(saved['doc'],stage))
            with game.connect() as con:
                con.execute("UPDATE localro.runs SET started=now()-interval '665 seconds' WHERE id=%s AND account=%s",
                            (run['run'],row['aid']))
            data=dict(run=run['run'],doc=doc,rev=saved['rev'],wid=secrets.token_hex(12))
            once=api('save',data,'PUT')
            assert api('save',data,'PUT')==once
            saved=api('save',{},'GET')
        current=json.loads(saved['doc']['characters.v1'])[0]
        for key in ('job','equipped','talents','localThirdJob'):
            assert current[key]==original[key],key
        assert current['record']['runs']==original['record']['runs']+2
        assert current['exp']==original['exp']+250 and 'splendide' in current['stagesCleared']
    print('PASS restored 3.1 → 3.2, prior progress and override preserved, explicit off', OFF)


if __name__=='__main__':
    setup() if release=='3.1' else verify()
