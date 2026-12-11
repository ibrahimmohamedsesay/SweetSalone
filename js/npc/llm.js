// Optional AI chat for townspeople. Off by default: there is no chat server in the game. With your own server
// at /api/chat (see vite.config.js), set enabled: true in js/world/index.js. Without it, written lines are used.
const cache = new Map();
const CACHE_MAX = 500;
const RATE = { maxPerMin: 20, window: [] };

export class LLMClient {
  constructor(cfg = {}) {
    this.endpoint = cfg.endpoint || '/api/chat';
    this.model = cfg.model || 'gpt-4o-mini';
    this.temperature = cfg.temperature ?? 0.85;
    this.maxTokens = cfg.maxTokens ?? 80;
    this.enabled = cfg.enabled ?? true;
    this.rateLimitPerMin = cfg.rateLimitPerMin ?? RATE.maxPerMin;
    this.queue = Promise.resolve();
  }

  _rateOK() {
    const now = performance.now();
    RATE.window = RATE.window.filter(t => now - t < 60000);
    return RATE.window.length < this.rateLimitPerMin;
  }
  _rateMark() { RATE.window.push(performance.now()); }

  async chat(npc, player, env, intent = 'greet') {
    if (!this.enabled) return this._fallback(npc, intent);
    if (!this._rateOK()) return this._fallback(npc, intent);
    const key = this._cacheKey(npc, player, env, intent);
    if (cache.has(key)) return cache.get(key);
    const prompt = this._buildPrompt(npc, player, env, intent);
    try {
      this.queue = this.queue.then(async () => {
        const res = await fetch(this.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: this.model,
            temperature: this.temperature,
            max_tokens: this.maxTokens,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!res.ok) throw new Error(`LLM ${res.status}`);
        const data = await res.json();
        const text = (data.choices?.[0]?.message?.content || data.content?.[0]?.text || '').trim().replace(/^["']|["']$/g, '');
        return text || this._fallback(npc, intent);
      });
      const reply = await this.queue;
      this._rateMark();
      this._cacheSet(key, reply);
      return reply;
    } catch (e) {
      return this._fallback(npc, intent);
    }
  }

  _buildPrompt(npc, player, env, intent) {
    const mem = npc.memory.events.slice(-3).map(e => e.kind).join(', ');
    const trust = npc.relationships.score('player');
    const trustDesc = trust > 0.4 ? 'friendly' : trust < -0.3 ? 'hostile' : 'neutral';
    const hour = Math.floor(env.hour);
    const timeDesc = hour < 6 ? 'late night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 20 ? 'evening' : 'night';
    const activity = npc.currentActivity || 'walking';
    return `You are ${npc.name}, a ${npc.occupation?.name || 'citizen'} in ${env.district || 'Freetown'}, Sierra Leone.
Personality: ${npc.traits.sociability > 0.6 ? 'outgoing' : 'reserved'}, ${npc.traits.curiosity > 0.5 ? 'curious' : 'focused'}.
Trust toward this person: ${trustDesc}.
Time: ${timeDesc}. Currently: ${activity}.
Recent memories: ${mem || 'first meeting'}.
Situation: ${intent === 'greet' ? 'They just walked up to me.' : intent === 'question' ? 'They asked a question.' : 'They are nearby.'}
Reply as ${npc.name} would, in ≤25 words. If trust is high, sprinkle natural Sierra Leonean English/Krio. Never explain who you are. Never break character.`;
  }

  _cacheKey(npc, player, env, intent) {
    return `${npc.id}|${npc.relationships.score('player').toFixed(1)}|${Math.floor(env.hour / 3)}|${intent}|${npc.currentActivity}`;
  }
  _cacheSet(k, v) { if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); cache.set(k, v); }

  _fallback(npc, intent) {
    if (intent === 'question') return 'Hmm... I no know well.';
    const trust = npc.relationships.score('player');
    if (trust < -0.3) return 'I no want talk with you.';
    if (trust > 0.4) return `Ah, my friend! How di body?`;
    return ['Yes, how?', 'Fine-o, thank God.', 'We dey.'][Math.floor(Math.random() * 3)];
  }
}

const SYSTEM_PROMPT = `You are a character NPC in a Sierra Leone life simulation game. Reply only as the character, briefly and naturally. Use Sierra Leonean English and occasional Krio phrasing. Never break character or explain. Keep replies under 25 words.`;
