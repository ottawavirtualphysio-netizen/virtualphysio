/* clinical: patients, profiles, charting, forms */
UI.pq='';UI.pf='all';UI.ptab='overview';UI.ctab='unsigned';

var age=dob=>{if(!dob)return'';const d=new Date(dob+'T12:00'),n=new Date();let a=n.getFullYear()-d.getFullYear();if(n<new Date(n.getFullYear(),d.getMonth(),d.getDate()))a--;return a};
var nextVisit=pid=>D.appts.filter(a=>a.pid===pid&&a.status==='booked'&&(a.date>TODAY||(a.date===TODAY&&String(a.start)>=nowHM()))).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0];
var lastVisit=pid=>D.appts.filter(a=>a.pid===pid&&(a.status==='arrived')&&a.date<=TODAY).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start))[0];

VIEW.patients=()=>{
  const q=UI.pq.toLowerCase();
  let list=D.patients.filter(p=>(pname(p)+' '+p.first+' '+p.email+' '+p.phone).toLowerCase().includes(q));
  if(UI.pf==='owing')list=list.filter(p=>ptBalance(p.id)>0);
  if(UI.pf==='plan')list=list.filter(p=>p.plan);
  if(UI.pf==='lapsed')list=list.filter(p=>!nextVisit(p.id)&&lastVisit(p.id));
  if(UI.pf==='new')list=list.filter(p=>p.created>=addDays(TODAY,-30));
  list.sort((a,b)=>a.last.localeCompare(b.last));
  const f=(k,l)=>`<button class="chip ${UI.pf===k?'on':''}" data-act="pf" data-v="${k}">${l}</button>`;
  return`<div class="bar" style="margin-top:0"><div class="grow"><h1>Patients</h1><p class="sub">${D.patients.length} patients</p></div><button class="btn p" data-act="editPatient" data-p="">Add patient</button></div>
  <div class="bar"><input id="pq" data-live="pq" placeholder="Search by name, email or phone" value="${esc(UI.pq)}" style="max-width:380px">
   <div class="chips">${f('all','All')}${f('owing','Owing a balance')}${f('plan','On a treatment plan')}${f('lapsed','No visit booked')}${f('new','New this month')}</div></div>
  <table class="stack"><thead><tr><th>Name</th><th>Phone</th><th>Next visit</th><th>Last visit</th><th>Insurance</th><th class="n">Balance</th></tr></thead><tbody>
  ${list.map(p=>{const nx=nextVisit(p.id),lv=lastVisit(p.id),b=ptBalance(p.id),po=D.policies.find(x=>x.pid===p.id);
   return`<tr class="click" data-act="patient" data-p="${p.id}"><td>${av(pname(p),'#1e4fae')}<b>${esc(pname(p))}</b>${p.alert?' <span class="tag t-bad">Alert</span>':''}</td><td>${esc(p.phone)}</td><td>${nx?fmtD(nx.date)+' '+fmtT(nx.start):'<span class="sub">None</span>'}</td><td>${lv?fmtD(lv.date):'—'}</td><td>${po?esc(po.insurer):'—'}</td><td class="n" style="${b>0?'color:var(--coral);font-weight:700':''}">${money(b)}</td></tr>`}).join('')||'<tr><td colspan="6" class="empty">No patients match.</td></tr>'}</tbody></table>`;
};
ACT.pf=el=>{UI.pf=el.dataset.v;render()};
ACT.patient=el=>openPatient(el.dataset.p,el.dataset.tab);
function openPatient(pid,tab){UI.pid=pid;UI.ptab=tab||'overview';if(drawerOpen())ACT.closeDrawer();audit('Viewed patient profile',pid);save();if(location.hash!=='#patient')location.hash='patient';else render();window.scrollTo(0,0)}

VIEW.patient=()=>{
  const p=PT(UI.pid);if(!p){location.hash='patients';return''}
  const tabs=[['overview','Overview'],['appts','Appointments'],can('chart')?['charts','Chart']:null,['billing','Billing'],['insurance','Insurance'],['forms','Forms'],can('chart')?['reports','Reports']:null,['messages','Messages'],['files','Files'+((n=>n?' ('+n+' new)':'')(UPS(p.id).filter(u=>!u.seen).length))]].filter(Boolean);
  const bal=ptBalance(p.id),nx=nextVisit(p.id);
  return`${UI.hist.length?`<button class="btn s" data-act="navBack">‹ ${esc(backLabel())}</button> `:''}<button class="btn s" data-act="go" data-r="patients">${UI.hist.length?'All patients':'‹ Patients'}</button>
  <div class="bar" style="margin-top:14px;align-items:flex-start">${av(pname(p),'#1f47c8')}<div class="grow"><h1>${esc(pname(p))}</h1>
   <p class="sub">${p.dob?age(p.dob)+' yrs · DOB '+fmtD(p.dob,{year:'numeric',month:'short',day:'numeric'})+' · ':''}${esc(p.phone)} · ${esc(p.email)}</p>
   <div class="chips" style="margin-top:6px">${p.alert?`<span class="tag t-bad">Alert: ${esc(p.alert)}</span>`:''}${p.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}${bal>0?`<span class="tag t-bad">Owes ${money(bal)}</span>`:''}${nx?`<span class="tag t-blue">Next: ${fmtD(nx.date)} ${fmtT(nx.start)}</span>`:'<span class="tag t-warn">No visit booked</span>'}</div></div>
   <div class="bar" style="margin:0"><button class="btn p" data-act="book" data-p="${p.id}" data-s="${(nx||{}).stid||D.staff[0].id}" data-d="${TODAY}" data-t="">Book</button><button class="btn" data-act="sale" data-p="${p.id}">New sale</button><button class="btn" data-act="msgPatient" data-p="${p.id}">Message</button><button class="btn" data-act="editPatient" data-p="${p.id}">Edit</button></div></div>
  <div class="tabs">${tabs.map(([k,l])=>`<button class="${UI.ptab===k?'on':''}" data-act="ptab" data-v="${k}">${l}</button>`).join('')}</div>
  ${(PTAB[UI.ptab]||PTAB.overview)(p)}`;
};
ACT.ptab=el=>{UI.ptab=el.dataset.v;render()};
var PTAB={};
PTAB.overview=p=>{
  const pains=D.charts.filter(c=>c.pid===p.id&&c.f.pain!==undefined&&c.f.pain!=='').map(c=>({d:(AP(c.aid)||{date:c.signedAt||TODAY}).date,v:+c.f.pain})).sort((a,b)=>a.d.localeCompare(b.d)).slice(-12);
  const pk=D.ppk.filter(x=>x.pid===p.id);
  const done=p.plan?D.appts.filter(a=>a.pid===p.id&&a.status==='arrived'&&a.date>=p.plan.start).length:0;
  const up=D.appts.filter(a=>a.pid===p.id&&a.status==='booked'&&a.date>=TODAY).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  return`<div class="grid g3">
   <div class="card"><h3>Contact</h3><p style="margin:0">${esc(p.phone)}<br>${esc(p.email)}<br>${esc(p.address)}</p>
    <h3>Emergency contact</h3><p style="margin:0">${esc(p.emerg)||'<span class="sub">Not added</span>'}</p>
    <h3>Reminders</h3><p style="margin:0">${p.remind.email?'Email':''}${p.remind.email&&p.remind.sms?' and ':''}${p.remind.sms?'Text':''}${!p.remind.email&&!p.remind.sms?'Off':''}</p>
    <h3>Card on file</h3><p style="margin:0">${esc(p.card)||'<span class="sub">None</span>'}</p>${p.family?`<h3>Family</h3><p style="margin:0">${esc(p.family)}</p>`:''}</div>
   <div class="card"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">Treatment plan</h3><button class="btn s" data-act="editPlan" data-p="${p.id}">${p.plan?'Edit':'Add plan'}</button></div>
    ${p.plan?`<p style="margin:8px 0 4px"><b>${esc(p.plan.dx)}</b><br>${esc(p.plan.freq)} · started ${fmtD(p.plan.start)}<br>Goal: ${esc(p.plan.goals)}</p>
     <div class="barrow" style="grid-template-columns:minmax(0,1fr) 70px"><div class="tr"><i style="width:${Math.min(100,done/p.plan.visits*100)}%"></i></div><div class="v">${done} / ${p.plan.visits}</div></div><p class="hint">Visits completed in this plan</p>`:'<p class="sub">No plan yet.</p>'}
    <h3>Pain over time (0–10)</h3>${pains.length>1?`<div class="spark" title="Pain scores from chart notes">${pains.map(x=>`<i style="height:${Math.max(4,x.v*10)}%" title="${fmtD(x.d)}: ${x.v}/10"></i>`).join('')}</div><p class="hint">${pains[0].v} → ${pains[pains.length-1].v} over ${pains.length} visits</p>`:'<p class="sub">Shows once two charted pain scores exist.</p>'}</div>
   <div class="card"><h3>Upcoming</h3>${up.slice(0,4).map(a=>`<p style="margin:4px 0"><button class="link" data-act="appt" data-a="${a.id}">${fmtD(a.date)} ${fmtT(a.start)}</button><br><span class="sub">${esc(SV(a.sid).name)} · ${esc(stName(a.stid))}</span></p>`).join('')||'<p class="sub">Nothing booked.</p>'}
    <h3>Packages and memberships</h3>${pk.map(x=>`<p style="margin:4px 0"><button class="link" data-act="ppkOpen" data-k="${x.id}">${esc(PKG(x.kid).name)}</button><br><span class="sub">${esc(ppkLabel(x))} · expires ${fmtD(x.exp)}</span></p>`).join('')||'<p class="sub">None.</p>'}
    <h3>Balance</h3><p style="margin:0;font-size:20px;font-weight:700;${ptBalance(p.id)>0?'color:var(--coral)':''}">${money(ptBalance(p.id))}</p></div>
  </div>`;
};
PTAB.appts=p=>{const list=D.appts.filter(a=>a.pid===p.id).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start));
  return`<table class="stack"><thead><tr><th>Date</th><th>Service</th><th>Practitioner</th><th>Status</th><th>Chart</th></tr></thead><tbody>${list.map(a=>{const c=chartOf(a.id);return`<tr class="click" data-act="appt" data-a="${a.id}"><td>${fmtD(a.date,{year:'numeric',month:'short',day:'numeric'})} ${fmtT(a.start)}</td><td>${esc(SV(a.sid).name)}${a.mode==='virtual'?' · video':''}</td><td>${esc(stName(a.stid))}</td><td>${stageTag(a)}</td><td>${c?(c.signed?'<span class="tag t-ok">Signed</span>':'<span class="tag t-warn">Draft</span>'):'—'}</td></tr>`}).join('')||'<tr><td colspan="5" class="empty">No appointments.</td></tr>'}</tbody></table>`};
PTAB.charts=p=>{const w=unCharted().filter(a=>a.pid===p.id).length,n=D.charts.filter(c=>c.pid===p.id).length;
  return`<div class="bar"><span class="grow sub">${n} chart entr${n===1?'y':'ies'}${w?` · <b style="color:var(--coral)">${w} visit${w>1?'s':''} waiting for a note</b>`:''}</span><select id="newTpl" style="width:auto">${D.templates.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select><button class="btn" data-act="chartNew" data-p="${p.id}">New chart entry</button></div>
  ${ptChartsHTML(p.id)}`};
// every chart for one patient: visits still waiting for a note, drafts to finish, then signed notes (newest first)
const chDate=c=>(AP(c.aid)||{}).date||c.signedAt||'';
function ptChartsHTML(pid){const waiting=unCharted().filter(a=>a.pid===pid),cs=D.charts.filter(c=>c.pid===pid).sort((x,y)=>chDate(y).localeCompare(chDate(x)));
  const drafts=cs.filter(c=>!c.signed),signed=cs.filter(c=>c.signed),dt=d=>d?fmtD(d,{year:'numeric',month:'short',day:'numeric'}):'No date';
  const one=c=>{const a=AP(c.aid),t=TPL(c.tpl),first=t.fields.find(f=>f.t==='text');
    return`<div class="item click" tabindex="0" data-act="chartOpen" data-c="${c.id}"><div class="m"><b>${dt(chDate(c))}${a?' '+fmtT(a.start):''} · ${esc(a?SV(a.sid).name:t.name)}</b> ${c.signed?'<span class="tag t-ok">Signed</span>':'<span class="tag t-warn">Draft</span>'}${c.add.length?' <span class="tag">Addendum</span>':''}<small>${esc(stName(c.by))}${first&&c.f[first.k]?' · '+esc(String(c.f[first.k]).slice(0,110)):''}</small></div><button class="btn s ${c.signed?'':'p'}" data-act="chartOpen" data-c="${c.id}">${c.signed?'View':'Finish and sign'}</button></div>`};
  const h=(t,n)=>`<h3 style="margin:16px 0 8px">${t} <span class="sub" style="font-weight:500">(${n})</span></h3>`;
  return(waiting.length?h('Waiting for a note',waiting.length)+`<div class="list">${waiting.map(a=>`<div class="item click" tabindex="0" data-act="chart" data-a="${a.id}"><div class="m"><b>${dt(a.date)} ${fmtT(a.start)} · ${esc(SV(a.sid).name)}</b> <span class="tag t-warn">No note</span><small>${esc(stName(a.stid))}${' · '+visitState(a)}</small></div><button class="btn s p" data-act="chart" data-a="${a.id}">Start chart</button></div>`).join('')}</div>`:'')
   +(drafts.length?h('Drafts to finish',drafts.length)+`<div class="list">${drafts.map(one).join('')}</div>`:'')
   +h('Signed notes',signed.length)+(signed.length?`<div class="list">${signed.map(one).join('')}</div>`:'<div class="empty">No signed notes yet.</div>')}
// from the Charts page: click a row to see that patient's charts; click the name for the patient file
ACT.ptCharts=el=>{const pid=el.dataset.p,p=PT(pid);if(!p)return;if(!can('chart'))return;UI.drawer=['ptc',pid];
  drawer(`Charts · ${esc(pname(p))}`,`<div class="bar" style="margin:0"><span class="grow sub">${p.dob?'DOB '+esc(fmtD(p.dob,{year:'numeric',month:'short',day:'numeric'})):''}</span><button class="btn s" data-act="patient" data-p="${pid}">Open patient file</button></div>${ptChartsHTML(pid)}`,
   `<button class="btn" data-act="closeDrawer">Close</button>`,true)};
// full read-only view of any chart, in a pop-up over the note you're writing
function chartReadHTML(c){const a=AP(c.aid),t=TPL(c.tpl),val=v=>Array.isArray(v)?v.join(', '):String(v??'');
  return`<p class="sub" style="margin:0 0 12px">${esc(t.name)} · ${a?esc(SV(a.sid).name)+' · '+fmtDL(a.date)+' '+fmtT(a.start):'No appointment'} · ${esc(stName(c.by))} ${c.signed?`<span class="tag t-ok">Signed ${fmtD(c.signedAt)}</span>`:'<span class="tag t-warn">Draft</span>'}</p>
   ${t.fields.filter(f=>hasVal(c.f[f.k])).map(f=>`<div style="margin:0 0 12px"><b>${esc(f.l)}</b><div style="white-space:pre-wrap">${esc(val(c.f[f.k]))}</div></div>`).join('')||'<p class="sub">Nothing written in this note.</p>'}
   ${addendaHTML(c)}`}
ACT.chartPeek=el=>{const c=D.charts.find(x=>x.id===el.dataset.c);if(!c||!can('chart'))return;audit('Viewed chart note',c.pid);save();
  modal(`${esc(pname(PT(c.pid)))} · ${fmtD(chDate(c))}`,chartReadHTML(c),`<button class="btn p" data-act="closeModal">Close</button>`)};
PTAB.billing=p=>{const list=D.invoices.filter(i=>i.pid===p.id).sort((a,b)=>b.date.localeCompare(a.date));const bal=ptBalance(p.id);
  return`<div class="kpis"><div class="kpi ${bal>0?'alert':''}"><b>${money(bal)}</b><span>patient balance</span></div><div class="kpi"><b>${money(list.reduce((s,i)=>s+invPaid(i),0))}</b><span>paid to date</span></div><div class="kpi"><b>${money(list.reduce((s,i)=>s+(i.claim&&(i.claim.status==='submitted'||i.claim.status==='tosubmit')?i.claim.amt:0),0))}</b><span>waiting on insurer</span></div></div>
  <div class="bar">${bal>0?`<button class="btn p" data-act="payBalance" data-p="${p.id}">Take payment</button><button class="btn" data-act="payRequest" data-p="${p.id}">Email payment request</button>`:''}<button class="btn" data-act="statement" data-p="${p.id}">Statement</button><button class="btn" data-act="insStmt" data-p="${p.id}">Receipts for insurance (PDF)</button></div>
  ${invTable(list)}`};
PTAB.insurance=p=>{const pol=D.policies.filter(x=>x.pid===p.id);
  const claims=D.invoices.filter(i=>i.pid===p.id&&i.claim);
  return`<div class="bar"><span class="grow sub">${pol.length} polic${pol.length===1?'y':'ies'} on file</span><button class="btn" data-act="editPolicy" data-p="${p.id}" data-o="">Add insurance policy</button></div>
  <div class="grid g2">${pol.map(x=>{const used=D.invoices.filter(i=>i.claim&&i.claim.po===x.id&&i.claim.status!=='rejected'&&i.date.slice(0,4)===TODAY.slice(0,4)).reduce((s,i)=>s+i.claim.amt,0);
   return`<div class="card"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">${esc(x.insurer)}</h3>${x.direct?'<span class="tag t-blue">Direct bill</span>':'<span class="tag">Patient submits</span>'}</div>
   <p style="margin:8px 0">${esc(x.plan)} · Member ${esc(x.member)} · Holder: ${esc(x.holder)}<br>Covers ${x.coverage}% up to ${money(x.max)} per year</p>
   <div class="barrow" style="grid-template-columns:minmax(0,1fr) 140px"><div class="tr"><i style="width:${Math.min(100,used/x.max*100)}%"></i></div><div class="v">${money(used)} of ${money(x.max)}</div></div><p class="hint">Used this calendar year (claims through the clinic)</p>
   <button class="btn s" data-act="editPolicy" data-p="${p.id}" data-o="${x.id}">Edit</button></div>`}).join('')||'<div class="empty card">No insurance on file.</div>'}</div>
  <h2>Claims</h2>${claimTable(claims)}`};
PTAB.forms=p=>{const rs=D.responses.filter(r=>r.pid===p.id);
  return`<div class="bar"><span class="grow sub">Forms sent to this patient</span><select id="sendForm" style="width:auto">${D.forms.map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select><button class="btn" data-act="sendForm" data-p="${p.id}">Send form</button></div>
  ${rs.map(r=>{const f=D.forms.find(x=>x.id===r.fid);return`<div class="card" style="margin-bottom:12px"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">${esc(f.name)}</h3>${r.status==='complete'?`<span class="tag t-ok">Completed ${fmtD(r.done)}</span>`:`<span class="tag t-warn">Sent ${fmtD(r.sent)}, not done</span> <button class="btn s" data-act="resendIntake" data-p="${p.id}">Remind</button>`}</div>
   ${r.status==='complete'&&!can('intake')?`<p class="hint" style="margin:8px 0 0">Answers are only visible to the therapist and admins.</p>`:''}${r.status==='complete'&&can('intake')?`<table style="margin-top:8px">${f.qs.map(q=>`<tr><td style="width:40%;color:var(--mute)">${esc(q.q)}</td><td>${esc(ansOf(r)[q.id]||'—')}</td></tr>`).join('')}<tr><td style="color:var(--mute)">Consent</td><td>Signed electronically ${fmtD(r.done)}</td></tr></table>`:''}</div>`}).join('')||'<div class="empty">No forms yet.</div>'}`};
PTAB.messages=p=>`<div class="card" style="padding:0;overflow:hidden">${convo(p.id)}</div>`;
// patient files: stored privately; opened with a short-lived link; only admins delete
const FILE_OK=/\.(pdf|jpe?g|png|heic|heif|webp|docx?|txt)$/i,FILE_MAX=20*1024*1024;
const fileStore=()=>window.SYNC&&SYNC.sb?SYNC.sb.storage.from('patient-files'):null;
var UPK={imaging:'X-ray or imaging report',doctor:'Doctor\u2019s note or referral',report:'Medical report',insurance:'Insurance or claim form',other:'Other document'};
const UPS=pid=>(D.uploads||[]).filter(u=>u.pid===pid).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
PTAB.files=p=>{const l=(p.files||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))),ul=UPS(p.id);
  const fromPt=ul.length?`<h3 style="margin-top:0">From the patient</h3><table class="stack" style="margin-bottom:18px"><thead><tr><th>Document</th><th>Size</th><th>Sent</th><th></th></tr></thead><tbody>${ul.map(u=>`<tr><td><button class="link" data-act="upOpen" data-u="${u.id}">${esc(u.name)}</button> ${u.seen?'':'<span class="tag t-warn">New</span>'}<br><span class="sub">${esc(UPK[u.kind]||'Document')}${u.note?' · \u201c'+esc(u.note)+'\u201d':''}</span></td><td>${Math.max(1,Math.ceil((u.size||0)/1024))} KB</td><td>${fmtD(u.date)}</td>
     <td style="white-space:nowrap"><button class="btn s" data-act="upOpen" data-u="${u.id}">Open</button> ${D.role==='admin'?`<button class="btn s d" data-act="upDel" data-u="${u.id}">Delete</button>`:''}</td></tr>`).join('')}</tbody></table><h3>Added by the clinic</h3>`:'';
  return`<div class="bar"><label class="btn p" style="margin:0">Upload files<input type="file" data-act="upload" data-p="${p.id}" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,.webp,.doc,.docx,.txt" style="display:none"></label><span class="grow sub">Imaging reports, referral letters, photos. PDF, images or Word, up to 20 MB each. Stored privately; only staff who can see this patient can open them.</span></div>
  ${UI.uploading?`<div class="note" role="status">Uploading ${esc(UI.uploading)}…</div>`:''}
  ${fromPt}
  <table class="stack"><thead><tr><th>File</th><th>Size</th><th>Added</th><th></th></tr></thead><tbody>${l.map(f=>`<tr><td>${f.path?`<button class="link" data-act="fileOpen" data-p="${p.id}" data-f="${esc(f.id)}">${esc(f.name)}</button>`:esc(f.name)+' <span class="tag">name only</span>'}</td><td>${Math.max(1,Math.ceil((f.size||0)/1024))} KB</td><td>${fmtD(f.date)}${f.by?' · '+esc(f.by):''}</td>
    <td>${f.path?`<button class="btn s" data-act="fileOpen" data-p="${p.id}" data-f="${esc(f.id)}">Open</button>`:''} ${D.role==='admin'?`<button class="btn s d" data-act="fileDel" data-p="${p.id}" data-f="${esc(f.id||f.name)}">Delete</button>`:''}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">No files.</td></tr>'}</tbody></table>`};
ACT.upload=async el=>{const p=PT(el.dataset.p),files=[...el.files];el.value='';if(!files.length)return;p.files=p.files||[];
  const bad=files.filter(f=>!FILE_OK.test(f.name)),big=files.filter(f=>f.size>FILE_MAX);
  if(bad.length)return toast('Not a supported file: '+bad[0].name+'. Use PDF, an image or Word.');if(big.length)return toast(big[0].name+' is over 20 MB');
  const st=fileStore();let n=0;
  for(const f of files){UI.uploading=f.name;render();
    const id=uid(),safe=f.name.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w.\- ]+/g,'_').slice(-80),path=p.id+'/'+id+'-'+safe;
    if(st){const{error}=await st.upload(path,f,{contentType:f.type||undefined,upsert:false});if(error){UI.uploading='';render();return toast('Upload failed: '+error.message)}
      p.files.push({id,name:f.name,size:f.size,type:f.type,date:TODAY,path,by:me().name})}
    else p.files.push({id,name:f.name,size:f.size,date:TODAY,by:me().name}); // demo: no storage, name only
    n++}
  UI.uploading='';audit('Uploaded '+n+' file'+(n>1?'s':''),p.id);save();render();toast(n>1?n+' files uploaded':'File uploaded')};
ACT.fileOpen=async el=>{const p=PT(el.dataset.p),f=(p.files||[]).find(x=>x.id===el.dataset.f),st=fileStore();if(!f||!f.path)return;
  if(!st)return toast('Files open in the live system');
  const w=window.open('','_blank');const{data,error}=await st.createSignedUrl(f.path,120);
  if(error||!data){if(w)w.close();return toast('Could not open: '+(error?error.message:'not found'))}
  audit('Opened file '+f.name,p.id);save();if(w)w.location=data.signedUrl;else{location.href=data.signedUrl}};
ACT.upOpen=async el=>{const u=(D.uploads||[]).find(x=>x.id===el.dataset.u),st=fileStore();if(!u)return;
  const mark=()=>{if(!u.seen){u.seen=true;u.seenBy=me().name;u.seenAt=nowStamp()}(D.messages||[]).forEach(m=>{if(m.up===u.id)m.read=true});audit('Opened patient document '+u.name,u.pid);save();render()};
  if(!st||!u.path){mark();return toast('Documents open in the live system')}
  const w=window.open('','_blank');const{data,error}=await st.createSignedUrl(u.path,120);
  if(error||!data){if(w)w.close();return toast('Could not open: '+(error?error.message:'not found'))}
  mark();if(w)w.location=data.signedUrl;else location.href=data.signedUrl};
ACT.upDel=el=>{const u=(D.uploads||[]).find(x=>x.id===el.dataset.u);if(!u)return;if(D.role!=='admin')return toast('Only an admin can delete documents');
  if(!el.dataset.ok)return askYes('Delete this document?',`Permanently delete ${u.name}, sent by the patient? This can\u2019t be undone.`,'Delete',()=>ACT.upDel({dataset:{u:u.id,ok:1}}),1);
  const st=fileStore();(async()=>{if(st&&u.path){const{error}=await st.remove([u.path]);if(error)return toast('Could not delete: '+error.message)}
    D.uploads=D.uploads.filter(x=>x.id!==u.id);if(window.SYNC&&SYNC.remove)SYNC.remove('uploads',u.id);audit('Deleted patient document '+u.name,u.pid);save();render()})()};
ACT.fileDel=el=>{const p=PT(el.dataset.p),f=(p.files||[]).find(x=>(x.id||x.name)===el.dataset.f);if(!f)return;
  modal('Delete file?',`<p>Permanently delete <b>${esc(f.name)}</b> from ${esc(pname(p))}'s file? This cannot be undone.</p>`,`<button class="btn d" data-act="fileDelGo" data-p="${p.id}" data-f="${esc(el.dataset.f)}">Delete</button><button class="btn" data-act="closeModal">Cancel</button>`)};
ACT.fileDelGo=async el=>{const p=PT(el.dataset.p),f=(p.files||[]).find(x=>(x.id||x.name)===el.dataset.f),st=fileStore();if(!f)return ACT.closeModal();
  if(f.path&&st){const{error}=await st.remove([f.path]);if(error)return toast('Could not delete: '+error.message)}
  p.files=p.files.filter(x=>x!==f);audit('Deleted file '+f.name,p.id);save();ACT.closeModal();render();toast('File deleted')};
ACT.sendForm=el=>{const p=PT(el.dataset.p),fid=$('#sendForm').value;D.responses.push({id:uid(),pid:p.id,fid,status:'sent',sent:TODAY,done:'',a:{}});send('Form','Email',p.id,'Please complete: '+D.forms.find(f=>f.id===fid).name);save();render();toast('Form sent')};

/* edit patient */
ACT.editPatient=el=>{
  const p=PT(el.dataset.p)||{id:'',first:'',last:'',pref:'',dob:'',sex:'',email:'',phone:'',address:'',emerg:'',alert:'',tags:[],remind:{email:true,sms:true},card:'',family:''};
  drawer(p.id?'Edit patient':'New patient',`
   <div class="row"><div><label for="eF">First name</label><input id="eF" value="${esc(p.first)}"></div><div><label for="eL">Last name</label><input id="eL" value="${esc(p.last)}"></div><div><label for="eN">Preferred name</label><input id="eN" value="${esc(p.pref)}"></div></div>
   <div class="row"><div><label for="eD">Date of birth</label><input type="date" id="eD" value="${esc(p.dob)}"></div><div><label for="eS">Sex</label><select id="eS">${['','Female','Male','Intersex','Prefer not to say'].map(x=>`<option ${x===p.sex?'selected':''}>${x}</option>`).join('')}</select></div></div>
   <div class="row"><div><label for="eE">Email</label><input type="email" id="eE" value="${esc(p.email)}"></div><div><label for="eP">Mobile</label><input type="tel" id="eP" value="${esc(p.phone)}"></div></div>
   <label for="eA">Address</label><input id="eA" value="${esc(p.address)}">
   <label for="eM">Emergency contact</label><input id="eM" value="${esc(p.emerg)}" placeholder="Name, relationship, phone">
   <label for="eY">Family members at this clinic</label><input id="eY" value="${esc(p.family)}" placeholder="e.g. Parent of Maya Patel">
   <label for="eX">Alert (shown on every appointment)</label><input id="eX" value="${esc(p.alert)}" placeholder="e.g. Latex allergy">
   <label for="eOwn">Therapist\u2019s own patient <span class="sub">(their visits with this therapist count as direct requests for pay)</span></label><select id="eOwn"><option value="">No</option>${D.staff.filter(s=>s.bookable).map(s=>`<option value="${s.id}" ${p.own===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>
   <label for="eT">Tags</label><input id="eT" value="${esc(p.tags.join(', '))}" placeholder="Comma separated, e.g. WSIB, Motor vehicle claim">
   <label>Reminders</label><label class="chk"><input type="checkbox" id="eRE" ${p.remind.email?'checked':''}> Email</label><label class="chk"><input type="checkbox" id="eRS" ${p.remind.sms?'checked':''}> Text message</label>`,
   `<button class="btn p" data-act="savePatient" data-p="${p.id}">${p.id?'Save':'Add patient'}</button>`);
};
ACT.savePatient=async el=>{
  const f=$('#eF').value.trim(),l=$('#eL').value.trim();if(!f||!l)return toast('First and last name are needed');
  let p=PT(el.dataset.p);const isNew=!p;
  // new file: stop if this phone or email already belongs to a patient
  if(isNew&&!el.dataset.dupok){let d=null;try{d=await findDup($('#eE').value,$('#eP').value)}catch(e){return toast(e.message)}
    if(d){let n=$('#ptDup');if(!n){n=document.createElement('div');n.id='ptDup';n.className='note warn';n.style.margin='10px 0';el.closest('.foot,.drawer-foot,div').before(n)}
      n.innerHTML=`<b>${esc(pname(d))} is already on file</b> with this phone or email. <div class="bar" style="margin:8px 0 0"><button class="btn p s" data-act="dupOpen" data-p="${d.id}">Open ${esc(d.first||'their')} file</button><button class="btn s" data-act="savePatient" data-dupok="1">Different person, create a new file</button></div>`;n.scrollIntoView({block:'nearest'});return}}
  if(!p){p={id:uid(),created:TODAY,plan:null,files:[],card:'',tags:[],remind:{}};D.patients.push(p)}
  Object.assign(p,{first:f,last:l,pref:$('#eN').value.trim(),dob:$('#eD').value,sex:$('#eS').value,email:$('#eE').value.trim(),phone:$('#eP').value.trim(),address:$('#eA').value,emerg:$('#eM').value,family:$('#eY').value,alert:$('#eX').value.trim(),own:($('#eOwn')||{}).value||'',tags:$('#eT').value.split(',').map(s=>s.trim()).filter(Boolean),remind:{email:$('#eRE').checked,sms:$('#eRS').checked}});
  audit(isNew?'Created patient':'Edited patient details',p.id);save();ACT.closeDrawer();openPatient(p.id);toast(isNew?'Patient added':'Saved');
};
ACT.dupOpen=el=>{ACT.closeDrawer();openPatient(el.dataset.p)};
ACT.editPlan=el=>{const p=PT(el.dataset.p),pl=p.plan||{dx:'',goals:'',visits:6,freq:'Weekly',start:TODAY};
  drawer('Treatment plan',`<label for="plD">Diagnosis / problem</label><input id="plD" value="${esc(pl.dx)}"><label for="plG">Goals</label><textarea id="plG">${esc(pl.goals)}</textarea>
   <div class="row"><div><label for="plV">Visits planned</label><input type="number" min="1" id="plV" value="${pl.visits}"></div><div><label for="plF">Frequency</label><select id="plF">${['Twice weekly','Weekly','Every 2 weeks','Monthly'].map(x=>`<option ${x===pl.freq?'selected':''}>${x}</option>`).join('')}</select></div><div><label for="plS">Start</label><input type="date" id="plS" value="${pl.start}"></div></div>`,
   `<button class="btn p" data-act="savePlan" data-p="${p.id}">Save plan</button>${p.plan?`<button class="btn d" data-act="endPlan" data-p="${p.id}">Remove plan</button>`:''}`)};
ACT.savePlan=el=>{const p=PT(el.dataset.p);p.plan={dx:$('#plD').value,goals:$('#plG').value,visits:Math.max(1,+$('#plV').value||1),freq:$('#plF').value,start:$('#plS').value||TODAY};audit('Updated treatment plan',p.id);save();ACT.closeDrawer();render()};
ACT.endPlan=el=>{PT(el.dataset.p).plan=null;save();ACT.closeDrawer();render()};
ACT.editPolicy=el=>{const p=PT(el.dataset.p),x=POL(el.dataset.o)||{insurer:'',plan:'',member:'',holder:'Self',coverage:80,max:500,direct:true};
  drawer(x.id?'Edit insurance':'Add insurance',`<label for="poI">Insurer</label><input id="poI" list="insurers" value="${esc(x.insurer)}"><datalist id="insurers">${INSURERS.map(i=>`<option>${i}</option>`).join('')}</datalist>
   <div class="row"><div><label for="poP">Plan / group #</label><input id="poP" value="${esc(x.plan)}"></div><div><label for="poM">Member / certificate #</label><input id="poM" value="${esc(x.member)}"></div></div>
   <div class="row"><div><label for="poH">Plan holder</label><select id="poH">${['Self','Spouse','Parent'].map(h=>`<option ${h===x.holder?'selected':''}>${h}</option>`).join('')}</select></div><div><label for="poC">Coverage %</label><input type="number" id="poC" min="0" max="100" value="${x.coverage}"></div><div><label for="poX">Annual max ($)</label><input type="number" id="poX" min="0" value="${x.max}"></div></div>
   <label class="chk" style="margin-top:12px"><input type="checkbox" id="poD" ${x.direct?'checked':''}> Clinic direct bills this insurer</label><p class="hint">Direct billing in Canada runs through TELUS eClaims, which the clinic registers for separately.</p>`,
   `<button class="btn p" data-act="savePolicy" data-p="${p.id}" data-o="${x.id||''}">Save</button>${UI.poBack==='co'?'<button class="btn" data-act="poBackCo">Back to checkout</button>':''}`)};
ACT.savePolicy=el=>{let x=POL(el.dataset.o);if(!x){x={id:uid(),pid:el.dataset.p};D.policies.push(x)}
  Object.assign(x,{insurer:$('#poI').value.trim()||'Insurer',plan:$('#poP').value,member:$('#poM').value,holder:$('#poH').value,coverage:Math.min(100,Math.max(0,+$('#poC').value||0)),max:Math.max(0,+$('#poX').value||0),direct:$('#poD').checked});
  audit('Updated insurance policy',x.pid);save();toast('Insurance saved');
  if(UI.poBack==='co'&&UI.co){UI.poBack=null;if(x.direct){UI.co.po=x.id;UI.co.appr=null;UI.co.ref=''}else if(UI.co.po===x.id)UI.co.po='';render();drawCheckout();return}
  ACT.closeDrawer();render()};

/* ---------- charting ---------- */
ACT.chart=el=>{const a=AP(el.dataset.a);let c=chartOf(a.id);
  if(!c){c={id:uid(),pid:a.pid,aid:a.id,tpl:SV(a.sid).tpl||'t2',f:{},signed:false,signedAt:'',by:a.stid,add:[]};c._new=true}
  chartEditor(c)};
ACT.chartOpen=el=>chartEditor(D.charts.find(c=>c.id===el.dataset.c));
ACT.chartNew=el=>chartEditor({id:uid(),pid:el.dataset.p,aid:'',tpl:$('#newTpl').value,f:{},signed:false,signedAt:'',by:D.me,add:[],_new:true});
// patient summary at the top of a chart note: who this is, how to reach them, alerts, insurance and visit history
function chartPatient(p,c){if(!p)return'';
  const done=D.appts.filter(x=>x.pid===p.id&&x.status==='arrived').sort((x,y)=>(y.date+y.start).localeCompare(x.date+x.start));
  const nx=nextVisit(p.id),po=D.policies.find(x=>x.pid===p.id),sex={F:'Female',M:'Male',X:'Other'}[p.sex]||p.sex||'';
  const bits=[p.dob?age(p.dob)+' yrs · DOB '+fmtD(p.dob,{year:'numeric',month:'short',day:'numeric'}):'',sex,p.phone,p.email].filter(Boolean).map(esc).join(' · ');
  return`<div class="ptstrip">${av(pname(p),'#1f47c8')}<div class="grow"><b>${esc(pname(p))}</b><div class="sub">${bits||'No details on file'}</div>
   <div class="chips" style="margin-top:6px">${p.alert?`<span class="tag t-bad">Alert: ${esc(p.alert)}</span>`:''}${po?`<span class="tag">${esc(po.insurer)}</span>`:''}<span class="tag">${done.length} visit${done.length===1?'':'s'}${done[0]?' · last '+fmtD(done[0].date):''}</span>${nx?`<span class="tag t-blue">Next: ${fmtD(nx.date)} ${fmtT(nx.start)}</span>`:''}${(p.tags||[]).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div></div>
   <button class="btn s" data-act="chartToPatient">Patient file</button></div>`}
// chart boxes grow with each line up to 10 lines, then scroll
function growBox(t){const cs=getComputedStyle(t),lh=parseFloat(cs.lineHeight)||22,pad=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom)+parseFloat(cs.borderTopWidth)+parseFloat(cs.borderBottomWidth);
  const max=lh*10+pad;t.style.height='auto';const h=t.scrollHeight+parseFloat(cs.borderTopWidth)+parseFloat(cs.borderBottomWidth);t.style.height=Math.min(Math.max(h,parseFloat(cs.minHeight)||0),max)+'px';t.style.overflowY=h>max?'auto':'hidden'}
// saved prefills: a note filled in once and saved under a name, then chosen again to fill the same entries
const hasVal=v=>Array.isArray(v)?v.length>0:String(v??'').trim()!=='';
const chartFilled=f=>Object.values(f||{}).some(hasVal);
function chartTools(c,prev){
  // prefills: "Just me" ones show only to the person who saved them; "Whole team" ones to everyone who charts
  const mineP=x=>x.by===D.me,seeP=x=>x.shared!==false||mineP(x),canDel=x=>mineP(x)||D.role==='admin';
  const pre=D.presets.filter(x=>x.tpl===c.tpl&&seeP(x)).sort((a,b)=>a.name.localeCompare(b.name)),cur=D.presets.find(x=>x.id===UI.chartPre);
  const opt=x=>`<option value="${x.id}">${esc(x.name)}${mineP(x)?(x.shared===false?' (just me)':''):' ('+esc(stName(x.by)||'team')+')'}</option>`;
  const own=pre.filter(mineP),team=pre.filter(x=>!mineP(x));
  const sh=UI.presetShared!==undefined?UI.presetShared:(cur&&mineP(cur)?cur.shared!==false:false);
  return`<div class="bar chtools">${!chartFilled(c.f)?`<label for="chTpl" style="margin:0">Template</label><select id="chTpl" data-act="chartTpl" style="width:auto">${D.templates.map(x=>`<option value="${x.id}" ${x.id===c.tpl?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`:''}
    <label for="chPre" style="margin:0">Prefill</label><select id="chPre" data-act="prefill" style="width:auto" ${pre.length?'':'disabled'}><option value="">${pre.length?'Choose a saved prefill…':'No saved prefills yet'}</option>${own.length&&team.length?`<optgroup label="My prefills">${own.map(opt).join('')}</optgroup><optgroup label="Team prefills">${team.map(opt).join('')}</optgroup>`:pre.map(opt).join('')}</select>
    <button class="btn s" data-act="presetAsk">Save as prefill</button>
    ${prev&&prev.tpl===c.tpl?`<button class="btn s" data-act="chartCopy" data-c="${prev.id}">Copy forward from ${fmtD((AP(prev.aid)||{date:prev.signedAt}).date)}</button>`:''}</div>
   ${UI.chartUndo&&cur?`<div class="note bar" style="margin:0 0 8px">Filled from "${esc(cur.name)}"${mineP(cur)?'':' by '+esc(stName(cur.by))}. <button class="link" data-act="prefillUndo">Undo</button><span class="grow"></span>${canDel(cur)?`<button class="link" data-act="presetDel" data-id="${cur.id}" style="color:var(--coral)">Delete this prefill</button>`:''}</div>`:''}
   ${UI.presetAsk?`<div class="note" style="margin:0 0 8px"><label for="psName" style="margin-top:0">Save what's filled in now as a prefill for "${esc(TPL(c.tpl).name)}"</label><div class="bar" style="margin:6px 0 0"><input id="psName" class="grow" style="width:auto;flex:1" placeholder="e.g. Low back pain, lifting injury" maxlength="60" value="${esc(cur&&mineP(cur)?cur.name:'')}"><button class="btn p" data-act="presetSave">Save</button><button class="btn" data-act="presetCancel">Cancel</button></div>
     <div class="seg" role="radiogroup" aria-label="Who can use it" style="margin-top:8px"><button type="button" role="radio" aria-checked="${!sh}" class="${sh?'':'on'}" data-act="presetWho" data-v="0">Just me</button><button type="button" role="radio" aria-checked="${sh}" class="${sh?'on':''}" data-act="presetWho" data-v="1">Whole team</button></div>
     <p class="hint" style="margin:6px 0 0">${sh?'Everyone who writes charts can use it.':'Only you will see it in your Prefill menu.'} Saving with the same name as one of yours replaces it.</p></div>`:''}`}
ACT.presetWho=el=>{readChart();UI.presetShared=el.dataset.v==='1';const n=$('#psName')&&$('#psName').value;chartEditor(UI.chartC);if(n!=null&&$('#psName'))$('#psName').value=n};
ACT.prefill=el=>{KEEP.d.clear();const pr=D.presets.find(x=>x.id===el.value);if(!pr)return;const c=UI.chartC;readChart();
  UI.chartUndo=JSON.parse(JSON.stringify(c.f));UI.chartPre=pr.id;UI.presetAsk=false;
  Object.entries(pr.f).forEach(([k,v])=>{if(hasVal(v))c.f[k]=JSON.parse(JSON.stringify(v))});
  chartEditor(c);toast('Filled from "'+pr.name+'". Edit anything that is different today.')};
ACT.prefillUndo=()=>{KEEP.d.clear();const c=UI.chartC;if(!UI.chartUndo)return;c.f=UI.chartUndo;UI.chartUndo=null;chartEditor(c)};
ACT.presetAsk=()=>{readChart();if(!chartFilled(UI.chartC.f))return toast('Fill in the entries you want to save first');UI.presetAsk=true;UI.presetShared=undefined;chartEditor(UI.chartC);const i=$('#psName');if(i)i.focus()};
ACT.presetCancel=()=>{readChart();UI.presetAsk=false;chartEditor(UI.chartC)};
ACT.presetSave=()=>{const name=($('#psName').value||'').trim();if(!name)return toast('Give the prefill a name');const c=UI.chartC;readChart();
  const f={};Object.entries(c.f).forEach(([k,v])=>{if(hasVal(v))f[k]=v});
  const cur=D.presets.find(x=>x.id===UI.chartPre),shared=UI.presetShared!==undefined?UI.presetShared:(cur&&cur.by===D.me?cur.shared!==false:false);
  let x=D.presets.find(p=>p.tpl===c.tpl&&p.by===D.me&&p.name.toLowerCase()===name.toLowerCase());
  if(x)Object.assign(x,{name,f,shared,at:nowStamp()});else{x={id:uid(),tpl:c.tpl,name,f,by:D.me,shared,at:nowStamp()};D.presets.push(x)}
  UI.presetAsk=false;UI.presetShared=undefined;UI.chartPre=x.id;save();chartEditor(c);toast('Prefill "'+name+'" saved'+(shared?' for the whole team':' for you only'))};
ACT.presetDel=el=>{const x=D.presets.find(p=>p.id===el.dataset.id);if(!x)return;if(x.by!==D.me&&D.role!=='admin')return toast('Only '+stName(x.by)+' can delete this prefill');readChart();D.presets=D.presets.filter(p=>p!==x);UI.chartPre=null;UI.chartUndo=null;save();chartEditor(UI.chartC);toast('Prefill "'+x.name+'" deleted')};
var CHART0=new WeakMap();
function chartEditor(c){if(!CHART0.has(c))CHART0.set(c,JSON.stringify(c.f||{}));
  if(!can('chart'))return toast('Your role cannot open chart notes');
  if(!UI.chartC||UI.chartC.id!==c.id||!drawerOpen()){UI.chartUndo=null;UI.chartPre=null;UI.presetAsk=false;UI.chartAmend=false;UI.chartNoteOnly=false}
  UI.chartC=c;UI.drawer=['chart',c.id];
  if(!c.signed){UI.chartAmend=false;UI.chartNoteOnly=false}
  const p=PT(c.pid),a=AP(c.aid),t=TPL(c.tpl),locked=c.signed,am=locked&&UI.chartAmend,ro=locked&&!am,chg=amendedKeys(c);
  const prev=D.charts.filter(x=>x.pid===c.pid&&x.id!==c.id&&x.signed).sort((x,y)=>((AP(y.aid)||{}).date||y.signedAt).localeCompare((AP(x.aid)||{}).date||x.signedAt))[0];
  const field=f=>{const v=c.f[f.k];
    if(f.t==='text')return`<textarea data-f="${f.k}" ${ro?'readonly':''}>${esc(v||'')}</textarea>`;
    if(f.t==='short')return`<input data-f="${f.k}" value="${esc(v||'')}" ${ro?'readonly':''}>`;
    if(f.t==='scale')return`<div class="scale">${[0,1,2,3,4,5,6,7,8,9,10].map(n=>`<button type="button" class="${String(v)===String(n)?'on':''}" data-act="chartScale" data-k="${f.k}" data-v="${n}" ${ro?'disabled':''}>${n}</button>`).join('')}<input type="hidden" data-f="${f.k}" value="${esc(v??'')}"></div>`;
    if(f.t==='yesno')return`<div class="chips">${['Yes','No'].map(o=>`<label class="chk" style="margin:0 12px 0 0"><input type="radio" name="f_${f.k}" value="${o}" ${v===o?'checked':''} ${ro?'disabled':''}> ${o}</label>`).join('')}</div>`;
    if(f.t==='checks')return`<div class="chips">${f.o.map(o=>`<label class="chk" style="margin:0 12px 4px 0"><input type="checkbox" data-fc="${f.k}" value="${esc(o)}" ${(v||[]).includes(o)?'checked':''} ${ro?'disabled':''}> ${esc(o)}</label>`).join('')}</div>`;
  };
  drawer(`Chart · ${esc(pname(p))}`,`
   ${chartPatient(p,c)}
   <p class="sub">${a?esc(SV(a.sid).name)+' · '+fmtDL(a.date)+' '+fmtT(a.start):'Chart entry without an appointment'} · ${esc(stName(c.by))}${c.signed?'':' · <span class="tag t-warn">Draft</span>'}</p>
   ${locked?'':chartTools(c,prev)}
   ${ro?`<div class="note">Signed and locked ${fmtD(c.signedAt)} by ${esc(stName(c.by))}. To change it, amend the note: the original stays on record and every change is dated.</div>`:''}
   <div class="chartgrid" style="margin-top:8px"><div id="chartForm">${am?'<div class="note" style="border-left:4px solid var(--amber,#b86b00)"><b>Amending a signed note.</b> Change any field, then give a reason. The original stays on record and each change is shown with the date and your name.</div>':''}${(()=>{UI.phPresent=new Set(t.fields.filter(f=>f.t==='text'||f.t==='short').map(f=>phBox(f.l)||'k:'+f.k));UI.phLists={};return''})()}${t.fields.map(f=>{const lab=`<label>${esc(f.l)}${chg.has(f.k)?' <span class="tag t-warn" title="Changed after signing">Amended</span>':''}</label>${field(f)}`,cat=(f.t==='text'||f.t==='short')&&!ro?(phBox(f.l)||'k:'+f.k):'',ph=cat?phFor(cat,UI.phPresent):[];if(cat)UI.phLists[f.k]=ph;return cat?`<div class="cfrow"><div>${lab}</div><div class="cfph" aria-label="Smart phrases for ${esc(f.l)}">${ph.map((x,i)=>`<button type="button" class="chip" data-act="phraseF" data-pf="${esc(f.k)}" data-c="${esc(cat)}" data-i="${i}" title="${esc(x.t)}">${esc(x.k)}</button>`).join('')}<button type="button" class="chip phadd" data-act="phAdd" data-pf="${esc(f.k)}" data-c="${esc(cat)}" title="Save a new phrase for ${esc(f.l)}" aria-label="Add a phrase for ${esc(f.l)}">+ Add</button></div></div>`:lab}).join('')}
    ${addendaHTML(c)}
    ${am?`<label for="amR">Reason for the change <span class="sub">(required)</span></label><input id="amR" maxlength="300" placeholder="e.g. corrected pain score, late entry, typo">`:ro&&UI.chartNoteOnly?`<label for="addT">Add a note to this chart</label><textarea id="addT" placeholder="Late entry or extra information"></textarea>`:''}</div>
    <div>${!ro?`<h3 style="margin-top:12px">Smart phrases</h3><p class="hint">Click to insert at the cursor.</p><div class="chips">${D.phrases.map((x,i)=>phBoxOf(phCatOf(x),UI.phPresent||new Set())?'':`<button class="chip" data-act="phrase" data-i="${i}">${esc(x.k)}</button>`).join('')}</div>`:''}
     ${prev?`<h3>Last note · ${fmtD((AP(prev.aid)||{date:prev.signedAt}).date)}</h3><div class="note" style="max-height:300px;overflow:auto">${TPL(prev.tpl).fields.filter(f=>prev.f[f.k]&&String(prev.f[f.k]).length).slice(0,6).map(f=>`<b>${esc(f.l)}</b><br>${esc(Array.isArray(prev.f[f.k])?prev.f[f.k].join(', '):prev.f[f.k])}`).join('<br>')}</div>`:''}
     ${(()=>{const others=D.charts.filter(x=>x.pid===c.pid&&x.id!==c.id).sort((x,y)=>chDate(y).localeCompare(chDate(x)));return others.length?`<h3>Previous charts (${others.length})</h3><div class="list" style="max-height:260px;overflow:auto">${others.map(x=>{const xa=AP(x.aid);return`<button type="button" class="item click" style="width:100%;text-align:left;padding:8px 10px" data-act="chartPeek" data-c="${x.id}"><div class="m"><b>${fmtD(chDate(x),{year:'numeric',month:'short',day:'numeric'})}</b> ${x.signed?'<span class="tag t-ok">Signed</span>':'<span class="tag t-warn">Draft</span>'}<small>${esc(xa?SV(xa.sid).name:TPL(x.tpl).name)} · ${esc(stName(x.by))}</small></div></button>`}).join('')}</div>`:''})()}
     ${(()=>{const r=can('intake')&&D.responses.find(x=>x.pid===c.pid&&x.fid==='f1'&&x.status==='complete');return r?`<h3>From intake</h3><div class="note">${esc(ansOf(r).q1||'')}<br>Pain ${esc(ansOf(r).q4||'?')}/10 · ${esc(ansOf(r).q5||'')}</div><button class="btn s" style="margin-top:6px" data-act="viewForms" data-p="${c.pid}">View full intake</button>`:''})()}</div></div>`,
   am?`<button class="btn p" data-act="chartAmendSave">Save amendment</button><button class="btn" data-act="chartAmend" data-v="0">Cancel</button>`
   :ro?(UI.chartNoteOnly?`<button class="btn p" data-act="chartAddendum">Add note</button><button class="btn" data-act="chartNoteOnly" data-v="0">Cancel</button>`:`${canAmend(c)?`<button class="btn p" data-act="chartAmend" data-v="1">Amend note</button><button class="btn" data-act="chartNoteOnly" data-v="1">Add a note only</button>`:''}<button class="btn" data-act="chartPrint">Copy note text</button>`):`<button class="btn p" data-act="chartSave" data-sign="1">Sign and lock</button><button class="btn" data-act="chartSave" data-sign="0">Save draft</button>${a&&!a.inv&&can('desk')?`<button class="btn" data-act="chartThenCheckout">Sign and check out</button>`:''}`,true);
  if(window.backBtn)backBtn();
  $$('#chartForm textarea,#chartForm input').forEach(x=>x.addEventListener('focus',()=>UI.lastField=x));
  $$('#chartForm textarea').forEach(x=>{x.addEventListener('input',()=>growBox(x));growBox(x)});
}
// leave the note for the patient file without losing typing: anything typed is kept as a draft
ACT.chartToPatient=()=>{const c=UI.chartC;if(!c.signed){readChart();const typed=Object.values(c.f).some(v=>Array.isArray(v)?v.length:String(v||'').trim());if(typed){if(c._new){delete c._new;D.charts.push(c)}audit('Saved chart draft',c.pid);save();toast('Draft saved')}}openPatient(c.pid,'charts')};
ACT.chartTpl=el=>{if(!UI.chartC.signed)readChart();UI.chartC.tpl=el.value;chartEditor(UI.chartC)};
ACT.chartsTab=el=>{UI.ctab=el.dataset.v;if(drawerOpen())ACT.closeDrawer();if(location.hash==='#charts')render();else location.hash='charts'};
ACT.chartCopy=el=>{KEEP.d.clear();const prev=D.charts.find(x=>x.id===el.dataset.c);UI.chartC.f=JSON.parse(JSON.stringify(prev.f));chartEditor(UI.chartC);toast('Copied from last visit. Update what changed.')};
ACT.chartScale=el=>{const box=el.parentNode;box.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===el));box.querySelector('input').value=el.dataset.v};
/* ---------- smart phrases for each chart box ----------
   Built-in phrases for the usual boxes, matched by the box's name, plus the clinic's own phrases (Setup › Chart templates). */
var PH_BOX=[['subj','Subjective / history'],['aggr','Aggravating factors'],['ease','Easing factors'],['pmh','Past medical history'],['obj','Objective'],['tests','Special tests'],['assess','Assessment / diagnosis'],['goals','Goals'],['tx','Treatment provided'],['plan','Plan'],['hep','Home exercises'],['edu','Education / advice'],['needle','Points / muscles needled'],['ncount','Needles in / out'],['ret','Retention time'],['resp','Response to treatment'],['adv','Adverse events'],['summary','Summary of care'],['gmet','Goals met'],['recs','Recommendations']];
function phBox(label){const l=String(label||'').toLowerCase();
  if(/aggravat|worse with/.test(l))return'aggr';if(/easing|relieving|better with/.test(l))return'ease';
  if(/points|muscles needled|needle sites/.test(l))return'needle';if(/needles in|needle count/.test(l))return'ncount';if(/retention/.test(l))return'ret';
  if(/adverse/.test(l))return'adv';if(/response to/.test(l))return'resp';if(/summary of care/.test(l))return'summary';if(/goals met/.test(l))return'gmet';if(/recommendation/.test(l))return'recs';
  if(/past medical|\bpmh\b|medication/.test(l))return'pmh';
  if(/special test|\btests?\b/.test(l))return'tests';if(/goal/.test(l))return'goals';if(/home exercise|\bhep\b|exercise program/.test(l))return'hep';
  if(/education|advice/.test(l))return'edu';if(/response to|outcome|progress note/.test(l))return'assess';if(/\bplan\b|frequency|next visit/.test(l))return'plan';if(/treatment|intervention|provided|modalit/.test(l))return'tx';
  if(/assessment|diagnos|impression/.test(l))return'assess';if(/objective|observation|\brom\b|strength|neuro|palpation|exam/.test(l))return'obj';
  if(/subjective|history|complaint|presenting|symptom|\bhpi\b|since last/.test(l))return'subj';return''}
var PH_DEF={
 subj:[['No change','Patient reports no change in symptoms since last visit.'],['Improving','Patient reports symptoms are improving since last visit.'],['Worse','Patient reports symptoms have worsened since last visit.'],['Pain score','Pain currently /10, at worst /10.'],['Aggravating','Aggravated by prolonged sitting, bending and lifting.'],['Easing','Eased by rest, heat and changing position.'],['Sleep','Pain is disturbing sleep.'],['HEP done','Completing home exercises as prescribed.'],['HEP not done','Has not been completing home exercises regularly.']],
 pmh:[['None relevant','No relevant past medical history.'],['No meds','No current medications.'],['Hypertension','Hypertension, controlled with medication.'],['Diabetes','Type 2 diabetes.'],['Previous surgery','Previous surgery: '],['Previous injury','Previous injury to the same area: '],['Allergies','No known allergies.']],
 aggr:[['Sitting','Prolonged sitting (more than 30 min).'],['Standing','Prolonged standing.'],['Walking','Walking longer than 20 min.'],['Bending','Bending forward.'],['Lifting','Lifting and carrying.'],['Overhead','Reaching overhead.'],['Stairs','Going up and down stairs.'],['Mornings','Worse in the morning with stiffness.'],['End of day','Worse at the end of the day.']],
 ease:[['Rest','Rest.'],['Heat','Heat.'],['Ice','Ice.'],['Movement','Gentle movement and walking.'],['Lying down','Lying down.'],['Changing position','Changing position often.'],['Medication','Over-the-counter pain medication.']],
 needle:[['Upper traps','Upper trapezius bilaterally.'],['Lumbar','Lumbar paraspinals L3-L5.'],['Glute med','Gluteus medius.'],['Infraspinatus','Infraspinatus.'],['Calf','Gastrocnemius.'],['Knee local','Local points around the knee.'],['Forearm','Wrist extensors (lateral elbow).']],
 ncount:[['4 / 4','4 in / 4 out.'],['6 / 6','6 in / 6 out.'],['8 / 8','8 in / 8 out.'],['10 / 10','10 in / 10 out.'],['Count confirmed','All needles removed, count confirmed.']],
 ret:[['10 min','10 minutes.'],['15 min','15 minutes.'],['20 min','20 minutes.'],['No retention','Pistoning technique, no retention.']],
 resp:[['Tolerated well','Tolerated treatment well.'],['Pain reduced','Pain reduced immediately after treatment.'],['ROM improved','Range of motion improved after treatment.'],['Twitch','Local twitch responses obtained.'],['Mild soreness','Mild soreness after treatment, expected to settle within 24-48 h.']],
 adv:[['None','None.'],['Bruising','Minor bruising at a needle site.'],['Soreness','Post-needling soreness; advised heat.'],['Light-headed','Mild light-headedness, resolved with rest.']],
 summary:[['Resolved','Symptoms resolved.'],['Improved','Symptoms much improved; independent with self-management.'],['Plateaued','Progress plateaued; discharged with a home program.'],['Self-discharged','Patient did not return to complete the plan of care.']],
 gmet:[['All met','All treatment goals met.'],['Partly met','Goals partly met.'],['Not met','Goals not met.']],
 recs:[['Continue HEP','Continue home exercise program independently.'],['Return if needed','Return if symptoms recur.'],['See MD','Follow up with the family physician.'],['Gradual return','Gradual return to full activity and sport.'],['Gym program','Continue with a general strengthening program at the gym.']],
 obj:[['AROM full','AROM within normal limits and pain-free.'],['AROM limited','AROM limited by pain at end range.'],['Strength 5/5','Strength 5/5 throughout, symmetrical.'],['Strength 4/5','Strength 4/5 with pain on resisted testing.'],['Neuro intact','Neuro screen intact: sensation, reflexes and myotomes normal.'],['Tender','Tender to palpation over the affected area.'],['Swelling','Mild swelling noted.'],['Gait normal','Gait normal, no walking aid.'],['Posture','Forward head and rounded shoulder posture noted.']],
 tests:[['All negative','Special tests negative.'],['SLR neg','Straight leg raise negative bilaterally.'],['Slump neg','Slump test negative.'],['Spurling neg','Spurling test negative.'],['Neer/Hawkins +','Neer and Hawkins-Kennedy positive.'],['Empty can +','Empty can test positive.'],['Lachman neg','Lachman negative, firm end feel.'],['McMurray neg','McMurray negative.'],['FABER neg','FABER negative bilaterally.']],
 assess:[['Mechanical LBP','Findings consistent with mechanical low back pain.'],['Neck pain','Findings consistent with mechanical neck pain.'],['Rotator cuff','Findings consistent with rotator cuff related shoulder pain.'],['Sprain/strain','Findings consistent with a soft tissue sprain/strain.'],['Responding well','Responding well to treatment and progressing as expected.'],['Slow progress','Progress slower than expected; plan reviewed.'],['Good prognosis','Good prognosis for return to full function.'],['Refer to MD','Findings warrant referral to the family physician for further assessment.']],
 goals:[['Pain 2/10','Reduce pain to 2/10 or less within 4 weeks.'],['Full ROM','Restore full pain-free range of motion within 6 weeks.'],['Back to work','Return to full work duties within 6 weeks.'],['Back to sport','Return to sport and recreational activity within 8 weeks.'],['Sleep','Sleep through the night without pain.'],['Independent HEP','Independent with home exercise program.']],
 tx:[['Mobilizations','Joint mobilizations grade III-IV to the affected segments.'],['Soft tissue','Soft tissue release to the affected area.'],['Exercise','Therapeutic exercise: strengthening and mobility, reviewed and progressed.'],['IFC/TENS','IFC/TENS for pain relief, 15 min.'],['Heat','Heat applied, 10 min.'],['Ice','Ice applied, 10 min.'],['Dry needling','Dry needling to the affected muscles; tolerated well.'],['Taping','Kinesiology taping applied for support.'],['Education','Education provided on posture, activity modification and pacing.'],['Tolerated well','Tolerated treatment well, no adverse reaction.']],
 plan:[['Continue','Continue current plan, rebook in 1 week.'],['2x/week','Treatment 2x/week for 4 weeks, then reassess.'],['1x/week','Treatment 1x/week for 4 weeks, then reassess.'],['Reassess','Reassess in 4 visits.'],['Progress HEP','Progress home exercises next visit.'],['Refer','Refer to family physician; continue treatment as tolerated.'],['Discharge','Discharged with an independent home exercise program.']],
 hep:[['HEP given','Home exercise program provided (handout/app).'],['Reviewed','Home exercises reviewed and technique corrected.'],['Progressed','Home exercises progressed.'],['Daily','Perform daily, 2 sets of 10 repetitions.'],['Pain rule','Stop any exercise that increases pain above 3/10.']],
 edu:[['Posture','Education on posture and ergonomics.'],['Pacing','Education on activity modification and pacing.'],['Heat/ice','Advised on use of heat and ice at home.'],['Red flags','Advised to seek medical care if red flag symptoms develop.'],['Expectations','Discussed expected recovery timeline and plan of care.']]};
// which box a clinic phrase belongs to: the box picked in Setup, or a guess from its words when none was picked
function phGuess(p){const t=(p.k||'')+' '+(p.t||'');return/tolerated|no adverse/i.test(t)?'resp':/manual therapy|mobili[sz]|soft tissue|needl|taping|\btens\b|\bifc\b/i.test(t)?'tx':phBox(t)}
function phCatOf(p){return p.c!==undefined?p.c:phGuess(p)}
// if a template has no box of that kind, the phrase goes to the nearest box that it has, or else the side panel
var PH_ALT={resp:['tx','assess','plan'],aggr:['subj'],ease:['subj'],adv:['resp'],edu:['tx','plan'],hep:['tx','plan'],pmh:['subj'],tests:['obj'],goals:['plan','assess'],plan:['tx'],tx:['plan']};
function phBoxOf(cat,present){if(!cat)return'';if(present.has(cat))return cat;for(const a of PH_ALT[cat]||[])if(present.has(a))return a;return''}
function phFor(cat,present){present=present||new Set([cat]);const own=D.phrases.filter(p=>(p.t||'').trim()&&phBoxOf(phCatOf(p),present)===cat),same=x=>own.some(o=>o.k.trim().toLowerCase()===x.k.toLowerCase()||o.t.trim()===x.t);
  const seen=new Set();own.sort((a,b)=>(phCatOf(a)===cat?0:1)-(phCatOf(b)===cat?0:1));
  return[...own,...(D.clinic.phDefOff||D.clinic.phMat?[]:(PH_DEF[cat]||[]).map(([k,t])=>({k,t})).filter(x=>!same(x)))].filter(x=>{const key=x.k.trim().toLowerCase();if(seen.has(key))return false;seen.add(key);return true})}
// "+ Add" next to a chart box: save a new phrase for that box without leaving the chart
ACT.phAdd=el=>{const t=$(`#chartForm [data-f="${CSS.escape(el.dataset.pf)}"]`),sel=t&&t.selectionStart!=null&&t.selectionEnd>t.selectionStart?t.value.slice(t.selectionStart,t.selectionEnd):'';
  const lab=(TPL(UI.chartC.tpl).fields.find(f=>f.k===el.dataset.pf)||{}).l||'this box';UI.phAddTo={f:el.dataset.pf,c:el.dataset.c};
  modal('New phrase · '+esc(lab),`<label for="phK">Button name</label><input id="phK" maxlength="40" placeholder="e.g. Shoulder AROM"><label for="phT">Phrase text</label><textarea id="phT" maxlength="1000" style="min-height:90px" placeholder="The text to insert">${esc(sel)}</textarea><p class="hint">Shows next to “${esc(lab)}” in every chart${D.role==='admin'?'':', for everyone in the clinic'}. Admins can edit or move it in Setup › Chart templates.</p>`,
   `<button class="btn p" data-act="phAddSave">Save phrase</button><button class="btn" data-act="closeModal">Cancel</button>`);setTimeout(()=>{const k=$('#phK');if(k)k.focus()},30)};
ACT.phAddSave=async el=>{const k=($('#phK').value||'').trim(),t=($('#phT').value||'').trim(),to=UI.phAddTo;if(!k||!t)return toast('Add a button name and the phrase text');if(!to)return;
  const x={k,t,c:to.c,by:D.me};el.disabled=true;
  if(D.role!=='admin'&&window.SYNC&&SYNC.sb){const{error}=await SYNC.sb.rpc('add_phrase',{k,t,c:to.c});if(error){el.disabled=false;return toast(error.message,5000)}}
  if(!UI.chartC.signed&&$('#chartForm'))readChart();D.phrases.push(x);if(D.role==='admin')save();ACT.closeModal();chartEditor(UI.chartC);toast('Phrase saved')};
ACT.phraseF=el=>{const t=$(`#chartForm [data-f="${CSS.escape(el.dataset.pf)}"]`);const x=((UI.phLists||{})[el.dataset.pf]||phFor(el.dataset.c))[+el.dataset.i];if(!t||!x)return;
  if(UI.lastField===t&&t.selectionStart!=null){const pos=t.selectionStart;t.value=t.value.slice(0,pos)+(pos&&!/\s$/.test(t.value.slice(0,pos))?' ':'')+x.t+t.value.slice(pos)}
  else t.value=t.value.trim()?t.value.replace(/\s+$/,'')+(t.tagName==='TEXTAREA'?'\n':' ')+x.t:x.t;
  if(t.tagName==='TEXTAREA')growBox(t);UI.lastField=t;t.focus();const e=t.value.length;try{t.setSelectionRange(e,e)}catch(z){}};
ACT.phrase=el=>{const t=UI.lastField&&document.body.contains(UI.lastField)?UI.lastField:$('#chartForm textarea');if(!t)return;const s=D.phrases[+el.dataset.i].t,pos=t.selectionStart??t.value.length;t.value=t.value.slice(0,pos)+(pos&&!/\s$/.test(t.value.slice(0,pos))?' ':'')+s+t.value.slice(pos);if(t.tagName==='TEXTAREA')growBox(t);t.focus()};
function readChart(){const c=UI.chartC,f={};
  $$('#chartForm [data-f]').forEach(x=>{if(/^(TEXTAREA|INPUT|SELECT)$/.test(x.tagName))f[x.dataset.f]=x.value});
  TPL(c.tpl).fields.forEach(fd=>{if(fd.t==='yesno'){const r=$(`#chartForm input[name="f_${fd.k}"]:checked`);f[fd.k]=r?r.value:''}if(fd.t==='checks')f[fd.k]=$$(`#chartForm [data-fc="${fd.k}"]:checked`).map(x=>x.value)});
  c.f=f;}
ACT.chartSave=el=>{const c=UI.chartC;readChart();UI.chartUndo=null;UI.presetAsk=false;
  if(el.dataset.sign==='1'){c.signed=true;c.signedAt=TODAY;c.by=c.by||D.me}
  if(c._new){delete c._new;D.charts.push(c)}
  audit(el.dataset.sign==='1'?'Signed chart note':'Saved chart draft',c.pid);save();
  if(el.dataset.after==='checkout'){render();return checkoutDrawer(c.aid)}
  if(c.aid){render();openAppt(c.aid)}else{ACT.closeDrawer();render()}
  toast(el.dataset.sign==='1'?'Chart signed and locked':'Draft saved')};
ACT.chartThenCheckout=()=>ACT.chartSave({dataset:{sign:'1',after:'checkout'}});
ACT.chartAddendum=()=>{const t=$('#addT').value.trim();if(!t)return toast('Write the note first');const c=UI.chartC;c.add.push({at:nowStamp(),by:me().name,byId:D.me,text:t});UI.chartNoteOnly=false;audit('Added chart addendum',c.pid);save();chartEditor(c);toast('Note added')};
// Amending a signed note: any field can change; the signed original is kept (c.f0) and each change is recorded with who, when, why, from and to
const canAmend=c=>c.signed&&(c.by===D.me||D.role==='admin');
const fval=v=>Array.isArray(v)?v.join(', '):String(v??'');
function amendedKeys(c){const k=new Set();(c.add||[]).forEach(x=>Object.keys(x.ch||{}).forEach(y=>k.add(y)));return k}
function addendaHTML(c){const t=TPL(c.tpl),lab=k=>(t.fields.find(f=>f.k===k)||{l:k}).l;
  return(c.add||[]).map(x=>x.ch?`<div class="note" style="margin-top:12px"><b>Amended ${esc(x.at)} · ${esc(x.by)}</b>${x.reason?'<br>Reason: '+esc(x.reason):''}
    <ul style="margin:6px 0 0;padding-left:18px">${Object.entries(x.ch).map(([k,v])=>`<li><b>${esc(lab(k))}</b>: <span class="sub">was</span> ${fval(v.from)?'<s>'+esc(fval(v.from))+'</s>':'<i>empty</i>'} <span class="sub">now</span> ${fval(v.to)?esc(fval(v.to)):'<i>empty</i>'}</li>`).join('')}</ul></div>`
   :`<div class="note" style="margin-top:12px"><b>Addendum ${esc(x.at)} · ${esc(x.by)}</b><br>${esc(x.text)}</div>`).join('')}
ACT.chartAmend=el=>{const c=UI.chartC;if(el.dataset.v==='1'&&!canAmend(c))return toast('Only '+stName(c.by)+' or an admin can amend this note');UI.chartAmend=el.dataset.v==='1';UI.chartNoteOnly=false;chartEditor(c);if(UI.chartAmend){const x=$('#chartForm textarea,#chartForm input:not([type=hidden])');if(x)x.focus()}};
ACT.chartNoteOnly=el=>{UI.chartNoteOnly=el.dataset.v==='1';UI.chartAmend=false;chartEditor(UI.chartC);const x=$('#addT');if(x)x.focus()};
ACT.chartAmendSave=()=>{const c=UI.chartC;if(!canAmend(c))return toast('Only '+stName(c.by)+' or an admin can amend this note');
  const reason=($('#amR').value||'').trim(),old=c.f;readChart();const nw=c.f;c.f=old;
  const ch={};new Set([...Object.keys(old),...Object.keys(nw)]).forEach(k=>{const a=JSON.stringify(old[k]??(Array.isArray(nw[k])?[]:'')),b=JSON.stringify(nw[k]??(Array.isArray(old[k])?[]:''));if(a!==b&&fval(old[k]).trim()!==fval(nw[k]).trim())ch[k]={from:old[k]??'',to:nw[k]??''}});
  if(!Object.keys(ch).length)return toast('Nothing changed yet');
  if(!reason){toast('Add a reason for the change');const r=$('#amR');if(r)r.focus();return}
  if(!c.f0)c.f0=JSON.parse(JSON.stringify(old));
  c.add.push({at:nowStamp(),by:me().name,byId:D.me,reason,ch});c.f=nw;c.amendedAt=TODAY;UI.chartAmend=false;
  audit('Amended signed chart note ('+Object.keys(ch).length+' field'+(Object.keys(ch).length>1?'s':'')+')',c.pid);save();chartEditor(c);toast('Amendment saved. The original is kept on record.')};
ACT.chartPrint=()=>{const c=UI.chartC,p=PT(c.pid),a=AP(c.aid),t=TPL(c.tpl);
  copyText(`${pname(p)} · DOB ${p.dob}\n${t.name} · ${a?a.date:c.signedAt} · ${stName(c.by)}\n\n`+t.fields.map(f=>f.l+': '+(Array.isArray(c.f[f.k])?c.f[f.k].join(', '):c.f[f.k]||'')).join('\n')+(c.add.length?'\n\nAddenda and amendments:\n'+c.add.map(x=>x.ch?x.at+' '+x.by+' amended ('+x.reason+'): '+Object.entries(x.ch).map(([k,v])=>((TPL(c.tpl).fields.find(f=>f.k===k)||{l:k}).l)+' was "'+fval(v.from)+'", now "'+fval(v.to)+'"').join('; '):x.at+' '+x.by+': '+x.text).join('\n'):'')+`\n\nSigned ${c.signedAt} by ${stName(c.by)}`)};

/* charts inbox + forms */
VIEW.charts=()=>{
  if(!can('chart'))return`<h1>Charts</h1><div class="note">Chart notes are only visible to practitioners and admins. Switch role at the top to see them.</div>`;
  const nU=D.charts.filter(c=>!c.signed).length,nT=unCharted().filter(a=>D.role!=='practitioner'||a.stid===D.me).length;
  const tabs=[['unsigned','To sign'+(nU?` (${nU})`:'')],['todo','Visits with no note'+(nT?` (${nT})`:'')],['recent','Recently signed'],['forms','Intake forms']];
  let body='';
  if(UI.ctab==='unsigned'){const l=D.charts.filter(c=>!c.signed);body=chartList(l,'No drafts waiting. Nice work.')}
  if(UI.ctab==='todo'){const l=unCharted().filter(a=>D.role!=='practitioner'||a.stid===D.me);
    body=`<div class="list">${l.map(a=>`<div class="item click" tabindex="0" data-act="ptCharts" data-p="${a.pid}"><div class="m"><b><button class="link" data-act="patient" data-p="${a.pid}">${esc(pname(PT(a.pid)))}</button></b><small>${fmtD(a.date)} ${fmtT(a.start)} · ${esc(SV(a.sid).name)} · ${esc(stName(a.stid))}${' · '+visitState(a)}</small></div><button class="btn s p" data-act="chart" data-a="${a.id}">Start chart</button></div>`).join('')||'<div class="empty">Every visit has a note.</div>'}</div>`}
  if(UI.ctab==='recent'){const l=D.charts.filter(c=>c.signed).sort((a,b)=>b.signedAt.localeCompare(a.signedAt)).slice(0,30);body=chartList(l,'Nothing signed yet.')}
  if(UI.ctab==='forms'){const l=D.responses.slice().sort((a,b)=>(a.status===b.status?b.sent.localeCompare(a.sent):a.status==='sent'?-1:1));
    body=`<table class="stack"><thead><tr><th>Patient</th><th>Form</th><th>Status</th><th>Next visit</th><th></th></tr></thead><tbody>${l.map(r=>{const nx=nextVisit(r.pid);return`<tr><td><button class="link" data-act="patient" data-p="${r.pid}" data-tab="forms">${esc(pname(PT(r.pid)))}</button></td><td>${esc(D.forms.find(f=>f.id===r.fid).name)}</td><td>${r.status==='complete'?'<span class="tag t-ok">Complete</span>':'<span class="tag t-warn">Waiting</span>'}</td><td>${nx?fmtD(nx.date):'—'}</td><td>${r.status!=='complete'?`<button class="btn s" data-act="resendIntake" data-p="${r.pid}">Remind</button>`:''}</td></tr>`}).join('')}</tbody></table>`}
  return`<h1>Charts</h1><p class="sub">Notes to finish and forms to chase</p><div class="tabs">${tabs.map(([k,l])=>`<button class="${UI.ctab===k?'on':''}" data-act="ctab" data-v="${k}">${l}</button>`).join('')}</div>${body}`;
};
function chartList(l,empty){return`<div class="list">${l.map(c=>{const a=AP(c.aid);return`<div class="item click" tabindex="0" data-act="ptCharts" data-p="${c.pid}"><div class="m"><b><button class="link" data-act="patient" data-p="${c.pid}">${esc(pname(PT(c.pid)))}</button></b> ${c.signed?'<span class="tag t-ok">Signed</span>':'<span class="tag t-warn">Draft</span>'}<small>${a?fmtD(a.date)+' · ':''}${esc(TPL(c.tpl).name)} · ${esc(stName(c.by))}</small></div><button class="btn s ${c.signed?'':'p'}" data-act="chartOpen" data-c="${c.id}">${c.signed?'View':'Finish and sign'}</button></div>`}).join('')||`<div class="empty">${empty}</div>`}</div>`}
ACT.ctab=el=>{UI.ctab=el.dataset.v;render()};

/* ---------- intake forms in a pop-up (opens over any drawer) ---------- */
function formAnswersHTML(r){const f=D.forms.find(x=>x.id===r.fid)||{name:'Form',qs:[],consent:''};
  return`<div class="card" style="margin-bottom:12px"><div class="bar" style="margin:0 0 8px"><h3 class="grow" style="margin:0">${esc(f.name)}</h3>${r.status==='complete'?`<span class="tag t-ok">Completed ${fmtD(r.done)}</span>`:`<span class="tag t-warn">Sent ${fmtD(r.sent)}, not done</span>`}</div>
   ${r.status==='complete'?`<table>${f.qs.map(q=>`<tr><td style="width:42%;color:var(--mute);vertical-align:top">${esc(q.q)}</td><td style="white-space:pre-wrap">${esc(ansOf(r)[q.id]||'—')}</td></tr>`).join('')}<tr><td style="color:var(--mute)">Consent</td><td>${f.consent?esc(f.consent)+'<br>':''}<b>Agreed electronically ${fmtD(r.done)}</b></td></tr></table>`
   :`<p class="sub" style="margin:0">The patient hasn't filled this in yet.</p><button class="btn s" style="margin-top:8px" data-act="resendIntake" data-p="${r.pid}">Send a reminder</button>`}</div>`}
ACT.viewForms=el=>{const pid=el.dataset.p,p=PT(pid);if(!can('intake'))return toast('Intake answers are only visible to therapists and admins');
  const rs=D.responses.filter(r=>r.pid===pid).sort((a,b)=>(a.fid==='f1'?-1:0)-(b.fid==='f1'?-1:0)||String(b.done||b.sent).localeCompare(String(a.done||a.sent)));
  audit('Viewed intake form',pid);save();
  modal(`Forms · ${esc(pname(p))}`,`<p class="sub" style="margin:0 0 12px">${p.dob?'DOB '+esc(p.dob)+' · ':''}${esc(p.phone||'')}</p>${rs.map(formAnswersHTML).join('')||'<p class="sub">No forms sent to this patient yet.</p>'}`,
   `<button class="btn" data-act="printForms" data-p="${pid}">Print</button><button class="btn p" data-act="closeModal">Close</button>`)};
ACT.printForms=el=>{const p=PT(el.dataset.p),body=$('#modal .mb').innerHTML;const w=window.open('','_blank');if(!w)return toast('Allow pop-ups to print');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Forms - ${esc(pname(p))}</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:30px;color:#141a22}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #ddd;padding:7px 6px}.card{margin-bottom:24px}h3{margin:0 0 8px}.tag{font-size:12px;color:#555}button{display:none}.bar{display:flex;justify-content:space-between}</style></head><body><h2>${esc(D.clinic.name)} · ${esc(pname(p))}</h2>${body}</body></html>`);w.document.close();setTimeout(()=>{w.focus();w.print()},300)};
function modal(title,body,foot){let m=$('#modal');if(!m){m=document.createElement('div');m.id='modal';m.className='modalwrap';document.body.appendChild(m)}
  m.innerHTML=`<div class="modalbox" role="dialog" aria-modal="true"><div class="dh"><h2>${title}</h2><button class="btn s" data-act="closeModal">Close</button></div><div class="db mb">${body}</div>${foot?`<div class="df">${foot}</div>`:''}</div>`;m.classList.add('on')}
ACT.closeModal=()=>{const m=$('#modal');if(m)m.classList.remove('on')};
// in-page yes/no question (the Claude viewer and some browsers block the built-in confirm box)
function askYes(title,msg,yes,fn,danger){UI.askFn=fn;modal(esc(title),`<p style="margin:0">${esc(msg)}</p>`,`<button class="btn ${danger?'d':'p'}" data-act="askYes">${esc(yes)}</button><button class="btn" data-act="closeModal">Cancel</button>`);const b=$('#modal [data-act=askYes]');if(b)b.focus()}
ACT.askYes=()=>{const f=UI.askFn;UI.askFn=null;ACT.closeModal();if(f)f()};
