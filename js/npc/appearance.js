// Random body, skin tone, hair, clothes colours and voice pitch for a townsperson.
const SKIN_TONES = [
  0x3d2817, 0x4a2e1a, 0x5c3a21, 0x6b4526, 0x7a4f2c, 0x885c32,
  0x956838, 0xa3743e, 0xb18148, 0xbe8e52, 0xc99a5a, 0xd4a765,
];

const HAIR_STYLES = [
  { id: 'short',    scale: [1.05, 0.55, 1.05], y: 1.72, colorVariants: 6 },
  { id: 'afro',     scale: [1.25, 0.85, 1.25], y: 1.75, colorVariants: 4 },
  { id: 'braids',   scale: [1.1,  1.1,  1.1 ], y: 1.68, colorVariants: 5, long: true },
  { id: 'headwrap', scale: [1.15, 0.7,  1.15], y: 1.74, colorVariants: 8, cloth: true },
  { id: 'bald',     scale: [0,0,0], y: 0, colorVariants: 0 },
  { id: 'buzz',     scale: [1.02, 0.3, 1.02], y: 1.71, colorVariants: 6 },
  { id: 'cornrows', scale: [1.08, 0.5, 1.08], y: 1.72, colorVariants: 6 },
];

const CLOTHES = {
  wrapper:     [0xc0392b, 0xe74c3c, 0xf39c12, 0x27ae60, 0x8e44ad, 0xd35400, 0xf1c40f, 0x16a085],
  casual:      [0x2c3e50, 0x34495e, 0x7f8c8d, 0x95a5a6, 0xecf0f1, 0x27ae60, 0x2980b9],
  formal:      [0x1a1a1a, 0x2c3e50, 0x34495e, 0x7f8c8d, 0xffffff, 0x1e3a5f, 0x0b3d2e],
  work:        [0x556b2f, 0x8b4513, 0x2f4f4f, 0x191970, 0x8b7355, 0x778899],
  trade:       [0x9a3a24, 0x8a4b2a, 0x2c5d3e, 0x2e86c1, 0x7d3c98, 0xc0392b],
  driver:      [0x2c3e50, 0x1a1a1a, 0x34495e, 0x1f3a5f],
  rider:       [0x1a1a1a, 0x2c3e50, 0x8b0000],
  nurse:       [0xffffff, 0xf0f8ff, 0xe8f8ff],
  police:      [0x1a3a6b, 0x0b2545],
  military:    [0x4a5d23, 0x2d3319],
  guard:       [0x2c3e50, 0x1a1a1a],
  religious:   [0xffffff, 0xf5f5dc, 0x1a1a1a, 0x2c3e50],
  traditional: [0xc0392b, 0xf1c40f, 0x27ae60, 0xe74c3c, 0x8e44ad],
  school:      [0x2c3e50, 0x4a5d23, 0x8b0000],
};

const BUILDS = [
  { w: 1.00, h: 1.00 }, { w: 0.94, h: 0.98 }, { w: 1.06, h: 1.02 },
  { w: 0.90, h: 1.05 }, { w: 1.12, h: 0.96 }, { w: 1.02, h: 1.03 },
];

export function generateAppearance(occ, rng) {
  const gender = Math.random() < 0.5 ? 'm' : 'f';
  const skin = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
  const build = BUILDS[Math.floor(Math.random() * BUILDS.length)];
  const femaleStyles = ['braids', 'headwrap', 'cornrows', 'afro', 'buzz'];
  const maleStyles = ['short', 'afro', 'buzz', 'cornrows', 'bald', 'short'];
  const styles = gender === 'f' ? femaleStyles : maleStyles;
  const hairStyle = HAIR_STYLES.find(s => s.id === styles[Math.floor(Math.random() * styles.length)]);
  const clothes = CLOTHES[occ.dress] || CLOTHES.casual;
  const shirt = clothes[Math.floor(Math.random() * clothes.length)];
  const trousers = [0x2c3e50, 0x1a1a1a, 0x34495e, 0x8b7355, 0x4a4a4a][Math.floor(Math.random() * 5)];
  return {
    gender, skin, build, hairStyle, hairColor: 0x1a0f08,
    shirt, trousers,
    height: 1.72 + (gender === 'm' ? 0.10 : -0.04) + (Math.random() - 0.5) * 0.12,
    age: occ.id === 'child' ? 6 + Math.random() * 6 : occ.id === 'elder' ? 62 + Math.random() * 18 : 18 + Math.random() * 40,
    voicePitch: gender === 'f' ? 180 + Math.random() * 80 : 100 + Math.random() * 60,
    voiceKind: gender === 'f' ? 'female' : 'male',
    walkVariance: 0.85 + Math.random() * 0.3,
  };
}

import { profileFor } from './voices.js';
export function assignVoiceProfile(app, id) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) { hash ^= id.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  hash >>>= 0;
  app.voiceIndex = hash % 24;
  app.voicePitch = 130 * Math.max(.55, Math.min(1.55, app.voicePitch / 130 + ((hash % 17) - 8) * .018));
  app.voiceRate = .82 + (hash % 23) * .012;
  app.voiceVolume = .72 + (hash % 11) * .022;
  app.voiceSeed = hash;
  const vp = profileFor(app.gender, hash);
  app.vp = vp.id; app.voicePitch = vp.f0 * (.97 + (hash % 7) * .01); app.voiceRate = vp.rate * (.97 + (hash % 5) * .015);
  return app;
}

export function skinToneRGBA(hex) {
  const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255, b = (hex & 255) / 255;
  return [r, g, b];
}
