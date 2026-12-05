"""Create and upgrade .env without replacing existing deployment settings."""
import argparse
from contextlib import contextmanager
import ipaddress
import json
import os
from pathlib import Path
import secrets
import socket
import stat
import subprocess
import tempfile

from deployment import dotenv_values, player_origin

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def setup_lock(root):
    folder = root / 'var'
    folder.mkdir(exist_ok=True)
    with (folder / 'setup.lock').open('a+b') as lock:
        if os.name == 'nt':
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield  # Closing the descriptor releases the lock on both platforms.


def installed_project(root):
    """A previous Compose project can own the database for this same install path."""
    def docker(*args):
        return subprocess.check_output(['docker',*args],text=True,encoding='utf-8',timeout=30)
    ids=docker('ps','-a','--filter','label=com.docker.compose.service=db','--format','{{.ID}}').split()
    if not ids:return None
    # Ask only for deployment labels, not container environment or secrets.
    records=docker('inspect','--format','{{json .Config.Labels}}',*ids).splitlines()
    matches=set()
    for record in records:
        labels=json.loads(record) or {}
        location=labels.get('com.docker.compose.project.working_dir')
        project=labels.get('com.docker.compose.project')
        if location and project and Path(location).resolve()==root.resolve():
            matches.add(project)
    if len(matches)>1:raise ValueError('Multiple database projects use this folder. Set COMPOSE_PROJECT_NAME in .env.')
    return next(iter(matches),None)


def prepare(root,upgrade=False):
    with setup_lock(root):
        path=root/'.env'
        project=None
        if upgrade and path.exists() and 'COMPOSE_PROJECT_NAME' not in dotenv_values(path.read_bytes()) and not os.environ.get('COMPOSE_PROJECT_NAME'):
            project=installed_project(root)
        return update_file(path,project)


def update_file(path,project=None):
    original = path.read_bytes() if path.exists() else b''
    values = dotenv_values(original)
    if 'COFFEE_DB_PASSWORD' in values and not values['COFFEE_DB_PASSWORD']:
        raise ValueError('Existing .env is missing COFFEE_DB_PASSWORD')
    port = values.get('COFFEE_PORT', '8788')
    defaults = {
        'COFFEE_PORT': port,
        'COFFEE_PUBLIC_URL': player_origin(values),
        'COFFEE_BIND': '0.0.0.0',
        'COFFEE_ADMIN_BIND': '127.0.0.1',
        'COFFEE_ADMIN_PORT': '8790' if port == '8789' else '8789',
    }
    additions = {k:v for k,v in defaults.items() if k not in values}
    if project and 'COMPOSE_PROJECT_NAME' not in values:
        additions['COMPOSE_PROJECT_NAME']=project
    if 'COFFEE_DB_PASSWORD' not in values:
        additions['COFFEE_DB_PASSWORD'] = secrets.token_hex(32)
    merged = {**values, **additions}
    ports = [int(merged[key]) for key in ('COFFEE_PORT', 'COFFEE_ADMIN_PORT')]
    if not all(1 <= p <= 65535 for p in ports) or len(set(ports)) != 2:
        raise ValueError('玩家與後台需要兩個不同的有效連接埠')
    ipaddress.IPv4Address(merged['COFFEE_BIND'])
    if not ipaddress.IPv4Address(merged['COFFEE_ADMIN_BIND']).is_loopback:
        raise ValueError('COFFEE_ADMIN_BIND 需要本機回送位址')
    if additions:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
            tmp = Path(out.name)
            try:
                out.write(original)
                if original and not original.endswith(b'\n'):
                    out.write(b'\n')
                for key, value in additions.items():
                    out.write(f'{key}={value}\n'.encode())
                out.flush()
                os.fsync(out.fileno())
            except BaseException:
                out.close()
                tmp.unlink(missing_ok=True)
                raise
        try:
            if path.exists():
                tmp.chmod(stat.S_IMODE(path.stat().st_mode))
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
    return merged


def show(values):
    print('玩家入口　' + player_origin(values) + '/')
    bind = values['COFFEE_BIND']
    try:
        ips = {v[4][0] for v in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)} if bind == '0.0.0.0' else {bind}
    except OSError:
        ips = set()
    for ip in sorted(ips):
        if not ip.startswith('127.'):
            print(f"區網入口　http://{ip}:{values['COFFEE_PORT']}/")
    print(f"管理後台　http://{values['COFFEE_ADMIN_BIND']}:{values['COFFEE_ADMIN_PORT']}/")
    print('首次開啟管理後台時，請建立管理員帳號與密碼。')
    print('要分享給朋友，請在本機後台選擇「伺服器營運 → 臨時遊戲網址 → 開啟連線」。')
    if os.environ.get('COFFEE_OPEN_ADMIN') == '1':
        import webbrowser
        try:
            webbrowser.open(f"http://{values['COFFEE_ADMIN_BIND']}:{int(values['COFFEE_ADMIN_PORT'])}/console/share")
        except (webbrowser.Error, OSError):
            print('請使用上方的管理後台網址。')


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--show', action='store_true')
    p.add_argument('--upgrade',action='store_true')
    args = p.parse_args()
    values = prepare(ROOT,upgrade=args.upgrade)
    if args.show:
        show(values)
