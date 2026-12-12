import { profileById } from './voices.js';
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

// ---- choosing a real voice: the best-sounding English voice of the right sex that this device has ----
const FEMALE = /female|woman|zira|samantha|susan|hazel|serena|karen|moira|tessa|fiona|libby|sonia|aria|jenny|natasha|clara|ava|emma|amy|olivia|joanna|kendra|kimberly|salli|ivy|nicole|catherine|heather|victoria|veena|google uk english female/i;
const MALE = /\bmale\b|david|mark|daniel|george|james|ryan|alfie|guy|thomas|ethan|brian|matthew|russell|arthur|oliver|fred|alex|tom|lee|rishi|google uk english male/i;
const NICE = /natural|neural|online|premium|enhanced|siri/i;
const LOCALE = /en-(NG|GH|KE|ZA|GB|IE|AU|IN)/;
function rankVoices(gender) {
  const all = window.speechSynthesis.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
  const want = gender === 'f' ? FEMALE : MALE, other = gender === 'f' ? MALE : FEMALE;
  const score = v => (NICE.test(v.name) ? 6 : 0) + (want.test(v.name) ? 5 : 0) - (other.test(v.name) && !want.test(v.name) ? 8 : 0) + (LOCALE.test(v.lang) ? 2 : 0) + (v.localService ? 0 : 1);
  return all.map(v => [score(v), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
const rankCache = {};
function voiceFor(opts) {
  const g = opts.gender === 'f' ? 'f' : 'm';
  const n = window.speechSynthesis.getVoices().length;
  if (!rankCache[g] || rankCache[g].n !== n) rankCache[g] = { n, list: rankVoices(g) };
  const list = rankCache[g].list; if (!list.length) return null;
  // spread people over the best three voices of their sex so the crowd does not share one
  const top = list.slice(0, Math.min(3, list.length));
  return top[Math.abs(opts.voiceIndex || 0) % top.length];
}

// cut the line into phrases so it is spoken with natural breaks, and vary each phrase a little like a person does
function phrases(text) {
  const clean = String(text).replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF]/gu, '').replace(/\s+/g, ' ').trim();
  const parts = clean.match(/[^.!?;:,—…]+[.!?;:,—…]*\s*/g) || [clean];
  const out = []; let cur = '';
  for (const p of parts) { cur += p; if (cur.length > 18 || /[.!?…]\s*$/.test(cur)) { out.push(cur.trim()); cur = ''; } }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

let speakingAmbient = false;
function speakWebSpeech(text, opts) {
  return new Promise(resolve => {
    const synth = window.speechSynthesis;
    if (opts.ambient && (synth.speaking || synth.pending)) { resolve(0); return; }      // background chatter never talks over a conversation
    if (currentUtterance || synth.speaking) synth.cancel();
    speakingAmbient = !!opts.ambient;
    const prof = opts.vp ? profileById(opts.vp) : null;
    const voice = voiceFor(opts);
    const basePitch = prof ? prof.pitch : (opts.pitch ?? 1), baseRate = (prof ? prof.rate : (opts.rate ?? .95)) * (opts.rate && prof ? opts.rate / .95 : 1);
    const lilt = prof ? prof.lilt : 1, list = phrases(text), start = performance.now();
    if (!list.length) { resolve(0); return; }
    let done = 0;
    list.forEach((ph, i) => {
      const u = new SpeechSynthesisUtterance(ph);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-GB';
      const q = /\?\s*$/.test(ph), ex = /!\s*$/.test(ph), last = i === list.length - 1, r = () => Math.random() - .5;
      u.pitch = Math.max(.1, Math.min(2, basePitch * (1 + r() * .08 * lilt + (q ? .07 : 0) + (ex ? .04 : 0) - (last && !q ? .03 : 0))));
      u.rate = Math.max(.5, Math.min(1.6, baseRate * (1 + r() * .1 + (ex ? .06 : 0) - (last ? .04 : 0))));
      u.volume = Math.min(1, (opts.volume ?? .85) * (ex ? 1.1 : 1));
      if (i === 0) { currentUtterance = u; u.onstart = () => opts.onStart?.(); }
      u.onend = u.onerror = () => { if (++done === list.length) resolve((performance.now() - start) / 1000); };
      synth.speak(u);
    });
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
