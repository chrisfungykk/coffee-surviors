"""Verify the source release and exercise its Windows launcher on disposable projects."""
import argparse
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = 'var/release/Coffee-1.0-Setup.exe'


def test_console(executable, temp):
    target = temp / '測試 game 1.0'
    launcher = target / LAUNCHER
    launcher.parent.mkdir(parents=True)
    shutil.copyfile(executable, launcher)
    scripts = target / 'scripts'
    scripts.mkdir()
    (target / 'standalone-schema.sql').touch()
    (target / 'Start-Coffee.ps1').touch()
    env_script = scripts / 'windows-environment.ps1'
    start = target / 'Start-Coffee.cmd'

    def run(*args):
        result = subprocess.run([str(launcher), *args], cwd=temp, stdin=subprocess.DEVNULL,
                                capture_output=True, encoding='utf8', errors='replace', timeout=45)
        return result.returncode, result.stdout + result.stderr

    code, log = run()
    assert code != 0 and '找不到' in log, log
    env_script.write_text("Write-Host 'ENVIRONMENT START'\nexit 17\n", 'utf-8-sig')
    start.write_text('@echo off\nif not "%~1"=="--environment-ready" exit /b 99\necho CURRENT PROJECT\nexit /b 0\n', 'ascii')
    code, log = run()
    assert code == 17 and 'ENVIRONMENT START' in log and 'CURRENT PROJECT' not in log and '失敗' in log, log
    env_script.write_text('exit 3010\n', 'utf-8-sig')
    code, log = run()
    assert code == 3010 and '重新啟動 Windows' in log and 'CURRENT PROJECT' not in log, log
    env_script.write_text("Write-Host 'ENVIRONMENT START'\nStart-Sleep -Seconds 11\nexit 0\n", 'utf-8-sig')
    for name in ('.env', 'var/player-save.json', 'operator-test.py'):
        (target / name).write_bytes(b'fixture: preserve')
    code, log = run()
    assert code == 0 and log.index('ENVIRONMENT START') < log.index('仍在執行') < log.index('CURRENT PROJECT') < log.index('啟動完成'), log
    env_script.write_text('exit 0\n', 'utf-8-sig')
    start.write_text('@echo off\necho UPDATED PROJECT\nexit /b 0\n', 'ascii')
    code, log = run()
    assert code == 0 and 'UPDATED PROJECT' in log and 'CURRENT PROJECT' not in log, log
    start.write_text('@exit /b 23\n', 'ascii')
    code, log = run()
    assert code == 23 and '失敗' in log and '啟動完成' not in log, log
    for name in ('.env', 'var/player-save.json', 'operator-test.py'):
        assert (target / name).read_bytes() == b'fixture: preserve'
    assert run('--extract', str(temp / 'other'))[0] != 0 and not (temp / 'other').exists()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--exe', type=Path, required=True)
    parser.add_argument('--zip', type=Path, required=True)
    args = parser.parse_args()
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT).strip()
    with zipfile.ZipFile(args.zip) as archive:
        assert archive.comment == head, 'Source ZIP is not committed HEAD'
        assert archive.testzip() is None
        exe = args.exe.read_bytes()
        assert exe == archive.read(LAUNCHER) and not zipfile.is_zipfile(args.exe)
        required = ('admin/index.html', 'admin/admin.js', 'scripts/admin.py', 'scripts/environment.py',
                    'scripts/game-environment.js', 'scripts/setup-environment.py', 'patches/0001_environment.py',
                    'scripts/party_loot.py', 'scripts/obsolete-files.sha256', 'Start-Coffee.cmd',
                    'Start-Coffee.ps1', 'scripts/windows-environment.ps1')
        for name in required:
            assert name in archive.namelist(), name
        assert 'cardIds' in json.loads(archive.read('client/rules.json'))
        for name in archive.namelist():
            path = PurePosixPath(name)
            assert not path.is_absolute() and '..' not in path.parts and ':' not in name
            assert '.git' not in path.parts and path.name != '.env' and not path.name.startswith('coffee-ro-')
            assert not name.lower().endswith(('.pem', '.pfx', '.key'))
            assert not name.startswith('public/') and name not in ('db.py', 'game.py', 'server.py', 'schema.sql')
            if 'var' in path.parts:
                assert name in ('var/', 'var/release/', LAUNCHER), name
    with tempfile.TemporaryDirectory() as folder:
        test_console(args.exe.resolve(), Path(folder))
    print('PASS source ZIP, project launcher, visible progress, dependency and service failures, reboot, local source updates and saved files')


if __name__ == '__main__':
    main()
