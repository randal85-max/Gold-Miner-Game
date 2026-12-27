"""Play levels 1-15 in the real UI (shop included), then hammer the game with random input."""
import pathlib, sys, random
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
url = (ROOT / "dist/game.html").as_uri() + "?test"
BOT = """() => { // fire at the best value-per-second target, using the live world
  const w = __gm.world;
  for (let guard = 0; guard < 200 && !w.over; guard++) {
    if (w.phase !== 'swing') { __gm.step(0.25); if (w.cargo && w.cargo.type === 'rock' && w.inv.dynamite) document.querySelector('#bDyn').click(); continue; }
    let best = null;
    for (let a = -1.29; a < 1.29; a += 0.006) { const h = w.raycast(a); if (!h || h.obj.vx || h.obj.type === 'barrel') continue;
      const v = h.obj.type === 'bag' ? 350 : h.obj.value, s = v / (h.dist / 620 + h.dist / w.pullSpeed(h.obj) + 1);
      if (!best || s > best.s) best = { a, s }; }
    if (!best) { w.fire(); __gm.step(0.25); continue; }
    for (let i = 0; i < 1000 && !w.over; i++) { const prev = w.angle; w.update(1/120); if ((prev - best.a) * (w.angle - best.a) <= 0) break; }
    w.fire(); __gm.step(0.25);
    if (w.targetMet && w.time < 25) break;
  }
  if (!w.over) { if (w.targetMet && !w.level.bonus) document.querySelector('#btnFinish').click(); else __gm.step(100); }
}"""
fail = []
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={"width": 1280, "height": 800}); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(url); p.click("#btnPlay")
    played = bonus = 0
    while True:
        p.wait_for_function("__gm.screen === 'play'")
        is_bonus = p.evaluate("__gm.world.level.bonus"); lv = p.evaluate("__gm.profile.run.level")
        if lv > 15: break
        p.evaluate(BOT); p.wait_for_function("__gm.screen === 'done' || __gm.screen === 'over'", timeout=8000)
        if p.evaluate("__gm.screen") == "over": fail.append("lost at level %d" % lv); break
        bonus += is_bonus; played += not is_bonus
        print("level", "bonus" if is_bonus else lv, "cleared, wallet", p.evaluate("__gm.profile.run.wallet"), "score", p.evaluate("__gm.profile.run.score"))
        p.click("#btnShop")
        for item in ("strength", "dynamite", "luck"):
            btn = p.locator('#shopList .card[data-id="%s"] button' % item)
            if btn.is_enabled(): btn.click()
        p.click("#shopNext")
    st = p.evaluate("({won: __gm.profile.stats.levelsWon15, hi: __gm.profile.stats.highestLevel, badge: !!__gm.profile.achievements.l15})")
    print("normal levels", played, "bonus rounds", bonus, st)
    if not (played == 15 and st["won"] == 1 and st["badge"]): fail.append("campaign incomplete")
    # random input, random screen sizes
    random.seed(7)
    keys = ["Space", "Enter", "d", "s", "b", "p", "Escape", "m", "ArrowDown", "ArrowUp"]
    for i in range(1500):
        r = random.random()
        if r < .45: p.keyboard.press(random.choice(keys))
        elif r < .80:
            vis = p.locator("button:visible")
            n = vis.count()
            if n:
                t = vis.nth(random.randrange(n))
                try:
                    if t.is_enabled(timeout=600) and t.get_attribute("id", timeout=600) != "btnReset": t.click(timeout=600)
                except Exception: pass     # covered or vanished mid-click
        elif r < .93: p.mouse.click(random.randrange(5, p.viewport_size["width"] - 5), random.randrange(5, p.viewport_size["height"] - 5))
        elif r < .95: p.set_viewport_size({"width": random.randrange(340, 1400), "height": random.randrange(500, 900)})
        else: p.evaluate("__gm.world && __gm.screen === 'play' && __gm.step(%f)" % (random.random() * 30))
    p.wait_for_timeout(800)
    bad = p.evaluate("""(() => { const s = JSON.stringify(__gm.profile); const r = __gm.profile.run;
        return /null,"level"|NaN/.test(s) || (r && (r.wallet < 0 || Object.values(r.inv).some(v => v < 0 || v > 9))); })()""")
    if bad: fail.append("bad state after random input")
    if errs: fail.append("errors: %s" % errs[:3])
    b.close()
print("FAILED" if fail else "PASSED", fail)
sys.exit(1 if fail else 0)
