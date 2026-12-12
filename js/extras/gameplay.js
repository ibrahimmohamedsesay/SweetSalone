// Ties the new features together: shops, restaurants, car centres, phone shops, hotels, the 24-hour time-lapse,
// fighting and the phone. initExtras() runs once after the world exists and returns world.extras.
import * as THREE from 'three';
import { ShopUI } from './shopui.js';
import { Combat } from './combat.js';
import { Phone } from './phone.js';
import { FOOD, DRINKS, STREET_FOOD, BAR_DRINKS, CARS, PHONES, SHOP_GOODS, HOTEL_ROOMS } from './catalog.js';
import { hotelFloorLabel } from './hotel.js';
import { Person } from '../people.js';
import { Vehicle } from '../vehicles.js?v=5';
import { Rng } from '../util.js';
import { OCCUPATIONS } from '../npc/occupations.js';

const pick = a => a[Math.floor(Math.random() * a.length)];
const nle = n => 'NLe ' + n.toLocaleString();

export function initExtras(G, world, deps) {
  const { traffic, owned, P, cam, R } = deps, S = G.S;
  const ui = new ShopUI(G); G.shopUI = ui;
  const X = { ui };
  const notify = (t, k = 'good') => G.ui.notify(t, k);
  X.toast = (t, ms) => notify(t, 'good');
  X.sound = (n, v = .6) => { try { G.sound?.oneShot?.(n, v); } catch (e) { /* no sound */ } };
  X.shake = a => { cam.shake = Math.max(cam.shake || 0, a); };
  X.say = (v, text) => G.ui.say({ get x() { return v.x; }, get z() { return v.z; }, get y() { return (v.y || 0) + .6; }, label: 'Driver', persist: false, bh: 1.9 }, text);
  const W = () => world.wallet, stats = () => world.stats;

  // ================================================== eating, drinking, buying
  const consume = it => {
    const st = stats(); if (it.hunger) st.hunger = Math.max(0, st.hunger - it.hunger);
    if (it.fatigue) st.fatigue = Math.max(0, st.fatigue - it.fatigue);
    if (it.heal) combat.hp = Math.min(100, combat.hp + it.heal);
    if (it.alcohol) S.drinks = (S.drinks || 0) + it.alcohol;
  };
  const foodItems = ids => ids.map(id => ({ id, ...FOOD[id], cat: FOOD[id].cuisine === 'Dessert' ? 'Dessert' : FOOD[id].cuisine === 'Sierra Leonean' ? 'Sierra Leonean' : 'International' }));
  const drinkItems = ids => ids.map(id => ({ id, ...DRINKS[id], cat: 'Drinks' }));
  X.stallMenu = stall => {
    const seller = [...world.crowd.renderables()].find(n => Math.hypot(n.x - stall.x, n.z - stall.z) < 4);
    seller?.say?.(pick(['Welkam! Wetin yu want?', 'Kam buy, mi fren!', 'Fresh food, hot hot!']), 2);
    ui.open({ title: 'Market food', sub: 'A woman at her stall', greeting: 'Hot food, just cooked.', items: [...foodItems(STREET_FOOD), ...drinkItems(['water', 'cola', 'juice', 'gingerbr', 'palmwine'])], label: 'Buy',
      buy: it => { consume(it); seller?.say?.(pick(['Tenki!', 'God bless yu!', 'Kam bak o!']), 1.8); return `You enjoyed ${it.name}.`; } });
  };
  const barMenu = (title, sub) => ui.open({ title, sub, greeting: 'What are you drinking?', items: drinkItems(BAR_DRINKS), label: 'Order', buy: it => { consume(it); return it.alcohol ? `Cheers! ${it.name}.` : `${it.name}. Refreshing.`; } });
  const goodsMenu = (v, npc) => {
    const g = SHOP_GOODS[v.type]; if (!g) return;
    ui.open({ title: v.name, sub: g.title, greeting: npc ? 'The shopkeeper shows you the shelves.' : '', items: g.items.map(i => ({ ...i, desc: i.desc || '' })), label: 'Buy',
      buy: it => {
        if (it.hunger || it.fatigue != null || it.heal) consume(it);
        if (it.stock) { const hs = S.homeStorage || (S.homeStorage = { rice: 0, drinks: 0 }); hs[it.stock] = (hs[it.stock] || 0) + 1; return 'Bought ' + it.name + '. It is in your fridge at home.'; }
        if (it.id.startsWith('c_') || it.id === 'g_torch' || it.id === 'g_radio') { (S.bag || (S.bag = [])).push(it.name); return 'Bought ' + it.name + '. It is in your bag.'; }
        if (it.id === 'g_airtime') { S.airtime = (S.airtime || 0) + 20; return 'Airtime topped up.'; }
        return 'Bought ' + it.name + '.';
      } });
  };
  const phoneMenu = (v) => ui.open({ title: v.name, sub: 'Phones for sale', greeting: S.phone ? `You have the ${PHONES[S.phone]?.name}.` : 'Pick a phone. Smartphones take photos, selfies and video.',
    items: Object.entries(PHONES).map(([id, p]) => ({ id, name: p.name, price: p.price, desc: p.desc + (S.phone === id ? ' (yours)' : ''), icon: p.cam ? '📱' : '☎️', cat: p.cam >= 3 ? 'Flagship' : p.cam ? 'Smartphones' : 'Basic' })), label: 'Buy',
    buy: it => { if (S.phone === it.id) return 'You already have this phone.'; S.phone = it.id; G.dirty = true; return `You bought the ${it.name}. Press P or tap Phone to use it.`; } });
  const carMenu = (v, room) => ui.open({ title: v.name, sub: 'Cars and bikes for sale', greeting: 'Pick one and drive it away.',
    items: v.cars.map(id => ({ id, ...CARS[id], icon: id === 'okada' ? '🏍️' : id === 'keke' ? '🛺' : id.startsWith('sport') ? '🏎️' : '🚗', cat: CARS[id].price >= 30000 ? 'Luxury' : 'Everyday' })), label: 'Buy',
    buy: it => {
      const b = room.b, fx = Math.sin(b.th), fz = Math.cos(b.th), rx = Math.cos(b.th), rz = -Math.sin(b.th);
      const x = b.door.x + fx * 3.6 + rx * 2.4, z = b.door.z + fz * 3.6 + rz * 2.4;
      try { G.spawnOwnedCar(it.type || it.id, x, z, b.th + Math.PI / 2); } catch (e) { return 'The car could not be delivered.'; }
      (S.cars || (S.cars = [])).push(it.name); G.dirty = true; return `${it.name} bought. It is parked outside the door.`;
    } });
  X.hotelBar = () => barMenu('Hotel bar', 'Hotel lobby bar');
  X.hotelDine = () => ui.open({ title: 'Lobby restaurant', sub: 'Order and eat at your table', items: [...foodItems(['jollof', 'cassava', 'friedfish', 'burger', 'pizza', 'caesar', 'club', 'steak', 'lobster', 'cake']), ...drinkItems(['water', 'juice', 'coffee', 'cocktail'])], label: 'Order', buy: it => { consume(it); return `Enjoy your ${it.name}.`; } });
  X.hotelBook = (S2, room, T) => {
    if (S2.booked) { notify(`You already have room ${S2.booked.num} on ${hotelFloorLabel(S2.booked.level).toLowerCase()}.`); return; }
    const fl = T.floors;
    ui.open({ title: 'Reception', sub: T.name, greeting: 'Welcome! Which room would you like?', items: HOTEL_ROOMS.map(r => ({ ...r, icon: '🛏️', desc: r.id === 'std' ? 'Lower floors' : r.id === 'dlx' ? 'Middle floors, sea view' : 'Top floors' })), label: 'Book',
      buy: it => {
        const lvl = it.id === 'std' ? 1 + Math.floor(Math.random() * Math.min(3, fl)) : it.id === 'dlx' ? Math.min(fl, 4 + Math.floor(Math.random() * 4)) : Math.max(1, fl - Math.floor(Math.random() * 2));
        const side = Math.random() < .5 ? -1 : 1, idx = Math.floor(Math.random() * 5), num = lvl * 100 + idx + 1 + (side > 0 ? 5 : 0);
        S2.booked = { id: it.id, level: lvl, side, idx, num }; return `Room ${num} is yours: ${hotelFloorLabel(lvl).toLowerCase()}, ${side > 0 ? 'right' : 'left'} side of the corridor, door ${idx + 1}. Use the lift or the stairs.`;
      } });
  };
  X.hotelSleep = S2 => {
    const b = S2.booked; if (!b) return;
    startLapse(8, 'You sleep soundly…', () => { stats().fatigue = 0; combat.hp = 100; S2.booked = null; notify('You wake up rested and check out.'); });
  };

  // ================================================== time-lapse (jail, sleeping)
  const lapseEl = document.createElement('div'); lapseEl.style.cssText = 'position:fixed;inset:0;z-index:55;display:none;place-items:center;background:rgba(0,0,12,.55);color:#fff;text-align:center;font-family:inherit;pointer-events:auto';
  lapseEl.innerHTML = '<div><div id="xlT" style="font:700 clamp(16px,3vw,26px)/1.3 sans-serif;opacity:.9"></div><div id="xlC" style="font:900 clamp(54px,12vw,120px)/1.05 ui-monospace,Menlo,monospace;text-shadow:0 4px 24px #000"></div><div id="xlD" style="font:700 clamp(14px,2.4vw,22px)/1.3 sans-serif;opacity:.85"></div><div style="width:min(420px,80vw);height:8px;border-radius:5px;background:#fff3;margin:18px auto 0;overflow:hidden"><i id="xlB" style="display:block;height:100%;width:0;background:#e8a33d"></i></div></div>';
  document.body.appendChild(lapseEl);
  const startLapse = (hours, text, done) => {
    if (G.lapse) return; const total = hours; let left = hours; const rate = hours >= 20 ? 1.4 : 1.1;     // game hours per real second
    lapseEl.style.display = 'grid'; lapseEl.querySelector('#xlT').textContent = text;
    G.lapse = {
      step(dt) {
        const adv = Math.min(left, dt * rate); left -= adv; G.hours += adv;
        while (G.hours >= 24) { G.hours -= 24; S.day = (S.day || 0) + 1; G.dirty = true; }
        const h = Math.floor(G.hours), m = Math.floor((G.hours - h) * 60);
        lapseEl.querySelector('#xlC').textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
        lapseEl.querySelector('#xlD').textContent = 'Day ' + ((S.day || 0) + 1) + ' · ' + Math.ceil(left) + ' hour' + (Math.ceil(left) === 1 ? '' : 's') + ' to go';
        lapseEl.querySelector('#xlB').style.width = ((total - left) / total * 100) + '%';
        if (left <= 0.001) { G.lapse = null; lapseEl.style.display = 'none'; G.dirty = true; done?.(); }
      },
    };
  };
  G.startLapse = startLapse;

  // ================================================== combat, phone
  const combat = X.combat = new Combat(G, world, X, deps);
  X.phone = new Phone(G, deps);
  X.bump = (v, o, rel) => combat.bump(v, o, rel);
  X.carjack = v => combat.carjack(v);

  // ================================================== NPC dialog choices
  const I = world.interactions, orig = I._buildChoicesFor.bind(I);
  I._buildChoicesFor = (npc, player) => {
    const ch = orig(npc, player), last = ch.pop(), occ = npc.occupation?.id, r = world.room, v = r?.b?.venue;
    const add = (label, f) => ch.push({ label, onSelect: () => { G.ui.hideDialog(); f(); } });
    if (['market_trader', 'fish_monger', 'street_hawker', 'kiosk_keeper'].includes(occ) && !r) add('Buy food', () => X.stallMenu({ x: npc.x, z: npc.z }));
    if (npc.vrole === 'cars') add('See the cars for sale', () => carMenu(v, r));
    if (npc.vrole === 'phones') add('Look at the phones', () => phoneMenu(v));
    if (npc.vrole === 'goods') add(`Shop here (${v.name})`, () => goodsMenu(v, npc));
    if (npc.vrole === 'waiter') add('Ask for the menu', () => ui.open({ title: v.name, sub: 'Menu', items: [...foodItems(v.menu), ...drinkItems(v.drinks)], label: 'Order', buy: it => { consume(it); return `Enjoy your ${it.name}.`; } }));
    if (npc.vrole === 'reception') add('Book a room', () => X.hotelBook(r.custom, r, r.T));
    if (npc.vrole === 'lobbywaiter') add('Ask for the menu', () => X.hotelDine());
    if (npc.vrole === 'barman' || occ === 'barman' || (r?.b?.kind === 'bar' && ['waitress', 'cook'].includes(occ))) add('Buy a drink', () => barMenu(npc.name + "'s bar", 'Drinks'));
    ch.push(last); return ch;
  };

  // ================================================== staff, spots and dining for each venue
  const addStaff = (room, occId, lx, lz, role, yaw = 0) => {
    const occ = OCCUPATIONS.find(o => o.id === occId);
    const npc = world.crowd.makePerson(room.cx + lx, room.cz + lz, { occupation: occ, tpl: null });
    npc.p = new Person(npc.look, { atlas: 256, cast: false }); npc.p.group.position.set(npc.x, room.oy + .1, npc.z);
    npc.yaw = npc.homeYaw = yaw; npc.p.group.rotation.y = yaw; G.scene.add(npc.p.group); npc.vrole = role; room.people.push(npc);
    if (Array.isArray(Object.getOwnPropertyDescriptor(room, 'obstacles')?.value)) room.obstacles.push({ x0: npc.x - .3, x1: npc.x + .3, z0: npc.z - .3, z1: npc.z + .3 });
    return npc;
  };
  const walker = (npc, dt) => {
    const m = npc.mover; if (!m) return false;
    const dx = m.tx - npc.x, dz = m.tz - npc.z, d = Math.hypot(dx, dz);
    if (d < .25) { npc.mover = null; npc.p.pose('idle', dt, 0); m.cb?.(); return false; }
    const s = 1.9 * dt; npc.x += dx / d * Math.min(s, d); npc.z += dz / d * Math.min(s, d); npc.yaw = Math.atan2(dx, dz);
    npc.p.pose('walk', dt, 1.9); npc.p.group.position.set(npc.x, world.room.oy + .1, npc.z); npc.p.group.rotation.y = npc.yaw; return true;
  };
  X.venueStaff = (room, type, v, Rm) => {
    const b = room.b;
    if (type === 'tower') {
      addStaff(room, 'bank_teller', -5, 2.2, 'reception'); addStaff(room, 'barman', 7.5, -14.3, 'barman'); addStaff(room, 'waitress', 8.2, 0, 'lobbywaiter'); addStaff(room, 'security_guard', 3, 14.5, null, Math.PI);
      for (const p of room.people) p.level = 0; return;
    }
    if (type === 'restaurant') return restaurant(room, v, Rm);
    if (type === 'cars') {
      const sm = addStaff(room, 'shopkeeper', 7.2, -7.3, 'cars'); sm.label = `${sm.name} · Sales manager`;
      const rng = new Rng(7), cars = [];
      for (const pad of Rm.pads) {
        const sp = CARS[pad.id]; const type2 = sp.type;
        try {
          const car = new Vehicle(G.scene, type2, room.cx + pad.x, room.cz + pad.z, 0, rng); car.x = room.cx + pad.x; car.z = room.cz + pad.z; car.y = room.oy + .2; car.heading = (pad.id === 'okada' ? Math.PI / 2 : 0) + (pad.x > 0 ? .5 : -.5);
          car.group.position.set(car.x, car.y, car.z); car.group.rotation.set(0, car.heading, 0); cars.push(car);
        } catch (e) { /* skip */ }
      }
      room.showCars = cars; room.dispose = () => { for (const c of cars) c.dispose(); room.showCars = null; };
      const spots = Rm.pads.map(pad => ({ x: room.cx + pad.x, z: room.cz + pad.z, r: 2.6, label: `Look at the ${CARS[pad.id].name} · ${nle(CARS[pad.id].price)}`, short: 'View', run: () => carMenu(v, room) }));
      spots.push({ x: room.cx + 7.2, z: room.cz - 5.8, r: 2.2, label: 'Talk to sales: see all cars', short: 'Cars', run: () => carMenu(v, room) });
      Object.defineProperty(room, 'spots', { get: () => spots, configurable: true }); return;
    }
    if (type === 'phones') { addStaff(room, 'shopkeeper', 0, -1.9, 'phones'); const spots = [{ x: room.cx, z: room.cz + .4, r: 3, label: 'Browse phones', short: 'Phones', run: () => phoneMenu(v) }]; Object.defineProperty(room, 'spots', { get: () => spots, configurable: true }); return; }
    // grocery, clothes, pharmacy
    addStaff(room, v.type === 'pharmacy' ? 'pharmacist' : 'shopkeeper', 0, -D_(room) / 2 + .9, 'goods');
    const spots = [{ x: room.cx, z: room.cz + 1, r: 3, label: `Browse the shelves (${v.name})`, short: 'Shop', run: () => goodsMenu(v, null) }]; Object.defineProperty(room, 'spots', { get: () => spots, configurable: true });
  };
  const D_ = room => room.D;

  function restaurant(room, v, Rm) {
    const waiter = addStaff(room, 'waitress', 6.5, -4.4, 'waiter'), cook = addStaff(room, 'cook', -3.5, -6.5, null);
    const barman = addStaff(room, 'barman', 6.5, -5.9, 'barman'); void cook; void barman;
    const plates = new THREE.Group(); room.g.add(plates); room.dine = null;
    const sit = (table, side = 0) => { const s = table.seats[side]; room.seated = { x: room.cx + s.x, z: room.cz + s.z, face: s.face }; room.dine = { table, phase: 'seated', order: [], selfie: false, t: 0 }; notify('You sit down. Call the waiter when you are ready.'); };
    const clearPlates = () => { while (plates.children.length) { const c = plates.children.pop(); c.geometry?.dispose(); c.material?.dispose(); } };
    const serve = () => {
      const D = room.dine; if (!D) return; const t = D.table; clearPlates(); const items = D.order;
      items.forEach((it, i) => {
        const dr = !!DRINKS[it.id], ang = i * 1.7, px = t.x + Math.cos(ang) * .36 * (i ? 1 : 0), pz = t.z + Math.sin(ang) * .26 * (i ? 1 : 0);
        const g = new THREE.Group(); g.position.set(px, .78, pz);
        if (dr) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.06, .05, .18, 10), new THREE.MeshStandardMaterial({ color: it.alcohol ? 0xc07a1a : 0x3aa0e0, roughness: .3 })); c.position.y = .09; g.add(c); }
        else { const pl = new THREE.Mesh(new THREE.CylinderGeometry(.2, .18, .03, 16), new THREE.MeshStandardMaterial({ color: 0xffffff })); g.add(pl); const col = [0xc0683a, 0x4a8f3a, 0xd9a441, 0x9a4b2a, 0xeee4c8][i % 5]; const f = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshStandardMaterial({ color: col, roughness: .8 })); f.scale.set(1.2, .55, 1); f.position.y = .08; g.add(f); }
        plates.add(g);
      });
      plates.position.set(0, 0, 0); D.phase = 'served'; notify('Your food has arrived. Smell that!'); X.sound('chime', .5);
    };
    const openMenu = () => {
      const D = room.dine; if (!D) return; D.phase = 'ordering';
      ui.open({ title: v.name, sub: 'Menu · tell the waiter what you want', greeting: 'The waiter brings you the menu.', items: [...foodItems(v.menu), ...drinkItems(v.drinks)], label: 'Order', closeAfter: false,
        buy: it => { D.order.push(it); return `Ordered ${it.name}.`; },
        onClose: () => { if (!room.dine) return; if (!D.order.length) { D.phase = 'seated'; waiter.mover = { tx: 6.5 + room.cx, tz: room.cz - 4.4 }; return; }
          D.phase = 'ordered'; D.t = 5; waiter.mover = { tx: 6.5 + room.cx, tz: room.cz - 4.4 }; waiter.say?.('Coming right up!', 2); notify('The waiter takes your order to the kitchen.'); } });
    };
    const spotsList = () => {
      const D = room.dine, out = [];
      if (!D) { for (const t of Rm.tables) out.push({ x: room.cx + t.x, z: room.cz + t.z, r: 1.9, label: 'Sit at this table', short: 'Sit', run: () => sit(t, room.cx + t.x > P.x ? 0 : 1) }); return out; }
      const here = { x: room.cx + D.table.x, z: room.cz + D.table.z, r: 3.2, short: 'OK' };
      if (D.phase === 'seated') out.push({ ...here, label: 'Call the waiter', short: 'Call', run: () => { D.phase = 'called'; waiter.say?.('Coming!', 1.5); waiter.mover = { tx: room.cx + D.table.x, tz: room.cz + D.table.z + 1.35, cb: openMenu }; } });
      else if (D.phase === 'called' || D.phase === 'ordered') out.push({ ...here, label: D.phase === 'called' ? 'The waiter is coming…' : 'Your food is being cooked…', run: () => {} });
      else if (D.phase === 'served') {
        if (X.phone.phone?.cam >= 1 && !D.selfie) out.push({ ...here, label: 'Take a selfie with your food', short: 'Selfie', run: () => { D.selfie = true; X.phone.startCamera(true); } });
        else out.push({ ...here, label: 'Eat', short: 'Eat', run: () => { D.phase = 'eating'; D.t = 4.5; notify('Mmm… delicious.'); } });
      } else if (D.phase === 'eating') out.push({ ...here, label: 'Eating…', run: () => {} });
      else if (D.phase === 'ate') out.push({ ...here, label: 'Thank the waiter and leave', short: 'Leave', run: () => { room.seated = null; clearPlates(); room.dine = null; waiter.say?.('Tenki, kam bak soon!', 2.5); notify('You paid already. Walk to the door to leave.'); } });
      return out;
    };
    Object.defineProperty(room, 'spots', { get: spotsList, configurable: true });
    room.update = dt => {
      walker(waiter, dt); const D = room.dine; if (!D) return;
      if (D.phase === 'ordered') { D.t -= dt; if (D.t <= 0) { waiter.mover = { tx: room.cx + D.table.x, tz: room.cz + D.table.z + 1.35, cb: serve }; D.phase = 'serving'; } }
      if (D.phase === 'eating') { D.t -= dt; if (D.t <= 0) { for (const it of D.order) if (!DRINKS[it.id]) { stats().hunger = Math.max(0, stats().hunger - (it.hunger || .4)); } else consume({ fatigue: it.fatigue, alcohol: it.alcohol }); D.phase = 'ate'; clearPlates(); notify('You are full and happy.'); } }
    };
    room.clearPlates = clearPlates; room.dispose = () => { clearPlates(); };
  }
  X.stoodUp = () => { const r = world.room; if (r?.dine && r.dine.phase !== 'ate') { r.dine = null; r.clearPlates?.(); } };

  // ================================================== every frame
  X.update = (dt, inp) => { combat.update(dt, inp); };
  return X;
}
