// Your phone: camera (photos, selfies, video) and a gallery that is kept between visits.
import { PHONES } from './catalog.js';

const CSS = `
#xPhone{position:fixed;inset:0;z-index:40;display:none;pointer-events:none}
#xPhone.on{display:block}
#xPhone .menu{pointer-events:auto;position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:min(300px,86vw);background:#101418ee;border:2px solid #2b3540;border-radius:26px;padding:14px;box-shadow:0 18px 60px #000a;color:#fff;font-family:inherit}
#xPhone .menu h3{margin:0 0 10px;font-size:15px;display:flex;justify-content:space-between;align-items:center}
#xPhone .menu button,#xPhone .cam button{pointer-events:auto;min-height:46px;border:0;border-radius:14px;margin:4px 0;width:100%;font-weight:800;font-size:15px;background:#25303b;color:#fff}
#xPhone .cam{position:absolute;inset:0;display:none;pointer-events:none}
#xPhone .cam.on{display:block}
#xPhone .cam .bar{position:absolute;left:0;right:0;bottom:max(12px,env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:center;gap:22px}
#xPhone .cam .shut{width:74px;height:74px;border-radius:50%;background:#fff;border:6px solid #ffffffaa;box-shadow:0 0 0 3px #000a;pointer-events:auto}
#xPhone .cam .shut.rec{background:#e74c3c}
#xPhone .cam .side{width:54px!important;height:54px;border-radius:50%!important;background:#000a!important;font-size:22px}
#xPhone .cam .tag{position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#000a;color:#fff;padding:5px 14px;border-radius:999px;font-weight:800;font-size:13px}
#xPhone .cam .frame{position:absolute;inset:0;border:2px solid #fff4;margin:3% 4%;border-radius:16px}
#xGal{position:fixed;inset:0;z-index:45;display:none;background:#080b0eec;color:#fff;overflow:auto;padding:max(14px,env(safe-area-inset-top)) 14px 14px}
#xGal.on{display:block}
#xGal .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-weight:800;font-size:18px}
#xGal .top button,#xGal .view button{min-height:42px;padding:6px 18px;border-radius:12px;border:0;font-weight:800;background:#25303b;color:#fff;margin-left:8px}
#xGal .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
#xGal .g div{position:relative;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#222;cursor:pointer}
#xGal .g img,#xGal .g video{width:100%;height:100%;object-fit:cover}
#xGal .g b{position:absolute;right:6px;bottom:4px;font-size:11px;background:#000a;padding:1px 6px;border-radius:6px}
#xGal .view{position:fixed;inset:0;background:#000;display:none;flex-direction:column;align-items:center;justify-content:center;z-index:2}
#xGal .view.on{display:flex}
#xGal .view img,#xGal .view video{max-width:96vw;max-height:78vh;border-radius:8px}
#xFlash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:50;transition:opacity .25s}
`;
const DB = 'dikontri-gallery';
export class Phone {
  constructor(G, deps) {
    this.G = G; this.R = deps.R; this.P = deps.P; this.items = []; this.mode = null; this.rec = null; this.selfie = false;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.id = 'xPhone';
    root.innerHTML = `<div class="menu"><h3><span id="xpName">Phone</span><button id="xpX" style="width:auto;min-height:34px;padding:0 12px;margin:0">✕</button></h3>
      <button data-a="cam">📷 Camera</button><button data-a="selfie">🤳 Selfie camera</button><button data-a="video">🎥 Record video</button><button data-a="gal">🖼️ Gallery <span id="xpCount"></span></button></div>
      <div class="cam"><div class="frame"></div><div class="tag" id="xcTag">Camera</div><div class="bar"><button class="side" id="xcFlip" title="Flip camera">🔄</button><button class="shut" id="xcShut" aria-label="Take photo"></button><button class="side" id="xcClose" title="Close">✕</button></div></div>`;
    document.body.appendChild(root);
    const gal = this.gal = document.createElement('div'); gal.id = 'xGal';
    gal.innerHTML = '<div class="top"><span>Gallery</span><span><button id="xgClose">Close</button></span></div><div class="g" id="xgGrid"></div><div class="view" id="xgView"></div>';
    document.body.appendChild(gal);
    this.flash = document.createElement('div'); this.flash.id = 'xFlash'; document.body.appendChild(this.flash);
    root.querySelector('#xpX').onclick = () => this.close();
    root.querySelector('.menu').addEventListener('click', e => { const a = e.target.closest('button')?.dataset.a; if (a) this.act(a); });
    root.querySelector('#xcShut').onclick = () => this.shutter();
    root.querySelector('#xcFlip').onclick = () => this.setSelfie(!this.selfie);
    root.querySelector('#xcClose').onclick = () => this.stopCamera();
    gal.querySelector('#xgClose').onclick = () => { gal.classList.remove('on'); this.openMenu(); };
    G.phoneToggle = () => this.toggle();
    this.load();
  }
  get phone() { const id = this.G.S.phone; return id ? PHONES[id] : null; }
  toggle() {
    const G = this.G; if (!G.playing) return;
    if (this.mode === 'cam') { this.stopCamera(); return; }
    if (this.root.classList.contains('on')) { this.close(); return; }
    if (!this.phone) { this.G.ui?.notify?.('You do not have a phone yet. Buy one at a phone shop.', 'warn'); return; }
    this.openMenu();
  }
  openMenu() { if (!this.phone) return; this.root.querySelector('#xpName').textContent = this.phone.name; this.root.querySelector('#xpCount').textContent = `(${this.items.length})`; this.root.classList.add('on'); this.root.querySelector('.menu').style.display = 'block'; this.root.querySelector('.cam').classList.remove('on'); this.mode = 'menu'; }
  close() { this.root.classList.remove('on'); this.mode = null; this.G.camHook = null; }
  act(a) {
    const ph = this.phone; if (!ph) return;
    if (a === 'gal') { this.showGallery(); return; }
    if (ph.cam < 1) { this.G.ui?.notify?.('This basic phone has no camera.', 'warn'); return; }
    this.startCamera(a === 'selfie'); if (a === 'video') this.startRecord();
  }
  startCamera(selfie) {
    this.mode = 'cam'; this.root.querySelector('.menu').style.display = 'none'; this.root.querySelector('.cam').classList.add('on'); this.root.classList.add('on');
    this.setSelfie(selfie);
  }
  stopCamera() { if (this.rec) this.stopRecord(); this.G.camHook = null; this.mode = null; this.root.querySelector('.cam').classList.remove('on'); this.openMenu(); }
  setSelfie(on) {
    this.selfie = on; const G = this.G, P = this.P, R = this.R;
    this.root.querySelector('#xcTag').textContent = (on ? 'Selfie' : 'Camera') + (this.rec ? ' · REC' : '') + ' · ' + this.phone.name;
    G.camHook = on ? () => {
      const C = R.camera, f = { x: Math.sin(P.heading), z: Math.cos(P.heading) };
      if (G.world?.room?.seated) { const y = P.y; C.position.set(P.x + f.x * 1.55 + f.z * .1, y + 1.45, P.z + f.z * 1.55 - f.x * .1); C.lookAt(P.x + f.x * .45, y + .85, P.z + f.z * .45); return; }
      const y = P.y + (P.vehicle ? 1.6 : 1.5);
      C.position.set(P.x + f.x * 1.9 + f.z * .15, y + .1, P.z + f.z * 1.9 - f.x * .15); C.lookAt(P.x, y - .05, P.z);
    } : null;
  }
  shutter() {
    if (this.mode !== 'cam') return;
    if (this.rec) { this.stopRecord(); return; }
    if (this.videoMode) { this.startRecord(); return; }
    this.snap();
  }
  snap() {
    const G = this.G, R = this.R; this.flash.style.opacity = '.9'; setTimeout(() => { this.flash.style.opacity = '0'; }, 120);
    try {
      G.camHook?.(0); R.render(); const url = G.canvas.toDataURL('image/jpeg', .88);
      this.add({ type: 'photo', url, ts: Date.now() }); G.ui?.notify?.('Photo saved to your gallery.', 'good'); G.sound?.oneShot?.('chime', .4);
    } catch (e) { G.ui?.notify?.('The camera could not take that photo.', 'warn'); }
  }
  startRecord() {
    const G = this.G; this.videoMode = true;
    try {
      const stream = G.canvas.captureStream(30); const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const mt = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)); if (!mt) throw new Error('no recorder');
      const chunks = []; const r = new MediaRecorder(stream, { mimeType: mt, videoBitsPerSecond: 3.5e6 }); r.ondataavailable = e => e.data.size && chunks.push(e.data);
      r.onstop = () => { const blob = new Blob(chunks, { type: mt }); this.add({ type: 'video', blob, url: URL.createObjectURL(blob), ts: Date.now(), dur: Math.round((Date.now() - this.recT) / 1000) }); G.ui?.notify?.('Video saved to your gallery.', 'good'); };
      r.start(500); this.rec = r; this.recT = Date.now(); this.root.querySelector('#xcShut').classList.add('rec'); this.setSelfie(this.selfie);
      this.recTimer = setTimeout(() => this.stopRecord(), 45000);
    } catch (e) { this.videoMode = false; G.ui?.notify?.('Video recording is not available in this browser.', 'warn'); }
    if (this.mode !== 'cam') this.startCamera(false);
  }
  stopRecord() { clearTimeout(this.recTimer); try { this.rec?.stop(); } catch (e) { /* already stopped */ } this.rec = null; this.videoMode = false; this.root.querySelector('#xcShut').classList.remove('rec'); this.setSelfie(this.selfie); }
  // ---------- storage ----------
  db() { return new Promise((res, rej) => { try { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('m', { keyPath: 'id', autoIncrement: true }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); } }); }
  async add(it) {
    this.items.unshift(it);
    try { const d = await this.db(); const rec = { type: it.type, ts: it.ts, dur: it.dur, data: it.type === 'photo' ? it.url : it.blob }; const tx = d.transaction('m', 'readwrite'); const r = tx.objectStore('m').add(rec); r.onsuccess = () => { it.id = r.result; }; } catch (e) { /* kept in memory only */ }
  }
  async load() {
    try { const d = await this.db(); const tx = d.transaction('m', 'readonly'); const r = tx.objectStore('m').getAll(); r.onsuccess = () => { for (const x of r.result.reverse()) this.items.push({ id: x.id, type: x.type, ts: x.ts, dur: x.dur, url: x.type === 'photo' ? x.data : URL.createObjectURL(x.data), blob: x.type === 'video' ? x.data : null }); }; } catch (e) { /* no storage here */ }
  }
  async remove(it) { this.items = this.items.filter(x => x !== it); try { if (it.id != null) { const d = await this.db(); d.transaction('m', 'readwrite').objectStore('m').delete(it.id); } } catch (e) { /* ignore */ } }
  showGallery() {
    this.root.classList.remove('on'); const g = this.gal, grid = g.querySelector('#xgGrid'), view = g.querySelector('#xgView'); g.classList.add('on'); grid.innerHTML = ''; view.classList.remove('on');
    if (!this.items.length) grid.innerHTML = '<p style="opacity:.7">Nothing here yet. Take a photo or record a video.</p>';
    for (const it of this.items) {
      const d = document.createElement('div'); d.innerHTML = it.type === 'photo' ? `<img src="${it.url}" alt="">` : `<video src="${it.url}" muted preload="metadata"></video><b>▶ ${it.dur || 0}s</b>`;
      d.onclick = () => {
        view.innerHTML = (it.type === 'photo' ? `<img src="${it.url}" alt="">` : `<video src="${it.url}" controls autoplay playsinline></video>`) + '<div style="margin-top:12px"><a id="xgDl" style="color:#fff"><button>Save to device</button></a><button id="xgDel">Delete</button><button id="xgBack">Back</button></div>';
        view.classList.add('on'); const a = view.querySelector('#xgDl'); a.href = it.url; a.download = `salone-${it.ts}.${it.type === 'photo' ? 'jpg' : 'webm'}`;
        view.querySelector('#xgDel').onclick = () => { this.remove(it); this.showGallery(); }; view.querySelector('#xgBack').onclick = () => view.classList.remove('on');
      };
      grid.appendChild(d);
    }
  }
}
