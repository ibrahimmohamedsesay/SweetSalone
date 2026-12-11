// Synthesised signals: call to prayer (adhan), church bell, school bell, market bell and a short anthem phrase.
// Specialized non-speech audio signals. All synthesized.

export function playAdhan(sound, { pan = 0, gain = 0.6, kind = 'fajr' } = {}) {
  if (!sound.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t0 = ac.currentTime + 0.1;
  const base = 210;
  const semi = n => base * Math.pow(2, n / 12);
  const phrases = kind === 'fajr'
    ? [
        { notes: [0, 2, 1, 0, -1, 0], dur: 3.5, gap: 0.4 },
        { notes: [2, 3, 4, 3, 2, 0], dur: 4.0, gap: 0.6 },
        { notes: [0, -1, -2, -3, -4], dur: 3.0, gap: 0.3 },
        { notes: [0], dur: 1.5, gap: 0.5 },
      ]
    : [
        { notes: [0, 2, 1, 0, -1, 0], dur: 3.0, gap: 0.3 },
        { notes: [2, 3, 4, 3, 2, 0], dur: 3.5, gap: 0.4 },
        { notes: [0], dur: 1.5, gap: 0.4 },
      ];
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  const delay = ac.createDelay(0.4);
  const delayG = ac.createGain(); delayG.gain.value = 0.18;
  const delayFb = ac.createGain(); delayFb.gain.value = 0.3;
  delay.delayTime.value = 0.3;
  delay.connect(delayFb).connect(delay);
  const delayOut = ac.createGain(); delayOut.gain.value = 0.4;
  delay.connect(delayOut).connect(panner);
  master.connect(panner); master.connect(delay); panner.connect(sound.master);
  let t = t0;
  let total = 0;
  for (const phrase of phrases) {
    const noteDur = phrase.dur / phrase.notes.length;
    for (const n of phrase.notes) {
      const o = ac.createOscillator(); o.type = 'sine';
      const f0 = semi(n);
      o.frequency.setValueAtTime(f0 * 0.985, t);
      o.frequency.linearRampToValueAtTime(f0, t + noteDur * 0.2);
      o.frequency.linearRampToValueAtTime(f0 * 0.99, t + noteDur);
      const vib = ac.createOscillator(); vib.frequency.value = 5 + Math.random() * 1.2;
      const vibG = ac.createGain(); vibG.gain.value = f0 * 0.008;
      vib.connect(vibG).connect(o.frequency);
      const o2 = ac.createOscillator(); o2.type = 'sine';
      o2.frequency.setValueAtTime(f0 * 2.01, t);
      o2.frequency.linearRampToValueAtTime(f0 * 2, t + noteDur);
      const g2 = ac.createGain(); g2.gain.value = 0.15;
      o2.connect(g2).connect(master);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.55, t + noteDur * 0.15);
      g.gain.linearRampToValueAtTime(0.5, t + noteDur * 0.75);
      g.gain.linearRampToValueAtTime(0, t + noteDur);
      o.connect(g).connect(master);
      o.start(t); o2.start(t); vib.start(t);
      o.stop(t + noteDur + 0.02); o2.stop(t + noteDur + 0.02); vib.stop(t + noteDur + 0.02);
      t += noteDur; total += noteDur;
    }
    t += phrase.gap; total += phrase.gap;
  }
  return total;
}

export function playChurchBell(sound, { pan = 0, gain = 0.5 } = {}) {
  if (!sound.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t0 = ac.currentTime + 0.05;
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  master.connect(panner).connect(sound.master);
  const f0 = 240;
  const partials = [
    { ratio: 1.00, gain: 0.65, decay: 4.0 }, { ratio: 2.00, gain: 0.35, decay: 3.2 },
    { ratio: 2.40, gain: 0.28, decay: 2.8 }, { ratio: 3.00, gain: 0.22, decay: 2.4 },
    { ratio: 4.20, gain: 0.15, decay: 1.8 }, { ratio: 5.40, gain: 0.10, decay: 1.4 },
    { ratio: 6.80, gain: 0.07, decay: 1.0 },
  ];
  let total = 0;
  for (let strike = 0; strike < 2; strike++) {
    const st = t0 + strike * 2.2;
    for (const p of partials) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * p.ratio;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(p.gain, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + p.decay);
      o.connect(g).connect(master); o.start(st); o.stop(st + p.decay + 0.1);
    }
    const n = ac.createBufferSource(); n.buffer = sound.buf.white;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.3, st); ng.gain.exponentialRampToValueAtTime(0.001, st + 0.06);
    n.connect(hp).connect(ng).connect(master); n.start(st); n.stop(st + 0.08);
    total = Math.max(total, strike * 2.2 + 4.0);
  }
  return total;
}

export function playSchoolBell(sound, { pan = 0, gain = 0.4 } = {}) {
  if (!sound.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t0 = ac.currentTime + 0.05;
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  master.connect(panner).connect(sound.master);
  const fA = 1046, fB = 784;
  const cycles = 3, cycleDur = 1.0;
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < 2; k++) {
      const t = t0 + c * cycleDur + k * 0.22;
      for (const [f, det] of [[fA, 0], [fA * 2.01, 0.15], [fA * 3.02, 0.05]]) {
        const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(det ? det : 0.35, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
      }
    }
  }
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < 2; k++) {
      const t = t0 + 1.1 + c * cycleDur + k * 0.22;
      for (const [f, det] of [[fB, 0], [fB * 2.01, 0.12]]) {
        const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(det ? det : 0.30, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
      }
    }
  }
  return 1.1 + cycles * cycleDur + 0.3;
}

export function playMarketBell(sound, { pan = 0, gain = 0.45 } = {}) {
  if (!sound.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t = ac.currentTime + 0.05;
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  master.connect(panner).connect(sound.master);
  const f0 = 160;
  for (const [r, g0, d] of [[1, 0.7, 3.5], [2.01, 0.35, 2.6], [3.02, 0.18, 2.0], [4.1, 0.09, 1.4]]) {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(g0, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.1);
  }
  return 3.5;
}

export function playAnthemHint(sound, { pan = 0, gain = 0.4 } = {}) {
  if (!sound.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t0 = ac.currentTime + 0.05;
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  master.connect(panner).connect(sound.master);
  const notes = [392, 523, 659, 784, 659, 523, 392, 523];
  const durs = [0.35, 0.35, 0.35, 0.55, 0.35, 0.35, 0.35, 0.8];
  let t = t0;
  for (let i = 0; i < notes.length; i++) {
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = notes[i];
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 0.03);
    g.gain.linearRampToValueAtTime(0.14, t + durs[i] * 0.85);
    g.gain.linearRampToValueAtTime(0, t + durs[i]);
    o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + durs[i] + 0.02);
    t += durs[i];
  }
  return t - t0;
}
