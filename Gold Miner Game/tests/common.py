"""Start either the .py or the .exe (under Wine) and stop it again."""
import os, pathlib, socket, subprocess, sys, time
from urllib.request import urlopen
ROOT = pathlib.Path(__file__).resolve().parent.parent
EXE = bool(os.environ.get("TEST_EXE"))

def make_target(home):
    def target():
        if EXE:
            env = {"HOME": "/root", "PATH": "/usr/bin:/bin", "WINEPREFIX": str(ROOT / "winbuild/wp3"), "WINEDEBUG": "-all", "LANG": "C.UTF-8",
                   "GOLDMINER_HOME": "Z:" + home.replace("/", "\\")}
            return ["/usr/lib/wine/wine64", str(ROOT / "winbuild/dist/GoldMinerClassic.exe")], env
        return [sys.executable, str(ROOT / "dist/gold_miner_classic.py")], dict(os.environ, GOLDMINER_HOME=home)
    return target

def is_up(port):
    try:
        return urlopen("http://127.0.0.1:%d/id" % port, timeout=1).read() == b"gold-miner-classic-randal"
    except Exception:
        return False

def wait_up(port, limit=90):
    end = time.time() + limit
    while time.time() < end:
        if is_up(port): return
        time.sleep(0.2)
    raise RuntimeError("server did not start")

def stop(p, port):
    if EXE:   # kill the Windows processes themselves, not only the Wine loader
        subprocess.run(["pkill", "-9", "-f", "GoldMinerClassic.exe"])
    p.kill(); p.wait()
    end = time.time() + 20
    while is_up(port) and time.time() < end: time.sleep(0.2)
