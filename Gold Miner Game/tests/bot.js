/* Plays real levels with the real simulation. No upgrades, no items: the hardest case. */
const GM = require('./load');
function play(level, seed, portrait, skill) {
  const lv = GM.generateLevel(level, { seed, portrait });
  const w = new GM.World(lv, {}, { dynamite: skill.dyn, potion: 0, bomb: 0 }, seed);
  const rand = GM.rng(seed + 99), DT = 1 / 120;
  let plan = null;
  const choose = () => {
    let best = null;
    for (let a = -GM.MAX_ANGLE + 0.01; a < GM.MAX_ANGLE; a += 0.006) {
      const h = w.raycast(a); if (!h || h.obj.vx) continue;
      const o = h.obj; if (o.type === 'barrel') continue;
      const v = o.type === 'bag' ? 350 : o.value;
      const t = h.dist / GM.EXTEND_SPEED + h.dist / w.pullSpeed(o) + 1.0;
      const score = v / t;
      if (!best || score > best.score) best = { a, score, id: o.id };
    }
    return best;
  };
  let waited = 0;
  while (!w.over) {
    if (w.phase === 'swing') {
      if (!plan) { plan = choose(); waited = 0; if (plan) plan.a += (rand() - 0.5) * 2 * skill.err; }
      const prev = w.angle; w.update(DT); waited += DT;
      if (w.over) break;
      if (plan && waited > skill.think && (prev - plan.a) * (w.angle - plan.a) <= 0) { w.fire(); plan = null; }
      else if (waited > 9) { w.fire(); plan = null; }
    } else {
      w.update(DT);
      if (w.cargo && w.inv.dynamite && GM.TYPES[w.cargo.type].kind === 'rock') w.useDynamite();
    }
    if (skill.stop && w.targetMet) w.finish('player');
  }
  return w;
}
const skills = { expert: { err: 0.004, think: 0.2, dyn: 1 }, average: { err: 0.05, think: 0.8, dyn: 1 }, casual: { err: 0.10, think: 1.5, dyn: 0 } };
let fail = false;
const N = 150;
for (const portrait of [false, true]) {
  console.log(portrait ? '\nPortrait (phone) mine' : 'Landscape mine');
  console.log('level target  ' + Object.keys(skills).map(s => s.padStart(14)).join(''));
  for (let n = 1; n <= 18; n++) {
    const cells = Object.entries(skills).map(([name, sk]) => {
      let win = 0, sum = 0;
      for (let s = 1; s <= N; s++) { const w = play(n, s * 104729 + n, portrait, sk); if (w.result.won) win++; sum += w.money; }
      if (name === 'expert' && win / N < 0.95) fail = true;
      return (Math.round(100 * win / N) + '% $' + Math.round(sum / N)).padStart(14);
    });
    console.log(String(n).padStart(5), String(GM.levelTarget(n)).padStart(6), ' ' + cells.join(''));
  }
}
process.exitCode = fail ? 1 : 0;
