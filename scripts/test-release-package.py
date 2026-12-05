"""Verify and install the exact Windows release payload in disposable folders."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
import shutil
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
INSTALLER = 'installer/Coffee-1.0-Setup.exe'


def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest() if hasattr(hashlib, 'file_digest') else hashlib.sha256(stream.read()).hexdigest()


def check_archive(package, embedded):
    commit = package.comment.decode('ascii')
    assert embedded.comment == package.comment and len(commit) == 40
    subprocess.run(['git', 'merge-base', '--is-ancestor', commit, 'HEAD'], cwd=ROOT, check=True)
    manifest = json.loads(package.read('tools/windows-setup/payload-manifest.json'))
    assert manifest['head'] == commit
    assert set(manifest['files']) | {'tools/windows-setup/payload-manifest.json'} == set(package.namelist())
    for name, digest in manifest['files'].items():
        assert hashlib.sha256(package.read(name)).hexdigest() == digest, name
        assert sha256(ROOT / name) == digest, 'Package differs from current source: ' + name
    assert package.testzip() is None and embedded.testzip() is None
    def entries(archive):
        return [(entry.filename, entry.CRC, entry.file_size) for entry in archive.infolist()]
    assert entries(package) == entries(embedded)
    required = ['admin/index.html', 'admin/admin.js', 'admin/art.json',
                'Dockerfile', '.dockerignore', 'admin/share.js', 'scripts/quick_tunnel.py',
                'client/build/coffee-rewards.mjs', 'client/training.css', 'scripts/damage-training.js',
                'scripts/admin.py', 'scripts/prepare-client.py', 'scripts/test-installer-destination.ps1', 'reference/main.js', 'client/rules.json',
                'patches/0001_environment.py', 'Start-Coffee.cmd', 'Start-Coffee.ps1', 'Move-Coffee.cmd']
    skill = '.agents/skills/coffee-game-designer/'
    required.extend(skill + name for name in (
        'SKILL.md', 'agents/openai.yaml', 'references/core-rules.md',
        'references/sea-cave.md', 'references/job-design.md'))
    for name in required:
        assert name in package.namelist(), name
    for name in package.namelist():
        path = PurePosixPath(name)
        assert not path.is_absolute() and '..' not in path.parts and ':' not in name, name
        assert not {'.git','var','public'} & set(path.parts), name
        assert path.name != '.env' and not path.name.startswith('coffee-ro-'), name
        assert not name.lower().endswith(('.key','.pem','.pfx','.exe')), name
    return commit


def extract(exe, folder, success=True):
    result = subprocess.run([str(exe), '--extract', str(folder)], capture_output=True,
                            timeout=420, cwd=exe.parent, encoding='utf8', errors='replace')
    assert (result.returncode == 0) == success, result.stderr or result.stdout


def check_install(exe, archive, temp):
    downloads = temp / 'Downloads'
    downloads.mkdir()
    standalone = downloads / exe.name
    shutil.copyfile(exe, standalone)
    exe = standalone
    assert list(downloads.iterdir()) == [exe]
    subprocess.run(['powershell.exe', '-STA', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                    str(ROOT / 'scripts/test-installer-destination.ps1'), '-Exe', str(exe),
                    '-Artifacts', str(ROOT / 'var/installer-destination-verification')],
                   check=True, timeout=120)
    target = temp / '測試 game'
    extract(exe, target)
    for entry in archive.infolist():
        if not entry.is_dir():
            assert (target / entry.filename).read_bytes() == archive.read(entry), entry.filename
    subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                    str(target / 'scripts/test-python-discovery.ps1'), '-Python', sys.executable],
                   cwd=target, check=True, timeout=120)
    subprocess.run([sys.executable, '-X', 'utf8', 'scripts/prepare-client.py'], cwd=target, check=True)
    assert (target / 'native-engine.mjs').is_file()
    saved = {'.env': b'SYNTHETIC_PRESERVE=1', 'var/player.json': b'{}',
             'patches/0001_environment.py': b'PATCH = {} # preserve custom settings'}
    for name, contents in saved.items():
        file = target / name
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(contents)
    (target / 'standalone.py').write_text('# old version', 'utf8')
    extract(exe, target)
    assert (target / 'standalone.py').read_bytes() == archive.read('standalone.py')
    assert not list(target.glob('.coffee-install-*'))
    for name, contents in saved.items():
        assert (target / name).read_bytes() == contents, name
    unrelated = temp / 'unrelated'
    unrelated.mkdir()
    (unrelated / 'keep.txt').write_bytes(b'keep')
    extract(exe, unrelated, success=False)
    assert list(unrelated.iterdir()) == [unrelated / 'keep.txt']
    assert (unrelated / 'keep.txt').read_bytes() == b'keep'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--exe', type=Path, required=True)
    parser.add_argument('--zip', type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.zip or args.exe) as package, zipfile.ZipFile(args.exe) as embedded:
        commit = check_archive(package, embedded)
        with tempfile.TemporaryDirectory(prefix='coffee-install-') as temp:
            check_install(args.exe.resolve(), package, Path(temp))
    print(json.dumps({'sourceCommit':commit,'exeSha256':sha256(args.exe),'zipSha256':sha256(args.zip) if args.zip else None,
                      'standaloneExeOnly':True,'destinationWindow':True,
                      'freshExtraction':True,'upgradeExtraction':True,'preservedData':True,'preparedClient':True,
                      'fullSystemInstallTested':False}))


if __name__ == '__main__':
    main()
