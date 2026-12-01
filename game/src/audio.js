// Starforge Salvage — all sound is WebAudio synthesis, no audio files.
// A quiet bass-pulse music loop runs under everything; SFX are short
// oscillator/noise bursts. Safe to call before any user gesture: the
// AudioContext is created lazily and resumes on first interaction.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    musicGain: null,
    muted: false,
    musicTimer: 0,
    musicStep: 0,
    ready: false,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.ctx.destination);
      audio.musicGain = audio.ctx.createGain();
      audio.musicGain.gain.value = 0.16;
      audio.musicGain.connect(audio.master);
      audio.ready = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo, when = 0) {
    if (!audio.ready || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audio.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowpass) {
    if (!audio.ready || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const f = audio.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = audio.ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(audio.master);
    src.start(t0);
  }

  // Bass pulse: root notes cycling Am — F — C — G, one step per tick.
  const BASS = [55, 43.65, 65.41, 49];
  function musicTick(dt) {
    if (!audio.ready || audio.muted) return;
    audio.musicTimer -= dt;
    if (audio.musicTimer > 0) return;
    audio.musicTimer = 0.42;
    const step = audio.musicStep++;
    const root = BASS[Math.floor(step / 2) % BASS.length];
    const t0 = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = step % 2 === 0 ? root : root * 1.5;
    g.gain.setValueAtTime(0.9, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
    o.connect(g);
    g.connect(audio.musicGain);
    o.start(t0);
    o.stop(t0 + 0.4);
    if (step % 8 === 7) tone(880, 0.12, 'triangle', 0.05, 660);
  }

  return {
    audio,
    unlock() {
      ensure();
    },
    setMuted(m) {
      audio.muted = m;
      if (audio.master) audio.master.gain.value = m ? 0 : 0.5;
    },
    isMuted() {
      return audio.muted;
    },
    tick(dt) {
      musicTick(dt);
    },
    pickup(combo) {
      if (!ensure()) return;
      const base = 520 + Math.min(combo, 8) * 60;
      tone(base, 0.12, 'sine', 0.5, base * 1.6);
      tone(base * 2, 0.08, 'triangle', 0.18, base * 2.4, 0.03);
    },
    graze() {
      if (!ensure()) return;
      tone(980, 0.16, 'square', 0.16, 1560);
    },
    zap() {
      if (!ensure()) return;
      tone(880, 0.09, 'sawtooth', 0.14, 220);
      noise(0.06, 0.08, 4000);
    },
    explosion() {
      if (!ensure()) return;
      noise(0.45, 0.5, 900);
      tone(120, 0.4, 'sine', 0.5, 32);
    },
    hit() {
      if (!ensure()) return;
      noise(0.25, 0.4, 1400);
      tone(200, 0.3, 'square', 0.25, 60);
    },
    klaxon() {
      if (!ensure()) return;
      tone(440, 0.28, 'square', 0.16, 440);
      tone(440, 0.28, 'square', 0.16, 440, 0.32);
      tone(587, 0.4, 'square', 0.16, 587, 0.64);
    },
    waveClear() {
      if (!ensure()) return;
      const seq = [523, 659, 784, 1047];
      seq.forEach((f, i) => tone(f, 0.16, 'triangle', 0.3, f, i * 0.09));
    },
    click() {
      if (!ensure()) return;
      tone(700, 0.06, 'triangle', 0.25, 900);
    },
    gameOver() {
      if (!ensure()) return;
      const seq = [392, 330, 262, 196];
      seq.forEach((f, i) => tone(f, 0.3, 'triangle', 0.3, f * 0.98, i * 0.22));
    },
  };
}
