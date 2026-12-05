"""Verify or repair this project's database credentials without deleting its volume."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import uuid
from urllib.parse import unquote,urlsplit
from docker_errors import docker_failure, MESSAGES
from deployment import dotenv_values

ROOT=Path(__file__).resolve().parents[1]
PROBE='''import os,sys,psycopg
try:
 with psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=5) as con:
  con.execute('SELECT 1').fetchone()
 print('COFFEE_AUTH_OK')
except Exception as error:
 if getattr(error,'sqlstate',None)=='28P01' or 'password authentication failed' in str(error).lower():
  print('COFFEE_AUTH_PASSWORD');sys.exit(20)
 print('COFFEE_AUTH_OTHER');sys.exit(21)
'''
HEALTH='''import json,sys
from urllib.request import urlopen
try:
 with urlopen('http://127.0.0.1:8786/api/health',timeout=2) as response:result=json.load(response)
 if result.get('ok') is not True or result.get('database')!='PostgreSQL':sys.exit(1)
 count=result.get('patchesInstalled')
 if type(count) is not int or count<1:sys.exit(1)
 print('COFFEE_WEB_HTTP_OK',count)
except Exception:sys.exit(1)
'''


class RecoveryError(Exception):pass
class DockerError(RecoveryError):pass


ADMIN_ACCESS='''import http.client,json,os,sys
conn=http.client.HTTPConnection("127.0.0.1",int(os.environ.get("COFFEE_ADMIN_PORT","8789")),timeout=10)
conn.request("GET","/api/session")
reply=conn.getresponse()
if reply.status!=200:sys.exit(1)
data=json.load(reply)
if type(data.get("setupRequired")) is not bool or data.get("username") is not None:sys.exit(1)
conn.request("GET","/api/environment")
reply=conn.getresponse()
if reply.status!=401:sys.exit(1)
reply.read()
conn.request("GET","/api/share")
reply=conn.getresponse()
if reply.status!=401:sys.exit(1)
reply.read()
conn.request("GET","/console/share")
reply=conn.getresponse()
if reply.status!=200 or b'id="share-start"' not in reply.read():sys.exit(1)
print("ADMIN_ACCESS_OK")
'''


def execute(args,*,data=None,check=True,timeout=60):
    try:
        result=subprocess.run(args,cwd=ROOT,input=data,capture_output=True,text=True,encoding='utf8',errors='replace',timeout=timeout)
    except PermissionError:
        raise DockerError('docker_exec_permission: 目前帳戶無法執行 Docker 指令。') from None
    if result.returncode:
        code=docker_failure(result.stderr,engine_probe=args[1:2]==['info'])
        if code:raise DockerError(code+': '+MESSAGES[code])
    if check and result.returncode:
        # Docker output may contain environment values. Never echo it here.
        raise RecoveryError('Command failed (exit %s); no credentials printed.'%result.returncode)
    return result


def probe(compose):
    result=execute(compose+['run','--rm','--no-deps','-T','--entrypoint','python','web','-c',PROBE],check=False)
    if result.returncode==0 and 'COFFEE_AUTH_OK' in result.stdout:return 'ok'
    if 'COFFEE_AUTH_PASSWORD' in result.stdout:return 'password'
    raise RecoveryError('Database probe failed for a reason other than password authentication; no password changed.')


def target_config(compose):
    config=json.loads(execute(compose+['config','--format','json']).stdout)
    services=config.get('services',{})
    db=services.get('db',{});web=services.get('web',{})
    db_env=db.get('environment',{});web_env=web.get('environment',{})
    uri=urlsplit(web_env.get('DATABASE_URL',''))
    password=db_env.get('POSTGRES_PASSWORD','')
    if (db_env.get('POSTGRES_USER')!='coffee' or db_env.get('POSTGRES_DB')!='coffee'
        or uri.hostname!='db' or uri.username!='coffee' or uri.path!='/coffee'
        or unquote(uri.password or '')!=password):
        raise RecoveryError('Unexpected database target/configuration; no password changed.')
    if not isinstance(password,str) or not 16<=len(password)<=1024 or any(c in password for c in '\r\n\0'):
        raise RecoveryError('Expected a strong, single-line project database password; no password changed.')
    return config,password


def startup(compose):
    # Build before probing: a fresh installation has no web image yet. Bring up
    # only the database until its persisted credentials have been verified.
    target_config(compose)
    print('  正在建置此專案的 Docker 映像。',flush=True)
    print('STARTUP_BUILDING_CURRENT_WEB',flush=True)
    execute(compose+['build','web'],timeout=600)
    print('  映像建置完成，等待 PostgreSQL 就緒。',flush=True)
    print('STARTUP_WAITING_FOR_DATABASE',flush=True)
    execute(compose+['up','-d','--wait','--wait-timeout','90','db'],timeout=120)
    return repair(compose,True,rebuild=False)


def repair(compose,apply=False,*,rebuild=True):
    config,password=target_config(compose)
    ids=execute(compose+['ps','-q','db']).stdout.split()
    if len(ids)!=1:raise RecoveryError('Start the existing db service first; no volume will be created or deleted by this tool.')
    container=json.loads(execute(['docker','inspect',ids[0]]).stdout)[0]
    labels=container.get('Config',{}).get('Labels',{})
    expected_volume=config.get('volumes',{}).get('coffee-data',{}).get('name')
    mounts=[m for m in container.get('Mounts',[]) if m.get('Destination')=='/var/lib/postgresql']
    if (labels.get('com.docker.compose.project')!=config['name'] or labels.get('com.docker.compose.service')!='db'
        or len(mounts)!=1 or mounts[0].get('Type')!='volume' or mounts[0].get('Name')!=expected_volume):
        raise RecoveryError('Existing database volume does not match this project; no password changed.')
    print('PROJECT_AND_EXISTING_VOLUME=VERIFIED',flush=True)
    print('  正在驗證資料卷與資料庫登入。',flush=True)
    state=probe(compose)
    print('CONFIGURED_DATABASE_AUTH='+('PASS' if state=='ok' else 'PASSWORD_MISMATCH'),flush=True)
    if not apply:
        if state!='ok':print('Run this tool with --repair to back up and synchronize credentials.',flush=True)
        return 0 if state=='ok' else 2
    if state=='password':
        psql=compose+['exec','-T','db','psql','-X','-U','coffee','-d','coffee','-v','ON_ERROR_STOP=1']
        old_hash=execute(psql+['-Atqc',"SELECT coalesce(rolpassword,'') FROM pg_authid WHERE rolname='coffee'"]).stdout.strip()
        if old_hash and not (old_hash.startswith('SCRAM-SHA-256$') or re.fullmatch(r'md5[0-9a-f]{32}',old_hash)):
            raise RecoveryError('Unexpected credential format; no password changed.')
        var=ROOT/'var'
        var.mkdir(exist_ok=True)
        recovery_dir=var/'recovery'
        recovery_dir.mkdir(exist_ok=True)
        backup_dir=recovery_dir/uuid.uuid4().hex
        backup_dir.mkdir()
        dump_path=backup_dir/'coffee-before.dump'
        with dump_path.open('xb') as stream:
            result=subprocess.run(compose+['exec','-T','db','pg_dump','-U','coffee','-d','coffee','-Fc'],cwd=ROOT,stdout=stream,stderr=subprocess.PIPE,timeout=120)
        if result.returncode:
            code=docker_failure(result.stderr.decode('utf8','replace'))
            if code:raise DockerError(code+': '+MESSAGES[code])
        if result.returncode or not dump_path.stat().st_size:
            raise RecoveryError('Database backup failed; no password changed.')
        receipt={'project':config['name'],'volume':expected_volume,'role':'coffee','before_verifier':old_hash,
                 'dump_sha256':hashlib.sha256(dump_path.read_bytes()).hexdigest()}
        with (backup_dir/'credential-before.json').open('x',encoding='utf8') as stream:json.dump(receipt,stream)
        print('PRIVATE_BACKUP='+str(backup_dir.relative_to(ROOT)),flush=True)
        try:
            # psql prompts read stdin; its password command encrypts before sending SQL.
            execute(psql+['-c',r'\password coffee'],data=password+'\n'+password+'\n')
            if probe(compose)!='ok':raise RecoveryError('Verification failed after synchronization.')
        except Exception:
            literal="'"+old_hash.replace("'","''")+"'" if old_hash else 'NULL'
            try:
                execute(psql+['-f','-'],data='ALTER ROLE coffee PASSWORD '+literal+';\n')
                restored=execute(psql+['-Atqc',"SELECT coalesce(rolpassword,'') FROM pg_authid WHERE rolname='coffee'"]).stdout.strip()
                if restored!=old_hash:raise RecoveryError('Credential rollback verification failed.')
            except Exception:
                raise RecoveryError('Synchronization failed; automatic credential rollback also failed. Keep the private backup; do not delete the volume.') from None
            raise RecoveryError('Synchronization failed; original credential was restored. Database rows were not changed.') from None
        print('DATABASE_CREDENTIAL_SYNC=PASS',flush=True)
    try:
        print('  正在啟動遊戲與管理後台服務。',flush=True)
        execute(compose+['up','-d','--no-deps',*(['--build'] if rebuild else []),'--force-recreate','--timeout','45','web'],timeout=300)
    except DockerError:
        raise
    except Exception:
        raise RecoveryError('Database authentication is valid, but the web rebuild/start failed. Keep .env and the private backup; inspect Start-Coffee output.') from None
    print('[6/6] 驗證遊戲、管理後台與環境補丁',flush=True)
    for _ in range(20):
        health=execute(compose+['exec','-T','web','python','-c',HEALTH],check=False,timeout=10)
        if health.returncode==0 and 'COFFEE_WEB_HTTP_OK' in health.stdout:break
        time.sleep(.5)
    else:
        logs=execute(compose+['logs','--no-color','--tail','60','web'],check=False,timeout=10)
        issue=re.search(r'ENVIRONMENT_PATCH_ERROR ([^\r\n]{1,160})',logs.stdout)
        if issue:raise RecoveryError('Environment patch verification failed: '+issue.group(1))
        raise RecoveryError('Database authentication is valid, but web HTTP health did not pass. Keep .env and the private backup; inspect web logs.')
    print('WEB_REBUILT_WITH_CURRENT_CONFIG=PASS',flush=True)
    match=re.search(r'^COFFEE_WEB_HTTP_OK (\d+)$',health.stdout,re.M)
    if match:print('ENVIRONMENT_PATCHES_VERIFIED='+match.group(1),flush=True)
    web_env=config['services']['web'].get('environment',{})
    if 'COFFEE_ADMIN_HOST' in web_env or 'COFFEE_ADMIN_TOKEN' in web_env:
        probe_admin=execute(compose+['exec','-T','web','python','-c',ADMIN_ACCESS],check=False,timeout=35)
        if probe_admin.returncode or probe_admin.stdout.strip()!='ADMIN_ACCESS_OK':
            raise RecoveryError('管理後台無法讀取帳號狀態或驗證登入保護。')
        print('ADMIN_ACCESS_VERIFIED=PASS',flush=True)
    # Keep only aggregate migration counts. Never export player documents.
    recent=execute(compose+['logs','--no-color','--tail','80','web'],check=False,timeout=15)
    matches=re.findall(r'COFFEE_AFFIX_AUDIT (\{[^\r\n]*\})',recent.stdout)
    if matches:
        summary=json.loads(matches[-1])
        print('COFFEE_AFFIX_AUDIT',json.dumps(summary),flush=True)
        if summary.get('accounts') or summary.get('failed'):
            (ROOT/'var').mkdir(exist_ok=True)
            (ROOT/'var/affix-audit.json').write_text(json.dumps(summary,indent=2),'utf8')
    print('WEB_HTTP_AND_DATABASE_HEALTH=PASS',flush=True)
    print('Existing database volume and player records were retained.',flush=True)
    return 0


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--check-engine',action='store_true',help='Verify Docker engine connectivity without changing project state')
    mode.add_argument('--repair',action='store_true',help='Back up, synchronize a proven password mismatch, and recreate web')
    mode.add_argument('--startup',action='store_true',help='Build current web, start db, automatically repair proven credential mismatches, and verify web health')
    parser.add_argument('-f','--file',action='append',default=[])
    parser.add_argument('-p','--project-name')
    args=parser.parse_args()
    compose=['docker','compose']
    for filename in args.file:compose+=['-f',filename]
    if args.project_name:compose+=['-p',args.project_name]
    try:
        if args.check_engine:
            execute(['docker','info','--format','{{.ServerVersion}}'],timeout=15)
            return 0
        if args.startup and not args.file and (ROOT/'.env').is_file():
            compose+=['--env-file',str(ROOT/'.env')]
            if 'COFFEE_ADMIN_TOKEN' in dotenv_values((ROOT/'.env').read_bytes()):
                os.environ.pop('COFFEE_ADMIN_TOKEN',None)
        return startup(compose) if args.startup else repair(compose,args.repair)
    except PermissionError:
        print('RECOVERY_FAILED: project_file_permission: 請確認目前帳戶可讀取專案並可寫入 var/recovery 備份目錄。',file=sys.stderr)
        return 1
    except (RecoveryError,subprocess.TimeoutExpired,FileNotFoundError,json.JSONDecodeError):
        error=sys.exc_info()[1]
        print('RECOVERY_FAILED: '+str(error) if isinstance(error,RecoveryError) else 'RECOVERY_FAILED: command unavailable, invalid configuration, or timeout; no secrets printed.',file=sys.stderr)
        return 1


if __name__=='__main__':raise SystemExit(main())
