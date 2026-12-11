// Car radio with four stations, all synthesised: Salone Highlife, Krio Talk (spoken with the browser's
// text-to-speech), Grace Gospel and Salone Afrobeats. R in a vehicle turns it on and changes station.
const STATIONS = [
  { id: 'highlife',  name: 'Salone Highlife',  freq: '96.4', genre: 'Highlife',  bpm: 122, color: '#f39c12' },
  { id: 'talk',      name: 'Krio Talk',        freq: '98.1', genre: 'Talk radio', bpm: 0,   color: '#3498db' },
  { id: 'gospel',    name: 'Grace Gospel',     freq: '101.7', genre: 'Gospel',    bpm: 78,  color: '#9b59b6' },
  { id: 'afrobeats', name: 'Salone Afrobeats',  freq: '104.2', genre: 'Afrobeats', bpm: 108, color: '#e74c3c' },
];

export class Radio {
  constructor(sound) {
    this.sound = sound;
    this.stationIdx = 0;
    this.on = false;
    this.volume = 0.7;
    this.step = 0;
    this.nextNote = 0;
    this.nextTalk = 0;
    this.bus = null;
    this._djMute = false;
  }

  _ensureBus() {
    if (this.bus) return;
    const ac = this.sound.ac;
    if (!ac) return;
    this.bus = ac.createGain(); this.bus.gain.value = 0;
    const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 4500;
    const shaper = ac.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; curve[i] = Math.tanh(x * 1.4); }
    shaper.curve = curve;
    this.bus.connect(shaper).connect(filter).connect(this.sound.master);
  }

  toggle() {
    this.on = !this.on;
    this._ensureBus();
    if (this.sound.ac) this.bus.gain.setTargetAtTime(this.on ? this.volume : 0, this.sound.ac.currentTime, 0.15);
    return this.on;
  }

  setVolume(v) {
    this.volume = v;
    if (this.on && this.audible !== false && this.bus && this.sound.ac) this.bus.gain.setTargetAtTime(v, this.sound.ac.currentTime, 0.1);
  }

  cycleStation() {
    this.stationIdx = (this.stationIdx + 1) % STATIONS.length;
    this.step = 0;
    if (this.sound.ac) this.nextNote = this.sound.ac.currentTime + 0.1;
    return STATIONS[this.stationIdx];
  }

  get station() { return STATIONS[this.stationIdx]; }
  get stations() { return STATIONS; }

  // the radio only plays inside a vehicle: mute it when the player gets out, bring it back when they get in
  setOutput(audible) {
    this._ensureBus();
    if (!this.bus || !this.sound.ac) return;
    this.audible = audible;
    this.bus.gain.setTargetAtTime(this.on && audible ? this.volume : 0, this.sound.ac.currentTime, 0.15);
    if (!audible && typeof window !== 'undefined' && window.speechSynthesis && this.station.id === 'talk') window.speechSynthesis.cancel();
  }

  update(dt, env) {
    if (!this.on || !this.sound.ac || !this.bus) return;
    const t = this.sound.ac.currentTime;
    const station = this.station;
    if (station.id === 'talk') { this._updateTalk(t); return; }
    const beatDur = 60 / station.bpm / 4;
    if (!this._djMute && Math.random() < dt * 0.015) { this._djMute = true; this._djMuteUntil = t + 1.5 + Math.random() * 2; }
    if (this._djMute && t > this._djMuteUntil) this._djMute = false;
    if (this._djMute) return;
    if (this.nextNote < t) this.nextNote = t + 0.05;
    while (this.nextNote < t + 0.25) {
      this._playStep(station, this.nextNote);
      this.nextNote += beatDur;
      this.step = (this.step + 1) % 32;
    }
  }

  _playStep(station, t) {
    const ac = this.sound.ac;
    const s = this.step;
    const env = (node, a, d, peak) => {
      node.gain.setValueAtTime(0, t);
      node.gain.linearRampToValueAtTime(peak, t + a);
      node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    };
    if (s % 8 === 0 || s === 22) {
      const o = ac.createOscillator(); o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      const g = ac.createGain(); env(g, 0.002, 0.2, 0.85);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.28);
    }
    if (s % 8 === 4) {
      const n = ac.createBufferSource(); n.buffer = this.sound.buf.white;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900;
      const g = ac.createGain(); env(g, 0.001, 0.12, 0.5);
      n.connect(f).connect(g).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.15);
    }
    {
      const n = ac.createBufferSource(); n.buffer = this.sound.buf.white;
      const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
      const g = ac.createGain(); env(g, 0.001, 0.04, s % 2 ? 0.10 : 0.04);
      n.connect(f).connect(g).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.06);
    }
    if (station.id === 'highlife') this._highlifeStep(s, t, env);
    else if (station.id === 'gospel') this._gospelStep(s, t, env);
    else if (station.id === 'afrobeats') this._afrobeatsStep(s, t, env);
  }

  _highlifeStep(s, t, env) {
    const ac = this.sound.ac;
    const BASS = { 0: 98, 3: 98, 6: 146.8, 8: 164.8, 11: 164.8, 14: 130.8, 16: 130.8, 19: 130.8, 22: 146.8, 24: 146.8, 27: 146.8, 30: 123.5 };
    if (BASS[s]) {
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = BASS[s] / 2;
      const g = ac.createGain(); env(g, 0.005, 0.28, 0.5);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.32);
    }
    const CH = [[392, 494, 587, 659], [330, 392, 494, 587], [262, 330, 392, 523], [294, 370, 440, 587]][Math.floor(s / 8)];
    if ([1, 3, 5, 6, 9, 11, 13, 14].includes(s % 16)) {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = CH[(s * 3) % 4];
      const f = ac.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.18);
      const g = ac.createGain(); env(g, 0.002, 0.2, 0.11);
      o.connect(f).connect(g).connect(this.bus); o.start(t); o.stop(t + 0.24);
    }
  }

  _gospelStep(s, t, env) {
    const ac = this.sound.ac;
    const CHORDS = [[261.6, 329.6, 392.0, 523.3], [220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.6, 392]];
    if (s % 8 === 0) {
      const chord = CHORDS[Math.floor(s / 8) % CHORDS.length];
      for (const f0 of chord) {
        const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f0;
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.04, t + 0.4);
        g.gain.linearRampToValueAtTime(0.03, t + 1.4); g.gain.linearRampToValueAtTime(0, t + 1.8);
        o.connect(g).connect(this.bus); o.start(t); o.stop(t + 1.9);
      }
    }
  }

  _afrobeatsStep(s, t, env) {
    const ac = this.sound.ac;
    const SUB = { 0: 55, 6: 55, 12: 73.4, 18: 65.4, 24: 55, 30: 82.4 };
    if (SUB[s]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = SUB[s];
      const g = ac.createGain(); env(g, 0.005, 0.4, 0.35);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.45);
    }
    if ([3, 7, 11, 15, 19, 23, 27, 31].includes(s)) {
      const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = [523, 587, 659, 698][s % 4];
      const f = ac.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.15);
      const g = ac.createGain(); env(g, 0.002, 0.14, 0.08);
      o.connect(f).connect(g).connect(this.bus); o.start(t); o.stop(t + 0.18);
    }
  }

  _updateTalk(t) {
    if (t > this.nextTalk) {
      this.nextTalk = t + 5 + Math.random() * 5;
      const phrases = [
        'You are listening to Krio Talk, ninety-eight point one FM.',
        'Freetown, how di body this afternoon?',
        'Call in and tell us what you think.',
        this._timeLine(),
        'News coming up next, stay with us.',
        'Traffic on Wilkinson Road heavy, my people.',
        'God bless Salone.',
      ];
      this._speakRadio(phrases[Math.floor(Math.random() * phrases.length)]);
    }
  }

  _timeLine() {
    const h = Math.floor(this.hours ?? 16), h12 = h % 12 || 12;
    const words = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
    return `The time now is ${words[h12]} o clock${h < 12 ? ' in the morning' : h < 17 ? ' in the afternoon' : ' in the evening'}.`;
  }

  _speakRadio(text) {
    if (this.audible === false) return;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.92; u.pitch = 0.9; u.volume = this.volume * 0.9;
      if (this.bus && this.sound.ac) {
        const dur = text.length * 0.065;
        this.bus.gain.setTargetAtTime(this.volume * 0.4, this.sound.ac.currentTime, 0.1);
        setTimeout(() => { if (this.on) this.bus.gain.setTargetAtTime(this.volume, this.sound.ac.currentTime, 0.2); }, dur * 1000);
      }
      window.speechSynthesis.speak(u);
    }
  }
}
