"""Read-only metrics for this game process and its Linux container."""
import asyncio
from collections import deque
from contextlib import suppress
import os
from pathlib import Path
import time
from weakref import WeakKeyDictionary

SAMPLE_SECONDS = 5
WINDOW_SECONDS = 900
PROC = Path('/proc')
CG = Path('/sys/fs/cgroup')


def read(path):
    try:
        return path.read_text(encoding='ascii').strip()
    except (OSError, UnicodeError):
        return ''


def number(text):
    try:
        return int(text)
    except (TypeError, ValueError):
        return None


def fields(path):
    rows = (row.split() for row in read(path).splitlines())
    return {a[0].rstrip(':'): int(a[1]) for a in rows if len(a) >= 2 and a[1].isdigit()}


def system_cpu():
    try:
        with (PROC / 'stat').open('r') as src:
            # guest CPU time is already included in user/nice.
            ticks = list(map(int, src.readline().split()[1:9]))
        return sum(ticks), ticks[3] + ticks[4]
    except (IndexError, OSError, ValueError):
        return None


def resources():
    container = Path('/.dockerenv').exists() or Path('/run/.containerenv').exists()
    try:
        cores = len(os.sched_getaffinity(0))
    except (AttributeError, OSError):
        cores = os.cpu_count() or 1
    mem = fields(PROC / 'meminfo')
    total = mem.get('MemTotal', 0) * 1024 or None
    host_used = (total - 1024 * mem['MemAvailable']) if total and 'MemAvailable' in mem else None
    quota = period = limit = inactive = None
    if container:
        cpu = fields(CG / 'cpu.stat').get('usage_usec')
        cpu = None if cpu is None else cpu / 1e6
        rate = read(CG / 'cpu.max').split()
        if len(rate) == 2:
            quota, period = map(number, rate)
        if cpu is None:
            # Docker installations using cgroup v1.
            for name in ('cpuacct', 'cpu,cpuacct'):
                ns = number(read(CG / name / 'cpuacct.usage'))
                if ns is not None:
                    cpu = ns / 1e9
                    break
            for name in ('cpu', 'cpu,cpuacct'):
                quota = number(read(CG / name / 'cpu.cfs_quota_us'))
                period = number(read(CG / name / 'cpu.cfs_period_us'))
                if period:
                    break
        used = number(read(CG / 'memory.current'))
        limit = number(read(CG / 'memory.max'))
        inactive = fields(CG / 'memory.stat').get('inactive_file')
        if used is None:
            used = number(read(CG / 'memory/memory.usage_in_bytes'))
            limit = number(read(CG / 'memory/memory.limit_in_bytes'))
            inactive = fields(CG / 'memory/memory.stat').get('total_inactive_file')
        if used is not None:
            used = max(0, used - (inactive or 0))
    else:
        cpu = time.process_time()
        rss = fields(PROC / 'self/status').get('VmRSS')
        used = rss * 1024 if rss is not None else None
    if quota and quota > 0 and period and period > 0:
        cores = min(cores, quota / period)
    limited = bool(limit and 0 < limit < (total or 2**60))
    return dict(container=container, cores=cores, seconds=cpu, mono=time.monotonic(),
                memory=used, capacity=limit if limited else total, limited=limited,
                hostMemory=host_used, hostCapacity=total, hostTicks=system_cpu())


def usage(current, prev):
    busy = host = None
    if prev and current['seconds'] is not None and prev['seconds'] is not None:
        dt = current['mono'] - prev['mono']
        dc = current['seconds'] - prev['seconds']
        if dt > 0 and dc >= 0 and current['cores'] == prev['cores']:
            busy = round(100 * dc / dt / current['cores'], 3)
    if prev and prev['hostTicks'] and current['hostTicks']:
        elapsed, idle = (b-a for a,b in zip(prev['hostTicks'], current['hostTicks']))
        if elapsed > 0 and 0 <= idle <= elapsed:
            host = round(100 * (elapsed-idle) / elapsed, 3)
    return busy, host


def tcp_count(port):
    """ESTABLISHED connections on the game listener, including HTTP keepalive."""
    count = 0
    found = False
    for table in ('tcp', 'tcp6'):
        try:
            with (PROC / 'net' / table).open() as src:
                next(src, None)
                for row in src:
                    entry = row.split()
                    if entry[3] == '01' and int(entry[1].rsplit(':', 1)[1], 16) == port:
                        count += 1
                found = True
        except FileNotFoundError:
            continue
        except (OSError, IndexError, ValueError):
            return None
    return count if found else None


def players(con, live):
    # Count accounts, never sessions or characters. A long-running websocket
    # need not have made an HTTP request in the last 90 seconds.
    return con.execute("""SELECT count(*) AS registered,
        count(*) FILTER (WHERE a.id=ANY(%s::bigint[]) OR EXISTS(
          SELECT 1 FROM localro.sessions s WHERE s.account=a.id
          AND s.expires>now() AND s.last_seen>now()-interval '90 seconds')) AS online
        FROM localro.accounts a""", (list(live),)).fetchone()


class Dashboard:
    def __init__(self):
        self.started = time.monotonic()
        self.sockets = WeakKeyDictionary()
        self.history = deque(maxlen=WINDOW_SECONDS // SAMPLE_SECONDS + 1)
        self.last = None
        self.latest = {}

    def track(self, ws, kind='pending', owner=None):
        self.sockets[ws] = (kind, owner)

    def clients(self):
        counts = dict(lobby=0, party=0, tower=0, pending=0)
        owners = set()
        for ws, (kind, uid) in self.sockets.items():
            if not ws.closed:
                counts[kind] += 1
                if uid is not None:
                    owners.add(uid)
        return counts, owners

    async def sample(self):
        raw = await asyncio.to_thread(resources)
        cpu, system = usage(raw, self.last)
        self.last = raw
        stamp = int(time.time())
        self.latest = {k:raw[k] for k in ('container','cores','memory','capacity','limited','hostMemory','hostCapacity')}
        self.latest.update(cpu=cpu, hostCpu=system, sampled=stamp)
        self.history.append((stamp, cpu, raw['memory'], sum(self.clients()[0].values())))

    async def run(self, app):
        async def loop():
            while True:
                await asyncio.sleep(SAMPLE_SECONDS)
                await self.sample()
        await self.sample()
        task = asyncio.create_task(loop())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    def snapshot(self):
        counts, owners = self.clients()
        now = int(time.time())
        points = [p for p in self.history if now-WINDOW_SECONDS <= p[0] <= now]
        return dict(resources=self.latest, sockets=counts, at=now, history=points,
                    uptime=int(time.monotonic()-self.started), interval=SAMPLE_SECONDS), owners


monitor = Dashboard()
