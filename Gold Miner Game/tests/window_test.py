"""The window-opening path: a stand-in 'msedge' records how it was launched; then a real Chromium app window."""
import importlib.util, os, pathlib, subprocess, sys, tempfile, time, glob
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import ROOT, is_up, wait_up
tmp = pathlib.Path(tempfile.mkdtemp())
def run(name, body, port):
    d = tmp / name; d.mkdir(); exe = d / "msedge"; exe.write_text("#!/bin/sh\n" + body); exe.chmod(0o755)
    env = dict(os.environ, PATH=str(d) + ":/usr/bin:/bin", GOLDMINER_HOME=str(d))
    return d, subprocess.Popen([sys.executable, str(ROOT / "dist/gold_miner_classic.py"), "--port", str(port)], env=env, stdout=subprocess.DEVNULL)
d, p = run("record", 'echo "$@" > "%s/args"\n' % tmp, 8781)
wait_up(8781); time.sleep(1)
args = (tmp / "args").read_text()
ok1 = "--app=http://127.0.0.1:8781/" in args and "--user-data-dir=" in args
p.kill(); p.wait()
print(("PASS" if ok1 else "FAIL"), "launches an app window:", args.strip())
# real browser, headless, to prove the page's heartbeat keeps the program alive and closing ends it
chrome = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome")) + glob.glob("/opt/pw-browsers/chromium-*/chrome-linux*/chrome"))
ok2 = True
if chrome:
    d, p = run("real", 'echo $$ > "%s/pid"\nexec "%s" --headless=new --no-sandbox --remote-debugging-port=9333 "$@"\n' % (tmp, chrome[-1]), 8782)
    wait_up(8782); time.sleep(12)
    alive = p.poll() is None
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = pw.chromium.connect_over_cdp("http://127.0.0.1:9333")
        pages = [x for c in b.contexts for x in c.pages]
        loaded = any("Randal" in x.title() for x in pages)
        for x in pages: x.close(run_before_unload=True)
    try: p.wait(timeout=30); ended = True
    except subprocess.TimeoutExpired: ended = False; p.kill()
    subprocess.run(["pkill", "-F", str(tmp / "pid")])
    ok2 = alive and loaded and ended
    print(("PASS" if ok2 else "FAIL"), "real window: alive=%s loaded=%s program ended after close=%s" % (alive, loaded, ended))
else:
    print("no chromium binary found")
sys.exit(0 if ok1 and ok2 else 1)
