#!/usr/bin/env python3
"""Gold Miner Classic: Gold Rush
Developed by CA Randal Rodrigues

Run:  python gold_miner_classic.py

Needs Python 3.8 or newer and a web browser. No packages to install and no
internet connection. The game opens in its own window (Microsoft Edge or Google
Chrome "app mode"), or in your default browser if neither is found.

Options:
  --browser    open in the default browser instead of an app window
  --no-open    only start the local server and print the address
  --port N     preferred port (default 8765)
"""
import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen

APP_ID = "gold-miner-classic-randal"
AUTHOR = "CA Randal Rodrigues"
DEFAULT_PORT = 8765
MAX_SAVE = 200_000
# Seconds without a heartbeat before the program stops. Hidden browser tabs may
# only run timers once a minute, so the idle limit is deliberately generous.
START_GRACE = 180.0
IDLE_LIMIT = 150.0
BYE_GRACE = 6.0


def data_dir():
    """Folder for the save file and the browser window's profile."""
    override = os.environ.get("GOLDMINER_HOME")
    if override:
        path = override
    elif os.name == "nt":
        path = os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "GoldMinerClassic")
    else:
        path = os.path.join(os.path.expanduser("~"), ".gold_miner_classic")
    try:
        os.makedirs(path, exist_ok=True)
    except (OSError, ValueError):  # unwritable or unusable folder: still let the game run
        path = os.path.join(tempfile.gettempdir(), "GoldMinerClassic")
        os.makedirs(path, exist_ok=True)
    return path


def save_path():
    return os.path.join(data_dir(), "save.json")


def read_save():
    for path in (save_path(), save_path() + ".bak"):
        try:
            with open(path, "r", encoding="utf-8") as handle:
                value = json.load(handle)
            if isinstance(value, dict):
                return value
        except (OSError, ValueError, RecursionError):
            continue
    return None


_save_lock = threading.Lock()


def write_save(value):
    """Write atomically and keep the previous file as a backup."""
    with _save_lock:
        path = save_path()
        current = read_save()
        if current and _stamp(current) > _stamp(value):
            return  # an older request arrived late
        temp = path + ".tmp"
        with open(temp, "w", encoding="utf-8") as handle:
            json.dump(value, handle)
        if os.path.exists(path):
            os.replace(path, path + ".bak")
        os.replace(temp, path)


def _stamp(value):
    stamp = value.get("savedAt", 0)
    return stamp if isinstance(stamp, (int, float)) else 0


def build_page(token):
    saved = json.dumps(read_save()).replace("<", "\\u003c")
    boot = "<script>window.__TOKEN__=%s;window.__SERVER_SAVE__=%s;</script>\n</head>" % (json.dumps(token), saved)
    return GAME_HTML.replace("</head>", boot, 1).encode("utf-8")


class GameServer(ThreadingHTTPServer):
    daemon_threads = True
    # On Windows, address reuse would let two copies share one port.
    allow_reuse_address = os.name != "nt"

    def __init__(self, port):
        super().__init__(("127.0.0.1", port), Handler)
        self.token = secrets.token_hex(16)
        self.started = time.monotonic()
        self.last_ping = None
        self.bye_at = None

    def should_stop(self, now):
        if self.bye_at is not None and now - self.bye_at > BYE_GRACE:
            return True
        if self.last_ping is None:
            return now - self.started > START_GRACE
        return now - self.last_ping > IDLE_LIMIT


class Handler(BaseHTTPRequestHandler):
    server_version = "GoldMiner/1.0"
    timeout = 20

    def log_message(self, *args):  # a windowed .exe has no console to write to
        pass

    def _host_ok(self):
        port = self.server.server_address[1]
        return self.headers.get("Host", "") in ("127.0.0.1:%d" % port, "localhost:%d" % port)

    def _send(self, code, body=b"", kind="text/plain; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_GET(self):
        if not self._host_ok():
            return self._send(403)
        path = urlsplit(self.path).path
        if path == "/":
            self.server.bye_at = None
            return self._send(200, build_page(self.server.token), "text/html; charset=utf-8")
        if path == "/id":
            return self._send(200, APP_ID.encode())
        return self._send(404)

    def do_POST(self):
        if not self._host_ok():
            return self._send(403)
        parts = urlsplit(self.path)
        token = self.headers.get("X-Token") or parse_qs(parts.query).get("token", [""])[0]
        if not secrets.compare_digest(token.encode("utf-8", "replace"), self.server.token.encode()):
            return self._send(403)
        if parts.path == "/ping":
            self.server.last_ping = time.monotonic()
            self.server.bye_at = None
            return self._send(204)
        if parts.path == "/bye":
            self.server.bye_at = time.monotonic()
            return self._send(204)
        if parts.path == "/save":
            try:
                length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                return self._send(400)
            if not 0 < length <= MAX_SAVE:
                return self._send(413)
            try:
                value = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(value, dict):
                    raise ValueError("not an object")
                write_save(value)
            except (ValueError, RecursionError):
                return self._send(400)
            except OSError:
                return self._send(500)
            return self._send(204)
        return self._send(404)


def already_running(port):
    try:
        with urlopen("http://127.0.0.1:%d/id" % port, timeout=0.6) as reply:
            return reply.read(100).decode("ascii", "replace") == APP_ID
    except Exception:
        return False


def create_server(preferred):
    for port in [preferred, preferred + 1, preferred + 2, preferred + 3, 0]:
        try:
            return GameServer(port)
        except OSError:
            continue
    raise OSError("could not open a local port")


def find_app_browser():
    """Return the path of Edge or Chrome, or None."""
    candidates = []
    if os.name == "nt":
        roots = [os.environ.get(k) for k in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA")]
        for tail in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
            candidates += [os.path.join(root, tail) for root in roots if root]
    elif sys.platform == "darwin":
        candidates += ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                       "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
    for path in candidates:
        if os.path.isfile(path):
            return path
    for name in ("msedge", "microsoft-edge", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    return None


def open_window(url, use_default):
    browser = None if use_default else find_app_browser()
    if browser:
        try:
            subprocess.Popen([browser, "--app=" + url, "--window-size=1100,860", "--no-first-run",
                              "--no-default-browser-check", "--user-data-dir=" + os.path.join(data_dir(), "window")],
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return True
        except OSError:
            pass
    return webbrowser.open(url)


def report(message, error=False):
    if sys.stdout is not None:
        print(message, flush=True)
    elif error and os.name == "nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, message, "Gold Miner Classic", 0x10)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Gold Miner Classic: Gold Rush - by " + AUTHOR)
    parser.add_argument("--browser", action="store_true", help="use the default browser")
    parser.add_argument("--no-open", action="store_true", help="do not open a window")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    args = parser.parse_args(argv)

    if already_running(args.port):
        url = "http://127.0.0.1:%d/" % args.port
        report("The game is already running at " + url)
        if not args.no_open:
            open_window(url, args.browser)
        return 0
    try:
        server = create_server(args.port)
    except OSError as error:
        report("Gold Miner could not start: %s" % error, error=True)
        return 1
    url = "http://127.0.0.1:%d/" % server.server_address[1]
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.2}, daemon=True).start()
    report("Gold Miner Classic: Gold Rush  -  Developed by %s\nPlaying at %s" % (AUTHOR, url))
    if not args.no_open and not open_window(url, args.browser):
        report("Open this address in your web browser:\n" + url, error=True)
    try:
        previous = time.monotonic()
        while True:
            now = time.monotonic()
            if now - previous > 10 and server.last_ping is not None:
                server.last_ping = now  # the computer was asleep: give the page time to report
            previous = now
            if server.should_stop(now):
                break
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    server.shutdown()
    server.server_close()
    return 0


GAME_HTML = r"""__GAME_HTML__"""

if __name__ == "__main__":
    sys.exit(main())
