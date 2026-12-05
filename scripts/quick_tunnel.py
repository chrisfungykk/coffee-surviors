"""One opt-in Cloudflare Quick Tunnel per game server. Nothing is persisted."""
import asyncio
from contextlib import suppress
import os
import re

import aiohttp


# Match only the single HTTPS hostname in cloudflared's startup banner.
ADDRESS = re.compile(
    rb'(?:^|[\s|])(https://(?!api\.)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
    rb'\.trycloudflare\.com)/?(?=$|[\s|])')
CONNECT_TIMEOUT = 90


def diagnostic(line):
    """Return an allowlisted diagnostic only. Logs can contain tunnel credentials."""
    msg = line.lower()
    status = re.search(rb'(?:status(?: code)?|http)[ =:]+([45]\d\d)\b', msg)
    if status:
        code = int(status[1])
        if code == 429:
            return 'Cloudflare 暫時限制申請次數（429）。請稍後重試。'
        return f'Cloudflare 拒絕或無法處理網址申請（HTTP {code}）。'
    for words, reason in (
        ((b'flag provided', b'unknown flag', b'incorrect usage'), '連線工具不支援目前的啟動參數。'),
        ((b'lookup ', b'no such host', b'resolving'), '容器無法解析 Cloudflare 網址（DNS）。'),
        ((b'certificate signed', b'x509:', b'failed to verify certificate'), '容器無法驗證 Cloudflare 的 TLS 憑證。'),
        ((b'connection reset', b'unexpected eof', b': eof'), '和 Cloudflare 建立連線時被中斷。'),
        ((b'timeout', b'deadline exceeded', b'timed out'), '連接 Cloudflare 逾時。'),
        ((b'network is unreachable', b'connection refused', b'no route'), '容器連不到 Cloudflare 的伺服器。'),
        ((b'permission denied', b'operation not permitted'), '連線工具缺少執行權限。'),
        ((b'failed to unmarshal quick', b'quick tunnel provisioning failed', b'failed to request quick'),
         'Cloudflare 未核發臨時網址。'),
        ((b'no ingress', b'config file', b'origin cert'), '連線工具無法載入臨時通道設定。'),
        ((b'panic:', b'fatal error:'), '連線工具發生內部錯誤。'),
    ):
        if any(word in msg for word in words):
            return reason
    return ''


async def spawn():
    # These are the *container's* listeners, never a URL/port from a browser.
    port = int(os.environ.get('COFFEE_PORT', '8786'))
    if not 0 < port < 65536 or port == int(os.environ.get('COFFEE_ADMIN_PORT', '8789')):
        raise ValueError('Invalid game port')
    identity = dict(user=65532, group=65532, extra_groups=[]) if os.name == 'posix' and os.getuid() == 0 else {}
    return await asyncio.create_subprocess_exec(
        '/usr/local/bin/cloudflared', 'tunnel', '--no-autoupdate',
        '--metrics', '127.0.0.1:0', '--protocol', 'http2',
        '--url', f'http://127.0.0.1:{port}',
        stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
        env={'HOME': '/nonexistent'}, **identity)


async def reachable(url):
    """Check the public game page, API and both WS upgrades without credentials."""
    # Never follow redirects (including those during a WS handshake).
    async def reject_redirect(*args):
        raise aiohttp.ClientError('Unexpected redirect')
    trace = aiohttp.TraceConfig()
    trace.on_request_redirect.append(reject_redirect)
    try:
        async with aiohttp.ClientSession(trace_configs=[trace], cookie_jar=aiohttp.DummyCookieJar()) as http:
            async with http.get(url + '/') as reply:
                if reply.status != 200 or b'name="local-build"' not in await reply.read():
                    return False
            async with http.get(url + '/api/lobbies', headers={'Origin': url}) as reply:
                if reply.status != 200 or not (await reply.json()).get('lobbies'):
                    return False
            for route in ('/ws', '/ws-run'):
                async with http.ws_connect(url + route, origin=url):
                    pass
            return True
    except (aiohttp.ClientError, ValueError, AttributeError, OSError):
        return False


class QuickTunnel:
    def __init__(self):
        self._task = None
        self._set('off')

    def _set(self, state, url='', message=''):
        self.status = {'state': state, 'url': url, 'message': message}

    def start(self):
        if self._task and not self._task.done():
            return
        self._stop = asyncio.Event()
        self._set('starting')
        self._task = asyncio.create_task(self._run())

    async def stop(self):
        if self._task and not self._task.done():
            self._set('stopping')
            self._stop.set()
            await asyncio.shield(self._task)
        else:
            self._set('off')

    async def _read(self, stream, address):
        self._reason = ''
        while line := await stream.readline():
            if not re.search(rb'\b(?:INF|DBG|WRN)\b', line):
                self._reason = diagnostic(line) or self._reason
            if not address.done() and (match := ADDRESS.search(line)):
                address.set_result(match[1].decode('ascii'))
        # Drain logs without saving them, including connection IDs and URLs.

    async def _verify(self, address):
        async def check(url):
            try:
                return await asyncio.wait_for(reachable(url), 12)
            except asyncio.TimeoutError:
                return False

        async def connect():
            url = await address
            self._set('checking')
            while not await check(url):
                await asyncio.sleep(3)
            return url

        url = await asyncio.wait_for(connect(), CONNECT_TIMEOUT)
        ok = True
        while not self._stop.is_set():
            if ok:
                self._set('active', url)
            else:
                self._set('reconnecting')
            await asyncio.sleep(60 if ok else 10)
            ok = await check(url)

    async def _run(self):
        proc = None
        tasks = []
        message = 'Cloudflare 連線已中斷。請檢查網路，然後重新開啟。'
        try:
            if self._stop.is_set():
                return
            proc = await spawn()
            address = asyncio.get_running_loop().create_future()
            tasks = [asyncio.create_task(self._read(proc.stdout, address)),
                     asyncio.create_task(self._verify(address)),
                     asyncio.create_task(self._stop.wait())]
            done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                task.result()
            if tasks[0] in done and not self._stop.is_set():
                phase = '建立通道' if address.done() else '申請網址'
                code = await asyncio.wait_for(proc.wait(), 2)
                message = f'{phase}失敗（連線工具結束碼 {code}）。' + (self._reason or 'Cloudflare 連線工具已停止。')
        except FileNotFoundError:
            message = '找不到連線工具。請用新版 Coffee 1.0 安裝器更新此專案。'
        except asyncio.TimeoutError:
            message = '外網驗證逾時，已停止分享。請確認網路允許對外連接 TCP 443 與 7844，再試一次。'
        except Exception:
            message = '無法建立臨時連線。請確認遊戲服務與網路正常，再試一次。'
        finally:
            if proc and proc.returncode is None:
                # Revoke open WebSockets immediately, without a graceful drain.
                with suppress(ProcessLookupError):
                    proc.kill()
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            if proc:
                await proc.communicate()
            if self._stop.is_set():
                self._set('off')
            else:
                self._set('failed', message=message)
