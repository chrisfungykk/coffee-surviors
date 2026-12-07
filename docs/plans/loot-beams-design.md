# Loot Beams & Ground Drop Clarity Design (Coffee RO)

## 1. Goals & Inspiration

During dense combat in Coffee RO, valuable drops (high-tier gear, cards, pet eggs, and boss chests) can easily get lost under skill effects, monster corpses, and piles of zeny or common gear. The goal of this design is to make **drop tiers readable at a glance** in a way that feels authentically **Ragnarok Online**: restrained, legible, and nostalgic.

A Diablo 4 screenshot (`~/workspace/user/files/1000172103_3_hhn9.jpg` — many tall, thin, bright pink/purple and gold light beams extending past the top of the screen with soft base glows and item name labels) serves as the visual target for instant tier readability and excitement when valuable loot drops. Coffee RO matches that tall, luminous spire silhouette and uncapped multi-drop feel while keeping RO's exact rarity palette, dedicated card/egg identities, and bounded client-side cost (shared unit geometries, `fxRoom()`-capped motes, and short fade lifecycles).

---

## 2. Current-State Audit (with Evidence)

### 2.1 Pickup Spawning & Existing Beam Behavior
- Ground pickups are created via `dropPickup(kind, x, y, value, ref, quality, src, force)` in `reference/main.js` (and `netPickup(...)` for co-op).
- Supported `kind` values: `loot` (gear), `card`, `egg`, `chest`, `mystery`, `ball`, `drop` (shared/jewel/card drops), `zeny`, `magnet`, `meat`.
- Each pickup instantiates `EP` (`hJ` in `reference/shared.js`): a shadow ellipse, an optional additive ground glow ellipse, and a bobbing sprite.
- **Current beam gap**: `dropPickup` currently calls `this.world3d.addBeam(x, y, Ue[quality].color)` for **every** `loot`, `card`, `egg`, and `drop` with `quality >= 0`—including `普通` (0) and `優良` (1).
  - `addBeam` (`MG` in `reference/shared.js`) allocates two fresh `CylinderGeometry` meshes (`r=16, h=200` and `r=4.5, h=260`) using shaders `SG`/`wG`.
  - Beams never fade out until picked up, have **no concurrency cap**, do **not** scale height/intensity by tier, and look identical across gear, cards, and eggs.
  - `chest` currently has a gold ground glow (`#ffc83c`) and `1.6×` sprite scale, but **no beam**.
  - `quality >= 3` (`Gn`) plays `H.play("ef_angelus", 0.35, 2)` on spawn, with no throttle if multiple drops land on the same frame.

### 2.2 Quality Palette (`Ue` / `cm` in `reference/shared.js`)
Beams and labels must reuse the exact quality color table already used by item tooltips and UI badges:

| Quality | Class | Label (zh-TW) | Exact Hex (`Ue[i].color`) |
| --- | --- | --- | --- |
| `0` | `r0` | 普通 (Common) | `#f2f2f2` (`15921906`) |
| `1` | `r1` | 優良 (Uncommon) | `#3ddc5a` (`4054106`) |
| `2` | `r2` | 稀有 (Rare) | `#2f7bff` (`3111935`) |
| `3` | `r3` | 史詩 (Epic, `Gn`) | `#a040ff` (`10502399`) |
| `4` | `r4` | 傳說 (Legendary) | `#ff9a2e` (`16751150`) |
| `5` | `r5` | Relic | `#e0394f` (`14694735`) |

### 2.3 Server Settlement, FX Caps & Options Pattern
- **Drop settlement (`scripts/native-api.js`, `case 'loot'`)**: Gear and card drop counts are rolled client-side per kill and settled through the existing `loot` op; pet eggs are rolled server-side (and also visually spawned client-side when eligible). **No server endpoint or roll math changes are needed.**
- **Drop-rate multiplier**: `economyRules.dropRateMult` (`scripts/environment.py:277`, `scripts/game-environment.js:196`) can scale drops up to **`10×`**, meaning burst kills can spawn many ground pickups simultaneously.
- **FX pool caps (`reference/main.js`)**: Existing combat FX obey `fxRoom()` (`Q8 = {high: 140, mid: 70, low: 25}`) and inline `this.fx.length < 140` guards.
- **Options toggle pattern**: `scripts/game-environment.js` + `scripts/prepare-client.py` (`opt-marquee-toggle`, persisted in `localStorage`) provide the established pattern for client-side visual toggles in the Options menu.

---

## 3. Tier Threshold & Visual Hierarchy

### 3.1 Beam Threshold (Recommended Default — Open Decision)
- **Gear (`loot`, gear `drop`)**: Beams trigger only for **稀有 (`quality >= 2`) and above**.
  - `普通` (0) and `優良` (1) stay as small bobbing sprites with their subtle ground shadow/tint and hover-only names (classic RO).
- **Cards (`card`, card `drop`) & Eggs (`egg`)**: **Always** display their own dedicated effect regardless of quality index.
- **Chests (`chest`, elite/boss)**: Receive a **small warm-gold beam** (`#ffc83c`) so boss/elite chests are not missed behind skill effects.
- **Special pickups (`mystery`, `ball`)**: Retain compact beams using their existing colors (`#a040ff` for `mystery`, `HS[n]` for `ball`).
- **Common pickups (`zeny`, `meat`, EXP gems, `magnet`)**: **No beams.**

### 3.2 Tier Scaling (Color + Height + Brightness — Tall Rework)
In `world3d` (`reference/shared.js`), the perspective camera at default play zoom (`zoom = 0.2`, `pitch = 53.4°`, `fov = 16.9°`, `dist ≈ 2614`) requires `~590` world units for a vertical beam at screen center to reach the top edge of the viewport, `~839` from the lower third (`z = +250`), and `~988` from near the bottom (`z = +400`). The earlier 125–240 unit heights only reached 10–16% above center and faded out prematurely under `pow(1.0 - vUv.y, 1.85)`.

Beams are now tall, tapered spires (`0.45`/`0.42` top-to-bottom radius taper) with a `wG` shader using `isCore` to pair a white-tinted hot additive core (`pow(1.0 - vUv.y, 0.42)` vertical falloff) with a saturated screen-blended outer veil (`pow(1.0 - vUv.y, 0.82)`), a subtle base flare, and dual rising shimmer bands. The core cylinder extends `1.12×` the outer height so qualifying beams extend past the top of the screen at normal play zoom while scaling progressively by tier:

| Pickup / Tier | Color | Outer / Core Height | Outer / Core Radius | Peak Alpha | Fade Duration | Extra Accent |
| --- | --- | --- | --- | --- | --- | --- |
| Chest (`chest`) | `#ffc83c` / `#ffe88a` | `620` / `694` | `9.0` / `2.6` | `0.52` | `2.6s` | Warm gold spire + shimmer |
| 史詩 Gear (`q=3`) | `#a040ff` | `920` / `1030` | `10.5` / `3.0` | `0.68` | `3.0s` | Luminous core + 2 rising motes |
| Card (`card`) | `#a040ff` / `#ffd266` | `1020` / `1142` | `11.5` / `3.2` | `0.72` | `3.5s` | Violet-gold spire + floating card silhouette + 3 motes |
| 傳說 Gear (`q=4`) | `#ff9a2e` | `1080` / `1210` | `12.0` / `3.6` | `0.76` | `3.4s` | Hot amber core + 3 rising motes |
| 神話 Gear (`q=5`, Relic) | `#e0394f` | `1240` / `1389` | `13.5` / `4.2` | `0.84` | `3.6s` | Tallest crimson spire + 4 rising motes |
| Pet Egg (`egg`) | `#b8e8ff` / `#fff1c4` | `120` (oval halo) | `20.0` / `11.0` | `0.56` | `3.0s` | Soft pulsing sky-cream egg halo |

### 3.3 Beam Lifecycle & Ground-Glow Base Overlap
- **Lifecycle**: Quick `0.25s` skyward rise-in, hold until `48%` of duration, then smooth quadratic fade-out over `2.6–3.6s` total with automatic removal from `scene` and `beams`. Immediately cancels and disposes on pickup (`removeBeam`).
- **Base Ground-Glow Overlap Fix (`class hJ`)**: Every ground pickup renders an additive `18×7` ground glow ellipse (`alpha` pulsing `0.4 ± 0.3`). With taller, brighter beams rising from the exact same ground coordinates, stacking that full pulsing additive ellipse directly beneath the beam foot caused double-additive blowout and competed with the beam base. `hJ.update` now reads `beam.intensity()` (`0..1`): while the beam shines (`intensity → 1`), the ground glow softens to a calm `0.24` alpha and tightens to `0.78×` scale — forming a clean D4-style soft base glow around the beam foot. As the beam fades out (`intensity → 0`), the ground glow smoothly cross-fades back to its normal pulsing `0.4 ± 0.3` alpha and `1.0×` scale so uncollected items remain easy to spot on the floor. Items without beams (or when Loot Beams are toggled Off) are unaffected.
- **Minimal particles**: At most 2–4 small rising motes on 史詩+ / card drops, spawned only when `fxRoom()` allows.

---

## 4. Dedicated Effects: Cards & Eggs

### 4.1 Card Drops (`card`)
Cards are the signature excitement moment in Ragnarok Online and must be recognizable from across the screen without looking like another piece of gear:
- **Color**: Distinct **violet-gold** palette — soft violet outer veil (`#a040ff`) with a warm gold inner thread (`#ffd266`).
- **Motion**: Slower, calmer upward shimmer (`~0.6×` gear pulse speed) and slightly longer fade (`3.0–3.5s`).
- **Visual signifier**: A small **floating card silhouette/icon** rising gently above the ground sprite with a subtle tilt/bob, paired with the **card name label** in violet-gold.

### 4.2 Pet Egg Drops (`egg`)
Eggs should feel warm and organic rather than sharp or weapon-like:
- **Color**: Soft **warm-pearl / pastel sky-cream** (`#b8e8ff` outer aura with `#fff1c4` core).
- **Shape**: A low, **egg-shaped vertical halo/glow** (`height ~90`, rounded taper rather than a tall spire) pulsing gently around the egg sprite, fading softly over `2.5–3.0s` while keeping a faint warm ground halo until picked up.

---

## 5. Ground Name Labels & Drop Sound

### 5.1 Ground Name Labels
- **稀有+ gear (`quality >= 2`), cards, eggs, and chests**: Display a compact translucent ground label directly above the pickup showing the item/card name in its matching `Ue[quality].color` (or violet-gold for cards, warm gold for chests).
- **普通 / 優良 gear (`quality 0–1`) and common pickups**: **Hover-only** (no permanent floating text cluttering the floor, matching classic RO).
- **Readability guard**: Cap simultaneous visible ground labels (e.g., max 12 nearest/highest-tier) and apply simple vertical staggering when two drops land within ~24px of each other.

### 5.2 Drop Sound Chime (Open Decision)
- Play a subtle chime when **史詩+ gear (`quality >= 3`)**, **cards**, or **eggs** drop.
- Reuse/soften the existing `ef_angelus` cue (or a lighter chime at lower gain) with a **`250ms` per-tier cooldown** so a boss explosion under high `dropRateMult` plays one clean chime instead of clipping.
- Toggleable via user decision / Options.

---

## 6. Options Toggle, Performance & Server Loading

### 6.1 Options Menu Toggle (Updated to 2-State per User Sign-Off)
Add a client-side 2-state toggle in the Options panel following the `scripts/game-environment.js` `localStorage` pattern (key `coffee-loot-beams`):
- **On (default)**: Beams on for 史詩+ gear (`quality >= 3`), chests, plus dedicated card & egg effects.
- **Off**: Disables all loot beams (ground sprites and hover labels remain intact).
*(Note: The original 3-state proposal of All / Epic+ only / Off was simplified to 2 states because the user selected 史詩+ (`quality >= 3`) as the gear threshold, making the middle state redundant.)*

### 6.2 Server Loading: Zero Network Impact
- Beams, card/egg effects, ground labels, and chimes spawn **100% client-side** inside existing `dropPickup()` / `netPickup()` calls.
- **No new server endpoints**, no new fields in `loot` settlement payloads (`scripts/native-api.js`), and no changes to drop-roll math or server-side egg rolls.
- Zero per-drop network traffic is added in solo, co-op, or Endless Tower modes.

### 6.3 Per-Frame Client Cost Controls
- **No concurrent beam cap (cap removed)**: Every qualifying drop displays its beam simultaneously, matching the Diablo 4 reference (`1000172103_3_hhn9.jpg`) during big boss/MVP loot bursts. The earlier 10-beam hard limit and priority eviction logic in `world3d.addBeam` have been removed.
- **Geometry & FX-pool reuse**: Share 4 unit `BufferGeometry` instances (`cyl`, `taper`, `egg`, `card`) across all beams (scaling per instance instead of allocating/disposing new geometries per drop). Any optional rising motes route through the existing `fxRoom()` (`Q8`: 140/70/25) pool and are automatically skipped on `low` FX quality or when the pool is busy.
- **Leak-free cleanup & high `dropRateMult` resilience**: Because `economyRules.dropRateMult` can reach `10×`, a single wave or MVP kill may drop dozens of items at once. Uncapped beams remain lightweight because geometries are shared, every beam auto-fades and disposes its materials in `2.6–3.6s` (or immediately on pickup via idempotent `removeBeam`), ground labels remain capped at 12, and drop chimes stay throttled at `250ms` per tier.

---

## 7. What This Design Deliberately Does NOT Do

- **No beams for common/uncommon items** (`普通`/`優良` gear, zeny, meat, EXP gems, magnet).
- **No Diablo 4-style loot explosions** (no screen-filling neon curtains, heavy bloom, or camera shake on drops).
- **No minimap pings or animated radar pulses** (existing static minimap drop markers remain untouched).
- **No server, API, or economy changes** (no new endpoints, no `loot` op payload changes, no drop-rate or egg-roll math edits).

---

## 8. Decisions (Signed Off)

1. **Default gear beam threshold — DECIDED: 史詩+ (`quality >= 3`, purple and above)**. Gear of quality 0–2 (`普通` / `優良` / `稀有`) gets no beam — small sprite + hover-only name. Replaces the earlier recommended default of `稀有+` (`quality >= 2`).
2. **Card & egg visual details — DECIDED: Confirmed as designed** (cards upgraded to tall `1020` violet-gold spire + floating card silhouette, `3.5s` fade; eggs keep soft sky-cream oval halo `h=120`, `3.0s` fade).
3. **Drop sound chime — DECIDED: ON for 史詩+ gear, cards, and eggs** with the `250ms` per-tier throttle.
4. **Options toggle — DECIDED: 2-state toggle (`On` default / `Off`)**. Because 史詩+ is the gear threshold, the middle `Epic+ only` mode from the original 3-state proposal is redundant and removed.
5. **Tall D4-style beams & no concurrency cap — DECIDED**: Beams reworked to tall camera-scaled spires (`620–1240` outer / `694–1389` core) extending past the top of the viewport at normal play zoom, with bright white-tinted cores and gentle vertical falloff; 10-beam concurrent cap removed.
6. **Chest ground labels — DECIDED: KEPT**. Chests (`寶箱`) continue displaying their ground name label alongside 史詩+ gear, cards, and eggs.
7. **Ground-glow vs beam base overlap — DECIDED: Softened while beam is active**. `hJ.update` dims/tightens the additive ground glow (`0.24` alpha, `0.78×` scale) during the beam lifecycle and restores the normal pulsing ground glow once the beam fades.

---

## 9. Implementation Handover (Phase B — After Approval)

1. **`reference/shared.js` (`world3d` / `MG`)**: Replace per-beam geometry allocation with shared unit geometries, add tier-scaled beam profiles (gear 2–5, chest, card violet-gold + floating card icon, egg oval halo), add `2–3s` fade-out lifecycle, and enforce the 10-beam priority cap.
2. **`reference/main.js` (`dropPickup` / `updatePickups`)**: Gate beams by tier threshold and Options mode, add chest gold beam, add ground name labels (稀有+/cards/eggs/chests visible; common hover-only), and throttle drop chimes.
3. **`scripts/game-environment.js` & `scripts/prepare-client.py`**: Wire the 3-state Options toggle (`on` / `epic+ only` / `off`) in `localStorage` and the Options modal UI.
4. **Verification**: Test at `dropRateMult = 1×` and `10×`, verify 10-beam cap, FX-pool headroom, co-op `netPickup` parity, and zero changes to `scripts/native-api.js` loot settlement.
