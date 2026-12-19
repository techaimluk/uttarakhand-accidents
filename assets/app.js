const km=(a,b,c,d)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=u=>/^https:\/\//.test(u)?u:"#";
const $=id=>document.getElementById(id);
let clearAll=()=>{};const DEF="<b>Click a bar, a crash or a table row</b> to see the crash, the nearest major hospital and the nearest primary centre. Click the same bar again to clear.";
function bars(el,items){const mx=Math.max(1,...items.map(i=>i.v));
 el.innerHTML=items.map((i,n)=>`<div class="bar ${i.pick?"click":""}" data-n="${n}"><div class="l" title="${esc(i.l)}">${esc(i.l)}</div><div class="t"><div class="f ${i.cls||""}" style="width:${Math.max(2,i.v/mx*100)}%"></div></div><div class="v">${esc(i.t??i.v)}</div></div>`).join("")||'<p class="small">No data yet</p>';
 el.querySelectorAll(".bar.click").forEach(b=>b.addEventListener("click",()=>{const was=b.classList.contains("sel");document.querySelectorAll(".bar.sel").forEach(x=>x.classList.remove("sel"));if(was){clearAll();return}b.classList.add("sel");items[b.dataset.n].pick()}));}
Promise.all(["incidents","facilities","state_totals","towns","roads"].map(n=>fetch(`data/${n}.json`).then(r=>r.json()))).then(([inc,fac,tot,towns,roads])=>{
 const map=L.map("map",{attributionControl:false,minZoom:7,maxZoom:12,zoomSnap:0.1,zoomDelta:0.5}).setView([30.1,79.2],8);
 const deaths={};inc.forEach(i=>deaths[i.district]=(deaths[i.district]||0)+i.fatalities);
 let stateBounds=null;const distLayers={};
 const shade=d=>{const v=deaths[d]||0;return v>=30?"#f4b183":v>=15?"#f8cfa8":v>0?"#fbe6cf":"#f4f1e8"};
 const baseFor=d=>({color:"#7a8b99",weight:1.2,fillColor:shade(d),fillOpacity:1});
 fetch("data/uttarakhand-districts.geojson").then(r=>r.json()).then(g=>{
  const layer=L.geoJSON(g,{style:f=>baseFor(f.properties.district),onEachFeature:(f,l)=>{distLayers[f.properties.district]=l;l.bindTooltip(esc(f.properties.district)+": "+(deaths[f.properties.district]||0)+" deaths recorded",{sticky:true})}}).addTo(map);
  layer.bringToBack();
  L.geoJSON(roads,{style:{color:"#9a8f7a",weight:2,opacity:.8},interactive:false}).addTo(map);
  Object.entries(distLayers).forEach(([d,l])=>L.marker(l.getBounds().getCenter(),{interactive:false,icon:L.divIcon({className:"dlabel",html:esc(d),iconSize:[90,14],iconAnchor:[45,7]})}).addTo(map));
  towns.forEach(t=>{L.circleMarker([t.lat,t.lon],{radius:2.5,color:"#333",fillColor:"#333",fillOpacity:1,weight:1,interactive:false}).addTo(map);L.marker([t.lat,t.lon],{interactive:false,icon:L.divIcon({className:"tlabel",html:esc(t.n),iconSize:[70,12],iconAnchor:[-4,6]})}).addTo(map)});
  stateBounds=layer.getBounds();map.setMaxBounds(stateBounds.pad(0.1));
  const fit=()=>{map.invalidateSize();map.fitBounds(stateBounds,{padding:[4,4]})};fit();setTimeout(fit,250);window.addEventListener("resize",fit);
 });
 L.heatLayer(inc.map(i=>[i.lat,i.lon,Math.min(1,0.4+i.fatalities/20)]),{radius:38,blur:26,minOpacity:0.5,max:1,gradient:{0.2:"#ffd166",0.5:"#f77f00",0.8:"#d62828",1:"#8d0404"}}).addTo(map);
 fac.hospitals.forEach(h=>{const m=h.level==="major";L.marker([h.lat,h.lon],{icon:L.divIcon({className:"",html:`<div class="hico ${m?"major":"prim"}">+</div>`,iconSize:m?[20,20]:[15,15],iconAnchor:m?[10,10]:[7,7]})}).bindTooltip(h.name+(m?" (major)":" (primary/community)")).addTo(map)});
 fac.helipads.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:5,color:"#7b2cbf"}).bindTooltip("Helipad: "+h.name).addTo(map));
 // nearest
 const near=(i,lvl)=>{let b=null;fac.hospitals.filter(h=>!lvl||h.level===lvl).forEach(h=>{const d=km(i.lat,i.lon,h.lat,h.lon);if(!b||d<b.d)b={h,d}});return b};
 inc.forEach(i=>{i._major=near(i,"major");i._prim=near(i,"primary");i._any=near(i)});
 const hl=L.layerGroup().addTo(map);
 const marks={};
 inc.forEach(i=>{marks[i.id]=L.circleMarker([i.lat,i.lon],{radius:5,color:"#c92a2a",fillColor:"#c92a2a",fillOpacity:.9,weight:1}).addTo(map).bindTooltip(i.place+" · "+i.fatalities+" killed");marks[i.id].on("click",()=>showIncident(i))});
 function reset(){hl.clearLayers();Object.entries(distLayers).forEach(([d,l])=>l.setStyle(baseFor(d)));Object.values(marks).forEach(m=>m.setStyle({opacity:1,fillOpacity:.9}))}
 function showIncident(i){reset();
  const pts=[[i.lat,i.lon]];
  L.circle([i.lat,i.lon],{radius:4000,color:"#c92a2a",weight:2,fillOpacity:.1}).addTo(hl);
  if(i._major){L.polyline([[i.lat,i.lon],[i._major.h.lat,i._major.h.lon]],{color:"#1c64c8",weight:3,dashArray:"6 6"}).addTo(hl);L.circleMarker([i._major.h.lat,i._major.h.lon],{radius:10,color:"#1c64c8",fill:false,weight:3}).addTo(hl);pts.push([i._major.h.lat,i._major.h.lon])}
  if(i._prim){L.polyline([[i.lat,i.lon],[i._prim.h.lat,i._prim.h.lon]],{color:"#e08a00",weight:3,dashArray:"2 6"}).addTo(hl);L.circleMarker([i._prim.h.lat,i._prim.h.lon],{radius:9,color:"#e08a00",fill:false,weight:3}).addTo(hl);pts.push([i._prim.h.lat,i._prim.h.lon])}
  map.flyToBounds(L.latLngBounds(pts).pad(0.35),{duration:.8,maxZoom:11});
  const big=i.fatalities>=5||(i.injured||0)>=10;
  let t=`<b>${esc(i.place)}, ${esc(i.district)}</b> · ${esc(i.date)} · <b>${i.fatalities} killed</b>${i.injured!=null?", "+i.injured+" injured":""}<br>`;
  t+=i._major?`<span style="color:#1c64c8">●</span> Nearest major hospital: <b>${esc(i._major.h.name)}</b>, ${i._major.d.toFixed(0)} km in a straight line (road distance pending).<br>`:"";
  t+=i._prim?`<span style="color:#e08a00">●</span> Nearest primary/community centre in our list: <b>${esc(i._prim.h.name)}</b>, ${i._prim.d.toFixed(0)} km.<br>`:`<span style="color:#e08a00">●</span> No primary/community centre in our list near this spot yet.<br>`;
  t+=big?`<span class="warn">A crash this size needs a major hospital. A primary centre cannot treat many critical casualties. It could still stabilise patients, so equipping it with trauma first aid, oxygen and an ambulance would help this area.</span>`:`A primary centre with stabilising care could help in a crash of this size.`;
  $("detail").innerHTML=t}
 function showYear(y){reset();const list=inc.filter(i=>i.date.startsWith(y));Object.values(marks).forEach(m=>m.setStyle({opacity:.15,fillOpacity:.1}));list.forEach(i=>{marks[i.id].setStyle({opacity:1,fillOpacity:1});L.circle([i.lat,i.lon],{radius:5000,color:"#c92a2a",weight:2,fillOpacity:.1}).addTo(hl)});map.flyToBounds(stateBounds,{duration:.6});$("detail").innerHTML=`<b>${y}</b>: ${list.length} incidents, ${list.reduce((a,i)=>a+i.fatalities,0)} deaths recorded. Click a crash for hospital details.`}
 function showDistrict(d){reset();const l=distLayers[d];if(l){l.setStyle({fillColor:"#d7efec",color:"#0b7a75",weight:3});map.flyToBounds(l.getBounds().pad(0.1),{duration:.7})}const list=inc.filter(i=>i.district===d);$("detail").innerHTML=`<b>${esc(d)}</b>: ${list.length} incidents, ${list.reduce((a,i)=>a+i.fatalities,0)} deaths recorded. Click a crash for hospital details.`}
 clearAll=()=>{reset();$("detail").innerHTML=DEF;if(stateBounds)map.flyToBounds(stateBounds,{duration:.6,padding:[4,4]})};
 $("detail").innerHTML=DEF;
 const dead=inc.reduce((a,i)=>a+i.fatalities,0);
 $("s-inc").textContent=inc.length;$("s-dead").textContent=dead;$("s-far").textContent=inc.filter(i=>i._major&&i._major.d>25).length;
 const yr={};inc.forEach(i=>{const y=i.date.slice(0,4);yr[y]=(yr[y]||0)+i.fatalities});
 bars($("c-year"),Object.entries(yr).sort().map(([y,v])=>({l:y,v,t:v+" deaths",pick:()=>showYear(y)})));
 bars($("c-cov"),Object.entries(tot.deaths).map(([y,v])=>({l:y,v,t:(yr[y]||0)+" of "+v,cls:"gray"})));$("cov-note").textContent="Grey bar = statewide official deaths. "+tot.source+".";
 bars($("c-dist"),Object.entries(deaths).sort((a,b)=>b[1]-a[1]).map(([d,v])=>({l:d,v,t:v+" deaths",pick:()=>showDistrict(d)})));
 bars($("c-far"),inc.filter(i=>i._major).sort((a,b)=>b._major.d-a._major.d).map(i=>({l:i.place.split(",")[0],v:i._major.d,t:i._major.d.toFixed(0)+" km",cls:i._major.d>25?"red":"",pick:()=>showIncident(i)})));
 const ages=inc.flatMap(i=>i.ages||[]);
 bars($("c-age"),[["0-17",0,17],["18-34",18,34],["35-59",35,59],["60+",60,200]].map(([l,a,b])=>{const n=ages.filter(x=>x>=a&&x<=b).length;return{l,v:n,t:n+" people"}}));
 const rows=$("rows");
 [...inc].sort((a,b)=>b.date.localeCompare(a.date)).forEach(i=>{
  const m=i._major;
  const tr=document.createElement("tr");
  tr.innerHTML=`<td>${esc(i.date)}</td><td>${esc(i.place)}, ${esc(i.district)}<br><small>${esc(i.summary)} Ages: ${i.ages?esc(i.ages.join(", ")):"not reported"}.</small></td><td>${i.fatalities}</td><td>${m?esc(m.h.name):"-"}</td><td>${i.road_km!=null?i.road_km+" km by road · ":"road distance pending · "}${m?m.d.toFixed(1)+" km straight":"-"}</td><td>${i.sources.map((u,n)=>`<a href="${safe(u)}" rel="noopener" target="_blank">[${n+1}]</a>`).join(" ")}</td>`;
  tr.addEventListener("click",e=>{if(e.target.tagName!=="A"){window.scrollTo({top:0,behavior:"smooth"});showIncident(i)}});
  rows.appendChild(tr)});
});
