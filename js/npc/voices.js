// Ten voices: five male (m0-m4) and five female (f0-f4). Each one sets the pitch and pace of the browser's text-to-speech
// and the fundamental pitch, vocal-tract size, breathiness and roughness of the built-in synthetic voice used for
// chatter and barks, so every person sounds like somebody different and keeps the same voice every time.
export const VOICE_PROFILES = {
  m: [
    { id: 'm0', label: 'Deep elder',       pitch: .62, rate: .84, f0: 92,  tract: .93, breath: .10, rough: .30, lilt: .6 },
    { id: 'm1', label: 'Calm baritone',    pitch: .74, rate: .92, f0: 108, tract: .97, breath: .06, rough: .10, lilt: .8 },
    { id: 'm2', label: 'Bright young man', pitch: .90, rate: 1.04, f0: 128, tract: 1.02, breath: .05, rough: .06, lilt: 1.2 },
    { id: 'm3', label: 'Gruff trader',     pitch: .70, rate: 1.00, f0: 100, tract: .95, breath: .12, rough: .35, lilt: 1.0 },
    { id: 'm4', label: 'Light tenor',      pitch: .98, rate: .96, f0: 142, tract: 1.05, breath: .08, rough: .08, lilt: 1.3 },
  ],
  f: [
    { id: 'f0', label: 'Warm mother',      pitch: 1.02, rate: .90, f0: 192, tract: 1.14, breath: .10, rough: .06, lilt: .9 },
    { id: 'f1', label: 'Bright young woman', pitch: 1.25, rate: 1.04, f0: 232, tract: 1.20, breath: .08, rough: .04, lilt: 1.4 },
    { id: 'f2', label: 'Market auntie',    pitch: 1.08, rate: 1.06, f0: 208, tract: 1.16, breath: .06, rough: .14, lilt: 1.2 },
    { id: 'f3', label: 'Soft-spoken',      pitch: 1.16, rate: .88, f0: 220, tract: 1.18, breath: .20, rough: .03, lilt: .7 },
    { id: 'f4', label: 'Elder grandmother', pitch: .96, rate: .84, f0: 178, tract: 1.12, breath: .14, rough: .24, lilt: .6 },
  ],
};
export const ALL_VOICES = [...VOICE_PROFILES.m, ...VOICE_PROFILES.f];

// a stable voice for a person: the same id always gives the same one of the five of their sex
export function profileFor(gender, seed) {
  const list = gender === 'f' || gender === 'female' ? VOICE_PROFILES.f : VOICE_PROFILES.m;
  return list[(seed >>> 3) % list.length];
}
export function profileById(id) { return ALL_VOICES.find(v => v.id === id) || VOICE_PROFILES.m[1]; }
