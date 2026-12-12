"""Loopback HTTP + PostgreSQL imports. Use COFFEE_ISOLATED_TEST=1 and a
disposable DATABASE_URL inside the web container to avoid Docker Compose.
"""
import concurrent.futures,copy,hashlib,importlib.util,json,os,secrets,subprocess,sys,tempfile,threading,time,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request,urlopen
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from transfer_archive import parse_archive,ArchiveError
from scripts import phase3
spec=importlib.util.spec_from_file_location('transfer_ui',ROOT/'scripts/transfer-ui.py');ui=importlib.util.module_from_spec(spec);spec.loader.exec_module(ui)
ISOLATED = os.environ.get('COFFEE_ISOLATED_TEST') == '1'
FIXTURES = json.loads((ROOT/'scripts/fixtures/phase3/legacy.json').read_bytes())

def save_doc(chars, account=None):
    return {'characters.v1':json.dumps(chars), 'account.v1':json.dumps(account or {'inventory':[], 'cards':{}})}

def export_doc(doc):
    return json.loads(subprocess.check_output(
        ['node','scripts/test-transfer-exporter.mjs','--archive'], cwd=ROOT,
        input=json.dumps(doc).encode()))

def third_job(jid='rune_knight'):
    route = phase3.THIRD_JOBS[jid]
    marker = dict(version=1, source=route['source'], job=jid, baseLevel=99, baseJobLevel=70, at=1796990400000)
    return dict(job=jid, level=150, jobLevel=50, localThirdJob=marker)

def mixed_account():
    samples = FIXTURES['samples']
    source = samples['ready']['character']
    knight = dict(source, id='knight', job='knight', jobLevel=50, talents={}, equipped={})
    for field in ('localRebirth','rebirthCount','spec'):
        knight.pop(field)
    legacy = dict(knight, id='legacy', job='swordsman', promotion='knight')
    legacy.pop('localSecondJob')
    advanced = dict(source, id='rune', equipped={'head_mid':'t5-qa'}, **third_job())
    advanced['talents'] = {**source['talents'], 'rune_knight.0.p0':5}
    account = copy.deepcopy(FIXTURES['accounts'][samples['ready']['loadout']])
    account['inventory'].append(dict(uid='t5-qa', itemId=2212, tier=5, ilvl=100, src='nidhogg_shadow',
                                     quality=0, affixes=[], cards=[]))
    ninja = dict(samples['ninja']['character'], jobLevel=70, equipped={})
    roster = [legacy, knight, source, ninja, advanced]
    return save_doc([dict(c, slot=i, name=f'Mira{i}') for i,c in enumerate(roster)], account)

def start_isolated(cls):
    """Replace only the Compose transport. Run the real importer, backup and web server."""
    from aiohttp.test_utils import unused_port
    port = unused_port()
    url = f'http://127.0.0.1:{port}/'
    env = dict(os.environ, COFFEE_HOST='127.0.0.1', COFFEE_PORT=str(port), COFFEE_ADMIN_PORT='0')
    process = subprocess.Popen([sys.executable, 'standalone.py'], cwd=ROOT, env=env)
    cls.addClassCleanup(process.wait, timeout=20)
    cls.addClassCleanup(process.terminate)
    for attempt in range(150):
        if process.poll() is not None:
            raise RuntimeError('Test game failed to start')
        try:
            with urlopen(url+'api/health', timeout=2):break
        except OSError:
            time.sleep(.1)
    else:
        raise RuntimeError('Test game readiness timeout')

    def local_command(command, **kwargs):
        if command[1:] != ['compose','exec','-T','web','python','scripts/import-save.py']:
            raise AssertionError(command)
        kwargs['cwd'] = ROOT
        return subprocess.run([sys.executable, 'scripts/import-save.py'], **kwargs)

    scratch = cls.enterClassContext(tempfile.TemporaryDirectory())
    cls.enterClassContext(patch.object(ui,'ROOT',Path(scratch)))
    cls.enterClassContext(patch.object(ui,'game_url',return_value=url))
    cls.enterClassContext(patch.object(ui,'check_runtime',return_value='isolated'))
    cls.enterClassContext(patch.object(ui,'subprocess',SimpleNamespace(run=local_command, TimeoutExpired=subprocess.TimeoutExpired)))

def dbdoc(name):
    if ISOLATED:
        from standalone import connect
        with connect() as con:
            row = con.execute('SELECT doc FROM localro.accounts WHERE name=%s', (name,)).fetchone()
            return row and row['doc']
    code="from standalone import connect;import json;row=connect().execute('SELECT doc FROM localro.accounts WHERE name=%s',("+repr(name)+",)).fetchone();print(json.dumps(row['doc'] if row else None))"
    return json.loads(subprocess.check_output(['docker','compose','exec','-T','web','python','-c',code],cwd=ROOT,text=True,encoding='utf8'))

class Transfers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if ISOLATED:start_isolated(cls)
        cls.server=ui.TransferServer();threading.Thread(target=cls.server.serve_forever,daemon=True).start();cls.base=cls.server.origin
        cls.doc=save_doc([FIXTURES['samples']['novice']['character']]) if ISOLATED else {k:v for k,v in dbdoc('coffeeqa1202').items() if not k.startswith('run.')}
        cls.archive={'format':'coffee-ro-save','version':1,'name':'transferqa','source':{'origin':'https://source.example.test','build':'7e733d390'},'doc':cls.doc,'token':'MUST_NOT_BACKUP','recovery':'MUST_NOT_BACKUP'}
        cls.archive['sha256']=hashlib.sha256(json.dumps(cls.doc,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    @classmethod
    def tearDownClass(cls):cls.server.shutdown();cls.server.server_close()
    def call(self,path,body,headers=None):
        h={'Content-Type':'application/json','Origin':self.base,'X-Transfer-Key':self.server.key};h.update(headers or {})
        request=Request(self.base+path,data=json.dumps(body).encode(),headers=h)
        try:
            with urlopen(request,timeout=40) as r:return r.status,json.load(r)
        except HTTPError as e:
            with e:return e.code,json.load(e)
    def intent(self):return {'archive':self.archive,'name':'tr'+secrets.token_hex(5),'password':'TransferQA1202!','wid':'transfer-'+secrets.token_hex(12)}

    def test_01_preview_and_private_backup_sanitization(self):
        status,result=self.call('/preview',{'archive':self.archive});self.assertEqual(status,200,result);self.assertEqual(result['summary']['count'],1)
        clean,_=parse_archive(self.archive);self.assertNotIn('token',clean);self.assertNotIn('recovery',clean)
        for kind in ('checksum','duplicate','unsupported','nonfinite','format'):
            bad=copy.deepcopy(self.archive)
            if kind=='checksum':bad['sha256']='0'*64
            if kind=='duplicate':bad.pop('sha256');chars=json.loads(bad['doc']['characters.v1']);bad['doc']['characters.v1']=json.dumps(chars*2)
            if kind=='unsupported':bad.pop('sha256');chars=json.loads(bad['doc']['characters.v1']);chars[0]['job']='unknown_job';bad['doc']['characters.v1']=json.dumps(chars)
            if kind=='nonfinite':bad.pop('sha256');bad['doc']['extra.v1']='{"value":NaN}'
            if kind=='format':bad['version']=99
            self.assertEqual(self.call('/preview',{'archive':bad})[0],400,kind)

    def test_02_import_login_and_exact_document_roundtrip(self):
        body=self.intent();status,result=self.call('/import',body);self.assertEqual(status,200,result);self.assertFalse(result['again']);self.assertEqual(dbdoc(body['name']),self.doc)
        req=Request(ui.game_url()+'api/login',data=json.dumps({'name':body['name'],'password':body['password']}).encode(),headers={'Content-Type':'application/json'})
        with urlopen(req) as r:self.assertEqual(json.load(r),{'mustChangePassword':True})
        old=body['password'];new=secrets.token_urlsafe(18)
        req.data=json.dumps({'name':body['name'],'password':old,'newPassword':new}).encode()
        with urlopen(req) as r:login=json.load(r)
        self.assertEqual(login['doc'],self.doc)
        req=Request(ui.game_url()+'api/save',headers={'x-session':login['token']})
        with urlopen(req) as r:self.assertEqual(json.load(r)['doc'],self.doc)
        clean,_=parse_archive(self.archive);raw=json.dumps(clean,ensure_ascii=False,indent=2).encode();path=ui.ROOT/'var/transfers'/(hashlib.sha256(raw).hexdigest()+'.json')
        self.assertEqual(path.read_bytes(),raw);self.assertNotIn(b'MUST_NOT_BACKUP',raw);self.assertNotIn(body['password'].encode(),raw)

    def test_03_replay_changed_intent_and_existing_account(self):
        body=self.intent();self.assertEqual(self.call('/import',body)[0],200)
        status,result=self.call('/import',body);self.assertEqual(status,200,result);self.assertTrue(result['again'])
        self.assertEqual(self.call('/import',body|{'password':'ChangedQA1202!'})[0],400)
        self.assertEqual(self.call('/import',body|{'name':body['name'].upper(),'wid':'different-operation'})[0],400)
        self.assertEqual(dbdoc(body['name']),self.doc)

    def test_04_concurrent_replay_single_commit(self):
        body=self.intent()
        with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda _:self.call('/import',body),range(2)))
        self.assertEqual([s for s,r in results],[200,200],results);self.assertEqual(sorted(r['again'] for s,r in results),[False,True]);self.assertEqual(dbdoc(body['name']),self.doc)

    def test_05_concurrent_distinct_intents_no_overwrite(self):
        body=self.intent();other=body|{'wid':'different-'+secrets.token_hex(8)}
        with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda b:self.call('/import',b),[body,other]))
        self.assertEqual(sorted(s for s,r in results),[200,400],results);self.assertEqual(dbdoc(body['name']),self.doc)

    def test_06_local_authorization_and_bad_credentials(self):
        body=self.intent()
        self.assertEqual(self.call('/import',body,{'X-Transfer-Key':'wrong'})[0],403)
        self.assertEqual(self.call('/import',body,{'Origin':'https://example.invalid'})[0],403)
        self.assertEqual(self.call('/preview',{'archive':self.archive},{'Host':'attacker.invalid'})[0],403)
        self.assertEqual(self.call('/import',body|{'password':'short'})[0],400)
        self.assertIsNone(dbdoc(body['name']))
        response=urlopen(self.base+'/');self.assertIn("frame-ancestors 'none'",response.headers['Content-Security-Policy']);response.close()

    def test_07_mixed_archive_roundtrip(self):
        def api(action, payload=None, token=None, method=None):
            headers = {'Content-Type':'application/json'}
            if token:headers['x-session'] = token
            request = Request(ui.game_url()+'api/'+action, headers=headers, method=method,
                              data=json.dumps(payload).encode() if payload is not None else None)
            try:
                with urlopen(request, timeout=30) as response:return json.load(response)
            except HTTPError as exc:
                with exc:self.fail((action, exc.code, json.load(exc).get('field')))

        original = mixed_account()
        archive = export_doc(original)
        status, result = self.call('/preview', {'archive':archive})
        self.assertEqual(status, 200, result)
        jobs = ['knight','knight','lord_knight','ninja_master','rune_knight']
        self.assertEqual([c['job'] for c in result['summary']['characters']], jobs)
        self.assertEqual(result['summary']['characters'][-1]['jobName'], '盧恩騎士')
        body = self.intent() | {'archive':archive}
        status, result = self.call('/import', body)
        self.assertEqual(status, 200, result)
        self.assertEqual(dbdoc(body['name']), original)

        password = secrets.token_urlsafe(18)
        login = api('login', dict(name=body['name'],password=body['password'],newPassword=password))
        expected = json.loads(original['characters.v1'])
        # The pending job is the only intentional change at first login.
        first = expected[0]
        first['localSecondJob'] = dict(version=1,base=first['job'],baseJobLevel=first['jobLevel'],baseJobExp=first['jobExp'])
        first.update(job=first.pop('promotion'), jobLevel=1, jobExp=0)
        self.assertEqual(json.loads(login['doc']['characters.v1']), expected)
        token = login['token']
        for char in expected:
            preview = api('thirdjob', {'char':char['id']}, token)
            self.assertEqual(preview['source'], char['job'])
            self.assertEqual((preview['base'],preview['jobLevel']), (char['level'],char['jobLevel']))
        saved = api('save', dict(doc=login['doc'],rev=login['rev'],wid=secrets.token_hex(12)), token, 'PUT')
        api('logout', {}, token)
        relogin = api('login', dict(name=body['name'],password=password))
        self.assertEqual(relogin['rev'],saved['rev'])
        restored = api('save', token=relogin['token'])
        exported, summary = parse_archive(export_doc(restored['doc']))
        self.assertEqual([c['job'] for c in summary['characters']], jobs)
        self.assertEqual(json.loads(exported['doc']['characters.v1']), expected)
        self.assertEqual(json.loads(exported['doc']['account.v1']), json.loads(original['account.v1']))

    def test_08_invalid_routes_and_levels_rejected_before_write(self):
        advanced = json.loads(mixed_account()['characters.v1'])[-1]
        legacy = dict(FIXTURES['samples']['ready']['character'])
        cases = [
            (dict(advanced,level=151),'Base'), (dict(advanced,level=98),'Base'),
            (dict(advanced,jobLevel=51),'Job'), (dict(legacy,level=100),'Base'),
            (dict(legacy,jobLevel=71),'Job'), (dict(legacy,job='knight',jobLevel=51),'Job'),
            (dict(legacy,job='swordsman',promotion='rune_knight'),'二轉'),
            (dict(legacy,job='mage',promotion='knight'),'二轉'),
            (dict(legacy,localThirdJob=advanced['localThirdJob']),'三轉'),
            (dict(advanced,localThirdJob=None),'三轉'),
            (dict(advanced,**third_job('oboro')),'三轉'),
            (dict(legacy,job=[]),'職業'),
        ]
        for change in [dict(version=True),dict(version=2),dict(source='knight'),dict(job='warlock'),
                       dict(baseLevel=98),dict(baseJobLevel=69),dict(at=0),dict(at=True)]:
            cases.append((dict(advanced,localThirdJob=advanced['localThirdJob'] | change),'三轉'))
        account = json.loads(mixed_account()['account.v1'])
        cases.append((dict(legacy,equipped=advanced['equipped']), 'T5'))
        for player, reason in cases:
            with self.subTest(job=player['job'],reason=reason):
                intent = self.intent() | {'archive':{'doc':save_doc([player],account)}}
                for path in ('/preview','/import'):
                    status, result = self.call(path,intent)
                    self.assertEqual(status,400,result)
                    self.assertIn(reason,result['error'])
                self.assertIsNone(dbdoc(intent['name']))

    def test_09_catalog_boundaries(self):
        for jid, job in phase3.JOBS.items():
            with self.subTest(job=jid):
                c = dict(FIXTURES['samples']['novice']['character'],job=jid,level=job['baseLevelCap'],jobLevel=job['jobLevelCap'])
                if jid in phase3.THIRD_JOBS:
                    c.update(third_job(jid))
                    c['look'] = dict(c['look'],gender=phase3.THIRD_JOBS[jid].get('gender','m'))
                _, summary = parse_archive({'doc':save_doc([c])})
                self.assertEqual(summary['characters'][0]['job'],jid)
                for key in ('level','jobLevel'):
                    with self.assertRaises(ArchiveError):
                        parse_archive({'doc':save_doc([{**c,key:c[key]+1}])})

if __name__=='__main__':unittest.main(verbosity=2)
