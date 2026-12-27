"""Black-box tests of the launcher (.py, or .exe with TEST_EXE=1)."""
import http.client, json, os, pathlib, re, subprocess, sys, tempfile, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from common import EXE, make_target, wait_up, stop, is_up
results = []
def check(n, c, d=""):
    results.append(c); print(("PASS " if c else "FAIL ") + n + ("" if c else "  " + str(d)), flush=True)

PORT = 8799
home = tempfile.mkdtemp(prefix="gm ü ")   # spaces and non-ASCII, like some Windows user names
target = make_target(home)
def start(port=PORT, extra=("--no-open",)):
    cmd, env = target()
    return subprocess.Popen(cmd + list(extra) + ["--port", str(port)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def req(method, path, body=None, headers=None, port=PORT):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    c.request(method, path, body=body, headers=headers or {})
    r = c.getresponse(); data = r.read(); c.close(); return r.status, data

p = start()
try:
    wait_up(PORT)
    st, page = req("GET", "/"); page = page.decode("utf-8")
    check("serves the game", st == 200 and "CA Randal Rodrigues" in page and "__GAME_HTML__" not in page)
    token = re.search(r'__TOKEN__="([0-9a-f]{32})"', page).group(1)
    T = {"X-Token": token}
    check("foreign Host refused (DNS rebinding)", req("GET", "/", headers={"Host": "evil.example"})[0] == 403)
    check("save needs token", req("POST", "/save", b"{}")[0] == 403 and req("POST", "/save", b"{}", {"X-Token": "x"})[0] == 403)
    check("no file access", req("GET", "/../../etc/passwd")[0] == 404 and req("GET", "/save.json")[0] == 404)
    check("bad JSON refused", req("POST", "/save", b"not json", T)[0] == 400 and req("POST", "/save", b"[1]", T)[0] == 400)
    check("oversize refused", req("POST", "/save", b"x" * 200001, T)[0] in (413,))
    evil = {"savedAt": 100, "note": "</script><script>alert(1)</script>"}
    check("save accepted", req("POST", "/save", json.dumps(evil).encode(), T)[0] == 204)
    f = pathlib.Path(home, "save.json")
    check("save file written (unicode folder)", f.exists() and json.loads(f.read_text())["savedAt"] == 100)
    check("saved text cannot break out of the page", "<script>alert(1)" not in req("GET", "/")[1].decode())
    req("POST", "/save", json.dumps({"savedAt": 200}).encode(), T)
    req("POST", "/save", json.dumps({"savedAt": 150}).encode(), T)
    check("late older save ignored", json.loads(f.read_text())["savedAt"] == 200)
    f.write_text("{broken")
    check("corrupt save falls back to backup", '__SERVER_SAVE__={"savedAt": 100' in req("GET", "/")[1].decode())
    # second launch with the same port must not start a second server
    q = start(); 
    try: q.wait(timeout=60); check("second copy exits", q.returncode == 0)
    except subprocess.TimeoutExpired: check("second copy exits", False); q.kill()
    check("first copy still serving", is_up(PORT))
    # heartbeat: stays alive while pinged, a reload cancels "bye", closing stops it
    req("POST", "/ping", b"", T); req("POST", "/bye?token=" + token, b""); time.sleep(1); req("GET", "/")
    time.sleep(8); check("reload does not stop the program", is_up(PORT))
    req("POST", "/bye?token=" + token, b"")
    try: p.wait(timeout=25); check("closing the window ends the program", p.returncode == 0, p.returncode)
    except subprocess.TimeoutExpired: check("closing the window ends the program", False)
finally:
    stop(p, PORT)
# busy port: falls back to the next one
import socket
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", PORT)); s.listen()
p = start()
try:
    wait_up(PORT + 1); check("uses another port when busy", True)
except RuntimeError as e:
    check("uses another port when busy", False, e)
finally:
    stop(p, PORT + 1); s.close()
# a save folder that cannot be created must not stop the game
blocker = tempfile.mkstemp()[1]
bad = make_target(blocker + "/sub")
cmd, env = bad()
p = subprocess.Popen(cmd + ["--no-open", "--port", str(PORT + 5)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    wait_up(PORT + 5); check("unwritable save folder still serves the game", req("GET", "/", port=PORT + 5)[0] == 200)
finally:
    stop(p, PORT + 5)
print("\n%d checks, %d failed" % (len(results), results.count(False)))
sys.exit(1 if not all(results) else 0)
