// Starforge Salvage — all canvas drawing. Every sprite is procedural
// vector art (no images): thick outlines, neon cyan/magenta/amber on a
// dark nebula. HUD text is sized to stay legible at 768px wide.
import { CONFIG as C } from './config.js';
import { mulberry32 } from './random.js';

const CYAN = '#35f1ff';
const MAGENTA = '#ff5df2';
const AMBER = '#ffd166';
const RED = '#ff4d5e';
const INK = '#050914';

// Decor generated once per seed: parallax stars + nebula blobs.
const decorCache = new Map();
function decorFor(seed) {
  if (decorCache.has(seed)) return decorCache.get(seed);
  const rng = mulberry32(seed * 7919 + 13);
  const layers = [[], [], []];
  for (let l = 0; l < 3; l++) {
    const n = [70, 46, 26][l];
    for (let i = 0; i < n; i++) {
      layers[l].push({
        x: rng() * C.W,
        y: rng() * C.H,
        r: [1, 1.6, 2.6][l] * (0.6 + rng() * 0.8),
        tw: rng() * Math.PI * 2,
      });
    }
  }
  const blobs = [];
  const blobColors = ['rgba(53,241,255,0.10)', 'rgba(255,93,242,0.09)', 'rgba(255,159,28,0.08)', 'rgba(120,80,255,0.10)'];
  for (let i = 0; i < 6; i++) {
    blobs.push({
      x: rng() * C.W,
      y: rng() * C.H,
      r: 140 + rng() * 180,
      color: blobColors[i % blobColors.length],
      drift: (rng() - 0.5) * 6,
    });
  }
  const d = { layers, blobs };
  decorCache.set(seed, d);
  return d;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx, state, t) {
  const d = decorFor(state.seed);
  const g = ctx.createLinearGradient(0, 0, 0, C.H);
  g.addColorStop(0, '#070b1d');
  g.addColorStop(0.55, '#0a0f2a');
  g.addColorStop(1, '#120a24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, C.W, C.H);

  const px = state.player.x - C.W / 2;
  const py = state.player.y - C.H / 2;
  for (const b of d.blobs) {
    const bx = b.x + Math.sin(t * 0.05 + b.r) * 12 + b.drift * t * 0.1;
    const bg = ctx.createRadialGradient(bx, b.y, 0, bx, b.y, b.r);
    bg.addColorStop(0, b.color);
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(bx - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }
  for (let l = 0; l < 3; l++) {
    const par = [0.02, 0.05, 0.1][l];
    for (const s of d.layers[l]) {
      const sx = (((s.x - px * par) % C.W) + C.W) % C.W;
      const sy = (((s.y - py * par) % C.H) + C.H) % C.H;
      const a = 0.45 + 0.45 * Math.sin(t * 1.6 + s.tw);
      ctx.globalAlpha = a;
      ctx.fillStyle = l === 2 ? '#eafcff' : '#9fd8ff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawCore(ctx, c) {
  const pulse = 1 + 0.16 * Math.sin(c.phase * 3);
  const r = C.coreRadius * pulse;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(Math.sin(c.phase) * 0.4);
  const col = c.hue === 'amber' ? AMBER : CYAN;
  ctx.shadowColor = col;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.72, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.72, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMine(ctx, m, t) {
  const pulse = 1 + 0.18 * Math.sin(m.pulse);
  const r = C.mineRadius * pulse;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.spin);
  const hot = 0.5 + 0.5 * Math.sin(m.pulse * 2);
  ctx.shadowColor = RED;
  ctx.shadowBlur = 14 + hot * 10;
  ctx.strokeStyle = RED;
  ctx.fillStyle = '#2a0a12';
  ctx.lineWidth = 3;
  // Spiked shell.
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const a2 = ((i + 0.5) / 8) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a2) * r * 1.35, Math.sin(a2) * r * 1.35);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hot > 0.7 ? '#ff8a7a' : RED;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDrone(ctx, d, state) {
  ctx.save();
  ctx.translate(d.x, d.y);
  // Telegraph: red lock-on line to the player before the lunge.
  if (d.mode === 'telegraph') {
    ctx.strokeStyle = 'rgba(255,77,94,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(state.player.x - d.x, state.player.y - d.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const a = Math.atan2(state.player.y - d.y, state.player.x - d.x);
  ctx.rotate(a);
  ctx.shadowColor = MAGENTA;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = d.flash > 0 ? '#ffffff' : MAGENTA;
  ctx.fillStyle = '#2a0a2e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = d.mode === 'lunge' ? '#ff8a7a' : MAGENTA;
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTitan(ctx, t, time) {
  ctx.save();
  ctx.translate(t.x, t.y);
  const flash = Math.sin(time * 6) > 0;
  ctx.shadowColor = '#ff9f1c';
  ctx.shadowBlur = 24;
  // Segmented wreck: three hull plates.
  ctx.strokeStyle = '#ff9f1c';
  ctx.fillStyle = '#241505';
  ctx.lineWidth = 4;
  for (let i = -1; i <= 1; i++) {
    const px = i * 46;
    ctx.beginPath();
    ctx.moveTo(px - 26, -34);
    ctx.lineTo(px + 26, -34);
    ctx.lineTo(px + 18, 30);
    ctx.lineTo(px - 18, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Rivet lines.
  ctx.strokeStyle = 'rgba(255,159,28,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-72, -8);
  ctx.lineTo(72, -8);
  ctx.moveTo(-72, 12);
  ctx.lineTo(72, 12);
  ctx.stroke();
  // Weak core: flashes when vulnerable (always hittable; flash is the tell).
  const cr = C.titanCoreRadius * (1 + 0.12 * Math.sin(time * 5));
  ctx.shadowColor = flash ? '#ffffff' : CYAN;
  ctx.fillStyle = flash ? '#ffffff' : CYAN;
  ctx.beginPath();
  ctx.arc(0, 0, cr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  // HP bar above the wreck.
  const w = 150;
  const frac = Math.max(0, t.hp / t.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(-w / 2, -78, w, 10);
  ctx.fillStyle = frac > 0.4 ? CYAN : RED;
  ctx.fillRect(-w / 2 + 2, -76, (w - 4) * frac, 6);
  ctx.restore();
}

// Titan label, drawn after the player so no sprite can sit on top of
// it. It lives below the wreck: the top edge belongs to the HUD and to
// rising score popups. A dark pill keeps it readable over anything.
// If the player ship is under the pill's band, the pill slides sideways
// clear of the ship instead of bisecting it.
function drawTitanLabel(ctx, t, player) {
  const text = 'SCRAP TITAN — SHOOT THE CORE';
  ctx.save();
  ctx.font = '700 15px "Arial Black", sans-serif';
  const w = ctx.measureText(text).width + 24;
  let x = t.x - w / 2;
  const y = t.y + 78;
  if (player) {
    const px0 = player.x - 34;
    const px1 = player.x + 34;
    const py0 = player.y - 28;
    const py1 = player.y + 28;
    if (px1 > x - 8 && px0 < x + w + 8 && py1 > y - 8 && py0 < y + 32) {
      // Slide right of the ship if it fits, else left of it.
      x = px1 + 10;
      if (x + w > C.W - 8) x = px0 - 10 - w;
      if (x < 8) x = 8;
    }
  }
  ctx.fillStyle = 'rgba(5,9,20,0.78)';
  rr(ctx, x, y, w, 24, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,159,28,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9f1c';
  ctx.fillText(text, x + w / 2, y + 17);
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const blink = p.invuln > 0 && Math.floor(time * 14) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.rotate(p.aim);
  // Thruster flame when thrusting.
  if (p.thrusting) {
    const fl = 16 + Math.random() * 10;
    const fg = ctx.createLinearGradient(-14, 0, -14 - fl, 0);
    fg.addColorStop(0, 'rgba(255,209,102,0.95)');
    fg.addColorStop(1, 'rgba(255,77,94,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - fl, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = CYAN;
  ctx.fillStyle = '#062a33';
  ctx.lineWidth = 3;
  // Salvage skiff: dart nose, swept wings, claw arms.
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-6, -14);
  ctx.lineTo(-16, -20);
  ctx.lineTo(-12, -6);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-12, 6);
  ctx.lineTo(-16, 20);
  ctx.lineTo(-6, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#eafcff';
  ctx.beginPath();
  ctx.arc(6, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  // Aim tick.
  ctx.strokeStyle = 'rgba(53,241,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBolts(ctx, bolts) {
  ctx.save();
  ctx.strokeStyle = '#b8fbff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 10;
  for (const b of bolts) {
    const len = Math.hypot(b.vx, b.vy) || 1;
    const nx = b.vx / len;
    const ny = b.vy / len;
    ctx.beginPath();
    ctx.moveTo(b.x - nx * 14, b.y - ny * 14);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPopups(ctx, popups, state) {
  ctx.save();
  ctx.textAlign = 'center';
  // While the death-cause banner is up (centred at y=150), keep popups
  // in their own band below it: a popup clamped to the old 132 floor
  // shared the banner's baseline and the glyphs touched.
  const floor = state && state.deathCause && state.invuln > 1.4 ? 190 : 132;
  for (const pu of popups) {
    ctx.globalAlpha = Math.max(0, pu.life / pu.max);
    ctx.font = (pu.big ? '800 26px' : '800 19px') + ' "Arial Black", sans-serif';
    ctx.fillStyle = pu.color;
    // Never let a rising popup climb into the HUD strip.
    ctx.fillText(pu.text, pu.x, Math.max(pu.y, floor));
  }
  ctx.restore();
}

function heart(ctx, x, y, s, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 16, s / 16);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-11, -4, -6, -13, 0, -6);
  ctx.bezierCurveTo(6, -13, 11, -4, 0, 5);
  ctx.closePath();
  ctx.fillStyle = filled ? RED : 'rgba(255,77,94,0.22)';
  ctx.fill();
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function drawHUD(ctx, state, best) {
  const hud = state;
  ctx.save();
  // Top-center: SCORE label + big number.
  ctx.textAlign = 'center';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(234,252,255,0.75)';
  ctx.fillText('SCORE', C.W / 2, 26);
  ctx.font = '900 44px "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 12;
  ctx.fillText(String(hud.score).padStart(6, '0'), C.W / 2, 68);
  ctx.shadowBlur = 0;
  // Combo meter under the score.
  if (hud.combo >= 2) {
    const label = 'x' + Math.min(hud.combo, C.comboMax) + ' COMBO';
    ctx.font = '800 20px "Arial Black", sans-serif';
    ctx.fillStyle = MAGENTA;
    ctx.fillText(label, C.W / 2, 98);
    const w = 150;
    const frac = hud.comboTimer / C.comboWindow;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(C.W / 2 - w / 2, 106, w, 7);
    ctx.fillStyle = MAGENTA;
    ctx.fillRect(C.W / 2 - w / 2, 106, w * frac, 7);
  }
  // Top-left: hull hearts + salvage count.
  ctx.textAlign = 'left';
  ctx.font = '700 14px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(234,252,255,0.75)';
  ctx.fillText('HULL', 24, 26);
  for (let i = 0; i < C.startHull; i++) {
    heart(ctx, 40 + i * 34, 50, 30, i < hud.hull);
  }
  ctx.font = '700 16px "Arial Black", sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('SALVAGE ' + hud.coresCollected, 24, 96);
  // Top-right: wave + credits.
  ctx.textAlign = 'right';
  ctx.font = '700 15px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(234,252,255,0.75)';
  ctx.fillText('WAVE', C.W - 24, 26);
  ctx.font = '900 40px "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(hud.wave), C.W - 24, 66);
  ctx.font = '700 16px "Arial Black", sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('CREDITS ' + hud.credits, C.W - 24, 96);
  // Death-cause flash banner (brief, under the HUD).
  if (hud.deathCause && hud.invuln > 1.4) {
    ctx.textAlign = 'center';
    ctx.font = '900 34px "Arial Black", sans-serif';
    ctx.fillStyle = RED;
    ctx.shadowColor = RED;
    ctx.shadowBlur = 16;
    ctx.fillText(hud.deathCause, C.W / 2, 150);
    ctx.shadowBlur = 0;
  }
  // Wave banner.
  if (hud.bannerTime > 0 && hud.banner) {
    ctx.textAlign = 'center';
    ctx.globalAlpha = Math.min(1, hud.bannerTime);
    ctx.font = '900 40px "Arial Black", sans-serif';
    ctx.fillStyle = hud.banner.includes('TITAN') ? '#ff9f1c' : CYAN;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.fillText(hud.banner, C.W / 2, 250);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  // Mute hint, bottom-right corner.
  ctx.textAlign = 'right';
  ctx.font = '700 13px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(234,252,255,0.45)';
  ctx.fillText('M MUTE · P PAUSE', C.W - 16, C.H - 14);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,9,20,0.82)';
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 3;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 24;
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawTitle(ctx, state, best) {
  drawBackground(ctx, state, state.time);
  for (const c of state.cores) drawCore(ctx, c);
  for (const m of state.mines) drawMine(ctx, m, state.time);
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,16,0.45)';
  ctx.fillRect(0, 0, C.W, C.H);
  ctx.restore();

  const pw = 760;
  const ph = 470;
  const px = (C.W - pw) / 2;
  const py = 96;
  panel(ctx, px, py, pw, ph);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 64px "Arial Black", sans-serif';
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 26;
  ctx.fillText('STARFORGE', C.W / 2, py + 86);
  ctx.fillStyle = MAGENTA;
  ctx.shadowColor = MAGENTA;
  ctx.fillText('SALVAGE', C.W / 2, py + 152);
  ctx.shadowBlur = 0;
  ctx.font = '700 18px "Arial Black", sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('NEON SALVAGE RUN · DRIFT · DODGE · CASH IN', C.W / 2, py + 188);

  ctx.font = '400 19px "Segoe UI", sans-serif';
  ctx.fillStyle = '#eafcff';
  const lines = [
    '1 · Grab glowing salvage cores — graze a hazard while you grab one for 3x.',
    '2 · Mines burst, drones lock on and lunge, and every 5th wave a Scrap Titan sweeps in.',
    '3 · Three hulls. Chain pickups to raise your combo. Bank credits. Survive the field.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, C.W / 2, py + 232 + i * 30));

  ctx.font = '700 17px "Arial Black", sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('WASD / ARROWS thrust · MOUSE aim · CLICK / SPACE fire', C.W / 2, py + 336);
  ctx.fillText('E / RIGHT-CLICK tractor beam · P pause · R restart', C.W / 2, py + 364);

  ctx.font = '800 20px "Arial Black", sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('BEST SCORE  ' + String(best).padStart(6, '0'), C.W / 2, py + 404);

  ctx.font = '900 24px "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('— CLICK OR PRESS ENTER TO LAUNCH —', C.W / 2, py + 444);
  ctx.restore();
}

export function drawGameOver(ctx, state, best) {
  drawBackground(ctx, state, state.time);
  for (const c of state.cores) drawCore(ctx, c);
  ctx.save();
  ctx.fillStyle = 'rgba(10,2,6,0.72)';
  ctx.fillRect(0, 0, C.W, C.H);
  ctx.restore();

  const pw = 720;
  const ph = 480;
  const px = (C.W - pw) / 2;
  const py = 110;
  panel(ctx, px, py, pw, ph);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 58px "Arial Black", sans-serif';
  ctx.fillStyle = RED;
  ctx.shadowColor = RED;
  ctx.shadowBlur = 24;
  ctx.fillText('GAME OVER', C.W / 2, py + 82);
  ctx.shadowBlur = 0;

  ctx.font = '700 16px "Arial Black", sans-serif';
  ctx.fillStyle = 'rgba(234,252,255,0.75)';
  ctx.fillText('FINAL SCORE', C.W / 2, py + 128);
  ctx.font = '900 72px "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 18;
  ctx.fillText(String(state.score).padStart(6, '0'), C.W / 2, py + 200);
  ctx.shadowBlur = 0;

  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.fillStyle = '#eafcff';
  const rows = [
    ['WAVE REACHED', String(state.wave)],
    ['CORES SALVAGED', String(state.coresCollected)],
    ['BEST COMBO', 'x' + Math.min(state.bestCombo, C.comboMax)],
    ['CREDITS BANKED', String(state.credits)],
    ['BEST SCORE', String(best).padStart(6, '0')],
  ];
  rows.forEach((r, i) => {
    const y = py + 248 + i * 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(234,252,255,0.7)';
    ctx.fillText(r[0], px + 130, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER;
    ctx.fillText(r[1], px + pw - 130, y);
  });

  ctx.textAlign = 'center';
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS R TO FLY AGAIN', C.W / 2, py + 428);
  ctx.restore();
}

export function drawPaused(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,16,0.6)';
  ctx.fillRect(0, 0, C.W, C.H);
  ctx.textAlign = 'center';
  ctx.font = '900 54px "Arial Black", sans-serif';
  ctx.fillStyle = CYAN;
  ctx.shadowColor = CYAN;
  ctx.shadowBlur = 20;
  ctx.fillText('PAUSED', C.W / 2, C.H / 2 - 10);
  ctx.shadowBlur = 0;
  ctx.font = '700 20px "Arial Black", sans-serif';
  ctx.fillStyle = '#eafcff';
  ctx.fillText('P TO RESUME · R TO RESTART', C.W / 2, C.H / 2 + 36);
  ctx.restore();
}

// One frame of the live game (playing / paused). Title and game-over
// screens have their own draw functions above.
export function drawWorld(ctx, state, best) {
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 22;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackground(ctx, state, state.time);
  for (const c of state.cores) drawCore(ctx, c);
  for (const m of state.mines) drawMine(ctx, m, state.time);
  for (const d of state.drones) drawDrone(ctx, d, state);
  if (state.titan) drawTitan(ctx, state.titan, state.time);
  drawBolts(ctx, state.bolts);
  if (state.player.alive) drawPlayer(ctx, state.player, state.time);
  if (state.titan) drawTitanLabel(ctx, state.titan, state.player);
  drawParticles(ctx, state.particles);
  drawPopups(ctx, state.popups, state);
  ctx.restore();

  // Red damage flash over everything.
  if (state.flash > 0) {
    ctx.save();
    ctx.globalAlpha = (state.flash / C.flashTime) * 0.28;
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, C.W, C.H);
    ctx.restore();
  }
  drawHUD(ctx, state, best);
  if (state.paused) drawPaused(ctx, state);
}
