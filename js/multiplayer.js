import * as THREE from 'three';
import { Person } from './people.js';
import { Vehicle } from './vehicles.js?v=5';
import { Rng } from './util.js';

const endpointFor = () => {
  const q = new URLSearchParams(location.search);
  if (q.get('mp')) return q.get('mp');
  return location.protocol === 'https:' ? '/api/multiplayer' : `http://${location.hostname}:3001/api/multiplayer`;
};

export class Multiplayer {
  constructor(game) {
    this.game = game;
    this.endpoint = endpointFor();
    this.id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    this.remote = new Map();
    this.sendAt = 0;
    this.pollAt = 0;
    this.running = false;
    this.voiceEnabled = false;
    this.voiceStream = null;
    this.peers = new Map();
    this.voicePollAt = 0;
    this.voiceAudios = new Map();
    this.rideId = null; this.arr = 0; this.seenArr = new Map(); this.wasArrested = false; this.rng = new Rng(5);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.poll();
  }

  stop() {
    this.running = false;
    this.stopVoice();
  }

  async poll() {
    if (!this.running) return;
    try {
      const res = await fetch(`${this.endpoint}/poll?player=${encodeURIComponent(this.id)}`, { cache: 'no-store' });
      if (res.ok) {
        const players = await res.json();
        this._sync(players);
      }
    } catch {
      // The relay is optional; the local game continues if it is unavailable.
    }
    setTimeout(() => this.poll(), 650);
  }

  update(dt) {
    if (!this.running || !this.game.playing) return;
    const G = this.game, P = G.P;
    this.sendAt -= dt;
    if (this.sendAt <= 0) {
      if (this.inflight && performance.now() - this.inflight < 2500) return;
      this.sendAt = .15;
      const state = {
        id: this.id,
        name: G.you?.name || 'Player',
        x: P.x, z: P.z, y: P.y, heading: P.heading,
        speed: P.vehicle ? Math.abs(P.vehicle.speed) : 0,
        vehicle: P.vehicle?.type || null,
        look: G.you,
        bid: this._bid(), ride: this.rideId, arr: this.arr, voice: this.voiceEnabled,
        at: Date.now(),
      };
      this.inflight = performance.now();
      fetch(`${this.endpoint}/state`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      }).catch(() => {}).finally(() => { this.inflight = 0; });
    }
    this._arrestWatch();
    this._followDriver();
    for (const [id, r] of this.remote) {
      r.x += (r.tx - r.x) * Math.min(1, dt * 8);
      r.z += (r.tz - r.z) * Math.min(1, dt * 8);
      r.y += (r.ty - r.y) * Math.min(1, dt * 8);
      r.heading += Math.atan2(Math.sin(r.th - r.heading), Math.cos(r.th - r.heading)) * Math.min(1, dt * 8);
      this._showRemote(id, r, dt);
    }
  }

  // the building the local player is inside (the same key on every device), or null
  _bid() {
    const b = this.game.world?.room?.b; if (!b) return null;
    const lv = this.game.world.room.custom?.level || 0;
    return `${Math.round(b.x)},${Math.round(b.z)}`;
  }

  // draw one remote player: on foot, driving their own vehicle, or riding along in somebody's
  _showRemote(id, r, dt) {
    const G = this.game, me = G.P, g = r.person.group;
    const drv = r.ride ? (r.ride === this.id ? { x: me.x, z: me.z, y: me.y, heading: me.heading, mine: true } : this.remote.get(r.ride)) : null;
    // a vehicle exists while they drive
    const wantVeh = r.vehicle && !r.ride;
    if (wantVeh && (!r.veh || r.veh.type !== r.vehicle)) {
      r.veh?.dispose?.(); r.veh = null;
      try { r.veh = new Vehicle(G.scene, r.vehicle, r.x, r.z, r.heading, this.rng); r.veh.keep = true; } catch { r.veh = null; }
    }
    if (!wantVeh && r.veh) { r.veh.dispose?.(); r.veh = null; }
    if (r.veh) {
      r.veh.x = r.x; r.veh.z = r.z; r.veh.heading = r.heading; r.veh.speed = r.speed;
      r.veh.place?.(dt);
      g.position.set(r.x, r.veh.y, r.z); g.rotation.y = r.heading;
      r.person.pose(r.veh.spec.rider || 'idle', 0);
      if (r.arrow) r.arrow.rotation.y = 0;
      return;
    }
    if (drv) {                     // a passenger: sits where the driver is
      const hd = drv.heading || 0;
      g.position.set(drv.x + Math.cos(hd) * .5, (drv.y ?? r.y) + .2, drv.z - Math.sin(hd) * .5); g.rotation.y = hd;
      r.person.pose('idle', dt, 0);
      return;
    }
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.heading;
    if (r.arrow) r.arrow.rotation.y = r.heading;
    r.person.pose(r.speed > .35 ? 'walk' : 'idle', dt, r.speed);
  }

  remoteVehicles() { const a = []; for (const r of this.remote.values()) if (r.veh) a.push(r.veh); return a; }

  // nearest live player driving something with a free seat, close enough to climb in
  nearDriver() {
    const P = this.game.P; if (!this.running || P.vehicle || this.rideId) return null;
    let best = null, bd = 4.5;
    for (const [id, r] of this.remote) {
      if (!r.vehicle || r.ride || r.bid) continue;
      const d = Math.hypot(r.x - P.x, r.z - P.z);
      if (d < bd && r.speed < 3) { bd = d; best = { id, d, name: r.name || 'a friend' }; }
    }
    return best;
  }

  board(id) {
    const G = this.game, r = this.remote.get(id); if (!r) return;
    this.rideId = id; G.passenger = id;
    G.P.person.group.visible = false;
    G.ui?.notify(`You are riding with ${r.name || 'your friend'}. Press E to get off.`, 'good');
  }

  leave() {
    const G = this.game, P = G.P; if (!this.rideId) return;
    const r = this.remote.get(this.rideId);
    this.rodeWith = { id: this.rideId, at: performance.now() };
    this.rideId = null; G.passenger = null;
    P.person.group.visible = true;
    if (r) { P.x = r.x + Math.cos(r.heading) * 2.2; P.z = r.z - Math.sin(r.heading) * 2.2; }
    P.vehicle = null;
  }

  _followDriver() {
    if (!this.rideId) return;
    const G = this.game, P = G.P, r = this.remote.get(this.rideId);
    if (!r || !r.vehicle || G.P.vehicle) { this.leave(); return; }
    P.x = r.x; P.z = r.z; P.y = r.veh?.y ?? r.y; P.heading = r.heading;
    P.person.group.position.set(P.x, P.y, P.z);
  }

  // when the police catch one of you, whoever is with you in the car, in the house or just beside you is caught too
  _arrestWatch() {
    const G = this.game, w = G.world, pol = G.police; if (!w || !pol) return;
    const now = !!(pol.arrest || w.jail);
    if (now && !this.wasArrested && !this._fromPartner) this.arr = Date.now();
    if (!now) this._fromPartner = false;
    this.wasArrested = now;
    for (const [id, r] of this.remote) {
      if (!this.seenArr.has(id)) { this.seenArr.set(id, r.arr || 0); continue; }
      if (!r.arr || this.seenArr.get(id) === r.arr) continue;
      this.seenArr.set(id, r.arr);
      if (now) continue;
      const P = G.P, near = Math.hypot(r.x - P.x, r.z - P.z) < 30, together = this.rideId === id || (this.rodeWith?.id === id && performance.now() - this.rodeWith.at < 15000) || r.ride === this.id || (r.bid && r.bid === this._bid());
      if (near || together) this._arrestMe(id, r);
    }
  }

  _arrestMe(id, r) {
    const G = this.game, w = G.world, pol = G.police, P = G.P;
    this._fromPartner = true;
    if (this.rideId) this.leave();
    G.ui?.notify(`${r.name || 'Your friend'} was caught by the police. You are arrested too!`, 'warn');
    if (!w.crimes.wantedStars) w.crimes.raise(1, 'accomplice');
    let best = null, bd = Infinity;
    for (const o of pol.officers || []) { if (o.dead) continue; const d = Math.hypot(o.x - P.x, o.z - P.z); if (d < bd) { bd = d; best = o; } }
    if (best && !w.room) { pol.startArrest(best); return; }
    let st = null; bd = Infinity;
    for (const e of w.enterables || []) if (e.kind === 'police') { const d = Math.hypot(e.door.x - P.x, e.door.z - P.z); if (d < bd) { bd = d; st = e; } }
    w.crimes.jail(st, Math.max(1, w.crimes.wantedStars));
  }

  async startVoice() {
      if (this.voiceEnabled) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        this.game.ui?.notify('Voice chat is not supported by this browser.', 'warn');
        return;
      }
      try {
        this.voiceStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        this.voiceEnabled = true;
        this.game.ui?.notify('Microphone on — nearby live players can hear you.', 'good');
        for (const id of this.remote.keys()) if (this.id < id) this._createOffer(id);
        this._pollVoice();
      } catch {
        this.game.ui?.notify('Microphone permission was not granted.', 'warn');
      }
    }

    stopVoice() {
      this.voiceEnabled = false;
      this.voiceStream?.getTracks().forEach(t => t.stop());
      this.voiceStream = null;
      for (const pc of this.peers.values()) pc.close();
      this.peers.clear();
      for (const audio of this.voiceAudios.values()) { audio.pause(); audio.srcObject = null; }
      this.voiceAudios.clear();
    }

    toggleVoice() {
      if (this.voiceEnabled) this.stopVoice(); else this.startVoice();
    }

    _ensurePeer(id) {
      if (this.peers.has(id)) return this.peers.get(id);
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      if (this.voiceStream) for (const track of this.voiceStream.getTracks()) pc.addTrack(track, this.voiceStream);
      pc.onicecandidate = e => {
        if (e.candidate) this._sendVoiceSignal(id, 'candidate', e.candidate.toJSON());
      };
      pc.ontrack = e => {
        const audio = new Audio();
        audio.srcObject = e.streams[0];
        audio.autoplay = true;
        audio.play().catch(() => {});
        this.voiceAudios.set(id, audio);
      };
      this.peers.set(id, pc);
      return pc;
    }

    async _createOffer(id) {
      const pc = this._ensurePeer(id);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this._sendVoiceSignal(id, 'offer', offer);
    }

    async _handleVoiceSignal(signal) {
      const id = signal.from;
      if (!id || !this.voiceEnabled) return;
      const pc = this._ensurePeer(id);
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.data));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this._sendVoiceSignal(id, 'answer', answer);
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.data));
      } else if (signal.type === 'candidate' && signal.data) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.data)).catch(() => {});
      }
    }

    _sendVoiceSignal(to, type, data) {
      fetch(`${this.endpoint}/voice`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: this.id, to, type, data }),
        keepalive: true,
      }).catch(() => {});
    }

    async _pollVoice() {
      if (!this.voiceEnabled) return;
      try {
        const res = await fetch(`${this.endpoint}/voice/poll?player=${encodeURIComponent(this.id)}`, { cache: 'no-store' });
        if (res.ok) {
          const signals = await res.json();
          for (const signal of signals) await this._handleVoiceSignal(signal);
        }
      } catch {
        // Voice signaling is optional.
      }
      setTimeout(() => this._pollVoice(), 400);
    }
  _sync(players) {
    const seen = new Set();
    for (const p of players) {
      if (!p?.id || p.id === this.id) continue;
      seen.add(p.id);
      let r = this.remote.get(p.id);
      if (!r) {
        const person = new Person(p.look || { name: p.name || 'Player', fem: false, skin: '#5a3622', top: 'tee', lower: 'jeans', hair: 'short', height: 1 }, { atlas: 256, cast: true });
        this.game.scene.add(person.group);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(.24, .72, 3), new THREE.MeshBasicMaterial({ color: 0xff3131, depthTest: false }));
        arrow.position.y = 3.1; arrow.rotation.x = Math.PI; arrow.renderOrder = 10;
        person.group.add(arrow);
        r = { person, arrow, x: p.x || 0, z: p.z || 0, y: p.y || 0, heading: p.heading || 0, tx: p.x || 0, tz: p.z || 0, ty: p.y || 0, th: p.heading || 0, speed: 0 };
        this.remote.set(p.id, r);
        if (this.voiceEnabled && this.id < p.id) this._createOffer(p.id);
      }
      r.tx = p.x || 0; r.tz = p.z || 0; r.ty = p.y || 0; r.th = p.heading || 0; r.speed = p.speed || 0;
      r.vehicle = p.vehicle || null; r.ride = p.ride || null; r.bid = p.bid || null; r.arr = p.arr || 0; r.name = p.name; r.voice = !!p.voice;
    }
    for (const [id, r] of this.remote) {
      if (seen.has(id)) continue;
      if (this.rideId === id) this.leave();
      r.veh?.dispose?.(); r.person.dispose(); this.remote.delete(id);
    }
  }
}
