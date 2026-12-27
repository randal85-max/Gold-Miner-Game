import os, sys, tempfile
sys.path.insert(0, "Z:\\home\\claude\\gm\\dist")
import gold_miner_classic as g
d = tempfile.mkdtemp()
for k in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"): os.environ[k] = d
g.shutil.which = lambda name: None
assert os.name == "nt" and g.find_app_browser() is None
p = os.path.join(d, r"Microsoft\Edge\Application\msedge.exe"); os.makedirs(os.path.dirname(p)); open(p, "w").close()
assert g.find_app_browser() == p
launched = []
g.subprocess.Popen = lambda cmd, **kw: launched.append(cmd)
assert g.open_window("http://127.0.0.1:1/", False) and launched[0][0] == p and launched[0][1] == "--app=http://127.0.0.1:1/"
print("PASS Windows: finds Edge and opens an app window; returns None when no Edge/Chrome")
