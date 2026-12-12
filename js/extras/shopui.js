// One shop window for everything you can buy: shelves, car showroom, phone counter, restaurant menu, drinks.
// It is an ordinary overlay (class ov), so the game pauses its controls while it is open.
const CSS = `
#xShop .panel{width:min(760px,100%)}
#xShop .ph{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;position:sticky;top:0;background:var(--card);z-index:2;border-bottom:1px solid var(--line)}
#xShop h2{margin:0;font-size:20px}#xShop .sub{font-size:13px;opacity:.75;margin-top:2px}
#xShop .bal{font-weight:800;color:light-dark(#127a26,#5fd67a);white-space:nowrap}
#xShop .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;padding:12px 14px}
#xShop .it{display:grid;grid-template-columns:44px 1fr;gap:4px 10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.03)}
#xShop .it .ic{font-size:30px;grid-row:span 2;text-align:center}
#xShop .it h3{margin:0;font-size:15px;line-height:1.2}#xShop .it p{margin:0;font-size:12.5px;opacity:.75;grid-column:2}
#xShop .it .row{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px}
#xShop .it .pr{font-weight:800}
#xShop .it button{min-height:40px;padding:6px 14px;font-weight:800;border-radius:6px;background:var(--g);color:#04210f;border:0}
#xShop .it button:disabled{opacity:.4}
#xShop .tabs{display:flex;gap:6px;padding:8px 14px 0;flex-wrap:wrap}
#xShop .tabs button{min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:inherit;font-weight:700}
#xShop .tabs button.on{background:var(--g);color:#04210f}
#xShop .msg{padding:0 16px 12px;font-size:14px;min-height:22px;font-weight:700}
`;
const $ = s => document.querySelector(s);
const fmt = n => 'NLe ' + n.toLocaleString();
export class ShopUI {
  constructor(game) {
    this.G = game; this.cfg = null; this.cat = 'All';
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const ov = this.el = document.createElement('div'); ov.className = 'ov'; ov.id = 'xShop';
    ov.innerHTML = '<div class="panel"><div class="ph"><div><h2 id="xsT"></h2><div class="sub" id="xsS"></div></div><div class="bal" id="xsB"></div><button class="x" id="xsX" aria-label="Close">×</button></div><div class="tabs" id="xsTabs"></div><div class="msg" id="xsM"></div><div class="grid" id="xsG"></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#xsX').onclick = () => this.close();
    ov.addEventListener('pointerdown', e => { if (e.target === ov) this.close(); });
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.isOpen) { this.close(); e.stopPropagation(); } }, true);
  }
  get isOpen() { return this.el.classList.contains('on'); }
  get balance() { return Math.floor(this.G.world.wallet.balance / 1000); }
  // cfg: { title, sub, items: [{ id, name, price, desc, icon, cat }], buy(item) -> string|false, label }
  open(cfg) {
    this.cfg = cfg; this.cat = 'All'; this.G.closeAll?.(); document.querySelectorAll('.ov.on').forEach(o => o.classList.remove('on'));
    this.el.querySelector('#xsT').textContent = cfg.title; this.el.querySelector('#xsS').textContent = cfg.sub || '';
    this.el.querySelector('#xsM').textContent = cfg.greeting || ''; this.G.ui?.hideDialog?.();
    this.render(); this.el.classList.add('on'); this.G.sound?.oneShot?.('chime', .3);
  }
  close() { this.el.classList.remove('on'); const f = this.cfg?.onClose; this.cfg = null; f?.(); }
  render() {
    const c = this.cfg; if (!c) return;
    this.el.querySelector('#xsB').textContent = fmt(this.balance);
    const cats = [...new Set(c.items.map(i => i.cat).filter(Boolean))], tabs = this.el.querySelector('#xsTabs'); tabs.innerHTML = '';
    if (cats.length > 1) for (const k of ['All', ...cats]) { const b = document.createElement('button'); b.textContent = k; b.className = k === this.cat ? 'on' : ''; b.onclick = () => { this.cat = k; this.render(); }; tabs.appendChild(b); }
    const g = this.el.querySelector('#xsG'); g.innerHTML = '';
    for (const it of c.items) {
      if (this.cat !== 'All' && it.cat !== this.cat) continue;
      const d = document.createElement('div'); d.className = 'it';
      d.innerHTML = `<div class="ic">${it.icon || '🛍️'}</div><h3></h3><p></p><div class="row"><span class="pr"></span><button></button></div>`;
      d.querySelector('h3').textContent = it.name; d.querySelector('p').textContent = it.desc || '';
      d.querySelector('.pr').textContent = it.price ? fmt(it.price) : 'Free';
      const b = d.querySelector('button'); b.textContent = it.label || c.label || 'Buy'; b.disabled = it.price > this.balance && !it.free;
      b.onclick = () => this.buy(it);
      g.appendChild(d);
    }
  }
  buy(it) {
    const c = this.cfg, W = this.G.world.wallet; if (!c) return;
    if (it.price > this.balance) { this.msg('Not enough money.', true); return; }
    const res = c.buy(it);
    if (res === false) return;
    if (it.price) W.debit(it.price * 1000, 'shop:' + it.id);
    this.msg(typeof res === 'string' ? res : 'Bought: ' + it.name, false); this.G.sound?.oneShot?.('chime', .5); this.G.dirty = true;
    if (c.closeAfter) this.close(); else this.render();
  }
  msg(t, bad) { const m = this.el.querySelector('#xsM'); m.textContent = t; m.style.color = bad ? '#e57373' : ''; }
}
