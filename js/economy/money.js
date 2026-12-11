// Money. The pasted systems count in old leones (SLL); the game shows New Leones (NLe 1 = SLL 1,000).
// This file was named in the paste but not included, so it is written here: a Wallet for townspeople,
// and the player's wallet, which reads and writes the money shown in the corner of the screen.

export function formatSLL(v) {
  const nle = v / 1000;
  return 'NLe ' + (Number.isInteger(nle) ? nle.toLocaleString() : nle.toFixed(2));
}

export class Wallet {
  constructor(balance = 0) { this._b = balance; this.history = []; }
  get balance() { return this._b; }
  set balance(v) { this._b = v; }
  credit(amount, why = '') { this.balance = this.balance + amount; this._log(amount, why); return true; }
  debit(amount, why = '') {
    if (amount > this.balance) return false;
    this.balance = this.balance - amount; this._log(-amount, why); return true;
  }
  _log(amount, why) { this.history.push({ amount, why, at: Date.now() }); if (this.history.length > 100) this.history.shift(); }
}

// the player's money lives in the saved settings as New Leones
export class PlayerWallet extends Wallet {
  constructor(S, onChange) { super(0); this.S = S; this.onChange = onChange; }
  get balance() { return Math.round(this.S.money * 1000); }
  set balance(v) { this.S.money = Math.round(v / 10) / 100; this.onChange?.(); }
}
