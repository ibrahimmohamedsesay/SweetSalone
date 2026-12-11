// Krio and Sierra Leonean English small talk: greetings by time of day, topics by weather, job and trust.
const GREETINGS = {
  morning:   ['Good morning', 'Morning-o', 'How you sleep?', 'A wekin?'],
  afternoon: ['How di body?', 'Good afternoon', 'Weh yu dey go?', 'How now?'],
  evening:   ['Good evening', 'How di day bin go?', 'Weh yu dey do?'],
  night:     ['You still dey up?', 'Good night', 'Wetin happen?'],
};

const TOPICS = {
  hot:      ['This sun too hot today.', 'The heat strong, eh.', 'I need water, this sun no joke.'],
  rain:     ['Rain coming, I think.', 'You see the cloud? Rain dey come.', 'The road go muddy today.'],
  fish:     ['Fish cheap today at Big Market.', 'I buy fish this morning, fresh.'],
  price:    ['The price of rice don go up again.', 'Everything expensive now, God help us.'],
  new:      ['You new here?', 'I no see you before.', 'You just come?'],
  friend:   ['Ah, my friend!', 'You welcome-o.', 'We go talk small.'],
  hostile:  ['I no want talk with you.', 'Move from here.', 'You no good.'],
  news:     ['You hear the news?', 'Something happen yesterday, you hear?'],
  praise:   ['You looking fine today.', 'You get good heart.', 'God bless you.'],
};

const RESPONSES = {
  neutral:  ['Yes, how?', 'Fine-o, thank God.', 'We dey.', 'How yourself?'],
  unsure:   ['Ah... I think so.', 'Maybe, maybe not.', 'I no know well.'],
};

export function chooseGreeting(hour) {
  const phase = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
  return pick(GREETINGS[phase]);
}

export function generateLine(npc, env, listenerId = 'player') {
  const trust = npc.relationships.score(listenerId);
  if (trust < -0.4) return pick(RESPONSES.unsure);
  const parts = [];
  const recentGreet = npc._lastGreetTo !== undefined && env.time - npc._lastGreetTo < 600;
  if (!recentGreet && Math.random() < 0.7) {
    parts.push(chooseGreeting(env.hour));
    npc._lastGreetTo = env.time;
  }
  const topic = chooseTopic(npc, env, trust);
  if (topic) parts.push(topic);
  return parts.map(p => /[.!?]$/.test(p) ? p : p + '.').join(' ') || 'Hmm.';
}

export function chooseTopic(npc, env, trust) {
  const hour = env.hour;
  const rain = (env.weather?.rain ?? 0) > 0.3;
  const cands = [];
  if (rain) cands.push('rain', 'rain', 'rain');
  else if (hour > 10 && hour < 16) cands.push('hot', 'hot');
  if (npc.job?.kind === 'market') cands.push('fish', 'price', 'price');
  if (npc.occupation?.topics) for (const t of npc.occupation.topics) if (TOPICS[t]) cands.push(t);
  if (trust > 0.4) cands.push('friend', 'praise', 'praise');
  else if (trust < -0.3) cands.push('hostile', 'hostile');
  else if (npc.memory.recent('saw_player', 300, env.time).length < 2) cands.push('new');
  cands.push('news');
  const topic = cands[Math.floor(Math.random() * cands.length)];
  const pool = TOPICS[topic];
  return pool ? pick(pool) : null;
}

export function respondToQuestion(npc, question, env) {
  const q = question.toLowerCase();
  if (q.includes('name')) return `My name na ${npc.name}.`;
  if (npc.relationships.score('player') < -0.3) return 'I no want talk.';
  return chooseTopic(npc, env, 0) || pick(RESPONSES.unsure);
}

function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
