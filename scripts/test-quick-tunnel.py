"""Exercise the tunnel lifecycle without publishing the test machine."""
import asyncio
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import quick_tunnel as qt


class TunnelTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tunnel = qt.QuickTunnel()
        self.children = []
        self.addAsyncCleanup(self.tunnel.stop)

    def fake(self, name, value):
        replacement = patch.object(qt, name, value)
        replacement.start()
        self.addCleanup(replacement.stop)

    async def child(self):
        message = f'INF | https://test-{len(self.children)}.trycloudflare.com |'
        proc = await asyncio.create_subprocess_exec(
            sys.executable, '-u', '-c', f'import time;print({message!r});time.sleep(30)',
            stdout=asyncio.subprocess.PIPE)
        self.children.append(proc)
        return proc

    async def wait(self, state):
        for _ in range(300):
            if self.tunnel.status['state'] == state:
                return self.tunnel.status['url']
            await asyncio.sleep(.02)
        self.fail(f'Expected {state}, got {self.tunnel.status}')

    async def test_start_stop_restart_and_unexpected_exit(self):
        self.fake('spawn', self.child)
        self.fake('reachable', AsyncMock(return_value=True))
        self.assertEqual(await self.wait('off'), '')
        for _ in range(20):
            self.tunnel.start()
        first = await self.wait('active')
        self.assertEqual(len(self.children), 1)
        await asyncio.gather(self.tunnel.stop(), self.tunnel.stop())
        self.assertEqual(await self.wait('off'), '')
        self.assertIsNotNone(self.children[0].returncode)
        self.tunnel.start()
        self.assertNotEqual(await self.wait('active'), first)
        self.children[1].kill()
        self.assertEqual(await self.wait('failed'), '')

    async def test_cancel_and_timeout(self):
        self.fake('spawn', self.child)
        self.fake('reachable', AsyncMock(return_value=False))
        self.tunnel.start()
        await self.tunnel.stop()
        self.assertEqual(await self.wait('off'), '')
        self.tunnel.start()
        self.assertEqual(await self.wait('checking'), '')
        await self.tunnel.stop()
        self.fake('CONNECT_TIMEOUT', .35)
        self.tunnel.start()
        self.assertEqual(await self.wait('failed'), '')
        self.assertTrue(all(c.returncode is not None for c in self.children))

    async def test_missing_binary(self):
        self.fake('spawn', AsyncMock(side_effect=FileNotFoundError))
        self.tunnel.start()
        self.assertEqual(await self.wait('failed'), '')
        self.assertIn('找不到', self.tunnel.status['message'])

    async def test_target_and_secrets(self):
        with patch.dict(os.environ, COFFEE_PORT='8786', COFFEE_ADMIN_PORT='8789',
                        DATABASE_URL='private', TUNNEL_TOKEN='private'), \
             patch('asyncio.create_subprocess_exec', new_callable=AsyncMock) as run:
            await qt.spawn()
            self.assertEqual(run.call_args.args[-1], 'http://127.0.0.1:8786')
            self.assertNotIn('private', str(run.call_args))
            os.environ['COFFEE_PORT'] = '8789'
            with self.assertRaises(ValueError):
                await qt.spawn()

    def test_private_diagnostics(self):
        for line, expected in (
            (b'quick tunnel provisioning failed with status 429: private', '429'),
            (b'failed to request quick Tunnel: lookup private: no such host', 'DNS'),
            (b'x509: certificate signed by unknown authority private', 'TLS'),
            (b'Post: private: connection reset by peer', '中斷'),
        ):
            message = qt.diagnostic(line)
            self.assertIn(expected, message)
            self.assertNotIn('private', message)

    def test_banner_validation(self):
        for bad in (b'https://test.trycloudflare.com.evil.example', b'http://example.trycloudflare.com',
                    b'https://test.trycloudflare.com:8443', b'https://test.trycloudflare.com@evil.test',
                    b'https://api.trycloudflare.com', b'https://api.trycloudflare.com/tunnel'):
            self.assertIsNone(qt.ADDRESS.search(bad))


if __name__ == '__main__':
    unittest.main()
