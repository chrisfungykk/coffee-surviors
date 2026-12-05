"""Run with python scripts/test-dashboard.py. Does not access a live database."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import dashboard as d


class Socket:
    closed = False


class MetricsTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for target, key, val in [(d,'PROC',self.root/'proc'), (d,'CG',self.root/'cg')]:
            p = patch.object(target, key, val)
            p.start()
            self.addCleanup(p.stop)

    def write(self, file, data):
        dest = self.root / file
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_text(data, encoding='ascii')

    def test_quota_and_working_set(self):
        self.write('proc/meminfo', 'MemTotal: 500 kB\nMemAvailable: 200 kB')
        self.write('proc/stat', 'cpu 20 0 15 60 5 0 0 0 2 1')
        self.write('cg/cpu.stat', 'usage_usec 2000000')
        self.write('cg/cpu.max', '50000 100000')
        self.write('cg/memory.current', '70000')
        self.write('cg/memory.max', '100000')
        self.write('cg/memory.stat', 'inactive_file 5000')
        with patch.object(Path, 'exists', return_value=True):
            r = d.resources()
        self.assertEqual((r['cores'],r['memory'],r['capacity']),(.5,65000,100000))
        self.assertEqual((r['hostTicks'],r['hostMemory']),((100,65),300*1024))
        self.assertEqual(d.usage(r,None),(None,None))
        self.assertEqual(d.usage(r,r),(None,None))
        prev = dict(r, mono=r['mono']-5, seconds=1, hostTicks=(50,25))
        self.assertEqual(d.usage(r,prev),(40,20))
        self.assertEqual(d.usage(dict(r,seconds=0),prev),(None,20))

    def test_v1_unlimited_and_missing(self):
        with patch.object(Path, 'exists', return_value=True):
            self.assertIsNone(d.resources()['memory'])
        self.write('proc/meminfo', 'MemTotal: 512 kB')
        self.write('cg/cpuacct/cpuacct.usage','1000000000')
        self.write('cg/memory/memory.usage_in_bytes','400')
        self.write('cg/memory/memory.limit_in_bytes',str(2**63-4096))
        self.write('cg/memory/memory.stat','total_inactive_file 10')
        with patch.object(Path, 'exists', return_value=True):
            r = d.resources()
        self.assertEqual((r['seconds'],r['memory'],r['capacity'],r['limited']),(1,390,524288,False))
        self.assertIsNone(r['hostMemory'])

    def test_game_listener_only(self):
        self.assertIsNone(d.tcp_count(8786))
        self.write('proc/net/tcp','header\n0: 0:2252 0:1234 0A\n1: 0:2252 0:FFFF 01\n2: 0:2253 0:1234 01')
        self.write('proc/net/tcp6','header\n1: 0:2252 0:1234 01\n2: 0:2252 0:FFFF 06')
        self.assertEqual(d.tcp_count(8786),2)

    def test_socket_transitions_and_window(self):
        m = d.Dashboard()
        a,b,c = Socket(),Socket(),Socket()
        m.track(a)
        self.assertEqual(m.clients()[0]['pending'],1)
        m.track(a,'lobby',11)
        m.track(b,'party',11)
        m.track(c,'tower',12)
        self.assertEqual(m.clients(),(dict(lobby=1,party=1,tower=1,pending=0),{11,12}))
        c.closed = True
        for t in range(210):
            m.history.append((t*5,0,1,2))
        self.assertEqual(len(m.history),181)
        with patch.object(d.time,'time',return_value=1900):
            data, ids = m.snapshot()
        self.assertEqual((ids,data['sockets']['tower']),({11},0))
        self.assertEqual(len(data['history']),10)
        self.assertEqual(data['history'][0][0],1000)


if __name__ == '__main__':
    unittest.main()
