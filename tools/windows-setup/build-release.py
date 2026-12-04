"""Build the complete source ZIP and Windows installer from this 1.0 project."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
import shutil
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]


INDEX = 'tools/windows-setup/source-files.txt'
LAUNCHER = 'var/release/Coffee-1.0-Setup.exe'


def make_archive(path):
    if (ROOT / '.git').exists():
        subprocess.run(['git', 'archive', '--format=zip', '-o', str(path), 'HEAD'],
                       cwd=ROOT, check=True)
        return
    names = (ROOT / INDEX).read_text('utf8').splitlines()
    files = []
    for name in sorted(set(names).difference({INDEX})):
        rel = Path(name)
        if rel.is_absolute() or '..' in rel.parts or not rel.parts:
            raise ValueError(f'Invalid source path: {name}')
        if (rel.parts[0] == 'var' and name != LAUNCHER) or rel.parts[0] in {'release', '.git'} or (
            rel.name == '.env' or rel.name.startswith('.env.') and rel.name != '.env.example'
        ):
            raise ValueError(f'Private file listed as source: {name}')
        source = ROOT / rel
        if not source.is_file() or source.resolve() != source:
            raise ValueError(f'Invalid source file: {name}')
        files.append((rel.as_posix(), source))
    with ZipFile(path, 'w', compression=ZIP_DEFLATED) as archive:
        for name, source in files:
            entry = ZipInfo.from_file(source, name)
            entry.create_system = 3
            mode = 0o100755 if name.endswith(('.command', '.sh')) else 0o100644
            entry.external_attr = mode << 16
            entry.compress_type = ZIP_DEFLATED
            archive.writestr(entry, source.read_bytes())
        archive.writestr(INDEX, '\n'.join(name for name, _ in files) + '\n')


def compile_launcher():
    tools = Path(os.environ['WINDIR']) / 'Microsoft.NET'
    compiler = next((tools / folder / 'v4.0.30319' / 'csc.exe' for folder in ('Framework64', 'Framework')
                     if (tools / folder / 'v4.0.30319' / 'csc.exe').is_file()), None)
    if compiler is None:
        raise SystemExit('The .NET Framework C# compiler is required to rebuild the launcher.')
    launcher = ROOT / LAUNCHER
    launcher.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=launcher.parent) as folder:
        binary = Path(folder) / launcher.name
        subprocess.run([str(compiler), '/nologo', '/target:exe', '/optimize+', '/codepage:65001',
                        '/out:' + str(binary), str(ROOT / 'tools/windows-setup/Setup.cs')], check=True)
        binary.replace(launcher)
    print(launcher)


def build(output):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as folder:
        archive = Path(folder) / 'Coffee-1.0.zip'
        make_archive(archive)
        binary = Path(folder) / Path(LAUNCHER).name
        with ZipFile(archive) as package, package.open(LAUNCHER) as source, binary.open('wb') as dest:
            shutil.copyfileobj(source, dest)
        for path in (archive, binary):
            path.replace(output / path.name)
            print(output / path.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--launcher-only', action='store_true', help='Recompile the tracked project launcher')
    parser.add_argument('output', nargs='?', type=Path, default=ROOT / 'release')
    args = parser.parse_args()
    if args.launcher_only:
        compile_launcher()
    else:
        build(args.output.resolve())
