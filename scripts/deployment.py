"""Player-facing origin shared by setup, HTTP and WebSocket handlers."""
from urllib.parse import urlsplit


def dotenv_values(data):
    values = {}
    for line in data.decode('utf-8-sig').splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def player_origin(values):
    return public_origin(values.get('COFFEE_PUBLIC_URL', 'http://localhost:' + values.get('COFFEE_PORT', '8787')))


def public_origin(value):
    if not isinstance(value, str) or any(c.isspace() for c in value) or '\\' in value:
        raise ValueError('COFFEE_PUBLIC_URL 需要完整的 http 或 https 網址')
    parsed = urlsplit(value)
    if (parsed.scheme not in ('http', 'https') or not parsed.hostname
            or parsed.username is not None or parsed.password is not None
            or parsed.path not in ('', '/') or '?' in value or '#' in value):
        raise ValueError('COFFEE_PUBLIC_URL 只能包含通訊協定、主機與選用的連接埠')
    host = parsed.hostname.encode('idna').decode('ascii')
    if ':' in host:
        host = '[' + host + ']'
    port = parsed.port
    if port == 0:
        raise ValueError('COFFEE_PUBLIC_URL 的連接埠無效')
    default = 443 if parsed.scheme == 'https' else 80
    return f'{parsed.scheme}://{host}' + (f':{port}' if port and port != default else '')


def accepts_origin(origin, host, published):
    if not origin:
        return True
    try:
        normalized = public_origin(origin)
        return normalized == published or normalized in (
            public_origin('http://' + host), public_origin('https://' + host))
    except (ValueError, UnicodeError):
        return False
