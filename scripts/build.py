#!/usr/bin/env python3
"""把 Claude 写好的中文翻译（data/zh/*.tsv）合并进 data/items.json，再生成网页数据 docs/data.js。

翻译文件格式：每行「id｜｜中文标题｜｜中文摘要」（也可用 TAB 分隔）；不值得看的写「id｜｜SKIP」。
精选：data/picks.json，格式 {"2026-12-21": ["id1", "id2", ...]}，网页显示最新一天的。
用法：python3 scripts/build.py
"""
import json
from urllib.parse import urlparse
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SHOW_DAYS = 14        # 网页显示最近几天
FOCUS_DAYS = 90       # 「我的关注」保留更久
KEEP_DAYS = 100       # items.json 里保留多久


def load(p, default):
    return json.loads(p.read_text("utf-8")) if p.exists() else default


def big_img(u):
    """有些信源的订阅源只给缩略图，换成同一张图的大尺寸地址。"""
    if not u:
        return u
    if "autocar.co.uk/sites/" in u:  # 190px 缩略图 → 原图
        u = re.sub(r"/styles/[^/]+/public/", "/", u).split("?")[0]
    elif "fashionsnap-assets.com/asset/" in u:  # 300×300 方形裁切 → 1200 宽原比例
        u = re.sub(r"fit=crop,width=\d+,height=\d+", "width=1200", u)
    elif "monocle.com/wp-content/uploads/" in u and ("resize=" in u or "w=" in u):
        u = u.split("?")[0] + "?w=1200"
    return u


def en_dek(t, n=230):
    """英文原文自带的简介：去掉 WordPress 的「The post … appeared first on …」，太长就截到句号。"""
    t = re.split(r"\s*The post .{0,200}? appeared first on", t)[0].strip()
    t = re.sub(r"\s*(\[…\]|\[\.\.\.\]|Continue reading.*)$", "…", t).strip()
    if len(t) <= n:
        return t
    cut = t[:n]
    k = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    return cut[: k + 1] if k > 80 else cut.rstrip() + "…"


def main():
    cfg = load(ROOT / "scripts/sources.json", {})
    items = {i["id"]: i for i in load(DATA / "items.json", [])}
    pending = load(DATA / "pending.json", [])
    picks = load(DATA / "picks.json", {})

    zh = {}
    en = {}  # 英文版标题 / 摘要（给 EN 模式）
    zh_files = sorted((DATA / "zh").glob("*.tsv"))
    for f in zh_files:
        for line in f.read_text("utf-8").replace("｜｜", "\t").splitlines():
            parts = [x.strip() for x in line.split("\t")]
            if len(parts) >= 4 and parts[1] == "EN":  # 只补英文：id｜｜EN｜｜英文标题｜｜英文摘要
                en[parts[0]] = (parts[2], parts[3])
            elif len(parts) >= 3 and parts[0]:
                zh[parts[0]] = (parts[1], parts[2])
                if len(parts) >= 5 and parts[3]:
                    en[parts[0]] = (parts[3], parts[4])
            elif len(parts) == 2 and parts[1].strip() == "SKIP":
                zh[parts[0].strip()] = None  # 判断为不值得看，丢掉

    seen = set(load(DATA / "skipped.json", []))
    still = []
    merged = skipped = 0
    for p in pending:
        if p["id"] in zh:
            t = zh[p["id"]]
            if t is None:
                skipped += 1
                seen.add(p["id"])
                continue
            p["title_zh"], p["summary_zh"] = t
            p["focus_src"] = p.get("focus", [])
            p["added"] = datetime.now(timezone.utc).isoformat()  # 收录进网站的时间（给「新」标记用）
            items[p["id"]] = p
            merged += 1
        else:
            still.append(p)

    for iid, (te, ze) in en.items():
        if iid in items:
            items[iid]["title_en"], items[iid]["summary_en"] = te, ze

    focus_rules = [(f["id"], re.compile(f["pattern"], re.I)) for f in cfg["focus"]]
    now = datetime.now(timezone.utc)
    keep = []
    for it in items.values():
        if "focus_src" not in it:  # 信源自带的标签（如新闻搜索、Acquired）
            it["focus_src"] = it.get("focus", []) if (it.get("gnews") or it.get("source") == "Acquired") else []
        # 只看标题和中文摘要，英文简介里顺带提一句的不算
        text = " ".join([it.get("title", ""), it.get("title_zh", ""), it.get("summary_zh", "")])
        tags = set(it["focus_src"])
        tags |= {fid for fid, rx in focus_rules if rx.search(text)}
        it["focus"] = sorted(tags)
        age = now - datetime.fromisoformat(it["date"])
        if age <= timedelta(days=KEEP_DAYS):
            keep.append(it)
    keep.sort(key=lambda i: i["date"], reverse=True)

    (DATA / "items.json").write_text(json.dumps(keep, ensure_ascii=False, indent=1), "utf-8")
    (DATA / "skipped.json").write_text(json.dumps(sorted(seen)), "utf-8")
    (DATA / "pending.json").write_text(json.dumps(still, ensure_ascii=False, indent=1), "utf-8")
    # 已合并的翻译文件归档，避免重复
    arch = DATA / "zh" / "done"
    arch.mkdir(exist_ok=True)
    for f in zh_files:
        f.rename(arch / f.name)

    latest = max(picks) if picks else None
    pick_ids = picks.get(latest, []) if latest else []

    dropped = set(cfg.get("dropped", []))
    show = []
    for it in keep:
        if it.get("source") in dropped:
            continue
        age = now - datetime.fromisoformat(it["date"])
        if age <= timedelta(days=SHOW_DAYS) or (it["focus"] and age <= timedelta(days=FOCUS_DAYS)) or it["id"] in pick_ids:
            show.append({
                "id": it["id"], "s": it["source"], "c": it["cat"], "f": it["focus"],
                "u": it["link"], "d": it["date"][:16], "img": big_img(it.get("image", "")), "a": it.get("added", "")[:16],
                "t": it["title_zh"], "z": it["summary_zh"], "o": it["title"] if it.get("lang") != "zh" else "", "l": it.get("lang", "en"),
                "te": it.get("title_en") or (it["title"] if it.get("lang", "en") == "en" else ""),
                "ze": it.get("summary_en") or (en_dek(it.get("desc", "")) if it.get("lang", "en") == "en" else ""),
            })

    out = {
        "built": now.astimezone(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M"),
        "pickDate": latest,
        "picks": [i for i in pick_ids if any(s["id"] == i for s in show)],
        "cats": cfg["categories"],
        "focus": [{"id": f["id"], "name": f["name"], "en": f.get("en", f["name"])} for f in cfg["focus"]],
        "sources": len({s["s"] for s in show}),
        # 信源目录：网页底部的信源表、分类下的「本栏来源」用
        "dir": [{"n": x["name"], "c": x["cat"], "l": x.get("lang", "en"),
                 "h": x.get("home") or "https://" + urlparse(x["url"]).netloc.removeprefix("www.")}
                for x in {x["name"]: x for x in reversed(cfg["sources"])}.values() if not x.get("gnews")][::-1],
        "search": [x["name"].split("·")[-1].strip() for x in cfg["sources"] if x.get("gnews")],
        "items": show,
    }
    (ROOT / "docs").mkdir(exist_ok=True)
    # 给网页里引用的文件加版本号，避免手机浏览器用旧缓存
    idx = ROOT / "docs/index.html"
    if idx.exists():
        v = now.strftime("%Y%m%d%H%M%S")
        html_text = re.sub(r'(src|href)="(data\.js|app\.js|style\.css)(\?v=\d+)?"', lambda m: f'{m.group(1)}="{m.group(2)}?v={v}"', idx.read_text("utf-8"))
        idx.write_text(html_text, "utf-8")
    (ROOT / "docs/data.js").write_text("window.ZSDW = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", "utf-8")
    print(f"合并翻译 {merged} 篇，丢弃 {skipped} 篇，仍待翻译 {len(still)} 篇；网页显示 {len(show)} 篇，精选 {len(out['picks'])} 篇（{latest}）")


if __name__ == "__main__":
    main()
