// Sound, all synthesised in the browser: city hum, traffic, okada buzz, horns, birds, crickets, waves,
// market chatter, highlife-style music from shops and the car radio, engine and footsteps.
import { clamp, lerp } from './util.js';

export class Sound {
  constructor() { this.ac = null; this.vol = .8; this.musicVol = .7; this.radio = false; this.enabled = true; this.nextBird = 0; this.step = 0; this.nextNote = 0; }
  start() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = this.ac = new AC();
    this.master = ac.createGain(); this.master.gain.value = this.enabled ? this.vol : 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; this.master.connect(comp).connect(ac.destination);
    const noise = (type) => { const len = ac.sampleRate * 3, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); let l = 0, p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (type === 'white') d[i] = w; else if (type === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else { p0 = .99765 * p0 + w * .099; p1 = .963 * p1 + w * .2965; p2 = .57 * p2 + w * 1.0526; d[i] = (p0 + p1 + p2 + w * .1848) * .2; } } return b; };
    this.buf = { white: noise('white'), pink: noise('pink'), brown: noise('brown') };
    const loop = (buf, filterType, freq, q = 1) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.master); s.start(0, Math.random() * 2); return { s, f, g }; };
    this.city = loop(this.buf.brown, 'lowpass', 420);
    this.rumble = loop(this.buf.pink, 'bandpass', 110, .8);
    this.wind = loop(this.buf.white, 'bandpass', 600, .6);
    this.waves = loop(this.buf.pink, 'lowpass', 500, .7);
    this.forest = loop(this.buf.white, 'highpass', 3000, .5);
    // crickets
    const co = ac.createOscillator(); co.type = 'sine'; co.frequency.value = 3900; const cg = ac.createGain(); cg.gain.value = 0; const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 17; const lg = ac.createGain(); lg.gain.value = .5; const amp = ac.createGain(); amp.gain.value = .5; lfo.connect(lg).connect(amp.gain); co.connect(amp).connect(cg).connect(this.master); co.start(); lfo.start(); this.crickets = { g: cg };
    // market chatter: formant-filtered noise voices
    // a murmur of voices (market, street): glottal-like tone through two moving formants, switched on and off in syllables.
    this.chat = []; { const w = (() => { const N = 40, re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) im[k] = 1 / k ** 1.5; return ac.createPeriodicWave(re, im); })();
      for (let i = 0; i < 5; i++) {
        const o = ac.createOscillator(); o.setPeriodicWave(w); o.frequency.value = i < 3 ? 105 + i * 18 : 200 + i * 12;
        const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 8; f1.frequency.value = 500; f2.frequency.value = 1500;
        const am = ac.createGain(); am.gain.value = 0; const g = ac.createGain(); g.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const panner = ac.createStereoPanner(); panner.pan.value = (i - 2) / 2.5;
        const mix = ac.createGain(); mix.gain.value = 1; o.connect(f1).connect(mix); o.connect(f2).connect(mix); mix.connect(am).connect(lp).connect(g).connect(panner).connect(this.master); o.start();
        this.chat.push({ o, f1, f2, am, g, next: 0, base: o.frequency.value });
      } }
    // engine
    const eo = ac.createOscillator(); eo.type = 'sawtooth'; const eo2 = ac.createOscillator(); eo2.type = 'square'; const ef = ac.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 900; const eg = ac.createGain(); eg.gain.value = 0;
    const am = ac.createOscillator(); am.frequency.value = 30; const amg = ac.createGain(); amg.gain.value = .3; const ea = ac.createGain(); ea.gain.value = .7; am.connect(amg).connect(ea.gain);
    eo.connect(ef); eo2.connect(ef); ef.connect(ea).connect(eg).connect(this.master); eo.start(); eo2.start(); am.start(); this.engine = { o: eo, o2: eo2, f: ef, g: eg, am };
    // traffic engines nearby
    const to = ac.createOscillator(); to.type = 'sawtooth'; to.frequency.value = 70; const tf = ac.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 400; const tg = ac.createGain(); tg.gain.value = 0; to.connect(tf).connect(tg).connect(this.master); to.start(); this.traffic = { o: to, g: tg };
    // music bus
    this.music = ac.createGain(); this.music.gain.value = 0; this.musicF = ac.createBiquadFilter(); this.musicF.type = 'lowpass'; this.musicF.frequency.value = 1400; this.music.connect(this.musicF).connect(this.master);
    this.nextNote = ac.currentTime + .1;
  }
  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.setTargetAtTime(on ? this.vol : 0, this.ac.currentTime, .1); }
  setVolume(v) { this.vol = v; if (this.master && this.enabled) this.master.gain.setTargetAtTime(v, this.ac.currentTime, .1); }
  set(node, v, tc = .4) { node.gain.setTargetAtTime(v, this.ac.currentTime, tc); }
  // env: {city, coast, forest, night, market, music, musicNear, speed, vtype, throttle, inCar, trafficNear}
  update(env, dt) {
    if (!this.ac || this.ac.state !== 'running') return;
    const t = this.ac.currentTime, day = 1 - env.night;
    this.set(this.city.g, .05 + env.city * .26 * (.6 + day * .4));
    this.set(this.rumble.g, env.city * .1 + env.trafficNear * .14);
    this.set(this.wind.g, clamp(env.speed / 30, 0, 1) * (env.inCar && env.vtype !== 'okada' ? .05 : .22)); this.wind.f.frequency.setTargetAtTime(400 + env.speed * 30, t, .3);
    const wavePhase = (Math.sin(t * .75) * .5 + .5) ** 2; this.set(this.waves.g, env.coast * (.05 + wavePhase * .32), .25); this.waves.f.frequency.setTargetAtTime(300 + wavePhase * 900, t, .3);
    this.set(this.forest.g, env.forest * day * .012);
    this.set(this.crickets.g, env.night * (1 - env.city * .7) * .025, 1);
    for (const v of this.chat) {
      this.set(v.g, env.market * .12, .5);
      if (env.market < .03) continue;
      if (v.next < t) v.next = t + Math.random() * .3;
      while (v.next < t + .3) {                       // one syllable: a vowel glide, a burst of loudness, sometimes a pause between phrases
        const vw = [[730, 1090], [530, 1840], [300, 2200], [520, 900], [330, 950], [660, 1720]][Math.floor(Math.random() * 6)], len = .12 + Math.random() * .1, s0 = v.next;
        v.f1.frequency.linearRampToValueAtTime(vw[0] * (v.base > 150 ? 1.12 : 1), s0 + .05); v.f2.frequency.linearRampToValueAtTime(vw[1] * (v.base > 150 ? 1.14 : 1), s0 + .05);
        v.o.frequency.linearRampToValueAtTime(v.base * (.9 + Math.random() * .25), s0 + len * .5);
        v.am.gain.setValueAtTime(.0001, s0); v.am.gain.linearRampToValueAtTime(.5 + Math.random() * .4, s0 + len * .3); v.am.gain.linearRampToValueAtTime(.0001, s0 + len);
        v.next += len + (Math.random() < .18 ? .25 + Math.random() * .7 : .015);
      }
    }
    // engine
    const e = this.engine; if (env.vtype) {
      const base = { okada: 62, keke: 52, taxi: 38, poda: 32, jeep: 34, lorry: 24 }[env.vtype] || 40, sp = Math.abs(env.speed), gear = env.vtype === 'okada' || env.vtype === 'keke' ? 1 : 1 + Math.floor(sp / 9), rpm = base + (sp - (gear - 1) * 9) * (env.vtype === 'okada' ? 9 : 5) + env.throttle * 15;
      e.o.frequency.setTargetAtTime(rpm, t, .08); e.o2.frequency.setTargetAtTime(rpm * .5, t, .08); e.f.frequency.setTargetAtTime(500 + rpm * 6 + env.throttle * 800, t, .1); e.am.frequency.setTargetAtTime(rpm * (env.vtype === 'okada' ? .5 : .25), t, .1);
      this.set(e.g, (.05 + env.throttle * .07 + clamp(sp / 30, 0, 1) * .05) * (env.vtype === 'okada' ? 1.2 : .9), .08);
    } else this.set(e.g, 0, .1);
    this.set(this.traffic.g, env.trafficNear * .05, .3); this.traffic.o.frequency.setTargetAtTime(60 + env.trafficNear * 40, t, .5);
    // birds by day
    if (day > .4 && env.forest + env.city * .3 > .15 && t > this.nextBird) { this.bird(env.forest); this.nextBird = t + .4 + Math.random() * (4 - env.forest * 3); }
    // music
    const radio = this.radio && env.inCar, mv = radio ? .55 : env.musicNear * .45;
    this.set(this.music, mv * this.musicVol, .4); this.musicF.frequency.setTargetAtTime(radio ? 9000 : 700 + env.musicNear * 2200, t, .4);
    if (mv > .01) { while (this.nextNote < t + .25) { this.playStep(this.step, this.nextNote); this.nextNote += 60 / 116 / 4; this.step = (this.step + 1) % 32; } } else this.nextNote = t + .05;
  }
  bird(k) {
    const ac = this.ac, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = Math.random() * 2 - 1; o.type = 'sine';
    const f0 = 2200 + Math.random() * 2500, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) { const tt = t + i * .11; o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f0 * (1.3 + Math.random() * .5), tt + .06); g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(.03 + k * .03, tt + .015); g.gain.linearRampToValueAtTime(0, tt + .09); }
    o.connect(g).connect(p).connect(this.master); o.start(t); o.stop(t + n * .11 + .1);
  }
  playStep(s, t) {
    const ac = this.ac, out = this.music;
    const env = (node, a, d, peak) => { node.gain.setValueAtTime(0, t); node.gain.linearRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
    if (s % 8 === 0 || s === 22) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + .12); env(g, .002, .22, .9); o.connect(g).connect(out); o.start(t); o.stop(t + .3); }
    if (s % 8 === 4) { const n = ac.createBufferSource(); n.buffer = this.buf.white; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; const g = ac.createGain(); env(g, .001, .12, .5); n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + .15); }
    { const n = ac.createBufferSource(); n.buffer = this.buf.white; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ac.createGain(); env(g, .001, .04, s % 2 ? .12 : .05); n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + .06); }
    if ([0, 3, 6, 10, 12, 16, 19, 22, 26, 28].includes(s)) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = s % 16 === 0 ? 820 : 560; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; env(g, .001, .06, .08); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + .08); }
    const BASS = { 0: 98, 3: 98, 6: 146.8, 8: 164.8, 11: 164.8, 14: 130.8, 16: 130.8, 19: 130.8, 22: 146.8, 24: 146.8, 27: 146.8, 30: 123.5 };
    if (BASS[s]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = BASS[s] / 2; env(g, .005, .28, .5); o.connect(g).connect(out); o.start(t); o.stop(t + .32); }
    const CH = [[392, 494, 587, 659], [330, 392, 494, 587], [262, 330, 392, 523], [294, 370, 440, 587]][Math.floor(s / 8)];
    if ([1, 3, 5, 6, 9, 11, 13, 14].includes(s % 16)) { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = CH[(s * 3) % 4] * (s % 2 ? 1 : 2); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(500, t + .18); env(g, .002, .2, .11); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + .24); }
  }
  oneShot(kind, gain = 1, pan = 0, vtype) {
    if (!this.ac || this.ac.state !== 'running' || gain < .02) return;
    const ac = this.ac, t = ac.currentTime, p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(this.master);
    const g = ac.createGain(); g.connect(p);
    if (kind === 'horn') {
      const freqs = vtype === 'okada' ? [520, 0] : vtype === 'poda' || vtype === 'lorry' ? [300, 380] : [410, 515], dur = vtype === 'okada' ? .18 : .45 + Math.random() * .3;
      for (const f0 of freqs) if (f0) { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f0; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = f0 * 2; f.Q.value = .8; o.connect(f).connect(g); o.start(t); o.stop(t + dur); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22 * gain, t + .02); g.gain.setValueAtTime(.22 * gain, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur);
      if (vtype === 'okada' && Math.random() < .6) setTimeout(() => this.oneShot('horn', gain, pan, 'okada'), 220);
    } else if (kind === 'shout' || kind === 'talk') {
      const n = ac.createBufferSource(); n.buffer = this.buf.pink; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 8; f.frequency.setValueAtTime(500, t); for (let i = 0; i < 6; i++) f.frequency.setValueAtTime(400 + Math.random() * 1400, t + i * .07); n.connect(f).connect(g); n.start(t, Math.random()); n.stop(t + .45);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((kind === 'shout' ? .5 : .25) * gain, t + .03); g.gain.linearRampToValueAtTime(0, t + .45);
    } else if (kind === 'crash') {
      const n = ac.createBufferSource(); n.buffer = this.buf.brown; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; n.connect(f).connect(g); n.start(t); n.stop(t + .5); g.gain.setValueAtTime(.8 * gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
      const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = 180; const g2 = ac.createGain(); g2.gain.setValueAtTime(.12 * gain, t); g2.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g2).connect(p); o.start(t); o.stop(t + .25);
    } else if (kind === 'step') {
      const n = ac.createBufferSource(); n.buffer = this.buf.white; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 400; n.connect(f).connect(g); n.start(t, Math.random()); n.stop(t + .05); g.gain.setValueAtTime(.06 * gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .05);
    } else if (kind === 'chime') {
      [523, 659, 784, 1046].forEach((f0, i) => { const o = ac.createOscillator(), gg = ac.createGain(); o.frequency.value = f0; o.connect(gg).connect(p); const tt = t + i * .09; gg.gain.setValueAtTime(0, tt); gg.gain.linearRampToValueAtTime(.12, tt + .01); gg.gain.exponentialRampToValueAtTime(.001, tt + .5); o.start(tt); o.stop(tt + .55); });
    } else if (kind === 'door') {
      const o = ac.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + .1); o.connect(g); o.start(t); o.stop(t + .15); g.gain.setValueAtTime(.3 * gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .15);
    }
  }
}
