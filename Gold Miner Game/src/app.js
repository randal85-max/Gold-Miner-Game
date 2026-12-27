/* ===== app.js : screens, input, rendering and the game loop. ===== */
(function () {
  const $ = s => document.querySelector(s);
  const KEY = 'goldMinerClassic.save.v1';
  const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
  const canvasEl = $('#game'), ctx = canvasEl.getContext('2d');
  const TEST = /[?&]test\b/.test(location.search);

  /* ---------- persistence ---------- */
  function loadProfile() {
    let local = null, server = window.__SERVER_SAVE__ || null;
    try { local = JSON.parse(localStorage.getItem(KEY)); } catch (e) { local = null; }
    const newer = (server && (!local || (server.savedAt || 0) > (local.savedAt || 0))) ? server : local;
    return GM.sanitize(newer);
  }
  let profile = loadProfile();
  function save() {
    profile.savedAt = Date.now();
    const data = JSON.stringify(profile);
    try { localStorage.setItem(KEY, data); } catch (e) { /* private mode: the launcher file still has it */ }
    if (window.__TOKEN__) fetch('/save', { method: 'POST', headers: { 'X-Token': window.__TOKEN__ }, body: data, keepalive: true }).catch(() => {});
  }

  /* ---------- state ---------- */
  let world = null, screen = 'menu', paused = false, bg = null, shownMoney = 0;
  let particles = [], floats = [], rings = [], shake = 0, spin = 0, ropeTick = 0, lastSecond = 0, mood = 0, returnTo = 'menu';
  let dpr = 1;

  /* ---------- screens ---------- */
  function show(name) {
    screen = name;
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === name));
    const playing = name === 'play';
    $('#hud').classList.toggle('off', !(playing || name === 'pause'));
    $('#panel').classList.toggle('off', !(playing || name === 'pause'));
    if (!playing) $('#banner').classList.remove('on');
  }

  function toast(title, text) {
    const d = document.createElement('div'); d.className = 'toast';
    const b = document.createElement('b'); b.textContent = title;
    const s = document.createElement('span'); s.textContent = text;
    d.append(b, s); $('#toasts').append(d);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
    setTimeout(() => d.remove(), 3200);
  }
  function achievements() {
    const fresh = GM.checkAchievements(profile);
    fresh.forEach(a => toast('Badge: ' + a.name, a.desc));
    if (fresh.length) GM.Audio.play('badge');
  }

  function showMenu() {
    world = null; paused = false;
    const run = profile.run;
    $('#btnContinue').hidden = !run;
    if (run) $('#btnContinue').textContent = 'Continue (Level ' + run.level + ')';
    $('#btnDaily').hidden = !GM.dailyAvailable(profile, new Date());
    $('#menuStats').textContent = 'Best ' + fmt(profile.stats.bestScore) + '  •  Highest level ' + profile.stats.highestLevel + '  •  Lifetime ' + fmt(profile.stats.lifetime);
    show('menu');
  }

  function newGame() {
    // A run that is being replaced still earns its place on the score table.
    if (profile.run && profile.run.score > 0) GM.addHighScore(profile, profile.run.score, profile.run.level, GM.dayString(new Date()), Date.now());
    profile.run = GM.newRun(profile);
    GM.applyGift(profile);
    save(); startLevel();
  }
  function continueGame() {
    if (!profile.run) return newGame();
    if (profile.run.atShop) openShop(); else startLevel();
  }

  function startLevel() {
    const run = profile.run;
    run.atShop = false;
    const portrait = window.innerHeight > window.innerWidth;
    const bonus = run.bonusPending;
    const perks = GM.perksFor(profile);
    const level = GM.generateLevel(run.level, { portrait, bonus, luck: perks.luck });
    // The world works on a copy of the inventory; it is written back when the level ends.
    world = new GM.World(level, perks, Object.assign({}, run.inv));
    world.unlockedBefore = GM.CHARACTERS.filter(c => c.test(profile)).map(c => c.id);
    particles = []; floats = []; rings = []; shake = 0; shownMoney = 0; paused = false; mood = 0; lastSecond = Math.ceil(world.time);
    show('play'); resize();
    const b = $('#banner');
    b.querySelector('h2').textContent = bonus ? 'BONUS GOLD RUSH!' : 'LEVEL ' + run.level;
    b.querySelector('p').textContent = bonus ? 'Grab all you can in 30 seconds' : level.env.name + '  •  Target ' + fmt(level.target);
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    save(); updateHud(true);
  }

  function endLevel(result) {
    const run = profile.run;
    Object.assign(run.inv, world.inv);
    const alive = GM.settleLevel(profile, result);
    achievements();
    const unlocked = GM.CHARACTERS.filter(c => c.test(profile) && !world.unlockedBefore.includes(c.id));
    if (alive) {
      run.atShop = true; save();
      GM.Audio.play('win');
      $('#doneTitle').textContent = result.bonusLevel ? 'BONUS COMPLETE!' : 'LEVEL ' + result.level + ' COMPLETE!';
      const rows = [['Money earned', fmt(result.money)], ['Time remaining', result.timeLeft + 's'], ['Objects collected', result.collected], ['Combo bonus (included)', fmt(result.comboBonus)]];
      result.bonuses.forEach(b => rows.push([b.name, '+' + fmt(b.value)]));
      rows.push(['Wallet', fmt(run.wallet)]);
      table($('#doneRows'), rows);
      $('#btnNext').textContent = run.bonusPending ? 'Play Bonus Level!' : 'Continue to Level ' + run.level;
      show('done');
    } else {
      const rank = GM.addHighScore(profile, run.score, result.level, GM.dayString(new Date()), Date.now());
      table($('#overRows'), [['Final score', fmt(run.score)], ['Levels completed', run.levelsDone], ['Total gold collected', fmt(run.goldTotal)], ['Objects collected', run.objects], ['Last level', fmt(result.money) + ' of ' + fmt(result.target)]]);
      $('#overNote').textContent = rank === 0 ? 'New best score!' : rank > 0 ? 'You placed #' + (rank + 1) + ' on the score table.' : '';
      profile.run = null; save();
      GM.Audio.play('lose');
      show('over');
    }
    unlocked.forEach(c => toast('Miner unlocked', c.name + ' is waiting in Miners'));
  }

  function table(el, rows) {
    el.textContent = '';
    rows.forEach(([a, b]) => {
      const d = document.createElement('div'); d.className = 'row';
      const l = document.createElement('span'); l.textContent = a;
      const r = document.createElement('b'); r.textContent = b;
      d.append(l, r); el.append(d);
    });
  }

  function openShop() {
    profile.run.atShop = true; save(); renderShop(); show('shop');
  }
  function renderShop() {
    const run = profile.run, list = $('#shopList'), scroll = list.scrollTop;
    list.textContent = '';
    $('#balance').textContent = fmt(run.wallet);
    $('#shopNext').textContent = run.bonusPending ? 'Play Bonus Level!' : 'Start Level ' + run.level;
    $('#shopTarget').textContent = run.bonusPending ? 'A bonus round is next: no target.' : 'Next target: ' + fmt(GM.levelTarget(run.level));
    for (const it of GM.SHOP) {
      const owned = it.kind === 'item' ? run.inv[it.id] : run.up[it.id];
      const price = GM.price(run, it.id);
      const card = document.createElement('div'); card.className = 'card'; card.dataset.id = it.id;
      card.innerHTML = '<img alt=""><div><h3></h3><p></p><small></small></div><button></button>';
      card.querySelector('img').src = GM.Art.icon(it.id, 48);
      card.querySelector('h3').textContent = it.name;
      card.querySelector('p').textContent = it.desc;
      card.querySelector('small').textContent = it.kind === 'item' ? 'Owned: ' + owned + ' / ' + it.max : 'Level ' + owned + ' / ' + it.max;
      const btn = card.querySelector('button');
      btn.textContent = price === null ? 'MAXED' : 'Buy ' + fmt(price);
      btn.disabled = price === null || run.wallet < price;
      btn.onclick = () => {
        if (GM.buy(profile, it.id)) { GM.Audio.play('buy'); achievements(); save(); renderShop(); }
        else GM.Audio.play('deny');
      };
      list.append(card);
    }
    list.scrollTop = scroll;
  }

  function renderScores() {
    const el = $('#scoreRows');
    if (!profile.highScores.length) { el.textContent = 'No scores yet. Go dig!'; }
    else table(el, profile.highScores.map((h, i) => ['#' + (i + 1) + '   Level ' + h.level + '   ' + h.date, fmt(h.score)]));
    const s = profile.stats;
    table($('#statRows'), [['Lifetime earnings', fmt(s.lifetime)], ['Highest level reached', s.highestLevel], ['Total objects collected', s.objects], ['Best score', fmt(s.bestScore)], ['Diamonds found', s.diamonds]]);
    const badges = $('#badges'); badges.textContent = '';
    GM.ACHIEVEMENTS.forEach(a => {
      const d = document.createElement('div'); d.className = 'badge' + (profile.achievements[a.id] ? ' got' : '');
      d.innerHTML = '<i></i><b></b><span></span>'; d.querySelector('b').textContent = a.name; d.querySelector('span').textContent = a.desc; badges.append(d);
    });
  }

  function renderMiners() {
    const el = $('#minerList'); el.textContent = '';
    GM.CHARACTERS.forEach(c => {
      const open = c.test(profile), sel = profile.character === c.id;
      const d = document.createElement('div'); d.className = 'card miner' + (open ? '' : ' locked'); d.dataset.id = c.id;
      d.innerHTML = '<img alt=""><div><h3></h3><p></p><small></small></div><button></button>';
      d.querySelector('img').src = GM.Art.portrait(c.id);
      d.querySelector('h3').textContent = c.name; d.querySelector('p').textContent = c.perk;
      d.querySelector('small').textContent = open ? 'Unlocked' : 'Locked: ' + c.how;
      const b = d.querySelector('button'); b.textContent = sel ? 'Selected' : open ? 'Select' : 'Locked'; b.disabled = !open || sel;
      b.onclick = () => { profile.character = c.id; save(); GM.Audio.play('click'); renderMiners(); };
      el.append(d);
    });
  }

  function syncSettings() {
    const s = profile.settings;
    $('#setMusic').checked = s.music; $('#setSfx').checked = s.sfx; $('#setShake').checked = s.shake; $('#setVolume').value = Math.round(s.volume * 100);
    const on = s.music || s.sfx;
    document.querySelectorAll('.soundBtn').forEach(b => { b.textContent = on ? 'Sound: On' : 'Sound: Off'; b.setAttribute('aria-pressed', String(!on)); });
    GM.Audio.apply(s);
  }
  function toggleSound() {
    const s = profile.settings, on = !(s.music || s.sfx);
    s.music = on; s.sfx = on; syncSettings(); save();
  }

  function pause() {
    if (screen !== 'play' || !world || world.over) return;
    paused = true; show('pause');
  }
  function resume() {
    if (screen !== 'pause') return;
    paused = false; show('play');
  }

  /* ---------- actions ---------- */
  function fire() { if (screen === 'play' && world) world.fire(); }
  function use(kind) {
    if (screen !== 'play' || !world) return;
    const ok = kind === 'dynamite' ? world.useDynamite() : kind === 'potion' ? world.usePotion() : world.useBomb();
    if (!ok) GM.Audio.play('deny');
  }
  function finishNow() { if (screen === 'play' && world && !world.level.bonus && world.targetMet) { world.finish('player'); handleEvents(); } }

  /* ---------- effects ---------- */
  function burst(x, y, color, n, speed, grav) {
    for (let i = 0; i < n && particles.length < 500; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, g: grav, life: 0.5 + Math.random() * 0.6, age: 0, color, r: 1.5 + Math.random() * 3 });
    }
  }
  function floatText(x, y, text, color, size) { floats.push({ x, y, text, color, size: size || 24, age: 0 }); }

  function handleEvents() {
    if (!world) return;
    for (const e of world.drain()) {
      const L = world.L;
      if (e.type === 'fire') GM.Audio.play('release');
      else if (e.type === 'grab') { GM.Audio.play('grab'); burst(e.item.x, e.item.y, '#c9975a', 14, 80, 180); }
      else if (e.type === 'wall') { const t = world.tip(); burst(t.x, t.y, '#c9975a', 10, 60, 150); }
      else if (e.type === 'potion') { GM.Audio.play('potion'); floatText(L.px, L.ground + 60, 'STRENGTH!', '#d9a6ff', 30); }
      else if (e.type === 'explode') {
        GM.Audio.play('explosion');
        burst(e.x, e.y, '#ffb21a', 40, 220, 120); burst(e.x, e.y, '#ff4b1a', 26, 160, 100); burst(e.x, e.y, '#55433a', 26, 110, 60);
        rings.push({ x: e.x, y: e.y, r: e.r, age: 0 });
        if (profile.settings.shake) shake = e.source === 'dynamite' ? 6 : 13;
        if (e.source === 'barrel') floatText(e.x, e.y, 'BOOM!', '#ff8a2a', 32);
      } else if (e.type === 'collect') {
        const kind = GM.TYPES[e.item.type].kind;
        GM.recordCollect(profile, e);
        GM.Audio.play(kind === 'gem' || kind === 'mole' || e.rare ? 'diamond' : e.value >= 100 || (e.item.type === 'bag') ? 'gold' : 'junk');
        burst(L.px, L.py + 30, kind === 'gem' || e.rare ? '#bff2ff' : e.value >= 100 ? '#ffd42a' : '#c9975a', 26, 140, 260);
        const y = L.ground + 52;
        floatText(L.px, y, e.value > 0 ? '+' + fmt(e.value) : e.label, e.value >= 100 ? '#ffe14a' : '#fff', e.value >= 1000 ? 34 : 26);
        if (e.item.type === 'bag' && e.value > 0) floatText(L.px, y + 56, e.label, '#fff', 18);
        if (e.bonus) floatText(L.px, y + 30, 'COMBO x' + e.combo + '  +' + fmt(e.bonus), '#7dffb0', 19);
        if (e.rare) toast('Rare find!', 'A rare diamond worth ' + fmt(e.value));
        mood = 2;
        achievements();
      } else if (e.type === 'end') {
        const w = world;
        setTimeout(() => { if (world === w) endLevel(e.result); }, TEST ? 0 : 600);
      }
    }
  }

  /* ---------- HUD ---------- */
  const setText = (id, v) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = v; };
  function updateHud(force) {
    if (!world) return;
    shownMoney = force ? world.money : shownMoney + (world.money - shownMoney) * 0.14;
    if (Math.abs(world.money - shownMoney) < 1) shownMoney = world.money;
    setText('#hLevel', world.level.bonus ? 'BONUS' : world.level.level);
    setText('#hMoney', fmt(shownMoney));
    setText('#hTarget', world.level.bonus ? 'None' : fmt(world.level.target));
    setText('#hTime', Math.ceil(world.time));
    setText('#hCount', world.collected);
    setText('#hWallet', fmt(profile.run ? profile.run.wallet : 0));
    $('#hTime').classList.toggle('low', world.time <= 10);
    $('#hMoney').classList.toggle('met', !world.level.bonus && world.targetMet);
    setText('#nDyn', world.inv.dynamite); setText('#nPot', world.inv.potion); setText('#nBomb', world.inv.bomb);
    $('#bDyn').disabled = !(world.inv.dynamite > 0 && world.cargo);
    $('#bPot').disabled = !(world.inv.potion > 0 && world.potionTime <= 0);
    $('#bBomb').disabled = !(world.inv.bomb > 0 && world.phase === 'swing');
    setText('#potLabel', world.potionTime > 0 ? Math.ceil(world.potionTime) + 's' : 'Potion');
    $('#btnFinish').hidden = !(screen === 'play' && !world.level.bonus && world.targetMet && !world.over);
    const up = profile.run ? profile.run.up : { strength: 0, luck: 0, detector: 0 };
    setText('#perks', 'Strength ' + up.strength + ' • Luck ' + world.perks.luck + ' • Detector ' + up.detector);
  }

  /* ---------- rendering ---------- */
  function resize() {
    const wrap = $('#stage'), L = world ? world.L : GM.layout(window.innerHeight > window.innerWidth);
    const availW = wrap.clientWidth, availH = wrap.clientHeight;
    if (!availW || !availH) return;
    const k = Math.min(availW / L.W, availH / L.H);
    canvasEl.style.width = Math.floor(L.W * k) + 'px'; canvasEl.style.height = Math.floor(L.H * k) + 'px';
    dpr = Math.min(2, k * (window.devicePixelRatio || 1));
    const w = Math.round(L.W * dpr), h = Math.round(L.H * dpr);
    if (canvasEl.width !== w || canvasEl.height !== h) { canvasEl.width = w; canvasEl.height = h; bg = null; }
  }

  let demo = null;
  function scene() {
    if (world) return world;
    const portrait = window.innerHeight > window.innerWidth;
    if (!demo || demo.level.portrait !== portrait) { demo = new GM.World(GM.generateLevel(3, { seed: 11, portrait }), {}, null, 1); resize(); }
    return demo;
  }

  function render(t) {
    const w = scene(), L = w.L, env = w.level.env.id;
    if (!bg || bg.env !== env || bg.W !== L.W || bg.cw !== canvasEl.width) { resize(); bg = { env, W: L.W, cw: canvasEl.width, img: GM.Art.background(L, env, canvasEl.width / L.W) }; }
    const k = canvasEl.width / L.W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg.img, 0, 0);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    for (let i = 0; i < 4; i++) GM.Art.cloud(ctx, env, ((t * (7 + i * 3) + i * 290) % (L.W + 160)) - 100, 24 + (i % 3) * 20, 0.65 + (i % 2) * 0.3);
    if (shake > 0.3) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    for (const o of w.objects) GM.Art.object(ctx, o, t);

    // Diamond Detector: ring the gems close to the current aim.
    if (w.perks.detector > 0) {
      const sx = Math.sin(w.angle), sy = Math.cos(w.angle), range = [0, 90, 190, 1e9][w.perks.detector];
      for (const o of w.objects) {
        const gemLike = GM.TYPES[o.type].kind === 'gem' || o.type === 'mole';
        if (!gemLike || Math.abs((o.x - L.px) * sy - (o.y - L.py) * sx) > range) continue;
        ctx.strokeStyle = 'rgba(120,240,255,' + (0.55 + 0.4 * Math.sin(t * 7)) + ')'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 11 + Math.sin(t * 7) * 2, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }

    // rope, claw and cargo
    const tip = w.tip();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3d2410'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(L.px, L.py); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    ctx.strokeStyle = '#d9b36c'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(L.px, L.py); ctx.lineTo(tip.x, tip.y); ctx.stroke(); ctx.setLineDash([]);
    if (w.cargo) {
      const c = w.tip(w.len + w.cargo.r * 0.75 + 6);
      GM.Art.object(ctx, w.cargo, t, c.x, c.y, true);
    }
    GM.Art.claw(ctx, tip.x, tip.y, w.angle, !w.cargo);
    GM.Art.winch(ctx, L.px, L.py, spin);
    GM.Art.miner(ctx, L.px - 58, L.py + 9, profile.character, spin, t, mood > 0 || w.targetMet && w.level.target > 0 ? 1 : 0);
    if (w.potionTime > 0) for (let i = 0; i < 4; i++) GM.Art.sparkle(ctx, L.px - 58 + Math.sin(t * 5 + i * 1.7) * 26, L.py - 34 + Math.cos(t * 4 + i * 2.1) * 34, 7, 0.8);

    for (const r of rings) {
      const p = r.age / 0.45;
      ctx.strokeStyle = 'rgba(255,200,80,' + (1 - p) + ')'; ctx.lineWidth = 10 * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * p, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,240,180,' + 0.4 * (1 - p) + ')'; ctx.fill();
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life); ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (1.5 - f.age) * 2));
      ctx.font = '900 ' + f.size + 'px Georgia,serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#3a1c05';
      ctx.strokeText(f.text, f.x, f.y - f.age * 26); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.age * 26);
    }
    ctx.globalAlpha = 1;
    // credit, painted into the scene
    ctx.font = '700 12px Georgia,serif'; ctx.textAlign = 'right'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText('Developed by CA Randal Rodrigues', L.W - 10, L.H - 10); ctx.fillStyle = '#ffe9b0'; ctx.fillText('Developed by CA Randal Rodrigues', L.W - 10, L.H - 10);
  }

  /* ---------- loop: fixed-step simulation, one render per frame ---------- */
  const STEP = 1 / 120;
  let last = 0, acc = 0;
  function advance(dt) {
    if (screen === 'play' && world && !paused) {
      acc += dt;
      while (acc >= STEP) { world.update(STEP); acc -= STEP; }
      handleEvents();
      if (world.phase !== 'swing') {
        spin += dt * (world.phase === 'out' ? 16 : -Math.max(2, world.pullSpeed(world.cargo) / 40));
        ropeTick -= dt;
        if (ropeTick <= 0) { GM.Audio.play('rope'); ropeTick = world.cargo ? Math.min(0.3, 30 / world.pullSpeed(world.cargo)) : 0.09; }
      }
      const sec = Math.ceil(world.time);
      if (sec !== lastSecond) { if (sec <= 10 && sec > 0) GM.Audio.play('tick'); lastSecond = sec; }
    }
    if (screen !== 'pause') {
      for (const p of particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
      particles = particles.filter(p => p.age < p.life);
      floats.forEach(f => f.age += dt); floats = floats.filter(f => f.age < 1.5);
      rings.forEach(r => r.age += dt); rings = rings.filter(r => r.age < 0.45);
      shake *= Math.pow(0.002, dt); mood = Math.max(0, mood - dt);
    }
  }
  function frame(ms) {
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms;
    advance(dt); render(ms / 1000);
    if (screen === 'play') updateHud(false);
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  function on(id, fn) { $(id).addEventListener('click', e => { GM.Audio.unlock(); GM.Audio.play('click'); e.currentTarget.blur(); fn(); }); }
  on('#btnPlay', newGame);
  on('#btnContinue', continueGame);
  on('#btnHow', () => show('how'));
  on('#btnSettings', () => { returnTo = 'menu'; syncSettings(); show('settings'); });
  on('#btnScores', () => { renderScores(); show('scores'); });
  on('#btnMiners', () => { renderMiners(); show('miners'); });
  on('#btnDaily', () => {
    const r = GM.claimDaily(profile, new Date());
    if (r) {
      save(); GM.Audio.play('buy');
      toast('Daily reward, day ' + r.streak, fmt(r.cash) + (r.dynamite ? ' and 1 dynamite' : '') + (profile.run ? ' added to your wallet' : ' saved for your next game'));
    }
    showMenu();
  });
  document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => { GM.Audio.unlock(); GM.Audio.play('click'); if (returnTo === 'pause') { returnTo = 'menu'; show('pause'); } else showMenu(); }));
  on('#btnNext', startLevel);
  on('#btnShop', openShop);
  on('#shopNext', startLevel);
  on('#shopMenu', showMenu);
  on('#btnRestart', newGame);
  on('#btnMenu', showMenu);
  on('#btnPause', pause);
  on('#btnResume', resume);
  on('#btnPauseSettings', () => { returnTo = 'pause'; syncSettings(); show('settings'); });
  on('#btnQuit', showMenu);
  on('#btnFinish', finishNow);
  on('#bDyn', () => use('dynamite'));
  on('#bPot', () => use('potion'));
  on('#bBomb', () => use('bomb'));
  document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('click', () => { GM.Audio.unlock(); toggleSound(); GM.Audio.play('click'); b.blur(); }));

  canvasEl.addEventListener('pointerdown', e => { e.preventDefault(); GM.Audio.unlock(); if (e.button === 0 || e.pointerType !== 'mouse') fire(); });
  canvasEl.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    GM.Audio.unlock();
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === 'play') {
      if ([' ', 'arrowdown', 'arrowup', 'enter'].includes(k)) e.preventDefault();
      if (e.repeat) return;
      if (k === ' ' || k === 'arrowdown') fire();
      else if (k === 'd' || k === 'arrowup') use('dynamite');
      else if (k === 's') use('potion');
      else if (k === 'b') use('bomb');
      else if (k === 'enter') finishNow();
      else if (k === 'p' || k === 'escape') pause();
      else if (k === 'm') toggleSound();
    } else if (screen === 'pause' && (k === 'p' || k === 'escape') && !e.repeat) resume();
    else if (k === 'm' && !e.repeat) toggleSound();
  });

  $('#setMusic').onchange = e => { profile.settings.music = e.target.checked; syncSettings(); save(); };
  $('#setSfx').onchange = e => { profile.settings.sfx = e.target.checked; syncSettings(); save(); };
  $('#setShake').onchange = e => { profile.settings.shake = e.target.checked; save(); };
  $('#setVolume').oninput = e => { profile.settings.volume = e.target.value / 100; syncSettings(); };
  $('#setVolume').onchange = () => { save(); GM.Audio.play('gold'); };
  let resetArmed = false;
  $('#btnReset').onclick = () => {
    if (!resetArmed) { resetArmed = true; $('#btnReset').textContent = 'Click again to erase everything'; setTimeout(() => { resetArmed = false; $('#btnReset').textContent = 'Reset all progress'; }, 3000); return; }
    resetArmed = false; $('#btnReset').textContent = 'Reset all progress';
    const settings = profile.settings; profile = GM.defaultProfile(); profile.settings = settings; world = null; returnTo = 'menu'; save(); toast('Progress erased', 'A fresh claim awaits.'); showMenu();
  };

  window.addEventListener('resize', () => { bg = null; resize(); });
  // The bars can change height (text wrapping), so follow the stage itself as well.
  if (window.ResizeObserver) new ResizeObserver(() => resize()).observe($('#stage'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (GM.Audio.ctx) GM.Audio.ctx.suspend(); } else if (GM.Audio.ctx) GM.Audio.ctx.resume(); });
  window.addEventListener('blur', pause);

  /* ---------- launcher heartbeat: lets the Python program exit when the window closes ---------- */
  if (window.__TOKEN__) {
    const ping = path => fetch(path, { method: 'POST', headers: { 'X-Token': window.__TOKEN__ }, keepalive: true }).catch(() => {});
    ping('/ping'); setInterval(() => ping('/ping'), 2000);
    window.addEventListener('pagehide', () => navigator.sendBeacon('/bye?token=' + window.__TOKEN__));
  }

  document.querySelectorAll('img[data-icon]').forEach(i => i.src = GM.Art.icon(i.dataset.icon, 32));
  GM.Audio.settings = profile.settings;
  syncSettings(); showMenu(); resize();
  requestAnimationFrame(ms => { last = ms; requestAnimationFrame(frame); });

  if (TEST) window.__gm = {
    get world() { return world; }, get profile() { return profile; }, get screen() { return screen; },
    save, startLevel, openShop, showMenu, handleEvents,
    step(seconds) { const n = Math.round(seconds * 120); for (let i = 0; i < n && world && !world.over; i++) world.update(STEP); handleEvents(); updateHud(true); }
  };
})();
