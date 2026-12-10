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
    <p class="hint" style="margin:8px 0 0">WSIB forms open WSIB’s own PDF, filled in from the patient file, work injury details and chart.</p></div>
   <div class="card"><div class="bar" style="margin:0"><h3 class="grow" style="margin:0">Work injury details</h3><button class="btn s" data-act="editWsib" data-p="${p.id}">${w.claim||w.employer?'Edit':'Add'}</button></div>
    ${w.claim||w.employer||w.doi?`<table style="margin-top:6px"><tr><td class="sub" style="width:42%">WSIB claim number</td><td>${esc(w.claim)||'—'}</td></tr><tr><td class="sub">Date of injury</td><td>${w.doi?fmtD(w.doi,{year:'numeric',month:'short',day:'numeric'}):'—'}</td></tr>
     <tr><td class="sub">Employer</td><td>${esc(w.employer)||'—'}${w.contact?'<br><span class="sub">'+esc(w.contact)+'</span>':''}</td></tr><tr><td class="sub">Job title</td><td>${esc(w.job)||'—'}</td></tr><tr><td class="sub">Injured area</td><td>${esc(w.area)||'—'}</td></tr></table>`
     :'<p class="sub" style="margin:8px 0 0">Claim number, employer and job. Used to fill letters and WSIB forms.</p>'}</div></div>
   <h2>Reports</h2>
   <table class="stack"><thead><tr><th>Report</th><th>Created</th><th>Therapist</th><th>Status</th><th></th></tr></thead><tbody>${l.map(r=>{const st=RSTAT[r.status]||RSTAT.draft;
     return`<tr><td><button class="link" data-act="openReport" data-r="${r.id}">${esc(RTYPES[r.type].name)}</button>${r.f&&r.f.to?'<br><span class="sub">To '+esc(r.f.to)+'</span>':''}</td><td>${fmtD(r.at.slice(0,10))}</td><td>${esc(stName(r.by))}</td>
      <td><span class="tag ${st[1]}">${st[0]}</span>${r.signedAt?'<br><span class="sub">'+fmtD(r.signedAt)+'</span>':''}${r.due&&['draft','signed'].includes(r.status)?`<br><span class="tag ${r.due<TODAY?'t-bad':'t-warn'}">Due ${fmtD(r.due)}</span>`:''}</td>
      <td style="white-space:nowrap"><button class="btn s" data-act="openReport" data-r="${r.id}">${r.status==='draft'?'Edit':'Open'}</button> ${r.status!=='draft'?`<button class="btn s" data-act="${r.type==='letter'?'reportPDF':'wsibPDF'}" data-r="${r.id}">PDF</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="5" class="empty">No reports yet.</td></tr>'}</tbody></table>`};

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
    `<button class="btn p" data-act="reportPDF" data-r="${r.id}">Download PDF</button><button class="btn" data-act="reportEmail" data-r="${r.id}">${r.emailedAt?'Email again':'Email to patient'}</button>${r.status==='signed'?`<button class="btn" data-act="reportGiven" data-r="${r.id}">Mark given to patient</button>`:''}<button class="btn" data-act="reportCopy" data-r="${r.id}">Copy to a new letter</button>`,true);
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
  const care=`${first} has been under my care for physiotherapy${f.since?' since '+D2(f.since):''}${f.area?' for an injury to the '+f.area.replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase()):''}${f.dxOn&&f.dx?' ('+f.dx+')':''}.`;
  const span=(f.until?` until ${D2(f.until)}`:'');
  const rec=f.rec==='off'?`In my professional opinion, ${first} is not able to work at this time, from ${D2(f.start)||'today'}${span}.`
    :f.rec==='full'?`In my professional opinion, ${first} is able to return to full duties, without restrictions, starting ${D2(f.start)||'today'}.`
    :`In my professional opinion, ${first} is able to work with modified duties starting ${D2(f.start)||'today'}${span}. Please accommodate the following:`;
  const items=f.rec==='modified'?letterLines(f):[];
  const rev=f.review&&f.rec!=='full'?`I will review ${first}’s abilities at the next appointment on ${D2(f.review)} and update these recommendations if they change.`:'';
  const contact=`Please contact me at ${[c.phone,c.email].filter(Boolean).join(' or ')||'the clinic'} with any questions.`;
  return{date:D2(r.signedAt||TODAY),to:f.to||'To whom it may concern',re,care,rec,items,rev,note:(f.note||'').trim(),contact,sig:[s.name||'',[s.title,s.reg?'Registration # '+s.reg:''].filter(Boolean).join(', '),c.name||''].filter(Boolean),signed:r.status!=='draft',img:s.sig||'',empty:f.rec==='modified'&&!items.length}}
function letterHTML(r){const x=letterParts(r);
  return`<p class="sub" style="margin:0 0 10px">${esc(x.date)}</p><p style="margin:0 0 10px">${esc(x.to)}</p><p style="margin:0 0 12px"><b>${x.re.map(esc).join('<br>')}</b></p>
   <p>${esc(x.care)}</p><p>${esc(x.rec)}</p>${x.items.length?`<ul>${x.items.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:x.empty?'<p class="hint">Set at least one limit above, or choose another recommendation.</p>':''}
   ${x.rev?`<p>${esc(x.rev)}</p>`:''}${x.note?`<p>${esc(x.note)}</p>`:''}<p>${esc(x.contact)}</p><p style="margin-bottom:0">Sincerely,</p><p style="margin-top:18px">${x.img?`<img class="sigimg" src="${esc(x.img)}" alt="Signature"><br>`:x.signed?'':'<span class="sub">(signature)</span><br>'}${x.sig.map(esc).join('<br>')}</p>`}

ACT.reportSave=el=>{const r=RPT(el.dataset.r);readLetter(r);save();ACT.closeDrawer();toast('Draft saved');render()};
ACT.reportDel=el=>{const r=RPT(el.dataset.r);if(!r||r.status!=='draft')return;if(!el.dataset.ok)return askYes('Delete this draft?','The draft will be removed. This can\u2019t be undone.','Delete draft',()=>ACT.reportDel({dataset:{r:r.id,ok:1}}),1);const o=$('#wform');if(o&&o.classList.contains('on')){o.classList.remove('on');document.body.style.overflow='';UI.drawer=null}D.reports=RP().filter(x=>x.id!==r.id);if(window.SYNC&&SYNC.remove)SYNC.remove('reports',r.id);save();ACT.closeDrawer();render()};
ACT.reportSign=el=>{const r=RPT(el.dataset.r);readLetter(r);const f=r.f;
  if(!f.consent)return toast('Tick that the patient agreed to share this with their employer');
  if(f.rec==='modified'&&!letterLines(f).length)return toast('Set at least one limit, or choose another recommendation');
  const bad=LIMITS.find(([k,,kind])=>(kind==='kg'||kind==='min')&&f.lim[k]&&f.lim[k].lv==='limit'&&!(+f.lim[k].v>0));if(bad)return toast('Add the '+(bad[2]==='kg'?'weight':'minutes')+' for '+bad[1].toLowerCase());
  if(f.until&&f.start&&f.until<f.start)return toast('“Until” is before the start date');
  if(r.by!==D.me&&D.role!=='admin')return toast('Only '+stName(r.by)+' can sign this letter');
  r.status='signed';r.signedAt=TODAY;r.signedBy=D.me;if(r.fee==null&&(D.clinic.formFees||{})[r.type]!=null)r.fee=D.clinic.formFees[r.type];audit('Signed '+RTYPES[r.type].name.toLowerCase(),r.pid);save();ACT.closeDrawer();toast('Letter signed');render();reportPDF(r)};
ACT.reportGiven=el=>{const r=RPT(el.dataset.r);r.status='given';r.givenAt=TODAY;save();ACT.closeDrawer();render()};
ACT.reportCopy=el=>{const o=RPT(el.dataset.r),r={...o,id:'r'+uid(),status:'draft',at:nowStamp(),signedAt:'',signedBy:'',givenAt:'',f:JSON.parse(JSON.stringify(o.f))};r.f.start=TODAY;r.f.consent=false;RP().push(r);save();openReport(r)};
ACT.reportPDF=el=>reportPDF(RPT(el.dataset.r));

async function reportPDF(r,mode){if(!r)return;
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
  const sg=(ST(r.signedBy&&r.by!==r.signedBy?r.by:r.by)||{}).sig;if(sg&&r.status!=='draft'){try{const pr=doc.getImageProperties(sg),h=34,w=Math.min(190,h*pr.width/pr.height);doc.addImage(sg,'PNG',M+4,y-14-h-2,w,h)}catch(e){}}
  doc.setDrawColor(150,156,166);doc.line(M,y-14,M+200,y-14);x.sig.forEach((l,i)=>para(l,{b:i===0,gap:1,m:i>0}));
  doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(clean('Shared with the patient’s consent. This letter describes work abilities only.'),M,770);
  if(mode==='b64')return doc.output('datauristring').split(',')[1];
  doc.save(reportFileName(r))}

// ================= WSIB forms: WSIB's own PDFs, filled on screen and saved as a filled PDF =================
var WSIB_DIR='wsib/';
var WFORM={faf:{pages:[2,3],note:'Give the completed FAF to the worker and/or employer. Don’t send it to WSIB; bill it through TELUS Health. The worker signs section B to agree to share it.',after:'given'},
  msk1:{pages:[1,2,3,4,5,6],note:'Submit within 2 business days of the assessment, through WSIB online services (wsib.ca/submit).',after:'submitted'},
  msk2:{pages:[1,2,3,4],note:'Submit within 2 business days of the last session in block 1, through WSIB online services.',after:'submitted'},
  msk3:{pages:[1,2,3,4,5],note:'Submit within 2 business days of the last session or discharge, through WSIB online services.',after:'submitted'}};
['faf','msk1','msk2','msk3'].forEach(k=>{delete RTYPES[k].soon});
const WJ={};
async function wsibSpec(k){if(!WJ[k]){const r=await fetch(WSIB_DIR+k+'.json');if(!r.ok)throw new Error('Could not load the WSIB form');WJ[k]=await r.json()}return WJ[k]}
const dmy=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const dMy=d=>d?d.slice(8,10)+'/'+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5,7)-1]+'/'+d.slice(0,4):'';
function addBiz(d,n){let x=d;while(n>0){x=addDays(x,1);const w=new Date(x+'T12:00:00').getDay();if(w&&w<6)n--}return x}
function parseAddr(s){s=String(s||'').trim();const m=s.match(/^(.*?),\s*([^,]+?),?\s+(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU)\.?\s*([A-Z]\d[A-Z]\s?\d[A-Z]\d)?\s*$/i);
  if(m)return{street:m[1],city:m[2],prov:m[3].toUpperCase(),postal:(m[4]||'').toUpperCase()};const m2=s.match(/^([^,]+),\s*(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU)\b\s*([A-Z]\d[A-Z]\s?\d[A-Z]\d)?$/i);
  if(m2)return{street:'',city:m2[1],prov:m2[2].toUpperCase(),postal:(m2[3]||'').toUpperCase()};return{street:s,city:'',prov:'',postal:''}}
const phoneParts=s=>{const d=String(s||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');return d.length===10?[d.slice(0,3),d.slice(3,6)+'-'+d.slice(6)]:['',String(s||'')]};
const visitsOf=pid=>D.appts.filter(a=>a.pid===pid&&a.status==='arrived').map(a=>a.date).sort();
function latestChart(pid,tpl){const l=D.charts.filter(c=>c.pid===pid&&(!tpl||c.tpl===tpl)).map(c=>({c,d:(AP(c.aid)||{}).date||c.signedAt||''})).sort((a,b)=>String(b.d).localeCompare(String(a.d)));return l[0]?l[0].c:null}
// fill what we already know; returns {vals, pre:[names filled for review]}
function wsibPrefill(k,p,by){const w=p.wsib||{},s=ST(by)||{},c=D.clinic||{},pa=parseAddr(p.address),ca=parseAddr(c.address),vs=visitsOf(p.id),v={};
  const nm=String(s.name||'').trim().split(/\s+/),sFirst=nm[0]||'',sLast=nm.slice(1).join(' ');
  const init=(RP().filter(r=>r.pid===p.id&&r.type==='msk1').map(r=>(r.vals||{})['B. Date of this assessment']).filter(Boolean)[0])||'';
  if(k==='faf'){const[pa1,pn]=phoneParts(p.phone),[ca1,cn]=phoneParts(c.phone),[ec1,ecn]=phoneParts('');
    Object.assign(v,{txtCLAIMNO:w.claim,txtworkerslastname:p.last,txtworkersfirstname:p.first,txtworkersareacode:pa1,txtworkerstelephoneno:pn,txtworkersaddress:pa.street,txtworkerscitytown:pa.city,txtworkersprovince:pa.prov,txtworkerspostalcode:pa.postal,
      txtemployersname:w.employer,txtworkerdob:dmy(p.dob),txtworkerdoa:dmy(w.doi),txt1typeofjob:w.job,txt1areasofinjury:w.area,txtemployercontact:w.contact,
      txtD1dateofassessment:dmy(TODAY),cbChealthdes1:'PHYSIO',cbcareyouregistered1:s.wsib?'yes':'',txtwsibproviderno:s.wsib,txtChealthprofessionalname:s.name,txtChealthprofessionaladdress:ca.street||c.address,
      txtChealthprofessionalcitytown:ca.city,txtChealthprofessionalprov:ca.prov,txtChealthprofessionalpostalcocde:ca.postal,txthealthprofessionalareacode:ca1,txthealthprofessionalphoneno:cn});
    const nx=nextVisit(p.id);if(nx)v.txtFdateofnextappointment=dmy(nx.date)}
  else{const[pa1,pn]=phoneParts(p.phone);
    Object.assign(v,{WorkerClaimNumber:w.claim,'A. Last name':p.last,'A. First name':p.first,'A. Date of birth':dmy(p.dob),'A. Date of injury':dmy(w.doi),
      'B. Name':s.name,'B. Profession':s.title||'Physiotherapist','B. WSIB provider ID':s.wsib,'B. Facility name':c.name,'B. Telephone':c.phone,'B. Date of report':dmy(TODAY),
      'B. Address':ca.street||c.address,'B. City/town':ca.city,'B. Province':ca.prov,'B. Postal code':ca.postal,'Regulated health professional last name':sLast,'Regulated health professional first name':sFirst,'Date of this assessment':dmy(TODAY)});
    if(k==='msk1'){const ch=latestChart(p.id,'t1'),f=ch?ch.f:{};
      Object.assign(v,{'A. Address':pa.street,'A. City/town':pa.city,'A. Province':pa.prov,'A. Postal code':pa.postal,'A. Telephone':p.phone,'A. Job title/occupation\r':w.job,'B. Date of this assessment':dmy(vs[vs.length-1]||TODAY),
        'C. History of injury':f.hpc,'C. Describe medical information':f.pmh,'C. Describe current symptoms':[f.pain!==undefined&&f.pain!==''?'Pain '+f.pain+'/10.':'',f.agg?'Worse with '+f.agg+'.':'',f.ease?'Eased by '+f.ease+'.':''].filter(Boolean).join(' '),
        'C. Observation':f.obj,'C. Relevant orthopedic/special testing':f.tests,'C. Occupational diagnosis(es)':f.dx||(p.plan||{}).dx,'E. Recovery and return-to-work goals':f.goals||(p.plan||{}).goals})}
    else{const from=init?init.split('/').reverse().join('-'):(vs[0]||''),n=vs.filter(d=>d>=from).length,ch=latestChart(p.id);
      Object.assign(v,{'A. Date of initial assessment':init||dmy(vs[0]),'A. Number of sessions provided in block':n?String(n):'','B. Date of last treatment session':dmy(vs[vs.length-1]),'C. Provide details':ch?[ch.f.s,ch.f.a].filter(Boolean).join(' '):''});
      if(k==='msk3'){const t1=latestChart(p.id,'t1');if(t1)v['C. Occupational diagnosis(es)']=t1.f.dx||''}}}
  const vals={},pre=[];for(const n in v){if(v[n]){vals[n]=String(v[n]);pre.push(n)}}return{vals,pre}}

ACT.newReport_=ACT.newReport;
ACT.newReport=el=>{const k=el.dataset.k;if(k==='letter')return ACT.newReport_(el);
  const p=PT(el.dataset.p),nx=nextVisit(p.id),me_=ST(D.me),by=me_&&me_.bookable?D.me:((nx||{}).stid||D.staff.find(s=>s.bookable).id);
  if(!(p.wsib&&p.wsib.claim)&&k!=='faf'&&!el.dataset.ok)return askYes('No WSIB claim number yet','There\u2019s no claim number in the work injury details. You can add it later on the form itself.','Start the form anyway',()=>ACT.newReport({dataset:{p:p.id,k,ok:1}}));
  const{vals,pre}=wsibPrefill(k,p,by),vs=visitsOf(p.id);
  const r={id:'r'+uid(),pid:p.id,type:k,status:'draft',at:nowStamp(),by,f:{},vals,pre,due:RTYPES[k].due?addBiz(vs[vs.length-1]||TODAY,2):''};
  RP().push(r);audit('Started '+RTYPES[k].name,p.id);save();render();openWsib(r)};

async function openWsib(r){let spec;try{spec=await wsibSpec(r.type)}catch(e){return toast(e.message)}
  UI.drawer=['report',r.id];const lock=r.status!=='draft',t=RTYPES[r.type],W=WFORM[r.type],vals=r.vals||(r.vals={}),pre=new Set(r.pre||[]);
  const multiOn={};spec.fields.forEach(f=>{if(f.t!=='text'){(multiOn[f.n]=multiOn[f.n]||new Set()).add(f.on)}});
  const el=f=>{const v=vals[f.n]||'',st=`left:${f.x}%;top:${f.y}%;width:${f.w}%;height:${f.h}%`,lab=esc(f.tip||f.n);
    if(f.t==='text'){const big=f.multi||f.h>3.2;return big?`<textarea class="wff${pre.has(f.n)?' pre':''}" data-n="${esc(f.n)}" style="${st}" aria-label="${lab}" ${f.ml?`maxlength="${f.ml}"`:''} ${lock?'readonly':''}>${esc(v)}</textarea>`
      :`<input class="wff${pre.has(f.n)?' pre':''}" data-n="${esc(f.n)}" style="${st}" aria-label="${lab}" value="${esc(v)}" ${f.ml?`maxlength="${f.ml}"`:''} ${lock?'readonly':''}>`}
    return`<button type="button" class="wfc${v&&v===f.on?' on':''}" data-n="${esc(f.n)}" data-on="${esc(f.on)}" style="${st}" aria-label="${lab}${multiOn[f.n].size>1?': '+esc(f.on):''}" aria-pressed="${v&&v===f.on?'true':'false'}" ${lock?'disabled':''}></button>`};
  let o=$('#wform');if(!o){o=document.createElement('div');o.id='wform';document.body.appendChild(o)}
  o.innerHTML=`<div class="wfbar"><div class="grow"><b>${esc(t.name)}</b> <span class="tag ${(RSTAT[r.status]||RSTAT.draft)[1]}">${(RSTAT[r.status]||RSTAT.draft)[0]}</span> <span class="sub">${esc(pname(PT(r.pid)))}</span>
     <div class="hint" style="margin:2px 0 0">${lock?`Signed by ${esc(stName(r.signedBy||r.by))} on ${fmtD(r.signedAt)}.`:'Type right on the form. <span class="wfkey">Yellow</span> boxes were filled in for you: check them.'} ${esc(W.note)}</div></div>
    ${lock?`<button class="btn p" data-act="wsibPDF" data-r="${r.id}">Download PDF</button>${r.type==='faf'?`<button class="btn" data-act="reportEmail" data-r="${r.id}">${r.emailedAt?'Email again':'Email to patient'}</button>`:''}${r.status==='signed'?`<button class="btn" data-act="reportMark" data-r="${r.id}" data-s="${W.after}">${W.after==='given'?'Mark given':'Mark submitted'}</button>`:''}${r.status==='submitted'?`<button class="btn" data-act="reportMark" data-r="${r.id}" data-s="paid">Mark paid</button>`:''}`
      :`<button class="btn p" data-act="wsibSign" data-r="${r.id}">Sign and download</button><button class="btn" data-act="wsibSave" data-r="${r.id}">Save draft</button><button class="btn d" data-act="reportDel" data-r="${r.id}">Delete draft</button>`}
    <button class="btn" data-act="wsibClose">Close</button></div>
   <div class="wfpages">${W.pages.map(pg=>`<div class="wfpage"><img src="${WSIB_DIR}${r.type}-${pg}.jpg" alt="${esc(t.name)}, page ${pg}" loading="lazy">${spec.fields.filter(f=>f.p===pg-1).map(el).join('')}</div>`).join('')}</div>`;
  o.classList.add('on');document.body.style.overflow='hidden';o.scrollTop=0;
  o.oninput=e=>{const x=e.target.closest('.wff');if(!x)return;vals[x.dataset.n]=x.value;x.classList.remove('pre');o.querySelectorAll('.wff').forEach(y=>{if(y!==x&&y.dataset.n===x.dataset.n)y.value=x.value});r._dirty=1};
  o.onclick=e=>{const b=e.target.closest('.wfc');if(!b||b.disabled)return;const n=b.dataset.n,on=b.dataset.on,cur=vals[n]||'';vals[n]=cur===on?'':on;
    o.querySelectorAll('.wfc').forEach(y=>{if(y.dataset.n===n){const a=vals[n]&&y.dataset.on===vals[n];y.classList.toggle('on',!!a);y.setAttribute('aria-pressed',a?'true':'false')}});r._dirty=1}}
ACT.openReport_=ACT.openReport;
ACT.openReport=el=>{const r=RPT(el.dataset.r);if(r&&r.type!=='letter')return openWsib(r);ACT.openReport_(el)};
const _reopen=openReport;openReport=r=>r&&r.type!=='letter'?openWsib(r):_reopen(r);
ACT.wsibClose=()=>{const o=$('#wform');const r=UI.drawer&&RPT(UI.drawer[1]);if(r&&r._dirty&&r.status==='draft'){delete r._dirty;save();toast('Draft saved')}if(o)o.classList.remove('on');document.body.style.overflow='';UI.drawer=null;render()};
ACT.wsibSave=el=>{const r=RPT(el.dataset.r);delete r._dirty;save();toast('Draft saved')};
ACT.reportMark=el=>{const r=RPT(el.dataset.r),s=el.dataset.s;r.status=s;r[s+'At']=TODAY;audit('Marked '+RTYPES[r.type].name+' '+(RSTAT[s]||[s])[0].toLowerCase(),r.pid);save();if($('#wform.on'))openWsib(r);else{ACT.closeDrawer();render()}};
ACT.wsibSign=async el=>{const r=RPT(el.dataset.r),spec=await wsibSpec(r.type),s=ST(r.by)||{};
  if(r.by!==D.me&&D.role!=='admin')return toast('Only '+stName(r.by)+' can sign this form');
  const v=r.vals;spec.fields.forEach(f=>{if(/signature/i.test(f.n)&&!/^Signature-english$/.test(f.n)&&f.t==='text')v[f.n]=s.name||'';
    if(f.t==='text'&&(/^(E\. Date|Date1|Date - \d)$/.test(f.n)))v[f.n]=dMy(TODAY);
    if(f.t==='text'&&f.n==='txthealthprofessionalsigdate')v[f.n]=dmy(TODAY);
    if(f.t!=='text'&&/submitting this form electronically/i.test(f.tip))v[f.n]=f.on});
  r.status='signed';r.signedAt=TODAY;r.signedBy=D.me;if(r.fee==null&&(D.clinic.formFees||{})[r.type]!=null)r.fee=D.clinic.formFees[r.type];delete r._dirty;audit('Signed '+RTYPES[r.type].name,r.pid);save();await wsibPDF(r);openWsib(r)};
ACT.wsibPDF=el=>wsibPDF(RPT(el.dataset.r));
async function wsibPDF(r,mode){try{await loadScript('vendor/pdf-lib.min.js?v=1.17.1')}catch(e){return toast(e.message)}
  const{PDFDocument,PDFName,PDFTextField}=window.PDFLib;
  const spec=await wsibSpec(r.type),big={};spec.fields.forEach(f=>{if(f.t==='text'){const h=f.h*7.92;big[f.n]={big:f.multi||f.h>3.2,h}}});
  const doc=await PDFDocument.load(await (await fetch(WSIB_DIR+r.type+'.pdf')).arrayBuffer()),form=doc.getForm();
  const clean=s=>String(s).replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g,'');
  for(const[n,v]of Object.entries(r.vals||{})){let f;try{f=form.getField(n)}catch(e){continue}
    if(f instanceof PDFTextField){let t=clean(v);const ml=f.getMaxLength();if(ml&&t.length>ml)t=t.slice(0,ml);const sp=big[n];
      // WSIB's own text settings use a font name the PDF library can't read, so set a plain 9 pt Helvetica
      try{f.acroField.setDefaultAppearance(`/Helv ${sp&&sp.h<11?8:9} Tf 0 g`);if(sp&&sp.big)f.enableMultiline();f.setText(t)}catch(e){try{f.setText(t)}catch(e2){}}}
    else{try{f.defaultUpdateAppearances()}catch(e){}  // redraw ticks without the form's unembedded font
      const af=f.acroField,want=v?PDFName.of(v).toString():'';af.dict.set(PDFName.of('V'),v?PDFName.of(v):PDFName.of('Off'));
      af.getWidgets().forEach(w=>{const on=w.getOnValue();w.setAppearanceState(on&&want&&on.toString()===want?on:PDFName.of('Off'))})}}
  if(r.status!=='draft'){try{const h=form.getTextField('SignatureA');h.setText('')}catch(e){}}  // FAF's red 'type your name and upload' hint
  // the clinician's signature picture, on the right of each of their signature lines
  const sg=(ST(r.by)||{}).sig;
  if(sg&&r.status!=='draft'){try{const png=await doc.embedPng(sg),pages=doc.getPages();
    spec.fields.filter(f=>f.t==='text'&&/signature/i.test(f.n)&&f.n!=='Signature-english').forEach(f=>{const pg=pages[f.p],W=pg.getWidth(),H=pg.getHeight(),fx=f.x/100*W,fw=f.w/100*W,fy=H-(f.y+f.h)/100*H,fh=f.h/100*H;
      const h=Math.min(30,Math.max(fh+8,18)),w=Math.min(fw*0.45,h*png.width/png.height);pg.drawImage(png,{x:fx+fw-w-4,y:fy+1,width:w,height:h})})}catch(e){}}
  if(mode==='b64'){const by=await doc.save();let bin='';for(let i=0;i<by.length;i+=0x8000)bin+=String.fromCharCode.apply(null,by.subarray(i,i+0x8000));return btoa(bin)}
  const bytes=await doc.save(),a=document.createElement('a'),p=PT(r.pid);
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));a.download=reportFileName(r);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}

// ================= Signatures: a clinician's own picture, printed on what they sign =================
// Upload a photo or scan; we drop the white background, trim it and keep a small PNG.
function sigFromFile(file){return new Promise((res,rej)=>{if(!/^image\/(png|jpe?g|webp|heic|heif)$/i.test(file.type)&&!/\.(png|jpe?g|webp)$/i.test(file.name))return rej(new Error('Use a photo or scan: PNG or JPG'));
  const url=URL.createObjectURL(file),im=new Image();im.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('That picture could not be opened'))};
  im.onload=()=>{URL.revokeObjectURL(url);const sc=Math.min(1,900/im.width,400/im.height),w=Math.max(1,Math.round(im.width*sc)),h=Math.max(1,Math.round(im.height*sc));
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(im,0,0,w,h);const d=x.getImageData(0,0,w,h),px=d.data;
    let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let i=0;i<w;i++){const k=(y*w+i)*4,l=(px[k]*299+px[k+1]*587+px[k+2]*114)/1000;
      if(l>200||px[k+3]<40){px[k+3]=0}else{px[k]=Math.min(px[k],70);px[k+1]=Math.min(px[k+1],70);px[k+2]=Math.min(px[k+2],90);px[k+3]=Math.min(255,Math.round((230-l)*2));if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y}}
    if(x1<0)return rej(new Error('No signature found in that picture. Sign in dark ink on white paper.'));
    x.putImageData(d,0,0);const pad=6,cw=Math.min(w,x1-x0+1+pad*2),ch=Math.min(h,y1-y0+1+pad*2),o=document.createElement('canvas'),s2=Math.min(1,600/cw,160/ch);
    o.width=Math.round(cw*s2);o.height=Math.round(ch*s2);o.getContext('2d').drawImage(c,Math.max(0,x0-pad),Math.max(0,y0-pad),cw,ch,0,0,o.width,o.height);
    const out=o.toDataURL('image/png');if(out.length>200000)return rej(new Error('That picture is too detailed. Try a plain photo of the signature only.'));res(out)};im.src=url})}
function sigCard(s,own){return`<div class="card"><h3>Signature</h3><p class="sub" style="margin:-4px 0 10px">${own?'Printed on letters and WSIB forms you sign.':'Printed on letters and WSIB forms '+esc(s.name)+' signs.'} Sign in dark ink on white paper, then take a photo or scan.</p>
  ${s.sig?`<div class="sigbox"><img src="${esc(s.sig)}" alt="Signature of ${esc(s.name)}"></div>`:'<p class="sub">No signature yet. Letters and forms show the typed name only.</p>'}
  <div class="bar" style="margin:10px 0 0"><label class="btn ${s.sig?'':'p'}" style="margin:0">${s.sig?'Replace':'Upload signature'}<input type="file" accept="image/png,image/jpeg,image/webp" data-act="sigUpload" data-s="${s.id}" data-own="${own?1:''}" style="display:none"></label>${s.sig?`<button class="btn d" data-act="sigRemove" data-s="${s.id}" data-own="${own?1:''}">Remove</button>`:''}</div></div>`}
ACT.sigUpload=async el=>{const f=el.files&&el.files[0];el.value='';if(!f)return;const s=ST(el.dataset.s);if(!s)return;
  if(!(el.dataset.own&&s.id===D.me)&&D.role!=='admin')return toast('Only '+s.name+' or an admin can change this signature');
  let sig;try{sig=await sigFromFile(f)}catch(e){return toast(e.message)}
  try{if(el.dataset.own&&s.id===D.me)await selfSave('set_my_signature',{sig},()=>{s.sig=sig});else{s.sig=sig;save()}}catch(e){return toast(e.message)}
  audit('Updated signature of '+s.name);toast('Signature saved');render()};
ACT.sigRemove=el=>{const s=ST(el.dataset.s);if(!s)return;if(!el.dataset.ok)return askYes('Remove this signature?','Letters and forms signed from now on will show the typed name only.','Remove',()=>ACT.sigRemove({dataset:{s:s.id,own:el.dataset.own,ok:1}}),1);
  const done=()=>{delete s.sig};(el.dataset.own&&s.id===D.me?selfSave('set_my_signature',{sig:''},done):Promise.resolve(done())).then(()=>{audit('Removed signature of '+s.name);if(!(el.dataset.own&&s.id===D.me))save();render()}).catch(e=>toast(e.message))};

// ================= Email a signed letter or FAF to the patient, PDF attached =================
async function reportB64(r){return r.type==='letter'?reportPDF(r,'b64'):wsibPDF(r,'b64')}
ACT.reportEmail=async el=>{const r=RPT(el.dataset.r),p=PT(r.pid);if(!p||!p.email)return toast('Add an email address to this patient first');
  const b64=await reportB64(r);if(!b64)return;const t=RTYPES[r.type],first=p.pref||p.first,c=D.clinic||{};
  D.outbox.unshift({id:uid(),at:nowStamp(),ch:'Email',to:p.id,kind:'Report',subject:`Your ${t.name.replace(/ \(FAF\)$/,'').toLowerCase()} from ${c.name}`,
    body:`Hi ${first},\n\nYour ${t.name.toLowerCase()} is attached as a PDF.${r.type==='letter'?' You can forward it to your employer or print it.':' Please give it to your employer.'}\n\nIf anything needs to change, reply to this email or call us${c.phone?' at '+c.phone:''}.\n\nThank you,\n${c.name}`,
    status:'queued',att:{name:reportFileName(r),b64}});
  if(r.status==='signed'){r.status='given';r.givenAt=TODAY}r.emailedAt=TODAY;audit('Emailed '+t.name.toLowerCase()+' to patient',r.pid);save();
  toast(mailOn()?'Emailed to '+p.email+' within a few minutes, with the PDF attached':'Added to the email list for '+p.email+'. It sends once email is switched on.',4500);
  if($('#wform.on'))openWsib(r);else{ACT.closeDrawer();render()}};
function reportFileName(r){return`${RTYPES[r.type].name} - ${pname(PT(r.pid))} - ${r.signedAt||TODAY}`.replace(/[^\w .()-]+/g,'')+'.pdf'}
