// A synthetic 'voice': vowel formants on a buzzing source, for barks and background chatter.
const VOWELS = {
  a: [730, 1090, 2440], e: [530, 1840, 2480], i: [270, 2290, 3010],
  o: [570,  840, 2410], u: [300,  870, 2240], schwa: [500, 1500, 2500],
};
const VKEYS = Object.keys(VOWELS);

export function speak(sound, text, opts = {}) {
  if (!sound?.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac;
  const t0 = ac.currentTime + 0.02;
  const pitch = opts.pitch ?? (100 + Math.random() * 80);
  const gender = opts.kind === 'female' ? 1.17 : 1.0;
  const pan = Math.max(-1, Math.min(1, opts.pan ?? 0));
  const gain = opts.gain ?? 0.8;
  const speed = opts.speed ?? 1;
  const dur = Math.max(0.3, text.length * 0.06 / speed);

  const src = ac.createOscillator(); src.type = 'sawtooth';
  src.frequency.setValueAtTime(pitch, t0);
  src.frequency.linearRampToValueAtTime(pitch * (0.9 + Math.random() * 0.05), t0 + dur);

  const vib = ac.createOscillator(); vib.frequency.value = 4.5 + Math.random() * 2;
  const vibG = ac.createGain(); vibG.gain.value = pitch * 0.02;
  vib.connect(vibG).connect(src.frequency);

  const out = ac.createGain(); out.gain.value = 0;
  const master = ac.createGain(); master.gain.value = gain;
  const panner = ac.createStereoPanner(); panner.pan.value = pan;
  out.connect(master).connect(panner).connect(sound.master);

  const syllables = Math.max(2, Math.round(dur / 0.16));
  for (let i = 0; i < syllables; i++) {
    const v = VOWELS[VKEYS[Math.floor(Math.random() * VKEYS.length)]];
    for (let k = 0; k < 3; k++) {
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = v[k] * gender * (0.95 + Math.random() * 0.1);
      bp.Q.value = 8 + k * 4;
      const g = ac.createGain();
      g.gain.value = [1.0, 0.5, 0.25][k];
      src.connect(bp).connect(g).connect(out);
    }
  }

  if (sound.buf?.white) {
    const noise = ac.createBufferSource(); noise.buffer = sound.buf.white;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.15 * gain, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
    noise.connect(hp).connect(ng).connect(panner);
    noise.start(t0); noise.stop(t0 + 0.05);
  }

  out.gain.setValueAtTime(0, t0);
  const step = dur / syllables;
  for (let i = 0; i < syllables; i++) {
    const tt = t0 + i * step;
    out.gain.linearRampToValueAtTime(0.18 * gain, tt + 0.03);
    out.gain.linearRampToValueAtTime(0.05 * gain, tt + step * 0.7);
  }
  out.gain.linearRampToValueAtTime(0, t0 + dur);

  src.start(t0); vib.start(t0);
  src.stop(t0 + dur + 0.05); vib.stop(t0 + dur + 0.05);
  return dur;
}
