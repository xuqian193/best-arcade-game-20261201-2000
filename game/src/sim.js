// Starforge Salvage — pure simulation. No DOM, no audio, no Math.random:
// every random choice comes from state.rng, so the same seed + the same
// input script replays bit-for-bit. The browser loop and the staged
// screenshots both drive this file.
import { CONFIG as C } from './config.js';
import { angle, mulberry32, range } from './random.js';

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    rng,
    time: 0,
    screen: 'title', // title | playing | gameover (owned by main.js, kept here for shots)
    over: false,
    paused: false,
    wave: 1,
    waveState: 'spawning', // spawning | fighting | clear
    banner: '',
    bannerTime: 0,
    score: 0,
    credits: 0,
    coresCollected: 0,
    bestCombo: 0,
    combo: 0,
    comboTimer: 0,
    hull: C.startHull,
    invuln: 0,
    shake: 0,
    flash: 0,
    deathCause: '',
    deaths: 0,
    spawnQueue: { mines: 0, drones: 0 },
    spawnTimer: 0,
    titan: null,
    titanTimer: 0,
    player: {
      x: C.W / 2,
      y: C.H / 2,
      vx: 0,
      vy: 0,
      aim: 0,
      fireCd: 0,
      thrusting: false,
      alive: true,
    },
    cores: [],
    mines: [],
    drones: [],
    bolts: [],
    particles: [],
    popups: [],
    // Ambient decor for the title screen: drifting cores and mines that
    // never hurt anyone while the title is up.
    ambient: true,
    stats: { shots: 0, hits: 0, minesDestroyed: 0, dronesDestroyed: 0 },
  };
  // Seed the field with drifting cores so the title screen is alive.
  for (let i = 0; i < 9; i++) spawnCore(state, true);
  for (let i = 0; i < 3; i++) spawnMine(state, true);
  return state;
}

function edgeSpawn(state) {
  // Spawn at an arena edge, far from the player.
  const p = state.player;
  for (let tries = 0; tries < 12; tries++) {
    const side = Math.floor(state.rng() * 4);
    let x;
    let y;
    if (side === 0) {
      x = range(state.rng, C.spawnMargin, C.W - C.spawnMargin);
      y = C.spawnMargin;
    } else if (side === 1) {
      x = range(state.rng, C.spawnMargin, C.W - C.spawnMargin);
      y = C.H - C.spawnMargin;
    } else if (side === 2) {
      x = C.spawnMargin;
      y = range(state.rng, C.spawnMargin, C.H - C.spawnMargin);
    } else {
      x = C.W - C.spawnMargin;
      y = range(state.rng, C.spawnMargin, C.H - C.spawnMargin);
    }
    if (Math.hypot(x - p.x, y - p.y) >= C.spawnClear) return { x, y };
  }
  return { x: C.spawnMargin, y: C.spawnMargin };
}

export function spawnCore(state, anywhere = false) {
  const pos = anywhere
    ? { x: range(state.rng, 60, C.W - 60), y: range(state.rng, 60, C.H - 60) }
    : edgeSpawn(state);
  const a = angle(state.rng);
  const sp = range(state.rng, 8, C.coreDrift);
  state.cores.push({
    x: pos.x,
    y: pos.y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    spin: range(state.rng, 0.6, 2.2),
    phase: state.rng() * Math.PI * 2,
    hue: state.rng() < 0.7 ? 'amber' : 'cyan',
  });
}

export function spawnMine(state, anywhere = false) {
  const pos = anywhere
    ? { x: range(state.rng, 60, C.W - 60), y: range(state.rng, 60, C.H - 60) }
    : edgeSpawn(state);
  const a = angle(state.rng);
  const sp = range(state.rng, 12, C.mineDrift) * C.waveSpeed(state.wave);
  state.mines.push({
    x: pos.x,
    y: pos.y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    pulse: state.rng() * Math.PI * 2,
    spin: range(state.rng, 0.4, 1.4),
  });
}

export function spawnDrone(state) {
  const pos = edgeSpawn(state);
  state.drones.push({
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    hp: C.droneHp,
    mode: 'stalk', // stalk -> telegraph -> lunge -> recover
    modeT: range(state.rng, 0.8, 1.6),
    lx: 0,
    ly: 0,
    flash: 0,
  });
}

export function spawnTitan(state) {
  state.titan = {
    x: C.W / 2,
    y: 130,
    vx: 0,
    vy: 0,
    hp: C.titanHp,
    maxHp: C.titanHp,
    dir: state.rng() < 0.5 ? 1 : -1,
    sweepT: 0,
    spawnT: 2.0,
    coreFlash: 0,
    dead: false,
  };
  state.titanTimer = 0;
}

export function startWave(state) {
  const n = state.wave;
  state.waveState = 'spawning';
  state.spawnQueue.mines = C.minesPerWave(n);
  state.spawnQueue.drones = n % 5 === 0 ? 0 : C.dronesPerWave(n);
  state.spawnTimer = 0.4;
  if (n % 5 === 0) {
    spawnTitan(state);
    state.banner = 'WARNING — SCRAP TITAN';
    state.bannerTime = C.waveBannerTime;
  } else {
    state.banner = 'WAVE ' + n;
    state.bannerTime = 1.6;
  }
  // Top the field back up with cores each wave.
  while (state.cores.length < 7) spawnCore(state);
}

export function startRun(state) {
  state.screen = 'playing';
  state.ambient = false;
  state.over = false;
  state.score = 0;
  state.credits = 0;
  state.coresCollected = 0;
  state.bestCombo = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.hull = C.startHull;
  state.invuln = 0;
  state.wave = 1;
  state.deaths = 0;
  state.deathCause = '';
  state.cores = [];
  state.mines = [];
  state.drones = [];
  state.bolts = [];
  state.particles = [];
  state.popups = [];
  state.titan = null;
  state.player.x = C.W / 2;
  state.player.y = C.H / 2;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.alive = true;
  for (let i = 0; i < 8; i++) spawnCore(state, true);
  startWave(state);
}

function addPopup(state, x, y, text, color, big = false) {
  state.popups.push({ x, y, text, color, big, life: 1.1, max: 1.1 });
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = angle(state.rng);
    const sp = range(state.rng, speed * 0.3, speed);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: range(state.rng, 0.35, 0.8),
      max: 0.8,
      size: range(state.rng, 2, 5),
      color,
    });
  }
}

function nearestHazardDist(state, x, y) {
  let best = Infinity;
  for (const m of state.mines) best = Math.min(best, Math.hypot(m.x - x, m.y - y));
  for (const d of state.drones) best = Math.min(best, Math.hypot(d.x - x, d.y - y));
  if (state.titan) best = Math.min(best, Math.hypot(state.titan.x - x, state.titan.y - y));
  return best;
}

function collectCore(state, core) {
  const graze = nearestHazardDist(state, core.x, core.y) <= C.grazeRange;
  state.combo += 1;
  state.comboTimer = C.comboWindow;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  const mult = Math.min(state.combo, C.comboMax);
  let pts = C.coreBase * mult;
  if (graze) pts *= C.grazeMult;
  state.score += pts;
  state.credits += C.creditsPerCore;
  state.coresCollected += 1;
  addPopup(
    state,
    core.x,
    core.y - 18,
    '+' + pts + (graze ? ' GRAZE!' : ''),
    graze ? '#ff5df2' : '#ffd166',
    graze,
  );
  burst(state, core.x, core.y, core.hue === 'amber' ? '#ffd166' : '#35f1ff', graze ? 18 : 10, 220);
  return graze;
}

function damagePlayer(state, cause) {
  if (state.invuln > 0 || state.over) return false;
  state.hull -= 1;
  state.deaths += 1;
  state.deathCause = cause;
  state.combo = 0;
  state.comboTimer = 0;
  state.invuln = C.invulnTime;
  state.shake = C.shakeTime;
  state.flash = C.flashTime;
  burst(state, state.player.x, state.player.y, '#ff4d5e', 26, 320);
  if (state.hull <= 0) {
    state.over = true;
    state.screen = 'gameover';
    state.player.alive = false;
    burst(state, state.player.x, state.player.y, '#ff9f1c', 60, 420);
    burst(state, state.player.x, state.player.y, '#35f1ff', 40, 300);
  }
  return true;
}

function explodeMine(state, mine, idx) {
  state.mines.splice(idx, 1);
  burst(state, mine.x, mine.y, '#ff4d5e', 22, 300);
  burst(state, mine.x, mine.y, '#ffd166', 12, 180);
  state.score += C.mineScore;
  state.stats.minesDestroyed += 1;
  addPopup(state, mine.x, mine.y - 14, '+' + C.mineScore, '#ff8a7a');
}

function killDrone(state, drone, idx) {
  state.drones.splice(idx, 1);
  burst(state, drone.x, drone.y, '#ff5df2', 24, 300);
  burst(state, drone.x, drone.y, '#ffffff', 10, 200);
  state.score += C.droneScore;
  state.stats.dronesDestroyed += 1;
  addPopup(state, drone.x, drone.y - 14, '+' + C.droneScore, '#ff5df2');
}

function killTitan(state) {
  const t = state.titan;
  state.titan = null;
  state.score += C.titanScore;
  state.credits += 500;
  addPopup(state, t.x, t.y - 60, '+' + C.titanScore + ' TITAN DOWN!', '#35f1ff', true);
  burst(state, t.x, t.y, '#ff9f1c', 70, 460);
  burst(state, t.x, t.y, '#ff5df2', 50, 380);
  burst(state, t.x, t.y, '#ffffff', 30, 260);
  for (let i = 0; i < 5; i++) spawnCore(state);
}

function driftWrap(e) {
  if (e.x < -30) e.x = C.W + 28;
  if (e.x > C.W + 30) e.x = -28;
  if (e.y < -30) e.y = C.H + 28;
  if (e.y > C.H + 30) e.y = -28;
}

export function updateAmbient(state, dt) {
  // Title screen idling: cores and mines drift, nothing can hurt anyone.
  state.time += dt;
  for (const c of state.cores) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.phase += c.spin * dt;
    driftWrap(c);
  }
  for (const m of state.mines) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.pulse += dt * 3;
    driftWrap(m);
  }
  if (state.cores.length < 9 && state.rng() < dt * 0.5) spawnCore(state, true);
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

export function update(state, dt, input) {
  if (state.over || state.paused) return;
  dt = Math.min(dt, 1 / 20);
  state.time += dt;
  const p = state.player;

  if (state.bannerTime > 0) state.bannerTime -= dt;
  if (state.invuln > 0) state.invuln -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.flash > 0) state.flash -= dt;
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // --- Player thrust with inertia ---
  if (input.thrusting) {
    p.vx += input.moveX * C.thrust * dt;
    p.vy += input.moveY * C.thrust * dt;
    p.thrusting = true;
  } else {
    p.thrusting = false;
  }
  const damp = Math.exp(-C.drag * dt);
  p.vx *= damp;
  p.vy *= damp;
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > C.maxSpeed) {
    p.vx = (p.vx / spd) * C.maxSpeed;
    p.vy = (p.vy / spd) * C.maxSpeed;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (p.x < C.playerRadius) {
    p.x = C.playerRadius;
    p.vx = Math.abs(p.vx) * C.bounce;
  }
  if (p.x > C.W - C.playerRadius) {
    p.x = C.W - C.playerRadius;
    p.vx = -Math.abs(p.vx) * C.bounce;
  }
  if (p.y < C.playerRadius) {
    p.y = C.playerRadius;
    p.vy = Math.abs(p.vy) * C.bounce;
  }
  if (p.y > C.H - C.playerRadius) {
    p.y = C.H - C.playerRadius;
    p.vy = -Math.abs(p.vy) * C.bounce;
  }
  p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);

  // --- Firing ---
  p.fireCd -= dt;
  if (input.firing && p.fireCd <= 0) {
    p.fireCd = C.fireCooldown;
    const a = p.aim;
    state.bolts.push({
      x: p.x + Math.cos(a) * 22,
      y: p.y + Math.sin(a) * 22,
      vx: Math.cos(a) * C.boltSpeed + p.vx * 0.4,
      vy: Math.sin(a) * C.boltSpeed + p.vy * 0.4,
      life: C.boltLife,
    });
    state.stats.shots += 1;
  }

  // --- Tractor beam: yank nearby cores toward the skiff ---
  if (input.tractor) {
    for (const c of state.cores) {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d < C.tractorRange && d > 1) {
        c.vx += (dx / d) * C.tractorPull * dt;
        c.vy += (dy / d) * C.tractorPull * dt;
      }
    }
  }

  // --- Cores: drift, magnet, collect ---
  for (let i = state.cores.length - 1; i >= 0; i--) {
    const c = state.cores[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.phase += c.spin * dt;
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < C.magnetRadius && d > 1) {
      c.vx += (dx / d) * 260 * dt;
      c.vy += (dy / d) * 260 * dt;
    }
    // Gentle drag so tractor/magnet velocity settles.
    c.vx *= Math.exp(-0.6 * dt);
    c.vy *= Math.exp(-0.6 * dt);
    driftWrap(c);
    if (d < C.collectRadius) {
      collectCore(state, c);
      state.cores.splice(i, 1);
    }
  }
  // Keep the field stocked: a slow trickle of new cores.
  if (state.cores.length < 5 && state.rng() < dt * 0.8) spawnCore(state);

  // --- Spawning ---
  if (state.waveState === 'spawning') {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      if (state.spawnQueue.mines > 0) {
        spawnMine(state);
        state.spawnQueue.mines -= 1;
      } else if (state.spawnQueue.drones > 0) {
        spawnDrone(state);
        state.spawnQueue.drones -= 1;
      }
      state.spawnTimer = C.spawnInterval;
      if (state.spawnQueue.mines === 0 && state.spawnQueue.drones === 0) {
        state.waveState = 'fighting';
      }
    }
  }

  // --- Mines ---
  for (let i = state.mines.length - 1; i >= 0; i--) {
    const m = state.mines[i];
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.pulse += dt * 3;
    m.spin += dt;
    driftWrap(m);
    if (Math.hypot(m.x - p.x, m.y - p.y) < C.mineRadius + C.playerRadius - 4) {
      explodeMine(state, m, i);
      damagePlayer(state, 'MINED!');
    }
  }

  // --- Drones ---
  for (let i = state.drones.length - 1; i >= 0; i--) {
    const d = state.drones[i];
    d.modeT -= dt;
    d.flash = Math.max(0, d.flash - dt);
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dist = Math.hypot(dx, dy) || 1;
    const spdMul = C.waveSpeed(state.wave);
    if (d.mode === 'stalk') {
      d.vx = (dx / dist) * C.droneStalkSpeed * spdMul;
      d.vy = (dy / dist) * C.droneStalkSpeed * spdMul;
      if (d.modeT <= 0 && dist < 420) {
        d.mode = 'telegraph';
        d.modeT = C.droneTelegraph;
      }
    } else if (d.mode === 'telegraph') {
      d.vx *= Math.exp(-4 * dt);
      d.vy *= Math.exp(-4 * dt);
      d.lx = p.x;
      d.ly = p.y;
      if (d.modeT <= 0) {
        d.mode = 'lunge';
        d.modeT = C.droneLungeTime;
        const la = Math.atan2(d.ly - d.y, d.lx - d.x);
        d.vx = Math.cos(la) * C.droneLungeSpeed * spdMul;
        d.vy = Math.sin(la) * C.droneLungeSpeed * spdMul;
      }
    } else if (d.mode === 'lunge') {
      if (d.modeT <= 0) {
        d.mode = 'recover';
        d.modeT = C.droneCooldown;
      }
    } else {
      d.vx *= Math.exp(-2 * dt);
      d.vy *= Math.exp(-2 * dt);
      if (d.modeT <= 0) {
        d.mode = 'stalk';
        d.modeT = range(state.rng, 0.8, 1.6);
      }
    }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.x < 20) d.x = 20;
    if (d.x > C.W - 20) d.x = C.W - 20;
    if (d.y < 20) d.y = 20;
    if (d.y > C.H - 20) d.y = C.H - 20;
    if (Math.hypot(d.x - p.x, d.y - p.y) < C.droneRadius + C.playerRadius - 4) {
      // A lunge that connects hurts; a bump while stalking just shoves.
      if (d.mode === 'lunge' || d.mode === 'telegraph') {
        killDrone(state, d, i);
        damagePlayer(state, 'DRONE HIT!');
        continue;
      }
      // Soft push apart so a stalk bump is not a free hit.
      const push = 60 * dt;
      p.vx += (dx / dist) * -push * 8;
      p.vy += (dy / dist) * -push * 8;
    }
  }

  // --- Scrap Titan ---
  const t = state.titan;
  if (t && !t.dead) {
    t.sweepT += dt;
    t.coreFlash += dt;
    t.x += t.dir * 95 * dt;
    if (t.x < 180) {
      t.x = 180;
      t.dir = 1;
    }
    if (t.x > C.W - 180) {
      t.x = C.W - 180;
      t.dir = -1;
    }
    t.y = 130 + Math.sin(t.sweepT * 0.9) * 55;
    t.spawnT -= dt;
    if (t.spawnT <= 0 && state.drones.length < C.titanMaxDrones) {
      t.spawnT = C.titanSpawnInterval;
      const d = {
        x: t.x + range(state.rng, -70, 70),
        y: t.y + 60,
        vx: 0,
        vy: 0,
        hp: C.droneHp,
        mode: 'stalk',
        modeT: 0.6,
        lx: 0,
        ly: 0,
        flash: 0,
      };
      state.drones.push(d);
    }
    if (Math.hypot(t.x - p.x, t.y - p.y) < C.titanRadius + C.playerRadius - 10) {
      damagePlayer(state, 'TITAN SWEEP!');
    }
  }

  // --- Bolts ---
  for (let i = state.bolts.length - 1; i >= 0; i--) {
    const b = state.bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let dead = b.life <= 0 || b.x < -20 || b.x > C.W + 20 || b.y < -20 || b.y > C.H + 20;
    if (!dead) {
      // Mines.
      for (let j = state.mines.length - 1; j >= 0; j--) {
        const m = state.mines[j];
        if (Math.hypot(m.x - b.x, m.y - b.y) < C.mineRadius + C.boltRadius) {
          explodeMine(state, m, j);
          state.stats.hits += 1;
          dead = true;
          break;
        }
      }
    }
    if (!dead) {
      for (let j = state.drones.length - 1; j >= 0; j--) {
        const d = state.drones[j];
        if (Math.hypot(d.x - b.x, d.y - b.y) < C.droneRadius + C.boltRadius) {
          d.hp -= C.boltDamage;
          d.flash = 0.12;
          state.stats.hits += 1;
          burst(state, b.x, b.y, '#ff5df2', 5, 160);
          if (d.hp <= 0) killDrone(state, d, j);
          dead = true;
          break;
        }
      }
    }
    if (!dead && state.titan) {
      const tt = state.titan;
      const dc = Math.hypot(tt.x - b.x, tt.y - b.y);
      if (dc < C.titanCoreRadius + C.boltRadius) {
        tt.hp -= C.boltDamage;
        tt.coreFlash = 0;
        state.stats.hits += 1;
        burst(state, b.x, b.y, '#35f1ff', 6, 200);
        if (tt.hp <= 0) killTitan(state);
        dead = true;
      } else if (dc < C.titanRadius + C.boltRadius) {
        // Hull hit: sparks, no damage — the core is the weak point.
        burst(state, b.x, b.y, '#8a93a6', 3, 120);
        dead = true;
      }
    }
    if (dead) state.bolts.splice(i, 1);
  }

  // --- Particles & popups ---
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-2 * dt);
    pt.vy *= Math.exp(-2 * dt);
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pu = state.popups[i];
    pu.y -= 34 * dt;
    pu.life -= dt;
    if (pu.life <= 0) state.popups.splice(i, 1);
  }

  // --- Wave clear ---
  if (
    !state.over &&
    state.waveState === 'fighting' &&
    state.mines.length === 0 &&
    state.drones.length === 0 &&
    !state.titan
  ) {
    const bonus = C.waveClearBase + state.wave * 100;
    state.score += bonus;
    state.credits += 100;
    state.banner = 'WAVE CLEAR  +' + bonus;
    state.bannerTime = C.waveBannerTime;
    state.wave += 1;
    state.waveState = 'spawning';
    state.spawnQueue.mines = 0;
    state.spawnQueue.drones = 0;
    startWave(state);
  }
}

// Snapshot of the numbers the HUD and the game-over screen show.
export function hudSnapshot(state) {
  return {
    score: state.score,
    credits: state.credits,
    hull: state.hull,
    wave: state.wave,
    combo: state.combo,
    comboMult: Math.min(Math.max(state.combo, 1), C.comboMax),
    comboFrac: state.combo > 0 ? state.comboTimer / C.comboWindow : 0,
    cores: state.coresCollected,
    bestCombo: state.bestCombo,
    over: state.over,
    deathCause: state.deathCause,
  };
}
