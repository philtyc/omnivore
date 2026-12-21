"""生成网站图标和分享预览图（一次性脚本，改设计时再跑）。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs"
PF = "/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc"
FU = "/System/Library/Fonts/Supplemental/Futura.ttc"


def font(path, size, want):
    for i in range(20):
        try:
            f = ImageFont.truetype(path, size, index=i)
        except OSError:
            break
        if want.lower() in " ".join(f.getname()).lower():
            return f
    return ImageFont.truetype(path, size, index=0)


def icon(size):
    s = size * 4  # 先画大再缩小，边缘更顺
    im = Image.new("RGB", (s, s), "#111111")
    d = ImageDraw.Draw(im)
    f = font(PF, int(s * 0.62), "SC Semibold")
    d.text((s / 2, s * 0.48), "杂", font=f, fill="#ffffff", anchor="mm", stroke_width=int(s * 0.012), stroke_fill="#ffffff")
    # 底部一道细线，呼应刊头
    w = s * 0.34
    d.rectangle([s / 2 - w / 2, s * 0.86, s / 2 + w / 2, s * 0.86 + max(4, s * 0.012)], fill="#ffffff")
    return im.resize((size, size), Image.LANCZOS)


for n, name in [(180, "apple-touch-icon.png"), (512, "icon-512.png"), (192, "icon-192.png"), (32, "favicon-32.png")]:
    icon(n).save(OUT / name)
icon(64).save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

# 分享预览图 1200×630
W, H = 1200, 630
im = Image.new("RGB", (W * 2, H * 2), "#ffffff")
d = ImageDraw.Draw(im)
k = 2
pad = 80 * k
d.rectangle([pad, 96 * k, W * k - pad, 96 * k + 6 * k], fill="#111111")  # 粗线
d.text((pad, 150 * k), "杂食动物", font=font(PF, 150 * k, "SC Semibold"), fill="#111111", anchor="lt")
d.text((pad + 6 * k, 350 * k), "THE  OMNIVORE", font=font(FU, 34 * k, "Medium"), fill="#111111", anchor="lt")
d.rectangle([pad, 470 * k, W * k - pad, 470 * k + 1 * k], fill="#111111")  # 细线
d.text((pad, 500 * k), "时尚 · 生活 · AI · 科技 · 社交媒体 · 汽车 · 户外", font=font(PF, 26 * k, "SC Regular"), fill="#474747", anchor="lt")
d.text((pad, 545 * k), "FASHION · LIVING · AI · TECH · SOCIAL · MOTORING · OUTDOORS", font=font(FU, 19 * k, "Medium"), fill="#8f8f8f", anchor="lt")
d.text((W * k - pad, 500 * k), "每日更新 · Daily", font=font(PF, 26 * k, "SC Regular"), fill="#8f8f8f", anchor="rt")
im.resize((W, H), Image.LANCZOS).save(OUT / "og.png", optimize=True)
print("done")
