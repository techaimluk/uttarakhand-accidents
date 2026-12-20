#!/usr/bin/env python3
"""Fill road distances (km, minutes) from each incident to its nearest major hospital and nearest primary centre.
Uses the public OSRM demo router. Distances are from the snapped nearest road to the approximate crash point, so treat as estimates.
Usage: python3 -I tools/roaddist.py   (run from repo root; only fills missing values)"""
import json, math, time, urllib.request
def hav(a,b,c,d):
    r=math.radians;h=math.sin(r(c-a)/2)**2+math.cos(r(a))*math.cos(r(c))*math.sin(r(d-b)/2)**2
    return 12742*math.asin(math.sqrt(h))
def route(la,lo,la2,lo2):
    url=f"https://router.project-osrm.org/route/v1/driving/{lo},{la};{lo2},{la2}?overview=false"
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"uk-road-safety"}),timeout=60) as r:
                d=json.load(r)
            if d.get("code")=="Ok": return round(d["routes"][0]["distance"]/1000,1), round(d["routes"][0]["duration"]/60)
        except Exception: time.sleep(3)
    return None,None
fac=json.load(open("data/facilities.json"))["hospitals"]
inc=json.load(open("data/incidents.json"))
for i in inc:
    for lvl,k in (("major",""),("primary","_primary")):
        if i.get("road_km"+k) is not None: continue
        c=[h for h in fac if h["level"]==lvl]
        if not c: continue
        h=min(c,key=lambda h:hav(i["lat"],i["lon"],h["lat"],h["lon"]))
        km,mn=route(i["lat"],i["lon"],h["lat"],h["lon"])
        if km is not None:
            i["road_km"+k]=km; i["road_min"+k]=mn
        time.sleep(1)
json.dump(inc,open("data/incidents.json","w"),indent=1,ensure_ascii=False)
print("done")
