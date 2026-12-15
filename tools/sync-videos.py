"""Compare videos.yaml files with metadata fetched from YouTube (videos.json), and fix title, creator, length and date.

    python3 tools/sync-videos.py path/to/videos.json            report only
    python3 tools/sync-videos.py path/to/videos.json --write    fix the files
"""
import json, re, sys
from pathlib import Path

meta = json.loads(Path(sys.argv[1]).read_text())
write = "--write" in sys.argv
for file in sorted(Path("roadmaps").glob("*/videos.yaml")):
    blocks = re.split(r"(?m)^(?=- id: )", file.read_text())
    for i, block in enumerate(blocks):
        m = re.match(r"- id: \"?([\w-]{11})", block)
        if not m:
            continue
        v = meta.get(m[1])
        if not v:
            print(f"{file}: {m[1]} has no fetched metadata")
            continue
        want = {"title": json.dumps(v["title"], ensure_ascii=False), "creator": json.dumps(v["channel"], ensure_ascii=False), "seconds": str(v["seconds"]), "published": v["published"]}
        new = block
        for key, value in want.items():
            old = re.search(rf"(?m)^  {key}: (.+)$", new)
            if old and old[1].strip("\"'") != value.strip('"'):
                print(f"{file}: {m[1]} {key}: {old[1]} -> {value}")
            new = re.sub(rf"(?m)^  {key}: .+$", lambda _: f"  {key}: {value}", new)
        blocks[i] = new
    if write:
        file.write_text("".join(blocks))
