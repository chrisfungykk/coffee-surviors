"""Build the complete source ZIP and Windows installer from the committed 1.0 tree."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]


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
        subprocess.run(['git', 'archive', '--format=zip', '-o', str(zip_path), 'HEAD'], cwd=ROOT, check=True)
        subprocess.run([str(compiler), '/nologo', '/target:winexe', '/optimize+', '/codepage:65001',
                        '/reference:System.IO.Compression.dll', '/reference:System.Windows.Forms.dll',
                        '/resource:' + str(zip_path) + ',coffee.zip', '/out:' + str(exe_path),
                        str(ROOT / 'tools/windows-setup/Setup.cs')], check=True)
        for path in (zip_path, exe_path):
            path.replace(output / path.name)
            print(output / path.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output.resolve())
