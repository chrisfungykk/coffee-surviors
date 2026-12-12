"""Shared Phase 3 job catalog, level limits and release defaults."""
import json
from pathlib import Path

_ADMIN = Path(__file__).resolve().parents[1] / 'admin'
_REGISTRY = json.loads((_ADMIN / 'third-jobs.json').read_bytes())
RELEASE = _REGISTRY['release']
THIRD_JOBS = {row['id']: row for row in _REGISTRY['jobs']}
JOBS = {job['id']: job for job in json.loads((_ADMIN / 'talents.json').read_bytes())['jobs']}
_CAPS = {job['id']: (job['baseLevelCap'], job['jobLevelCap']) for job in JOBS.values()}
_CAPS.update(dict.fromkeys(THIRD_JOBS, (150, 50)))


def level_caps(job_id):
    """Require callers to resolve old promotion records before looking up caps."""
    return _CAPS[job_id]


def defaults(release=RELEASE):
    # Overrides live separately, so an administrator can keep wave two off
    # through an upgrade, even if the release default changes.
    return {
        'thirdJob': True, 'classic': True,
        'second': tuple(map(int, release.split('.'))) >= (3, 2),
        'expanded': True, 'taekwon': False,
        'splendide': True, 'manuk': False, 'dicastes': False, 'abyssLake': False,
        'skillEffects': True, 't5Gear': True, 'bossCards': True, 'petEggs': True,
        'mentor': True, 'languageCleanup': True, 'towerBeyond100': False,
        'arenaExtensions': False,
    }


DEFAULTS = defaults()


def enabled(settings, key):
    return settings.get('phase3', {}).get(key, DEFAULTS[key]) is True
