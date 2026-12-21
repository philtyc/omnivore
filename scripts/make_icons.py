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


# 网站图标已换成设计好的「O.」图标（来自 omnivore-type/O-period），这里不再生成，避免覆盖。
# 旧的「杂」字图标备份在 archive/icons-v1-杂/。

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
# 右侧「O.」标志：比例取自 favicon.svg（128 画布：圆环圆心 56,62 半径 33 线宽 17；圆点 104,96 半径 9）
m = 2.7 * k
ox, oy = W * k - pad - 113 * m, 150 * k - 20.5 * m  # 右边对齐版心，顶部对齐大字


def dot(cx, cy, r, fill):
    d.ellipse([ox + (cx - r) * m, oy + (cy - r) * m, ox + (cx + r) * m, oy + (cy + r) * m], fill=fill)


dot(56, 62, 41.5, "#111111")
dot(56, 62, 24.5, "#ffffff")
dot(104, 96, 9, "#e3b505")
im.resize((W, H), Image.LANCZOS).save(OUT / "og.png", optimize=True)
print("done")
