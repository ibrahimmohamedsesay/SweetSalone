// The player's hunger and tiredness (named in the paste but not included, so written here).
// Hunger grows over about 16 game hours and tiredness over about 20 (one game hour is one real minute).
// Eat at a market stall; sleep at a guest house. Very hungry or exhausted, you can't run as fast.
export class PlayerStats {
  constructor(saved = {}) {
    this.hunger = saved.hunger ?? 0.25;
    this.fatigue = saved.fatigue ?? 0.15;
    this.hp = 1;
    this._warned = { hunger: 0, fatigue: 0 };
  }
  tick(dt, { running = false, driving = false } = {}) {
    this.hunger = Math.min(1, this.hunger + dt / 960 * (running ? 1.6 : 1));
    this.fatigue = Math.min(1, this.fatigue + dt / 1200 * (running ? 2 : driving ? 0.7 : 1));
  }
  get runFactor() { return this.hunger > 0.95 || this.fatigue > 0.95 ? 0.7 : 1; }
  // a reminder at most every 90 seconds once a need is high
  reminder(now) {
    if (this.hunger > 0.8 && now - this._warned.hunger > 90) { this._warned.hunger = now; return "You're hungry. Buy food at a market stall (look for the umbrellas)."; }
    if (this.fatigue > 0.85 && now - this._warned.fatigue > 90) { this._warned.fatigue = now; return "You're tired. Rest at a guest house."; }
    return null;
  }
  toJSON() { return { hunger: +this.hunger.toFixed(3), fatigue: +this.fatigue.toFixed(3) }; }
}
