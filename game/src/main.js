// Starforge Salvage — game loop and screen state machine. Wires input,
// audio, sim and render together; also serves the ?shot= staged frames
// for screenshots and exposes a small debug handle for the smoke test.
import { CONFIG } from './config.js';
import { createInput, readSimInput, wasPressed, clearPressed } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, startRun, update, updateAmbient } from './sim.js';
import { drawGameOver, drawTitle, drawWorld } from './render.js';
import { applyShot } from './shots.js';

const BEST_KEY = 'starforge-salvage-best';

function loadBest() {
  try {
    return parseInt(window.localStorage.getItem(BEST_KEY), 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(v) {
  try {
    window.localStorage.setItem(BEST_KEY, String(v));
  } catch {
    // Private mode etc. — best score just does not persist.
  }
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed'), 10) || 11;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
let best = loadBest();

let screen = 'title';
let state = createWorld(seed);
let shot = null;
let shotDrawn = false;

if (shotName) {
  shot = applyShot(shotName, String(seed));
  screen = shot.screen;
  state = shot.state;
  if (screen === 'gameover' && state.score > best) best = state.score;
}

function restart() {
  state = createWorld(state.seed);
  startRun(state);
  screen = 'playing';
  audio.unlock();
  audio.click();
}

function startGame() {
  audio.unlock();
  audio.click();
  restart();
}

function gameOverCheck() {
  if (state.over && screen === 'playing') {
    screen = 'gameover';
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    audio.gameOver();
  }
}

// Debug handle for the smoke test (read-only state view).
window.__starforge = {
  get screen() {
    return screen;
  },
  get state() {
    return state;
  },
  get best() {
    return best;
  },
  restart,
  startGame,
};

let last = performance.now();
let lastBanner = '';

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  // Global keys.
  if (wasPressed(input, 'KeyM')) {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
  }
  if (wasPressed(input, 'KeyR')) {
    if (screen === 'playing' || screen === 'gameover' || screen === 'paused') restart();
  }

  if (shot) {
    // Staged frame: draw once, then signal the screenshot driver.
    if (screen === 'title') drawTitle(ctx, state, best);
    else if (screen === 'gameover') drawGameOver(ctx, state, best);
    else drawWorld(ctx, state, best);
    if (!shotDrawn) {
      shotDrawn = true;
      window.__shotReady = true;
    }
    clearPressed(input);
    requestAnimationFrame(frame);
    return;
  }

  audio.tick(dt);

  if (screen === 'title') {
    updateAmbient(state, dt);
    if (wasPressed(input, 'Enter', 'Space', 'MouseLeft') || input.mouseDown) startGame();
    drawTitle(ctx, state, best);
  } else if (screen === 'playing') {
    if (wasPressed(input, 'KeyP') || wasPressed(input, 'Escape')) {
      state.paused = !state.paused;
      audio.click();
    }
    if (!state.paused) {
      const simInput = readSimInput(input);
      const beforeCores = state.coresCollected;
      const beforeCombo = state.combo;
      const beforeHull = state.hull;
      const beforeBanner = state.banner;
      update(state, dt, simInput);
      if (state.coresCollected > beforeCores) {
        audio.pickup(state.combo);
        if (state.combo >= 2 && state.combo > beforeCombo) audio.graze();
      }
      if (state.hull < beforeHull) audio.hit();
      // Banner sounds fire once, on the banner change.
      if (state.banner !== beforeBanner || state.banner !== lastBanner) {
        if (state.banner.includes('TITAN') && state.bannerTime > 0) audio.klaxon();
        if (state.banner.includes('WAVE CLEAR') && state.bannerTime > 0) audio.waveClear();
      }
      lastBanner = state.banner;
      gameOverCheck();
    }
    drawWorld(ctx, state, best);
  } else if (screen === 'gameover') {
    if (wasPressed(input, 'Enter', 'Space', 'MouseLeft') || input.mouseDown) restart();
    drawGameOver(ctx, state, best);
  }

  // Keep the title screen's world fresh across restarts.
  if (screen === 'title' && state.screen === 'gameover') state = createWorld(seed);

  clearPressed(input);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
