// Short voice barks for townspeople (greetings, thanks, surprise, police shouts). Uses recorded clips listed in
// assets/barks/manifest.json when there are any, otherwise the formant voice from npc/voice.js.
import { speak } from '../npc/voice.js';

const BARK_CATEGORIES = {
  greet:        ['Good morning', 'How di body', 'Hello', 'We dey'],
  farewell:     ['Okay, later', 'See you', 'Take care'],
  buy:          ['Thank you', 'God bless', 'Come again'],
  refuse:       ['No, sorry', 'I no get', 'Not today'],
  surprised:    ['Ah!', 'Wetin happen?', 'Oh!'],
  angry:        ['Move!', 'Wetin you dey do?', 'Hey!'],
  laugh:        ['Hahaha', 'Ah ah ah', 'Hehe'],
  pain:         ['Aie!', 'Oh!', 'Ahh'],
  warn:         ['Watch out!', 'Careful!', 'Hey you!'],
  police:       ['Police!', 'Halt!', 'Stop there!'],
  celebrate:    ['Yes!', 'Thank God!', 'Beautiful!'],
};

export class Barks {
  constructor(sound, options = {}) {
    this.sound = sound;
    this.manifest = options.manifest || {};
    this.volumeScale = options.volumeScale ?? 0.85;
    this.enabled = options.enabled ?? true;
    this.cache = new Map();
    this.lastPlayed = new Map();
    this.cooldown = options.cooldown ?? 4;
    this._loadManifest();
    this._prewarm();
  }

  async _loadManifest() {
    try {
      const res = await fetch('assets/barks/manifest.json');
      if (res.ok) { const m = await res.json(); this.manifest = { ...this.manifest, ...m }; }
    } catch (e) { /* fallback to synthesized */ }
  }

  _prewarm() {
    for (const [cat, list] of Object.entries(this.manifest)) {
      if (!Array.isArray(list)) continue;
      for (const entry of list.slice(0, 4)) {
        if (entry.file) {
          const a = new Audio(entry.file);
          a.preload = 'auto';
          this.cache.set(`${cat}:${entry.file}`, a);
        }
      }
    }
  }

  play(npc, category, opts = {}) {
    if (!this.enabled) return false;
    const last = this.lastPlayed.get(`${npc?.id}:${category}`) || 0;
    const now = performance.now() / 1000;
    if (now - last < this.cooldown) return false;
    this.lastPlayed.set(`${npc?.id}:${category}`, now);

    const recordings = this.manifest[category];
    if (Array.isArray(recordings) && recordings.length) {
      const pick = recordings[Math.floor(Math.random() * recordings.length)];
      if (pick.file) return this._playRecording(pick, opts);
    }
    return this._playFallback(npc, category, opts);
  }

  _playRecording(entry, opts) {
    let audio = this.cache.get(`${entry.key}:${entry.file}`);
    if (!audio) { audio = new Audio(entry.file); this.cache.set(`${entry.key}:${entry.file}`, audio); }
    audio.volume = (opts.volume ?? 0.8) * this.volumeScale;
    audio.playbackRate = opts.rate ?? 1;
    audio.currentTime = 0;
    audio.play().catch(() => {});
    if (opts.pan !== undefined) audio.volume *= 1 - Math.abs(opts.pan || 0) * 0.4;
    return true;
  }

  _playFallback(npc, category, opts) {
    const pool = BARK_CATEGORIES[category] || ['Hmm'];
    const phrase = pool[Math.floor(Math.random() * pool.length)];
    const pitch = (npc?.appearance?.voicePitch || 130) / 130;
    speak(this.sound, phrase, {
      kind: npc?.appearance?.voiceKind || 'male',
      pitch: npc?.appearance?.voicePitch,
      vp: npc?.appearance?.vp,
      pan: opts.pan ?? 0,
      gain: (opts.volume ?? 0.7) * this.volumeScale,
      speed: opts.rate ?? 1,
    });
    return true;
  }
}
