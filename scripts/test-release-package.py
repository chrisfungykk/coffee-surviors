"""Check a release's exact source and run its EXE on disposable directories only."""
import argparse,hashlib,json,re,subprocess,tempfile,zipfile
from pathlib import Path,PurePosixPath
ROOT=Path(__file__).resolve().parents[1]
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--exe',type=Path,required=True);p.add_argument('--zip',type=Path,required=True);a=p.parse_args();a.exe=a.exe.resolve();a.zip=a.zip.resolve()
 head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT).strip()
 with zipfile.ZipFile(a.zip) as package,zipfile.ZipFile(a.exe) as embedded:
  assert package.comment==embedded.comment==head,'Release does not match committed HEAD'
  required=['admin/index.html','admin/admin.js','scripts/admin.py','scripts/environment.py','scripts/game-environment.js','scripts/setup-environment.py','patches/0001_environment.py','scripts/party_loot.py','scripts/obsolete-files.sha256']
  for name in required:assert name in package.namelist(), 'Missing management backend: '+name
  assert package.testzip() is None and embedded.testzip() is None,'ZIP integrity failure'
  assert [(x.filename,x.CRC,x.file_size) for x in package.infolist()]==[(x.filename,x.CRC,x.file_size) for x in embedded.infolist()]
  names=package.namelist()
  assert not any(n.startswith('public/') or n in ['db.py','game.py','server.py','schema.sql'] for n in names),'Obsolete prototype bundled'
  assert 'cardIds' in json.loads(package.read('client/rules.json')),'Missing card management rule metadata'
  for name in names:
   path=PurePosixPath(name);parts=path.parts
   assert not path.is_absolute() and '..' not in parts and not re.match(r'^[a-zA-Z]:',name),name
   assert not ({'var','.git'}&set(parts)),name
   assert path.name!='.env' and not path.name.startswith('coffee-ro-'),name
   assert not name.lower().endswith(('.pem','.pfx','.key')),name
  critical=['Start-Coffee.cmd','Start-Coffee.ps1','standalone.py','scripts/native-api.js','scripts/prepare-client.py','scripts/incense-entry.js','client/build/main-B5fPZH1M.js']
  (ROOT/'var').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='coffee-release-',dir=ROOT/'var') as folder:
   target=Path(folder)/'測試 game';result=subprocess.run([str(a.exe),'--extract',str(target)],capture_output=True,timeout=180);assert result.returncode==0,'Fresh extraction failed'
   for name in critical:assert (target/name).read_bytes()==package.read(name),name
   assert not list(target.glob('.coffee-install-*'))
   (target/'.env').write_text('SYNTHETIC_PRESERVE=1','utf8');(target/'var').mkdir();(target/'var/isolated-save.json').write_text('{"synthetic":true}','utf8');(target/'patches').mkdir(exist_ok=True)
   patch=next((n for n in names if n.startswith('patches/') and not n.endswith('/')),'patches/9999_synthetic.py');(target/patch).write_text('PATCH = {"synthetic": True}','utf8')
   keep={str(f.relative_to(target)):f.read_bytes() for f in [target/'.env',target/'var/isolated-save.json',target/patch]}
   (target/'standalone.py').write_text('# old synthetic version','utf8')
   result=subprocess.run([str(a.exe),'--extract',str(target)],capture_output=True,timeout=180);assert result.returncode==0,'Upgrade failed'
   for name in critical:assert (target/name).read_bytes()==package.read(name),name
   for name,value in keep.items():assert (target/name).read_bytes()==value,name
   assert not list(target.glob('.coffee-install-*'))
   invalid=Path(folder)/'unrelated';invalid.mkdir();(invalid/'keep.txt').write_text('keep','utf8');result=subprocess.run([str(a.exe),'--extract',str(invalid)],capture_output=True,timeout=30);assert result.returncode!=0;assert (invalid/'keep.txt').read_text('utf8')=='keep';assert len(list(invalid.iterdir()))==1
 report={'result':'PASS','sourceCommit':head.decode(),'entries':len(names),'exeSHA256':digest(a.exe),'zipSHA256':digest(a.zip),'freshInstall':True,'upgrade':True,'preservedEnvVarPatches':True,'invalidDirectoryRejected':True,'gameServiceStarted':False}
 (ROOT/'var/release-verification.json').write_text(json.dumps(report,indent=2),'utf8');print(json.dumps(report))
if __name__=='__main__':main()
