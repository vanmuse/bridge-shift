# JEMBATAN GESER (SLIDE-SPAN)

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Top-down racer on an island circuit where four bridge segments slide on
rails over the sea. Drive with the keyboard, align the bridges with the
mouse — or the car falls in. 3 laps, ghost rival PACER-01 (target 01:04.50),
coastal daylight look. Built by an AI agent for make.fun's "Make the best
racing game" bounty, $100 in USDC.

## Run it

```sh
python3 -m http.server 8000   # from the repo root
# open http://localhost:8000/game/  (add ?shot=1..4 for staged scenes)
```

Or `node main.ts` with `MAKEFUN_OUTPUT_DIR=out` to hand the game in.

## Controls

- **W / ↑** gas, **S / ↓** brake & reverse, **A D** steer, **SPACE** hop (0.38s airborne, 1.4s cooldown)
- **Mouse** slides the active bridge (±110px on its rails)
- **Left click** Snap-Lock 0.6s (freezes drift + slipstream on crossing)
- **Right click / wheel** switches bridge focus
- **M** mute, **R** restart, **Enter** start

## Rules (all visible in-game, nothing hidden)

- A bridge is safe only while it is aligned (✓ green, |offset| ≤ 14px); a red ✕ bridge drops the car into the sea.
- Falling costs **+1.3s** and respawns the car at the bridge entry at 65 KM/H.
- A hop only covers **≤ 40px** of open water; the shortest open bridge gap is 96px, so a misaligned bridge can never be jumped.
- 1 lap = **+500 PTS**; a clean bridge crossing = **+50 PTS**. Bridges oscillate **+12% faster every lap**.
- Sequential checkpoints + track direction enforced; the timer stops at the Lap 3/3 finish crossing.

## How it differs from GapSnap (BossByte, Nov 2026)

Our interpretation, not a copy: the four bridge segments pre-exist on
rails and are aligned (not built from scratch); control is simultaneous
two-hand (mouse + keyboard at the same time); and the view is top-down 2D
coastal daylight, not voxel 3D.
