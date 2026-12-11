// HUD, radar, map, jobs board, character studio, settings and input (keyboard, touch stick, buttons, camera drag).
import * as THREE from 'three';
import { WORLD, G as GRID, HOODS, TOWNS, LANDMARKS, RIVERS, SL_RINGS, province, nearestHood, project } from './geo.js';
import { roads, nearestRoad } from './roads.js?v=3';
import { solids } from './buildings.js?v=3';
import { Person, SKINS, DEF_TPL } from './people.js';
import { clamp, lerp, esc, store } from './util.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let G = null;
export const input = { x: 0, y: 0, run: false, brake: false, jump: false };
const keys = {};
let stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, btnRun = false, btnBrake = false;
const dpad = { up: false, down: false, left: false, right: false };
const DEFAULT_KEY_MAP = {
  forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD',
  run: 'ShiftLeft', brake: 'Space', act: 'KeyE', ride: 'KeyF', horn: 'KeyH',
  radio: 'KeyR', map: 'KeyM', jobs: 'KeyJ', studio: 'KeyC', escape: 'Escape',
};
let keyMap = { ...DEFAULT_KEY_MAP };
const keyFor = action => keyMap[action] || DEFAULT_KEY_MAP[action];
const keyDown = action => !!keys[keyFor(action)];
const DEFAULT_TOUCH_LAYOUT = {
  stick: { x: 38, y: 68, w: 32, h: 32 },
  dpad: { x: 4, y: 68 },
  bAct: { x: 84, y: 74 }, bRun: { x: 72, y: 76 }, bBrake: { x: 86, y: 58 }, bHorn: { x: 72, y: 62 },
  bAuto: { x: 84, y: 43 }, bMap: { x: 72, y: 43 }, bRides: { x: 78, y: 52 }, bRadio: { x: 89, y: 52 },
};
function applyTouchLayout(layout = DEFAULT_TOUCH_LAYOUT) {
  const set = (id, p) => { const el = $('#' + id); if (!el) return; el.style.left = p.x + '%'; el.style.top = p.y + '%'; el.style.right = 'auto'; el.style.bottom = 'auto'; };
  for (const id of ['bAct', 'bRun', 'bBrake', 'bHorn', 'bAuto', 'bMap', 'bRides', 'bRadio']) set(id, layout[id] || DEFAULT_TOUCH_LAYOUT[id]);
  const s = layout.stick || DEFAULT_TOUCH_LAYOUT.stick, sz = $('#stickZone');
  if (sz) { sz.style.left = s.x + '%'; sz.style.top = s.y + '%'; sz.style.bottom = 'auto'; sz.style.right = 'auto'; sz.style.width = s.w + '%'; sz.style.height = s.h + '%'; }
  const d = layout.dpad || DEFAULT_TOUCH_LAYOUT.dpad, dp = $('#dpad');
  if (dp) { dp.style.left = d.x + '%'; dp.style.top = d.y + '%'; dp.style.right = 'auto'; dp.style.bottom = 'auto'; }
}

export function initUI(game) {
  G = game;
  if (G.touch) document.body.classList.add('touch');
  keyMap = { ...DEFAULT_KEY_MAP, ...(G.S.keyMap || {}) };
  applyTouchLayout(G.S.controlLayout || DEFAULT_TOUCH_LAYOUT);
  const saved = store.get('settings', null);
  $('#loadGame').disabled = !saved;
  $('#loadGame').addEventListener('click', () => G.startMode('load'));
  $('#storyMode').addEventListener('click', () => G.startMode('story'));
  $('#liveMode').addEventListener('click', () => G.startMode('live'));
  $('#register').addEventListener('click', () => { closeAll(); $('#registerOv').classList.add('on'); });
  $('#startupSettings').addEventListener('click', () => openOv('setOv'));
  $('#customizeControls').addEventListener('click', () => openOv('controlOv'));
  $('#cancelAuto').addEventListener('click', () => G.cancelAutopilot());
  const command = $('#dlgCommand'), sendCommand = () => {
    const text = command.value.trim(); if (!text) return;
    G.command(text); command.value = '';
  };
  $('#dlgCommandSend').addEventListener('click', sendCommand);
  $('#dlgCommandStop').addEventListener('click', () => {
    G.cancelAutopilot();
    hideDialog();
  });
  command.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendCommand(); } });
  initRegistration();
  // keyboard
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    keys[e.code] = true; if (!G.playing) return;
    if (isDialogOpen() && /^Digit[1-9]$/.test(e.code)) { dlgPick(+e.code.slice(5) - 1); return; }
    if (e.code === keyFor('act')) G.act();
    if (e.code === keyFor('ride')) G.ride();
    if (e.code === keyFor('horn')) G.horn();
    if (e.code === keyFor('radio')) G.toggleRadio();
    if (e.code === keyFor('map')) openOv('mapOv'); if (e.code === keyFor('jobs')) openOv('jobsOv'); if (e.code === keyFor('studio')) openOv('studioOv');
    if (e.code === keyFor('escape')) { if (isDialogOpen()) hideDialog(); else if (anyOpen()) closeAll(); else if (G.autopilot?.active) G.cancelAutopilot(); else G.leaveRoom(); }
    if ([keyFor('brake'), keyFor('forward'), keyFor('backward'), keyFor('left'), keyFor('right')].includes(e.code) && !anyOpen()) e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  // touch stick
  const sz = $('#stickZone'), sb = $('#stickBase'), sk = $('#stickKnob');
  sz.addEventListener('pointerdown', e => { if (stick.id !== null) return; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; sb.style.display = 'block'; sb.style.left = e.clientX + 'px'; sb.style.top = e.clientY + 'px'; sz.setPointerCapture(e.pointerId); e.preventDefault(); G.sound.start(); });
  sz.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy), m = 52; if (l > m) { dx *= m / l; dy *= m / l; } stick.x = dx / m; stick.y = -dy / m; sk.style.transform = `translate(${dx}px,${dy}px)`; });
  const end = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; sb.style.display = 'none'; sk.style.transform = ''; };
  sz.addEventListener('pointerup', end); sz.addEventListener('pointercancel', end);
  const hold = (el, f) => { el.addEventListener('pointerdown', e => { f(true); el.setPointerCapture(e.pointerId); e.preventDefault(); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => f(false)); };
  hold($('#bRun'), v => btnRun = v); hold($('#bBrake'), v => btnBrake = v);
  hold($('#dUp'), v => dpad.up = v); hold($('#dDown'), v => dpad.down = v); hold($('#dLeft'), v => dpad.left = v); hold($('#dRight'), v => dpad.right = v);
  $('#bAct').addEventListener('pointerdown', e => { e.preventDefault(); G.act(); }); $('#bHorn').addEventListener('pointerdown', e => { e.preventDefault(); G.horn(); });
  $('#bAuto').addEventListener('pointerdown', e => { e.preventDefault(); if (G.autopilot?.active) G.cancelAutopilot(); else showDialog({ name: 'Autopilot', occupation: { name: 'Command' } }, 'Tell me where to go.', []); });
  $('#menuAuto').addEventListener('click', () => {
    if (G.autopilot?.active) G.cancelAutopilot();
    else showDialog({ name: 'Autopilot', occupation: { name: 'Command' } }, 'Tell me where to go.', []);
  });
  $('#bMap').addEventListener('pointerdown', e => { e.preventDefault(); openOv('mapOv'); });
  $('#bRides').addEventListener('pointerdown', e => { e.preventDefault(); openOv('transportOv'); });
  $('#bRadio').addEventListener('pointerdown', e => { e.preventDefault(); G.toggleRadio(); });
  $('#voiceBtn').addEventListener('click', () => { G.multiplayer?.toggleVoice(); $('#voiceBtn').classList.toggle('on', G.multiplayer?.voiceEnabled); });
  // camera drag + zoom
  const cv = G.canvas; let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); G.sound.start(); });
  cv.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; G.cam.dragged(dx, dy); });
  const dEnd = e => { if (drag && drag.id === e.pointerId) drag = null; }; cv.addEventListener('pointerup', dEnd); cv.addEventListener('pointercancel', dEnd);
  cv.addEventListener('wheel', e => { G.cam.zoom = clamp(G.cam.zoom * (e.deltaY > 0 ? 1.1 : .9), .45, 2.8); e.preventDefault(); }, { passive: false });
  // overlays
  $$('[data-open]').forEach(b => b.addEventListener('click', () => openOv(b.dataset.open)));
  $$('[data-close]').forEach(b => b.addEventListener('click', closeAll));
  $$('.ov').forEach(o => o.addEventListener('pointerdown', e => { if (e.target === o) closeAll(); }));
  $$('#mapZoom button').forEach(b => b.addEventListener('click', () => { mapView = b.dataset.v; mapScale = 1; $$('#mapZoom button').forEach(x => x.classList.toggle('on', x === b)); selPlace = null; renderMap(); }));
  $('#mapZoomIn')?.addEventListener('click', () => { mapScale = clamp(mapScale * 1.35, 1, 4); renderMap(); });
  $('#mapZoomOut')?.addEventListener('click', () => { mapScale = clamp(mapScale / 1.35, 1, 4); renderMap(); });
  $('#mapWrap')?.addEventListener('wheel', e => {
    e.preventDefault();
    mapScale = clamp(mapScale * (e.deltaY > 0 ? .9 : 1.1), 1, 4);
    renderMap();
  }, { passive: false });
  for (let i = 0; i < 5; i++) { const el = document.createElement('div'); el.className = 'bub'; $('#bubs').appendChild(el); bubs.push({ el, n: null, t: 0 }); }
}

function initRegistration() {
  const video = $('#regVideo'), canvas = $('#regCanvas'), photo = $('#regPhoto'), status = $('#regStatus');
  let stream = null, photoFace = '', skin = '#5a3622', cloth = '#f7f7f7';
  const stop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  const rgb = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const average = (data, x0, y0, x1, y1) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1; x += 4) {
      const k = (y * canvas.width + x) * 4, rr = data[k], gg = data[k + 1], bb = data[k + 2];
      if (rr + gg + bb > 45) { r += rr; g += gg; b += bb; n++; }
    }
    return n ? rgb(r / n, g / n, b / n) : '#5a3622';
  };
  $('#regCamera').onclick = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'Camera is not available in this browser. You can still use the character studio.'; return; }
    try {
      stop(); stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      video.srcObject = stream; await video.play();
      $('#regCapture').disabled = false; status.textContent = 'Camera ready. Keep your face in the centre and take the photo.';
    } catch (err) {
      status.textContent = 'Camera permission was not granted. You can use the character studio instead.';
    }
  };
  $('#regCapture').onclick = () => {
    const ctx = canvas.getContext('2d'); ctx.save(); ctx.scale(-1, 1); ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height); ctx.restore();
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    skin = average(data, 220, 120, 420, 330); cloth = average(data, 180, 340, 460, 460);
    const face = document.createElement('canvas'); face.width = face.height = 256; const fc = face.getContext('2d');
    fc.drawImage(canvas, 180, 80, 280, 280, 0, 0, 256, 256);
    photoFace = face.toDataURL('image/jpeg', .78); photo.src = photoFace;
    video.style.display = 'none'; photo.style.display = 'block';
    $('#regCapture').disabled = true; $('#regRetake').disabled = false; $('#regSave').disabled = false;
    status.textContent = 'Photo captured. Your skin and clothing colours have been mapped to your avatar.';
  };
  $('#regRetake').onclick = () => {
    photo.style.display = 'none'; video.style.display = 'block'; photoFace = ''; $('#regCapture').disabled = false;
    $('#regRetake').disabled = true; $('#regSave').disabled = true;
  };
  $('#regSave').onclick = () => {
    if (!photoFace) return;
    G.you.name = $('#regName').value.trim() || 'You'; G.you.photoFace = photoFace; G.you.photoNPC = true;
    G.you.skin = skin; G.you.c1 = cloth; G.you.c2 = '#f1c40f'; G.you.top = 'vest'; G.you.hair = 'dreads';
    G.rebuildPlayer(); G.save(); stop(); closeAll();
    toast('Photo avatar created and saved.', 2600);
  };
  $('#registerOv').querySelector('[data-close]').addEventListener('click', stop);
}
export function readInput() {
  let x = (keyDown('right') || dpad.right ? 1 : 0) - (keyDown('left') || dpad.left ? 1 : 0), y = (keyDown('forward') || dpad.up ? 1 : 0) - (keyDown('backward') || dpad.down ? 1 : 0);
  if (stick.id !== null) { x += stick.x; y += stick.y; }
  input.x = clamp(x, -1, 1); input.y = clamp(y, -1, 1); input.run = !!(keyDown('run') || keys.ShiftRight || btnRun); input.brake = !!(keyDown('brake') || btnBrake); input.jump = !!keyDown('brake');
  return input;
}

// ---------- overlays ----------
export const anyOpen = () => !!document.querySelector('.ov.on');
export function closeAll() { $$('.ov').forEach(o => o.classList.remove('on')); studio.open = false; if (studio.youChanged) { studio.youChanged = false; G.rebuildPlayer(); } }
export function openOv(id) { if (!G.playing && id !== 'setOv') return; closeAll(); $('#' + id).classList.add('on'); if (id === 'mapOv') renderMap(); if (id === 'jobsOv') renderJobs(); if (id === 'studioOv') { studio.open = true; renderStudio(); } if (id === 'setOv') renderSettings(); if (id === 'propertyOv') renderProperty(); if (id === 'wealthOv') renderWealth(); if (id === 'transportOv') renderTransport(); if (id === 'controlOv') renderControls(); }
let tt = null; export function toast(t, ms = 2400, kind = 'default') { const el = $('#toast'); el.dataset.kind = kind; el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), ms); }

let selectedProperty = null;
function renderProperty() {
  const p = G.property; if (!p) return;
  const owned = p.lots.filter(l => l.owned);
  if (!selectedProperty || !owned.some(l => l.id === selectedProperty && !l.structure)) selectedProperty = owned.find(l => !l.structure)?.id || null;
  $('#propertySummary').textContent = `You own ${owned.length} plot${owned.length === 1 ? '' : 's'} · assets worth NLe ${p.totalValue().toLocaleString()}.`;
  $('#propertyList').innerHTML = p.lots.map(l => `<div class="job"><div><h3>${esc(l.id.replace('plot-', 'Plot '))}</h3><p class="muted">${l.owned ? (l.structure ? `${p.STRUCTURES.find(s => s.id === l.structure)?.name || l.structure} built` : 'Vacant plot') : `Land cost: NLe ${l.landCost.toLocaleString()}`}</p></div><div class="pay">${l.owned ? 'Owned' : 'Available'}</div>${l.owned ? `<button class="btn ${!l.structure && selectedProperty === l.id ? 'go' : ''}" data-select="${l.id}" ${l.structure ? 'disabled' : ''}>${l.structure ? 'Built' : selectedProperty === l.id ? 'Selected' : 'Select plot'}</button>` : `<button class="btn go" data-buy="${l.id}">Purchase</button>`}</div>`).join('');
  $('#buildList').innerHTML = p.STRUCTURES.map(s => `<div class="job"><div><h3>${esc(s.name)}</h3><p class="muted">${esc(s.desc)}</p></div><div class="pay">NLe ${s.cost.toLocaleString()}</div><button class="btn go" data-build="${s.id}" ${!selectedProperty ? 'disabled' : ''}>Build here</button></div>`).join('');
  $$('[data-buy]').forEach(b => b.onclick = () => { if (p.purchase(b.dataset.buy)) renderProperty(); });
  $$('[data-select]').forEach(b => b.onclick = () => { selectedProperty = b.dataset.select; renderProperty(); });
  $$('[data-build]').forEach(b => b.onclick = () => { if (selectedProperty && p.build(selectedProperty, b.dataset.build)) renderProperty(); });
}

function renderWealth() {
  const r = G.wealthRanking(); if (!r) return;
  const p = r.player;
  $('#wealthPlayer').innerHTML = `<div><h3>Your wealth</h3><p class="muted">Rank #${r.rank} · ${p.name}</p></div><div class="pay">NLe ${Math.round(p.wealth).toLocaleString()}</div>`;
  $('#wealthList').innerHTML = r.entries.map((e, i) => `<div class="job"><div><h3>#${i + 1} ${esc(e.name)}</h3><p class="muted">${esc(e.occupation)}${e.change ? ` · ${e.change >= 0 ? '+' : ''}${e.change.toFixed(2)} NLe this update` : ''}</p></div><div class="pay">NLe ${Math.round(e.wealth).toLocaleString()}</div></div>`).join('');
}

// ---------- talking to people ----------
let dlg = { open: false, choices: [], npc: null, timer: null };
export function isDialogOpen() { return dlg.open; }
export function showDialog(npc, text, choices = []) {
  const el = $('#dlg'); dlg.open = true; dlg.npc = npc; dlg.choices = choices;
  el.querySelector('.who b').textContent = npc.name || 'Townsperson'; el.querySelector('.who span').textContent = npc.occupation?.name || '';
  const p = el.querySelector('p'); clearInterval(dlg.timer); let i = 0; p.textContent = '';
  dlg.timer = setInterval(() => { i += 2; p.textContent = text.slice(0, i); if (i >= text.length) clearInterval(dlg.timer); }, 28);
  el.querySelector('.ch').innerHTML = choices.map((c, k) => `<button class="btn" data-k="${k}"><kbd>${k + 1}</kbd>${esc(c.label)}</button>`).join('');
  el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => dlgPick(+b.dataset.k)));
  el.classList.add('on');
}
export function hideDialog() { dlg.open = false; clearInterval(dlg.timer); $('#dlg').classList.remove('on'); if (window.speechSynthesis) speechSynthesis.cancel(); }
function dlgPick(k) { const c = dlg.choices[k]; if (c) c.onSelect(); }
export function notify(msg, kind = 'default') { toast(msg, Math.min(6000, 1800 + msg.length * 45), kind); }

// ---------- speech bubbles ----------
const bubs = []; const _v = new THREE.Vector3();
export function say(n, text) { let b = bubs.find(b => b.n === n) || bubs.find(b => !b.n) || bubs.reduce((a, b) => a.t < b.t ? a : b); b.n = n; b.t = 3.4; b.el.innerHTML = `<i>${esc(n.label || n.tpl?.name || 'Townsperson')}</i>`; }
function updBubs(dt) {
  for (const b of bubs) {
    if (!b.n) { b.el.style.display = 'none'; continue; } b.t -= dt;
    if (b.t <= 0 || b.n.dead || (!b.n.persist && !b.n.p)) { b.n = null; b.el.style.display = 'none'; continue; }
    _v.set(b.n.x, (b.n.p ? b.n.p.group.position.y : b.n.y || 0) + (b.n.bh ?? 2.15 * (b.n.look?.height || b.n.p?.look.height || 1)), b.n.z); const d = _v.distanceTo(G.r.camera.position); _v.project(G.r.camera);
    if (_v.z > 1 || d > 45) { b.el.style.display = 'none'; continue; }
    b.el.style.display = 'block'; const half = Math.min(b.el.offsetWidth / 2 + 8, innerWidth / 2); b.el.style.left = clamp((_v.x * .5 + .5) * innerWidth, half, innerWidth - half) + 'px'; b.el.style.top = (-_v.y * .5 + .5) * innerHeight + 'px';
  }
}

// ---------- overview map image ----------
let mapImg = null, ftImg = null; const FT = { x0: 0, z0: 0, size: 0 };
const W2M = (x, z, S, box) => [(x - box.x0) / box.size * S, (z - box.z0) / box.size * S];
function drawBase(ctx, S, box, detail) {
  const N = detail ? 320 : 256, img = ctx.createImageData(N, N), d = img.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = box.x0 + (i + .5) / N * box.size, z = box.z0 + (j + .5) / N * box.size, k = (j * N + i) * 4;
    const gi = Math.floor((x - WORLD.x0) / WORLD.cell), gj = Math.floor((z - WORLD.z0) / WORLD.cell);
    let r = 28, g = 90, b = 133;
    if (gi >= 0 && gj >= 0 && gi < WORLD.W && gj < WORLD.H) {
      const kk = gj * WORLD.W + gi, h = GRID.H[kk], sea = GRID.SEA[kk];
      if (sea < 0 && h > .2) { const t = clamp(h / 220, 0, 1); r = lerp(104, 150, t); g = lerp(150, 138, t); b = lerp(78, 104, t); if (GRID.URB[kk] > 60) { r = lerp(r, 196, .4); g = lerp(g, 170, .4); b = lerp(b, 140, .4); } if (!GRID.SLM[kk]) { r = r * .7 + 50; g = g * .7 + 50; b = b * .7 + 50; } }
      else if (sea < 0) { r = 52; g = 120; b = 170; }
    }
    d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
  }
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = N; tmp.getContext('2d').putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, 0, S, S);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#3d9ad6'; ctx.setLineDash([]); ctx.lineWidth = detail ? 4 : 3; for (const rv of RIVERS) { ctx.beginPath(); rv.pts.forEach((p, i) => { const [x, z] = W2M(p[0], p[1], S, box); i ? ctx.lineTo(x, z) : ctx.moveTo(x, z); }); ctx.stroke(); }
  const order = detail ? [['lane', '#c98e66', 1.2], ['dirt', '#c98e66', 1.4], ['quiet', '#e8e2d6', 1.6], ['street', '#f2ede2', 2], ['mountain', '#f6e3a1', 2.6], ['hw', '#3b2f22', 5.5], ['hw', '#ffd96a', 3.2], ['main', '#3b2f22', 5], ['main', '#ffe9a6', 3], ['beach', '#ffe9a6', 3], ['runway', '#ddd', 6]] : [['dirt', '#c98e66', 1.4], ['street', '#efe9dc', 1], ['main', '#ffe9a6', 2], ['hw', '#3b2f22', 5], ['hw', '#ffd96a', 3], ['runway', '#ddd', 4]];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [kind, col, w] of order) { ctx.strokeStyle = col; ctx.lineWidth = w; for (const r of roads) { if (r.kind !== kind || (!detail && r.zone && r.kind !== 'street')) continue; ctx.beginPath(); for (let i = 0; i < r.n; i += detail ? 1 : 2) { const [x, z] = W2M(r.x[i], r.z[i], S, box); i ? ctx.lineTo(x, z) : ctx.moveTo(x, z); } ctx.stroke(); } }
}
function ensureMaps() {
  if (mapImg) return;
  const size = Math.max(WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0), box = { x0: WORLD.x0, z0: WORLD.z0, size };
  mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 1024; drawBase(mapImg.getContext('2d'), 1024, box, false); mapImg.box = box;
  const fh = HOODS.filter(h => h.zone !== 'village' && h.zone !== 'town'); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const h of fh) { x0 = Math.min(x0, h.x - h.r); x1 = Math.max(x1, h.x + h.r); z0 = Math.min(z0, h.z - h.r); z1 = Math.max(z1, h.z + h.r); }
  const s = Math.max(x1 - x0, z1 - z0) + 300; FT.x0 = (x0 + x1) / 2 - s / 2; FT.z0 = (z0 + z1) / 2 - s / 2; FT.size = s;
  ftImg = document.createElement('canvas'); ftImg.width = ftImg.height = 1024; drawBase(ftImg.getContext('2d'), 1024, FT, true); ftImg.box = { ...FT };
}

// ---------- radar ----------
let radarRoads = null;
export function drawRadar() {
  ensureMaps();
  if (!radarRoads) radarRoads = roads.map(r => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.n; i++) { x0 = Math.min(x0, r.x[i]); x1 = Math.max(x1, r.x[i]); z0 = Math.min(z0, r.z[i]); z1 = Math.max(z1, r.z[i]); } return { r, x0, x1, z0, z1 }; });
  const cv = $('#radar'), c = cv.getContext('2d'), W = cv.width, H = cv.height, P = G.P, range = G.P.vehicle ? 390 : 210, sc = H / 2 / range * 1.15;
  c.save(); c.fillStyle = '#1c5a85'; c.fillRect(0, 0, W, H);
  c.translate(W / 2, H * .6); const rot = G.cam.yaw + Math.PI; c.rotate(rot);
  const box = mapImg.box, k = 1024 / box.size; c.save(); c.scale(sc / k, sc / k); c.drawImage(mapImg, -(P.x - box.x0) * k, -(P.z - box.z0) * k); c.restore();
  c.fillStyle = 'rgba(30,30,30,.35)';
  for (const o of solids.near(P.x, P.z, range * .8)) { c.save(); c.translate((o.x - P.x) * sc, (o.z - P.z) * sc); c.rotate(-Math.atan2(o.s, o.c)); c.fillRect(-o.hw * sc, -o.hd * sc, o.hw * 2 * sc, o.hd * 2 * sc); c.restore(); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const pass of [0, 1]) for (const rb of radarRoads) {
    if (rb.x1 < P.x - range || rb.x0 > P.x + range || rb.z1 < P.z - range || rb.z0 > P.z + range) continue; const r = rb.r;
    const big = r.kind === 'hw' || r.kind === 'main' || r.kind === 'beach'; if (pass === 0 && !big) continue;
    c.strokeStyle = pass === 0 ? '#1a1a1a' : big ? '#f4e7b8' : r.kind === 'lane' || r.kind === 'dirt' ? '#c89a74' : '#d9d9d6'; c.lineWidth = Math.max(1.5, (r.w + (pass === 0 ? 4 : 0)) * sc);
    c.beginPath(); for (let i = 0; i < r.n; i++) { const x = (r.x[i] - P.x) * sc, z = (r.z[i] - P.z) * sc; i ? c.lineTo(x, z) : c.moveTo(x, z); } c.stroke();
  }
  const ownedHomes = new Set(G.S?.ownedHomes || []);
  const iconScale = G.P.vehicle ? .86 : 1;
  for (const e of G.world?.enterables || []) {
    const dx = (e.door.x - P.x) * sc, dz = (e.door.z - P.z) * sc;
    if (Math.hypot(dx, dz) > range * sc * .94) continue;
    c.save(); c.translate(dx, dz); c.rotate(-rot);
    c.scale(iconScale, iconScale);
    const isHome = e.kind === 'resid' && ownedHomes.has(e.propertyId);
    c.fillStyle = isHome ? '#29d36d' : e.kind === 'hotel' ? '#ffd23f' : '#ffffff';
    c.strokeStyle = '#102319'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, isHome ? 16 : 13, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#102319'; c.font = '900 16px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const symbol = {
      resid: '⌂', hotel: '▦', mosque: '☾', church: '✝', school: 'S',
      clinic: '+', police: 'P', bank: 'B', bar: 'B', shop: '$',
    }[e.kind] || '•';
    c.fillText(symbol, 0, .5);
    if (isHome) {
      c.font = '900 10px sans-serif'; c.fillStyle = '#ffffff'; c.strokeStyle = '#102319'; c.lineWidth = 3;
      c.strokeText('HOME', 0, 21); c.fillText('HOME', 0, 21);
    }
    c.restore();
  }
  if (G.job) { const t = G.job.target(); let dx = (t.x - P.x) * sc, dz = (t.z - P.z) * sc; const cs = Math.cos(rot), sn = Math.sin(rot); let ex = dx * cs - dz * sn, ez = dx * sn + dz * cs; const lim = Math.min(W / 2, H * .6) - 12; const l = Math.hypot(ex, ez); c.restore(); c.save(); c.translate(W / 2, H * .6); if (l > lim) { ex *= lim / l; ez *= lim / l; } c.fillStyle = '#ffd23f'; c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.arc(ex, ez, 9, 0, 7); c.fill(); c.stroke(); }
  const ride = G.transport?.mapIcon?.();
  if (ride) {
    let dx = (ride.x - P.x) * sc, dz = (ride.z - P.z) * sc;
    const cs = Math.cos(rot), sn = Math.sin(rot), ex = dx * cs - dz * sn, ez = dx * sn + dz * cs;
    c.save(); c.translate(W / 2, H * .6); c.fillStyle = '#21c55d'; c.strokeStyle = '#07100c'; c.lineWidth = 3;
    c.beginPath(); c.arc(ex, ez, 11, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#07100c'; c.font = '900 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('R', ex, ez + .5); c.restore();
  }
  for (const r of G.multiplayer?.remote?.values?.() || []) {
    let dx = (r.x - P.x) * sc, dz = (r.z - P.z) * sc;
    const cs = Math.cos(rot), sn = Math.sin(rot), ex = dx * cs - dz * sn, ez = dx * sn + dz * cs;
    const lim = Math.min(W / 2, H * .6) - 12, l = Math.hypot(ex, ez);
    if (l > lim) { ex *= lim / l; ez *= lim / l; }
    c.save(); c.translate(W / 2, H * .6); c.fillStyle = '#ff3131'; c.strokeStyle = '#07100c'; c.lineWidth = 3;
    c.beginPath(); c.arc(ex, ez, 10, 0, 7); c.fill(); c.stroke();
    c.save(); c.translate(ex, ez); c.rotate(rot + Math.PI - r.heading); c.beginPath(); c.moveTo(0, -15); c.lineTo(7, 0); c.lineTo(-7, 0); c.closePath(); c.fill(); c.restore(); c.restore();
  }
  c.restore();
  c.save(); c.translate(W / 2, H * .6); c.rotate(rot + Math.PI - P.heading); c.fillStyle = '#fff'; c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -12); c.lineTo(9, 9); c.lineTo(0, 4); c.lineTo(-9, 9); c.closePath(); c.stroke(); c.fill(); c.restore();
  c.save(); c.translate(W / 2, H * .6); c.rotate(rot); c.fillStyle = '#fff'; c.font = '800 22px "Baloo 2",sans-serif'; c.textAlign = 'center'; c.fillText('N', 0, -H * .6 + 22); c.restore();
}

// ---------- HUD ----------
let hudT = 0, wealthT = 0, fpsN = 0, fpsT = 0, lastArea = '';
export function updateHUD(dt) {
  if (!G.Q.lowHud || fpsN % 2 === 0) drawRadar(); updBubs(dt); fpsN++; fpsT += dt; hudT -= dt; if (hudT > 0) return; hudT = .3;
  const P = G.P, { place } = nearestHood(P.x, P.z), q = nearestRoad(P.x, P.z);
  const near = Math.hypot(place.x - P.x, place.z - P.z) < (place.r || 200) * 1.4;
  const area = near ? place.name : (q && q.d < 30 ? 'Near ' + place.name : 'Bush country');
  const street = q && q.d < 25 ? q.r.name : '';
  const a = $('#area'); if (area !== lastArea) { a.classList.remove('flash'); void a.offsetWidth; a.classList.add('flash'); lastArea = area; }
  a.querySelector('b').textContent = street || area; a.querySelector('span').textContent = street ? `${area} · ${province(P.x, P.z)}` : province(P.x, P.z);
  $('#money').textContent = `NLe ${Number.isInteger(G.S.money) ? G.S.money.toLocaleString() : G.S.money.toFixed(2)}`;
  const h = G.hours; $('#clock').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
  const sp = $('#speed'); if (P.vehicle) { sp.classList.add('on'); sp.querySelector('b').textContent = Math.round(Math.abs(P.vehicle.speed) * 3.6); sp.querySelector('span').textContent = `km/h · ${P.vehicle.spec.name}${G.world?.radio.on ? ' · ' + G.world.radio.station.name : ''}${P.vehicle.onRoad ? '' : ' · off-road'}`; } else sp.classList.remove('on');
  const pr = $('#prompt'), ba = $('#bAct'), cx = G.context();
  if (G.promptText) { pr.textContent = G.promptText; pr.classList.add('on'); }
  else if (cx && cx.kind !== 'getoff' && !isDialogOpen()) { pr.textContent = G.touch ? `Tap ${cx.short}: ${cx.text}` : `Press E to ${cx.text.charAt(0).toLowerCase() + cx.text.slice(1)}`; pr.classList.add('on'); }
  else pr.classList.remove('on');
  ba.textContent = cx ? cx.short : 'Ride'; ba.style.opacity = cx ? 1 : .45;
  const W = G.world; if (W) {
    $('#needs').classList.add('on'); $('#nFood i').style.width = Math.round((1 - W.stats.hunger) * 100) + '%'; $('#nEnergy i').style.width = Math.round((1 - W.stats.fatigue) * 100) + '%';
    $('#nFood').classList.toggle('low', W.stats.hunger > .8); $('#nEnergy').classList.toggle('low', W.stats.fatigue > .85);
    const st = W.crimes.wantedStars, wd = $('#wanted'); wd.classList.toggle('on', st > 0); wd.textContent = '★'.repeat(st) + '☆'.repeat(5 - st);
  } $('#bRun').textContent = P.vehicle ? 'Boost' : 'Run'; $('#bBrake').textContent = P.vehicle ? 'Brake' : 'Jump';
  const jb = $('#job'); if (G.job) { jb.classList.add('on'); jb.querySelector('b').textContent = G.job.title(); jb.querySelector('div').textContent = G.job.status(); } else jb.classList.remove('on');
  const story = $('#story'); if (G.story?.active) { story.classList.add('on'); story.querySelector('span').textContent = G.story.status(); } else story.classList.remove('on');
  const auto = $('#autopilot'); if (G.autopilot?.active) { auto.classList.add('on'); auto.querySelector('span').textContent = `Walking to ${G.autopilot.label} — movement is visible on the map.`; } else auto.classList.remove('on');
  wealthT -= dt; if (wealthT <= 0) { wealthT = 1; if ($('#wealthOv').classList.contains('on')) renderWealth(); }
  if (G.S.fps === 'on') { $('#fps').style.display = 'block'; $('#fps').textContent = `${Math.round(fpsN / fpsT)} fps · ${G.r.r.info.render.calls} draws`; } else $('#fps').style.display = 'none'; fpsN = 0; fpsT = 0;
}

// ---------- map ----------
let mapView = 'country', selPlace = null, mapScale = 1;
function renderMap() {
  ensureMaps(); const img = mapView === 'country' ? mapImg : ftImg, box = img.box, c = $('#mapBig').getContext('2d'); c.drawImage(img, 0, 0);
  const focus = selPlace || G.P;
  const [focusX, focusZ] = W2M(focus.x, focus.z, 100, box);
  const zoom = `scale(${mapScale})`;
  const origin = `${focusX}% ${focusZ}%`;
  $('#mapBig').style.transform = zoom; $('#mapBig').style.transformOrigin = origin;
  $('#mapLabels').style.transform = zoom; $('#mapLabels').style.transformOrigin = origin;
  for (const e of G.world?.enterables || []) {
    const [x, z] = W2M(e.door.x, e.door.z, 1024, box);
    if (x < 0 || x > 1024 || z < 0 || z > 1024) continue;
    c.fillStyle = e.kind === 'hotel' ? '#ffd23f' : '#20c65a';
    c.strokeStyle = '#12311f'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, z, e.kind === 'hotel' ? 7 : 4, 0, 7); c.fill(); c.stroke();
    if (e.kind === 'resid' || e.kind === 'hotel') {
      c.fillStyle = '#12311f'; c.font = '800 11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(e.kind === 'resid' ? '⌂' : '★', x, z);
    }
  }
  const P = G.P, [px, pz] = W2M(P.x, P.z, 1024, box); c.fillStyle = '#ffd23f'; c.strokeStyle = '#111'; c.lineWidth = 5; c.beginPath(); c.arc(px, pz, 12, 0, 7); c.stroke(); c.fill();
  if (G.job) { const t = G.job.target(), [jx, jz] = W2M(t.x, t.z, 1024, box); c.strokeStyle = '#ffd23f'; c.lineWidth = 5; c.setLineDash([12, 10]); c.beginPath(); c.moveTo(px, pz); c.lineTo(jx, jz); c.stroke(); c.setLineDash([]); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(jx, jz, 10, 0, 7); c.fill(); }
  if (selPlace) {
    const [sx, sz] = W2M(selPlace.x, selPlace.z, 1024, box);
    c.strokeStyle = '#20c65a'; c.lineWidth = 5; c.setLineDash([12, 10]); c.beginPath(); c.moveTo(px, pz); c.lineTo(sx, sz); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#20c65a'; c.strokeStyle = '#fff'; c.beginPath(); c.arc(sx, sz, 12, 0, 7); c.fill(); c.stroke();
  }
  const accessible = mapView === 'freetown' ? (G.world?.enterables || []).map(e => ({
    name: e.kind === 'resid' ? '⌂ House for sale' : e.kind === 'hotel' ? `★ ${e.title}` : e.title || e.kind,
    x: e.door.x, z: e.door.z, kind: 'access', accessKind: e.kind,
  })) : [];
  const list = mapView === 'country' ? [...TOWNS, ...LANDMARKS.filter(l => !['cottontree', 'lawcourts', 'statehouse', 'cathedral', 'market', 'bridge', 'beachbars', 'masts', 'stadium', 'college', 'port', 'ferry'].includes(l.type)), HOODS.find(h => h.zone === 'cbd')] : [...HOODS, ...LANDMARKS.filter(l => { const [x, z] = W2M(l.x, l.z, 1, box); return x > 0 && x < 1 && z > 0 && z < 1; }), ...accessible];
  const items = list.filter(Boolean).map(p => { const [u, v] = W2M(p.x, p.z, 100, box); return { p, u, v }; }).filter(o => o.u > 1 && o.u < 99 && o.v > 1 && o.v < 99);
  $('#mapLabels').innerHTML = items.map((o, i) => `<button class="mc ${o.p.kind === 'landmark' ? 'lm' : o.p.kind === 'hood' ? 'hood' : o.p.kind === 'access' ? `access ${o.p.accessKind || ''}` : ''} ${selPlace === o.p ? 'sel' : ''}" data-i="${i}" style="left:${o.u}%;top:${o.v}%">${esc(o.p.kind === 'hood' && o.p.zone === 'cbd' && mapView === 'country' ? 'Freetown' : o.p.name)}</button>`).join('');
  const placed = []; const wrap = $('#mapWrap'), H = wrap.offsetHeight;
  $$('#mapLabels .mc').forEach(b => { let top = parseFloat(b.style.top), tries = 0; const h = b.offsetHeight / H * 100 + .3; for (;;) { const r = { l: b.offsetLeft - b.offsetWidth / 2, w: b.offsetWidth, t: top / 100 * H - b.offsetHeight / 2, h: b.offsetHeight }; if (!placed.some(p => r.l < p.l + p.w && p.l < r.l + r.w && r.t < p.t + p.h && p.t < r.t + r.h) || tries > 8) { placed.push(r); break; } tries++; top += (tries % 2 ? 1 : -1) * h * tries; } b.style.top = top + '%'; });
  $$('#mapLabels .mc').forEach(b => b.addEventListener('click', () => { selPlace = items[+b.dataset.i].p; mapScale = Math.max(mapScale, 2.2); renderMap(); }));
  const tv = $('#travel');
  if (selPlace) { const d = Math.hypot(selPlace.x - P.x, selPlace.z - P.z) / 1000; tv.innerHTML = `<b>${esc(selPlace.name)}</b><span class="muted">${esc(province(selPlace.x, selPlace.z))} · ${d.toFixed(1)} km of game road away</span><button class="btn go" id="goT">Travel here</button>`; $('#goT').addEventListener('click', () => { G.travel(selPlace); selPlace = null; }); }
  else tv.innerHTML = '<span class="muted">Tap a place to fast-travel there, or drive the whole way.</span>';
}

// ---------- jobs ----------
function renderJobs() {
  const from = G.jobs.offer(); $('#jobsFrom').textContent = `Work near ${from.name}. Arrive before the timer runs out for a 30% bonus.`;
  const L = $('#jobList');
  if (G.job) { L.innerHTML = `<div class="job"><div><h3>${esc(G.job.title())}</h3><p class="muted">${esc(G.job.status())}</p></div><div class="pay">NLe ${G.job.pay}</div><button class="btn warn" id="jCancel">Cancel job</button></div>`; $('#jCancel').addEventListener('click', () => { G.jobs.cancel(); renderJobs(); }); }
  else { L.innerHTML = G.jobs.offers.map((o, i) => `<div class="job"><div><h3>${esc(o.label)}</h3><p class="muted">${esc(o.desc)}</p></div><div class="pay">NLe ${o.pay}</div><button class="btn go" data-j="${i}">Take this job</button></div>`).join(''); $$('[data-j]').forEach(b => b.addEventListener('click', () => { G.jobs.start(G.jobs.offers[+b.dataset.j]); closeAll(); })); }
  $('#jobsDone').textContent = `Jobs finished so far: ${G.S.jobsDone}`;
}

let transportMode = 'taxi', transportDestination = null;
function renderTransport() {
  const t = G.transport; if (!t) return;
  if (!transportDestination) transportDestination = t.destinations.find(p => p.name === 'Lumley') || t.destinations[0];
  const modes = $$('#transportModes button');
  modes.forEach(b => b.onclick = () => { transportMode = b.dataset.mode; modes.forEach(x => x.classList.toggle('on', x === b)); renderTransport(); });
  const dest = $('#transportDestinations');
  dest.innerHTML = t.destinations.slice(0, 12).map(p => `<button data-d="${esc(p.name)}" class="${transportDestination?.name === p.name ? 'on' : ''}">${esc(p.name)}</button>`).join('');
  $$('[data-d]').forEach(b => b.onclick = () => { transportDestination = t.destinations.find(p => p.name === b.dataset.d); renderTransport(); });
  const d = transportDestination ? Math.hypot(transportDestination.x - G.P.x, transportDestination.z - G.P.z) : 0;
  $('#transportFare').textContent = transportDestination ? `Estimated fare: NLe ${t.fare(transportMode, d)} · ${Math.round(d / 1000)} km` : 'Choose a destination.';
  $('#transportBook').disabled = t.active || !transportDestination;
  $('#transportCancel').disabled = !t.active;
  $('#transportBook').onclick = () => { if (t.book(transportMode, transportDestination)) closeAll(); };
  $('#transportCancel').onclick = () => { t.cancel(); renderTransport(); };
}

const CONTROL_NAMES = {
  bAct: 'Action', bRun: 'Run', bBrake: 'Brake / jump', bHorn: 'Horn', bAuto: 'Autopilot',
  bMap: 'Map', bRides: 'Rides', bRadio: 'Radio', dpad: 'Arrow pad',
};
const KEY_NAMES = {
  forward: 'Forward', backward: 'Backward', left: 'Left', right: 'Right', run: 'Run',
  brake: 'Brake / jump', act: 'Action', ride: 'Ride', horn: 'Horn', radio: 'Radio',
  map: 'Map', jobs: 'Jobs', studio: 'Studio', escape: 'Cancel',
};
const KEY_OPTIONS = ['KeyW','KeyA','KeyS','KeyD','KeyE','KeyF','KeyH','KeyR','KeyM','KeyJ','KeyC','KeyQ','KeyX','KeyZ','ShiftLeft','ShiftRight','Space','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
function renderControls() {
  const touch = G.touch, layout = JSON.parse(JSON.stringify(G.S.controlLayout || DEFAULT_TOUCH_LAYOUT));
  $('#controlDevice').textContent = touch ? 'Touch layout: use the position sliders to move each button. The movement stick can be moved too.' : 'PC layout: choose the key for each action. The game applies changes immediately after saving.';
  $('#touchControlFields').style.display = touch ? 'grid' : 'none';
  $('#keyControlFields').style.display = touch ? 'none' : 'grid';
  if (touch) {
    const rows = [];
    for (const id of Object.keys(CONTROL_NAMES)) {
      const p = layout[id] || DEFAULT_TOUCH_LAYOUT[id];
      rows.push(`<div class="controlRow"><b>${CONTROL_NAMES[id]}</b><label>X <input type="range" data-control="${id}" data-axis="x" min="2" max="94" value="${p.x}"></label><label>Y <input type="range" data-control="${id}" data-axis="y" min="2" max="94" value="${p.y}"></label></div>`);
    }
    rows.push(`<div class="controlRow"><b>Movement stick</b><label>X <input type="range" data-control="stick" data-axis="x" min="0" max="54" value="${layout.stick.x}"></label><label>Y <input type="range" data-control="stick" data-axis="y" min="4" max="94" value="${layout.stick.y}"></label><label>Width <input type="range" data-control="stick" data-axis="w" min="25" max="58" value="${layout.stick.w}"></label><label>Height <input type="range" data-control="stick" data-axis="h" min="20" max="50" value="${layout.stick.h}"></label></div>`);
    $('#touchControlFields').innerHTML = rows.join('');
    $$('[data-control]').forEach(i => i.oninput = () => {
      const id = i.dataset.control, axis = i.dataset.axis;
      layout[id][axis] = +i.value; applyTouchLayout(layout);
    });
  } else {
    const map = { ...DEFAULT_KEY_MAP, ...(G.S.keyMap || {}) };
    $('#keyControlFields').innerHTML = Object.entries(KEY_NAMES).map(([action, label]) => `<div class="controlRow"><b>${label}</b><select data-key="${action}">${KEY_OPTIONS.map(code => `<option value="${code}" ${map[action] === code ? 'selected' : ''}>${code.replace('Key','').replace('Arrow','Arrow ')}</option>`).join('')}</select></div>`).join('');
  }
  $('#controlAuto').onclick = () => { G.S.controlLayout = JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT)); G.S.keyMap = { ...DEFAULT_KEY_MAP }; keyMap = { ...DEFAULT_KEY_MAP }; applyTouchLayout(DEFAULT_TOUCH_LAYOUT); renderControls(); };
  $('#controlSave').onclick = () => {
    if (touch) {
      const out = JSON.parse(JSON.stringify(layout)); G.S.controlLayout = out; applyTouchLayout(out);
    } else {
      const out = {}; $$('[data-key]').forEach(s => out[s.dataset.key] = s.value); G.S.keyMap = out; keyMap = { ...DEFAULT_KEY_MAP, ...out };
    }
    G.save(); closeAll(); toast('Controls saved.', 1800);
  };
}

// ---------- settings ----------
function seg(id, val, cb) { $$(`#${id} button`).forEach(b => { b.classList.toggle('on', b.dataset.v === val); b.onclick = () => { cb(b.dataset.v); $$(`#${id} button`).forEach(x => x.classList.toggle('on', x === b)); }; }); }
function renderSettings() {
  const S = G.S;
  seg('sQ', S.quality, v => { S.quality = v; G.applyQuality(); G.save(); });
  seg('sT', S.time, v => { S.time = v; G.save(); });
  seg('sS', S.sound ? 'on' : 'off', v => { S.sound = v === 'on'; G.sound.setEnabled(S.sound); G.save(); });
  seg('sLive', S.live ? 'on' : 'off', v => { S.live = v === 'on'; if (S.live) G.multiplayer?.start(); else G.multiplayer?.stop(); G.save(); });
  seg('sVoiceChat', S.voiceChat ? 'on' : 'off', v => { S.voiceChat = v === 'on'; if (S.voiceChat) G.multiplayer?.startVoice(); else G.multiplayer?.stopVoice(); G.save(); });
  seg('sA', S.autosave !== false ? 'on' : 'off', v => { S.autosave = v === 'on'; G.save(); });
  seg('sF', S.fps, v => { S.fps = v; G.save(); });
  seg('sV', S.voices === false ? 'off' : 'on', v => { S.voices = v === 'on'; if (!S.voices && window.speechSynthesis) speechSynthesis.cancel(); G.save(); });
  const vol = $('#vol'), mv = $('#mvol'); vol.value = S.vol; mv.value = S.mvol; vol.oninput = () => { S.vol = +vol.value; G.sound.setVolume(S.vol); G.dirty = true; }; mv.oninput = () => { S.mvol = +mv.value; G.sound.musicVol = S.mvol; G.world?.radio.setVolume(S.mvol); G.dirty = true; };
  const rb = $('#reset'); rb.textContent = 'Reset money and progress'; rb.onclick = () => { if (rb.dataset.arm) { S.money = 300; S.jobsDone = 0; G.jobs.cancel(); G.save(); rb.textContent = 'Progress reset'; delete rb.dataset.arm; } else { rb.dataset.arm = 1; rb.textContent = 'Tap again to confirm'; } };
  $('#exitMenu').onclick = () => G.exitToMenu();
}

// ---------- character studio ----------
const studio = { open: false, tab: 'you', sel: 0, youChanged: false, r: null, scene: null, cam: null, p: null, rot: 0 };
const OPT = {
  fem: [[false, 'Man'], [true, 'Woman']], hair: [['short', 'Short'], ['braids', 'Braids'], ['afro', 'Afro'], ['bun', 'Bun'], ['bald', 'Bald']], beard: [[false, 'Clean'], [true, 'Beard']],
  top: [['tee', 'T-shirt'], ['print', 'Ankara print'], ['gara', 'Gara tie-dye'], ['jersey', 'Football jersey'], ['shirt', 'Shirt'], ['kaftan', 'Kaftan'], ['gown', 'Long gown'], ['stripe', 'Stripes'], ['uniform', 'School uniform']],
  lower: [['trousers', 'Trousers'], ['jeans', 'Jeans'], ['shorts', 'Shorts'], ['skirt', 'Skirt'], ['lappa', 'Lappa']], head: [['none', 'Nothing'], ['cap', 'Cap'], ['kufi', 'Kufi'], ['headtie', 'Head-tie'], ['hijab', 'Hijab'], ['hat', 'Hat']],
  load: [[null, 'Nothing'], ['fruit', 'Basin of oranges'], ['fish', 'Basin of fish'], ['bread', 'Basin of bread']],
};
function prevInit() {
  if (studio.r) return; const c = $('#prev');
  studio.r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); studio.r.outputColorSpace = THREE.SRGBColorSpace; studio.r.toneMapping = THREE.ACESFilmicToneMapping; studio.r.toneMappingExposure = 1.1; studio.r.setPixelRatio(1);
  studio.scene = new THREE.Scene(); studio.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a4a30, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(1.5, 3, 4); studio.scene.add(d); const d2 = new THREE.DirectionalLight(0xffd8a0, .8); d2.position.set(-3, 2, -2); studio.scene.add(d2);
  studio.cam = new THREE.PerspectiveCamera(26, 3 / 4, .1, 50); studio.cam.position.set(0, 1.1, 5.6); studio.cam.lookAt(0, .95, 0);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .04, 40), new THREE.MeshStandardMaterial({ color: 0x2a6b3a, roughness: .9 })); disc.position.y = -.02; studio.scene.add(disc);
  let dg = null; c.addEventListener('pointerdown', e => { dg = e.clientX; c.setPointerCapture(e.pointerId); }); c.addEventListener('pointermove', e => { if (dg === null) return; studio.rot += (e.clientX - dg) * .01; dg = e.clientX; }); c.addEventListener('pointerup', () => dg = null);
}
function prevSet(L) { prevInit(); if (studio.p) studio.p.dispose(); studio.p = new Person(L, { atlas: 512, cast: false }); studio.scene.add(studio.p.group); }
export function studioFrame(dt) {
  if (!studio.open || !studio.p) return; const c = $('#prev'), w = c.clientWidth, h = c.clientHeight;
  if (w && (c.width !== w * 2 || c.height !== h * 2)) { studio.r.setSize(w * 2, h * 2, false); studio.cam.aspect = w / h; studio.cam.updateProjectionMatrix(); }
  studio.rot += dt * .35; studio.p.group.rotation.y = studio.rot; studio.p.pose('walk', dt * .6, 1.2); studio.r.render(studio.scene, studio.cam);
}
function renderStudio() {
  $$('.tabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === studio.tab); b.onclick = () => { studio.tab = b.dataset.tab; renderStudio(); }; });
  const npc = studio.tab === 'npc'; $('#npcHead').style.display = npc ? 'block' : 'none'; $('#npcActs').style.display = npc ? 'flex' : 'none';
  const T = G.TPL;
  if (npc) {
    if (!T.length) T.push(JSON.parse(JSON.stringify(DEF_TPL[0]))); studio.sel = clamp(studio.sel, 0, T.length - 1);
    $('#tpls').innerHTML = T.map((t, i) => `<button class="${i === studio.sel ? 'on' : ''}" data-t="${i}">${esc(t.name || 'Unnamed')}</button>`).join('');
    $$('#tpls button').forEach(b => b.onclick = () => { studio.sel = +b.dataset.t; renderStudio(); });
    const d = $('#dens'); d.value = G.S.density; d.oninput = () => { G.S.density = +d.value; G.dirty = true; };
    const vr = $('#vary'); vr.checked = G.S.vary; vr.onchange = () => { G.S.vary = vr.checked; G.dirty = true; };
  }
  const L = npc ? T[studio.sel] : G.you;
  if (npc) { for (const k of ['skin', 'c1', 'c2', 'lc', 'hc', 'shoe']) if (!L[k]) L[k] = { skin: SKINS[3], c1: '#c0392b', c2: '#f1c40f', lc: '#1c2833', hc: '#1f618d', shoe: '#2a2622' }[k]; if (!L.hair) L.hair = L.fem ? 'braids' : 'short'; if (!L.seed) L.seed = Math.floor(Math.random() * 1e6); }
  const segH = (k, lab) => `<div class="fld"><span>${lab}</span><div class="seg" data-k="${k}">${OPT[k].map(([v, t], i) => `<button data-i="${i}" class="${L[k] === v || (!L[k] && v === OPT[k][0][0]) ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
  const colr = (k, lab) => `<div class="fld"><label for="c_${k}">${lab}</label><input type="color" id="c_${k}" data-c="${k}" value="${esc(L[k] || '#888888')}"></div>`;
  $('#form').innerHTML = `<div class="fld"><label for="f_name">Name</label><input type="text" id="f_name" maxlength="28" value="${esc(L.name || '')}"></div>
    ${segH('fem', 'Body')}
    <div class="fld"><span>Skin tone</span><div class="sw">${SKINS.map(s => `<button data-s="${s}" class="${L.skin === s ? 'on' : ''}" style="background:${s}" aria-label="Skin tone ${s}"></button>`).join('')}</div></div>
    ${segH('hair', 'Hair')}${L.fem ? '' : segH('beard', 'Face')}
    ${segH('top', 'Top')}<div class="row2">${colr('c1', 'Main colour')}${colr('c2', 'Pattern or trim colour')}</div>
    ${segH('lower', 'Bottom')}<div class="row2">${colr('lc', 'Bottom colour')}${colr('shoe', 'Shoes or slippers')}</div>
    ${segH('head', 'On the head')}${colr('hc', 'Head-tie, cap or hijab colour')}
    <div class="fld"><label for="f_h">Height</label><input type="range" id="f_h" min=".88" max="1.12" step=".01" value="${L.height || 1}"></div>
    ${npc ? `${segH('load', 'Carrying on the head')}<div class="row2"><div class="fld"><label for="f_sp">Walking pace</label><input type="range" id="f_sp" min=".6" max="1.6" step=".05" value="${L.speed || 1}"></div><div class="fld"><label for="f_w">How common on the streets</label><input type="range" id="f_w" min="0" max="5" step="1" value="${L.weight ?? 2}"></div></div><div class="fld"><label for="f_lines">What they say (one Krio line per row)</label><textarea id="f_lines">${esc((L.lines || []).join('\n'))}</textarea></div>` : ''}`;
  const upd = () => { G.dirty = true; if (!npc) studio.youChanged = true; prevSet(L); };
  $('#f_name').oninput = e => { L.name = e.target.value; G.dirty = true; if (npc) $$('#tpls button')[studio.sel].textContent = L.name || 'Unnamed'; };
  $$('#form .sw button').forEach(b => b.onclick = () => { L.skin = b.dataset.s; $$('#form .sw button').forEach(x => x.classList.toggle('on', x === b)); upd(); });
  $$('#form .seg').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => { const k = sg.dataset.k; L[k] = OPT[k][+b.dataset.i][0]; sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); if (k === 'fem') renderStudio(); upd(); }));
  $$('#form [data-c]').forEach(i => i.oninput = () => { L[i.dataset.c] = i.value; upd(); });
  $('#f_h').oninput = e => { L.height = +e.target.value; upd(); };
  if (npc) { $('#f_sp').oninput = e => { L.speed = +e.target.value; G.dirty = true; }; $('#f_w').oninput = e => { L.weight = +e.target.value; G.dirty = true; }; $('#f_lines').oninput = e => { L.lines = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); G.dirty = true; }; }
  $('#prevNote').textContent = npc ? 'Townspeople start from these looks. Tap “Fill streets with these” to see them now.' : 'Your look. Drag to turn. Changes save on this device.';
  prevSet(L);
}
export function initStudioButtons() {
  const T = () => G.TPL, rnd = (L) => { L.skin = SKINS[Math.floor(Math.random() * SKINS.length)]; L.c1 = '#' + new THREE.Color().setHSL(Math.random(), .7, .45).getHexString(); L.c2 = '#' + new THREE.Color().setHSL(Math.random(), .8, .65).getHexString(); L.top = OPT.top[Math.floor(Math.random() * 8)][0]; L.seed = Math.floor(Math.random() * 1e6); return L; };
  $('#tAdd').onclick = () => { T().push(rnd({ name: 'New person', fem: Math.random() < .5, lower: 'trousers', head: 'none', hair: 'short', weight: 2, speed: 1, lines: ['Kushɛ!'] })); studio.sel = T().length - 1; G.dirty = true; renderStudio(); };
  $('#tDup').onclick = () => { const c = JSON.parse(JSON.stringify(T()[studio.sel])); c.name += ' copy'; T().push(c); studio.sel = T().length - 1; G.dirty = true; renderStudio(); };
  $('#tRnd').onclick = () => { rnd(T()[studio.sel]); G.dirty = true; renderStudio(); };
  $('#tDel').onclick = () => { if (T().length < 2) { toast('Keep at least one kind of townsperson'); return; } T().splice(studio.sel, 1); studio.sel = Math.max(0, studio.sel - 1); G.dirty = true; renderStudio(); };
  $('#tApply').onclick = () => { G.save(); G.crowd.clear(); closeAll(); toast('Streets refreshed with your townspeople'); };
}
