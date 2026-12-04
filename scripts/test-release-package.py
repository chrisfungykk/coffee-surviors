"""Verify and install the exact Windows release payload in disposable folders."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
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
    subprocess.run(['git', 'diff', '--quiet', commit, 'HEAD', '--', '.', ':!'+INSTALLER], cwd=ROOT, check=True)
    assert package.testzip() is None and embedded.testzip() is None
    def entries(archive):
        return [(entry.filename, entry.CRC, entry.file_size) for entry in archive.infolist()]
    assert entries(package) == entries(embedded)
    required = ['admin/index.html', 'admin/admin.js', 'admin/tree.html', 'admin/art.json',
                'client/build/coffee-rewards.mjs', 'client/training.css', 'scripts/damage-training.js',
                'scripts/admin.py', 'scripts/prepare-client.py', 'reference/main.js', 'client/rules.json',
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
                            timeout=420, encoding='utf8', errors='replace')
    assert (result.returncode == 0) == success, result.stderr or result.stdout


def check_install(exe, archive, temp):
    target = temp / '測試 game'
    extract(exe, target)
    for entry in archive.infolist():
        if not entry.is_dir():
            assert (target / entry.filename).read_bytes() == archive.read(entry), entry.filename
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
    parser.add_argument('--zip', type=Path, required=True)
    args = parser.parse_args()
    with zipfile.ZipFile(args.zip) as package, zipfile.ZipFile(args.exe) as embedded:
        commit = check_archive(package, embedded)
        with tempfile.TemporaryDirectory(prefix='coffee-install-') as temp:
            check_install(args.exe.resolve(), package, Path(temp))
    print(json.dumps({'sourceCommit':commit,'exeSha256':sha256(args.exe),'zipSha256':sha256(args.zip),
                      'freshInstall':True,'upgrade':True,'preservedData':True,'preparedClient':True}))


if __name__ == '__main__':
    main()
