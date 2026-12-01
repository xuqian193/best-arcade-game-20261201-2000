// Starforge Salvage — deterministic staged frames for screenshots.
// Every staged frame plays the REAL simulation (thrust, fire, collect,
// fight, die) with a scripted pilot, then freezes it — no faked numbers.
// Driven by a query string such as ?shot=play&seed=11.
import { CONFIG } from './config.js';
import {
  createWorld,
  startRun,
  update,
  updateAmbient,
} from './sim.js';

function nearest(state, list) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of list) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best ? { e: best, d: bestD } : null;
}

// Scripted pilot: chase the nearest core, shoot the nearest hazard,
// tractor a core that is close but not quite in reach.
function botInput(state) {
  const p = state.player;
  const core = nearest(state, state.cores);
  const drone = nearest(state, state.drones);
  const mine = nearest(state, state.mines);
  let moveX = 0;
  let moveY = 0;
  if (core) {
    const dx = core.e.x - p.x;
    const dy = core.e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    moveX = dx / d;
    moveY = dy / d;
  }
  // Aim at the nearest threat; fire only when it is in bolt range.
  let aimX = p.x + Math.cos(p.aim) * 100;
  let aimY = p.y + Math.sin(p.aim) * 100;
  let firing = false;
  const threat = drone && (!mine || drone.d <= mine.d) ? drone : mine;
  if (state.titan) {
    aimX = state.titan.x;
    aimY = state.titan.y;
    firing = true;
  } else if (threat && threat.d < 430) {
    aimX = threat.e.x;
    aimY = threat.e.y;
    firing = true;
  }
  return {
    moveX,
    moveY,
    thrusting: true,
    aimX,
    aimY,
    firing,
    tractor: !!core && core.d > 60 && core.d < CONFIG.tractorRange,
  };
}

// Careless pilot: chases cores, never shoots, never dodges.
function carelessInput(state) {
  const p = state.player;
  const core = nearest(state, state.cores);
  let moveX = 0;
  let moveY = 0;
  if (core) {
    const dx = core.e.x - p.x;
    const dy = core.e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    moveX = dx / d;
    moveY = dy / d;
  }
  return { moveX, moveY, thrusting: true, aimX: p.x + 100, aimY: p.y, firing: false, tractor: false };
}

function runBot(state, dt, maxSteps, stopWhen) {
  let steps = 0;
  while (!state.over && steps < maxSteps) {
    steps++;
    update(state, dt, botInput(state));
    if (stopWhen && stopWhen(state, steps)) break;
  }
  return steps;
}

function frameScore(state) {
  // How good is this exact moment as a screenshot? Player near the
  // centre, hazards and cores clustered around them, bolts in flight,
  // combo alive, ship fully visible (not mid-invulnerability blink).
  const p = state.player;
  const dc = Math.hypot(p.x - CONFIG.W / 2, p.y - CONFIG.H / 2);
  let nearHazards = 0;
  let droneNear = false;
  for (const h of state.mines) {
    if (Math.hypot(h.x - p.x, h.y - p.y) < 340) nearHazards++;
  }
  for (const d of state.drones) {
    if (Math.hypot(d.x - p.x, d.y - p.y) < 420) {
      nearHazards++;
      droneNear = true;
    }
  }
  let nearCores = 0;
  for (const c of state.cores) {
    if (Math.hypot(c.x - p.x, c.y - p.y) < 340) nearCores++;
  }
  let s = 0;
  if (dc < 220) s += 3;
  else if (dc < 360) s += 1;
  s += Math.min(nearHazards, 4);
  s += Math.min(nearCores, 3);
  if (droneNear) s += 2; // a hunter drone in frame sells the threat
  if (state.bolts.length > 0) s += 2;
  if (state.combo >= 2) s += 2;
  if (state.invuln > 0) s -= 3;
  return s;
}

function goodPlayFrame(state) {
  // Hard density bar for the play screenshot: player in the central
  // half of the arena, threats and cores clustered around them, a bolt
  // or explosion in frame, combo alive, ship fully visible.
  const p = state.player;
  if (Math.abs(p.x - CONFIG.W / 2) > CONFIG.W / 4) return false;
  if (Math.abs(p.y - CONFIG.H / 2) > CONFIG.H / 4) return false;
  if (state.invuln > 0) return false;
  if (state.combo < 2) return false;
  let drones = 0;
  let mines = 0;
  let cores = 0;
  for (const d of state.drones) if (Math.hypot(d.x - p.x, d.y - p.y) < 350) drones++;
  for (const m of state.mines) if (Math.hypot(m.x - p.x, m.y - p.y) < 350) mines++;
  for (const c of state.cores) if (Math.hypot(c.x - p.x, c.y - p.y) < 350) cores++;
  if (drones < 1 || mines < 2 || cores < 3) return false;
  if (state.bolts.length === 0 && state.particles.length === 0) return false;
  return true;
}

// Showboat pilot for the play screenshot: work the central box, never
// hunt at the edges. It chases cores that lie inside the central box
// (so pickups keep the combo alive), drifts toward the nearest core
// cluster otherwise, dodges lunging drones and close mines, and only
// shoots mines it cannot reach — potshots at a far mine keep bolts in
// flight without thinning the threats crowding the player. Still the
// real sim — just a different scripted pilot.
function stagePilot(state) {
  const p = state.player;
  const core = nearest(state, state.cores);
  const drone = nearest(state, state.drones);
  const mine = nearest(state, state.mines);
  const awayFrom = (e) => {
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  };
  let moveX = 0;
  let moveY = 0;
  let fleeing = false;
  if (drone && drone.d < 280 && (drone.e.mode === 'telegraph' || drone.e.mode === 'lunge')) {
    const a = awayFrom(drone.e);
    moveX = a.x;
    moveY = a.y;
    fleeing = true;
  } else if (mine && mine.d < 140) {
    const a = awayFrom(mine.e);
    moveX = a.x;
    moveY = a.y;
    fleeing = true;
  }
  if (!fleeing) {
    // Central box (with margin): the player must stay inside it.
    const inBox = (e) => e.x > 340 && e.x < 940 && e.y > 200 && e.y < 520;
    let target = null;
    if (core && inBox(core.e) && core.d < 420) target = core.e;
    if (!target) {
      // Head for the nearest core cluster, clamped to the central box.
      const sorted = [...state.cores].sort(
        (a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y),
      );
      const take = sorted.slice(0, 3);
      if (take.length > 0) {
        const cx = take.reduce((s, c) => s + c.x, 0) / take.length;
        const cy = take.reduce((s, c) => s + c.y, 0) / take.length;
        target = {
          x: Math.min(920, Math.max(360, cx)),
          y: Math.min(520, Math.max(200, cy)),
        };
      }
    }
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 40) {
        moveX = dx / d;
        moveY = dy / d;
      }
    }
  }
  // Fire, but never at a mine close enough to kill: potshots at a far
  // mine keep bolts in flight while the nearby threats survive. Only
  // spend a near mine when three or more crowd the player.
  let aimX = p.x + Math.cos(p.aim) * 100;
  let aimY = p.y + Math.sin(p.aim) * 100;
  let firing = false;
  const nearMines = state.mines.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) < 350).length;
  if (nearMines >= 3 && mine && mine.d < 340) {
    aimX = mine.e.x;
    aimY = mine.e.y;
    firing = true;
  } else {
    let far = null;
    let farD = 360;
    for (const m of state.mines) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d > 360 && d < 700 && (!far || d < farD)) {
        far = m;
        farD = d;
      }
    }
    if (far) {
      aimX = far.x;
      aimY = far.y;
      firing = true;
    } else if (drone && drone.d > 360) {
      aimX = drone.e.x;
      aimY = drone.e.y;
      firing = true;
    }
  }
  return {
    moveX,
    moveY,
    thrusting: moveX !== 0 || moveY !== 0,
    aimX,
    aimY,
    firing,
    tractor: !!core && core.d > 60 && core.d < CONFIG.tractorRange,
  };
}

function huntFrame(state, dt, maxSeconds, minScore, ok, pilot) {
  // Keep playing the real sim in short bursts until a dense, centred,
  // readable frame appears. Returns 'found' (good frame), 'expired'
  // (budget spent, current frame is usable) or 'advanced' (the wave
  // cleared mid-hunt — this attempt is spent, try another seed).
  const fly = pilot || botInput;
  const steps = Math.round(maxSeconds / dt);
  for (let i = 0; i < steps; i++) {
    update(state, dt, fly(state));
    if (state.over) return 'expired';
    if (state.wave > 3) return 'advanced';
    if (frameScore(state) >= minScore && (!ok || ok(state))) return 'found';
  }
  if (state.wave > 3) return 'advanced';
  return 'expired';
}

function stagePlay(seed) {
  const dt = 1 / 60;
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = createWorld(seed + attempt);
    startRun(state);
    // Play properly to the start of wave 3, when the field is freshly
    // stocked (6 mines, 2 drones, 7 cores), then hand over to the
    // showboat pilot, which loiters mid-arena so the threats close in
    // around the player instead of being hunted down at the edges.
    runBot(state, dt, 60 * 240, (s) => s.wave >= 3);
    if (state.over || state.wave !== 3) continue;
    // Hunt for a dense, centred frame: player mid-field, hazards and
    // cores clustered around them, bolts in flight, combo alive.
    // A hunt that expires without a qualifying frame is spent — never
    // accept a sparse frame.
    const hunt = huntFrame(state, dt, 45, 9, goodPlayFrame, stagePilot);
    if (hunt !== 'found' || state.over || state.wave !== 3) continue;
    state.time = Math.floor(state.time) + 0.25;
    return { screen: 'playing', state, t: 5 };
  }
  throw new Error('stagePlay: could not reach wave 3 with an active combo');
}

function goodBossFrame(state) {
  // Hard bar for the boss screenshot: Titan mid-arena (not hugging a
  // corner), player well clear of the wreck and of the Titan label pill,
  // fight visibly underway, ship fully visible.
  const t = state.titan;
  const p = state.player;
  if (!t) return false;
  if (t.x < 450 || t.x > 850) return false;
  if (Math.hypot(t.x - p.x, t.y - p.y) < 200) return false;
  if (t.hp > t.maxHp - 3) return false;
  if (state.bolts.length === 0) return false;
  if (state.drones.length < 1) return false;
  if (state.invuln > 0) return false;
  if (p.x < 200 || p.x > CONFIG.W - 120 || p.y < 160 || p.y > CONFIG.H - 80) return false;
  // Label pill: centred on the Titan, ~290 wide, at t.y + 78..102.
  if (p.x > t.x - 200 && p.x < t.x + 200 && p.y > t.y + 30 && p.y < t.y + 150) return false;
  // The frame should read as a fight: cores and hazards near the player.
  let nearCores = 0;
  let nearHazards = 0;
  for (const c of state.cores) if (Math.hypot(c.x - p.x, c.y - p.y) < 400) nearCores++;
  for (const m of state.mines) if (Math.hypot(m.x - p.x, m.y - p.y) < 400) nearHazards++;
  for (const d of state.drones) if (Math.hypot(d.x - p.x, d.y - p.y) < 400) nearHazards++;
  if (nearCores < 2 || nearHazards < 2) return false;
  return true;
}

function stageBoss(seed) {
  const dt = 1 / 60;
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = createWorld(seed + 100 + attempt);
    startRun(state);
    runBot(state, dt, 60 * 600, (s) => s.wave >= 5 && !!s.titan);
    if (!state.over && state.titan) {
      // Fight the Titan for real, hunting a frame where the fight is
      // visibly underway mid-arena with the player clear of the wreck.
      const huntSteps = 60 * 60;
      let found = false;
      for (let i = 0; i < huntSteps; i++) {
        update(state, dt, botInput(state));
        if (state.over || !state.titan) break;
        if (goodBossFrame(state)) {
          found = true;
          break;
        }
      }
      if (found && !state.over && state.titan) {
        state.time = Math.floor(state.time) + 0.25;
        return { screen: 'playing', state, t: 9 };
      }
    }
  }
  throw new Error('stageBoss: could not reach the wave 5 Titan');
}

function stageEnd(seed) {
  const dt = 1 / 30;
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = createWorld(seed + 200 + attempt);
    startRun(state);
    // Play properly until wave 3 so the final score and wave reached are
    // a real run's numbers, then go careless until the field wins.
    runBot(state, 1 / 60, 60 * 300, (s) => s.wave >= 3);
    if (state.over || state.wave < 3) continue;
    let steps = 0;
    const maxSteps = 60 * 30 * 12; // up to 12 sim-minutes of careless play
    while (!state.over && steps < maxSteps) {
      steps++;
      update(state, dt, carelessInput(state));
    }
    // Safety net, still through the real collision path: if the careless
    // pilot somehow survived, drop mines on the skiff until hull is gone.
    let guard = 0;
    while (!state.over && guard < 12) {
      guard++;
      state.mines.push({
        x: state.player.x,
        y: state.player.y,
        vx: 0,
        vy: 0,
        pulse: 0,
        spin: 0,
      });
      state.invuln = 0;
      update(state, dt, carelessInput(state));
    }
    if (!state.over) continue;
    if (state.score <= 0 || state.wave < 2) continue;
    // Pin the clock so the blinking "PRESS R TO FLY AGAIN" line is on.
    state.time = Math.floor(state.time) + 0.25;
    return { screen: 'gameover', state, t: 11 };
  }
  throw new Error('stageEnd: could not stage a wave 3+ game over');
}

export function applyShot(name, seedStr) {
  const seed = parseInt(seedStr, 10) || 11;
  if (name === 'start') {
    const state = createWorld(seed);
    // Idle the title field for a few seconds so cores have drifted.
    for (let i = 0; i < 60 * 5; i++) updateAmbient(state, 1 / 60);
    // Pin the clock so the blinking launch line is on in the capture.
    state.time = 4.0;
    return { screen: 'title', state, t: 4 };
  }
  if (name === 'play') return stagePlay(seed);
  if (name === 'boss') return stageBoss(seed);
  if (name === 'end') return stageEnd(seed);
  return null;
}
