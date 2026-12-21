const km=(a,b,c,d)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=u=>/^https:\/\//.test(u)?u:"#";
const $=id=>document.getElementById(id);
let clearAll=()=>{};const DEF="<b>Click a bar, a crash or a table row</b> to see the crash, the nearest major hospital and the nearest primary centre. Click the same bar again to clear.";
function bars(el,items){const mx=Math.max(1,...items.map(i=>i.v));
 el.innerHTML=items.map((i,n)=>`<div class="bar ${i.pick?"click":""}" data-n="${n}"><div class="l" title="${esc(i.l)}">${esc(i.l)}</div><div class="t"><div class="f ${i.cls||""}" style="width:${Math.max(2,i.v/mx*100)}%"></div></div><div class="v">${esc(i.t??i.v)}</div></div>`).join("")||'<p class="small">No data yet</p>';
 el.querySelectorAll(".bar.click").forEach(b=>b.addEventListener("click",()=>{const was=b.classList.contains("sel");document.querySelectorAll(".bar.sel").forEach(x=>x.classList.remove("sel"));if(was){clearAll();return}b.classList.add("sel");items[b.dataset.n].pick()}));}
Promise.all(["incidents","facilities","state_totals","towns","roads"].map(n=>fetch(`data/${n}.json`).then(r=>r.json()))).then(([all,fac,tot,towns,roads])=>{
 const map=L.map("map",{attributionControl:false,minZoom:7,maxZoom:12,zoomSnap:0.1,zoomDelta:0.5}).setView([30.1,79.2],8);
 let stateBounds=null;const distLayers={};let deaths={};let mode="fatal";let terrain=false,roadsLayer=null,terrainLayer=null;
 let offYear=null;const shade=d=>{const v=deaths[d]||0;if(mode==="official"){const mx=Math.max(1,...Object.values(deaths)),r=v/mx;return r>=.6?"#e8875a":r>=.3?"#f4b183":r>=.1?"#f8cfa8":v>0?"#fbe6cf":"#f4f1e8"}return v>=30?"#f4b183":v>=15?"#f8cfa8":v>0?"#fbe6cf":"#f4f1e8"};
 const baseFor=d=>terrain?{color:"#26323b",weight:1.4,fillColor:"#000",fillOpacity:0}:{color:"#7a8b99",weight:1.2,fillColor:shade(d),fillOpacity:1};
 fetch("data/uttarakhand-districts.geojson").then(r=>r.json()).then(g=>{
  const layer=L.geoJSON(g,{style:f=>baseFor(f.properties.district),onEachFeature:(f,l)=>{distLayers[f.properties.district]=l;l.bindTooltip(()=>esc(f.properties.district)+": "+(deaths[f.properties.district]||0)+(mode==="fatal"?" deaths recorded":mode==="official"?" official road deaths"+(offYear?" in "+offYear:" 2017-2024"):" casualties recorded"),{sticky:true})}}).addTo(map);
  layer.bringToBack();
  roadsLayer=L.geoJSON(roads,{style:{color:"#9a8f7a",weight:2,opacity:.8},interactive:false}).addTo(map);
  Object.entries(distLayers).forEach(([d,l])=>L.marker(l.getBounds().getCenter(),{interactive:false,icon:L.divIcon({className:"dlabel",html:esc(d),iconSize:[90,14],iconAnchor:[45,7]})}).addTo(map));
  towns.forEach(t=>{L.circleMarker([t.lat,t.lon],{radius:2.5,color:"#333",fillColor:"#333",fillOpacity:1,weight:1,interactive:false}).addTo(map);L.marker([t.lat,t.lon],{interactive:false,icon:L.divIcon({className:"tlabel",html:esc(t.n),iconSize:[70,12],iconAnchor:[-4,6]})}).addTo(map)});
  stateBounds=layer.getBounds();map.setMaxBounds(stateBounds.pad(0.1));
  const fit=()=>{map.invalidateSize();map.fitBounds(stateBounds,{padding:[4,4]})};fit();setTimeout(fit,250);window.addEventListener("resize",fit);
  Object.entries(distLayers).forEach(([d,l])=>l.setStyle(baseFor(d)));
 });
 fac.hospitals.forEach(h=>{const m=h.level==="major";L.marker([h.lat,h.lon],{icon:L.divIcon({className:"",html:`<div class="hico ${m?"major":"prim"}">+</div>`,iconSize:m?[20,20]:[15,15],iconAnchor:m?[10,10]:[7,7]})}).bindTooltip(h.name+(m?" (major)":" (primary/community)")).addTo(map)});
 fac.helipads.forEach(h=>L.circleMarker([h.lat,h.lon],{radius:6,color:"#7b2cbf",fillColor:"#7b2cbf",fillOpacity:.8}).bindTooltip("Helipad: "+h.name).addTo(map));
 const near=(i,lvl)=>{let b=null;fac.hospitals.filter(h=>!lvl||h.level===lvl).forEach(h=>{const d=km(i.lat,i.lon,h.lat,h.lon);if(!b||d<b.d)b={h,d}});return b};
 all.forEach(i=>{i._major=near(i,"major");i._prim=near(i,"primary");i.cas=i.fatalities+(i.injured||0)});
 const dyn=L.layerGroup().addTo(map),hl=L.layerGroup().addTo(map);let marks={};let inc=[];
 const w=i=>mode==="major"?i.cas:i.fatalities;
 function reset(){hl.clearLayers();Object.entries(distLayers).forEach(([d,l])=>l.setStyle(baseFor(d)));Object.values(marks).forEach(m=>m.setStyle({opacity:1,fillOpacity:.9}))}
 function showIncident(i){reset();const pts=[[i.lat,i.lon]];
  L.circle([i.lat,i.lon],{radius:4000,color:"#c92a2a",weight:2,fillOpacity:.1}).addTo(hl);
  if(i._major){L.polyline([[i.lat,i.lon],[i._major.h.lat,i._major.h.lon]],{color:"#1c64c8",weight:3,dashArray:"6 6"}).addTo(hl);L.circleMarker([i._major.h.lat,i._major.h.lon],{radius:10,color:"#1c64c8",fill:false,weight:3}).addTo(hl);pts.push([i._major.h.lat,i._major.h.lon])}
  if(i._prim){L.polyline([[i.lat,i.lon],[i._prim.h.lat,i._prim.h.lon]],{color:"#e08a00",weight:3,dashArray:"2 6"}).addTo(hl);L.circleMarker([i._prim.h.lat,i._prim.h.lon],{radius:9,color:"#e08a00",fill:false,weight:3}).addTo(hl);pts.push([i._prim.h.lat,i._prim.h.lon])}
  map.flyToBounds(L.latLngBounds(pts).pad(0.35),{duration:.8,maxZoom:11});
  const big=i.cas>=5;
  let t=`<b>${esc(i.place)}, ${esc(i.district)}</b> · ${esc(i.date)} · <b>${i.fatalities} killed</b>${i.injured!=null?", "+i.injured+" injured":""}<br>`;
  t+=i._major?`<span style="color:#1c64c8">●</span> Nearest major hospital: <b>${esc(i._major.h.name)}</b>, ${i._major.d.toFixed(0)} km in a straight line${i.road_km!=null?", about "+i.road_km+" km by road (~"+i.road_min+" min driving, no traffic)":" (road distance pending)"}.<br>`:"";
  t+=i._prim?`<span style="color:#e08a00">●</span> Nearest primary/community centre in our list: <b>${esc(i._prim.h.name)}</b>, ${i._prim.d.toFixed(0)} km straight${i.road_km_primary!=null?", about "+i.road_km_primary+" km by road":""}. Our list of primary centres is still incomplete.<br>`:`<span style="color:#e08a00">●</span> No primary/community centre in our list near this spot yet.<br>`;
  t+=big?`<span class="warn">A crash this size needs a major hospital. A primary centre cannot treat many critical casualties. It could still stabilise patients, so equipping it with trauma first aid, oxygen and an ambulance would help this area.</span>`:`A primary centre with stabilising care could help in a crash of this size.`;
  $("detail").innerHTML=t}
 function showYear(y){reset();const list=inc.filter(i=>i.date.startsWith(y));Object.values(marks).forEach(m=>m.setStyle({opacity:.15,fillOpacity:.1}));list.forEach(i=>{marks[i.id].setStyle({opacity:1,fillOpacity:1});L.circle([i.lat,i.lon],{radius:5000,color:"#c92a2a",weight:2,fillOpacity:.1}).addTo(hl)});map.flyToBounds(stateBounds,{duration:.6});$("detail").innerHTML=`<b>${y}</b>: ${list.length} incidents, ${list.reduce((a,i)=>a+i.fatalities,0)} killed, ${list.reduce((a,i)=>a+(i.injured||0),0)} injured recorded. Click a crash for hospital details.`}
 function showDistrict(d){reset();const l=distLayers[d];if(l){l.setStyle({fillColor:"#ffffff",color:"#0b7a75",weight:3,fillOpacity:terrain?0.18:1});map.flyToBounds(l.getBounds().pad(0.1),{duration:.7})}const list=inc.filter(i=>i.district===d);$("detail").innerHTML=`<b>${esc(d)}</b>: ${list.length} incidents, ${list.reduce((a,i)=>a+i.fatalities,0)} killed, ${list.reduce((a,i)=>a+(i.injured||0),0)} injured recorded. Click a crash for hospital details.`}
 function showOfficial(d,v,r,b){reset();const l=distLayers[d];if(l){l.setStyle({fillColor:"#ffffff",color:"#0b7a75",weight:3,fillOpacity:terrain?0.18:1});map.flyToBounds(l.getBounds().pad(0.1),{duration:.7})}$("detail").innerHTML=`<b>${esc(d)}</b>: ${v} official road deaths${offYear?" in "+offYear:" in 2017-2024"}. ${r} of these are in our incident list. ${b!=null?b+" identified black spots.":""}`}
 clearAll=()=>{reset();$("detail").innerHTML=DEF;if(stateBounds)map.flyToBounds(stateBounds,{duration:.6,padding:[4,4]})};
 const rows=$("rows");
 function setStyle(t){terrain=t;$("st-std").classList.toggle("on",!t);$("st-ter").classList.toggle("on",t);
  Object.entries(distLayers).forEach(([d,l])=>l.setStyle(baseFor(d)));
  if(roadsLayer){t?map.removeLayer(roadsLayer):roadsLayer.addTo(map)}
  if(t){if(!terrainLayer){fetch("data/terrain_bounds.json").then(r=>r.json()).then(j=>{terrainLayer=L.imageOverlay("assets/terrain.png",j.bounds,{opacity:1,interactive:false});if(terrain){terrainLayer.addTo(map);terrainLayer.bringToBack()}})}else{terrainLayer.addTo(map);terrainLayer.bringToBack()}}
  else if(terrainLayer)map.removeLayer(terrainLayer);
  document.getElementById("map").classList.toggle("terrain",t)}
 $("st-std").addEventListener("click",()=>setStyle(false));$("st-ter").addEventListener("click",()=>setStyle(true));
 function render(){
  document.querySelectorAll(".bar.sel").forEach(x=>x.classList.remove("sel"));
  inc=mode==="major"?all.filter(i=>i.cas>=5):all.filter(i=>i.fatalities>0);
  ["fatal","major","off"].forEach(m=>$("tab-"+m).classList.toggle("on",mode===(m==="off"?"official":m)));
  $("card-cov").style.display=mode==="fatal"?"":"none";$("card-gap").style.display=mode==="official"?"":"none";
  $("mode-note").textContent=mode==="fatal"?"Crashes with at least one death, from news and government reports.":mode==="major"?"Major accident = 5 or more people killed or injured, whether or not anyone died.":"Police-recorded road deaths from the Uttarakhand Transport Department. Red dots are still the crashes in our incident list.";
  const DD=tot.district_deaths,offYears=Object.keys(DD).sort();
  deaths={};if(mode==="official"){(offYear?[offYear]:offYears).forEach(y=>Object.entries(DD[y]).forEach(([d,v])=>deaths[d]=(deaths[d]||0)+v))}else inc.forEach(i=>deaths[i.district]=(deaths[i.district]||0)+w(i));
  Object.entries(distLayers).forEach(([d,l])=>l.setStyle(baseFor(d)));
  dyn.clearLayers();marks={};
  if(inc.length)dyn.addLayer(L.heatLayer(inc.map(i=>[i.lat,i.lon,Math.min(1,0.4+w(i)/20)]),{radius:38,blur:26,minOpacity:0.5,max:1,gradient:{0.2:"#ffd166",0.5:"#f77f00",0.8:"#d62828",1:"#8d0404"}}));
  inc.forEach(i=>{marks[i.id]=L.circleMarker([i.lat,i.lon],{radius:5,color:"#c92a2a",fillColor:"#c92a2a",fillOpacity:.9,weight:1}).addTo(dyn).bindTooltip(i.place+" · "+i.fatalities+" killed"+(i.injured?", "+i.injured+" injured":""));marks[i.id].on("click",()=>showIncident(i))});
  const killed=inc.reduce((a,i)=>a+i.fatalities,0),injured=inc.reduce((a,i)=>a+(i.injured||0),0);
  $("s-inc").textContent=inc.length;
  if(mode==="official"){const ys=offYear?[offYear]:offYears,span=offYear||offYears[0]+"-"+offYears[offYears.length-1],od=ys.reduce((a,y)=>a+tot.deaths[y],0),rd=inc.filter(i=>ys.includes(i.date.slice(0,4))).reduce((a,i)=>a+i.fatalities,0),pl=["Dehradun","Haridwar","Udham Singh Nagar","Nainital"].reduce((a,d)=>a+(deaths[d]||0),0);
   $("s-inc").textContent=od.toLocaleString("en-IN");$("l1").textContent="official road deaths "+span;$("s-dead").textContent=rd;$("l2").textContent="of these are in our incident list";$("s-far").textContent=Math.round(pl/od*100)+"%";$("l3").textContent="were in Dehradun, Haridwar, Udham Singh Nagar and Nainital districts";
   $("h-year").innerHTML="Official road deaths by year <small>(click a year to see its districts, click again for all years)</small>";$("h-dist").innerHTML="Official road deaths by district, "+span+" <small>(click a bar)</small>"}
  else if(mode==="fatal"){$("l1").textContent="fatal crashes recorded";$("s-dead").textContent=killed;$("l2").textContent="deaths recorded";$("s-far").textContent=inc.filter(i=>i._major&&i._major.d>25).length;$("l3").textContent="crashes over 25 km from a major hospital*";
   $("h-year").innerHTML='Deaths recorded by year <small>(click a bar)</small>';$("h-dist").innerHTML='Deaths recorded by district <small>(click a bar)</small>'}
  else{$("l1").textContent="major accidents recorded";$("s-dead").textContent=killed+" / "+injured;$("l2").textContent="killed / injured";$("s-far").textContent=inc.filter(i=>i.fatalities===0).length;$("l3").textContent="with no deaths";
   $("h-year").innerHTML='Major accidents by year <small>(click a bar)</small>';$("h-dist").innerHTML='Casualties (killed + injured) by district <small>(click a bar)</small>'}
  const yr={},yc={};inc.forEach(i=>{const y=i.date.slice(0,4);yr[y]=(yr[y]||0)+i.fatalities;yc[y]=(yc[y]||0)+1});
  if(mode==="official"){const pv=tot.provisional||{};bars($("c-year"),[...Object.entries(tot.deaths).map(([y,v])=>({l:y,v,t:v.toLocaleString("en-IN"),cls:offYear&&offYear!==y?"gray":"red",pick:DD[y]?()=>{offYear=offYear===y?null:y;render()}:null})),...Object.entries(pv).map(([y,p])=>({l:y+"*",v:p.deaths,t:p.deaths+"*",cls:"gray"}))]);if(offYear)document.querySelectorAll("#c-year .bar").forEach(b=>{if(b.querySelector(".l").textContent===offYear)b.classList.add("sel")})}
  else bars($("c-year"),Object.keys(yc).sort().map(y=>({l:y,v:mode==="fatal"?yr[y]:yc[y],t:mode==="fatal"?yr[y]+" deaths":yc[y]+" accidents · "+yr[y]+" killed",pick:()=>showYear(y)})));
  const ty=Object.fromEntries(all.filter(i=>i.fatalities>0).map(i=>[i.date.slice(0,4),0]));all.forEach(i=>{ty[i.date.slice(0,4)]=(ty[i.date.slice(0,4)]||0)+i.fatalities});
  bars($("c-cov"),Object.entries(tot.deaths).map(([y,v])=>({l:y,v,t:(ty[y]||0)+" of "+v,cls:"gray"})));$("cov-note").innerHTML="Grey bar = statewide official deaths. "+esc(tot.source)+". <a href=\""+safe(tot.source_url)+"\" target=\"_blank\" rel=\"noopener\">Source</a>."+(tot.provisional&&tot.provisional["2025"]?" 2025 so far: "+tot.provisional["2025"].deaths+" deaths in "+esc(tot.provisional["2025"].period)+" (provisional, <a href=\""+safe(tot.provisional["2025"].url)+"\" target=\"_blank\" rel=\"noopener\">report</a>).":"");
  if(mode==="official"){const rec={};inc.forEach(i=>{const y=i.date.slice(0,4);if(DD[y]&&(!offYear||offYear===y))rec[i.district]=(rec[i.district]||0)+i.fatalities});const bs=tot.blackspots.count;
   bars($("c-dist"),Object.entries(deaths).sort((a,b)=>b[1]-a[1]).map(([d,v])=>({l:d,v,t:v+" ("+(rec[d]||0)+" in list)",pick:()=>showOfficial(d,v,rec[d]||0,bs[d])})));
   $("gap-note").innerHTML="Most road deaths in Uttarakhand happen one or two at a time on the plains and highways around Dehradun, Haridwar, Udham Singh Nagar and Haldwani: motorcycles, pedestrians, car and truck crashes. These are counted by the police but rarely reported one by one in the news, so our incident list (built from news reports) mostly captures the large hill crashes. Use the district figures here for planning ambulance cover, and the incident list for where mass-casualty crashes happen. District figures: "+esc(tot.district_source)+" <a href=\""+safe(tot.district_source_url)+"\" target=\"_blank\" rel=\"noopener\">Year Books</a>. Black spot counts: <a href=\""+safe(tot.blackspots.url)+"\" target=\"_blank\" rel=\"noopener\">Transport Department list</a>."}
  else 
  bars($("c-dist"),Object.entries(deaths).sort((a,b)=>b[1]-a[1]).map(([d,v])=>({l:d,v,t:v+(mode==="fatal"?" deaths":" people"),pick:()=>showDistrict(d)})));
  bars($("c-far"),inc.filter(i=>i._major).sort((a,b)=>b._major.d-a._major.d).map(i=>({l:i.place.split(",")[0],v:i._major.d,t:i._major.d.toFixed(0)+" km",cls:i._major.d>25?"red":"",pick:()=>showIncident(i)})));
  const ages=inc.flatMap(i=>i.ages||[]);
  bars($("c-age"),[["0-17",0,17],["18-34",18,34],["35-59",35,59],["60+",60,200]].map(([l,a,b])=>{const n=ages.filter(x=>x>=a&&x<=b).length;return{l,v:n,t:n+" people"}}));
  rows.innerHTML="";
  [...inc].sort((a,b)=>b.date.localeCompare(a.date)).forEach(i=>{const m=i._major;const tr=document.createElement("tr");
   tr.innerHTML=`<td>${esc(i.date)}</td><td>${esc(i.place)}, ${esc(i.district)}<br><small>${esc(i.summary)} Ages: ${i.ages?esc(i.ages.join(", ")):"not reported"}.</small></td><td>${i.fatalities} / ${i.injured??"?"}</td><td>${m?esc(m.h.name):"-"}</td><td>${i.road_km!=null?i.road_km+" km by road (~"+i.road_min+" min) · ":"road distance pending · "}${m?m.d.toFixed(1)+" km straight":"-"}</td><td>${i.sources.map((u,n)=>`<a href="${safe(u)}" rel="noopener" target="_blank">[${n+1}]</a>`).join(" ")}</td>`;
   tr.addEventListener("click",e=>{if(e.target.tagName!=="A"){window.scrollTo({top:0,behavior:"smooth"});showIncident(i)}});rows.appendChild(tr)});
  $("detail").innerHTML=DEF;
 }
 $("tab-fatal").addEventListener("click",()=>{mode="fatal";render();clearAll()});
 $("tab-major").addEventListener("click",()=>{mode="major";render();clearAll()});
 $("tab-off").addEventListener("click",()=>{mode="official";offYear=null;render();clearAll()});
 render();
});
