const STAGES = ["Intake","Analysis","Review","Close"];
const STATUS_LABEL = {on:"On track", risk:"At risk", block:"Blocked", done:"Done"};
const STATUS_CLASS = {on:"s-on", risk:"s-risk", block:"s-block", done:"s-done"};
const $ = s => document.querySelector(s);
const initials = n => n.split(" ").map(w=>w[0]).slice(0,2).join("");

let TEAMS=[], PEOPLE=[], ITEMS=[], PMAP={};
let view = {type:"board", filter:"all", statusFilter:"all", personId:null};
let currentItem = null;
let ME = null;

const api = (path, opts) => fetch(path, {credentials:'same-origin', ...opts}).then(async r=>{
  if(!r.ok) throw Object.assign(new Error('api error'), {status:r.status, body:await r.json().catch(()=>({}))});
  return r.json();
});
const person = id => PMAP[id];

async function boot(){
  [TEAMS, PEOPLE, ITEMS] = await Promise.all([api('/api/teams'), api('/api/people'), api('/api/items')]);
  PMAP = Object.fromEntries(PEOPLE.map(p=>[p.id,p]));
  try{ ME = await api('/api/me'); }catch(e){ ME = null; }
  renderWhoami();
  connectLive();
  if(!ME){ showLogin(); return; }
  renderSide(); renderMain();
}

let editing = false;

function connectLive(){
  const es = new EventSource('/api/events');
  es.addEventListener('item-changed', async ()=>{
    ITEMS = await api('/api/items');
    renderSide();
    if(editing) return; // don't clobber an in-progress edit
    renderMain();
    if(currentItem && $("#drawer").classList.contains("show")){
      const fresh = ITEMS.find(i=>i.id===currentItem.id);
      if(fresh) openItem(fresh.id);
    }
  });
}

function renderWhoami(){
  const el = $("#whoami");
  if(!ME){ el.style.display="none"; return; }
  el.style.display="flex";
  el.innerHTML = `<span class="avatar" style="width:18px;height:18px;font-size:9px;background:${ME.color}">${initials(ME.name)}</span>${ME.name.split(" ")[0]} <a href="#" onclick="logout();return false" style="color:inherit;margin-left:6px;text-decoration:underline">Log out</a>`;
}

function showLogin(){
  $("#loginscrim").classList.add("show");
  $("#loginbox").classList.add("show");
  $("#loginbox").innerHTML = `<h2>Who are you?</h2>
    <div class="sub">Pick yourself to see the board and edit your own pipeline. (Prototype login — no password.)</div>
    ${PEOPLE.map(p=>`<div class="who" onclick="login('${p.id}')">
      <span class="avatar" style="background:${p.color}">${initials(p.name)}</span>
      <span><b>${p.name}</b><br><span style="color:var(--muted);font-size:11.5px">${p.role}</span></span></div>`).join("")}`;
}

async function login(personId){
  ME = await api('/api/login', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({personId})});
  $("#loginscrim").classList.remove("show");
  $("#loginbox").classList.remove("show");
  renderWhoami(); renderSide(); renderMain();
}

async function logout(){
  await api('/api/logout', {method:'POST'});
  ME = null; renderWhoami(); showLogin();
}

function renderSide(){
  let h=`<div class="navitem ${view.type==='board'?'active':''}" onclick="go('board')"><span class="ic">▦</span>Team Board</div>`;
  TEAMS.forEach(t=>{
    h+=`<div class="grouphead">${t.name}</div>`;
    PEOPLE.filter(p=>p.team===t.id).forEach(p=>{
      const cnt=ITEMS.filter(i=>i.owner===p.id).length;
      const act=view.type==='person'&&view.personId===p.id?'active':'';
      h+=`<div class="person ${act}" onclick="go('person','${p.id}')">
        <span class="avatar" style="background:${p.color}">${initials(p.name)}</span>
        <span><span class="nm">${p.name}</span><br><span class="rl">${p.role}</span></span>
        <span class="dotcount">${cnt}</span></div>`;
    });
  });
  $("#side").innerHTML=h;
}

function cardHTML(it){
  const p=person(it.owner), idx=STAGES.indexOf(it.stage);
  const bars=STAGES.map((s,i)=>`<i class="${i<=idx?'on':''}"></i>`).join("");
  return `<div class="card" onclick="openItem(${it.id})">
    <div class="ttl">${it.title}</div>
    <div class="deal">📍 ${it.deal}</div>
    <div class="meta">
      <span class="pill ${STATUS_CLASS[it.status]}">${STATUS_LABEL[it.status]}</span>
      <span class="who"><span class="avatar" style="background:${p.color}">${initials(p.name)}</span>${p.name.split(" ")[0]}</span>
    </div>
    <div class="stagebar" title="${it.stage}">${bars}</div>
  </div>`;
}

function renderMain(){ view.type==='board' ? renderBoard() : renderPerson(); }

function renderBoard(){
  let items=ITEMS.slice();
  if(view.filter!=='all') items=items.filter(i=>person(i.owner).team===view.filter);
  if(view.statusFilter!=='all') items=items.filter(i=>i.status===view.statusFilter);
  const on=ITEMS.filter(i=>i.status==='on').length, risk=ITEMS.filter(i=>i.status==='risk').length, block=ITEMS.filter(i=>i.status==='block').length;
  let h=`<div class="pagehead"><h1>Team Board</h1><span class="sub">Everyone's work, in one shared view</span></div>
  <div class="concept">One AI model powers every person's pipeline — <b>separate areas, one brain</b>. Anyone in the office can see where each piece of work stands, what's blocking it, and what's next. ClarityHub sits alongside Salesforce, not on top of the deal record.</div>
  <div class="stats">
    <div class="stat g"><div class="n">${on}</div><div class="l">On track</div></div>
    <div class="stat a"><div class="n">${risk}</div><div class="l">At risk</div></div>
    <div class="stat r"><div class="n">${block}</div><div class="l">Blocked</div></div>
    <div class="stat"><div class="n">${ITEMS.length}</div><div class="l">Total items</div></div>
  </div>
  <div class="askbar">
    <h3>✦ Ask ClarityHub</h3>
    <div class="sub" style="color:var(--muted);font-size:12.5px">One model reads across every pipeline. Ask anything about where work stands.</div>
    <div class="row">
      <input id="askq" placeholder="e.g. What's blocking the Riverside disposition? Who is waiting on whom?" onkeydown="if(event.key==='Enter')askGlobal()">
      <button class="btn" id="askbtn" onclick="askGlobal()">Ask</button>
    </div>
    <div class="answer" id="askans"></div>
  </div>
  <div class="filters" style="margin-top:18px">
    <span class="chip ${view.filter==='all'?'active':''}" onclick="setFilter('all')">All teams</span>
    ${TEAMS.map(t=>`<span class="chip ${view.filter===t.id?'active':''}" onclick="setFilter('${t.id}')">${t.name}</span>`).join("")}
  </div>
  <div class="filters">
    ${[["all","All status"],["on","On track"],["risk","At risk"],["block","Blocked"]].map(([k,l])=>`<span class="chip ${view.statusFilter===k?'active':''}" onclick="setStatus('${k}')">${l}</span>`).join("")}
  </div>
  <div class="grid">${items.map(cardHTML).join("")||'<p style="color:var(--muted)">No items match.</p>'}</div>`;
  $("#main").innerHTML=h;
}

function renderPerson(){
  const p=person(view.personId);
  const items=ITEMS.filter(i=>i.owner===p.id);
  const mine = ME && ME.id===p.id;
  let h=`<div class="pagehead">
     <span class="avatar" style="width:42px;height:42px;font-size:15px;background:${p.color}">${initials(p.name)}</span>
     <div><h1 style="margin-bottom:0">${p.name}</h1></div>
     <span class="sub">${p.role} · ${TEAMS.find(t=>t.id===p.team).name}</span>
     ${mine ? `<button class="btn" style="margin-left:auto" onclick="createItem()">+ New item</button>` : ''}</div>
   <div class="concept">${p.name.split(" ")[0]}'s personal pipeline — their own "area" inside ClarityHub. The same AI model gives feedback here as everywhere else, so the whole office reads status the same way.</div>
   <div class="board">`;
  STAGES.forEach(st=>{
    const col=items.filter(i=>i.stage===st);
    h+=`<div class="col"><div class="colhead">${st}<span class="c">${col.length}</span></div>
      ${col.map(cardHTML).join("")||'<div style="color:var(--muted);font-size:12px;padding:6px">—</div>'}</div>`;
  });
  h+=`</div>`;
  $("#main").innerHTML=h;
}

function go(type,pid){ view.type=type; if(pid)view.personId=pid; renderSide(); renderMain(); window.scrollTo(0,0); }
function setFilter(f){ view.filter=f; renderBoard(); }
function setStatus(s){ view.statusFilter=s; renderBoard(); }

function openItem(id){
  const it=ITEMS.find(i=>i.id===id); currentItem=it;
  const p=person(it.owner);
  const mine = ME && ME.id===it.owner;
  $("#dhead").innerHTML=`<div class="deal">${it.deal}</div><h2>${it.title}</h2>
    <span class="pill ${STATUS_CLASS[it.status]}">${STATUS_LABEL[it.status]}</span>`;
  $("#dbody").innerHTML=`
    <div class="kv"><div class="k">Owner</div><div class="v"><span class="avatar" style="width:20px;height:20px;font-size:9px;background:${p.color};display:inline-flex;vertical-align:middle;margin-right:6px">${initials(p.name)}</span>${p.name} · ${p.role}</div></div>
    <div class="kv"><div class="k">Stage</div><div class="v">${it.stage} (${STAGES.join(" → ")})</div></div>
    <div class="kv"><div class="k">Last update</div><div class="v">${it.updated}</div></div>
    <div id="viewfields">
    <div class="kv"><div class="k">Blocker</div><div class="v">${it.blocker||'<span style="color:var(--green)">None</span>'}</div></div>
    <div class="kv"><div class="k">Next step</div><div class="v">${it.next}</div></div>
    <div class="kv"><div class="k">Context</div><div class="v">${it.note}</div></div>
    </div>
    ${mine ? `<div style="margin-top:12px"><button class="btn ghost" onclick="editItem()">✎ Edit (this is your item)</button></div>` : ''}
    <div id="sfbox"></div>
    <div class="aibox">
      <div class="aihead"><span>✦</span> ClarityHub AI — clarity read</div>
      <div class="aibody" id="aibody">
        <button class="btn" id="fbbtn" onclick="getFeedback()">✦ Generate AI feedback</button>
        <div class="note">Generated by one shared model. Every pipeline is read by the same AI, so feedback stays consistent firm-wide.</div>
      </div>
    </div>`;
  $("#scrim").classList.add("show"); $("#drawer").classList.add("show");
  loadSalesforce(it.id);
}

async function loadSalesforce(itemId){
  const sf = await api(`/api/items/${itemId}/salesforce`);
  if(!sf){ $("#sfbox").innerHTML=''; return; }
  $("#sfbox").innerHTML = `<div class="aibox" style="margin-top:14px">
    <div class="aihead" style="background:linear-gradient(90deg,#3a6ea5,#5a8ec0)"><span>☁</span> Salesforce deal context (read-only)</div>
    <div class="aibody">
      <div class="kv"><div class="k">Account</div><div class="v">${sf.accountName}</div></div>
      <div class="kv"><div class="k">Stage</div><div class="v">${sf.stageName}</div></div>
      <div class="kv"><div class="k">Amount</div><div class="v">$${sf.amount.toLocaleString()}</div></div>
      <div class="kv"><div class="k">Close date</div><div class="v">${sf.closeDate}</div></div>
      <div class="note">Pulled from Salesforce for context only — ClarityHub never writes back to the deal record.</div>
    </div>
  </div>`;
}

function editItem(){
  editing = true;
  const it=currentItem;
  $("#viewfields").innerHTML=`
    <div class="editfield"><label>Stage</label><select id="ef-stage">${STAGES.map(s=>`<option ${s===it.stage?'selected':''}>${s}</option>`).join("")}</select></div>
    <div class="editfield"><label>Status</label><select id="ef-status">${Object.entries(STATUS_LABEL).map(([k,l])=>`<option value="${k}" ${k===it.status?'selected':''}>${l}</option>`).join("")}</select></div>
    <div class="editfield"><label>Blocker</label><input id="ef-blocker" value="${(it.blocker||'').replace(/"/g,'&quot;')}"></div>
    <div class="editfield"><label>Next step</label><input id="ef-next" value="${(it.next||'').replace(/"/g,'&quot;')}"></div>
    <div class="editfield"><label>Context</label><textarea id="ef-note">${it.note||''}</textarea></div>
    <button class="btn" onclick="saveItem()">Save</button>
    <button class="btn ghost" onclick="editing=false;openItem(${it.id})">Cancel</button>`;
}

async function saveItem(){
  const it=currentItem;
  const body={
    stage:$("#ef-stage").value, status:$("#ef-status").value,
    blocker:$("#ef-blocker").value, next:$("#ef-next").value, note:$("#ef-note").value,
    updated:'just now',
  };
  try{
    const updated=await api(`/api/items/${it.id}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const idx=ITEMS.findIndex(i=>i.id===it.id); ITEMS[idx]=updated;
    editing=false;
    renderMain(); openItem(it.id);
  }catch(e){ alert(e.body && e.body.error || 'Could not save — is this your item?'); }
}

async function createItem(){
  const title=prompt("New item title:"); if(!title) return;
  const deal=prompt("Deal / matter name (optional):")||'';
  const body={title, deal, stage:'Intake', status:'on', updated:'just now', blocker:'', next:'', note:''};
  const created=await api('/api/items',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  ITEMS.push(created);
  renderSide(); renderMain();
}
function closeDrawer(){ editing=false; $("#scrim").classList.remove("show"); $("#drawer").classList.remove("show"); }

async function getFeedback(){
  const it=currentItem;
  $("#aibody").innerHTML=`<div class="thinking"><span class="spin"></span>ClarityHub is reading this work item…</div>`;
  let fb;
  try{ fb=await api(`/api/items/${it.id}/feedback`,{method:'POST'}); }
  catch(e){ fb={status:'',blocker:it.blocker||'None',next:it.next,waiting:'—',live:false}; }
  const row=(k,v)=>v?`<div class="feedrow"><div class="fk">${k}</div><div class="fv">${v}</div></div>`:"";
  $("#aibody").innerHTML=
    row("Status",fb.status)+row("Blocker",fb.blocker)+row("Next step",fb.next)+row("Waiting on",fb.waiting)+
    `<div style="margin-top:12px"><button class="btn ghost" onclick="getFeedback()">↻ Re-run</button></div>
     <div class="note">${fb.live?'Generated live by ClarityHub&rsquo;s shared model (Claude).':'Rule-based read — set ANTHROPIC_API_KEY in .env for live AI.'}</div>`;
}

async function askGlobal(){
  const q=$("#askq").value.trim(); if(!q) return;
  const ans=$("#askans"), btn=$("#askbtn");
  btn.disabled=true; ans.classList.add("show");
  ans.innerHTML=`<div class="thinking"><span class="spin"></span>ClarityHub is reading across every pipeline…</div>`;
  try{
    const r=await api('/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q})});
    ans.textContent=r.answer||"No response.";
  }catch(e){ ans.textContent="Error reaching the AI service."; }
  btn.disabled=false;
}

boot();
