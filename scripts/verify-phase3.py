"""Reproduce the first Phase 3 delivery from the repository root (no database).

Use --baseline to also build the exact v3.0 reference in var/.
Use --combat to include the slower native movement and skill runs.
"""
import argparse
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
RELEASE = '9bfab4b4d824aa0e3880d8dafee658a9cfcbe732'
OUTPUTS = (
    'client/index.html', 'client/status.json', 'client/sw.js',
    'client/build/main-B5fPZH1M.js', 'client/build/soul_linker-JI7_ZzFw.js',
    'client/build/talents-C3qgea03.js', 'client/assets/sprite-catalog.json',
    'client/rules.json', 'native-engine.mjs', 'admin/talents.json', 'admin/skill-library.json',
)


def run(*args):
    print('+', *args, flush=True)
    subprocess.run(args, cwd=ROOT, check=True)


def build():
    run(sys.executable, 'scripts/prepare-client.py')
    run('node', 'scripts/export-talent-catalog.mjs')
    return {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in OUTPUTS}


def baseline():
    # No checkout, edits to the live tree, LFS install or external network.
    with tempfile.TemporaryDirectory(prefix='baseline-', dir=ROOT / 'var') as folder:
        archive = Path(folder) / 'release.zip'
        run('git', 'archive', '--format=zip', '--output=' + str(archive), RELEASE, 'reference',
            'scripts', 'client/build', 'client/assets/manifest.json', 'client/assets/sprites/*.json')
        with zipfile.ZipFile(archive) as release:
            release.extractall(folder)
        run(sys.executable, str(Path(folder) / 'scripts/prepare-client.py'))
        run('node', 'scripts/test-phase3-fixtures.mjs', '--baseline', '--engine-dir', folder)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', action='store_true')
    parser.add_argument('--combat', action='store_true')
    args = parser.parse_args()
    (ROOT / 'var').mkdir(exist_ok=True)
    first, second = build(), build()
    if first != second:
        raise SystemExit('Unstable build outputs: ' + ', '.join(p for p in first if first[p] != second[p]))
    print('PASS byte-identical builds', len(first), 'files', flush=True)
    if args.baseline:
        baseline()
    for test in ('test-stage-exp', 'test-phase2-save-rules', 'test-story-rules',
                 'test-phase3-fixtures', 'test-phase3-progression', 'test-talent-rules',
                 'test-third-combat'):
        run('node', 'scripts/' + test + '.mjs')
    run(sys.executable, 'scripts/test-asset-mirror.py')
    run('node', 'scripts/phase3-exp-study.mjs', *(['--combat'] if args.combat else []))
