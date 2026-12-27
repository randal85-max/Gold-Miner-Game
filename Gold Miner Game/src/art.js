/* ===== art.js : all game graphics are drawn here with the Canvas API. ===== */
GM.Art = (function () {
  const TAU = Math.PI * 2;
  const cache = new Map();

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function poly(g, pts) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
  function blob(rand, r, n, jag) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU, k = r * (1 - jag + rand() * jag * 1.6); pts.push([Math.cos(a) * k, Math.sin(a) * k * 0.9]); }
    return pts;
  }
  function ellipse(g, x, y, rx, ry, fill, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fillStyle = fill; g.fill(); }

  function nugget(g, r, rand, cols) {
    const pts = blob(rand, r, 13, 0.16);
    const grd = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r * 1.15);
    grd.addColorStop(0, cols[0]); grd.addColorStop(0.35, cols[1]); grd.addColorStop(0.75, cols[2]); grd.addColorStop(1, cols[3]);
    poly(g, pts); g.fillStyle = grd; g.fill(); g.lineWidth = 2; g.strokeStyle = cols[3]; g.stroke();
    g.save(); poly(g, pts); g.clip();
    for (let i = 0; i < 7 + r / 5; i++) {
      const x = (rand() - 0.5) * r * 1.6, y = (rand() - 0.5) * r * 1.4, s = r * (0.1 + rand() * 0.18);
      ellipse(g, x + s * 0.25, y + s * 0.3, s, s * 0.7, 'rgba(90,45,0,.28)', rand() * 3);
      ellipse(g, x, y, s * 0.85, s * 0.6, rand() < 0.5 ? cols[1] : cols[0], rand() * 3);
    }
    g.restore();
    ellipse(g, -r * 0.38, -r * 0.42, r * 0.2, r * 0.11, 'rgba(255,255,255,.85)', -0.6);
  }

  function gem(g, r, c) {
    const top = [[-r * 0.55, -r * 0.75], [r * 0.55, -r * 0.75]], mid = [[-r * 1.05, -r * 0.2], [-r * 0.35, -r * 0.2], [r * 0.35, -r * 0.2], [r * 1.05, -r * 0.2]], bot = [0, r];
    const face = (pts, col) => { poly(g, pts); g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.stroke(); };
    face([top[0], top[1], mid[2], mid[1]], c[0]);
    face([top[0], mid[1], mid[0]], c[1]); face([top[1], mid[3], mid[2]], c[2]);
    face([mid[0], mid[1], bot], c[2]); face([mid[1], mid[2], bot], c[1]); face([mid[2], mid[3], bot], c[3]);
    ellipse(g, -r * 0.2, -r * 0.5, r * 0.2, r * 0.09, '#fff', -0.3);
  }

  function rock(g, r, rand) {
    const pts = blob(rand, r, 10, 0.15);
    const grd = g.createLinearGradient(-r, -r, r, r);
    grd.addColorStop(0, '#b8aea4'); grd.addColorStop(0.5, '#7d736b'); grd.addColorStop(1, '#47403b');
    poly(g, pts); g.fillStyle = grd; g.fill(); g.strokeStyle = '#332e2a'; g.lineWidth = 2; g.stroke();
    g.save(); poly(g, pts); g.clip();
    for (let i = 0; i < 40; i++) ellipse(g, (rand() - 0.5) * 2 * r, (rand() - 0.5) * 2 * r, 1 + rand() * 2, 1 + rand(), rand() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.28)');
    g.strokeStyle = 'rgba(30,25,20,.6)'; g.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      let x = (rand() - 0.5) * r, y = -r * 0.8 + rand() * r * 0.4; g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 4; j++) { x += (rand() - 0.5) * r * 0.55; y += r * 0.28; g.lineTo(x, y); }
      g.stroke();
    }
    g.restore();
  }

  function bag(g, r) {
    const grd = g.createRadialGradient(-r * 0.3, 0, 2, 0, r * 0.2, r * 1.2);
    grd.addColorStop(0, '#e8c48a'); grd.addColorStop(1, '#8a5a2b');
    g.beginPath(); g.moveTo(-r * 0.3, -r * 0.5);
    g.bezierCurveTo(-r * 1.35, 0, -r * 1.05, r, 0, r); g.bezierCurveTo(r * 1.05, r, r * 1.35, 0, r * 0.3, -r * 0.5); g.closePath();
    g.fillStyle = grd; g.fill(); g.strokeStyle = '#5a3716'; g.lineWidth = 2; g.stroke();
    poly(g, [[-r * 0.3, -r * 0.55], [-r * 0.6, -r], [-r * 0.15, -r * 0.82], [0, -r * 1.05], [r * 0.2, -r * 0.82], [r * 0.6, -r], [r * 0.3, -r * 0.55]]);
    g.fillStyle = '#c99b5e'; g.fill(); g.stroke();
    g.fillStyle = '#c0392b'; g.fillRect(-r * 0.38, -r * 0.62, r * 0.76, r * 0.17);
    g.font = '900 ' + Math.round(r * 1.05) + 'px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3; g.strokeStyle = '#4a2a0c'; g.strokeText('?', 0, r * 0.28); g.fillStyle = '#ffe37a'; g.fillText('?', 0, r * 0.28);
  }

  function barrel(g, r) {
    const w = r * 0.82, h = r;
    const grd = g.createLinearGradient(-w, 0, w, 0);
    grd.addColorStop(0, '#6d1a0e'); grd.addColorStop(0.35, '#e0462b'); grd.addColorStop(1, '#6d1a0e');
    g.beginPath(); g.moveTo(-w * 0.8, -h); g.quadraticCurveTo(-w * 1.25, 0, -w * 0.8, h); g.lineTo(w * 0.8, h); g.quadraticCurveTo(w * 1.25, 0, w * 0.8, -h); g.closePath();
    g.fillStyle = grd; g.fill(); g.strokeStyle = '#3b0d06'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#3c3c44'; g.fillRect(-w * 0.95, -h * 0.68, w * 1.9, h * 0.16); g.fillRect(-w * 0.95, h * 0.52, w * 1.9, h * 0.16);
    g.fillStyle = '#ffd84d'; g.fillRect(-w * 0.9, -h * 0.28, w * 1.8, h * 0.56);
    g.fillStyle = '#4a1005'; g.font = '900 ' + Math.round(r * 0.52) + 'px Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TNT', 0, 1);
  }

  function chest(g, r) {
    const w = r * 1.05, h = r * 0.75;
    g.lineWidth = 2; g.strokeStyle = '#3a1d08';
    const wood = g.createLinearGradient(0, -r, 0, r); wood.addColorStop(0, '#b06a2c'); wood.addColorStop(1, '#5c300f');
    g.fillStyle = wood;
    g.beginPath(); g.moveTo(-w, -h * 0.15); g.quadraticCurveTo(-w, -h * 1.15, 0, -h * 1.15); g.quadraticCurveTo(w, -h * 1.15, w, -h * 0.15); g.closePath(); g.fill(); g.stroke();
    g.fillRect(-w, -h * 0.15, w * 2, h * 1.1); g.strokeRect(-w, -h * 0.15, w * 2, h * 1.1);
    g.fillStyle = '#f4c430';
    g.fillRect(-w, -h * 0.2, w * 2, h * 0.17);
    for (const x of [-w * 0.72, w * 0.55]) g.fillRect(x, -h, w * 0.17, h * 1.95);
    g.fillRect(-w * 0.18, -h * 0.2, w * 0.36, h * 0.5); ellipse(g, 0, h * 0.02, 3, 3, '#3a1d08');
  }

  function bone(g, r) {
    g.rotate(-0.5); g.fillStyle = '#efe6cf'; g.strokeStyle = '#8d7f5f'; g.lineWidth = 2;
    for (const s of [-1, 1]) for (const t of [-1, 1]) { g.beginPath(); g.arc(s * r * 0.75, t * r * 0.2, r * 0.27, 0, TAU); g.fill(); g.stroke(); }
    g.fillRect(-r * 0.75, -r * 0.2, r * 1.5, r * 0.4);
  }

  function skull(g, r) {
    g.fillStyle = '#e9e0c9'; g.strokeStyle = '#7d7052'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, -r * 0.15, r * 0.82, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(r * 0.42, r * 0.85); g.lineTo(-r * 0.42, r * 0.85); g.closePath(); g.fill(); g.stroke();
    ellipse(g, -r * 0.33, -r * 0.1, r * 0.23, r * 0.27, '#3b2f20'); ellipse(g, r * 0.33, -r * 0.1, r * 0.23, r * 0.27, '#3b2f20');
    poly(g, [[0, r * 0.18], [-r * 0.12, r * 0.42], [r * 0.12, r * 0.42]]); g.fillStyle = '#3b2f20'; g.fill();
    g.beginPath(); for (const x of [-0.2, 0, 0.2]) { g.moveTo(r * x, r * 0.6); g.lineTo(r * x, r * 0.85); } g.stroke();
  }

  function mole(g, r) {
    ellipse(g, 0, 2, r * 1.15, r * 0.75, '#6b4a3a'); ellipse(g, r * 0.95, 4, r * 0.38, r * 0.3, '#7d5a48');
    ellipse(g, r * 1.28, 4, r * 0.14, r * 0.13, '#f29ba4'); ellipse(g, r * 0.8, -3, 2.6, 2.6, '#120b07');
    for (const x of [-0.6, 0.35]) ellipse(g, r * x, r * 0.75, r * 0.26, r * 0.16, '#f2b5a0');
    g.save(); g.translate(-r * 0.15, -r * 0.65); gem(g, r * 0.55, ['#e8fbff', '#8fe3ff', '#b9f0ff', '#4cc4ee']); g.restore();
  }

  function draw(g, o) {
    const rand = GM.rng(o.seed || 7), r = o.r;
    switch (o.type) {
      case 'smallGold': case 'medGold': case 'largeGold': case 'giantGold': nugget(g, r, rand, ['#fff6b0', '#ffd42a', '#e09400', '#8a5200']); break;
      case 'silver': nugget(g, r, rand, ['#ffffff', '#d6dee6', '#8f9cab', '#4e5866']); break;
      case 'diamond': gem(g, r, ['#f1fdff', '#9fe8ff', '#c6f3ff', '#4ab8e6']); break;
      case 'emerald': gem(g, r, ['#d8ffe6', '#3fe08a', '#7df2b2', '#0d8f4f']); break;
      case 'ruby': gem(g, r, ['#ffe0e6', '#ff4d6d', '#ff8499', '#a80f30']); break;
      case 'rareDiamond': gem(g, r, ['#fff0fd', '#ff8ae0', '#ffc2f0', '#a43ec9']); break;
      case 'rock': rock(g, r, rand); break;
      case 'bag': bag(g, r); break;
      case 'barrel': barrel(g, r); break;
      case 'chest': chest(g, r); break;
      case 'bone': bone(g, r); break;
      case 'skull': skull(g, r); break;
      case 'mole': mole(g, r); break;
    }
  }

  /* Cached sprite at 2x resolution. */
  function sprite(o) {
    const key = o.type + ':' + o.seed + ':' + o.r.toFixed(1);
    let c = cache.get(key);
    if (!c) {
      const s = Math.ceil(o.r * 3.2);
      c = canvas(s * 2, s * 2);
      const g = c.getContext('2d'); g.scale(2, 2); g.translate(s / 2, s / 2); draw(g, o);
      if (cache.size > 600) cache.clear();
      cache.set(key, c);
    }
    return c;
  }

  function sparkle(g, x, y, s, a) {
    g.save(); g.globalAlpha = a; g.translate(x, y); g.fillStyle = '#fff';
    poly(g, [[0, -s], [s * 0.2, -s * 0.2], [s, 0], [s * 0.2, s * 0.2], [0, s], [-s * 0.2, s * 0.2], [-s, 0], [-s * 0.2, -s * 0.2]]);
    g.fill(); g.restore();
  }

  function object(g, o, t, x, y, inClaw) {
    x = x === undefined ? o.x : x; y = y === undefined ? o.y : y;
    const s = Math.ceil(o.r * 3.2);
    if (o.hidden && !inClaw) {            // buried chest: only a mound and a glint
      ellipse(g, x, y + 6, o.r * 1.05, o.r * 0.7, 'rgba(60,32,10,.55)');
      ellipse(g, x, y + 2, o.r * 0.8, o.r * 0.45, 'rgba(120,75,35,.8)');
      g.fillStyle = '#f4c430'; g.fillRect(x - 6, y - 8, 12, 5);
      sparkle(g, x + 7, y - 8, 7, Math.max(0, Math.sin(t * 3 + o.seed)));
      return;
    }
    g.save(); g.translate(x, y);
    if (o.type === 'mole') { if (o.vx < 0) g.scale(-1, 1); g.translate(0, inClaw ? 0 : Math.sin(t * 12) * 1.5); }
    g.drawImage(sprite(o), -s / 2, -s / 2, s, s);
    g.restore();
    const kind = GM.TYPES[o.type].kind;
    if (kind === 'gem') { sparkle(g, x + o.r * 0.6, y - o.r * 0.6, 8, Math.max(0, Math.sin(t * 4 + o.seed % 7))); sparkle(g, x - o.r * 0.7, y + o.r * 0.1, 5, Math.max(0, Math.sin(t * 3 + o.seed % 5))); }
    else if (kind === 'gold') sparkle(g, x - o.r * 0.45, y - o.r * 0.45, 4 + o.r * 0.14, Math.max(0, Math.sin(t * 2 + o.seed % 11) - 0.6) * 2.4);
    else if (o.type === 'barrel' && !inClaw) sparkle(g, x + 4, y - o.r - 3, 6, 0.5 + 0.5 * Math.sin(t * 9 + o.seed));
  }

  const THEMES = {
    desert: { sky: ['#4aa8e8', '#bfe6fb'], far: '#d99a5b', near: '#b9713a', ground: '#e0a44c', soil: ['#a9672f', '#8a4f22', '#6b3a18', '#4c2810'], sun: '#fff1a8', cloud: 'rgba(255,255,255,.92)' },
    canyon: { sky: ['#f08a4b', '#ffd7a1'], far: '#b8503a', near: '#8c3326', ground: '#cf6b38', soil: ['#9c4426', '#7e331d', '#602516', '#43180f'], sun: '#ffe08a', cloud: 'rgba(255,238,220,.85)' },
    frost: { sky: ['#5d8fd6', '#d9ecff'], far: '#9db9d8', near: '#6b8bb3', ground: '#eef6ff', soil: ['#7f6a62', '#66544f', '#4d3f3d', '#362c2d'], sun: '#ffffff', cloud: 'rgba(255,255,255,.95)' },
    night: { sky: ['#0b1036', '#44357a'], far: '#2c2457', near: '#1b1640', ground: '#8a6a58', soil: ['#5a3a4a', '#472c3e', '#342033', '#221527'], sun: '#e9edff', cloud: 'rgba(170,170,220,.35)' },
    lava: { sky: ['#3b0d12', '#c2451f'], far: '#4a1a1a', near: '#2b0f10', ground: '#5b3028', soil: ['#46201a', '#351712', '#27100e', '#1a0a09'], sun: '#ff9b3d', cloud: 'rgba(90,50,50,.6)' }
  };

  function background(L, envId, scale) {
    const th = THEMES[envId], c = canvas(Math.round(L.W * scale), Math.round(L.H * scale)), g = c.getContext('2d');
    g.scale(scale, scale);
    const rand = GM.rng(envId.length * 977 + L.W);
    let grd = g.createLinearGradient(0, 0, 0, L.ground); grd.addColorStop(0, th.sky[0]); grd.addColorStop(1, th.sky[1]);
    g.fillStyle = grd; g.fillRect(0, 0, L.W, L.ground);
    if (envId === 'night') for (let i = 0; i < 70; i++) ellipse(g, rand() * L.W, rand() * L.ground * 0.8, rand() * 1.3, rand() * 1.3, '#fff');
    ellipse(g, L.W * 0.87, 42, 36, 36, 'rgba(255,255,220,.22)'); ellipse(g, L.W * 0.87, 42, 23, 23, th.sun);
    const range = (col, base, amp, step) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, L.ground);
      for (let x = 0; x <= L.W + step; x += step) { const h = base + rand() * amp; g.lineTo(x - step * 0.25, L.ground - h); g.lineTo(x + step * 0.2, L.ground - h); g.lineTo(x + step * 0.55, L.ground - h * 0.45); }
      g.lineTo(L.W + step, L.ground); g.fill();
    };
    range(th.far, 40, 50, 130); range(th.near, 14, 34, 90);
    // soil layers
    const depth = L.H - L.ground;
    th.soil.forEach((col, i) => {
      g.fillStyle = col; g.beginPath(); const y0 = L.ground + depth * i / 4;
      g.moveTo(0, L.H); g.lineTo(0, y0);
      for (let x = 0; x <= L.W; x += 40) g.lineTo(x, y0 + (i ? Math.sin(x * 0.02 + i * 2) * 7 + rand() * 6 : 0));
      g.lineTo(L.W, L.H); g.fill();
    });
    for (let i = 0; i < 900; i++) {
      const y = L.ground + 12 + rand() * (depth - 12);
      ellipse(g, rand() * L.W, y, 1 + rand() * 3.5, 1 + rand() * 2, rand() < 0.5 ? 'rgba(255,215,150,.13)' : 'rgba(0,0,0,.2)', rand() * 3);
    }
    g.fillStyle = th.ground; g.fillRect(0, L.ground - 5, L.W, 14);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, L.ground + 9, L.W, 5);
    for (let i = 0; i < 90; i++) ellipse(g, rand() * L.W, L.ground + 2, 2 + rand() * 3, 1.5 + rand() * 2, 'rgba(255,255,255,.18)');
    // cacti or rocks on the surface
    const deco = x => {
      if (envId === 'desert' || envId === 'canyon') {
        g.strokeStyle = '#3f7f3a'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, L.ground - 4); g.lineTo(x, L.ground - 46); g.stroke();
        g.lineWidth = 6; g.beginPath(); g.moveTo(x, L.ground - 22); g.lineTo(x - 13, L.ground - 24); g.lineTo(x - 13, L.ground - 38); g.moveTo(x, L.ground - 30); g.lineTo(x + 13, L.ground - 32); g.lineTo(x + 13, L.ground - 42); g.stroke();
      } else {
        poly(g, [[x - 24, L.ground - 3], [x - 8, L.ground - 34], [x + 6, L.ground - 20], [x + 14, L.ground - 27], [x + 28, L.ground - 3]]); g.fillStyle = th.near; g.fill();
        if (envId === 'frost') { poly(g, [[x - 14, L.ground - 22], [x - 8, L.ground - 34], [x + 1, L.ground - 24]]); g.fillStyle = '#fff'; g.fill(); }
      }
    };
    deco(70); deco(L.W - 95);
    // wooden platform
    const x0 = L.px - 130, y = L.py + 8;
    g.fillStyle = '#5a3414'; for (const x of [x0 + 14, x0 + 70, x0 + 180, x0 + 236]) g.fillRect(x, y, 11, L.ground - y + 4);
    g.strokeStyle = '#5a3414'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0 + 20, y + 2); g.lineTo(x0 + 74, L.ground); g.moveTo(x0 + 242, y + 2); g.lineTo(x0 + 186, L.ground); g.stroke();
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#a5682c' : '#b97a37'; g.fillRect(x0 + i * 26, y, 26, 11); g.strokeStyle = '#5a3414'; g.lineWidth = 1.5; g.strokeRect(x0 + i * 26, y, 26, 11); }
    return c;
  }

  function cloud(g, envId, x, y, s) {
    g.fillStyle = THEMES[envId].cloud; g.beginPath();
    for (const [dx, dy, r] of [[0, 0, 16], [20, -8, 20], [42, 0, 15], [20, 4, 18]]) { g.moveTo(x + (dx + r) * s, y + dy * s); g.arc(x + dx * s, y + dy * s, r * s, 0, TAU); }
    g.fill();
  }

  const LOOKS = {
    pete: { hat: '#8a5a24', shirt: '#c0392b', pants: '#36547a', beard: '#e8e2d6', hair: '#d6cfc0', skin: '#e9b184' },
    dana: { hat: '#e8a21c', shirt: '#2e8b57', pants: '#5b3a29', beard: null, hair: '#b23a1e', skin: '#f0bd94' },
    lou: { hat: '#2f7d32', shirt: '#6a3d9a', pants: '#3a3a3a', beard: '#8a4b14', hair: '#8a4b14', skin: '#d99a6c' },
    ike: { hat: '#59636e', shirt: '#1f4f8f', pants: '#2b2b33', beard: '#2b1b10', hair: '#2b1b10', skin: '#a86b43' }
  };

  /* Miner stands beside the winch; `spin` turns the crank while hauling. */
  function miner(g, x, y, id, spin, t, mood) {
    const k = LOOKS[id] || LOOKS.pete;
    g.save(); g.translate(x, y); g.lineCap = 'round';
    const bob = Math.sin(t * 3) * 1;
    g.fillStyle = '#3a2413'; g.fillRect(-17, -7, 15, 8); g.fillRect(4, -7, 15, 8);
    g.fillStyle = k.pants; g.fillRect(-13, -27, 11, 21); g.fillRect(3, -27, 11, 21);
    g.translate(0, bob);
    g.fillStyle = k.shirt; g.beginPath(); g.moveTo(-17, -26); g.lineTo(-13, -53); g.lineTo(14, -53); g.lineTo(18, -26); g.fill();
    g.fillStyle = k.pants; g.fillRect(-9, -40, 19, 15); g.fillRect(-10, -52, 3, 14); g.fillRect(8, -52, 3, 14);
    ellipse(g, 1, -63, 12, 12, k.skin);
    if (id === 'dana') { ellipse(g, -11, -58, 6, 12, k.hair); ellipse(g, 13, -58, 5, 10, k.hair); }
    ellipse(g, -3, -65, 1.8, 2, '#24150a'); ellipse(g, 7, -65, 1.8, 2, '#24150a');
    ellipse(g, 3, -61, 3.4, 2.8, '#d38d66');
    if (k.beard) { g.fillStyle = k.beard; g.beginPath(); g.moveTo(-10, -59); g.quadraticCurveTo(1, -36, 13, -59); g.quadraticCurveTo(1, -54, -10, -59); g.fill(); }
    g.strokeStyle = '#6e2d18'; g.lineWidth = 1.6; g.beginPath(); g.arc(2, mood > 0 ? -59 : -55, 4, mood > 0 ? 0.3 : 3.6, mood > 0 ? 2.8 : 5.8); g.stroke();
    ellipse(g, 1, -72, 21, 4.5, k.hat); g.fillStyle = k.hat; g.beginPath(); g.ellipse(1, -73, 12, 13, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-11, -77, 24, 3.5);
    // arm to the crank handle
    const hx = 30 + Math.cos(spin) * 8, hy = -26 + Math.sin(spin) * 8;
    g.strokeStyle = k.shirt; g.lineWidth = 8; g.beginPath(); g.moveTo(10, -47); g.lineTo(21, -35); g.lineTo(hx, hy); g.stroke();
    ellipse(g, hx, hy, 4.5, 4.5, k.skin);
    g.restore();
  }

  function winch(g, px, py, spin) {
    g.fillStyle = '#5a3414'; g.fillRect(px - 18, py - 6, 6, 16); g.fillRect(px + 12, py - 6, 6, 16);
    g.save(); g.translate(px, py - 6);
    ellipse(g, 0, 0, 13, 13, '#8d949c'); ellipse(g, 0, 0, 9, 9, '#c89b4a'); ellipse(g, 0, 0, 3, 3, '#3c3c44');
    g.strokeStyle = '#3c3c44'; g.lineWidth = 2.5; g.rotate(spin); g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.moveTo(0, -12); g.lineTo(0, 12); g.stroke();
    g.restore();
  }

  function claw(g, x, y, angle, open) {
    g.save(); g.translate(x, y); g.rotate(-angle);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const spread = open ? 1 : 0.55;
    for (const [w, col] of [[6.5, '#3b4046'], [3, '#cfd6de']]) {
      g.strokeStyle = col; g.lineWidth = w;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 3, 2); g.lineTo(s * 14 * spread, 9); g.lineTo(s * 6 * spread, 19); g.stroke(); }
    }
    ellipse(g, 0, 1, 7, 6, '#7b838d'); ellipse(g, 0, 0, 2.5, 2.5, '#e9edf2');
    g.restore();
  }

  /* Small icons for the shop, HUD and menus. */
  function icon(id, size) {
    const c = canvas(size * 2, size * 2), g = c.getContext('2d');
    g.scale(size / 32, size / 32); g.translate(32, 32);
    const stick = x => { g.fillStyle = '#d63a22'; g.fillRect(x - 6, -12, 12, 34); g.fillStyle = '#ff7a5c'; g.fillRect(x - 3, -12, 3, 34); };
    switch (id) {
      case 'dynamite': stick(-13); stick(0); stick(13); g.fillStyle = '#e8c27a'; g.fillRect(-21, 2, 42, 7); g.strokeStyle = '#4a3418'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(2, -27, 17, -22); g.stroke(); sparkle(g, 19, -22, 9, 1); break;
      case 'strength': g.fillStyle = '#4b535e'; g.fillRect(-20, -4, 40, 8); for (const s of [-1, 1]) { g.fillRect(s * 20 - 5, -18, 10, 36); g.fillRect(s * 27 - 3, -11, 6, 22); } break;
      case 'luck': g.fillStyle = '#2e9b46'; for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2 + 0.78); ellipse(g, 0, -13, 9, 12, '#35ad50'); g.restore(); } ellipse(g, 0, 0, 4, 4, '#f4c430'); break;
      case 'detector': g.strokeStyle = '#6b4a2a'; g.lineWidth = 7; g.beginPath(); g.moveTo(8, 8); g.lineTo(24, 24); g.stroke(); ellipse(g, -6, -6, 19, 19, '#caa14a'); ellipse(g, -6, -6, 14, 14, '#dff6ff'); g.translate(-6, -5); gem(g, 9, ['#f1fdff', '#6fd8ff', '#a6e9ff', '#2a98cc']); break;
      case 'extraTime': ellipse(g, 0, 2, 23, 23, '#caa14a'); ellipse(g, 0, 2, 18, 18, '#fff8e2'); g.fillStyle = '#caa14a'; g.fillRect(-4, -27, 8, 8); g.strokeStyle = '#4a2a0c'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 2); g.lineTo(10, 8); g.stroke(); break;
      case 'potion': g.fillStyle = '#d7eefa'; g.fillRect(-6, -22, 12, 16); ellipse(g, 0, 7, 19, 18, '#d7eefa'); ellipse(g, 0, 10, 15, 13, '#8e44ce'); ellipse(g, -6, 5, 4, 5, 'rgba(255,255,255,.7)'); g.fillStyle = '#8a5a2b'; g.fillRect(-8, -27, 16, 8); break;
      case 'bomb': ellipse(g, -2, 5, 20, 20, '#2b2f36'); ellipse(g, -9, -2, 6, 5, '#7b838d'); g.fillStyle = '#4b535e'; g.fillRect(6, -19, 11, 10); g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(11, -18); g.quadraticCurveTo(14, -29, 24, -25); g.stroke(); sparkle(g, 24, -24, 8, 1); break;
      default: nugget(g, 24, GM.rng(5), ['#fff6b0', '#ffd42a', '#e09400', '#8a5200']);
    }
    return c.toDataURL();
  }

  function portrait(id) {
    const c = canvas(160, 180), g = c.getContext('2d'); g.scale(2, 2); miner(g, 30, 86, id, 1.2, 0, 1); return c.toDataURL();
  }

  return { object, background, cloud, miner, winch, claw, icon, portrait, sparkle, draw };
})();
