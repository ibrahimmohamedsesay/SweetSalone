import * as THREE from 'three';
import { Person } from './people.js';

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
      this.sendAt = .12;
      const state = {
        id: this.id,
        name: G.you?.name || 'Player',
        x: P.x, z: P.z, y: P.y, heading: P.heading,
        speed: P.vehicle ? Math.abs(P.vehicle.speed) : 0,
        vehicle: P.vehicle?.type || null,
        look: G.you,
        at: Date.now(),
      };
      fetch(`${this.endpoint}/state`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state), keepalive: true,
      }).catch(() => {});
    }
    for (const r of this.remote.values()) {
      r.x += (r.tx - r.x) * Math.min(1, dt * 8);
      r.z += (r.tz - r.z) * Math.min(1, dt * 8);
      r.y += (r.ty - r.y) * Math.min(1, dt * 8);
      r.heading += Math.atan2(Math.sin(r.th - r.heading), Math.cos(r.th - r.heading)) * Math.min(1, dt * 8);
      r.person.group.position.set(r.x, r.y, r.z);
      r.person.group.rotation.y = r.heading;
      if (r.arrow) r.arrow.rotation.y = r.heading;
      r.person.pose(r.speed > .35 ? 'walk' : 'idle', dt, r.speed);
    }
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
    }
    for (const [id, r] of this.remote) {
      if (seen.has(id)) continue;
      r.person.dispose(); this.remote.delete(id);
    }
  }
}
