"""Assemble the source modules into dist/gold_miner_classic.py and dist/game.html."""
import pathlib

root = pathlib.Path(__file__).parent
src, dist = root / "src", root / "dist"
dist.mkdir(exist_ok=True)
read = lambda name: (src / name).read_text(encoding="utf-8")
js = "\n".join(read(n) for n in ("core.js", "profile.js", "audio.js", "art.js", "app.js"))
css = read("style.css")
assert "</script" not in js.lower() and "</style" not in css.lower()
html = read("index.html").replace("/*CSS*/", css, 1).replace("/*JS*/", js, 1)
assert '"""' not in html and not html.endswith('"')
(dist / "game.html").write_text(html, encoding="utf-8")
py = read("launcher.py").replace("__GAME_HTML__", html)
(dist / "gold_miner_classic.py").write_text(py, encoding="utf-8", newline="\n")
print("html", len(html), "py", len(py))
