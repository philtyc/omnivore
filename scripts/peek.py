#!/usr/bin/env python3
"""列出还没翻译的文章，给 Claude 看。用法：python3 scripts/peek.py [起始序号] [条数]"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
pending = json.loads((ROOT / "data/pending.json").read_text("utf-8"))
done = set()
for f in (ROOT / "data/zh").glob("*.tsv"):
    for line in f.read_text("utf-8").replace("｜｜", "\t").splitlines():
        if line.strip():
            done.add(line.split("\t")[0])
todo = [p for p in pending if p["id"] not in done]
start = int(sys.argv[1]) if len(sys.argv) > 1 else 0
n = int(sys.argv[2]) if len(sys.argv) > 2 else 50
print(f"# 待翻译 {len(todo)} 篇，显示第 {start}–{start+n}")
for p in todo[start:start + n]:
    print(f"{p['id']} | {p['source']} | {p['title']} || {p['desc'][:170]}")
