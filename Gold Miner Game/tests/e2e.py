"""End-to-end test: runs the real .py launcher and drives the game in Chromium."""
import json, os, pathlib, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
PORT = 8791
BASE = "http://127.0.0.1:%d/?test" % PORT
home = tempfile.mkdtemp()
sys.path.insert(0, str(ROOT / 'tests'))
from common import make_target, wait_up, stop
target = make_target(home)
results = []

def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(detail)), flush=True)

def start_server():
    cmd, env = target()
    p = subprocess.Popen(cmd + ["--no-open", "--port", str(PORT)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wait_up(PORT)
    return p

def stop_server(p):
    stop(p, PORT)

server = start_server()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        ext = []
        page.on("request", lambda r: not r.url.startswith(("http://127.0.0.1", "data:")) and ext.append(r.url))
        ev = page.evaluate
        screen = lambda: ev("__gm.screen")
        def click(sel): page.click(sel); page.wait_for_timeout(120)
        page.goto(BASE); page.wait_for_timeout(700)
        check("menu loads", screen() == "menu")
        check("title", "Developed by CA Randal Rodrigues" in page.title())
        check("credit visible on menu", page.is_visible("#menu >> text=CA Randal Rodrigues"))
        page.screenshot(path=SHOTS / "01_menu.png")

        for btn, scr in [("#btnHow", "how"), ("#btnSettings", "settings"), ("#btnScores", "scores"), ("#btnMiners", "miners")]:
            click(btn); check("open " + scr, screen() == scr)
            page.screenshot(path=SHOTS / ("02_%s.png" % scr))
            click("#%s .back" % scr); check("back from " + scr, screen() == "menu")

        click("#btnDaily")
        check("daily reward claimed once", ev("__gm.profile.gift.cash") == 300 and not page.is_visible("#btnDaily"))

        click("#btnPlay")
        check("Play starts immediately", screen() == "play" and ev("__gm.world.level.level") == 1)
        check("daily cash applied to run", ev("__gm.profile.run.wallet") == 300)
        check("target and timer in HUD", page.inner_text("#hTarget") == "$650" and int(page.inner_text("#hTime")) >= 59)
        a = ev("__gm.world.angle"); page.wait_for_timeout(300); check("claw swinging", ev("__gm.world.angle") != a)
        page.wait_for_timeout(2300); page.screenshot(path=SHOTS / "03_level1.png")
        check("music scheduler running", ev("GM.Audio.ctx && GM.Audio.ctx.state === 'running' && GM.Audio.step > 5"))

        page.keyboard.press("Space"); page.wait_for_timeout(80)
        check("space fires", ev("__gm.world.phase") != "swing")
        check("release sound", "release" in ev("GM.Audio.log"))
        ev("__gm.step(12)")
        page.mouse.click(640, 500); page.wait_for_timeout(60)
        check("mouse click fires", ev("__gm.world.phase") != "swing")
        ev("__gm.step(12)"); page.keyboard.press("ArrowDown"); page.wait_for_timeout(60)
        check("arrow down fires", ev("__gm.world.phase") != "swing")
        ev("__gm.step(12)")

        # aim at a real object with real input and watch it arrive
        ev("""(() => { const w = __gm.world; w.time = 60; const o = w.objects.find(o => o.type === 'medGold' && w.raycast(Math.atan2(o.x-w.L.px,o.y-w.L.py)).obj === o);
                 window.__aim = o; w.angle = Math.atan2(o.x-w.L.px, o.y-w.L.py); w.phase = 'out'; })()""")
        page.wait_for_function("__gm.world.cargo !== null", timeout=5000)
        page.screenshot(path=SHOTS / "04_hauling.png")
        before = ev("__gm.world.money")
        page.wait_for_function("__gm.world.phase === 'swing'", timeout=15000)
        check("real-time haul pays $250+", ev("__gm.world.money") - before >= 250)
        page.wait_for_timeout(900)
        check("money counter catches up", page.inner_text("#hMoney") == "${:,}".format(ev("__gm.world.money")))
        check("collected counter", int(page.inner_text("#hCount")) == ev("__gm.world.collected") >= 1)

        # pause freezes, resume continues
        page.keyboard.press("p"); t = ev("__gm.world.time"); page.wait_for_timeout(600)
        check("pause freezes timer", screen() == "pause" and ev("__gm.world.time") == t)
        page.screenshot(path=SHOTS / "05_pause.png")
        click("#btnPauseSettings"); check("settings from pause", screen() == "settings")
        click("#settings .back"); check("back to pause", screen() == "pause")
        page.keyboard.press("Escape"); check("esc resumes", screen() == "play")
        click("#btnPause"); click("#btnResume"); check("pause/resume buttons", screen() == "play")

        click("#panel .soundBtn")
        check("mute button", not ev("__gm.profile.settings.music") and not ev("__gm.profile.settings.sfx") and ev("GM.Audio.musicGain.gain.value") == 0)
        page.keyboard.press("m"); check("M unmutes", ev("__gm.profile.settings.music"))

        # dynamite via key and button
        def load(type_):
            ev("""(t) => { const w = __gm.world; w.phase='back'; w.len=300; w.angle=0; const T=GM.TYPES[t];
                  w.cargo={id:999,type:t,x:0,y:0,r:T.r,value:T.value,weight:T.weight,seed:3,vx:0}; }""", type_)
        ev("__gm.world.inv.dynamite = 2; __gm.world.inv.potion = 1; __gm.world.inv.bomb = 1")
        load("rock"); page.keyboard.press("d"); page.wait_for_timeout(120)
        check("dynamite key", ev("__gm.world.inv.dynamite") == 1 and ev("__gm.world.cargo") is None)
        page.screenshot(path=SHOTS / "06_boom.png")
        load("rock"); page.wait_for_timeout(60); click("#bDyn")
        check("dynamite button", ev("__gm.world.inv.dynamite") == 0)
        click("#bPot"); check("potion button", ev("__gm.world.potionTime") > 10)
        ev("__gm.step(8)"); n = ev("__gm.world.objects.length")
        page.wait_for_function("__gm.world.phase === 'swing'"); click("#bBomb")
        check("bomb button", ev("__gm.world.inv.bomb") == 0)

        # win the level early
        ev("__gm.world.money = 900"); page.wait_for_timeout(200)
        check("finish button appears", page.is_visible("#btnFinish"))
        click("#btnFinish"); page.wait_for_function("__gm.screen === 'done'")
        check("level complete screen", "LEVEL 1 COMPLETE" in page.inner_text("#doneTitle"))
        check("time bonus listed", "Time bonus" in page.inner_text("#doneRows"))
        check("run advanced", ev("__gm.profile.run.level") == 2 and ev("__gm.profile.run.atShop"))
        page.wait_for_timeout(1600); page.screenshot(path=SHOTS / "07_done.png")

        click("#btnShop"); check("shop opens", screen() == "shop")
        ev("__gm.profile.run.wallet = 50000; __gm.openShop()")
        bought = {}
        for item in ["dynamite", "strength", "luck", "detector", "extraTime", "potion", "bomb"]:
            w0 = ev("__gm.profile.run.wallet")
            owned = "(__gm.profile.run.inv['%s'] ?? __gm.profile.run.up['%s'])" % (item, item)
            n0 = ev(owned); click('#shopList .card[data-id="%s"] button' % item)
            check("buy " + item, ev(owned) == n0 + 1 and ev("__gm.profile.run.wallet") < w0)
        page.screenshot(path=SHOTS / "08_shop.png")
        ev("__gm.profile.run.wallet = 0; __gm.openShop()")
        check("cannot buy without money", page.eval_on_selector_all("#shopList button", "b => b.every(x => x.disabled)"))

        # reload: progress persists
        saved = ev("JSON.stringify(__gm.profile.run)")
        page.reload(); page.wait_for_timeout(600)
        check("run restored after reload", ev("JSON.stringify(__gm.profile.run)") == saved)
        check("continue button", "Level 2" in page.inner_text("#btnContinue"))
        click("#btnContinue"); check("continue returns to shop", screen() == "shop")
        click("#shopNext")
        check("level 2 starts", screen() == "play" and ev("__gm.world.level.level") == 2)
        check("extra time gives 75s", ev("__gm.world.time") > 74)
        check("perks reach the world", ev("__gm.world.perks.strength === 1 && __gm.world.perks.luck === 1 && __gm.world.perks.detector === 1"))
        page.wait_for_timeout(2400); page.screenshot(path=SHOTS / "09_level2.png")

        # blur pauses
        ev("window.dispatchEvent(new Event('blur'))"); check("losing focus pauses", screen() == "pause")
        click("#btnQuit"); check("quit to menu", screen() == "menu")

        # every environment renders, late-level specials
        for lv in (4, 7, 10, 13):
            ev("(n) => { __gm.profile.run.level = n; __gm.profile.run.up.detector = 3; __gm.startLevel(); }", lv)
            page.wait_for_timeout(2500); page.screenshot(path=SHOTS / ("10_env_l%d.png" % lv))
        # bonus level
        ev("__gm.profile.run.bonusPending = true; __gm.startLevel()"); page.wait_for_timeout(500)
        check("bonus level", page.inner_text("#hLevel") == "BONUS" and ev("__gm.world.time") <= 30)
        page.screenshot(path=SHOTS / "11_bonus.png")
        ev("__gm.step(31)"); page.wait_for_function("__gm.screen === 'done'")
        check("bonus completes", "BONUS" in page.inner_text("#doneTitle"))

        # game over by real timer expiry
        click("#btnNext"); ev("__gm.world.time = 0.5")
        page.wait_for_function("__gm.screen === 'over'", timeout=5000)
        check("game over on timeout", "Levels completed" in page.inner_text("#overRows") and ev("__gm.profile.run") is None)
        check("high score recorded", ev("__gm.profile.highScores.length") >= 1)
        page.wait_for_timeout(900); page.screenshot(path=SHOTS / "12_over.png")
        click("#btnRestart"); check("restart", screen() == "play" and ev("__gm.world.level.level") == 1)
        ev("__gm.step(61)"); page.wait_for_function("__gm.screen === 'over'")
        click("#btnMenu"); check("main menu from game over", screen() == "menu" and not page.is_visible("#btnContinue"))
        click("#btnScores"); page.wait_for_timeout(600); page.screenshot(path=SHOTS / "13_scores.png", full_page=True); click("#scores .back")
        click("#btnMiners"); click('#minerList .card[data-id="dana"] button') if ev("__gm.profile.stats.highestLevel >= 4") else None
        click("#miners .back")

        # settings controls
        click("#btnSettings"); page.uncheck("#setMusic"); page.uncheck("#setShake"); page.fill("#setVolume", "30")
        check("settings apply", ev("!__gm.profile.settings.music && !__gm.profile.settings.shake && __gm.profile.settings.volume === 0.3"))
        page.reload(); page.wait_for_timeout(500)
        check("settings persist", ev("!__gm.profile.settings.music && __gm.profile.settings.volume === 0.3"))

        # the launcher's file save survives a wiped browser and a restart of the program
        time.sleep(0.5)
        data = json.loads(pathlib.Path(home, "save.json").read_text())
        check("save.json written", data["highScores"] and data["settings"]["volume"] == 0.3)
        page.goto("about:blank"); stop_server(server); server = start_server()
        fresh = browser.new_context().new_page(); fresh.on("pageerror", lambda e: errors.append(str(e)))
        fresh.goto(BASE); fresh.wait_for_timeout(500)
        check("progress restored from file in a clean browser", fresh.evaluate("__gm.profile.highScores.length") >= 1)
        fresh.context.close()

        page.goto(BASE); page.wait_for_timeout(500)
        click("#btnSettings"); click("#btnReset"); check("reset asks twice", ev("__gm.profile.highScores.length") >= 1)
        click("#btnReset"); check("reset erases", ev("__gm.profile.highScores.length") == 0 and screen() == "menu")

        # frame rate during busy play
        click("#btnPlay"); page.keyboard.press("Space")
        fps = ev("new Promise(r => { let n=0; const t=performance.now(); (function f(){ n++; if (performance.now()-t<3000) requestAnimationFrame(f); else r(n/3); })(); })")
        print("fps (headless, software rendering):", round(fps, 1))
        check("frame rate >= 45", fps >= 45, fps)
        check("no page errors", not errors, errors)
        check("no external requests", not ext, ext)
        ctx.close()

        # phones: touch, portrait and landscape, and a small desktop window
        for tag, vp, touch in [("phone_portrait", (390, 844), True), ("phone_small", (320, 568), True), ("phone_landscape", (844, 390), True), ("tablet", (768, 1024), True), ("small_window", (800, 600), False)]:
            c = browser.new_context(viewport={"width": vp[0], "height": vp[1]}, has_touch=touch, is_mobile=touch, device_scale_factor=2)
            p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
            p.goto(BASE); p.evaluate("localStorage.clear()"); p.wait_for_timeout(500)
            p.screenshot(path=SHOTS / ("20_%s_menu.png" % tag))
            (p.tap if touch else p.click)("#btnPlay"); p.wait_for_timeout(2500)
            box = p.locator("#game").bounding_box()
            hud = p.locator("#hud").bounding_box(); panel = p.locator("#panel").bounding_box()
            check(tag + ": canvas fits", box["x"] >= -1 and box["x"] + box["width"] <= vp[0] + 1 and box["y"] >= hud["y"] + hud["height"] - 1 and box["y"] + box["height"] <= panel["y"] + 1, (box, hud, panel))
            check(tag + ": panel on screen", panel["y"] + panel["height"] <= vp[1] + 1, panel)
            check(tag + ": buttons inside width", p.eval_on_selector_all("#panel button, #hud .stat", "(e, w) => e.every(x => { const r = x.getBoundingClientRect(); return r.width === 0 || (r.left >= 0 && r.right <= w + 1); })", vp[0]))
            check(tag + ": orientation layout", p.evaluate("__gm.world.level.portrait") == (vp[1] > vp[0]))
            x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.7
            p.touchscreen.tap(x, y) if touch else p.mouse.click(x, y)
            p.wait_for_timeout(150)
            check(tag + ": tap fires", p.evaluate("__gm.world.phase") != "swing")
            p.screenshot(path=SHOTS / ("21_%s_play.png" % tag))
            p.evaluate("__gm.profile.run.wallet = 9999; __gm.openShop()"); p.wait_for_timeout(200)
            p.screenshot(path=SHOTS / ("22_%s_shop.png" % tag))
            check(tag + ": shop fits width", p.evaluate("document.querySelector('#shop').scrollWidth <= innerWidth"))
            p.locator("#shopNext").scroll_into_view_if_needed(); (p.tap if touch else p.click)("#shopNext")
            check(tag + ": next level reachable", p.evaluate("__gm.screen") == "play")
            check(tag + ": no errors", not errs, errs)
            c.close()

        # the plain HTML also works without the launcher
        c = browser.new_context(); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto((ROOT / "dist/game.html").as_uri()); p.wait_for_timeout(400); p.click("#btnPlay"); p.wait_for_timeout(300)
        check("works from a file too", not errs and p.is_visible("#game"), errs)
        browser.close()
finally:
    stop_server(server)
bad = [n for n, ok in results if not ok]
print("\n%d checks, %d failed %s" % (len(results), len(bad), bad))
sys.exit(1 if bad else 0)
