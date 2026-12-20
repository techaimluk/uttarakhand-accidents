#!/usr/bin/env python3
"""Build assets/terrain.png: shaded relief of Uttarakhand clipped to the state outline.
Elevation: Mapzen/AWS Terrain Tiles (terrarium, derived from SRTM and other open sources).
Usage (repo root): python3 -I tools/make_terrain.py"""
import io, json, math, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Z=10; W,E,S,N=77.45,81.15,28.65,31.55
def tx(lon): return (lon+180)/360*2**Z
def ty(lat):
    r=math.radians(lat); return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**Z
x0,x1=int(tx(W)),int(tx(E)); y0,y1=int(ty(N)),int(ty(S))
def get(xy):
    x,y=xy
    for _ in range(4):
        try:
            with urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png",timeout=60) as r:
                return xy,np.array(Image.open(io.BytesIO(r.read())).convert("RGB"),dtype=np.float64)
        except Exception: pass
    raise SystemExit(f"tile {xy} failed")
tiles=dict(ThreadPoolExecutor(4).map(get,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
H=(y1-y0+1)*256; Wd=(x1-x0+1)*256
rgb=np.zeros((H,Wd,3))
for (x,y),t in tiles.items(): rgb[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=t
elev=rgb[...,0]*256+rgb[...,1]+rgb[...,2]/256-32768
# crop to bbox in pixel space
px=lambda lon:(tx(lon)-x0)*256; py=lambda lat:(ty(lat)-y0)*256
cl,cr,ct,cb=int(px(W)),int(px(E)),int(py(N)),int(py(S))
elev=elev[ct:cb,cl:cr]
# hillshade (sun from north-west), exaggerated
res=40075016.7*math.cos(math.radians(30.1))/(256*2**Z)
dz_dy,dz_dx=np.gradient(elev,res)
ex=2.2
slope=np.arctan(ex*np.hypot(dz_dx,dz_dy)); aspect=np.arctan2(-dz_dx,dz_dy)
az=math.radians(315); alt=math.radians(40)
hs=np.sin(alt)*np.cos(slope)+np.cos(alt)*np.sin(slope)*np.cos(az-aspect)
hs=np.clip(hs,0,1)
# hypsometric tint: green lowlands -> tan -> brown -> pale rock/snow
stops=[(200,(94,142,98)),(500,(138,172,106)),(1000,(214,200,140)),(1800,(200,150,95)),(3000,(150,100,65)),(4500,(190,175,165)),(6500,(250,250,250))]
el=np.clip(elev,stops[0][0],stops[-1][0]); out=np.zeros(elev.shape+(3,))
for (a,ca),(b,cb_) in zip(stops,stops[1:]):
    m=(el>=a)&(el<=b); t=((el-a)/(b-a))[m,None]
    out[m]=np.array(ca)*(1-t)+np.array(cb_)*t
shade=(0.35+0.9*hs)[...,None]
img=np.clip(out*shade,0,255).astype(np.uint8)
im=Image.fromarray(img,"RGB")
# mask to state outline
mask=Image.new("L",im.size,0); d=ImageDraw.Draw(mask)
def draw(coords):
    for ring in coords:
        d.polygon([(px(lo)-cl,py(la)-ct) for lo,la in ring],fill=255)
for f in json.load(open("data/uttarakhand-districts.geojson"))["features"]:
    g=f["geometry"]
    if g["type"]=="Polygon": draw(g["coordinates"][:1])
    else:
        for p in g["coordinates"]: draw(p[:1])
mask=mask.filter(ImageFilter.GaussianBlur(0.8))
im=im.convert("RGBA"); im.putalpha(mask)
scale=2200/im.size[0]
if scale<1: im=im.resize((2200,int(im.size[1]*scale)),Image.LANCZOS)
im.save("assets/terrain.png",optimize=True)
# bounds in lat/lon of the cropped image corners (Mercator-aligned)
def lat_of(py_): n=math.pi-2*math.pi*py_/2**Z/256; return math.degrees(math.atan(math.sinh(n)))
def lon_of(px_): return px_/2**Z/256*360-180
b=[[lat_of(ct+y0*256),lon_of(cl+x0*256)],[lat_of(cb+y0*256),lon_of(cr+x0*256)]]
json.dump({"bounds":b},open("data/terrain_bounds.json","w"))
print(im.size,b)
