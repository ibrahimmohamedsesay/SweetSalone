// Spoken dialogue with the browser's text-to-speech, preferring West African or British English voices.
let currentUtterance = null;

export function canUseWebSpeech() {
  return typeof window !== 'undefined' && !!window.speechSynthesis;
}

export async function speakText(text, opts = {}) {
  if (!text || !text.trim()) return 0;
  if (canUseWebSpeech() && opts.useWebSpeech !== false) {
    return speakWebSpeech(text, opts);
  }
  return speakFormantFallback(text, opts);
}

function speakWebSpeech(text, opts) {
  return new Promise(resolve => {
    if (currentUtterance) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    currentUtterance = u;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.filter(v => v.lang.startsWith('en'));
    const preferred = opts.voiceIndex != null && english.length
      ? english[Math.abs(opts.voiceIndex) % english.length]
      : english.find(v => /en-(GB|NG|GH|KE|ZA)/.test(v.lang)) || english[0] || voices[0];
    if (preferred) u.voice = preferred;
    u.pitch = opts.pitch ?? 1.0;
    u.rate = opts.rate ?? 0.95;
    u.volume = opts.volume ?? 0.85;
    u.lang = preferred?.lang || 'en-GB';
    const start = performance.now();
    u.onstart = () => { opts.onStart?.(); };
    u.onend = () => { resolve((performance.now() - start) / 1000); };
    u.onerror = () => { resolve(0); };
    window.speechSynthesis.speak(u);
  });
}

function speakFormantFallback(text, opts) {
  const dur = Math.max(0.3, text.length * 0.06);
  opts.onFallback?.(text, opts);
  return Promise.resolve(dur);
}

export function warmUpVoices() {
  if (!canUseWebSpeech()) return;
  window.speechSynthesis.getVoices();
  setTimeout(() => window.speechSynthesis.getVoices(), 200);
}

export async function speakStreaming(url, text, opts = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice: opts.voice || 'african-english', pitch: opts.pitch ?? 1.0, rate: opts.rate ?? 0.95 }),
  });
  if (!res.ok) return speakText(text, opts);
  const blob = await res.blob();
  const audio = new Audio(URL.createObjectURL(blob));
  audio.volume = opts.volume ?? 0.9;
  audio.playbackRate = opts.rate ?? 1.0;
  await new Promise(r => { audio.onended = r; audio.play().catch(r); });
  return audio.duration;
}
