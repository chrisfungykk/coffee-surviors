"""Phase 3 progression patches for the pinned shared and game bundles."""


def _once(source: str, old: str, new: str) -> str:
    count = source.count(old)
    if count != 1:
        raise ValueError(f"Expected one progression patch target {old!r}, got {count}")
    return source.replace(old, new)


def patch_shared(source: str) -> str:
    # Keep rank 2 at 50. Only the two expanded paths can reach Job 70 directly.
    # Glast Heim uses these same overrides for *attenuation*, independently
    # of the character's cap. Other stages retain their original thresholds.
    source = """const coffeeExpandedCaps=Object.freeze({ninja_master:70,gunslinger_master:70});
export function coffeeJobCap(job) {
  return coffeeExpandedCaps[job] ?? XK[$n(job).rank ?? 1];
}
export function coffeeBaseCap(character) {
  return $n(character.job).rank === 4 ? RQ : 99;
}
""" + source
    for old, new in (
        ('RQ=99,nt="basic"', 'RQ=150,nt="basic"'),
        ("function NQ(t){return Math.round(30*t*t*Yn(1.07,t))}",
         "function NQ(t){return t<99?Math.round(30*t*t*Yn(1.07,t)):t<RQ?25000000+1000000*(t-99):0}"),
        ("XK={1:50,2:50,3:70}", "XK={1:50,2:50,3:70,4:50}"),
        # A descendant inherits the source job's actual talent budget.
        ("Wd(t).includes(a)?XK[$n(a).rank??1]:0", "Wd(t).includes(a)?coffeeJobCap(a):0"),
        # The fourth (transcendent skills) branch is shared across all three
        # specializations and draws on the same earned Job points.
        ("function UK(t,e){return($n(t.job).rank??1)<2||e===void 0||e===t.branch}",
         "function UK(t,e){return($n(t.job).rank??1)<2||t.branch===3||e===void 0||e===t.branch}"),
        ('glast_heim:{map:"geffen_field"',
         'glast_heim:{jobCaps:coffeeExpandedCaps,baseCatchup:{jobs:Object.keys(coffeeExpandedCaps),'
         'exponent:1.04},map:"geffen_field"'),
        ('niflheim:{map:"geffen_field"',
         'niflheim:{baseCatchup:{rank:3,exponent:.96},map:"geffen_field"'),
    ):
        source = _once(source, old, new)
    return source


def patch_game(source: str) -> str:
    # Run before the native engine is derived. Iw (live) and Rw (settlement)
    # must use the same cap; a character does not earn a higher cap from gear
    # or a client-supplied flag. The job registry defines the character rank.
    for old, new in (
        ("import {coffeeTrialContext,", "import {coffeeBaseCap,coffeeJobCap,coffeeTrialContext,"),
        ("function Wi(a){return Oa[_e(a).rank??1]}", "function Wi(a){return coffeeJobCap(a)}"),
        ("Math.min(kh,2*e.level-1)", "Math.min(coffeeBaseCap(e),2*e.level-1)"),
        ("this.jobCap=t.jobCap??1/0",
         "this.baseMax=coffeeBaseCap(e),this.catchup=coffeeCatchup(e,t),"
         "this.jobCap=t.jobCaps?.[e.job]??t.jobCap??1/0"),
        ("new Iw(a,{jobCap:m.jobCap,",
         "new Iw(a,{jobCap:m.jobCap,jobCaps:m.jobCaps,baseCatchup:m.baseCatchup,mobLv:m.mobLv,"),
        # Keep the original, level-attenuated value s for Job EXP. Only this
        # kill's ordinary Base award changes, never totals restored from a run.
        ("this.base+=s,[this.level,this.exp]=Qu(this.level,this.exp,s,Zr,kh)",
         "const earned=coffeeBaseGain(this,e,t,s);"
         "this.base+=earned,[this.level,this.exp]=Qu(this.level,this.exp,earned,Zr,this.baseMax)"),
        ("Qu(a.level,a.exp,n,Zr,kh)", "Qu(a.level,a.exp,n,Zr,coffeeBaseCap(a))"),
        ("s.level>=kh", "s.level>=coffeeBaseCap(s)"),
        ("t.level>=kh", "t.level>=coffeeBaseCap(t)"),
        # Keep the shared branch available before and after choosing a spec.
        ("a.spec!==void 0&&a.spec!==e.branch?", "a.spec!==void 0&&e.branch!==3&&a.spec!==e.branch?"),
        ("e.job===a.job&&A1(a)?", "e.job===a.job&&e.branch!==3&&A1(a)?"),
        ("a.spec!==void 0&&a.spec!==l,x=", "a.spec!==void 0&&l!==3&&a.spec!==l,x="),
        ('k=o?`<div class="spec-pick">', 'k=o&&l!==3?`<div class="spec-pick">'),
        ('${o?" spec-choose":""}', '${o&&l!==3?" spec-choose":""}'),
        ('if(P.reset!==void 0){Z!==P.reset&&', 'if(Z===3)return;if(P.reset!==void 0){Z!==P.reset&&'),
    ):
        source = _once(source, old, new)
    return source + """
function coffeeCatchup(character, stage) {
  const rule=stage.baseCatchup;
  if(!rule || !stage.mobLv) return null;
  const eligible=rule.jobs ? rule.jobs.includes(character.job) : _e(character.job).rank===rule.rank;
  return eligible ? {band:stage.mobLv, exponent:rule.exponent} : null;
}
function coffeeBaseGain(xp, enemyLevel, raw, normal) {
  const rule=xp.catchup;
  // payKill credits mini/MVPs at the player's level. Ordinary enemies on
  // these two maps are synchronized to the stage band by spawnEnemy.
  if(!rule || xp.level<=rule.band || xp.level>=99 || enemyLevel!==rule.band) return normal;
  return raw*xp.baseMult*(Zr(xp.level)/Zr(rule.band))**rule.exponent;
}
"""
