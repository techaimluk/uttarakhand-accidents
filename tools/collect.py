#!/usr/bin/env python3
"""Collect candidate road-accident posts from WordPress news sites via their public REST API.
Usage: python3 -I tools/collect.py OUT.jsonl [after_date YYYY-MM-DD]
Only stores title, date, link, short excerpt. Review before adding to data/incidents.json."""
import json, sys, re, time, urllib.request, urllib.parse, html
SITES = ["www.nityasamacharuk.com", "pahadkasach.in"]
TERMS = ["हादसा", "सड़क हादसा", "खाई में गिरी", "खाई में गिरा", "दुर्घटना", "accident", "gorge"]
ROAD = re.compile(r"हादसा|दुर्घटना|खाई|टक्कर|गहरी खाई|accident|gorge|crash|collision|पलट|bus|बस|कार|जीप|ट्रक|स्कूटी|बाइक", re.I)
SKIP = re.compile(r"हेलीकॉप्टर|helicopter|विमान|आपदा|ग्लेशियर|डूब|ट्रेन|train", re.I)
def get(url):
    for t in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "uk-road-safety-collector"}), timeout=60) as r:
                return json.load(r)
        except Exception as e:
            time.sleep(3)
    return []
def main(out, after="2021-01-01"):
    seen, n = set(), 0
    with open(out, "a", encoding="utf-8") as f:
        for host in SITES:
            for term in TERMS:
                for page in range(1, 6):
                    q = urllib.parse.urlencode({"search": term, "per_page": 100, "page": page, "after": after + "T00:00:00",
                                                "_fields": "date,link,title,excerpt"})
                    rows = get(f"https://{host}/wp-json/wp/v2/posts?{q}")
                    if not isinstance(rows, list) or not rows: break
                    for p in rows:
                        if p["link"] in seen: continue
                        seen.add(p["link"])
                        title = html.unescape(p["title"]["rendered"])
                        if SKIP.search(title) or not ROAD.search(title): continue
                        ex = re.sub(r"<[^>]+>", "", html.unescape(p["excerpt"]["rendered"]))[:300]
                        f.write(json.dumps({"date": p["date"][:10], "site": host, "title": title, "link": p["link"], "excerpt": ex}, ensure_ascii=False) + "\n"); n += 1
                    if len(rows) < 100: break
    print("candidates written:", n)
if __name__ == "__main__":
    main(sys.argv[1], *(sys.argv[2:3]))
