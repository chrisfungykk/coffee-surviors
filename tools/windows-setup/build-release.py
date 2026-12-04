"""Build the complete source ZIP and Windows installer from this 1.0 project."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[2]


INDEX = 'tools/windows-setup/source-files.txt'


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
        if rel.parts[0] == 'var' or rel.parts[0] in {'release', '.git'} or (
            name == 'installer/Coffee-1.0-Setup.exe' or rel.name == '.env' or rel.name.startswith('.env.') and rel.name != '.env.example'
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


def build(output):
    output.mkdir(parents=True, exist_ok=True)
    tools = Path(os.environ['WINDIR']) / 'Microsoft.NET'
    compiler = next((tools / folder / 'v4.0.30319' / 'csc.exe' for folder in ('Framework64', 'Framework')
                     if (tools / folder / 'v4.0.30319' / 'csc.exe').is_file()), None)
    if compiler is None:
        raise SystemExit('The .NET Framework C# compiler is required to build this installer.')
    with tempfile.TemporaryDirectory(dir=output) as folder:
        zip_path = Path(folder) / 'Coffee-1.0.zip'
        exe_path = Path(folder) / 'Coffee-1.0-Setup.exe'
        make_archive(zip_path)
        subprocess.run([str(compiler), '/nologo', '/target:exe', '/optimize+', '/codepage:65001',
                        '/reference:System.IO.Compression.dll', '/reference:System.Windows.Forms.dll',
                        '/resource:' + str(zip_path) + ',coffee.zip', '/out:' + str(exe_path),
                        str(ROOT / 'tools/windows-setup/Setup.cs')], check=True)
        for path in (zip_path, exe_path):
            path.replace(output / path.name)
            print(output / path.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path, default=ROOT / 'release')
    build(parser.parse_args().output.resolve())
