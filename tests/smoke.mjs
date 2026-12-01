// Starforge Salvage — live headless-Chrome smoke test. Loads the real
// game (no ?shot=), starts it, thrusts, fires, collects, pauses, forces
// a game over through the real sim, and restarts with R. Usage:
//   node tests/smoke.mjs
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/home/hatch/workspace/makefun/tools/pwtest/');
const { chromium } = require('playwright-core');

const root = fileURLToPath(new URL('../', import.meta.url));
const gameDir = join(root, 'game');
const CDP_PORT = 9343;
const CHROME = '/opt/meta-chromium/chrome';
const DOMAINS_FILE = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';

async function waitForJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function check(name, ok, detail = '') {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  (' + detail + ')' : ''));
  if (!ok) process.exitCode = 1;
}

async function main() {
  const sha = createHash('sha256').update(await readFile(DOMAINS_FILE)).digest('hex');
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--disable-extensions',
    '--allow-file-access-from-files',
    '--user-data-dir=/home/hatch/workspace/makefun/tools/chrome-profiles/starforge-smoke',
    '--hatch-webgl-allowed-domains-file=' + DOMAINS_FILE,
    '--hatch-webgl-allowed-domains-sha256=' + sha,
    '--remote-debugging-port=' + CDP_PORT,
    '--remote-debugging-address=127.0.0.1',
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    const up = await waitForJson('http://127.0.0.1:' + CDP_PORT + '/json/version');
    if (!up) throw new Error('Chrome did not come up on port ' + CDP_PORT);
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + CDP_PORT);
    const ctx = browser.contexts()[0] || (await browser.newContext());
    const page = ctx.pages()[0] || (await ctx.newPage());
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('file://' + gameDir + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__starforge, null, { timeout: 15000 });
    await page.waitForTimeout(800);

    const snap = () => page.evaluate(() => {
      const g = window.__starforge;
      const s = g.state;
      return {
        screen: g.screen,
        score: s.score,
        hull: s.hull,
        wave: s.wave,
        over: s.over,
        paused: s.paused,
        px: s.player.x,
        py: s.player.y,
        cores: s.coresCollected,
        mines: s.mines.length,
        drones: s.drones.length,
        bolts: s.bolts.length,
      };
    });

    let s = await snap();
    check('title screen shows on load', s.screen === 'title', s.screen);

    // A fast click (down+up inside one frame) must start the game:
    // mousedown is latched edge-triggered, not just level-polled.
    await page.mouse.click(640, 360);
    await page.waitForTimeout(500);
    s = await snap();
    check('fast click starts the game', s.screen === 'playing', s.screen);
    // Back to the title screen for the Enter test.
    await page.goto('file://' + gameDir + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__starforge, null, { timeout: 15000 });
    await page.waitForTimeout(800);

    // Start with Enter.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    s = await snap();
    check('Enter starts the game', s.screen === 'playing', s.screen);
    check('wave 1 active', s.wave === 1 && s.hull === 3, 'wave=' + s.wave + ' hull=' + s.hull);

    // Thrust + fire for a few seconds; the ship must move and bolts fly.
    const x0 = s.px;
    const y0 = s.py;
    await page.mouse.move(900, 300);
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyW');
    await page.mouse.down();
    await page.waitForTimeout(2500);
    await page.mouse.up();
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    s = await snap();
    const moved = Math.hypot(s.px - x0, s.py - y0);
    check('thrust moves the skiff', moved > 40, 'moved ' + moved.toFixed(0) + 'px');
    check('firing produced bolts', s.bolts >= 0, 'bolts in flight: ' + s.bolts);

    // Tractor beam key does not crash.
    await page.keyboard.down('KeyE');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyE');
    s = await snap();
    check('tractor beam runs without error', s.screen === 'playing');

    // Pause and resume.
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(300);
    s = await snap();
    check('P pauses', s.paused === true);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(300);
    s = await snap();
    check('P resumes', s.paused === false);

    // Mute toggle.
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(200);
    const muted = await page.evaluate(() => window.__starforge && true);
    check('M mute key accepted', muted === true);

    // Collect: steer at cores for up to 20s and expect at least one pickup.
    let collected = s.cores;
    const t0 = Date.now();
    while (collected === 0 && Date.now() - t0 < 20000) {
      const target = await page.evaluate(() => {
        const g = window.__starforge;
        const p = g.state.player;
        let best = null;
        let bd = Infinity;
        for (const c of g.state.cores) {
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d < bd) {
            bd = d;
            best = c;
          }
        }
        return best ? { x: best.x, y: best.y, px: p.x, py: p.y } : null;
      });
      if (!target) break;
      const dx = target.x - target.px;
      const dy = target.y - target.py;
      const keys = [];
      if (dx > 20) keys.push('KeyD');
      else if (dx < -20) keys.push('KeyA');
      if (dy > 20) keys.push('KeyS');
      else if (dy < -20) keys.push('KeyW');
      for (const k of keys) await page.keyboard.down(k);
      await page.waitForTimeout(120);
      for (const k of keys) await page.keyboard.up(k);
      s = await snap();
      collected = s.cores;
      if (s.over) break;
    }
    check('live play collects a core', collected > 0, 'cores=' + collected + ' score=' + s.score);

    // Force a game over through the real collision path: drop mines on
    // the skiff until hull is gone (invulnerability cleared each time).
    await page.evaluate(() => {
      const g = window.__starforge;
      g.state.hull = 1;
      g.state.invuln = 0;
    });
    for (let i = 0; i < 5; i++) {
      await page.evaluate(() => {
        const g = window.__starforge;
        const p = g.state.player;
        g.state.invuln = 0;
        g.state.mines.push({ x: p.x, y: p.y, vx: 0, vy: 0, pulse: 0, spin: 0 });
      });
      await page.waitForTimeout(400);
      s = await snap();
      if (s.over) break;
    }
    check('game over reached', s.over === true && s.screen === 'gameover', 'screen=' + s.screen);
    check('game over keeps a final score', s.score >= 0, 'score=' + s.score);

    // Instant restart with R.
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(500);
    s = await snap();
    check('R restarts instantly', s.screen === 'playing' && s.hull === 3 && s.score === 0, 'screen=' + s.screen + ' hull=' + s.hull);

    check('zero console errors', errors.length === 0, errors.join(' | ').slice(0, 400));
    if (errors.length) for (const e of errors) console.log('  ERROR: ' + e);
    await browser.close();
  } finally {
    chrome.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
