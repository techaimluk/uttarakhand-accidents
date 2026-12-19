const km=(a,b,c,d)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=u=>/^https:\/\//.test(u)?u:"#";
Promise.all([fetch("data/incidents.json").then(r=>r.json()),fetch("data/facilities.json").then(r=>r.json())]).then(([inc,fac])=>{
 const map=L.map("map",{zoomControl:true,attributionControl:true,minZoom:7,maxZoom:12,zoomSnap:0.25,zoomDelta:0.5}).setView([30.1,79.2],8);
 map.attributionControl.addAttribution("Boundaries: Government of India depiction, dataset udit-001/india-maps-data");
 const deaths={};inc.forEach(i=>deaths[i.district]=(deaths[i.district]||0)+i.fatalities);
 fetch("data/uttarakhand-districts.geojson").then(r=>r.json()).then(g=>{
  const layer=L.geoJSON(g,{style:{color:"#8fb0c6",weight:1.2,fillColor:"#24394a",fillOpacity:1},
   onEachFeature:(f,l)=>l.bindTooltip(esc(f.properties.district)+": "+(deaths[f.properties.district]||0)+" deaths recorded",{sticky:true})}).addTo(map);
  layer.bringToBack();map.fitBounds(layer.getBounds(),{padding:[10,10]});map.setMaxBounds(layer.getBounds().pad(0.15));
 });
 L.heatLayer(inc.map(i=>[i.lat,i.lon,Math.min(1,0.4+i.fatalities/20)]),{radius:45,blur:30,minOpacity:0.45,max:1,gradient:{0.2:"#ffd166",0.5:"#f77f00",0.8:"#d62828",1:"#9d0208"}}).addTo(map);
 fac.hospitals.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:5,color:"#2fbf9b"}).bindTooltip(h.name).addTo(map));
 fac.helipads.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:5,color:"#f5a623"}).bindTooltip("Helipad: "+h.name).addTo(map));
 const rows=document.getElementById("rows");let dead=0;const yrs=new Set();
 inc.sort((a,b)=>b.date.localeCompare(a.date)).forEach(i=>{
  dead+=i.fatalities;yrs.add(i.date.slice(0,4));
  const h=fac.hospitals.find(x=>x.id===i.nearest_hospital_id);
  const sl=h?km(i.lat,i.lon,h.lat,h.lon).toFixed(1)+" km straight":"-";
  const rd=i.road_km!=null?i.road_km+" km by road · ":"road distance pending · ";
  L.circleMarker([i.lat,i.lon],{radius:6,color:"#e5484d"}).addTo(map).bindPopup(`<b>${esc(i.place)}</b><br>${esc(i.date)}<br>${i.fatalities} killed<br>${esc(i.summary)}`);
  const tr=document.createElement("tr");
  tr.innerHTML=`<td>${esc(i.date)}</td><td>${esc(i.place)}, ${esc(i.district)}<br><small>${esc(i.summary)} Ages: ${i.ages?esc(i.ages.join(", ")):"not reported"}.</small></td><td>${i.fatalities}</td><td>${h?esc(h.name):"-"}</td><td>${rd}${sl}</td><td>${i.sources.map((u,n)=>`<a href="${safe(u)}" rel="noopener" target="_blank">[${n+1}]</a>`).join(" ")}</td>`;
  rows.appendChild(tr)});
 document.getElementById("s-inc").textContent=inc.length;document.getElementById("s-dead").textContent=dead;
 document.getElementById("s-yr").textContent=[...yrs].sort().join(", ");
});
