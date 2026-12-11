// Jobs townspeople do in Sierra Leone, with working hours, daily pay (old leones), dress and favourite topics.
export const OCCUPATIONS = [
  { id: 'market_trader', name: 'Market trader', work: 'stall', home: 'informal', hours: [6, 19], pay: [40000, 90000], walk: 0.95, social: 0.9, dress: 'wrapper', topics: ['price', 'fish', 'news', 'friend'] },
  { id: 'fish_monger', name: 'Fish monger', work: 'stall', home: 'coastal', hours: [5, 17], pay: [50000, 120000], walk: 1.0, social: 0.8, dress: 'wrapper', topics: ['fish', 'price', 'rain'] },
  { id: 'street_hawker', name: 'Street hawker', work: 'roam', home: 'informal', hours: [7, 20], pay: [20000, 50000], walk: 1.2, social: 1.0, dress: 'casual', topics: ['price', 'news', 'fish'] },
  { id: 'kiosk_keeper', name: 'Kiosk keeper', work: 'kiosk', home: 'informal', hours: [7, 22], pay: [60000, 100000], walk: 0.85, social: 0.7, dress: 'casual', topics: ['price', 'news', 'praise'] },
  { id: 'tailor', name: 'Tailor', work: 'shop', home: 'mixed', hours: [8, 18], pay: [80000, 200000], walk: 0.9, social: 0.5, dress: 'trade', topics: ['praise', 'price', 'friend'] },
  { id: 'barber', name: 'Barber', work: 'shop', home: 'informal', hours: [8, 21], pay: [60000, 150000], walk: 0.9, social: 0.9, dress: 'trade', topics: ['news', 'friend', 'price'] },
  { id: 'okada_rider', name: 'Okada rider', work: 'roam', home: 'informal', hours: [6, 22], pay: [50000, 120000], walk: 1.1, social: 0.7, dress: 'rider', topics: ['price', 'news', 'friend'] },
  { id: 'keke_driver', name: 'Keke driver', work: 'roam', home: 'informal', hours: [6, 21], pay: [60000, 130000], walk: 0.9, social: 0.6, dress: 'driver', topics: ['price', 'news'] },
  { id: 'taxi_driver', name: 'Taxi driver', work: 'roam', home: 'mixed', hours: [6, 22], pay: [70000, 150000], walk: 0.9, social: 0.8, dress: 'driver', topics: ['price', 'news', 'friend'] },
  { id: 'poda_poda_driver', name: 'Poda-poda driver', work: 'roam', home: 'informal', hours: [5, 22], pay: [80000, 160000], walk: 0.85, social: 0.7, dress: 'driver', topics: ['price', 'news', 'fish'] },
  { id: 'poda_poda_apprentice', name: 'Poda-poda apprentice', work: 'roam', home: 'informal', hours: [5, 22], pay: [20000, 50000], walk: 1.2, social: 1.0, dress: 'casual', topics: ['news', 'friend'] },
  { id: 'teacher', name: 'Teacher', work: 'school', home: 'mixed', hours: [7, 15], pay: [150000, 300000], walk: 1.0, social: 0.6, dress: 'formal', topics: ['news', 'praise', 'friend'] },
  { id: 'headmaster', name: 'Headmaster', work: 'school', home: 'resid', hours: [7, 16], pay: [250000, 500000], walk: 0.9, social: 0.5, dress: 'formal', topics: ['news', 'praise'] },
  { id: 'student', name: 'Student', work: 'school', home: 'mixed', hours: [7, 14], pay: [0, 5000], walk: 1.3, social: 1.0, dress: 'school', topics: ['friend', 'news'] },
  { id: 'nurse', name: 'Nurse', work: 'clinic', home: 'mixed', hours: [7, 19], pay: [200000, 400000], walk: 1.0, social: 0.6, dress: 'nurse', topics: ['news', 'praise'] },
  { id: 'doctor', name: 'Doctor', work: 'clinic', home: 'resid', hours: [7, 19], pay: [400000, 900000], walk: 1.0, social: 0.5, dress: 'nurse', topics: ['news', 'praise'] },
  { id: 'midwife', name: 'Midwife', work: 'clinic', home: 'mixed', hours: [7, 18], pay: [150000, 300000], walk: 1.0, social: 0.7, dress: 'nurse', topics: ['praise', 'news'] },
  { id: 'pharmacist', name: 'Pharmacist', work: 'shop', home: 'mixed', hours: [8, 18], pay: [250000, 500000], walk: 0.9, social: 0.5, dress: 'formal', topics: ['price', 'praise'] },
  { id: 'civil_servant', name: 'Civil servant', work: 'office', home: 'mixed', hours: [8, 17], pay: [300000, 600000], walk: 0.95, social: 0.4, dress: 'formal', topics: ['news', 'price'] },
  { id: 'bank_teller', name: 'Bank teller', work: 'bank', home: 'resid', hours: [8, 17], pay: [300000, 500000], walk: 0.9, social: 0.5, dress: 'formal', topics: ['price', 'news'] },
  { id: 'bank_manager', name: 'Bank manager', work: 'bank', home: 'resid', hours: [8, 18], pay: [800000, 2000000], walk: 0.9, social: 0.5, dress: 'formal', topics: ['price', 'news', 'praise'] },
  { id: 'lawyer', name: 'Lawyer', work: 'office', home: 'resid', hours: [9, 18], pay: [600000, 2000000], walk: 0.9, social: 0.4, dress: 'formal', topics: ['news', 'price'] },
  { id: 'accountant', name: 'Accountant', work: 'office', home: 'resid', hours: [8, 18], pay: [400000, 900000], walk: 0.9, social: 0.4, dress: 'formal', topics: ['price', 'news'] },
  { id: 'ngo_worker', name: 'NGO worker', work: 'office', home: 'resid', hours: [8, 18], pay: [800000, 3000000], walk: 0.95, social: 0.5, dress: 'formal', topics: ['news', 'praise'] },
  { id: 'shopkeeper', name: 'Shopkeeper', work: 'shop', home: 'mixed', hours: [8, 20], pay: [80000, 250000], walk: 0.9, social: 0.7, dress: 'casual', topics: ['price', 'news', 'friend'] },
  { id: 'mason', name: 'Mason', work: 'roam', home: 'informal', hours: [7, 17], pay: [80000, 180000], walk: 1.0, social: 0.5, dress: 'work', topics: ['price', 'news'] },
  { id: 'carpenter', name: 'Carpenter', work: 'shop', home: 'informal', hours: [8, 18], pay: [80000, 180000], walk: 0.95, social: 0.4, dress: 'work', topics: ['price', 'praise'] },
  { id: 'mechanic', name: 'Mechanic', work: 'shop', home: 'informal', hours: [8, 19], pay: [100000, 250000], walk: 0.95, social: 0.6, dress: 'work', topics: ['price', 'news', 'friend'] },
  { id: 'welder', name: 'Welder', work: 'shop', home: 'informal', hours: [8, 18], pay: [90000, 200000], walk: 0.95, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'electrician', name: 'Electrician', work: 'roam', home: 'mixed', hours: [8, 18], pay: [120000, 300000], walk: 1.0, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'plumber', name: 'Plumber', work: 'roam', home: 'mixed', hours: [8, 18], pay: [100000, 250000], walk: 1.0, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'painter', name: 'Painter', work: 'roam', home: 'informal', hours: [8, 17], pay: [70000, 150000], walk: 0.9, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'porter', name: 'Porter', work: 'roam', home: 'informal', hours: [6, 20], pay: [30000, 60000], walk: 1.1, social: 0.5, dress: 'work', topics: ['price', 'news'] },
  { id: 'police', name: 'Police officer', work: 'police', home: 'mixed', hours: [7, 20], pay: [350000, 700000], walk: 0.95, social: 0.4, dress: 'police', topics: ['news'] },
  { id: 'soldier', name: 'Soldier', work: 'base', home: 'mixed', hours: [7, 19], pay: [400000, 800000], walk: 0.95, social: 0.3, dress: 'military', topics: ['news'] },
  { id: 'security_guard', name: 'Security guard', work: 'roam', home: 'informal', hours: [6, 22], pay: [150000, 300000], walk: 0.9, social: 0.3, dress: 'guard', topics: ['news'] },
  { id: 'cook', name: 'Cook', work: 'shop', home: 'informal', hours: [6, 21], pay: [60000, 150000], walk: 0.9, social: 0.6, dress: 'trade', topics: ['fish', 'price', 'praise'] },
  { id: 'waitress', name: 'Waitress', work: 'shop', home: 'mixed', hours: [10, 23], pay: [50000, 120000], walk: 1.0, social: 0.8, dress: 'trade', topics: ['praise', 'news', 'friend'] },
  { id: 'barman', name: 'Barman', work: 'bar', home: 'mixed', hours: [17, 2], pay: [60000, 150000], walk: 0.9, social: 0.8, dress: 'trade', topics: ['news', 'friend', 'praise'] },
  { id: 'imam', name: 'Imam', work: 'mosque', home: 'resid', hours: [5, 21], pay: [100000, 250000], walk: 0.85, social: 0.6, dress: 'religious', topics: ['praise', 'news'] },
  { id: 'pastor', name: 'Pastor', work: 'church', home: 'resid', hours: [7, 20], pay: [100000, 300000], walk: 0.85, social: 0.6, dress: 'religious', topics: ['praise', 'news'] },
  { id: 'drummer', name: 'Drummer', work: 'roam', home: 'informal', hours: [16, 23], pay: [40000, 100000], walk: 1.0, social: 0.9, dress: 'casual', topics: ['praise', 'friend'] },
  { id: 'traditional_healer', name: 'Traditional healer', work: 'shop', home: 'village', hours: [8, 18], pay: [80000, 200000], walk: 0.9, social: 0.7, dress: 'trade', topics: ['praise', 'news'] },
  { id: 'farmer', name: 'Farmer', work: 'farm', home: 'village', hours: [6, 18], pay: [40000, 90000], walk: 0.95, social: 0.4, dress: 'work', topics: ['rain', 'price', 'news'] },
  { id: 'fisherman', name: 'Fisherman', work: 'beach', home: 'coastal', hours: [4, 15], pay: [60000, 150000], walk: 0.95, social: 0.6, dress: 'work', topics: ['fish', 'rain', 'news'] },
  { id: 'miner', name: 'Miner', work: 'mine', home: 'village', hours: [6, 17], pay: [70000, 150000], walk: 0.9, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'charcoal_burner', name: 'Charcoal burner', work: 'roam', home: 'village', hours: [6, 17], pay: [30000, 70000], walk: 0.9, social: 0.4, dress: 'work', topics: ['price', 'news'] },
  { id: 'journalist', name: 'Journalist', work: 'office', home: 'mixed', hours: [9, 19], pay: [300000, 600000], walk: 1.05, social: 0.7, dress: 'formal', topics: ['news', 'praise'] },
  { id: 'radio_host', name: 'Radio host', work: 'office', home: 'mixed', hours: [10, 18], pay: [300000, 700000], walk: 1.0, social: 0.8, dress: 'formal', topics: ['news', 'praise', 'friend'] },
  { id: 'musician', name: 'Musician', work: 'roam', home: 'mixed', hours: [16, 2], pay: [40000, 200000], walk: 1.0, social: 1.0, dress: 'casual', topics: ['friend', 'praise', 'news'] },
  { id: 'artist', name: 'Artist', work: 'shop', home: 'mixed', hours: [10, 18], pay: [60000, 150000], walk: 0.95, social: 0.6, dress: 'casual', topics: ['praise', 'friend'] },
  { id: 'elder', name: 'Elder', work: 'roam', home: 'resid', hours: [7, 18], pay: [0, 0], walk: 0.7, social: 0.7, dress: 'traditional', topics: ['news', 'praise'] },
  { id: 'child', name: 'Child', work: 'school', home: 'mixed', hours: [7, 15], pay: [0, 0], walk: 1.2, social: 1.0, dress: 'school', topics: ['friend'] },
  { id: 'beggar', name: 'Beggar', work: 'roam', home: 'informal', hours: [7, 20], pay: [10000, 40000], walk: 0.8, social: 0.8, dress: 'casual', topics: ['price', 'praise'] },
  { id: 'unemployed', name: 'Unemployed', work: 'roam', home: 'informal', hours: [8, 20], pay: [0, 0], walk: 1.0, social: 0.6, dress: 'casual', topics: ['news', 'price'] },
];

const WEIGHTS = {
  market_trader: 4, street_hawker: 4, okada_rider: 6, taxi_driver: 2,
  poda_poda_driver: 3, poda_poda_apprentice: 2, child: 5, student: 3, farmer: 3,
  mechanic: 2, tailor: 2, unemployed: 3, beggar: 2, teacher: 2, nurse: 2, police: 1,
  fisherman: 2, mason: 2, shopkeeper: 3, security_guard: 2, cook: 2, keke_driver: 2,
  civil_servant: 1, doctor: 1, bank_teller: 1, journalist: 1, musician: 1,
};

export function pickOccupation(zoneType, rng) {
  const pool = OCCUPATIONS.filter(o => {
    if (zoneType === 'cbd') return ['office', 'bank', 'shop'].includes(o.work) || Math.random() < 0.3;
    if (zoneType === 'resid') return ['school', 'roam', 'shop'].includes(o.work) || Math.random() < 0.5;
    if (zoneType === 'village') return ['farm', 'village', 'roam', 'beach'].includes(o.work);
    if (zoneType === 'informal') return !['office', 'bank'].includes(o.work);
    if (zoneType === 'coastal') return ['beach', 'stall', 'roam'].includes(o.work);
    return true;
  });
  let total = 0;
  for (const o of pool) total += WEIGHTS[o.id] || 1;
  let r = Math.random() * total;
  for (const o of pool) { r -= WEIGHTS[o.id] || 1; if (r <= 0) return o; }
  return pool[0];
}

export function wageFor(occ, rng) {
  const [lo, hi] = occ.pay;
  return Math.floor(lo + Math.random() * (hi - lo));
}
