// The built-in synthetic voice, used for background chatter and short barks. It is a source-filter voice: a glottal pulse train
// (so it has the soft harmonic roll-off of a real throat) through three moving formant filters, with a consonant at the start
// of each syllable, a sentence melody that rises and falls, breath noise, and a little random wobble in pitch and loudness.
// Ten voices (see voices.js) change the pitch, throat size, breathiness and roughness.
import { VOICE_PROFILES, profileById } from './voices.js';

// vowel formants (F1, F2, F3 in Hz) for an adult male throat
const VOWELS = {
  a: [730, 1090, 2440], e: [530, 1840, 2480], i: [300, 2200, 3000], o: [520, 900, 2400], u: [330, 950, 2300], ae: [660, 1720, 2410], schwa: [500, 1450, 2450],
};
const VKEYS = ['a', 'e', 'i', 'o', 'u', 'ae', 'schwa', 'a', 'e', 'o'];
// consonant starts: [kind, centre frequency, length in seconds]
const CONS = [['stop', 1800, .03], ['stop', 700, .03], ['fric', 5200, .07], ['fric', 3600, .06], ['nasal', 280, .06], ['glide', 900, .05], ['none', 0, 0], ['none', 0, 0]];

let pulse = null;      // the glottal waveform, built once per audio context
function glottal(ac) {
  if (pulse && pulse.ac === ac) return pulse.w;
  const N = 48, re = new Float32Array(N), im = new Float32Array(N);
  for (let k = 1; k < N; k++) im[k] = 1 / (k ** 1.55);         // harmonics fall about 9 dB an octave, like a real voice
  const w = ac.createPeriodicWave(re, im); pulse = { ac, w }; return w;
}

export function speak(sound, text, opts = {}) {
  if (!sound?.ac || sound.ac.state !== 'running') return 0;
  const ac = sound.ac, t0 = ac.currentTime + .02;
  const list = opts.kind === 'female' ? VOICE_PROFILES.f : VOICE_PROFILES.m;
  const near = (list2, hz) => list2.reduce((b, v) => Math.abs(v.f0 - hz) < Math.abs(b.f0 - hz) ? v : b, list2[0]);
  const prof = opts.vp ? profileById(opts.vp) : opts.pitch ? near(list, opts.pitch) : list[Math.floor(Math.random() * list.length)];
  const f0 = opts.pitch ? Math.max(70, Math.min(320, opts.pitch)) : prof.f0 * (.94 + Math.random() * .12);
  const tract = prof.tract, gain = opts.gain ?? .8, speed = (opts.speed ?? 1) * (prof.rate || 1);
  const words = String(text).split(/\s+/).filter(Boolean), nSyl = Math.max(2, Math.round(String(text).replace(/[^aeiouyAEIOUY]+/g, ' ').trim().split(' ').length * 1.0));
  const sylDur = .17 / speed, dur = Math.max(.35, nSyl * sylDur + words.length * .03);
  const question = /\?\s*$/.test(text), shout = /!\s*$/.test(text);

  const src = ac.createOscillator(); src.setPeriodicWave(glottal(ac));
  const vib = ac.createOscillator(); vib.frequency.value = 4.8 + Math.random() * 1.2; const vibG = ac.createGain(); vibG.gain.value = f0 * (.004 + prof.rough * .01); vib.connect(vibG).connect(src.frequency);
  const voiced = ac.createGain(); voiced.gain.value = 0;
  const filters = [0, 1, 2].map(k => { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = [7, 9, 11][k]; const g = ac.createGain(); g.gain.value = [1, .6, .3][k]; src.connect(f); f.connect(g).connect(voiced); return f; });
  const out = ac.createGain(); out.gain.value = gain * (shout ? 1.25 : 1); const pan = ac.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
  const air = ac.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 4200 + prof.breath * 6000;
  voiced.connect(air); air.connect(out); out.connect(pan).connect(sound.master);

  // breath and consonant noise
  let noise = null, nHp = null, nG = null;
  if (sound.buf?.white) {
    noise = ac.createBufferSource(); noise.buffer = sound.buf.white; noise.loop = true; nHp = ac.createBiquadFilter(); nHp.type = 'bandpass'; nHp.Q.value = .9; nHp.frequency.value = 3000;
    nG = ac.createGain(); nG.gain.value = 0; noise.connect(nHp).connect(nG).connect(out);
  }

  // sentence melody: starts a little above the base, declines, rises on a question, lifts on a shout
  const contour = u => f0 * (1.08 - .2 * u + (question ? .28 * Math.max(0, u - .6) / .4 : 0) + (shout ? .08 : 0));
  let t = t0, stressed = 0;
  for (let i = 0; i < nSyl; i++) {
    const u = i / Math.max(1, nSyl - 1), c = CONS[Math.floor(Math.random() * CONS.length)], v = VOWELS[VKEYS[Math.floor(Math.random() * VKEYS.length)]];
    const stress = (i % 2 === 0) ? 1 : .72; stressed += stress;
    const len = sylDur * (.85 + Math.random() * .3), pitch = contour(u) * (1 + (Math.random() - .5) * .05 * (1 + prof.rough * 2)) * (stress > .9 ? 1.04 : 1);
    src.frequency.linearRampToValueAtTime(pitch, t + len * .3);
    // formants glide to this vowel
    filters.forEach((f, k) => f.frequency.linearRampToValueAtTime(v[k] * tract * (.97 + Math.random() * .06), t + Math.min(len * .35, .06)));
    // loudness of the vowel
    const peak = (.1 + Math.random() * .03) * stress;
    voiced.gain.setValueAtTime(.0001, t); voiced.gain.linearRampToValueAtTime(c[0] === 'stop' ? .0001 : peak * .5, t + c[2]);
    voiced.gain.linearRampToValueAtTime(peak, t + c[2] + len * .22); voiced.gain.linearRampToValueAtTime(peak * .75, t + len * .75); voiced.gain.linearRampToValueAtTime(.0001, t + len);
    if (nG && c[0] !== 'none' && c[0] !== 'glide') {
      nHp.frequency.setValueAtTime(c[1] * (prof.tract > 1.1 ? 1.1 : 1), t);
      nG.gain.setValueAtTime(0, t); nG.gain.linearRampToValueAtTime(c[0] === 'fric' ? .05 : c[0] === 'nasal' ? .0 : .09, t + .004); nG.gain.linearRampToValueAtTime(0, t + c[2]);
    }
    if (nG) nG.gain.setValueAtTime(prof.breath * .012 * peak * 10, t + len * .6);
    t += len + (i % 4 === 3 ? .05 + Math.random() * .05 : 0);                  // a small breath between phrases
  }
  const end = t + .05;
  src.start(t0); vib.start(t0); noise?.start(t0);
  const stop = end + .1; src.stop(stop); vib.stop(stop); noise?.stop(stop);
  return end - t0;
}
