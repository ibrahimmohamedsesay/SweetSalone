// Turns a townsperson's job and appearance (occupations.js, appearance.js) into the game's 3D character look
// (people.js), and gives them a Sierra Leonean name. Characters designed in the studio are used too.
import { SKINS, randomLook } from '../people.js';
import { clamp } from '../util.js';

const MALE = ['Mohamed', 'Ibrahim', 'Abu', 'Alhaji', 'Sorie', 'Foday', 'Sahr', 'Momoh', 'Alusine', 'Samuel', 'John', 'Joseph', 'Abdul', 'Osman', 'Lansana', 'Santigie', 'Unisa', 'Tamba', 'Brima', 'Komba', 'Augustine', 'Emmanuel', 'Musa', 'Saidu', 'Kemoh'];
const FEMALE = ['Fatmata', 'Aminata', 'Mariama', 'Isatu', 'Kadiatu', 'Hawa', 'Adama', 'Zainab', 'Musu', 'Mabinty', 'Christiana', 'Esther', 'Yeabu', 'Haja', 'Memuna', 'Jeneba', 'Salamatu', 'Kumba', 'Agnes', 'Bintu', 'Nancy', 'Ramatu', 'Fanta', 'Massah', 'Theresa'];
const FAMILY = ['Kamara', 'Sesay', 'Bangura', 'Conteh', 'Koroma', 'Turay', 'Kargbo', 'Jalloh', 'Mansaray', 'Kanu', 'Fofanah', 'Sankoh', 'Bah', 'Barrie', 'Kallon', 'Lahai', 'Johnson', 'Cole', 'Williams', 'Macauley', 'Kpaka', 'Massaquoi', 'Samura', 'Tarawally', 'Dumbuya'];

export function sierraLeoneName(fem, rng = Math) {
  const r = () => (rng.next ? rng.next() : rng.random());
  const first = (fem ? FEMALE : MALE)[Math.floor(r() * (fem ? FEMALE : MALE).length)];
  return `${first} ${FAMILY[Math.floor(r() * FAMILY.length)]}`;
}

// studio character names -> a likely job, so their routine fits how they look
const TPL_JOB = [[/market|seller|trader|gara/i, 'market_trader'], [/student|pupil|school/i, 'student'], [/elder|kaftan/i, 'elder'], [/office|clerk/i, 'civil_servant'], [/young man|youth/i, 'okada_rider'], [/hijab/i, 'shopkeeper'], [/police/i, 'police'], [/nurse/i, 'nurse']];
export function jobForTemplate(tpl, OCCUPATIONS) {
  for (const [re, id] of TPL_JOB) if (re.test(tpl?.name || '')) return OCCUPATIONS.find(o => o.id === id) || null;
  return null;
}

const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
const pick = (rng, a) => a[Math.floor((rng.next ? rng.next() : Math.random()) * a.length)];
const BRIGHT = ['#f1c40f', '#ffffff', '#e74c3c', '#2ecc71', '#3498db', '#f39c12', '#ecf0f1', '#9b59b6'];
const PRINT = ['#d35400', '#c0392b', '#1f618d', '#117a65', '#7d3c98', '#b9770e', '#1e8449', '#a93226', '#2e4053', '#f39c12'];
// appearance.js skin tones run dark to light (12 tones); the game's body painter has 8
const SKIN_HEX = [0x3d2817, 0x4a2e1a, 0x5c3a21, 0x6b4526, 0x7a4f2c, 0x885c32, 0x956838, 0xa3743e, 0xb18148, 0xbe8e52, 0xc99a5a, 0xd4a765];
function skinOf(app) { const i = Math.max(0, SKIN_HEX.indexOf(app.skin)); return SKINS[Math.round(i / (SKIN_HEX.length - 1) * (SKINS.length - 1))]; }

export function lookFor(occ, app, rng, tpl = null, vary = true) {
  const fem = app.gender === 'f';
  let L;
  if (tpl) {
    L = randomLook(rng, vary ? { ...tpl, c1: undefined, c2: undefined, hc: undefined } : tpl);
    if (!vary) Object.assign(L, tpl);
  } else {
    L = randomLook(rng, { fem });
    L.fem = fem;
    L.c1 = hex(app.shirt); L.lc = hex(app.trousers); L.c2 = pick(rng, BRIGHT); L.load = null;
    const hs = app.hairStyle?.id || 'short';
    L.hair = { short: 'short', afro: 'afro', braids: fem ? 'braids' : 'short', headwrap: 'short', bald: 'bald', buzz: 'short', cornrows: fem ? 'braids' : 'short' }[hs] || 'short';
    L.head = hs === 'headwrap' ? 'headtie' : 'none';
    dress(occ, fem, L, rng);
  }
  L.skin = skinOf(app);
  L.height = clamp(app.height / 1.75, 0.9, 1.1);
  if (occ?.id === 'child' || occ?.id === 'student' && app.age < 13) { L.kid = true; L.beard = false; L.load = null; }
  if (occ?.id === 'elder' || app.age > 60) { L.old = true; L.grey = Math.random() < 0.7; }
  return L;
}

function dress(occ, fem, L, rng) {
  const d = occ?.dress || 'casual';
  if (d === 'wrapper') { L.top = fem ? pick(rng, ['print', 'print', 'gara']) : 'print'; L.lower = fem ? 'lappa' : 'trousers'; L.lc = fem ? pick(rng, PRINT) : L.lc; if (fem && L.head === 'none') L.head = pick(rng, ['headtie', 'headtie', 'none']); if (fem && occ.work === 'stall' && Math.random() < 0.4) L.load = pick(rng, ['fruit', 'fish', 'bread']); }
  else if (d === 'casual') { L.top = pick(rng, ['tee', 'tee', 'jersey', 'stripe']); L.lower = fem ? pick(rng, ['skirt', 'jeans', 'lappa']) : pick(rng, ['jeans', 'trousers', 'shorts']); }
  else if (d === 'formal') { L.top = fem ? pick(rng, ['shirt', 'gown']) : 'shirt'; L.lower = fem ? pick(rng, ['skirt', 'trousers']) : 'trousers'; L.head = fem && L.head === 'headtie' ? 'headtie' : 'none'; }
  else if (d === 'work') { L.top = pick(rng, ['tee', 'stripe', 'tee']); L.lower = 'trousers'; L.head = fem ? 'headtie' : pick(rng, ['cap', 'none']); }
  else if (d === 'trade') { L.top = pick(rng, ['print', 'gara', 'shirt']); L.lower = fem ? 'lappa' : 'trousers'; }
  else if (d === 'driver') { L.top = pick(rng, ['shirt', 'tee']); L.lower = 'trousers'; L.head = pick(rng, ['cap', 'none']); }
  else if (d === 'rider') { L.top = pick(rng, ['jersey', 'tee']); L.lower = 'jeans'; L.head = 'cap'; }
  else if (d === 'nurse') { L.top = 'shirt'; L.c1 = '#ffffff'; L.c2 = '#d6eaf8'; L.lower = fem ? 'skirt' : 'trousers'; L.lc = '#f4f6f7'; L.head = 'none'; }
  else if (d === 'police') { L.top = 'shirt'; L.c1 = '#1a3a6b'; L.c2 = '#d4ac0d'; L.lower = 'trousers'; L.lc = '#0b2545'; L.head = 'cap'; L.hc = '#0b2545'; }
  else if (d === 'military') { L.top = 'shirt'; L.c1 = '#4a5d23'; L.c2 = '#2d3319'; L.lower = 'trousers'; L.lc = '#3b4a1c'; L.head = 'cap'; L.hc = '#3b4a1c'; }
  else if (d === 'guard') { L.top = 'shirt'; L.c1 = '#2c3e50'; L.lower = 'trousers'; L.lc = '#1a1a1a'; L.head = 'cap'; L.hc = '#1a1a1a'; }
  else if (d === 'religious') { if (occ.id === 'imam') { L.top = 'kaftan'; L.c1 = '#ffffff'; L.c2 = '#f5f5dc'; L.lower = 'trousers'; L.lc = '#ffffff'; L.head = 'kufi'; L.hc = '#ffffff'; L.fem = false; } else { L.top = 'shirt'; L.c1 = '#1a1a1a'; L.c2 = '#ffffff'; L.lower = 'trousers'; L.lc = '#1a1a1a'; L.head = 'none'; } }
  else if (d === 'traditional') { L.top = fem ? 'gara' : pick(rng, ['kaftan', 'gara']); L.lower = fem ? 'lappa' : 'trousers'; L.head = fem ? 'headtie' : 'kufi'; }
  else if (d === 'school') { L.top = 'uniform'; L.lower = fem ? 'skirt' : pick(rng, ['trousers', 'shorts']); L.lc = pick(rng, ['#1f5fa8', '#145a32', '#7b241c']); L.head = 'none'; L.load = null; }
  if (L.top === 'gown' || L.top === 'kaftan') L.lower = 'trousers';
  if (!fem) { L.lip = false; if (L.head === 'headtie' || L.head === 'hijab') L.head = 'none'; }
}
