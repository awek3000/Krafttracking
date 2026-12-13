const KEY="krafttracker:sets";
let sets=[];
try{sets=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){ask("Speichern fehlgeschlagen. Ist der Speicher des Browsers voll?",{ok:"OK",cancel:false})}};
let plans=load("krafttracker:plans",[]);      // [{id,name,ex:[...]}]
plans.forEach(p=>{p.ex=(p.ex||[]).map(x=>typeof x==="string"?{name:x,sets:"",kg:"",unit:"lb",reps:"",note:""}:x)});
plans.forEach(p=>p.ex.forEach(x=>{if(x.sets===undefined)x.sets="";if(x.unit===undefined)x.unit="lb"}));
let todayPlan=load("krafttracker:today",{});  // {day,id}
let restSec=load("krafttracker:rest",90);     // 0 = aus
const $=id=>document.getElementById(id);
// Eigene Rückfrage im Fenster: confirm()/alert() sind in Vorschau und Einbettungen blockiert
let cres=null;
function ask(text,o={}){
  return new Promise(res=>{
    const c=$("cdlg");cres=res;c.returnValue="";
    $("ctext").textContent=text;$("cok").textContent=o.ok||"Löschen";
    $("ccancel").classList.toggle("hidden",o.cancel===false);
    typeof c.showModal==="function"?c.showModal():c.setAttribute("open","");
  });
}

const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(sets))}catch(e){ask("Speichern fehlgeschlagen. Ist der Speicher des Browsers voll?",{ok:"OK",cancel:false})}};
const day=t=>new Date(t).toLocaleDateString("sv"); // YYYY-MM-DD
const exercises=()=>[...new Set(sets.map(s=>s.ex))].sort((a,b)=>a.localeCompare(b,"de"));
const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

function setRow(s){
  return `<div class="set"><div><b>${esc(s.ex)}</b><br><small>${new Date(s.t).toLocaleString("de",{dateStyle:"short",timeStyle:"short"})}</small></div>
  <div><b>${s.kg} ${s.unit||"lb"} × ${s.reps}</b> <button class="ghost" data-del="${s.t}" aria-label="Satz löschen">Löschen</button></div></div>`;
}
function renderLog(){
  $("exlist").innerHTML=exercises().map(e=>`<option value="${esc(e)}">`).join("");
  const today=sets.filter(s=>day(s.t)===day(Date.now())).sort((a,b)=>b.t-a.t);
  $("today").innerHTML=today.length?today.map(setRow).join(""):'<div class="empty">Noch kein Satz heute. Tippe oben auf eine Übung, um loszulegen.</div>';
}
function renderHist(){
  const list=exercises(), sel=$("hex"), cur=sel.value;
  sel.innerHTML='<option value="__all__">Alle Übungen</option>'+list.map(e=>`<option>${esc(e)}</option>`).join("");
  sel.value=list.includes(cur)?cur:"__all__";
  if(sel.value==="__all__")return renderHistAll(list);
  $("hall").textContent="Alle Sätze";
  const rows=sets.filter(s=>s.ex===sel.value).sort((a,b)=>b.t-a.t);
  $("all").innerHTML=rows.length?rows.map(setRow).join(""):'<div class="empty">Noch keine Daten.</div>';
  const best={};
  const U=rows[0]?.unit||"lb",F=2.20462;
  const conv=s=>{const u=s.unit||"lb";const v=u===U?s.kg:U==="kg"?s.kg/F:s.kg*F;return Math.round(v*10)/10};
  rows.forEach(s=>{const d=day(s.t);best[d]=Math.max(best[d]||0,conv(s))});
  const pts=Object.entries(best).sort();
  if(pts.length<2){$("chart").innerHTML='<div class="empty">Ab zwei Trainingstagen erscheint hier eine Kurve.</div>';return}
  const W=360,H=180,p=28,v=pts.map(x=>x[1]),lo=Math.min(...v),hi=Math.max(...v),span=hi-lo||1;
  const X=i=>p+i*(W-2*p)/(pts.length-1), Y=k=>H-p-(k-lo)/span*(H-2*p);
  const path=pts.map((q,i)=>`${i?"L":"M"}${X(i)},${Y(q[1])}`).join("");
  $("chart").innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf des besten Gewichts">
   <path d="${path}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>
   ${pts.map((q,i)=>`<circle cx="${X(i)}" cy="${Y(q[1])}" r="4" fill="var(--acc)"/>`).join("")}
   <text x="${p}" y="14" font-size="12" fill="var(--mute)">${hi} ${U}</text>
   <text x="${p}" y="${H-6}" font-size="12" fill="var(--mute)">${lo} ${U}</text></svg>`;
}

// Übersicht: alle Übungen gleichzeitig (Diagramm + Tabelle)
function renderHistAll(names){
  $("hall").textContent="Übersicht nach Tag (neueste links)";
  if(!sets.length){
    $("chart").innerHTML=$("all").innerHTML='<div class="empty">Noch keine Daten.</div>';
    return;
  }
  const F=2.20462,toLb=s=>(s.unit||"lb")==="kg"?s.kg*F:s.kg;
  // bester Satz je Übung und Tag (verglichen in lb)
  const best={},daySet=new Set();
  sets.forEach(s=>{
    const d=day(s.t),k=s.ex+"|"+d;daySet.add(d);
    if(!best[k]||toLb(s)>toLb(best[k]))best[k]=s;
  });
  const days=[...daySet].sort();
  const fmtDay=d=>d.slice(8,10)+"."+d.slice(5,7)+"."+d.slice(2,4);
  const colorOf=i=>"c"+(i*5)%16; // Farben weit auseinander verteilt

  // Diagramm: eine Linie pro Übung, Werte in lb
  const vals=Object.values(best).map(toLb),lo=Math.round(Math.min(...vals)),hi=Math.round(Math.max(...vals)),span=hi-lo||1;
  const W=360,H=220,pl=34,pr=12,top=14,bot=34;
  const X=i=>days.length>1?pl+i*(W-pl-pr)/(days.length-1):(pl+W-pr)/2;
  const Y=v=>H-bot-(v-lo)/span*(H-top-bot);
  const lines=names.map((n,ni)=>{
    const pts=days.map((d,i)=>best[n+"|"+d]?[X(i),Y(toLb(best[n+"|"+d]))]:null).filter(Boolean);
    const c=colorOf(ni);
    return (pts.length>1?`<path class="ln ${c}" d="${pts.map((q,i)=>(i?"L":"M")+q[0].toFixed(1)+","+q[1].toFixed(1)).join("")}"/>`:"")+
      pts.map(q=>`<circle class="pt ${c}" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3"/>`).join("");
  }).join("");
  const mixed=sets.some(s=>s.unit==="kg");
  $("chart").innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bestes Gewicht pro Tag, alle Übungen">
    <text class="ax" x="2" y="${Y(hi)+4}">${hi}</text>
    <text class="ax" x="2" y="${Y(lo)+4}">${lo}</text>
    <text class="ax" x="${pl}" y="${H-8}">${fmtDay(days[0])}</text>
    <text class="ax end" x="${W-pr}" y="${H-8}">${fmtDay(days[days.length-1])}</text>
    ${lines}</svg>
    <div class="legend">${names.map((n,ni)=>`<span class="key"><i class="dot ${colorOf(ni)}"></i>${esc(n)}</span>`).join("")}</div>
    <div class="hint">Bestes Gewicht pro Tag in lb${mixed?" (kg-Sätze umgerechnet)":""}.</div>`;

  // Tabelle: Übungen × Tage, neueste Tage links
  const desc=[...days].reverse();
  const cell=(n,d)=>{const s=best[n+"|"+d];return s?`<td>${s.kg}${s.unit==="kg"?" kg":""}</td>`:'<td class="none">–</td>'};
  $("all").innerHTML=`<div class="tablewrap"><table class="tbl"><thead><tr><th>Übung</th>${desc.map(d=>`<th>${fmtDay(d)}</th>`).join("")}</tr></thead>
    <tbody>${names.map(n=>`<tr><th scope="row">${esc(n)}</th>${desc.map(d=>cell(n,d)).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="hint">Gewicht in lb, sofern nicht anders angegeben. Einzelne Sätze löschst du in der Ansicht der jeweiligen Übung.</div>`;
}

// ---------- Pläne ----------
const todayId=()=>todayPlan.day===day(Date.now())?todayPlan.id:"";
const goal=x=>{
  const a=x.sets!==""&&x.reps!==""?`${x.sets} × ${x.reps} Wdh.`:x.sets!==""?`${x.sets} Sätze`:x.reps!==""?`${x.reps} Wdh.`:"";
  return [a,x.kg!==""?(a?"à ":"")+x.kg+" "+(x.unit||"lb"):""].filter(Boolean).join(" ");
};
function renderPlanSel(){
  $("planSel").innerHTML='<option value="">Kein Plan</option>'+plans.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("");
  $("planSel").value=plans.some(p=>p.id===todayId())?todayId():"";
  const p=plans.find(p=>p.id===$("planSel").value);
  if(!p){$("planEx").innerHTML=`<div class="empty">${plans.length?"Wähle einen Plan für heute.":"Lege im Tab „Pläne“ deinen ersten Plan an."}</div>`;return}
  const n=ex=>sets.filter(s=>s.ex===ex&&day(s.t)===day(Date.now())).length;
  $("planEx").innerHTML=p.ex.length?p.ex.map((x,i)=>`<button class="pex${x.sets!==""&&n(x.name)>=x.sets?" done":""}" data-pick="${i}">
    <span><b>${esc(x.name)}</b>${goal(x)?`<br><small class="goal">Ziel: ${esc(goal(x))}</small>`:""}${x.note?`<small class="note">${esc(x.note)}</small>`:""}</span>
    <small>${x.sets!==""?(n(x.name)>=x.sets?"✓ ":"")+n(x.name)+" von "+x.sets+" Sätzen":n(x.name)+" Sätze"}</small></button>`).join(""):'<div class="empty">Dieser Plan hat noch keine Übungen.</div>';
}
function renderPlans(){
  $("planList").innerHTML=plans.map(p=>`<div class="card plan" data-id="${p.id}">
    <label>Name des Plans</label><input data-f="name" value="${esc(p.name)}">
    ${p.ex.map((x,i)=>`<div class="xrow" data-i="${i}">
      <label>Übung</label><input data-f="name" value="${esc(x.name)}" placeholder="z. B. Bankdrücken">
      <div class="row"><div><label>Sätze</label><input data-f="sets" type="number" inputmode="numeric" value="${x.sets}"></div>
      <div><label>Wdh.</label><input data-f="reps" type="number" inputmode="numeric" value="${x.reps}"></div></div>
      <div class="row"><div><label>Gewicht</label><input data-f="kg" type="number" inputmode="decimal" step="0.5" value="${x.kg}"></div>
      <div><label>Einheit</label><select data-f="unit"><option value="lb"${x.unit==="kg"?"":" selected"}>lb</option><option value="kg"${x.unit==="kg"?" selected":""}>kg</option></select></div></div>
      <label class="lnote">Info</label><textarea data-f="note" placeholder="z. B. Schulterblätter zusammen, 2 s absenken">${esc(x.note||"")}</textarea>
      <button class="ghost" data-delex="${p.id}" data-i="${i}">Übung entfernen</button></div>`).join("")}
    <div class="row"><button class="ghost" data-addex="${p.id}">+ Übung hinzufügen</button>
    <button class="ghost" data-delplan="${p.id}">Plan löschen</button></div></div>`).join("")||'<div class="empty">Noch kein Plan. Lege z. B. „Push“ mit Bankdrücken und Schulterdrücken an.</div>';
}
$("planList").addEventListener("change",e=>{
  const card=e.target.closest(".plan"),p=plans.find(p=>p.id===card?.dataset.id),f=e.target.dataset.f;if(!p||!f)return;
  const row=e.target.closest(".xrow");
  if(!row){p.name=e.target.value.trim()||"Plan"}
  else{
    const x=p.ex[+row.dataset.i],v=e.target.value;
    if(f==="kg")x.kg=v===""||isNaN(parseFloat(v))?"":parseFloat(v);
    else if(f==="unit")x.unit=v==="kg"?"kg":"lb";
    else if(f==="sets")x.sets=v===""||isNaN(parseInt(v,10))?"":parseInt(v,10);
    else if(f==="reps")x.reps=v===""||isNaN(parseInt(v,10))?"":parseInt(v,10);
    else x[f]=v.trim();
  }
  save("krafttracker:plans",plans);renderPlanSel();
});
$("newPlan").onclick=()=>{plans.push({id:String(Date.now()),name:"Neuer Plan",ex:[]});save("krafttracker:plans",plans);renderPlans();renderPlanSel()};
$("planSel").onchange=()=>{todayPlan={day:day(Date.now()),id:$("planSel").value};save("krafttracker:today",todayPlan);renderPlanSel()};
document.body.addEventListener("click",async e=>{
  const d=e.target.dataset;
  const pick=e.target.closest("[data-pick]");
  if(pick){
    const x=plans.find(p=>p.id===$("planSel").value)?.ex[+pick.dataset.pick];
    if(x&&x.name)openDlg(x);
  }
  const plan=plans.find(p=>p.id===(d.addex||d.delex||d.delplan));
  if(d.addex&&plan){plan.ex.push({name:"",sets:"",kg:"",unit:"lb",reps:"",note:""});save("krafttracker:plans",plans);renderPlans();renderPlanSel()}
  if(d.delex&&plan&&await ask("Diese Übung aus dem Plan entfernen?")){plan.ex.splice(+d.i,1);save("krafttracker:plans",plans);renderPlans();renderPlanSel()}
  if(d.delplan&&plan&&await ask("Diesen Plan löschen?")){plans=plans.filter(q=>q!==plan);save("krafttracker:plans",plans);renderPlans();renderPlanSel()}
});

// ---------- Pausentimer ----------
let endAt=0,tick=null,actx=null;
const fmt=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
function beep(){
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    [0,.25,.5].forEach(d=>{const o=actx.createOscillator(),g=actx.createGain();
      o.frequency.value=880;o.connect(g);g.connect(actx.destination);
      g.gain.setValueAtTime(.2,actx.currentTime+d);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+d+.18);
      o.start(actx.currentTime+d);o.stop(actx.currentTime+d+.2)});
  }catch(e){}
  if(navigator.vibrate)navigator.vibrate([200,100,200]);
}
function drawTimer(){
  const left=Math.max(0,Math.ceil((endAt-Date.now())/1000));
  $("tt").textContent=$("dtt").textContent=fmt(left);
  if(endAt&&left===0){clearInterval(tick);tick=null;endAt=0;setDone(true);beep()}
}
function startTimer(sec){
  if(!sec)return;
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume()}catch(e){}
  endAt=Date.now()+sec*1000;setDone(false);
  clearInterval(tick);tick=setInterval(drawTimer,250);drawTimer();
}
function stopTimer(){clearInterval(tick);tick=null;endAt=0;setDone(false);$("tt").textContent=$("dtt").textContent="0:00"}
const setDone=on=>{$("timer").classList.toggle("done",on);$("dtimer").classList.toggle("done",on)};
$("dstop").onclick=stopTimer;
$("dplus").onclick=()=>endAt?(endAt+=15000,drawTimer()):startTimer(15);
$("tstop").onclick=stopTimer;
$("adj").addEventListener("click",e=>{
  const a=e.target.dataset.add;
  if(a&&endAt){endAt+=a*1000;drawTimer()}
  else if(a&&!endAt&&a>0)startTimer(+a);
});
function renderPresets(){
  $("presets").innerHTML=[0,60,90,120,180].map(v=>`<button class="chip" data-rest="${v}" aria-pressed="${v===restSec}">${v?fmt(v):"Aus"}</button>`).join("");
}
$("presets").addEventListener("click",e=>{
  const v=e.target.dataset.rest;if(v==null)return;
  restSec=+v;save("krafttracker:rest",restSec);renderPresets();
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&endAt)drawTimer()});

function render(){renderLog();renderHist();renderPlanSel();renderPlans();renderPresets();if($("dlg").open)renderDlg()}

// ---------- Übungsfenster ----------
const dlg=$("dlg");
let dctx=null; // {x: Planübung oder null, name}
const lastSet=name=>sets.filter(s=>s.ex===name).sort((a,b)=>b.t-a.t)[0];
const defReps=()=>{const x=dctx.x,l=lastSet(dctx.name);return x&&x.reps!==""?x.reps:l?l.reps:""};
let unit="lb"; // Standard: lb
function setUnit(u){unit=u;document.querySelectorAll("#units .chip").forEach(c=>c.setAttribute("aria-pressed",c.dataset.unit===u))}
$("units").addEventListener("click",e=>{if(e.target.dataset.unit)setUnit(e.target.dataset.unit)});
function fillDefaults(){ // Wdh. und Gewicht aus dem Plan (lb), sonst letzter Satz samt Einheit
  const x=dctx.x,l=lastSet(dctx.name);
  $("reps").value=defReps();
  if(x&&x.kg!==""){$("kg").value=x.kg;setUnit(x.unit||"lb")}
  else if(l){$("kg").value=l.kg;setUnit(l.unit||"lb")}
  else{$("kg").value="";setUnit("lb")}
}
function openDlg(x){
  dctx={x:x||null,name:x?x.name:""};
  $("dadhoc").classList.toggle("hidden",!!x);
  $("dname").textContent=x?x.name:"Übung ohne Plan";
  $("ex").value="";fillDefaults();renderDlg();
  typeof dlg.showModal==="function"?dlg.showModal():dlg.setAttribute("open","");
}
function renderDlg(){
  const x=dctx.x,mine=sets.filter(s=>s.ex===dctx.name&&day(s.t)===day(Date.now())).sort((a,b)=>b.t-a.t);
  const prog=x&&x.sets!==""?`${mine.length>=x.sets?"✓ ":""}${mine.length} von ${x.sets} Sätzen`:`${mine.length} Sätze`;
  $("dinfo").innerHTML=x?`${goal(x)?`<div class="dgoal">Ziel: ${esc(goal(x))}</div>`:""}<div class="dnote">${esc(x.note||"")}</div><div class="dprog">${prog}</div>`:"";
  $("dsets").innerHTML=mine.length?mine.map(s=>`<div class="set"><small>${new Date(s.t).toLocaleTimeString("de",{timeStyle:"short"})}</small>
    <div><b>${s.reps} × ${s.kg} ${s.unit||"lb"}</b> <button class="ghost" data-del="${s.t}" aria-label="Satz löschen">Löschen</button></div></div>`).join(""):'<div class="empty">Noch kein Satz heute.</div>';
}
$("dclose").onclick=()=>dlg.close();
$("cok").onclick=()=>$("cdlg").close("ok");
$("ccancel").onclick=()=>$("cdlg").close("no");
$("cdlg").addEventListener("close",()=>{if(cres){cres($("cdlg").returnValue==="ok");cres=null}});
dlg.addEventListener("close",render);
$("adhoc").onclick=()=>openDlg(null);
$("ex").onchange=()=>{dctx.name=$("ex").value.trim();fillDefaults();renderDlg()};
$("save").onclick=()=>{
  const ex=dctx.x?dctx.name:$("ex").value.trim(),kg=parseFloat($("kg").value),reps=parseInt($("reps").value,10);
  if(!ex||isNaN(kg)||isNaN(reps)||reps<1){ask("Bitte Übung, Wiederholungen und Gewicht ausfüllen.",{ok:"OK",cancel:false});return}
  dctx.name=ex;
  sets.push({t:Date.now(),ex,kg,reps,unit});persist();
  $("reps").value=defReps(); // Standard: Wiederholungen aus dem Plan
  render();startTimer(restSec);
};
document.body.addEventListener("click",async e=>{
  const t=e.target.dataset.del;
  if(t&&await ask("Diesen Satz löschen?")){sets=sets.filter(s=>String(s.t)!==t);persist();render()}
});
// ---------- Import ----------
const num=v=>{const n=typeof v==="number"?v:parseFloat(v);return isFinite(n)?n:null};
const numOrEmpty=v=>v===""||v==null?"":(num(v)??"");
async function importFile(file){
  const bad=()=>ask("Diese Datei ist keine gültige Sicherung des Krafttrackers.",{ok:"OK",cancel:false});
  let data;
  try{
    const txt=file.text?await file.text():await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsText(file)});
    data=JSON.parse(txt.replace(/^\uFEFF/,""));
  }catch(e){return bad()}
  const inSets=Array.isArray(data)?data:Array.isArray(data?.sets)?data.sets:null;
  const inPlans=Array.isArray(data?.plans)?data.plans:[];
  if(!inSets&&!inPlans.length)return bad();
  // Sätze prüfen und Doppelte (gleiche Zeit + Übung) überspringen
  const have=new Set(sets.map(s=>s.t+"|"+s.ex)),newSets=[];let invalid=0;
  for(const s of inSets||[]){
    const t=num(s?.t),kg=num(s?.kg),reps=num(s?.reps),ex=typeof s?.ex==="string"?s.ex.trim():"";
    if(t===null||kg===null||reps===null||!ex){invalid++;continue}
    const k=t+"|"+ex;if(have.has(k))continue;have.add(k);newSets.push({t,ex,kg,reps,unit:s.unit==="kg"?"kg":"lb"});
  }
  const ids=new Set(plans.map(p=>p.id)),newPlans=[];
  inPlans.forEach((p,i)=>{
    if(!p||typeof p.name!=="string"||!Array.isArray(p.ex)){invalid++;return}
    const id=String(p.id??(Date.now()+i));if(ids.has(id))return;ids.add(id);
    newPlans.push({id,name:p.name.trim()||"Plan",ex:p.ex.map(x=>typeof x==="string"
      ?{name:x,sets:"",kg:"",unit:"lb",reps:"",note:""}
      :{name:String(x?.name??""),sets:numOrEmpty(x?.sets),kg:numOrEmpty(x?.kg),unit:x?.unit==="kg"?"kg":"lb",reps:numOrEmpty(x?.reps),note:String(x?.note??"")})});
  });
  if(!newSets.length&&!newPlans.length)return ask("Alles aus dieser Datei ist schon in der App vorhanden. Es wurde nichts importiert.",{ok:"OK",cancel:false});
  const pl=(n,one,many)=>n+" "+(n===1?one:many);
  const msg=`${pl(newSets.length,"neuen Satz","neue Sätze")} und ${pl(newPlans.length,"neuen Plan","neue Pläne")} importieren? Vorhandene Daten bleiben unverändert, Doppelte werden übersprungen.`+(invalid?` ${pl(invalid,"ungültiger Eintrag wird","ungültige Einträge werden")} ignoriert.`:"");
  if(!await ask(msg,{ok:"Importieren"}))return;
  sets=sets.concat(newSets);persist();
  plans=plans.concat(newPlans);save("krafttracker:plans",plans);
  render();renderStore();
  ask("Import abgeschlossen.",{ok:"OK",cancel:false});
}
$("imp").onchange=()=>{const f=$("imp").files[0];if(f)importFile(f).catch(()=>ask("Der Import ist fehlgeschlagen.",{ok:"OK",cancel:false})).finally(()=>{$("imp").value=""})};

// ---------- Speichercheck ----------
async function renderStore(){
  let writable=true;
  try{localStorage.setItem("krafttracker:probe","1");localStorage.removeItem("krafttracker:probe")}catch(e){writable=false}
  let persisted=null,why="";
  if(!navigator.storage?.persisted)why="Abfrage wird hier nicht unterstützt (iOS 17 oder neuer nötig)";
  else try{persisted=await navigator.storage.persisted()}catch(e){why="Abfrage fehlgeschlagen"}
  const standalone=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
  const kb=Math.max(1,Math.round((JSON.stringify(sets).length+JSON.stringify(plans).length)/1024));
  const last=load("krafttracker:lastExport",0),age=last?Math.floor((Date.now()-last)/864e5):null;
  const row=(a,b)=>`<div class="set"><span>${a}</span><b>${b}</b></div>`;
  $("store").innerHTML=
    row("Gespeichert",`${sets.length} ${sets.length===1?"Satz":"Sätze"}, ${plans.length} ${plans.length===1?"Plan":"Pläne"} (ca. ${kb} KB)`)+
    row("Schreibtest",writable?"in Ordnung":"Fehler: Speichern nicht möglich")+
    row("Dauerhafter Speicher",persisted===true?"bestätigt":persisted===false?"nicht bestätigt":why||"vom Browser nicht angegeben")+
    row("Gestartet als",standalone?"Home-Bildschirm-App":"Browser-Tab (nicht installiert)")+
    row("Technik",`HTTPS: ${window.isSecureContext?"ja":"nein"} · storage: ${navigator.storage?"da":"fehlt"} · persisted: ${typeof navigator.storage?.persisted} · persist: ${typeof navigator.storage?.persist}`)+
    row("Letzte Sicherung",age===null?"noch nie – bitte jetzt sichern":age===0?"heute":`vor ${age} Tag${age===1?"":"en"}${age>30?" – Zeit für eine neue":""}`);
  $("persistBtn").classList.toggle("hidden",persisted!==false);
}
$("persistBtn").onclick=async()=>{
  let ok=false;try{ok=await navigator.storage.persist()}catch(e){}
  await renderStore();
  if(!ok)ask("Der Browser hat dauerhaften Speicher nicht bestätigt. Sichere deine Daten deshalb regelmäßig mit dem Export.",{ok:"OK",cancel:false});
};

$("hex").onchange=renderHist;
$("export").onclick=()=>{
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),sets,plans},null,1)],{type:"application/json"}));
  a.download="krafttracker-"+day(Date.now())+".json";a.click();
  save("krafttracker:lastExport",Date.now());renderStore();
};
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{
  document.querySelectorAll("nav button").forEach(x=>x.setAttribute("aria-selected",x===b));
  $("log").classList.toggle("hidden",b.dataset.tab!=="log");
  $("plans").classList.toggle("hidden",b.dataset.tab!=="plans");
  $("hist").classList.toggle("hidden",b.dataset.tab!=="hist");
  renderHist();renderStore();
});
render();renderStore();
try{navigator.storage?.persist?.().then(renderStore).catch(()=>{})}catch(e){}
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
