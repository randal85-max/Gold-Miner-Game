/* ===== profile.js : economy, shop, progression, achievements and saving. No DOM. ===== */
GM.SHOP = [
  { id: 'dynamite', name: 'Dynamite', kind: 'item', prices: [300], max: 9, desc: 'Blow up whatever is on your claw so it comes back fast. Key: D' },
  { id: 'strength', name: 'Strength Upgrade', kind: 'upgrade', prices: [1000, 3000, 7000, 14000, 25000], max: 5, desc: 'Permanent: pull loads 18% faster per level.' },
  { id: 'luck', name: 'Lucky Charm', kind: 'upgrade', prices: [1500, 6000, 18000], max: 3, desc: 'Permanent: fewer rocks, more treasure, richer mystery bags.' },
  { id: 'detector', name: 'Diamond Detector', kind: 'upgrade', prices: [1200, 4000, 12000], max: 3, desc: 'Permanent: highlights diamonds and gems near your aim. Level 3 shows all of them.' },
  { id: 'extraTime', name: 'Extra Time', kind: 'item', prices: [500], max: 2, desc: 'Adds 15 seconds to the next level.' },
  { id: 'potion', name: 'Strength Potion', kind: 'item', prices: [450], max: 9, desc: '12 seconds of much faster mining. Key: S' },
  { id: 'bomb', name: 'Bomb', kind: 'item', prices: [600], max: 9, desc: 'Thrown along your aim: clears rocks, silver and junk nearby. Key: B' }
];

GM.CHARACTERS = [
  { id: 'pete', name: 'Old Pete', perk: 'A steady veteran. No perk.', how: 'Available from the start', test: () => true },
  { id: 'dana', name: 'Dynamite Dana', perk: 'Starts each run with 2 dynamite.', how: 'Reach level 4', test: p => p.stats.highestLevel >= 4 },
  { id: 'lou', name: 'Lucky Lou', perk: '+1 luck on every level.', how: 'Collect 10 diamonds', test: p => p.stats.diamonds >= 10 },
  { id: 'ike', name: 'Iron Ike', perk: 'Pulls 15% faster.', how: 'Earn $25,000 in total', test: p => p.stats.lifetime >= 25000 }
];

GM.ACHIEVEMENTS = [
  { id: 'first', name: 'First Strike', desc: 'Collect your first object', test: (p) => p.stats.objects >= 1 },
  { id: 'hundred', name: 'Hoarder', desc: 'Collect 100 objects', test: p => p.stats.objects >= 100 },
  { id: 'diamond', name: 'Sparkle', desc: 'Collect a diamond', test: p => p.stats.diamonds >= 1 },
  { id: 'rare', name: 'Once in a Lifetime', desc: 'Find a rare diamond', test: p => p.stats.rare >= 1 },
  { id: 'giant', name: 'Heavy Lifter', desc: 'Haul up a giant nugget', test: p => p.stats.giants >= 1 },
  { id: 'chest', name: 'Treasure Hunter', desc: 'Dig up a treasure chest', test: p => p.stats.chests >= 1 },
  { id: 'combo', name: 'On a Roll', desc: 'Reach a x5 combo', test: p => p.stats.bestCombo >= 5 },
  { id: 'l5', name: 'Prospector', desc: 'Reach level 5', test: p => p.stats.highestLevel >= 5 },
  { id: 'l10', name: 'Mine Boss', desc: 'Reach level 10', test: p => p.stats.highestLevel >= 10 },
  { id: 'l15', name: 'Gold Rush Legend', desc: 'Complete level 15', test: p => p.stats.levelsWon15 >= 1 },
  { id: 'rich', name: 'Tycoon', desc: 'Earn $50,000 in total', test: p => p.stats.lifetime >= 50000 },
  { id: 'shopper', name: 'Well Equipped', desc: 'Buy 5 things in the shop', test: p => p.stats.purchases >= 5 }
];

GM.defaultProfile = () => ({
  version: 1, savedAt: 0,
  stats: { lifetime: 0, highestLevel: 1, objects: 0, bestScore: 0, diamonds: 0, rare: 0, giants: 0, chests: 0, bestCombo: 0, purchases: 0, levelsWon15: 0 },
  highScores: [], achievements: {}, character: 'pete',
  daily: { last: '', streak: 0 }, gift: { cash: 0, dynamite: 0 },
  settings: { music: true, sfx: true, volume: 0.7, shake: true },
  run: null
});

/* Accept anything from storage and return a safe, complete profile. */
GM.sanitize = function (raw) {
  const d = GM.defaultProfile();
  if (!raw || typeof raw !== 'object') return d;
  const num = (v, def, lo, hi) => (typeof v === 'number' && isFinite(v)) ? Math.min(hi === undefined ? 1e12 : hi, Math.max(lo === undefined ? 0 : lo, v)) : def;
  d.savedAt = num(raw.savedAt, 0, 0, 1e15);
  for (const k in d.stats) d.stats[k] = Math.floor(num(raw.stats && raw.stats[k], d.stats[k]));
  if (Array.isArray(raw.highScores)) {
    d.highScores = raw.highScores.filter(h => h && typeof h.score === 'number' && isFinite(h.score))
      .map(h => ({ score: Math.floor(num(h.score, 0)), level: Math.floor(num(h.level, 1, 1, 9999)), date: String(h.date || '').slice(0, 10).replace(/[^0-9-]/g, ''), id: num(h.id, 0, 0, 1e15) }))
      .sort((a, b) => b.score - a.score).slice(0, 10);
  }
  if (raw.achievements && typeof raw.achievements === 'object') for (const a of GM.ACHIEVEMENTS) if (raw.achievements[a.id]) d.achievements[a.id] = true;
  if (GM.CHARACTERS.some(c => c.id === raw.character)) d.character = raw.character;
  if (raw.daily) d.daily = { last: String(raw.daily.last || ''), streak: Math.floor(num(raw.daily.streak, 0)) };
  if (raw.gift) d.gift = { cash: Math.floor(num(raw.gift.cash, 0)), dynamite: Math.floor(num(raw.gift.dynamite, 0, 0, 9)) };
  if (raw.settings) {
    for (const k of ['music', 'sfx', 'shake']) if (typeof raw.settings[k] === 'boolean') d.settings[k] = raw.settings[k];
    d.settings.volume = num(raw.settings.volume, 0.7, 0, 1);
  }
  const r = raw.run;
  if (r && typeof r === 'object' && typeof r.level === 'number') {
    const run = GM.newRun(d);
    run.level = Math.floor(num(r.level, 1, 1, 9999));
    for (const k of ['wallet', 'score', 'goldTotal', 'levelsDone', 'objects']) run[k] = Math.floor(num(r[k], 0));
    for (const it of GM.SHOP) {
      const bag = it.kind === 'item' ? run.inv : run.up;
      const src = it.kind === 'item' ? r.inv : r.up;
      bag[it.id] = Math.floor(num(src && src[it.id], 0, 0, it.max));
    }
    run.atShop = !!r.atShop;
    run.lastBonus = !!r.lastBonus;
    run.bonusPending = !!r.bonusPending;
    d.run = run;
  }
  return d;
};

GM.newRun = function (profile) {
  const run = {
    level: 1, wallet: 0, score: 0, goldTotal: 0, levelsDone: 0, objects: 0,
    inv: { dynamite: 1, potion: 0, bomb: 0, extraTime: 0 },
    up: { strength: 0, luck: 0, detector: 0 }, atShop: false, lastBonus: false, bonusPending: false
  };
  if (profile && profile.character === 'dana') run.inv.dynamite += 2;
  return run;
};

GM.applyGift = function (profile) {
  if (!profile.run) return;
  profile.run.wallet += profile.gift.cash;
  profile.run.inv.dynamite = Math.min(9, profile.run.inv.dynamite + profile.gift.dynamite);
  profile.gift = { cash: 0, dynamite: 0 };
};

GM.price = function (run, id) {
  const it = GM.SHOP.find(s => s.id === id);
  const owned = it.kind === 'item' ? run.inv[id] : run.up[id];
  if (owned >= it.max) return null;
  return it.kind === 'item' ? it.prices[0] : it.prices[owned];
};

GM.buy = function (profile, id) {
  const run = profile.run;
  if (!run) return false;
  const price = GM.price(run, id);
  if (price === null || run.wallet < price) return false;
  const it = GM.SHOP.find(s => s.id === id);
  run.wallet -= price;
  if (it.kind === 'item') run.inv[id]++; else run.up[id]++;
  profile.stats.purchases++;
  return true;
};

GM.perksFor = function (profile) {
  const run = profile.run, c = profile.character;
  return {
    strength: run.up.strength,
    luck: Math.min(3, run.up.luck + (c === 'lou' ? 1 : 0)),
    detector: run.up.detector,
    pullBonus: c === 'ike' ? 0.15 : 0,
    extraTime: run.bonusPending ? 0 : run.inv.extraTime * 15
  };
};

GM.recordCollect = function (profile, ev) {
  const s = profile.stats;
  s.objects++;
  s.lifetime += ev.value + ev.bonus;
  const t = ev.item.type;
  if (t === 'diamond' || t === 'mole' || t === 'rareDiamond' || (t === 'bag' && ev.rare)) s.diamonds++;
  if (ev.rare) s.rare++;
  if (t === 'giantGold') s.giants++;
  if (t === 'chest') s.chests++;
  s.bestCombo = Math.max(s.bestCombo, ev.combo);
};

GM.checkAchievements = function (profile) {
  const fresh = [];
  for (const a of GM.ACHIEVEMENTS) if (!profile.achievements[a.id] && a.test(profile)) { profile.achievements[a.id] = true; fresh.push(a); }
  return fresh;
};

GM.addHighScore = function (profile, score, level, date, id) {
  if (score <= 0) return -1;
  const entry = { score, level, date, id };
  profile.highScores.push(entry);
  profile.highScores.sort((a, b) => b.score - a.score);
  profile.highScores = profile.highScores.slice(0, 10);
  profile.stats.bestScore = Math.max(profile.stats.bestScore, score);
  return profile.highScores.indexOf(entry);
};

/* Money from a finished level goes to the wallet and the score. Returns true if the run continues. */
GM.settleLevel = function (profile, result, rand) {
  const run = profile.run;
  if (!result.bonusLevel) run.inv.extraTime = 0;
  run.objects += result.collected;
  const earned = result.money + result.bonusTotal;
  run.score += earned;
  run.goldTotal += result.goldMoney;
  profile.stats.lifetime += result.bonusTotal;
  profile.stats.bestScore = Math.max(profile.stats.bestScore, run.score);
  if (!result.won) return false;
  run.wallet += earned;
  if (result.bonusLevel) { run.lastBonus = true; run.bonusPending = false; }
  else {
    run.levelsDone++;
    if (result.level === 15) profile.stats.levelsWon15++;
    run.level++;
    run.bonusPending = !run.lastBonus && run.level > 2 && (rand || Math.random)() < 0.2;
    run.lastBonus = false;
  }
  profile.stats.highestLevel = Math.max(profile.stats.highestLevel, run.level);
  return true;
};

GM.dayString = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

GM.dailyAvailable = (profile, now) => GM.dayString(now) > profile.daily.last;

GM.claimDaily = function (profile, now) {
  if (!GM.dailyAvailable(profile, now)) return null;
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  profile.daily.streak = profile.daily.last === GM.dayString(y) ? profile.daily.streak + 1 : 1;
  profile.daily.last = GM.dayString(now);
  const day = Math.min(7, profile.daily.streak);
  const reward = { cash: 200 + day * 100, dynamite: day >= 3 ? 1 : 0, streak: profile.daily.streak };
  profile.gift.cash += reward.cash;
  profile.gift.dynamite = Math.min(9, profile.gift.dynamite + reward.dynamite);
  GM.applyGift(profile);
  return reward;
};
