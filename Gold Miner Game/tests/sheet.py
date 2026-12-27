import sys, pathlib
from PIL import Image
d = pathlib.Path(__file__).resolve().parent.parent / "shots"
def sheet(names, cols, w, out):
    ims = [Image.open(d / n).convert("RGB") for n in names]
    ims = [i.resize((w, int(i.height * w / i.width))) for i in ims]
    h = max(i.height for i in ims); rows = (len(ims) + cols - 1) // cols
    s = Image.new("RGB", (cols * w, rows * h), "white")
    for k, i in enumerate(ims): s.paste(i, ((k % cols) * w + 0, (k // cols) * h))
    s.save(d / out)
sheet(["01_menu.png","03_level1.png","04_hauling.png","06_boom.png","07_done.png","08_shop.png"], 2, 700, "A.png")
sheet(["09_level2.png","10_env_l4.png","10_env_l7.png","10_env_l10.png","10_env_l13.png","11_bonus.png"], 2, 700, "B.png")
sheet(["20_phone_portrait_menu.png","21_phone_portrait_play.png","22_phone_portrait_shop.png","21_phone_small_play.png","21_tablet_play.png"], 5, 300, "C.png")
sheet(["21_phone_landscape_play.png","20_phone_landscape_menu.png","12_over.png","02_miners.png"], 2, 700, "D.png")
sheet(["07_done.png","12_over.png","13_scores.png","02_how.png"], 2, 700, "E.png")
