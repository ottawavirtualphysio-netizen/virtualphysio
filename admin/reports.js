// Reports: letters for patients (modified duties) and WSIB forms.
// Only staff who can chart see them. A signed report is locked; make a new one to change it.
var RTYPES={
  letter:{name:'Modified duties letter',hint:'For the patient’s employer: what they can and can’t do at work'},
  faf:{name:'Functional Abilities Form (FAF)',wsib:1,soon:1},
  msk1:{name:'MSK program of care: initial assessment',wsib:1,soon:1,due:2},
  msk2:{name:'MSK program of care: mid-point report',wsib:1,soon:1,due:2},
  msk3:{name:'MSK program of care: care and outcomes summary',wsib:1,soon:1,due:2}};
var RSTAT={draft:['Draft','t-warn'],signed:['Signed','t-blue'],given:['Given to patient','t-ok'],submitted:['Submitted','t-blue'],paid:['Paid','t-ok']};
const RP=()=>D.reports||(D.reports=[]);
const RPT=id=>RP().find(r=>r.id===id);
// Things a patient may be limited in. kind: kg = weight, min = minutes at a time, side = which arm, '' = how often
var LIMITS=[['lift1','Lifting, floor to waist','kg'],['lift2','Lifting, waist to shoulder','kg'],['carry','Carrying','kg'],['push','Pushing and pulling','kg'],
  ['sit','Sitting','min'],['stand','Standing','min'],['walk','Walking','min'],['bend','Bending and twisting',''],['reach','Reaching above shoulder','side'],
  ['grip','Gripping and repetitive hand work','side'],['kneel','Kneeling and squatting',''],['climb','Climbing ladders',''],['stairs','Stairs',''],['drive','Driving or operating equipment','']];
const SIDES={both:'both arms',left:'left arm',right:'right arm'};
function limitLine(k,lab,kind,x){if(!x||!x.lv)return'';
  if(x.lv==='avoid')return`${lab}: avoid${kind==='side'&&x.side?' ('+SIDES[x.side]+')':''}`;
  if(kind==='kg')return`${lab}: no more than ${x.v||'?'} kg`;
  if(kind==='min')return`${lab}: up to ${x.v||'?'} minutes at a time, then change position`;
  if(kind==='side')return`${lab}: occasionally only${x.side?' ('+SIDES[x.side]+')':''}`;
  return`${lab}: occasionally only`}
function letterLines(f){const out=LIMITS.map(([k,l,kind])=>limitLine(k,l,kind,(f.lim||{})[k])).filter(Boolean);
  if(f.hrs||f.days)out.push(`Hours: up to ${f.hrs?f.hrs+' hours a day':''}${f.hrs&&f.days?', ':''}${f.days?f.days+' days a week':''}${f.grad?', increasing gradually':''}`);
  if(f.brk)out.push(`Breaks: ${f.brk}`);
  (f.other||'').split('\n').map(x=>x.trim()).filter(Boolean).forEach(x=>out.push(x));
  return out}
const firstVisit=pid=>D.appts.filter(a=>a.pid===pid&&['arrived','done','checkedout'].includes(a.status)).map(a=>a.date).sort()[0]||'';

// ---- patient tab
PTAB.reports=p=>{const l=RP().filter(r=>r.pid===p.id).sort((a,b)=>String(b.at).localeCompare(String(a.at))),w=p.wsib||{};
  return`<div class="grid g2" style="align-items:start">
   <div class="card"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">New report</h3></div>
    <div class="rnew">${Object.entries(RTYPES).map(([k,t])=>`<button class="btn ${k==='letter'?'p':''}" data-act="newReport" data-p="${p.id}" data-k="${k}" ${t.soon?'disabled title="Coming soon"':''}>${esc(t.name)}</button>`).join('')}</div>
    <p class="hint" style="margin:8px 0 0">The WSIB forms are coming next: they’ll fill WSIB’s own PDF from the patient file and chart.</p></div>
   <div class="card"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">Work injury details</h3><button class="btn s" data-act="editWsib" data-p="${p.id}">${w.claim||w.employer?'Edit':'Add'}</button></div>
    ${w.claim||w.employer||w.doi?`<table style="margin-top:6px"><tr><td class="sub" style="width:42%">WSIB claim number</td><td>${esc(w.claim)||'—'}</td></tr><tr><td class="sub">Date of injury</td><td>${w.doi?fmtD(w.doi,{year:'numeric',month:'short',day:'numeric'}):'—'}</td></tr>
     <tr><td class="sub">Employer</td><td>${esc(w.employer)||'—'}${w.contact?'<br><span class="sub">'+esc(w.contact)+'</span>':''}</td></tr><tr><td class="sub">Job title</td><td>${esc(w.job)||'—'}</td></tr><tr><td class="sub">Injured area</td><td>${esc(w.area)||'—'}</td></tr></table>`
     :'<p class="sub" style="margin:8px 0 0">Claim number, employer and job. Used to fill letters and WSIB forms.</p>'}</div></div>
   <h2>Reports</h2>
   <table class="stack"><thead><tr><th>Report</th><th>Created</th><th>Therapist</th><th>Status</th><th></th></tr></thead><tbody>${l.map(r=>{const st=RSTAT[r.status]||RSTAT.draft;
     return`<tr><td><button class="link" data-act="openReport" data-r="${r.id}">${esc(RTYPES[r.type].name)}</button>${r.f.to?'<br><span class="sub">To '+esc(r.f.to)+'</span>':''}</td><td>${fmtD(r.at.slice(0,10))}</td><td>${esc(stName(r.by))}</td>
      <td><span class="tag ${st[1]}">${st[0]}</span>${r.signedAt?'<br><span class="sub">'+fmtD(r.signedAt)+'</span>':''}</td>
      <td style="white-space:nowrap"><button class="btn s" data-act="openReport" data-r="${r.id}">${r.status==='draft'?'Edit':'Open'}</button> ${r.status!=='draft'?`<button class="btn s" data-act="reportPDF" data-r="${r.id}">PDF</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="5" class="empty">No reports yet.</td></tr>'}</tbody></table>`};

ACT.editWsib=el=>{const p=PT(el.dataset.p),w=p.wsib||{};
  drawer('Work injury details',`<div class="row"><div><label for="wC">WSIB claim number</label><input id="wC" value="${esc(w.claim||'')}" maxlength="20" autocomplete="off"></div><div><label for="wD">Date of injury</label><input type="date" id="wD" value="${esc(w.doi||'')}" max="${TODAY}"></div></div>
   <label for="wE">Employer</label><input id="wE" value="${esc(w.employer||'')}" maxlength="120">
   <label for="wK">Employer contact (optional)</label><input id="wK" value="${esc(w.contact||'')}" maxlength="160" placeholder="Name, phone or email of the person handling return to work">
   <div class="row"><div><label for="wJ">Job title</label><input id="wJ" value="${esc(w.job||'')}" maxlength="80"></div><div><label for="wA">Injured area</label><input id="wA" value="${esc(w.area||'')}" maxlength="80" placeholder="e.g. right shoulder, low back"></div></div>`,
   `<button class="btn p" data-act="saveWsib" data-p="${p.id}">Save</button>`)};
ACT.saveWsib=el=>{const p=PT(el.dataset.p),g=id=>$('#'+id).value.trim();
  p.wsib={claim:g('wC'),doi:g('wD'),employer:g('wE'),contact:g('wK'),job:g('wJ'),area:g('wA')};audit('Updated work injury details',p.id);save();ACT.closeDrawer();render()};

ACT.newReport=el=>{const p=PT(el.dataset.p),k=el.dataset.k,w=p.wsib||{},nx=nextVisit(p.id),me_=ST(D.me),by=me_&&me_.bookable?D.me:((nx||{}).stid||D.staff.find(s=>s.bookable).id);
  const r={id:'r'+uid(),pid:p.id,type:k,status:'draft',at:nowStamp(),by,f:{to:w.employer||'',claim:w.claim||'',doi:w.doi||'',area:w.area||'',since:firstVisit(p.id),dxOn:false,dx:(p.plan||{}).dx||'',
    rec:'modified',start:TODAY,until:'',review:nx?nx.date:'',lim:{},hrs:'',days:'',grad:false,brk:'',other:'',note:'',consent:false}};
  RP().push(r);audit('Started '+RTYPES[k].name.toLowerCase(),p.id);save();openReport(r)};
ACT.openReport=el=>openReport(RPT(el.dataset.r));

function openReport(r){if(!r)return;UI.drawer=['report',r.id];const p=PT(r.pid),f=r.f,lock=r.status!=='draft',t=RTYPES[r.type];
  if(lock)return drawer(esc(t.name),`<p class="sub" style="margin-top:0">Signed by ${esc(stName(r.signedBy||r.by))} on ${fmtD(r.signedAt)}. Signed reports can’t be changed; make a copy to write a new one.</p>
    <div class="letterprev">${letterHTML(r)}</div>`,
    `<button class="btn p" data-act="reportPDF" data-r="${r.id}">Download PDF</button>${r.status==='signed'?`<button class="btn" data-act="reportGiven" data-r="${r.id}">Mark given to patient</button>`:''}<button class="btn" data-act="reportCopy" data-r="${r.id}">Copy to a new letter</button>`,true);
  const L=(k,l,kind)=>{const x=(f.lim||{})[k]||{};return`<div class="limrow"><span>${esc(l)}</span><select data-lim="${k}" aria-label="${esc(l)}"><option value="">No limit</option><option value="limit" ${x.lv==='limit'?'selected':''}>Limited</option><option value="avoid" ${x.lv==='avoid'?'selected':''}>Avoid</option></select>
    ${kind==='kg'||kind==='min'?`<input data-limv="${k}" type="number" min="0" step="${kind==='kg'?'0.5':'5'}" value="${esc(x.v||'')}" aria-label="${esc(l)} ${kind==='kg'?'kilograms':'minutes'}" placeholder="${kind}">`:kind==='side'?`<select data-lims="${k}" aria-label="${esc(l)} side"><option value="">Which arm</option>${Object.entries(SIDES).map(([v,n])=>`<option value="${v}" ${x.side===v?'selected':''}>${n}</option>`).join('')}</select>`:'<i></i>'}</div>`};
  drawer(esc(t.name)+' <span class="tag t-warn">Draft</span>',`
   <div class="row"><div><label for="lTo">To</label><input id="lTo" value="${esc(f.to)}" placeholder="Employer name, or leave blank for “To whom it may concern”"></div><div><label for="lBy">Therapist</label><select id="lBy">${D.staff.filter(s=>s.bookable).map(s=>`<option value="${s.id}" ${s.id===r.by?'selected':''}>${esc(s.name)}</option>`).join('')}</select></div></div>
   <div class="row"><div><label for="lCl">WSIB or insurance claim number (optional)</label><input id="lCl" value="${esc(f.claim)}"></div><div><label for="lDoi">Date of injury (optional)</label><input type="date" id="lDoi" value="${esc(f.doi)}" max="${TODAY}"></div></div>
   <div class="row"><div><label for="lSince">Under your care since</label><input type="date" id="lSince" value="${esc(f.since)}" max="${TODAY}"></div><div><label for="lArea">Injured area</label><input id="lArea" value="${esc(f.area)}" placeholder="e.g. right shoulder"></div></div>
   <label class="chk" style="margin-top:12px"><input type="checkbox" id="lDxOn" ${f.dxOn?'checked':''}> <span>Include the diagnosis (only if the patient wants their employer to know it)</span></label>
   <input id="lDx" value="${esc(f.dx)}" placeholder="Diagnosis" style="margin-top:6px">
   <h3>Recommendation</h3>
   <div class="seg" role="radiogroup" aria-label="Recommendation">${[['modified','Modified duties'],['off','Off work'],['full','Full duties']].map(([v,l])=>`<label><input type="radio" name="lRec" value="${v}" ${f.rec===v?'checked':''}> ${l}</label>`).join('')}</div>
   <div class="row"><div><label for="lStart">Starting</label><input type="date" id="lStart" value="${esc(f.start)}"></div><div><label for="lUntil">Until (optional)</label><input type="date" id="lUntil" value="${esc(f.until)}"></div><div><label for="lRev">Next review (optional)</label><input type="date" id="lRev" value="${esc(f.review)}"></div></div>
   <div id="lMod" ${f.rec!=='modified'?'hidden':''}><h3>Limits at work</h3><p class="hint" style="margin-top:-4px">Only the ones you set to Limited or Avoid appear in the letter.</p>
    <div class="limgrid">${LIMITS.map(([k,l,kind])=>L(k,l,kind)).join('')}</div>
    <div class="row"><div><label for="lHrs">Hours a day (max)</label><input type="number" id="lHrs" min="1" max="12" step="0.5" value="${esc(f.hrs)}"></div><div><label for="lDays">Days a week (max)</label><input type="number" id="lDays" min="1" max="7" value="${esc(f.days)}"></div><div><label for="lBrk">Breaks</label><input id="lBrk" value="${esc(f.brk)}" placeholder="e.g. 5 minutes every hour"></div></div>
    <label class="chk"><input type="checkbox" id="lGrad" ${f.grad?'checked':''}> <span>Increase hours gradually</span></label>
    <label for="lOther">Other limits (one per line)</label><textarea id="lOther" rows="2">${esc(f.other)}</textarea></div>
   <label for="lNote">Anything else to add (optional)</label><textarea id="lNote" rows="2">${esc(f.note)}</textarea>
   <label class="chk" style="margin-top:14px"><input type="checkbox" id="lCons" ${f.consent?'checked':''}> <span><b>${esc(pname(p))} agreed</b> to share this information with their employer.</span></label>
   <h3>Preview</h3><div class="letterprev" id="lPrev">${letterHTML(r)}</div>`,
   `<button class="btn p" data-act="reportSign" data-r="${r.id}">Sign and finish</button><button class="btn" data-act="reportSave" data-r="${r.id}">Save draft</button><button class="btn d" data-act="reportDel" data-r="${r.id}" style="margin-left:auto">Delete draft</button>`,true);
  const dr=$('#drawer');dr.oninput=dr.onchange=()=>{readLetter(r);const pv=$('#lPrev');if(pv)pv.innerHTML=letterHTML(r);const m=$('#lMod');if(m)m.hidden=r.f.rec!=='modified'}}
function readLetter(r){const g=id=>{const x=$('#'+id);return x?(x.type==='checkbox'?x.checked:x.value.trim()):''},f=r.f;if(!$('#lTo'))return;
  Object.assign(f,{to:g('lTo'),claim:g('lCl'),doi:g('lDoi'),since:g('lSince'),area:g('lArea'),dxOn:g('lDxOn'),dx:g('lDx'),start:g('lStart'),until:g('lUntil'),review:g('lRev'),hrs:g('lHrs'),days:g('lDays'),brk:g('lBrk'),grad:g('lGrad'),other:$('#lOther').value,note:$('#lNote').value,consent:g('lCons')});
  const rc=document.querySelector('input[name=lRec]:checked');if(rc)f.rec=rc.value;r.by=g('lBy')||r.by;
  f.lim={};document.querySelectorAll('[data-lim]').forEach(s=>{const k=s.dataset.lim,v=document.querySelector(`[data-limv="${k}"]`),sd=document.querySelector(`[data-lims="${k}"]`);if(s.value)f.lim[k]={lv:s.value,v:v?v.value:'',side:sd?sd.value:''}})}

// the letter's words, used for both the preview and the PDF
function letterParts(r){const p=PT(r.pid),f=r.f,s=ST(r.by)||{},c=D.clinic||{},first=p.pref||p.first,D2=d=>d?fmtD(d,{year:'numeric',month:'long',day:'numeric'}):'';
  const re=[`RE: ${pname(p)}`+(p.dob?`, date of birth ${D2(p.dob)}`:''),f.claim?`Claim number: ${f.claim}`:'',f.doi?`Date of injury: ${D2(f.doi)}`:''].filter(Boolean);
  const care=`${first} has been under my care for physiotherapy${f.since?' since '+D2(f.since):''}${f.area?' for an injury to the '+f.area:''}${f.dxOn&&f.dx?' ('+f.dx+')':''}.`;
  const span=(f.until?` until ${D2(f.until)}`:'');
  const rec=f.rec==='off'?`In my professional opinion, ${first} is not able to work at this time, from ${D2(f.start)||'today'}${span}.`
    :f.rec==='full'?`In my professional opinion, ${first} is able to return to full duties, without restrictions, starting ${D2(f.start)||'today'}.`
    :`In my professional opinion, ${first} is able to work with modified duties starting ${D2(f.start)||'today'}${span}. Please accommodate the following:`;
  const items=f.rec==='modified'?letterLines(f):[];
  const rev=f.review&&f.rec!=='full'?`I will review ${first}’s abilities at the next appointment on ${D2(f.review)} and update these recommendations if they change.`:'';
  const contact=`Please contact me at ${[c.phone,c.email].filter(Boolean).join(' or ')||'the clinic'} with any questions.`;
  return{date:D2(r.signedAt||TODAY),to:f.to||'To whom it may concern',re,care,rec,items,rev,note:(f.note||'').trim(),contact,sig:[s.name||'',[s.title,s.reg?'Registration # '+s.reg:''].filter(Boolean).join(', '),c.name||''].filter(Boolean),signed:r.status!=='draft',empty:f.rec==='modified'&&!items.length}}
function letterHTML(r){const x=letterParts(r);
  return`<p class="sub" style="margin:0 0 10px">${esc(x.date)}</p><p style="margin:0 0 10px">${esc(x.to)}</p><p style="margin:0 0 12px"><b>${x.re.map(esc).join('<br>')}</b></p>
   <p>${esc(x.care)}</p><p>${esc(x.rec)}</p>${x.items.length?`<ul>${x.items.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:x.empty?'<p class="hint">Set at least one limit above, or choose another recommendation.</p>':''}
   ${x.rev?`<p>${esc(x.rev)}</p>`:''}${x.note?`<p>${esc(x.note)}</p>`:''}<p>${esc(x.contact)}</p><p style="margin-bottom:0">Sincerely,</p><p style="margin-top:28px">${x.signed?'':'<span class="sub">(signature)</span><br>'}${x.sig.map(esc).join('<br>')}</p>`}

ACT.reportSave=el=>{const r=RPT(el.dataset.r);readLetter(r);save();ACT.closeDrawer();toast('Draft saved');render()};
ACT.reportDel=el=>{const r=RPT(el.dataset.r);if(!r||r.status!=='draft')return;if(!confirm('Delete this draft?'))return;D.reports=RP().filter(x=>x.id!==r.id);if(window.SYNC&&SYNC.remove)SYNC.remove('reports',r.id);save();ACT.closeDrawer();render()};
ACT.reportSign=el=>{const r=RPT(el.dataset.r);readLetter(r);const f=r.f;
  if(!f.consent)return toast('Tick that the patient agreed to share this with their employer');
  if(f.rec==='modified'&&!letterLines(f).length)return toast('Set at least one limit, or choose another recommendation');
  const bad=LIMITS.find(([k,,kind])=>(kind==='kg'||kind==='min')&&f.lim[k]&&f.lim[k].lv==='limit'&&!(+f.lim[k].v>0));if(bad)return toast('Add the '+(bad[2]==='kg'?'weight':'minutes')+' for '+bad[1].toLowerCase());
  if(f.until&&f.start&&f.until<f.start)return toast('“Until” is before the start date');
  if(r.by!==D.me&&D.role!=='admin')return toast('Only '+stName(r.by)+' can sign this letter');
  r.status='signed';r.signedAt=TODAY;r.signedBy=D.me;audit('Signed '+RTYPES[r.type].name.toLowerCase(),r.pid);save();ACT.closeDrawer();toast('Letter signed');render();reportPDF(r)};
ACT.reportGiven=el=>{const r=RPT(el.dataset.r);r.status='given';r.givenAt=TODAY;save();ACT.closeDrawer();render()};
ACT.reportCopy=el=>{const o=RPT(el.dataset.r),r={...o,id:'r'+uid(),status:'draft',at:nowStamp(),signedAt:'',signedBy:'',givenAt:'',f:JSON.parse(JSON.stringify(o.f))};r.f.start=TODAY;r.f.consent=false;RP().push(r);save();openReport(r)};
ACT.reportPDF=el=>reportPDF(RPT(el.dataset.r));

async function reportPDF(r){if(!r)return;
  try{await loadScript('vendor/jspdf.umd.min.js?v=2.5.2')}catch(e){return toast(e.message)}
  const{jsPDF}=window.jspdf,doc=new jsPDF({unit:'pt',format:'letter'}),W=612,M=64,ink=[20,26,34],mute=[91,102,118],c=D.clinic||{},x=letterParts(r),p=PT(r.pid);
  const clean=s=>String(s).replace(/[·•]/g,'-').replace(/[–—]/g,'-').replace(/[‘’’]/g,"'").replace(/[“”]/g,'"').normalize('NFC');
  let y=54;const logo=await logoData();if(logo){const h=42,w=Math.min(140,h*(UI.logoR||1));doc.addImage(logo,'JPEG',M,y,w,h)}
  doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...ink);doc.text(clean(c.name||'Virtual Physio'),W-M,y+12,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text([c.address,c.phone,c.email].filter(Boolean).map(clean),W-M,y+26,{align:'right'});
  y+=70;doc.setDrawColor(220,224,230);doc.line(M,y,W-M,y);y+=28;
  const para=(t,o={})=>{doc.setFont('helvetica',o.b?'bold':'normal');doc.setFontSize(11);doc.setTextColor(...(o.m?mute:ink));const L=doc.splitTextToSize(clean(t),W-2*M-(o.ind||0));
    if(y+L.length*15>740){doc.addPage();y=60}doc.text(L,M+(o.ind||0),y);y+=L.length*15+(o.gap==null?10:o.gap)};
  para(x.date,{m:1,gap:16});para(x.to,{gap:14});x.re.forEach((l,i)=>para(l,{b:1,gap:i===x.re.length-1?14:2}));
  para(x.care);para(x.rec,{gap:x.items.length?6:10});
  x.items.forEach(i=>{doc.setFont('helvetica','normal');doc.setFontSize(11);doc.setTextColor(...ink);const L=doc.splitTextToSize(clean(i),W-2*M-18);if(y+L.length*15>740){doc.addPage();y=60}doc.text('-',M+4,y);doc.text(L,M+18,y);y+=L.length*15+3});
  if(x.items.length)y+=8;if(x.rev)para(x.rev);if(x.note)para(x.note);para(x.contact,{gap:18});para('Sincerely,',{gap:40});
  doc.setDrawColor(150,156,166);doc.line(M,y-14,M+200,y-14);x.sig.forEach((l,i)=>para(l,{b:i===0,gap:1,m:i>0}));
  doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(clean('Shared with the patient’s consent. This letter describes work abilities only.'),M,770);
  doc.save(clean(`${RTYPES[r.type].name} - ${pname(p)} - ${r.signedAt||TODAY}`).replace(/[^\w .-]+/g,'')+'.pdf')}
