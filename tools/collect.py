#!/usr/bin/env python3
"""Collect candidate road-accident posts from Uttarakhand news outlets (WordPress APIs and RSS feeds).
Usage: python3 -I tools/collect.py OUT.jsonl [after_date YYYY-MM-DD]
Only stores title, date, link, short excerpt. Review before adding to data/incidents.json.
Prints one status line per source, so a source that failed is not mistaken for one with no news."""
import json, sys, re, time, unicodedata, urllib.request, urllib.parse, urllib.error, html
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
def rx(pattern):
    """Compile with one Unicode form: ड़ and ढ़ can be encoded two ways, and text() normalises titles the same way."""
    return re.compile(unicodedata.normalize("NFC", pattern), re.I)
IST = timezone(timedelta(hours=5, minutes=30))
# WordPress sites, searched by term through the public REST API.
SITES = ["www.nityasamacharuk.com", "pahadkasach.in"]
TERMS = ["हादसा", "सड़क हादसा", "खाई में गिरी", "खाई में गिरा", "दुर्घटना", "accident", "gorge"]
# Amar Ujala local RSS feeds: the latest 40 items each, so busy ones reach back only about a day.
AMAR_UJALA = ["uttarakhand", "dehradun", "haridwar", "roorkee", "rishikesh", "pauri", "kotdwar", "tehri", "uttarkashi",
              "chamoli", "rudraprayag", "nainital", "almora", "bageshwar", "pithoragarh", "champawat", "udham-singh-nagar"]
FEEDS = {f"amarujala/{d}": f"https://www.amarujala.com/rss/{d}.xml" for d in AMAR_UJALA}
ROAD = rx(r"हादसा|दुर्घटना|(?<![\u0900-\u097F])खाई|टक्कर|accident|gorge|crash|collision|पलट|bus|बस|कार|जीप|ट्रक|स्कूटी|बाइक")
# Google News searches cover outlets that cannot be read directly, such as Dainik Jagran and Hindustan. Their links open
# Google News, not the article. Results include other states, so only titles naming an Uttarakhand place are kept.
def google(query, lang="hi"):
    loc = {"hi": "hl=hi&gl=IN&ceid=IN:hi", "en": "hl=en-IN&gl=IN&ceid=IN:en"}[lang]
    return f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&{loc}"
HI = "उत्तराखंड (हादसा OR दुर्घटना OR खाई OR टक्कर) when:7d"
FEEDS.update({"googlenews/hindi": google(HI), "googlenews/english": google("Uttarakhand (accident OR gorge OR crash) when:7d", "en")})
FEEDS.update({f"googlenews/{d}": google(f"{HI} site:{d}") for d in ("jagran.com", "livehindustan.com", "bhaskar.com", "etvbharat.com")})
PLACE = rx(r"उत्तराखंड|उत्तराखण्ड|देहरादून|हरिद्वार|रुड़की|ऋषिकेश|मसूरी|विकासनगर|चकराता|डोईवाला|लक्सर|पौड़ी|श्रीनगर गढ़वाल|कोटद्वार|"
    r"रिखणीखाल|टिहरी|चंबा|घनसाली|नरेंद्रनगर|देवप्रयाग|उत्तरकाशी|यमुनोत्री|गंगोत्री|बड़कोट|चमोली|बदरीनाथ|बद्रीनाथ|जोशीमठ|ज्योतिर्मठ|कर्णप्रयाग|गैरसैंण|"
    r"गोपेश्वर|रुद्रप्रयाग|केदारनाथ|ऊखीमठ|नैनीताल|हल्द्वानी|हल्दूचौड़|लालकुआं|रामनगर|भवाली|भीमताल|कैंची|अल्मोड़ा|रानीखेत|चौखुटिया|सोमेश्वर|भिकियासैंण|"
    r"बागेश्वर|कपकोट|गरुड़|पिथौरागढ़|धारचूला|मुनस्यारी|डीडीहाट|बेरीनाग|गंगोलीहाट|चंपावत|चम्पावत|टनकपुर|बनबसा|लोहाघाट|ऊधम सिंह|उधम सिंह|ऊधमसिंह|उधमसिंह|"
    r"रुद्रपुर|काशीपुर|किच्छा|खटीमा|सितारगंज|बाजपुर|जसपुर|गदरपुर|Uttarakhand|Dehradun|Haridwar|Roorkee|Rishikesh|Mussoorie|Pauri|Kotdwar|Tehri|"
    r"Uttarkashi|Yamunotri|Gangotri|Chamoli|Badrinath|Joshimath|Rudraprayag|Kedarnath|Nainital|Haldwani|Ramnagar|Almora|Ranikhet|Bageshwar|Kapkot|"
    r"Pithoragarh|Champawat|Tanakpur|Udham Singh|Rudrapur|Kashipur|Khatima|Sitarganj")
# Uttarakhand Post has no RSS feed; its news sitemaps list each day's titles.
SITEMAPS = {f"uttarakhandpost/{d}": f"https://uttarakhandpost.com/sitemap-{d}.xml" for d in ("today", "yesterday")}
# "खाई" (gorge) must start a word, or it also matches "दिखाई". Feeds carry all news, so they need a tighter match than searched posts ("कार" also matches "सरकार").
CRASH = rx(r"हादस|दुर्घटना|(?<![\u0900-\u097F])खाई|टक्कर|पलट|कुचल|रौंद|नदी में (?:गिर|समा)|\b(?:accidents?|gorge|crash(?:es|ed)?|collision|collides?|ditch|overturn(?:s|ed)?|mishap)\b")
SKIP = rx(r"हेलीकॉप्टर|helicopter|विमान|आपदा|ग्लेशियर|डूब|ट्रेन|train")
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
    return unicodedata.normalize("NFC", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html.unescape(s or ""))).strip())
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
def from_sitemap(name, url, after):
    root, err = get(url, ET.fromstring)
    if err: return [], err
    rows = []
    for u in root.findall("{*}url"):
        title, link, date = text(u.findtext(".//{*}title")), (u.findtext("{*}loc") or "").strip(), (u.findtext("{*}lastmod") or "")[:10]
        if link and date >= after and CRASH.search(title):
            rows.append({"date": date, "site": name, "title": title, "link": link, "excerpt": ""})
    return rows, None
def main(out, after="2021-01-01"):
    jobs = [(h, from_wordpress, (h, after)) for h in SITES] + [(n, from_feed, (n, u, after)) for n, u in FEEDS.items()]
    jobs += [(n, from_sitemap, (n, u, after)) for n, u in SITEMAPS.items()]
    seen, n, failed = set(), 0, []
    with ThreadPoolExecutor(6) as pool, open(out, "a", encoding="utf-8") as f:
        for name, job in [(name, pool.submit(fn, *args)) for name, fn, args in jobs]:
            rows, err = job.result()
            new = elsewhere = 0
            for r in rows:
                if r["link"] in seen or SKIP.search(r["title"]): continue
                seen.add(r["link"])
                if name.startswith("googlenews/") and not PLACE.search(r["title"]): elsewhere += 1; continue
                f.write(json.dumps(r, ensure_ascii=False) + "\n"); new += 1
            n += new
            if err: failed.append(name)
            print(f"{name}: " + (f"FAILED ({err})" if err else "ok") + f", {new} candidates" + (f", {elsewhere} dropped (no Uttarakhand place in title)" if elsewhere else ""))
    print("candidates written:", n)
    if failed: print("sources that failed:", ", ".join(failed))
if __name__ == "__main__":
    main(sys.argv[1], *(sys.argv[2:3]))
