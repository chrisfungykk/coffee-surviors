"""Phase 2 Transcendent (Rebirth): server-side rebirth ops.

Two authoritative ops, following the storage pattern (scripts/storage.py):
the client never mutates these fields via a plain save PUT — the op locks
the account FOR UPDATE, validates, rewrites the character entry, bumps rev
and returns the fresh doc, so the client refreshes its save right after.

- POST /api/rebirth        {char}           -> rebirth the character to High Novice
- POST /api/rebirth/choose {char, job}      -> pick the transcendent job

Decisions (docs/plans/phase-2-design.md, all decided 2026-12-09):
- Gate: Base 99 / Job 50 on one of the 12 classic 2nd jobs + Shadow Duel
  trial cleared (stage 'shadow_duel' in stagesCleared). No zeny cost.
- Rebirth resets ONE character (level/exp/jobLevel/jobExp -> 1/0, stats and
  talents cleared, equipped gear auto-unequipped to the account inventory,
  job -> 'high_novice'). Account-level data is untouched (inventory, cards,
  Kafra Points, storage, dyes, pets, achievements, other characters).
- stagesCleared / mvpsDefeated are KEPT. A localRebirth record is written;
  localSecondJob is kept as-is (the save validator compares it verbatim).
- The transcendent job is picked immediately after rebirth (no High Novice
  grind); the pick must match the rebirthed 2nd-job line (bard line splits
  by gender: clown / gypsy). High Novice is barred from T3 / Tower / Arena
  until the trans job is chosen — enforced client-side (stage gates check
  the job) and by the rebirth op's own eligibility rules.
- Job Lv cap for trans jobs is 70 (engine table XK={1:50,2:50,3:70} in
  reference/shared.js — no bundle patch needed). The +20 skill points
  (Job 70 vs 50) fall out of the engine's t5() talent pools automatically.
- Damage step (Q8 follow-up): trans jobs get x1.2 ATK/MATK x per-job
  dmg_more (1.2-2.3, High Priest excepted) via a ha.damageMult hook in
  scripts/rebirth.js. The engine has NO rank-2 x1.1 baseline, so 1.2 x
  dmg_more is the total trans multiplier vs the job2 build. The per-job
  dmg_more values are myRagnarok-assigned tuning (range from Midgard;
  the exact Midgard table is unrecoverable — game_data.gdc is
  script-encrypted), documented in scripts/rebirth.js.
"""

import json
import time

from psycopg.types.json import Jsonb

TRIAL_STAGE = 'shadow_duel'
HIGH_NOVICE = 'high_novice'

# 2nd job -> transcendent job(s). Bard line splits by gender (clown/gypsy).
TRANS = {
    'knight': ['lord_knight'],
    'crusader': ['paladin'],
    'wizard': ['high_wizard'],
    'sage': ['professor'],
    'hunter': ['sniper'],
    'bard': ['clown', 'gypsy'],
    'priest': ['high_priest'],
    'monk': ['champion'],
    'assassin': ['assassin_cross'],
    'rogue': ['stalker'],
    'blacksmith': ['whitesmith'],
    'alchemist': ['creator'],
}
CLASSIC_SECOND_JOBS = frozenset(TRANS)
TRANS_JOBS = frozenset(job for jobs in TRANS.values() for job in jobs)

# Tier 3 stages + Tower / Arena, for the High Novice run gate (Q4: High
# Novice is barred from T3 / Tower / Arena until the trans job is chosen).
# Tier lives in the client's We stage list, so the server keeps the id set.
T3_STAGES = frozenset({'geffen', 'goblin_camp', 'goblin_throne', 'pyramid', 'glast_heim'})
TOWER_ARENA_STAGES = frozenset({'endless', 'mvp_arena'})


def run_gate_error(stage, job, settings):
    """Return (code, status) if a run start must be refused, else None.

    Pure function (no DB) so the contracts can test it directly:
    - Niflheim is refused when the phase2 niflheim function is OFF.
    - Shadow Duel is refused when rebirth is OFF, or for a High Novice /
      already-transcendent character (the trial is for 2nd jobs only).
    - High Novice may not start T3, Tier 4, Tower, or Arena runs.
    Absent phase2 keys mean the shipped defaults (ON for rebirth/niflheim).
    """
    p2 = (settings or {}).get('phase2') or {}
    if stage == 'niflheim' and p2.get('niflheim', True) is False:
        return ('stageDisabled', 403)
    if stage == 'shadow_duel':
        if p2.get('rebirth', True) is False:
            return ('stageDisabled', 403)
        if job == HIGH_NOVICE or job in TRANS_JOBS:
            return ('authority', 403)
    if job == HIGH_NOVICE and (stage in T3_STAGES or stage in TOWER_ARENA_STAGES
                               or stage == 'niflheim'):
        return ('authority', 403)
    return None


def _load_account(con, aid, Reject):
    row = con.execute(
        'SELECT doc,rev FROM localro.accounts WHERE id=%s FOR UPDATE', (aid,)
    ).fetchone()
    if not row:
        raise Reject('session', 401)
    return row


def _save_account(con, aid, doc):
    row = con.execute(
        'UPDATE localro.accounts SET doc=%s,rev=rev+1 WHERE id=%s RETURNING rev',
        (Jsonb(doc), aid),
    ).fetchone()
    return row['rev']


def _find_character(doc, cid, Reject):
    chars = json.loads(doc.get('characters.v1', '[]'))
    char = next((c for c in chars if isinstance(c, dict) and c.get('id') == cid), None)
    if char is None:
        raise Reject('missing', 404, field='rebirth.char')
    return chars, char


def _phase2_settings(settings):
    return (settings or {}).get('phase2') or {}


def _rebirth_enabled(settings):
    return _phase2_settings(settings).get('rebirth', True) is not False


def _line_enabled(settings, base_job):
    lines = _phase2_settings(settings).get('lines') or {}
    return lines.get(base_job, True) is not False


def rebirth(con, aid, body, settings, Reject):
    """Rebirth an eligible 2nd-job character to High Novice.

    body: {'char': <character id>}
    """
    if not _rebirth_enabled(settings):
        raise Reject('authority', 403, field='rebirth.disabled')
    cid = body.get('char')
    if not isinstance(cid, str) or not cid:
        raise Reject('bad', field='rebirth.char')
    row = _load_account(con, aid, Reject)
    doc = dict(row['doc'])
    chars, char = _find_character(doc, cid, Reject)

    job = char.get('job')
    if job not in CLASSIC_SECOND_JOBS:
        # Already transcendent, already High Novice, or a line with no
        # transcendent form (taekwon / ninja / gunslinger).
        raise Reject('authority', 403, field='rebirth.job')
    if not _line_enabled(settings, job):
        raise Reject('authority', 403, field='rebirth.line')
    if (char.get('level') or 0) < 99 or (char.get('jobLevel') or 0) < 50:
        raise Reject('authority', 403, field='rebirth.level')
    if TRIAL_STAGE not in (char.get('stagesCleared') or []):
        raise Reject('authority', 403, field='rebirth.trial')
    if char.get('localRebirth') and char.get('job') == HIGH_NOVICE:
        raise Reject('conflict', 409, field='rebirth.already')

    # Migrations backup (same pattern as the save path): keep the
    # pre-rebirth doc so a bad rebirth can be inspected / restored.
    con.execute(
        'INSERT INTO localro.migrations(account,version,before_doc) '
        'VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',
        (aid, 'rebirth:' + cid, Jsonb(doc)),
    )

    # Reset this character only. Account-level data is untouched.
    char['localRebirth'] = {
        'version': 1,
        'base': job,
        'baseJobLevel': char.get('jobLevel'),
        'baseLevel': char.get('level'),
        'trial': TRIAL_STAGE,
        'at': int(time.time() * 1000),
    }
    char['rebirthCount'] = (char.get('rebirthCount') or 0) + 1
    char['job'] = HIGH_NOVICE
    char['level'] = 1
    char['exp'] = 0
    char['jobLevel'] = 1
    char['jobExp'] = 0
    char['stats'] = {}
    char['talents'] = {}
    char.pop('spec', None)
    char.pop('promotion', None)
    # Equipped gear stays in the account inventory; only the slots clear.
    char['equipped'] = {}
    # stagesCleared / mvpsDefeated / localSecondJob are KEPT by design.

    doc['characters.v1'] = json.dumps(chars, ensure_ascii=False, separators=(',', ':'))
    rev = _save_account(con, aid, doc)
    return {'ok': True, 'rev': rev, 'doc': doc}


def choose_job(con, aid, body, settings, Reject):
    """Pick the transcendent job immediately after rebirth.

    body: {'char': <character id>, 'job': <trans job id>}
    """
    if not _rebirth_enabled(settings):
        raise Reject('authority', 403, field='rebirth.disabled')
    cid = body.get('char')
    job = body.get('job')
    if not isinstance(cid, str) or not cid:
        raise Reject('bad', field='rebirth.char')
    if not isinstance(job, str) or job not in TRANS_JOBS:
        raise Reject('bad', field='rebirth.job')
    row = _load_account(con, aid, Reject)
    doc = dict(row['doc'])
    chars, char = _find_character(doc, cid, Reject)

    if char.get('job') != HIGH_NOVICE or not isinstance(char.get('localRebirth'), dict):
        raise Reject('authority', 403, field='rebirth.state')
    base = char['localRebirth'].get('base')
    if job not in TRANS.get(base, []):
        # The trans job must match the rebirthed 2nd-job line.
        raise Reject('authority', 403, field='rebirth.line')
    if not _line_enabled(settings, base):
        raise Reject('authority', 403, field='rebirth.line')

    char['job'] = job
    char['localRebirth']['job'] = job
    # jobLevel/jobExp stay 1/0; talents stay cleared for re-allocation.
    doc['characters.v1'] = json.dumps(chars, ensure_ascii=False, separators=(',', ':'))
    rev = _save_account(con, aid, doc)
    return {'ok': True, 'rev': rev, 'doc': doc}
