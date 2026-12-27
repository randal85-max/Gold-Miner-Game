/* ===== core.js : rules and simulation. No DOM here, so it can be tested headlessly. ===== */
const GM = {};

GM.TYPES = {
  smallGold:  { name: 'Small Gold',  value: 100,  weight: 1.3, r: 14, kind: 'gold' },
  medGold:    { name: 'Medium Gold', value: 250,  weight: 2.2, r: 22, kind: 'gold' },
  largeGold:  { name: 'Large Gold',  value: 500,  weight: 3.8, r: 32, kind: 'gold' },
  giantGold:  { name: 'Giant Gold',  value: 1000, weight: 6.0, r: 47, kind: 'gold' },
  diamond:    { name: 'Diamond',     value: 1500, weight: 1.1, r: 13, kind: 'gem' },
  emerald:    { name: 'Emerald',     value: 2000, weight: 1.2, r: 14, kind: 'gem' },
  ruby:       { name: 'Ruby',        value: 2500, weight: 1.3, r: 15, kind: 'gem' },
  rareDiamond:{ name: 'Rare Diamond',value: 3500, weight: 1.4, r: 17, kind: 'gem' },
  silver:     { name: 'Silver',      value: 50,   weight: 2.2, r: 20, kind: 'silver' },
  bag:        { name: 'Mystery Bag', value: 0,    weight: 2.0, r: 21, kind: 'bag' },
  chest:      { name: 'Treasure Chest', value: 1200, weight: 4.0, r: 27, kind: 'chest' },
  rock:       { name: 'Rock',        value: 10,   weight: 6.5, r: 30, kind: 'rock' },
  bone:       { name: 'Old Bone',    value: 7,    weight: 1.6, r: 17, kind: 'junk' },
  skull:      { name: 'Skull',       value: 20,   weight: 2.4, r: 19, kind: 'junk' },
  barrel:     { name: 'TNT Barrel',  value: 0,    weight: 1,   r: 23, kind: 'barrel' },
  mole:       { name: 'Diamond Mole',value: 1600, weight: 1.8, r: 20, kind: 'mole' }
};

GM.TARGETS = [650, 1200, 2000, 3000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000, 10000];
GM.LEVEL_TIME = 60;
GM.BONUS_TIME = 30;
GM.MAX_ANGLE = 1.30;            // radians either side of straight down
GM.EXTEND_SPEED = 620;          // px/s
GM.PULL_SPEED = 560;            // px/s for weight 1
GM.EMPTY_SPEED = 780;

GM.levelTarget = n => n <= 15 ? GM.TARGETS[n - 1] : Math.min(14000, 10000 + (n - 15) * 400);

GM.ENVIRONMENTS = [
  { id: 'desert', name: 'Golden Desert' }, { id: 'canyon', name: 'Red Canyon' },
  { id: 'frost', name: 'Frozen Peaks' }, { id: 'night', name: 'Midnight Mesa' },
  { id: 'lava', name: 'Volcanic Depths' }
];
GM.envFor = n => GM.ENVIRONMENTS[Math.floor((n - 1) / 3) % GM.ENVIRONMENTS.length];

GM.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

GM.layout = portrait => portrait
  ? { W: 600, H: 900, px: 300, py: 138, ground: 160 }
  : { W: 960, H: 600, px: 480, py: 128, ground: 150 };

/* ---------- level generation ---------- */
GM.canPlace = function (objs, x, y, r, L) {
  if (x - r < 8 || x + r > L.W - 8 || y - r < L.ground + 34 || y + r > L.H - 8) return false;
  const ang = Math.atan2(x - L.px, y - L.py);
  if (Math.abs(ang) > GM.MAX_ANGLE - 0.07) return false;
  return objs.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 7);
};

GM.generateLevel = function (level, opts) {
  opts = opts || {};
  const rand = GM.rng(opts.seed === undefined ? (Math.random() * 4294967296) : opts.seed);
  const L = GM.layout(!!opts.portrait);
  const luck = opts.luck || 0;
  const bonus = !!opts.bonus;
  const target = bonus ? 0 : GM.levelTarget(level);
  const objs = [];
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));

  function add(type, deep) {
    const T = GM.TYPES[type];
    const scale = type === 'rock' ? 0.8 + rand() * 0.45 : 1;
    const r = T.r * scale;
    const top = L.ground + 34 + r;
    const minY = top + (L.H - 8 - r - top) * (deep || 0);
    for (let tries = 0; tries < 500; tries++) {
      const x = r + 8 + rand() * (L.W - 2 * r - 16);
      const y = (tries < 300 ? minY : top) + rand() * (L.H - 8 - r - (tries < 300 ? minY : top));
      if (!GM.canPlace(objs, x, y, r, L)) continue;
      const o = { id: objs.length + 1, type, x, y, r, value: T.value, weight: T.weight * scale, seed: int(1, 1e9), vx: 0, hidden: false };
      if (type === 'bag') { o.weight = 1.2 + rand() * 4; }
      if (type === 'chest') { o.hidden = true; o.value = 800 + int(0, 8) * 100 + (level > 9 ? 500 : 0); }
      if (type === 'mole') { o.vx = (rand() < 0.5 ? -1 : 1) * (40 + Math.min(50, level * 3)); }
      objs.push(o);
      return o;
    }
    return null;
  }

  if (bonus) {
    for (let i = 0; i < 3; i++) add('giantGold', 0.45);
    for (let i = 0; i < 5; i++) add('diamond', 0.3);
    for (let i = 0; i < 6; i++) add('largeGold', 0.15);
    for (let i = 0; i < 8; i++) add('medGold', 0);
    for (let i = 0; i < 3; i++) add('bag', 0.1);
    add('chest', 0.5);
  } else {
    // Valuables first so there is always room for them.
    const giants = level === 1 ? 0 : Math.min(3, 1 + Math.floor(level / 6));
    for (let i = 0; i < giants; i++) add('giantGold', 0.55);
    const larges = level === 1 ? 1 : 2 + (level > 3 ? 1 : 0) + (level > 8 ? 1 : 0);
    for (let i = 0; i < larges; i++) add('largeGold', 0.3);
    const diamonds = (level === 1 ? 0 : Math.min(6, 1 + Math.floor((level - 1) / 3))) + (rand() < luck * 0.3 ? 1 : 0);
    for (let i = 0; i < diamonds; i++) add('diamond', 0.45);
    if (level >= 7) for (let i = 0; i < 1 + (level > 11 ? 1 : 0); i++) add('emerald', 0.55);
    if (level >= 10) for (let i = 0; i < 1 + (level > 13 ? 1 : 0); i++) add('ruby', 0.65);
    if (level >= 4 && rand() < 0.10 + luck * 0.08) add('rareDiamond', 0.75);
    if (level >= 3 && rand() < 0.35 + luck * 0.15) add('chest', 0.6);
    for (let i = 0; i < (level === 1 ? 3 : 4 + (level > 6 ? 1 : 0)); i++) add('medGold', 0.1);
    for (let i = 0; i < 5 + luck; i++) add('smallGold', 0);
    for (let i = 0; i < int(1, 2) + (luck > 1 ? 1 : 0); i++) add('bag', 0.15);
    if (level >= 6) for (let i = 0; i < 1 + (level > 10 ? 1 : 0); i++) add('mole', 0.25);

    // Guarantee the target is comfortably reachable.
    let total = objs.reduce((s, o) => s + o.value, 0);
    for (let guard = 0; guard < 60 && total < target * 2.4 + 600; guard++) {
      const o = add(level >= 6 && rand() < 0.45 ? 'diamond' : (rand() < 0.5 ? 'largeGold' : 'medGold'), 0.2);
      if (o) total += o.value;
    }
    // Obstacles. Lucky Charm removes some of them.
    const rocks = Math.max(2, 3 + Math.floor(level * 0.55) - luck);
    for (let i = 0; i < Math.min(rocks, 11); i++) add('rock', 0.1);
    for (let i = 0; i < 2; i++) add('silver', 0);
    for (let i = 0; i < int(1, 2); i++) add(rand() < 0.5 ? 'bone' : 'skull', 0);
    if (level >= 3) for (let i = 0; i < Math.min(4, 1 + Math.floor((level - 3) / 3)); i++) add('barrel', 0.25);
  }
  return { level, bonus, target, layout: L, portrait: !!opts.portrait, objects: objs, time: bonus ? GM.BONUS_TIME : GM.LEVEL_TIME, env: GM.envFor(level) };
};

/* ---------- live world ---------- */
GM.World = class {
  /* perks: {strength:0-5, luck:0-3, detector:0-3, pullBonus:0, extraTime:0} ; inv: {dynamite, potion, bomb} */
  constructor(level, perks, inv, seed) {
    this.level = level;
    this.L = level.layout;
    this.objects = level.objects.map(o => Object.assign({}, o));
    this.perks = Object.assign({ strength: 0, luck: 0, detector: 0, pullBonus: 0, extraTime: 0 }, perks);
    this.inv = inv || { dynamite: 0, potion: 0, bomb: 0 };
    this.rand = GM.rng(seed === undefined ? Math.random() * 4294967296 : seed);
    this.time = level.time + this.perks.extraTime;
    this.money = 0; this.goldMoney = 0; this.collected = 0; this.diamonds = 0;
    this.combo = 0; this.bestCombo = 0; this.comboBonus = 0;
    this.phase = 'swing';            // swing | out | back
    this.swingT = 0; this.angle = 0; this.len = 34; this.minLen = 34;
    this.cargo = null; this.potionTime = 0; this.elapsed = 0;
    this.over = false; this.result = null; this.events = [];
    this.swingRate = Math.min(2.25, 1.45 + level.level * 0.05);
  }
  emit(type, data) { this.events.push(Object.assign({ type }, data)); }
  drain() { const e = this.events; this.events = []; return e; }
  tip(len, angle) {
    const l = len === undefined ? this.len : len, a = angle === undefined ? this.angle : angle;
    return { x: this.L.px + Math.sin(a) * l, y: this.L.py + Math.cos(a) * l };
  }
  get targetMet() { return this.money >= this.level.target; }
  speedMult() {
    // The tall phone mine has longer ropes, so it winds a little faster.
    const tall = this.level.portrait ? 1.2 : 1;
    return tall * (1 + this.perks.strength * 0.18 + this.perks.pullBonus) * (this.potionTime > 0 ? 1.8 : 1);
  }
  pullSpeed(o) {
    if (!o) return GM.EMPTY_SPEED * (this.potionTime > 0 ? 1.4 : 1);
    return Math.min(GM.EMPTY_SPEED, GM.PULL_SPEED / (1 + (o.weight - 1) * 0.62) * this.speedMult());
  }
  fire() {
    if (this.over || this.phase !== 'swing') return false;
    this.phase = 'out'; this.emit('fire'); return true;
  }
  useDynamite() {
    if (this.over || !this.cargo || this.inv.dynamite < 1) return false;
    this.inv.dynamite--;
    const t = this.tip();
    this.emit('explode', { x: t.x, y: t.y, r: 46, source: 'dynamite', item: this.cargo });
    this.cargo = null; this.combo = 0;
    return true;
  }
  usePotion() {
    if (this.over || this.inv.potion < 1 || this.potionTime > 0) return false;
    this.inv.potion--; this.potionTime = 12; this.emit('potion'); return true;
  }
  /* Bomb flies along the current aim and clears junk around the first thing in its path. */
  useBomb() {
    if (this.over || this.phase !== 'swing' || this.inv.bomb < 1) return false;
    const hit = this.raycast(this.angle);
    let p;
    if (hit) p = { x: hit.obj.x, y: hit.obj.y };
    else p = this.tip(Math.min(260, this.L.H - this.L.py - 60));
    this.inv.bomb--;
    const R = 165;
    const gone = this.objects.filter(o => ['rock', 'junk', 'silver'].includes(GM.TYPES[o.type].kind) && Math.hypot(o.x - p.x, o.y - p.y) <= R + o.r);
    this.objects = this.objects.filter(o => !gone.includes(o));
    this.emit('explode', { x: p.x, y: p.y, r: R, source: 'bomb', destroyed: gone.length });
    return true;
  }
  /* Nearest object on the aim line. Objects lying wholly behind `from` are ignored. */
  raycast(angle, from) {
    const sx = Math.sin(angle), sy = Math.cos(angle);
    let best = null;
    for (const o of this.objects) {
      const dx = o.x - this.L.px, dy = o.y - this.L.py;
      const along = dx * sx + dy * sy, perp = Math.abs(dx * sy - dy * sx), reach = o.r + 6;
      if (along <= 0 || perp > reach) continue;
      const d = along - Math.sqrt(reach * reach - perp * perp);
      if (from !== undefined && d + o.r * 2 + 12 < from) continue;
      if (!best || d < best.dist) best = { obj: o, dist: d };
    }
    return best;
  }
  explodeBarrel(barrel) {
    const queue = [barrel];
    this.objects = this.objects.filter(o => o !== barrel);
    while (queue.length) {
      const b = queue.shift(), R = 125;
      const caught = this.objects.filter(o => Math.hypot(o.x - b.x, o.y - b.y) <= R + o.r * 0.5);
      this.objects = this.objects.filter(o => !caught.includes(o));
      caught.filter(o => o.type === 'barrel').forEach(o => queue.push(o));
      this.emit('explode', { x: b.x, y: b.y, r: R, source: 'barrel', destroyed: caught.length });
    }
  }
  resolveBag(o) {
    const roll = this.rand(), luck = this.perks.luck;
    if (roll < 0.14) { this.inv.dynamite++; return { value: 0, label: '+1 Dynamite' }; }
    if (roll < 0.23) { this.inv.potion++; return { value: 0, label: '+1 Strength Potion' }; }
    if (roll < 0.29 + luck * 0.04) { return { value: 2000, label: 'Rare diamond inside!', rare: true }; }
    const v = 50 + Math.floor(this.rand() * (14 + luck * 7)) * 50;
    return { value: v, label: 'Cash' };
  }
  deliver() {
    const o = this.cargo; this.cargo = null;
    const T = GM.TYPES[o.type];
    let value = o.value, label = T.name, rare = o.type === 'rareDiamond';
    if (o.type === 'bag') { const b = this.resolveBag(o); value = b.value; label = b.label; rare = !!b.rare; }
    const valuable = value >= 100 || (o.type === 'bag' && value === 0);
    let bonus = 0;
    if (valuable) {
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      if (this.combo >= 2 && value > 0) bonus = Math.round(value * Math.min(0.5, (this.combo - 1) * 0.1) / 5) * 5;
    } else this.combo = 0;
    this.money += value + bonus; this.comboBonus += bonus;
    if (T.kind === 'gold') this.goldMoney += value;
    if (['diamond', 'rareDiamond', 'mole'].includes(o.type) || (o.type === 'bag' && rare)) this.diamonds++;
    this.collected++;
    this.emit('collect', { item: o, value, bonus, label, combo: this.combo, rare });
  }
  finish(reason) {
    if (this.over) return;
    this.over = true;
    const won = this.level.bonus || this.targetMet;
    const left = Math.max(0, Math.floor(this.time));
    const cleared = !this.objects.some(o => o.value >= 100 || o.type === 'bag');
    const bonuses = [];
    if (won && !this.level.bonus && left > 0 && reason !== 'time') bonuses.push({ name: 'Time bonus', value: left * 10 });
    if (won && cleared) bonuses.push({ name: 'Clean sweep', value: 750 });
    if (won && !this.level.bonus && this.money >= this.level.target * 1.5) bonuses.push({ name: 'Over-achiever', value: 250 });
    this.result = {
      won, reason, level: this.level.level, bonusLevel: this.level.bonus, money: this.money, target: this.level.target,
      timeLeft: left, bonuses, bonusTotal: bonuses.reduce((s, b) => s + b.value, 0),
      collected: this.collected, goldMoney: this.goldMoney, diamonds: this.diamonds, bestCombo: this.bestCombo, comboBonus: this.comboBonus
    };
    this.emit('end', { result: this.result });
  }
  update(dt) {
    if (this.over) return;
    this.elapsed += dt;
    this.time -= dt;
    if (this.potionTime > 0) this.potionTime = Math.max(0, this.potionTime - dt);
    for (const o of this.objects) {
      if (!o.vx) continue;
      const nx = o.x + o.vx * dt;
      const limit = Math.tan(GM.MAX_ANGLE - 0.08) * (o.y - this.L.py);
      if (nx < Math.max(o.r + 8, this.L.px - limit) || nx > Math.min(this.L.W - o.r - 8, this.L.px + limit)) o.vx = -o.vx;
      else o.x = nx;
    }
    if (this.time <= 0) { this.time = 0; this.finish('time'); return; }

    if (this.phase === 'swing') {
      this.swingT += dt * this.swingRate;
      this.angle = Math.sin(this.swingT) * GM.MAX_ANGLE;
    } else if (this.phase === 'out') {
      const prev = this.len;
      this.len += GM.EXTEND_SPEED * (this.potionTime > 0 ? 1.3 : 1) * dt;
      // Swept test: nothing can be skipped over however large the time step is.
      const hit = this.raycast(this.angle, prev);
      if (hit && hit.dist <= this.len) {
        const o = hit.obj;
        this.len = Math.max(this.minLen, hit.dist);
        this.phase = 'back';
        if (o.type === 'barrel') { this.explodeBarrel(o); this.combo = 0; }
        else {
          this.objects = this.objects.filter(x => x !== o);
          o.hidden = false; o.vx = 0; this.cargo = o;
          this.emit('grab', { item: o });
        }
        return;
      }
      const t = this.tip();
      if (t.x <= 4 || t.x >= this.L.W - 4 || t.y >= this.L.H - 4) { this.phase = 'back'; this.emit('wall'); }
    } else {
      this.len -= this.pullSpeed(this.cargo) * dt;
      if (this.len <= this.minLen) {
        this.len = this.minLen; this.phase = 'swing';
        if (this.cargo) this.deliver(); else this.combo = 0;
        if (!this.objects.length && !this.cargo) this.finish('cleared');
      }
    }
  }
};

if (typeof module !== 'undefined') module.exports = GM;
