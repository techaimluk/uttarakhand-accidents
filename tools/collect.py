#!/usr/bin/env python3
"""Collect candidate road-accident posts from Uttarakhand news outlets (WordPress APIs and RSS feeds).
Usage: python3 -I tools/collect.py OUT.jsonl [after_date YYYY-MM-DD]
Only stores title, date, link, short excerpt. Review before adding to data/incidents.json.
Prints one status line per source, so a source that failed is not mistaken for one with no news."""
import json, sys, re, time, urllib.request, urllib.parse, urllib.error, html
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
IST = timezone(timedelta(hours=5, minutes=30))
# WordPress sites, searched by term through the public REST API.
SITES = ["www.nityasamacharuk.com", "pahadkasach.in"]
TERMS = ["हादसा", "सड़क हादसा", "खाई में गिरी", "खाई में गिरा", "दुर्घटना", "accident", "gorge"]
# Amar Ujala local RSS feeds: the latest 40 items each, so busy ones reach back only about a day.
AMAR_UJALA = ["uttarakhand", "dehradun", "haridwar", "roorkee", "rishikesh", "pauri", "kotdwar", "tehri", "uttarkashi",
              "chamoli", "rudraprayag", "nainital", "almora", "bageshwar", "pithoragarh", "champawat", "udham-singh-nagar"]
FEEDS = {f"amarujala/{d}": f"https://www.amarujala.com/rss/{d}.xml" for d in AMAR_UJALA}
ROAD = re.compile(r"हादसा|दुर्घटना|(?<![\u0900-\u097F])खाई|टक्कर|accident|gorge|crash|collision|पलट|bus|बस|कार|जीप|ट्रक|स्कूटी|बाइक", re.I)
# "खाई" (gorge) must start a word, or it also matches "दिखाई". Feeds carry all news, so they need a tighter match than searched posts ("कार" also matches "सरकार").
CRASH = re.compile(r"हादस|दुर्घटना|(?<![\u0900-\u097F])खाई|टक्कर|पलट|कुचल|रौंद|नदी में (?:गिर|समा)|\b(?:accidents?|gorge|crash(?:es|ed)?|collision|collides?|ditch|overturn(?:s|ed)?|mishap)\b", re.I)
SKIP = re.compile(r"हेलीकॉप्टर|helicopter|विमान|आपदा|ग्लेशियर|डूब|ट्रेन|train", re.I)
def get(url, parse):
    """Return (parsed body, None) or (None, error text)."""
    err = ""
    for t in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "uk-road-safety-collector"}), timeout=30) as r:
                return parse(r.read()), None
        except urllib.error.HTTPError as e:
            err = f"HTTP {e.code}"
            if e.code in (400, 401, 403, 404): break
        except Exception as e:
            err = str(e)[:100]
            if "403" in err: break  # refused by the network settings; retrying does not help
        if t < 2: time.sleep(3)
    return None, err
def text(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html.unescape(s or ""))).strip()
def from_wordpress(host, after):
    rows, seen = [], set()
    for term in TERMS:
        for page in range(1, 6):
            q = urllib.parse.urlencode({"search": term, "per_page": 100, "page": page, "after": after + "T00:00:00",
                                        "_fields": "date,link,title,excerpt"})
            posts, err = get(f"https://{host}/wp-json/wp/v2/posts?{q}", json.loads)
            if err and page > 1 and err == "HTTP 400": break  # past the last page
            if err: return rows, err
            if not isinstance(posts, list): return rows, "unexpected reply"
            for p in posts:
                if p["link"] in seen: continue
                seen.add(p["link"])
                title = text(p["title"]["rendered"])
                if ROAD.search(title):
                    rows.append({"date": p["date"][:10], "site": host, "title": title, "link": p["link"], "excerpt": text(p["excerpt"]["rendered"])[:300]})
            if len(posts) < 100: break
    return rows, None
def from_feed(name, url, after):
    root, err = get(url, ET.fromstring)
    if err: return [], err
    items = root.findall(".//item")
    if not items: return [], "feed has no items"
    rows = []
    for i in items:
        title, link = text(i.findtext("title")), (i.findtext("link") or "").strip()
        try: date = parsedate_to_datetime(i.findtext("pubDate")).astimezone(IST).strftime("%Y-%m-%d")
        except Exception: date = None  # keep it: the reviewer checks the date in the article
        if not link or (date and date < after): continue
        if CRASH.search(title) or CRASH.search(urllib.parse.urlparse(link).path.replace("-", " ")):
            rows.append({"date": date, "site": name, "title": title, "link": link, "excerpt": text(i.findtext("description"))[:300]})
    return rows, None
def main(out, after="2021-01-01"):
    jobs = [(h, from_wordpress, (h, after)) for h in SITES] + [(n, from_feed, (n, u, after)) for n, u in FEEDS.items()]
    seen, n, failed = set(), 0, []
    with ThreadPoolExecutor(6) as pool, open(out, "a", encoding="utf-8") as f:
        for name, job in [(name, pool.submit(fn, *args)) for name, fn, args in jobs]:
            rows, err = job.result()
            new = 0
            for r in rows:
                if r["link"] in seen or SKIP.search(r["title"]): continue
                seen.add(r["link"])
                f.write(json.dumps(r, ensure_ascii=False) + "\n"); new += 1
            n += new
            if err: failed.append(name)
            print(f"{name}: " + (f"FAILED ({err}), {new} candidates" if err else f"ok, {new} candidates"))
    print("candidates written:", n)
    if failed: print("sources that failed:", ", ".join(failed))
if __name__ == "__main__":
    main(sys.argv[1], *(sys.argv[2:3]))
