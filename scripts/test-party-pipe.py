"""Test harness for PostgreSQL's single-user bootstrap mode, without transport sockets."""
from pathlib import Path
import subprocess,re,os,sys,json,datetime,threading
root=Path(__file__).resolve().parents[1]
os.chdir(root)
import shutil
from tempfile import TemporaryDirectory
assert os.name=='nt' and os.environ.get('COFFEE_ISOLATED_TEST')=='1'
pg=Path(shutil.which('postgres.exe')).parent
sys.path.insert(0,str(root))
os.environ.update(DATABASE_URL='dbname=postgres',PGCLIENTENCODING='UTF8')
from psycopg import sql
import standalone as app
mutex=threading.RLock()
class Connection:
    def __enter__(self):
        mutex.acquire()
        self.proc=subprocess.Popen([str(pg/'postgres.exe'),'--single','-j','-D',cluster,'postgres'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,bufsize=0)
        self.run('BEGIN')
        return self
    def run(self,query):
        self.proc.stdin.write((query.rstrip(';')+";\n\nSELECT 'qa-done'::text AS qa_end;\n\n").encode())
        lines=[]
        while True:
            line=self.proc.stdout.readline()
            if not line:raise RuntimeError('database closed')
            if b'qa_end = "qa-done"' in line:break
            lines.append(line)
        out=b''.join(lines).decode('utf8',errors='replace')
        if 'ERROR:' in out:raise RuntimeError(out[:1200])
        return out
    def execute(self,q,params=()):
        qs=q.split('%s');assert len(params)==len(qs)-1;q=''.join(a+sql.Literal(v).as_string(None) for a,v in zip(qs,params))+qs[-1]
        if q.startswith('SHOW server_version'):q="SELECT current_setting('server_version') AS server_version"
        if q.lstrip().startswith('SELECT') or ' RETURNING ' in q:
            wrapped='WITH q AS ('+q+') SELECT encode(convert_to(row_to_json(q)::text,\'UTF8\'),\'hex\') AS qa_row FROM q'
            out=self.run(wrapped);self.rows=[json.loads(bytes.fromhex(r)) for r in re.findall(r'qa_row = "([a-f0-9]+)"',out)]
            for row in self.rows:
                if 'started' in row:row['started']=datetime.datetime.fromisoformat(row['started'])
        else:
            self.run(q);self.rows=[]
        return self
    def fetchone(self):return self.rows[0] if self.rows else None
    def fetchall(self):return self.rows
    def __exit__(self,typ,val,tb):
        try:
            self.run('ROLLBACK' if typ else 'COMMIT')
        finally:
            self.proc.stdin.close();self.proc.stdout.read();self.proc.wait();mutex.release()
app.connect=Connection
app.plaza.connect=Connection
def init():
    with Connection() as c:
        for stmt in Path('standalone-schema.sql').read_text('utf8').split(';'):
            if stmt.strip():c.run(stmt)

from scripts import environment as env

import asyncio
from aiohttp import web
class Loop(asyncio.ProactorEventLoop):
    def _make_self_pipe(self):self._csock=self._ssock=None
    def _close_self_pipe(self):pass
    def _loop_self_reading(self,*a):self.call_later(.005,self._loop_self_reading)
    def _write_to_self(self):pass

async def seed(req):
    doc=await req.json()
    with app.rule_transaction() as con:
        a=app.authenticate(con,req.headers['x-session'])
        app.native(doc,dict(op='secondJobsValidate',next=doc))
        con.execute('UPDATE localro.accounts SET doc=%s WHERE id=%s',(app.Jsonb(doc),a['id']))
    return web.json_response({})
async def main():
    site=web.Application(client_max_size=8*1024*1024)
    site.router.add_route('*','/api/{action:.*}',app.api)
    site.router.add_get('/ws',app.socket)
    site.router.add_get('/ws-run',app.socket)
    site.router.add_post('/seed',seed)
    runner=web.AppRunner(site,access_log=None,shutdown_timeout=3)
    await runner.setup()
    await web.NamedPipeSite(runner,sys.argv[1]).start()
    print('ready',flush=True)
    await asyncio.to_thread(sys.stdin.readline)
    await runner.cleanup()
with TemporaryDirectory(prefix='coffee-mp-') as cluster:
    subprocess.run([str(pg/'initdb.exe'),'-D',cluster,'--encoding=UTF8','--locale=C','--auth=trust','--no-sync'],stdout=subprocess.DEVNULL,check=True)
    print('init',flush=True)
    init()
    with Connection() as con:
        for job,b in json.loads(Path('var/full-build-party.json').read_text('utf8')).items():
            if job not in os.environ.get("COFFEE_QA_JOBS","swordsman,mage").split(","):continue
            skill='custom_'+job
            node=list(json.loads(b['doc']['characters.v1'])[0]['talents'])[-1]
            env.update(con,dict(gearLibrary=b['settings']['$gear'],cardLibrary=b['settings']['$cards']),app.RULES)
            legacy=env.read(con)['settings']
            legacy['skillLibrary'][skill]=dict(name='聯戰'+job,kind='normal',template='basic_hit',damage=1.75,cooldown=.45,mods={'targets':1})
            legacy['skillSlots'][node]=skill
            con.execute('UPDATE localro.environment SET settings=%s WHERE id=1',(app.Jsonb(legacy),))
    worker=threading.Thread(target=lambda:asyncio.run(main(),loop_factory=Loop))
    worker.start();worker.join()
