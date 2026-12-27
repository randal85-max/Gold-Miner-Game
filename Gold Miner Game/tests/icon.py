import base64, io, pathlib
from playwright.sync_api import sync_playwright
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(); p.goto((root/"dist/game.html").as_uri())
    url = p.evaluate("GM.Art.icon('nugget', 128)"); b.close()
im = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGBA")
im = im.crop(im.getbbox()); s = max(im.size) + 12
c = Image.new("RGBA", (s, s)); c.paste(im, ((s-im.width)//2, (s-im.height)//2))
c.resize((256,256), Image.LANCZOS).save(root/"winbuild/icon.ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
