# ZETA SHOOTER — Multi-Session Feature Plan

Status: **PROPOSED — awaiting user sign-off on phase ordering and the open questions at the bottom.**
Nothing in this plan has been implemented yet.

## 1. What this plan delivers

Seven user-requested features, split into **5 sessions** ordered so each session ships a
playable, testable game and the riskiest change (Y-axis camera) comes last:

| Phase | Feature request(s) | Risk |
|---|---|---|
| **1** | Randomized stages · pit hazards (kill player *and* enemies) · exploding barrels | Low–Med |
| **2** | Melee knockback · sword weapon (ranged melee, strong push) | Low |
| **3** | Ranged enemies (keep distance, retreat) · boss · distinct designs for basic/ranged/boss | Med |
| **4** | Limited ammo on picked-up weapons · ammo pickups to refill | Low |
| **5** | Multi-level floors + stairs · camera pitch (Y-axis look, un-clamped to flat X/Z) — **split 5a/5b** | **High** |

## 2. Hard constraints (every phase)

- Single self-contained `project3.html`, **Canvas 2D, ~300 px internal buffer, no libraries, no WebGL.**
- Every change must stay within the per-column raycast + billboard render model. No per-pixel floor casting, no texture maps.
- Must keep working on touch devices (touch controls are **already done** — joystick, look-drag, buttons, AUTO/ON/OFF toggle; do not regress).
- Enemies stay plain vector shapes (SpongeBob is gone). Phase 3 changes designs only with the per-type vector art below.
- Zero thrown errors per frame (the `const items` regression is the cautionary tale). Run the harness after every session (see §7).

## 3. Current-code facts the plan relies on (as of 1022 lines)

| Area | Line | Fact |
|---|---|---|
| MAP | 260 | 24×24 `Uint8Array` rows; `0`=open, nonzero=wall color; fixed `block()` layout; `cellOpen`/`blocked` (4-corner, r=0.24); `castWall` DDA → `{d,k,side}` |
| WEAPONS | 508 | 3 weapons, mags only — **no reserve ammo**; `WEAPON_ORDER` drives slots/swap |
| PLAYER | 516 | `P.mags`, `P.owned`, pickup grants permanent `owned=true` + full mag |
| spawnWave/spawnPickups | 537/560 | Enemy count `2+wave`, chaser-only; pickups: rifle/launcher/med/gren, one-shot |
| ACTIONS | 593 | `melee()` arc ≤2.1 tiles, 6 dmg, **no knockback**; `shoot()` hitscan dot>0.86; launcher = projectile |
| PROJECTILES | 690 | `stepProjectiles` (gravity, wall bounce, fuse) → `explode()` radius dmg to enemies **and** player — reusable for barrels/boss |
| UPDATE | 719 | Enemy AI is chase + weave + drift; contact dmg `<1.15`; `alive===0 → nextWave()` |
| RENDER | 798 | Sky/floor flat gradients; per-column wall `lineH=H/d, top=(H−lineH)/2`; `zbuf[x]`; billboards sorted back-to-front; **ground line hard-coded `H/2 + sh/2`** in every sprite drawer |
| HUD | 968 | Shows mag only (`/ magsize`), no reserve |
| RNG | — | `Math.random`, no seed |

## 4. Phases

### Phase 1 — Randomized stages + hazards (pits, barrels)  *[approved feature, flat map]*

**Goal:** every run generates a different 24×24 map with pits and shootable barrels; connectivity guaranteed; player *or* enemy standing in a pit falls and dies.

**Changes**
- **Seeded RNG:** small `mulberry32` (≈6 lines) with seed from `Date.now()`; store seed in `localStorage('zeta.seed')`; show last seed on pause/death screens (for bug reports). Keep `Math.random` elsewhere.
- **`genMap(seed)`** replaces the fixed `M` initializer (line 260): random blocks/corridors; assign wall color code by region; **flood-fill from player start** — reject layout if reachable open cells < 70% (max 20 retries). Output is still `Uint8Array` rows, so `castWall`/`blocked`/`cellOpen` are untouched.
- **Player start** becomes a fixed safe pocket (e.g. clear 3×3 at map center-ish) carved after generation; `reset()`/menu use it.
- **Pits:** new cell code (e.g. `64`). Passable (`cellOpen` still true), but in `update()`:
  - player on pit → fall anim (≈0.5 s: camera sinks + fade + `SFX`), then `P.hp=0 → gameOver()`.
  - enemy on pit → falls (scale/fade billboard), `e.alive=false`, no score.
  - enemies do **not** path-avoid pits (acceptable risk; see open Q5).
  - **Rendering (low-cost):** pits drawn as **floor decals** — each pit cell projected with the existing billboard transform; ground line `H/2 + (H/ty)/2`, width ≈ `H/ty`, clipped by `zbuf`; dark hole with 1 px lighter rim. Batch: one fill per column segment, same pattern as billboards.
- **Barrels:** entity list `barrels[]` (like pickups): spawn 2–4 per map at random open cells.
  - Hitscan: in `shoot()`, test barrels alongside enemies (same dot + `castWall` LOS), barrel hp=1 (pistol/rifle), 2 (launcher direct).
  - Barrels also trigger in `explode()` (radius, guarded against instant re-detonation with a 0.05 s grace tag) → **chain reactions work for free**.
  - Detonation = `explode({x,y,z:0,r:2.6,dmg:6})` + new SFX (louder `noise()`).
  - Rendering: billboard, orange rectangle w/ black band (reuse `drawPickup` structure).
  - Barrel damage already applies to enemies *and* player via `explode()` — nothing new.

**Reuse:** `explode()` (690), billboard transform + `zbuf` (798+), `randomOpen`, `SFX.noise`.
**New data:** `seed`, `genMap`, `PIT_CODE`, `P.falling` anim state, `barrels[]`, barrel draw fn, 1 SFX.
**Test criteria:** 10 fresh starts → 10 distinct maps, all with a walkable path from start to ≥3 spawn zones (harness can flood-fill `M`); standing on a pit → death screen within 1 s; shooting a barrel → explosion, kills adjacent enemy, can self-damage; barrel chain from grenade; pause/menu/restart all clean; zero harness throws.
**Risks:** map gen producing isolated pockets (mitigated by flood-fill check); pit decals mis-sorted vs billboards (draw decals *before* billboards, both zbuf-clipped).

---

### Phase 2 — Melee knockback + sword  *[approved features]*

**Goal:** melee hits shove enemies; a **sword** weapon strikes out to ~3.5 tiles with a big push.

**Changes**
- **Knockback core:** extend `hitEnemy(e,dmg,dir?)` with optional knockback vector: set `e.kx/e.ky`; in the enemy update loop step `e.x+=e.kx*dt`, `e.ky…` with per-frame friction (`*= Math.pow(0.02,dt)`) and the existing `blocked()` wall check. Impulse ≈ `3.0 * dmg_norm`, capped so a kill doesn't launch enemies 20 tiles.
- **Basic melee:** `melee()` (line ~610) passes knockback 2.2 to every arc hit.
- **Sword:** new entry in `WEAPONS` (`sword: { name:'SWORD', melee:true, … }`) + `WEAPON_ORDER` slot 4 (no ammo, no reload, no mag). `melee()` branches:
  - sword: reach **3.6**, cone dot>0.30, dmg 8, knockback **6.5**, cd 0.55, `meleeSwing 0.30`;
  - default: existing 2.1 / 6 dmg + new knockback.
  - Owned from the start (always in `P.owned`), selectable via **4** / SWAP cycle / `selectWeapon` — no pickup needed (see Q4).
- **Viewmodel:** `drawGun()` branch — pale blade rectangle + guard, plus the existing arc-swing overlay (bigger radius for sword). SFX: `noise()` swoosh, faster for basic.
- HUD: weapon name + slot 4 chip (update `updateHUD` names map + `BIND_ROWS` weapon4 label).

**Reuse:** `melee()` arc test, `meleeSwing` overlay, `hitEnemy`, SFX.
**New data:** `e.kx/e.ky`, sword def, 2 SFX, HUD slot.
**Test criteria:** basic melee visibly separates a touching enemy by ≥0.5 tiles; enemy never pushed *into* a wall (position stays valid); sword reaches an enemy at 3.4 tiles that the default melee misses; sword push ≈ 3× basic; cooldowns enforce no-spam; SWAP cycles pistol→rifle→launcher→sword; zero throws.
**Risks:** knockback jittering enemies against a wall each frame (friction cap + skip if blocked).

---

### Phase 3 — Enemy variety: ranged + boss + distinct designs  *[approved features]*

**Goal:** three enemy types with different silhouettes and behavior; ranged enemies shoot the player, hold ~4–7 tiles, and retreat when cornered; a boss every 3rd wave.

**Changes**
- **Type field** on enemies (`type:'chaser'|'ranged'|'boss'`); `spawnWave` composition:
  - waves 1–2: chasers only (teaches the map);
  - wave 3: first **boss** (1 boss + chasers), then boss every 3rd wave;
  - from wave 4: 40% of spawns are ranged; boss waves: 1 boss + 2 chasers + 2 ranged.
- **Ranged AI** (replaces the chase block in `update()` for `type==='ranged'`):
  - `d < 2.5` → **retreat**: move directly away, same `blocked()` check, spd 1.6;
  - `2.5 ≤ d ≤ 8` → **strafe**: perpendicular weave (reuse `wob`/`drift`), no closing;
  - **fire** when `d ≤ 8`, LOS clear (`castWall` from enemy→player, same check `shoot()` uses on itself), `fireCd` 1.4 s ± 0.4: spawns a projectile `{vx,vy toward player, vz:0.6, fuse:1.6, r:0.9, dmg:8, fromEnemy:true}`;
  - **`stepProjectiles`**: `fromEnemy` projectiles detonate on wall contact (`blocked` → small `explode` with r 0.9, dmg 0 to enemies — player-only damage) instead of bouncing.
  - hp 3, contact dmg 8 (lighter than chaser's 11).
- **Boss:** hp `30 + wave*4`, spd 0.9, contact dmg 16, **knockback-immune ×0.15**, every 2.2 s fires a **3-way spread** (±0.25 rad) of `dmg:10` shots; big (billboard scale ×1.8), persistent **top-center health bar** (HUD, not per-sprite), on death +150 score, guaranteed to drop a med + one ammo pickup (hooks into Phase 4 if later).
- **Designs (vector, plain shapes):**
  - chaser — keep **red rectangle**, add 2 dark "eye" squares (still reads as the classic enemy);
  - ranged — **teal** rectangle, taller (height ×1.15), bright "lens" eye band + small dark gun nub in the direction of the player;
  - boss — **dark red** (≈`#7a1f1f`) at 1.8× scale, black crown band + 3 spike triangles, eyes glow when firing.
- **Score:** chaser 10 (unchanged) · ranged 15 · boss 150.
- SFX: ranged shot (higher `beep` slide), boss roar (low `noise`), boss shot.

**Reuse:** projectile system, `explode`, `castWall` LOS, `hitEnemy` (now with knockback from Phase 2 — ranged types get normal push, boss ×0.15).
**New data:** `type`, `fireCd`, AI branch in `update()`, 3 draw variants in `drawEnemy`, boss bar in HUD, 3 SFX.
**Test criteria:** wave 3 contains a boss with visible health bar; ranged enemy at 6 tiles fires within 2 s when unobstructed, does not fire when a wall is between; at 2 tiles it retreats ≥1 tile; boss spread shot lands 3 distinct impacts; all types killable by every weapon; death screen score math correct; zero throws.
**Risks:** ranged enemies oscillating retreat/strafe at the 2.5/8.0 boundaries (add 0.5-tile hysteresis); enemy projectiles hitting the player through walls (fuse detonation on `blocked` must fire *before* the next step).

---

### Phase 4 — Limited ammo + ammo pickups  *[approved feature; see Q2]*

**Goal:** picked-up weapons have finite reserve ammo; reload draws from the reserve; new **ammo pickups** refill specific weapons (with caps).

**Changes**
- **Model:** add `P.res = {pistol: ∞*, rifle: 0, launcher: 0}` (*see open Q2 — proposal: pistol infinite so the player can never be fully stuck; confirm).
  - `startReload()`: requires `P.res[P.weapon] > 0` (else `SFX.empty()` + `toast('NO RESERVE AMMO')`); reload completion moves `min(magsize − mag, res)` into the mag and decrements `res`.
  - Pickup grant changes: picking up the **rifle** now also gives `res.rifle = 60`; **launcher** gives `res.launcher = 8` (mags as today).
  - **Caps:** rifle 120, launcher 16.
- **Ammo pickups:** new pickup types `ammo_rifle` (label **A**, +40), `ammo_launcher` (label **B**, +4):
  - `spawnPickups`: keep med/gren, and **weapon pickups only spawn for weapons not yet owned**; plus 1–2 random ammo pickups per wave;
  - `tryPickups` branches: add to reserve up to cap, `toast('+40 RIFLE AMMO')` etc.
- **HUD:** `ammoEl` shows `mag / res` (e.g. `12/60`; pistol shows `12/∞`); weapon slot chips gain a tiny reserve dot when owned+empty.
- **Edge cases:** out-of-reserve non-pistol → player can always switch to pistol; HUD `--` state unchanged during reload; empty mag + no reserve → auto-switch suggestion toast on `shoot()`.

**Reuse:** pickup pipeline (`spawnPickups`/`tryPickups`/`drawPickup` letter system), HUD.
**New data:** `P.res`, 2 pickup types, 1 SFX variant, HUD format change.
**Test criteria:** rifle pickup → `40/60`; fire 40 → `0/60`; reload → `40/20`; fire+reload cycle to `0/0` → `shoot()` plays empty, no mag refill; `ammo_rifle` ×2 → `0/100` (cap at 120); pistol `0/∞` still reloads forever; HUD shows `mag/res` in all states incl. RELOADING; zero throws.
**Risks:** nothing structural — pure data/HUD. Biggest behavioral risk is **player frustration** if reserves are too tight → playtest tuning pass at the end of this phase.

---

### Phase 5 — Y-axis: camera pitch, then multi-level floors + stairs  *[approved feature — HIGHEST RISK, split in two]*

#### 5a — Camera pitch (flat maps keep working)  *[do and ship this first]*

- `P.pitch` radians, clamped ±0.55; default 0.
  - **Mouse:** pointer-lock movementY (accumulate, sensitivity 0.0022).
  - **Touch:** vertical drag in the look area (right half) drives pitch (joystick stays movement-only).
- **Render math (the whole change):** per column, with `cp = cos(P.pitch)`:
  ```
  horizon = H/2 + Math.tan(P.pitch) * H/2        // sky above, floor below
  lineH   = (H / d) * cp
  top     = horizon − lineH/2
  ```
  Sky/floor gradient fills use `horizon` instead of `H/2`.
  **Billboard ground line** in every drawer (enemy/pickup/proj/boom, currently `H/2 + sh/2`) becomes `horizon + (H/ty)*cp/2`; sprite heights scale by `cp`. `zbuf` logic unchanged.
- **Cost:** pure arithmetic in the existing per-column loop — no new draw calls, identical frame cost at pitch 0.
- **Test criteria:** at pitch 0 the render is **pixel-identical** to pre-change (screenshot diff in harness); pitch clamps; enemy feet stay glued to the floor at −0.5/+0.5; mouse + touch both work; zero throws.
- **Risks:** horizon/rounding seam between sky and floor at extreme pitch (draw floor fill *after* walls, 1 px overlap trick); touch drag conflicting with button layering (look area is button-free — verify z-order).

#### 5b — Multi-level floors + stairs  *[only after 5a proven]*

**Idea that keeps this cheap:** don't build a 3D engine — **treat height differences as walls**.

- **Data:** `HMAP` = 24×24 `Uint8` per-cell floor height (0 or 1; keep 2 levels — enough for "high ground"). Optional `STAIR` code = ramp cell (rendered as a sloped face, walkable both ways).
- **Movement:** `P.h` (0 or 1). Entering a cell: if `HMAP == P.h` → fine; if diff 1 and cell is a stair → walk (lerp `P.h`); if diff 1 and not a stair → **solid** (extend `blocked()`); `cellOpen` unchanged (raster/cast uses the same grid).
- **`castWall` extension (the only core change):** during the DDA step, after the existing wall check, also check `HMAP[mapY][mapX] !== P.h` → hit, with `k = face height marker` (1 = low step face, else full wall). Everything downstream (`d`, `side`, zbuf) is untouched.
- **Rendering a height face:** wall hit on a height-diff cell draws `lineH` from that cell's floor level to its top — i.e. a *shorter* face for 1-level steps, *full* for walls above level 1. One extra branch in the existing fill.
- **Sprites on other levels:** billboard vertical offset `(ref.h − P.h) * (H/ty)*cp` added to ground line — enemies/pickups on high ground correctly float above the horizon; occlusion vs `zbuf` unchanged.
- **Map gen:** extend Phase 1's `genMap` — carve 1–2 raised platforms (height 1) with stair entries, never covering the start pocket or >30% of open cells; pits (Phase 1) stay at level 0.
- **Pits gain meaning:** a pit at level 0 under a level-1 platform becomes a genuine drop-hazard.
- **Low-end guarantee:** still per-column DDA + billboards; height adds ~2 integer compares per DDA step and one branch per column. No per-pixel work.
- **Test criteria:** player can climb a stair, reach high ground, see *over* level-0 enemies; level-1 enemies shoot down at the player correctly (impact point on ground line of *their* cell); falling off an un-staired edge blocked (no clip-through); stairs walkable both directions; 60 fps budget preserved at 300 px buffer (harness frame-time sampling); zero throws.
- **Risks:** DDA edge cases at stair boundaries (mitigate: stair cells are 1-tile thick, always paired with a level cell); sprite offset sign errors (unit-test a sprite at +1 and −1 vs camera with pitch 0 and ±0.5); enemies pathing onto one-level cliffs (they're blocked — they path around, acceptable).

## 5. Execution model per session (repeat for each phase)

1. Re-read this phase's **sections to touch** (line refs above) + run the harness baseline.
2. Implement in small commits of edits; keep the file self-contained; no new globals without a comment.
3. Extend the Node harness with this phase's scenarios (see §7) and run it to green (zero throws, assertions pass).
4. Open the game in the in-app browser for a visual pass (esp. render-sensitive phases 1-pits, 3-designs, 5a/5b).
5. Update this file: mark phase ✅, note deviations; carry leftovers into the next session's first bullet.

## 6. Open questions (answer before Phase 1 starts)

1. **Order:** OK with 1→2→3→4→5 (Y-axis last as the big risk)? Want any phase moved?
2. **Starter pistol reserve:** infinite (recommended — no soft-lock) or finite?
3. **Boss cadence:** every 3rd wave (3, 6, 9…) as proposed?
4. **Sword:** dedicated 4th weapon slot (proposal) or should it *replace* the generic melee button?
5. **Enemies + pits:** fine with enemies walking into pits and dying, or should they avoid pit cells?
6. **2 levels or more** in 5b (proposal: 2 levels + stairs is the low-end-safe ceiling)?

## 7. Test harness (already built, do not rebuild)

- **Path:** `C:/Users/nicky/.lmstudio/scratchpads/q7/harness.js` (scratchpads are ephemeral — if missing, regenerate: it mocks browser + touch device, extracts the IIFE from `project3.html`, and drives real `startGame`/fire/reload/melee/grenade/move/pause + touch buttons/joystick/look-drag).
- **Node:** `C:/Users/nicky/.lmstudio/.internal/utils/node.exe`
- **Usage:** `node harness.js "D:/websites/Nicholas-Leonardis-main/Nicholas-Leonardis-main/project3.html"`
- Per-phase, add scenario steps (e.g. Phase 1: flood-fill `M`, pit-stand assertion, barrel-kill assertion; Phase 5a: pitch 0 pixel-diff vs baseline).

## 8. Done so far (context — do not redo)

- `const items` → `let items` render crash fixed (was the cause of "enemies invisible / HP & ammo frozen").
- SpongeBob removed; enemies are plain red rectangles (until Phase 3, with user approval of per-type vector art).
- **Touch controls complete:** AUTO/ON/OFF toggle, joystick (≥82% push = sprint), right-half look-drag, 6 action buttons, hold-fire = auto, SWAP cycles owned weapons, mobile media-query layout fixes. Tested clean.
