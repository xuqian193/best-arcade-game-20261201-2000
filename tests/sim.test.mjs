// Starforge Salvage — unit tests for the pure simulation (node:test).
// The sim takes no DOM and no Math.random, so every test is deterministic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../game/src/config.js';
import {
  createWorld,
  spawnDrone,
  spawnMine,
  startRun,
  startWave,
  update,
} from '../game/src/sim.js';

const IDLE = {
  moveX: 0,
  moveY: 0,
  thrusting: false,
  aimX: 640,
  aimY: 360,
  firing: false,
  tractor: false,
};

function step(state, input, seconds, dt = 1 / 60) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) update(state, dt, input);
}

function placeCoreAtPlayer(state, x, y) {
  state.cores.push({ x, y, vx: 0, vy: 0, spin: 1, phase: 0, hue: 'amber' });
}

function placeMineAtPlayer(state) {
  state.mines.push({
    x: state.player.x,
    y: state.player.y,
    vx: 0,
    vy: 0,
    pulse: 0,
    spin: 0,
  });
}

test('wave scaling: later waves spawn more mines and drones', () => {
  const s1 = createWorld(11);
  startRun(s1);
  assert.equal(s1.spawnQueue.mines, CONFIG.minesPerWave(1));
  assert.equal(s1.spawnQueue.drones, 0);

  const s3 = createWorld(11);
  startRun(s3);
  s3.wave = 3;
  startWave(s3);
  assert.equal(s3.spawnQueue.mines, CONFIG.minesPerWave(3));
  assert.ok(CONFIG.minesPerWave(3) > CONFIG.minesPerWave(1));
  assert.ok(s3.spawnQueue.drones >= 2);
});

test('combo scoring: a second quick pickup pays more than the first', () => {
  const s = createWorld(11);
  startRun(s);
  s.mines = [];
  s.drones = [];
  placeCoreAtPlayer(s, s.player.x, s.player.y);
  step(s, IDLE, 0.05);
  const first = s.score;
  assert.equal(first, 100); // combo 1, mult 1, no graze
  assert.equal(s.combo, 1);
  placeCoreAtPlayer(s, s.player.x, s.player.y);
  step(s, IDLE, 0.05);
  assert.ok(s.score - first > first, 'second pickup paid ' + (s.score - first));
  assert.equal(s.combo, 2);
});

test('combo resets when the window expires', () => {
  const s = createWorld(11);
  startRun(s);
  s.mines = [];
  placeCoreAtPlayer(s, s.player.x, s.player.y);
  step(s, IDLE, 0.05);
  assert.equal(s.combo, 1);
  step(s, IDLE, CONFIG.comboWindow + 0.5);
  assert.equal(s.combo, 0);
});

test('graze bonus: pickup near a hazard pays 3x', () => {
  const s = createWorld(11);
  startRun(s);
  s.mines = [];
  s.drones = [];
  // A mine 50px away from the core (inside the 90px graze range).
  s.mines.push({
    x: s.player.x + 50,
    y: s.player.y,
    vx: 0,
    vy: 0,
    pulse: 0,
    spin: 0,
  });
  placeCoreAtPlayer(s, s.player.x, s.player.y);
  step(s, IDLE, 0.05);
  assert.equal(s.score, 100 * 3);
  assert.equal(s.coresCollected, 1);
});

test('hull loss: a mine hit costs one hull, names the cause, grants invulnerability', () => {
  const s = createWorld(11);
  startRun(s);
  placeMineAtPlayer(s);
  step(s, IDLE, 0.05);
  assert.equal(s.hull, 2);
  assert.equal(s.deathCause, 'MINED!');
  assert.ok(s.invuln > 0);
  assert.equal(s.combo, 0);
  // A second mine during invulnerability does not cost another hull.
  placeMineAtPlayer(s);
  step(s, IDLE, 0.05);
  assert.equal(s.hull, 2);
});

test('boss spawns on wave 5 and only on wave 5', () => {
  const s = createWorld(11);
  startRun(s);
  s.wave = 5;
  startWave(s);
  assert.ok(s.titan, 'Titan should exist on wave 5');
  assert.equal(s.titan.hp, CONFIG.titanHp);
  assert.ok(s.banner.includes('TITAN'));

  const s4 = createWorld(11);
  startRun(s4);
  s4.wave = 4;
  startWave(s4);
  assert.equal(s4.titan, null);
});

test('game over: third hit ends the run and names the final state', () => {
  const s = createWorld(11);
  startRun(s);
  for (let hit = 0; hit < 3; hit++) {
    s.invuln = 0;
    placeMineAtPlayer(s);
    step(s, IDLE, 0.05);
  }
  assert.equal(s.hull, 0);
  assert.equal(s.over, true);
  assert.equal(s.screen, 'gameover');
  assert.equal(s.player.alive, false);
});

test('drone telegraphs before it lunges', () => {
  const s = createWorld(11);
  startRun(s);
  s.mines = [];
  s.drones = [];
  spawnDrone(s);
  const d = s.drones[0];
  d.x = s.player.x + 200;
  d.y = s.player.y;
  d.mode = 'stalk';
  d.modeT = 0.01;
  step(s, IDLE, 0.1);
  assert.equal(d.mode, 'telegraph');
  step(s, IDLE, CONFIG.droneTelegraph + 0.1);
  assert.equal(d.mode, 'lunge');
});

test('wave clear pays the bonus and advances the wave', () => {
  const s = createWorld(11);
  startRun(s);
  // Finish spawning instantly, then clear the field by hand.
  s.spawnQueue.mines = 0;
  s.spawnQueue.drones = 0;
  s.waveState = 'fighting';
  s.mines = [];
  s.drones = [];
  const before = s.score;
  step(s, IDLE, 0.05);
  assert.ok(s.score - before >= CONFIG.waveClearBase + 100);
  assert.equal(s.wave, 2);
});

test('determinism: same seed + same inputs = same state', () => {
  function run(seed) {
    const s = createWorld(seed);
    startRun(s);
    const script = [];
    for (let i = 0; i < 600; i++) {
      script.push({
        moveX: Math.sin(i * 0.05),
        moveY: Math.cos(i * 0.03),
        thrusting: true,
        aimX: 640 + Math.sin(i * 0.1) * 300,
        aimY: 360 + Math.cos(i * 0.07) * 200,
        firing: i % 5 === 0,
        tractor: i % 40 < 10,
      });
    }
    for (const inp of script) update(s, 1 / 60, inp);
    return {
      score: s.score,
      hull: s.hull,
      wave: s.wave,
      px: s.player.x,
      py: s.player.y,
      cores: s.cores.length,
      mines: s.mines.length,
    };
  }
  assert.deepEqual(run(11), run(11));
  assert.notDeepEqual(run(11), run(12));
});

test('balance: a simple scripted pilot survives past wave 1', () => {
  const s = createWorld(11);
  startRun(s);
  const dt = 1 / 60;
  let seconds = 0;
  while (!s.over && seconds < 150) {
    const p = s.player;
    // Chase the nearest core.
    let mx = 0;
    let my = 0;
    let best = null;
    let bestD = Infinity;
    for (const c of s.cores) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    if (best) {
      mx = (best.x - p.x) / (bestD || 1);
      my = (best.y - p.y) / (bestD || 1);
    }
    // Shoot the nearest hazard.
    let aimX = p.x + 100;
    let aimY = p.y;
    let firing = false;
    let threat = null;
    let td = Infinity;
    for (const h of [...s.mines, ...s.drones]) {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < td) {
        td = d;
        threat = h;
      }
    }
    if (threat && td < 430) {
      aimX = threat.x;
      aimY = threat.y;
      firing = true;
    }
    update(s, dt, { moveX: mx, moveY: my, thrusting: true, aimX, aimY, firing, tractor: false });
    seconds += dt;
  }
  assert.ok(seconds > 60, 'scripted pilot died after only ' + seconds.toFixed(1) + 's');
  assert.ok(s.wave >= 2, 'scripted pilot never cleared wave 1 (wave ' + s.wave + ')');
});
