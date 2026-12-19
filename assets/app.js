const km=(a,b,c,d)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=u=>/^https:\/\//.test(u)?u:"#";
const $=id=>document.getElementById(id);
function bars(el,items,opt={}){ // items: [label,value,text,cls]
 const mx=Math.max(1,...items.map(i=>i[1]));
 el.innerHTML=items.map(i=>`<div class="bar"><div class="l" title="${esc(i[0])}">${esc(i[0])}</div><div class="t"><div class="f ${i[3]||""}" style="width:${Math.max(2,i[1]/mx*100)}%"></div></div><div class="v">${esc(i[2]??i[1])}</div></div>`).join("")||'<p class="small">No data yet</p>';
}
Promise.all(["incidents","facilities","state_totals"].map(n=>fetch(`data/${n}.json`).then(r=>r.json()))).then(([inc,fac,tot])=>{
 const map=L.map("map",{attributionControl:false,minZoom:7,maxZoom:12,zoomSnap:0.1,zoomDelta:0.5}).setView([30.1,79.2],8);
 const deaths={};inc.forEach(i=>deaths[i.district]=(deaths[i.district]||0)+i.fatalities);
 fetch("data/uttarakhand-districts.geojson").then(r=>r.json()).then(g=>{
  const layer=L.geoJSON(g,{style:{color:"#8fb0c6",weight:1.2,fillColor:"#24394a",fillOpacity:1},
   onEachFeature:(f,l)=>l.bindTooltip(esc(f.properties.district)+": "+(deaths[f.properties.district]||0)+" deaths recorded",{sticky:true})}).addTo(map);
  layer.bringToBack();map.fitBounds(layer.getBounds(),{padding:[6,6]});map.setMaxBounds(layer.getBounds().pad(0.1));
  setTimeout(()=>{map.invalidateSize();map.fitBounds(layer.getBounds(),{padding:[6,6]})},200);
 });
 L.heatLayer(inc.map(i=>[i.lat,i.lon,Math.min(1,0.4+i.fatalities/20)]),{radius:40,blur:28,minOpacity:0.45,max:1,gradient:{0.2:"#ffd166",0.5:"#f77f00",0.8:"#d62828",1:"#9d0208"}}).addTo(map);
 fac.hospitals.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:4,color:"#2fbf9b",weight:2}).bindTooltip(h.name).addTo(map));
 fac.helipads.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:5,color:"#f5a623"}).bindTooltip("Helipad: "+h.name).addTo(map));
 // enrich
 inc.forEach(i=>{const h=fac.hospitals.find(x=>x.id===i.nearest_hospital_id);i._h=h;i._d=h?km(i.lat,i.lon,h.lat,h.lon):null});
 const dead=inc.reduce((a,i)=>a+i.fatalities,0);
 $("s-inc").textContent=inc.length;$("s-dead").textContent=dead;$("s-far").textContent=inc.filter(i=>i._d>25).length;
 // by year
 const yr={};inc.forEach(i=>{const y=i.date.slice(0,4);yr[y]=(yr[y]||0)+i.fatalities});
 bars($("c-year"),Object.entries(yr).sort().map(([y,v])=>[y,v,v+" deaths"]));
 // coverage
 const cov=Object.entries(tot.deaths).map(([y,v])=>{const r=yr[y]||0;return [y,v,`${r} of ${v}`,"gray"]});
 bars($("c-cov"),cov);$("cov-note").textContent="Grey bar = statewide official deaths. "+tot.source+".";
 // district
 bars($("c-dist"),Object.entries(deaths).sort((a,b)=>b[1]-a[1]).map(([d,v])=>[d,v,v+" deaths"]));
 // distance
 bars($("c-far"),inc.filter(i=>i._d!=null).sort((a,b)=>b._d-a._d).map(i=>[i.place.split(",")[0],i._d,i._d.toFixed(1)+" km",i._d>25?"red":""]));
 // ages
 const ages=inc.flatMap(i=>i.ages||[]);const bk=[["0-17",0,17],["18-34",18,34],["35-59",35,59],["60+",60,200]];
 bars($("c-age"),bk.map(([l,a,b])=>[l,ages.filter(x=>x>=a&&x<=b).length,ages.filter(x=>x>=a&&x<=b).length+" people"]));
 // table + markers
 const rows=$("rows");
 [...inc].sort((a,b)=>b.date.localeCompare(a.date)).forEach(i=>{
  const rd=i.road_km!=null?i.road_km+" km by road · ":"road distance pending · ";
  const sl=i._d!=null?i._d.toFixed(1)+" km straight":"-";
  L.circleMarker([i.lat,i.lon],{radius:5,color:"#e5484d"}).addTo(map).bindPopup(`<b>${esc(i.place)}</b><br>${esc(i.date)}<br>${i.fatalities} killed<br>${esc(i.summary)}`);
  const tr=document.createElement("tr");
  tr.innerHTML=`<td>${esc(i.date)}</td><td>${esc(i.place)}, ${esc(i.district)}<br><small>${esc(i.summary)} Ages: ${i.ages?esc(i.ages.join(", ")):"not reported"}.</small></td><td>${i.fatalities}</td><td>${i._h?esc(i._h.name):"-"}</td><td>${rd}${sl}</td><td>${i.sources.map((u,n)=>`<a href="${safe(u)}" rel="noopener" target="_blank">[${n+1}]</a>`).join(" ")}</td>`;
  rows.appendChild(tr)});
});
