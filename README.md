[![make.fun competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/xuqian193/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/xuqian193/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

# Starforge Salvage

A neon salvage-run arcade game. You pilot a salvage skiff through a
drifting debris field: grab glowing salvage cores, dodge pulsing mines,
outrun hunter drones that lock on and lunge, and every 5th wave face the
Scrap Titan — a segmented wreck whose flashing core is its only weak
point. One rule learned in ten seconds, escalating waves, and scoring
that pays for risk: grab a core while a hazard is close and it pays 3x.

## How to play

| Input | Action |
| --- | --- |
| WASD / Arrow keys | Thrust (inertia + drift — the skiff is weighty but responsive) |
| Mouse | Aim |
| Left click / Space | Fire pulse bolt |
| E / Right click | Tractor beam — yank salvage cores toward you |
| P | Pause |
| M | Mute |
| R | Instant restart |
| Enter / Click | Start |

## Systems

- **Cores & combo** — every pickup within 3 seconds of the last raises
  your multiplier (up to x8). The pickup blip rises in pitch with the
  combo. A hit resets the combo to zero.
- **Graze** — collect a core while any hazard is within ~90px and it
  pays 3x, with a pink `GRAZE!` popup. Risk pays.
- **Waves** — each wave spawns more mines and drones, faster and denser.
  Clearing a wave pays a `WAVE CLEAR` bonus (+500, +100 per wave).
- **Hunter drones** — they stalk, then show a red lock-on line, then
  lunge. A lunge that connects costs a hull; a bump while stalking just
  shoves you.
- **Scrap Titan (every 5th wave)** — sweeps across the field spawning
  drones. Bolts bounce off its hull plates; only the flashing core
  takes damage. A klaxon sounds when it arrives.
- **Hull** — 3 hearts, top-left. A hit costs one hull, with brief
  invulnerability, screen shake, a red flash, and the cause named on
  screen: `MINED!`, `DRONE HIT!`, `TITAN SWEEP!`. Lose all three and
  the game-over screen shows your final score, wave reached, cores
  salvaged, best combo, credits banked, and best score.
- **HUD** — score big at top-center, hull hearts top-left, wave number
  top-right, combo meter under the score, credits (salvage banked)
  top-right.

## Original art & sound

Everything is original and procedural: all sprites are canvas-drawn
vector art (no images, no copied characters or levels), the nebula
background is a 3-layer parallax starfield with drifting nebula blobs,
and all sound is WebAudio synthesis — pickup blips, pulse zaps,
explosion thumps, a Titan klaxon, and a quiet bass-pulse music loop.
No audio files, no external fonts, no network requests at all.

## Run it

```sh
node serve.ts        # http://localhost:8080
node tests/smoke.mjs # live headless-Chrome play test
node shoot.mjs       # regenerate screenshots/ from shots.json
node --test tests/sim.test.mjs
```
