"""Create and upgrade .env without replacing existing deployment settings."""
import argparse
from contextlib import contextmanager
import ipaddress
import os
from pathlib import Path
import secrets
import socket
import stat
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


def prepare(root):
    with setup_lock(root):
        return update_file(root / '.env')


def update_file(path):
    original = path.read_bytes() if path.exists() else b''
    values = dotenv_values(original)
    if 'COFFEE_DB_PASSWORD' in values and not values['COFFEE_DB_PASSWORD']:
        raise ValueError('Existing .env is missing COFFEE_DB_PASSWORD')
    port = values.get('COFFEE_PORT', '8787')
    defaults = {
        'COFFEE_PORT': port,
        'COFFEE_PUBLIC_URL': player_origin(values),
        'COFFEE_BIND': '0.0.0.0',
        'COFFEE_ADMIN_BIND': '127.0.0.1',
        'COFFEE_ADMIN_PORT': '8791' if port == '8790' else '8790',
    }
    additions = {k:v for k,v in defaults.items() if k not in values}
    for key in ('COFFEE_DB_PASSWORD', 'COFFEE_ADMIN_TOKEN'):
        if key not in values:
            additions[key] = secrets.token_hex(32)
    merged = {**values, **additions}
    ports = [int(merged[key]) for key in ('COFFEE_PORT', 'COFFEE_ADMIN_PORT')]
    if not all(1 <= p <= 65535 for p in ports) or len(set(ports)) != 2:
        raise ValueError('玩家與後台需要兩個不同的有效連接埠')
    ipaddress.IPv4Address(merged['COFFEE_BIND'])
    if not ipaddress.IPv4Address(merged['COFFEE_ADMIN_BIND']).is_loopback:
        raise ValueError('COFFEE_ADMIN_BIND 需要本機回送位址')
    if len(merged['COFFEE_ADMIN_TOKEN']) < 32:
        raise ValueError('COFFEE_ADMIN_TOKEN must have at least 32 characters')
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
    print('管理金鑰位於 .env 的 COFFEE_ADMIN_TOKEN。')


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--show', action='store_true')
    args = p.parse_args()
    values = prepare(ROOT)
    if args.show:
        show(values)
