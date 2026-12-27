const test = require('node:test'), assert = require('node:assert/strict');
const GM = require('./load');
const obj = (type, x, y, extra) => Object.assign({ id: Math.random(), type, x, y, r: GM.TYPES[type].r, value: GM.TYPES[type].value, weight: GM.TYPES[type].weight, seed: 1, vx: 0, hidden: false }, extra);
function mk(objects, perks, inv, level = 1, extra = {}) {
  const L = GM.layout(false);
  return new GM.World(Object.assign({ level, bonus: false, target: GM.levelTarget(level), layout: L, objects, time: 60, env: GM.envFor(level) }, extra), perks, inv, 42);
}
const DT = 1 / 120;
const down = (type, dist = 250, extra) => obj(type, 480, 128 + dist, extra);
function aimDownAndFire(w) { w.angle = 0; w.swingT = 0; assert.ok(w.fire()); }
function run(w, sec = 30, stopAtSwing = true) { let t = 0; while (t < sec && !w.over) { w.update(DT); t += DT; if (stopAtSwing && w.phase === 'swing') break; } return t; }

test('spec values and weights', () => {
  const want = { smallGold: 100, medGold: 250, largeGold: 500, giantGold: 1000, diamond: 1500, silver: 50, rock: 10 };
  for (const k in want) assert.equal(GM.TYPES[k].value, want[k]);
  const T = GM.TYPES;
  assert.ok(T.diamond.weight < T.medGold.weight && T.smallGold.weight < T.medGold.weight && T.medGold.weight < T.largeGold.weight && T.largeGold.weight < T.giantGold.weight && T.giantGold.weight <= T.rock.weight);
});
test('spec targets, 60s, targets never decrease', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(GM.levelTarget), [650, 1200, 2000, 3000, 4500]);
  for (let n = 2; n <= 60; n++) assert.ok(GM.levelTarget(n) >= GM.levelTarget(n - 1));
  assert.equal(GM.generateLevel(1, { seed: 1 }).time, 60);
});
test('claw swings both ways within limits', () => {
  const w = mk([down('rock')]); let lo = 0, hi = 0;
  for (let i = 0; i < 1200; i++) { w.update(DT); lo = Math.min(lo, w.angle); hi = Math.max(hi, w.angle); assert.equal(w.len, w.minLen); }
  assert.ok(lo < -1.25 && hi > 1.25 && lo >= -GM.MAX_ANGLE && hi <= GM.MAX_ANGLE);
});
test('grab, attach, pull, score, resume', () => {
  const w = mk([down('medGold'), obj('rock', 150, 500)]);
  aimDownAndFire(w);
  assert.equal(w.fire(), false, 'cannot fire twice');
  let maxLen = 0; while (!w.cargo) { w.update(DT); maxLen = Math.max(maxLen, w.len); }
  assert.equal(w.cargo.type, 'medGold'); assert.equal(w.money, 0, 'paid only on arrival'); assert.ok(maxLen > 200);
  run(w);
  assert.equal(w.money, 250); assert.equal(w.collected, 1); assert.equal(w.phase, 'swing'); assert.equal(w.len, w.minLen);
  const a = w.angle; w.update(DT); w.update(DT); assert.notEqual(w.angle, a);
});
test('claw travels in a straight line at the fired angle', () => {
  const w = mk([obj('rock', 150, 560)]); w.swingT = 0.4; w.update(DT); const a = w.angle; w.fire();
  for (let i = 0; i < 40; i++) { w.update(DT); assert.equal(w.angle, a); }
});
test('miss retracts automatically from the wall', () => {
  const w = mk([obj('rock', 150, 300)]); aimDownAndFire(w); run(w);
  assert.equal(w.phase, 'swing'); assert.equal(w.money, 0); assert.ok(w.drain().some(e => e.type === 'wall'));
});
test('heavier objects pull slower; strength, potion and perk speed them up', () => {
  const time = (type, perks, potion) => { const w = mk([down(type, 300), obj('rock', 100, 560)], perks, { dynamite: 0, potion: 1, bomb: 0 }); if (potion) w.usePotion(); aimDownAndFire(w); return run(w); };
  const s = time('smallGold'), m = time('medGold'), l = time('largeGold'), g = time('giantGold'), r = time('rock'), d = time('diamond');
  assert.ok(d <= s && s < m && m < l && l < g && g <= r, [d, s, m, l, g, r].join());
  assert.ok(time('giantGold', { strength: 3 }) < g - 0.3);
  assert.ok(time('giantGold', {}, true) < g - 0.3);
  assert.ok(time('giantGold', { pullBonus: 0.15 }) < g);
});
test('first object on the line is the one caught', () => {
  const w = mk([down('rock', 350), down('smallGold', 150)]); aimDownAndFire(w); run(w); assert.equal(w.money, 100);
});
test('no tunnelling even with a huge time step', () => {
  for (const dt of [0.05, 0.1, 0.25]) { const w = mk([down('diamond', 200)]); aimDownAndFire(w); for (let i = 0; i < 100 && !w.over; i++) w.update(dt); assert.equal(w.money, 1500, 'dt ' + dt); }
});
test('an object behind the claw does not mask one ahead', () => {
  const w = mk([down('diamond', 400)]); aimDownAndFire(w);
  while (w.len < 250) w.update(DT);
  w.objects.push(down('mole', 80, { id: 'm' })); run(w); assert.equal(w.money, 1500);
});
test('dynamite destroys the load and returns fast', () => {
  const w = mk([down('rock', 300), obj('medGold', 100, 500)], {}, { dynamite: 1, potion: 0, bomb: 0 });
  assert.equal(w.useDynamite(), false, 'nothing attached');
  aimDownAndFire(w); while (!w.cargo) w.update(DT);
  assert.ok(w.useDynamite()); assert.equal(w.cargo, null); assert.equal(w.inv.dynamite, 0);
  assert.ok(run(w) < 0.5); assert.equal(w.money, 0); assert.equal(w.collected, 0);
});
test('bomb removes only low value objects near the target', () => {
  const w = mk([down('rock', 250), obj('silver', 540, 390), obj('bone', 420, 390), obj('diamond', 480, 450), obj('rock', 100, 540)], {}, { dynamite: 0, potion: 0, bomb: 1 });
  w.angle = 0; assert.ok(w.useBomb()); assert.equal(w.inv.bomb, 0);
  assert.deepEqual(w.objects.map(o => o.type).sort(), ['diamond', 'rock']);
  assert.equal(w.useBomb(), false);
});
test('potion lasts 12 seconds and cannot stack', () => {
  const w = mk([down('rock')], {}, { dynamite: 0, potion: 2, bomb: 0 });
  assert.ok(w.usePotion()); assert.equal(w.usePotion(), false); assert.equal(w.inv.potion, 1);
  run(w, 12.1, false); assert.equal(w.potionTime, 0); assert.ok(w.usePotion());
});
test('TNT barrel explodes, chains, and gives nothing', () => {
  const w = mk([down('barrel', 250), obj('barrel', 580, 378), obj('diamond', 670, 378), obj('giantGold', 120, 500)]);
  aimDownAndFire(w); run(w);
  assert.deepEqual(w.objects.map(o => o.type), ['giantGold']); assert.equal(w.money, 0); assert.equal(w.cargo, null);
});
test('mole moves and stays inside the mine', () => {
  const w = mk([obj('mole', 480, 300, { vx: 90 })]); const x = w.objects[0].x;
  for (let i = 0; i < 120 * 30; i++) { w.update(DT); const o = w.objects[0]; assert.ok(o.x > 10 && o.x < 950); assert.ok(Math.abs(Math.atan2(o.x - 480, o.y - 128)) <= GM.MAX_ANGLE); }
  assert.notEqual(w.objects[0].x, x);
});
test('combo bonus grows, caps at 50%, and junk breaks it', () => {
  const w = mk([]); const give = t => { w.cargo = obj(t, 0, 0); w.deliver(); };
  give('largeGold'); assert.equal(w.money, 500);
  give('largeGold'); assert.equal(w.money, 1050);
  give('rock'); assert.equal(w.combo, 0); assert.equal(w.money, 1060);
  for (let i = 0; i < 10; i++) give('largeGold');
  const b = w.money; give('largeGold'); assert.equal(w.money - b, 750);
});
test('mystery bag: every outcome is possible and valid', () => {
  const seen = new Set(); const w = mk([]);
  for (let i = 0; i < 3000; i++) { const r = w.resolveBag(obj('bag', 0, 0)); assert.ok(r.value >= 0 && r.value <= 2000); seen.add(r.rare ? 'rare' : r.label); }
  assert.deepEqual([...seen].sort(), ['+1 Dynamite', '+1 Strength Potion', 'Cash', 'rare']);
});
test('timer ends the level; win and loss', () => {
  let w = mk([down('rock')]); run(w, 61, false); assert.ok(w.over); assert.equal(w.result.won, false); assert.equal(w.time, 0);
  assert.equal(w.fire(), false);
  w = mk([down('rock')]); w.money = 650; run(w, 61, false); assert.ok(w.result.won); assert.equal(w.result.bonuses.find(b => b.name === 'Time bonus'), undefined);
});
test('early finish pays a time bonus', () => {
  const w = mk([down('rock'), down('diamond', 300)]); w.money = 700; run(w, 10.5, false); w.finish('player');
  assert.equal(w.result.timeLeft, 49); assert.equal(w.result.bonuses[0].value, 490);
});
test('clearing the mine ends the level', () => {
  const w = mk([down('diamond')]); aimDownAndFire(w); run(w, 20, false); assert.ok(w.over); assert.ok(w.result.won); assert.equal(w.result.reason, 'cleared');
});
test('Extra Time adds 15s per purchase and is consumed', () => {
  const p = GM.defaultProfile(); p.run = GM.newRun(p); p.run.wallet = 5000;
  assert.ok(GM.buy(p, 'extraTime')); assert.equal(GM.perksFor(p).extraTime, 15);
  assert.equal(mk([down('rock')], GM.perksFor(p)).time, 75);
  GM.settleLevel(p, { won: true, level: 1, money: 700, bonusTotal: 0, goldMoney: 0, collected: 2 }, () => 1);
  assert.equal(p.run.inv.extraTime, 0);
});
test('shop: prices, caps, balance, no negative wallet', () => {
  const p = GM.defaultProfile(); p.run = GM.newRun(p);
  assert.equal(GM.buy(p, 'bomb'), false);
  p.run.wallet = 1e7;
  for (const it of GM.SHOP) { let n = 0; while (GM.buy(p, it.id)) n++; assert.equal(GM.price(p.run, it.id), null, it.id); assert.ok(n >= 2); }
  assert.ok(p.run.wallet >= 0);
  p.run.wallet = 299; p.run.inv.dynamite = 0; assert.equal(GM.buy(p, 'dynamite'), false); p.run.wallet = 300; assert.ok(GM.buy(p, 'dynamite')); assert.equal(p.run.wallet, 0);
});
test('Lucky Charm really gives fewer rocks and richer mines', () => {
  let rocks = [0, 0], val = [0, 0];
  for (let s = 1; s <= 300; s++) [0, 3].forEach((luck, i) => { const o = GM.generateLevel(6, { seed: s, luck }).objects; rocks[i] += o.filter(x => x.type === 'rock').length; val[i] += o.reduce((a, b) => a + b.value, 0); });
  assert.ok(rocks[1] < rocks[0] * 0.7, rocks); assert.ok(val[1] > val[0], val);
});
test('generation: 40 levels x 150 seeds x both layouts are valid and winnable on paper', () => {
  for (let n = 1; n <= 40; n++) for (let s = 1; s <= 150; s++) for (const portrait of [false, true]) {
    const lv = GM.generateLevel(n, { seed: s * 7919 + n, portrait }), L = lv.layout;
    const tag = `level ${n} seed ${s} portrait ${portrait}`;
    const total = lv.objects.reduce((a, o) => a + o.value, 0);
    assert.ok(total >= GM.levelTarget(n) * 1.8, tag + ' total ' + total + ' target ' + lv.target);
    for (const o of lv.objects) {
      assert.ok(o.x - o.r >= 0 && o.x + o.r <= L.W && o.y + o.r <= L.H && o.y - o.r > L.ground, tag);
      assert.ok(Math.abs(Math.atan2(o.x - L.px, o.y - L.py)) < GM.MAX_ANGLE, tag + ' unreachable angle');
    }
  }
});
test('special objects appear in later levels only', () => {
  const types = n => { const s = new Set(); for (let i = 1; i < 200; i++) GM.generateLevel(n, { seed: i }).objects.forEach(o => s.add(o.type)); return s; };
  const a = types(1), b = types(12);
  for (const t of ['barrel', 'mole', 'emerald', 'ruby', 'chest', 'rareDiamond']) { assert.ok(!a.has(t), t); assert.ok(b.has(t), t); }
});
test('bonus level: no target, 30s, cannot fail, not twice in a row', () => {
  const lv = GM.generateLevel(4, { seed: 2, bonus: true }); assert.equal(lv.time, 30);
  const w = new GM.World(lv, {}, null, 1); w.finish('time'); assert.ok(w.result.won);
  const p = GM.defaultProfile(); p.run = GM.newRun(p); p.run.level = 4; p.run.bonusPending = true;
  GM.settleLevel(p, w.result, () => 0); assert.equal(p.run.level, 4); assert.equal(p.run.bonusPending, false);
  GM.settleLevel(p, { won: true, level: 4, money: 1, bonusTotal: 0, goldMoney: 0, collected: 0 }, () => 0);
  assert.equal(p.run.level, 5); assert.equal(p.run.bonusPending, false);
});
test('failing a level ends the run', () => {
  const p = GM.defaultProfile(); p.run = GM.newRun(p);
  assert.equal(GM.settleLevel(p, { won: false, level: 1, money: 100, bonusTotal: 0, goldMoney: 100, collected: 1 }), false);
  assert.equal(p.run.score, 100); assert.equal(p.run.wallet, 0); assert.equal(p.run.level, 1);
});
test('save data survives round trip and rejects garbage', () => {
  const p = GM.defaultProfile(); p.run = GM.newRun(p); p.run.level = 7; p.run.wallet = 1234; p.run.up.strength = 2; p.stats.lifetime = 999;
  GM.addHighScore(p, 500, 2, '2026-12-27', 1);
  assert.deepEqual(GM.sanitize(JSON.parse(JSON.stringify(p))), p);
  for (const junk of [null, 5, 'x', [], {}, { run: 5 }, { stats: null, highScores: 'no', settings: 3, run: { level: 'a' } }, { run: { level: -5, wallet: -1, inv: { dynamite: 1e9 }, up: null }, highScores: [null, { score: NaN }, { score: 10, date: '<img>' }] }]) {
    const s = GM.sanitize(junk); assert.ok(s.stats && s.settings); if (s.run) { assert.ok(s.run.level >= 1 && s.run.wallet >= 0 && s.run.inv.dynamite <= 9); }
    s.highScores.forEach(h => assert.ok(!h.date.includes('<')));
  }
});
test('high score table is sorted and capped at 10', () => {
  const p = GM.defaultProfile(); for (let i = 1; i <= 15; i++) GM.addHighScore(p, i * 10, 1, 'd', i);
  assert.equal(p.highScores.length, 10); assert.equal(p.highScores[0].score, 150); assert.equal(GM.addHighScore(p, 1, 1, 'd', 99), -1); assert.equal(p.stats.bestScore, 150);
});
test('daily reward: once a day, streak, clock rollback, month and year edges', () => {
  const p = GM.defaultProfile(), d = (y, m, day) => new Date(y, m, day, 12);
  assert.equal(GM.claimDaily(p, d(2026, 11, 31)).streak, 1);
  assert.equal(GM.claimDaily(p, d(2026, 11, 31)), null);
  assert.equal(GM.claimDaily(p, d(2027, 0, 1)).streak, 2);
  const third = GM.claimDaily(p, d(2027, 0, 2)); assert.equal(third.dynamite, 1);
  assert.equal(GM.claimDaily(p, d(2026, 0, 1)), null);
  assert.equal(GM.claimDaily(p, d(2027, 0, 9)).streak, 1);
  p.run = GM.newRun(p); const w = p.gift.cash; GM.applyGift(p); assert.equal(p.run.wallet, w); assert.equal(p.gift.cash, 0);
});
test('characters unlock through play and their perks work', () => {
  const p = GM.defaultProfile(); const open = () => GM.CHARACTERS.filter(c => c.test(p)).map(c => c.id);
  assert.deepEqual(open(), ['pete']);
  Object.assign(p.stats, { highestLevel: 4, diamonds: 10, lifetime: 25000 }); assert.deepEqual(open(), ['pete', 'dana', 'lou', 'ike']);
  p.character = 'dana'; assert.equal(GM.newRun(p).inv.dynamite, 3);
  p.run = GM.newRun(p); p.character = 'lou'; assert.equal(GM.perksFor(p).luck, 1);
  p.character = 'ike'; assert.equal(GM.perksFor(p).pullBonus, 0.15);
});
