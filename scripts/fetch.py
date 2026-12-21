#!/usr/bin/env python3
"""抓取所有信源的新文章，写入 data/pending.json（等待 Claude 翻译）。

用法：python3 scripts/fetch.py [--days 14]
只用 Python 自带库，不需要安装任何东西。
"""
import argparse
import concurrent.futures as cf
import email.utils
import hashlib
import html
import json
import urllib.parse
import re
import subprocess
import sys

import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"


NS = {
    "media": "http://search.yahoo.com/mrss/",
    "content": "http://purl.org/rss/1.0/modules/content/",
    "atom": "http://www.w3.org/2005/Atom",
    "dc": "http://purl.org/dc/elements/1.1/",
    "itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd",
}


def get(url, timeout=20):
    # 用 macOS 自带的 curl（证书走系统钥匙串，比 Python 自带的稳）
    r = subprocess.run(["curl", "-sL", "--compressed", "-m", str(timeout), "-A", UA, "-f", url],
                       capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(f"curl 退出码 {r.returncode}")
    return r.stdout


def clean_text(s, limit=600):
    if not s:
        return ""
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"\s+", " ", s).strip()
    return s[:limit]


def first_img(s):
    if not s:
        return ""
    m = re.search(r"<img[^>]+src=[\"']([^\"']+)[\"']", s, flags=re.I)
    return html.unescape(m.group(1)) if m else ""


def parse_date(s):
    if not s:
        return None
    s = s.strip()
    try:
        d = email.utils.parsedate_to_datetime(s)
    except Exception:
        d = None
    if d is None:
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc)


def txt(el, path):
    x = el.find(path, NS)
    return (x.text or "").strip() if x is not None and x.text else ""


def parse_feed(raw):
    raw = re.sub(rb"^\s+", b"", raw)
    root = ET.fromstring(raw)
    out = []
    items = root.findall(".//item")
    if items:
        for it in items:
            content = txt(it, "content:encoded")
            desc = txt(it, "description")
            img = ""
            for p in ("media:content", "media:thumbnail", "media:group/media:content"):
                x = it.find(p, NS)
                if x is not None and x.get("url") and not x.get("medium") in ("video", "audio"):
                    img = x.get("url")
                    break
            if not img:
                enc = it.find("enclosure")
                if enc is not None and (enc.get("type") or "").startswith("image"):
                    img = enc.get("url")
            if not img:
                x = it.find("itunes:image", NS)
                if x is not None:
                    img = x.get("href") or ""
            img = img or first_img(content) or first_img(desc)
            src = it.find("source")
            out.append({
                "title": clean_text(txt(it, "title"), 300),
                "link": txt(it, "link"),
                "date": parse_date(txt(it, "pubDate") or txt(it, "dc:date")),
                "desc": clean_text(desc or content),
                "image": img,
                "publisher": (src.text or "").strip() if src is not None and src.text else "",
            })
    else:
        for it in root.findall("atom:entry", NS):
            link = ""
            for l in it.findall("atom:link", NS):
                if l.get("rel", "alternate") == "alternate":
                    link = l.get("href")
                    break
            content = txt(it, "atom:content")
            summ = txt(it, "atom:summary")
            img = ""
            x = it.find("media:thumbnail", NS)
            if x is None:
                x = it.find("media:content", NS)
            if x is not None:
                img = x.get("url") or ""
            out.append({
                "title": clean_text(txt(it, "atom:title"), 300),
                "link": link,
                "date": parse_date(txt(it, "atom:published") or txt(it, "atom:updated")),
                "desc": clean_text(summ or content),
                "image": img or first_img(content) or first_img(summ),
                "publisher": "",
            })
    return out


def resolve_gnews(link):
    """Google 新闻的链接是加密跳转，换回原文地址（失败就原样返回）。"""
    m = re.search(r"news\.google\.com/(?:rss/)?articles/([^?/]+)", link)
    if not m:
        return link
    gid = m.group(1)
    try:
        page = get(f"https://news.google.com/articles/{gid}", timeout=15).decode("utf-8", "ignore")
        sg = re.search(r'data-n-a-sg="([^"]+)"', page).group(1)
        ts = re.search(r'data-n-a-ts="([^"]+)"', page).group(1)
        inner = ('["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],'
                 f'"X","X",1,[1,1,1],1,1,null,0,0,null,0],"{gid}",{ts},"{sg}"]')
        body = "f.req=" + urllib.parse.quote(json.dumps([[["Fbv4je", inner, None, "generic"]]]))
        r = subprocess.run(["curl", "-s", "-m", "15", "-A", UA, "-H", "Content-Type: application/x-www-form-urlencoded;charset=UTF-8",
                            "--data", body, "https://news.google.com/_/DotsSplashUi/data/batchexecute"], capture_output=True)
        u = re.search(r'\[\\"garturlres\\",\\"(.*?)\\"', r.stdout.decode("utf-8", "ignore"))
        if u:
            real = u.group(1).replace("\\\\", "\\")  # 返回内容转义了两层，还原成正常网址
            real = json.loads('"' + real + '"')
            if real.startswith("http"):
                return real
    except Exception:
        pass
    return link


def og_image(url):
    try:
        page = get(url, timeout=12)[:300000].decode("utf-8", "ignore")
    except Exception:
        return ""
    for pat in (r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)',
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image',
                r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)'):
        m = re.search(pat, page, flags=re.I)
        if m:
            return html.unescape(m.group(1))
    return ""


def meta_content(page, *names):
    for n in names:
        for pat in (rf'<meta[^>]+(?:property|name)=["\']{re.escape(n)}["\'][^>]+content=["\']([^"\']*)',
                    rf'<meta[^>]+content=["\']([^"\']*)["\'][^>]+(?:property|name)=["\']{re.escape(n)}["\']'):
            m = re.search(pat, page, flags=re.I)
            if m and m.group(1).strip():
                return html.unescape(m.group(1).strip())
    return ""


def parse_html_list(src, known):
    """没有订阅源的网站：读栏目页里的文章链接，再逐篇读标题 / 简介 / 封面图 / 日期。"""
    enc = src.get("encoding", "utf-8")
    page = get(src["url"], timeout=src.get("timeout", 20)).decode(enc, "ignore")
    links = []
    for m in re.finditer(src["link_re"], page):
        u = m.group(0)
        if u.startswith("//"):
            u = "https:" + u
        elif u.startswith("/"):
            u = src["base"].rstrip("/") + u
        if u not in links:
            links.append(u)
    if src.get("sort_desc"):
        links.sort(reverse=True)
    links = [u for u in links[: src.get("scan", 30)] if item_id(u) not in known]

    def one(u):
        try:
            a = get(u, timeout=15).decode(enc, "ignore")
        except Exception:
            return None
        title = meta_content(a, "og:title") or (re.search(r"<title>([^<]*)", a, re.I) or [None, ""])[1]
        title = re.split(src.get("title_split", r"_|\s[|｜]\s"), html.unescape(title))[0].strip()
        desc = meta_content(a, "og:description", "description")
        if not desc:
            for para in re.findall(r"<p[^>]*>(.*?)</p>", a, flags=re.S | re.I):
                t = clean_text(para)
                if len(t) > 40:
                    desc = t
                    break
        img = ""
        if src.get("img_re"):  # 指定的正文配图规则（避免拿到网站 logo）
            m = re.search(src["img_re"], a, flags=re.I)
            img = m.group(0) if m else ""
        img = img or meta_content(a, "og:image", "twitter:image")
        if not img:
            m = re.search(r'<img[^>]+src=["\']([^"\']+\.(?:jpe?g|png|webp)[^"\']*)', a, flags=re.I)
            img = m.group(1) if m else ""
            if img.startswith("/"):
                img = src["base"].rstrip("/") + img
        d = parse_date(meta_content(a, "article:published_time", "pubdate", "publish-date"))
        if d is None:
            m = re.search(r"/(20\d{2})(\d{2})/(\d{2})-", u)
            if m:
                d = datetime(int(m[1]), int(m[2]), int(m[3]), 4, tzinfo=timezone.utc)
        return {"title": clean_text(title, 300), "link": u, "date": d, "desc": clean_text(desc), "image": img, "publisher": ""}

    with cf.ThreadPoolExecutor(8) as ex:
        return [r for r in ex.map(one, links) if r]


def item_id(link):
    return hashlib.sha1(link.encode()).hexdigest()[:12]


def load(path, default):
    return json.loads(path.read_text("utf-8")) if path.exists() else default


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=14)
    ap.add_argument("--max", type=int, default=50, help="每个信源最多取几篇")
    args = ap.parse_args()

    cfg = json.loads((ROOT / "scripts" / "sources.json").read_text("utf-8"))
    items = load(DATA / "items.json", [])
    pending = load(DATA / "pending.json", [])
    skipped = load(DATA / "skipped.json", [])
    known = {i["id"] for i in items} | {i["id"] for i in pending} | set(skipped)
    now = datetime.now(timezone.utc)

    def fetch_source(src):
        try:
            if src.get("type") == "html":
                return src, parse_html_list(src, known), None
            return src, parse_feed(get(src["url"], timeout=src.get("timeout", 20))), None
        except Exception as e:  # noqa
            return src, [], str(e)[:120]

    new = []
    report = []
    with cf.ThreadPoolExecutor(12) as ex:
        for src, entries, err in ex.map(fetch_source, cfg["sources"]):
            if err:
                report.append(f"  ✗ {src['name']}: {err}")
                continue
            entries = [e for e in entries if e["link"] and e["title"] and e["date"] and e["date"] >= now - timedelta(days=src.get("days", args.days))]
            entries.sort(key=lambda e: e["date"], reverse=True)
            entries = entries[: src.get("max", args.max)]
            added = 0
            for e in entries:
                iid = item_id(e["link"])
                if iid in known:
                    continue
                known.add(iid)
                title = e["title"]
                source_name = src["name"]
                if src.get("gnews"):
                    # Google News 标题格式「标题 - 媒体名」
                    if e["publisher"]:
                        source_name = e["publisher"]
                        title = re.sub(r"\s+-\s+" + re.escape(e["publisher"]) + r"$", "", title)
                    e["desc"] = ""
                new.append({
                    "id": iid,
                    "source": source_name,
                    "cat": src["cat"],
                    "focus": [src["focus"]] if src.get("focus") else [],
                    "lang": src.get("lang", "en"),
                    "link": e["link"],
                    "date": e["date"].isoformat(),
                    "image": e["image"] or "",
                    "title": title,
                    "desc": e["desc"],
                    "gnews": bool(src.get("gnews")),
                })
                added += 1
            report.append(f"  ✓ {src['name']}: 新增 {added}")

    # 新闻搜索的链接先换回原文地址（读者点开直接到原文，也能找到封面图）
    gn = [n for n in new if n["gnews"]]
    with cf.ThreadPoolExecutor(6) as ex:
        for n, real in zip(gn, ex.map(lambda n: resolve_gnews(n["link"]), gn)):
            n["link"] = real
    # 没图的去文章页里找封面图
    need = [n for n in new if not n["image"] and "news.google.com" not in n["link"]]
    with cf.ThreadPoolExecutor(16) as ex:
        for n, img in zip(need, ex.map(lambda n: og_image(n["link"]), need)):
            n["image"] = img
    for n in new:
        if n["image"].startswith("//"):
            n["image"] = "https:" + n["image"]

    pending.extend(new)
    DATA.mkdir(exist_ok=True)
    (DATA / "pending.json").write_text(json.dumps(pending, ensure_ascii=False, indent=1), "utf-8")
    print("\n".join(report))
    print(f"本次新增 {len(new)} 篇，待翻译共 {len(pending)} 篇 → data/pending.json")


if __name__ == "__main__":
    sys.exit(main())
