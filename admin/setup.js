/* setup: clinic, staff, services, rooms, templates, forms, notifications, security */
UI.stab='clinic';
var getPath=(o,p)=>p.split('.').reduce((x,k)=>x==null?x:x[k],o);
function setPath(o,p,v){const ks=p.split('.'),last=ks.pop();const t=ks.reduce((x,k)=>(x[k]=x[k]&&typeof x[k]==='object'?x[k]:{}),o);t[last]=v}

VIEW.setup=()=>{
  if(!can('setup'))return'<h1>Setup</h1><div class="note">Only admins can change clinic setup. Switch role at the top to see it.</div>';
  const tabs=[['clinic','Clinic & booking rules'],['staff','Staff & hours'],['services','Services'],['rooms','Rooms'],['templates','Chart templates'],['forms','Intake forms'],['notif','Reminders & notifications'],['security','Permissions & audit'],['data','Data']];
  return`<h1>Setup</h1><p class="sub">Changes apply right away to the schedule, online booking and reminders.</p>
   <div class="tabs">${tabs.map(([k,l])=>`<button class="${UI.stab===k?'on':''}" data-act="stab" data-v="${k}">${l}</button>`).join('')}</div>${STAB[UI.stab]()}`;
};
ACT.stab=el=>{UI.stab=el.dataset.v;render()};
var STAB={};
const inp=(path,type,extra)=>`<input ${type?`type="${type}"`:''} data-path="${path}${type==='number'?'|n':''}" value="${esc(getPath(D,path))}" ${extra||''}>`;
const chk=(path,label)=>`<label class="chk"><input type="checkbox" data-path="${path}|b" ${getPath(D,path)?'checked':''}> ${label}</label>`;
// looks: one choice styles the admin, the online booking page and the emails
var LOOKS={"clinic": {"name": "Clinic classic", "acc": "#3f766d", "page": "#f1f1f2", "side": "#ffffff", "hi": "#4f857c", "note": "Plain and familiar, like Jane"}, "soft": {"name": "Soft green", "acc": "#2b6a55", "page": "#f6f8f6", "side": "#eef4f0", "hi": "#3a8a5f", "note": "Light and friendly, in between Simple and Bold"}, "simple": {"name": "Simple", "acc": "#2f5d50", "page": "#fafaf8", "side": "#ffffff", "hi": "#3d7a5a", "note": "White and clean, one quiet colour"}, "bold": {"name": "Bold welcome", "acc": "#1f5c4b", "page": "#f4f2ee", "side": "#1f3d35", "hi": "#e8b04b", "note": "Deep green welcome, friendly and clear"}, "classic": {"name": "Classic blue", "acc": "#1f47c8", "page": "#f3f6fa", "side": "#12306b", "hi": "#5a9e2f", "note": "The original look"}, "warm": {"name": "Warm sand", "note": "Cream, terracotta and soft brown", "acc": "#b4562f", "page": "#fbf7f1", "side": "#3d2b22", "hi": "#7a9a5f"}, "sage": {"name": "Sage garden", "note": "Cream and sage green", "acc": "#467556", "page": "#f7f5ee", "side": "#2a3d31", "hi": "#6a9f4e"}, "teal": {"name": "Calm teal", "note": "Cream and deep teal", "acc": "#246f6d", "page": "#fbf8f3", "side": "#1f4a49", "hi": "#4f9a6a"}};
ACT.setLook=el=>{const k=el.dataset.v;if(!LOOKS[k])return;D.clinic.look=k;D.clinic.color=LOOKS[k].acc;UI.lookOpen=false;save();render();toast(LOOKS[k].name+': admin, booking page and emails updated')};
// the look picker stays folded to one line until someone wants to change it
const lookCard=()=>{const cur=D.clinic.look||'clinic',L=LOOKS[cur]||LOOKS.clinic,sw=l=>`<span class="lsw"><i style="background:${l.side}"></i><i style="background:${l.page}"></i><i style="background:${l.acc}"></i><i style="background:${l.hi}"></i></span>`;
 if(!UI.lookOpen)return`<div class="card lookmini" style="margin-bottom:16px"><div class="lmrow">${sw(L)}<div><b>Look: ${esc(L.name)}</b><small class="sub" style="display:block">Admin, booking page and patient emails</small></div><button class="btn s" data-act="lookOpen" aria-expanded="false">Change look</button></div></div>`;
 return`<div class="card" style="margin-bottom:16px"><div class="lmrow" style="margin-bottom:6px"><h3 style="margin:0;flex:1">Look</h3><button class="btn s" data-act="lookOpen" aria-expanded="true">Hide</button></div><p class="sub" style="margin-top:0">Changes the admin, your online booking page and the colour of patient emails.</p>
  <div class="lookgrid">${Object.entries(LOOKS).map(([k,l])=>`<button type="button" class="lookopt ${cur===k?'on':''}" data-act="setLook" data-v="${k}" aria-pressed="${cur===k}">
   ${sw(l)}<b>${esc(l.name)}</b><small>${esc(l.note)}</small></button>`).join('')}</div></div>`};
ACT.lookOpen=()=>{UI.lookOpen=!UI.lookOpen;render()};
STAB.clinic=()=>lookCard()+`<div class="grid g2"><div class="card"><h3>Clinic details</h3>
  <label>Clinic name</label>${inp('clinic.name')}<label>Tagline on booking page</label>${inp('clinic.tagline')}
  <div class="row"><div><label>Phone</label>${inp('clinic.phone','tel')}</div><div><label>Email</label>${inp('clinic.email','email')}</div></div>
  <label>Website</label>${inp('clinic.website','text')}<p class="hint">Used for links in emails and on invoices, e.g. virtualphysio.ca</p>
  <label>Address</label>${inp('clinic.address')}<label>Minutes between visits (travel time for home visits)</label>${inp('clinic.policy.buffer','number','min="0" step="5"')}<label>Brand colour</label>${inp('clinic.color','color','style="height:44px;width:90px;padding:4px"')}</div>
 <div class="card"><h3>Online booking rules</h3>
  <div class="row"><div><label>Earliest booking (hours ahead)</label>${inp('clinic.policy.leadHrs','number','min="0"')}</div><div><label>Book up to (days ahead)</label>${inp('clinic.policy.maxDays','number','min="1"')}</div><div><label>Time slots every (min)</label>${inp('clinic.policy.slotStep','number','min="5" step="5"')}</div></div>
  <div class="row"><div><label for="rsm">New assessment needed after (months without a visit)</label><input id="rsm" type="number" min="0" max="60" data-path="clinic.policy.reassessMonths|n" value="${esc(D.clinic.policy.reassessMonths??6)}"><p class="hint" style="margin:4px 0 0">Returning patients past this can't book a follow-up online and are offered a new assessment. 0 = never.</p></div></div>
  ${chk('clinic.policy.accounts','Patient accounts: patients can sign in with an emailed link to see their visits, download receipts and book again')}
  ${chk('clinic.policy.selfManage','Let patients change or cancel their appointment online (button in their emails, up to the cancellation cutoff)')}${chk('clinic.policy.showPrices','Show prices on the online booking page')}${chk('clinic.policy.newPatientsOnline','New patients can book online')}${chk('clinic.policy.cardRequired','Ask for a card on file when booking online')}
  <h3>Cancellation policy</h3><div class="row"><div><label>Notice needed (hours)</label>${inp('clinic.policy.cancelHrs','number','min="0"')}</div><div><label>Late cancel fee ($)</label>${inp('clinic.policy.lateFee','number','min="0"')}</div><div><label>No-show fee ($)</label>${inp('clinic.policy.noShowFee','number','min="0"')}</div></div>
  <label>Policy shown to patients</label><textarea data-path="clinic.policy.text">${esc(D.clinic.policy.text)}</textarea></div>
 <div class="card"><h3>Add booking to your website</h3><p class="sub">Put this button on ${esc(site())}. It opens the booking page.</p><pre>&lt;a href="https://virtualphysio.ca/book" class="book-btn"&gt;Book online&lt;/a&gt;</pre><button class="btn s" data-act="copyEmbed">Copy code</button></div>
 <div class="card"><h3>Calendar sync</h3><p class="sub">Each practitioner can subscribe to their schedule in Google Calendar or Apple Calendar. Patient names are hidden in the feed for privacy.</p>${D.staff.filter(s=>s.bookable).map(s=>`<p style="margin:6px 0">${esc(s.name)} <button class="link" data-act="copyIcal" data-s="${s.id}">Copy calendar link</button></p>`).join('')}</div></div>`;
ACT.copyEmbed=()=>copyText('<a href="https://'+site()+'/book" class="book-btn">Book online</a>');
ACT.copyIcal=el=>copyText('https://'+site()+'/cal/'+el.dataset.s+'-'+uid()+'.ics');

STAB.staff=()=>{if(!UI.staffUsers&&!UI.suLoading&&window.SYNC&&SYNC.staffUsers){UI.suLoading=true;SYNC.staffUsers().then(l=>{UI.staffUsers=l;UI.suLoading=false;if(UI.stab==='staff')render()})}
 // one person at a time: pick from the list instead of scrolling through everyone
 const act=D.staff.filter(x=>!x.archived),arch=D.staff.filter(x=>x.archived);const cur=D.staff.find(x=>x.id===UI.staffSel)||D.staff.find(x=>x.id===D.me)||act[0];UI.staffSel=cur&&cur.id;
 const role=x=>x.access==='frontdesk'?'Front desk':cap(x.access);
 return`<div class="card" style="margin-bottom:14px;padding:14px 16px"><div class="bar" style="margin:0;flex-wrap:wrap"><label for="stSel" style="margin:0">Staff member</label><select id="stSel" data-act="staffSel" style="width:auto;min-width:240px;font-weight:600">${[...act,...(cur&&cur.archived?[cur]:[])].map(x=>`<option value="${x.id}" ${x.id===UI.staffSel?'selected':''} data-stname="${x.id}">${esc(x.name)}</option>`).join('')}</select>
   <span class="sub">${act.length} people · ${act.filter(x=>x.bookable).length} see patients</span><span class="grow"></span><button class="btn" data-act="addStaff">Add staff member</button></div>
   <div class="chips" style="margin:10px 0 0">${act.map(x=>`<button class="chip ${x.id===UI.staffSel?'on':''}" data-act="staffSel" data-v="${x.id}"><span class="dot" style="background:${esc(x.color)}"></span> <span data-stname="${x.id}">${esc(x.name)}</span> <small style="opacity:.7">${role(x)}</small></button>`).join('')}</div>
   <p class="hint" style="margin:8px 0 0">Hours set here decide what patients can book online.</p>${arch.length?`<details style="margin-top:8px"><summary class="sub" style="cursor:pointer">Archived staff (${arch.length})</summary><div class="chips" style="margin-top:6px">${arch.map(x=>`<button class="chip ${x.id===UI.staffSel?'on':''}" data-act="staffSel" data-v="${x.id}">${esc(x.name)} <small style="opacity:.7">archived</small></button>`).join('')}</div></details>`:''}</div>
 ${D.staff.filter(x=>x.id===UI.staffSel).map(s=>{const svN=D.services.filter(v=>v.staff.includes(s.id)).length;return`<div class="card" style="margin-bottom:14px"><div class="bar" style="margin:0 0 6px">${av(s.name,s.color)}<h3 class="grow" style="margin:0" data-stname="${s.id}">${esc(s.name)}</h3><span class="tag">${s.access==='frontdesk'?'Front desk':cap(s.access)}</span>${s.access!=='admin'&&!staffPerm(s,'all')?'<span class="tag t-warn">Own schedule only</span>':''}</div>
  <div class="row"><div><label>Name</label><input data-edit="staff|${s.id}|name" value="${esc(s.name)}"></div><div><label>Title</label><input data-edit="staff|${s.id}|title" value="${esc(s.title)}"></div>${clin(s)?`<div><label>College registration #</label><input data-edit="staff|${s.id}|reg" value="${esc(s.reg)}" placeholder="Printed on receipts"></div><div><label>WSIB provider ID</label><input data-edit="staff|${s.id}|wsib" value="${esc(s.wsib||'')}" placeholder="For WSIB forms"></div>`:''}</div>
  <div class="row"><div><label>Email</label><input type="email" data-edit="staff|${s.id}|email" value="${esc(s.email)}">${s.bookable?`<label class="chk" style="margin-top:6px;font-weight:500"><input type="checkbox" data-edit="staff|${s.id}|notify|b" ${s.notify!==false?'checked':''}> Email them when their bookings change</label>`:''}</div><div><label>Access</label><select data-act="setAccess" data-s="${s.id}" ${s.id===D.me?'disabled title="You cannot change your own access"':''}>${['admin','practitioner','frontdesk','billing'].map(r=>`<option value="${r}" ${r===s.access?'selected':''}>${r==='frontdesk'?'Front desk':cap(r)}</option>`).join('')}</select></div><div><label>Calendar colour</label><input type="color" data-edit="staff|${s.id}|color" value="${esc(s.color)}" style="height:42px;padding:3px"></div></div>
  ${loginBlock(s)}
  <label class="chk"><input type="checkbox" data-edit="staff|${s.id}|bookable|b" ${s.bookable?'checked':''}> Sees patients (has a schedule)</label>
  ${s.bookable?`
  ${sec('st_hours_'+s.id,'Weekly hours',hoursSummary(s.shifts),`<table class="stack"><thead><tr><th>Day</th><th>Works</th><th>Start</th><th>End</th><th>Break from</th><th>Break to</th></tr></thead><tbody>${[1,2,3,4,5,6,0].map(d=>{const h=s.shifts[d];return`<tr><td><b>${DAYS[d]}</b></td><td><input type="checkbox" data-act="shiftOn" data-s="${s.id}" data-d="${d}" ${h?'checked':''}></td>
   ${h?['s','e','bs','be'].map(k=>`<td><select data-act="shiftSet" data-s="${s.id}" data-d="${d}" data-k="${k}">${k[0]==='b'?'<option value="">None</option>':''}${timeOptions(h[k],'06:00','22:00')}</select></td>`).join(''):'<td colspan="4" class="sub">Off</td>'}</tr>`}).join('')}</tbody></table>`)}
  ${sec('st_off_'+s.id,'Time off',offSummary(s.off),`<div class="chips">${s.off.map(d=>`<span class="chip">${fmtD(d)} <button class="link" data-act="delOff" data-s="${s.id}" data-d="${d}" aria-label="Remove">✕</button></span>`).join('')||'<span class="sub">None</span>'}</div><div class="bar"><input type="date" id="off_${s.id}" style="width:auto"><button class="btn s" data-act="addOff" data-s="${s.id}">Add day off</button></div>`)}
  ${sec('st_svc_'+s.id,'Treatments offered',svN+' treatment'+(svN===1?'':'s'),`<div class="msgrid">${D.services.map(v=>`<label class="chk"><input type="checkbox" data-act="svStaff" data-v="${v.id}" data-s="${s.id}" ${v.staff.includes(s.id)?'checked':''}> <span>${esc(v.name)} <small class="sub">${esc(v.cat||'')}</small></span></label>`).join('')}</div>`)}
  ${sec('st_book_'+s.id,'Booking page',s.online?'Shown online':'Not shown online',`${s.bookable?`<label class="chk"><input type="checkbox" data-edit="staff|${s.id}|online|b" ${s.online?'checked':''}> Shown on online booking</label>`:''}
  ${s.bookable&&s.online?`<label>Photo on booking page</label><div class="bar" style="margin:0">${s.photo?`<img src="${esc(s.photo)}" alt="" style="width:64px;height:70px;object-fit:cover;border-radius:10px">`:av(s.name,s.color)}<label class="btn s" style="margin:0">${s.photo?'Change photo':'Upload photo'}<input type="file" accept="image/*" data-act="staffPhoto" data-s="${s.id}" style="display:none"></label>${s.photo?`<button class="btn s d" data-act="staffPhotoDel" data-s="${s.id}">Remove</button>`:''}<span class="hint">A friendly head-and-shoulders photo works best.</span></div>
  <label>Bio on booking page</label><textarea data-edit="staff|${s.id}|bio">${esc(s.bio)}</textarea>`:''}`)}`:''}
  ${clin(s)&&typeof sigCard==='function'?sec('st_sig_'+s.id,'Signature',s.sig?'Added':'Not added',sigCard(s,s.id===D.me).replace(/^<div class="card"><h3>Signature<\/h3>/,'<div>')):''}
  ${staffEndHTML(s)}
</div>`}).join('')}`};
/* ---------- remove a staff member: delete if they never saw a patient, otherwise archive (records keep their name) ---------- */
function staffRefs(id){return D.appts.filter(a=>a.stid===id).length+D.charts.filter(c=>c.by===id).length+(D.reports||[]).filter(r=>r.by===id||r.signedBy===id).length+D.waitlist.filter(w=>w.stid===id).length}
function staffEndHTML(s){if(s.id===D.me)return'';const n=staffRefs(s.id);
  if(s.archived)return`<div class="note" style="margin-top:14px"><b>Archived.</b> Not on the schedule, online booking or staff lists, and can't sign in. Past appointments and notes keep their name.<div class="bar" style="margin:8px 0 0"><button class="btn s" data-act="staffRestore" data-s="${s.id}">Restore</button></div></div>`;
  return`<div class="bar" style="margin:16px 0 0;padding-top:12px;border-top:1px solid var(--line)"><span class="sub grow">${n?`Has ${n} appointment${n===1?'':'s'} or note${n===1?'':'s'} on record, so they can be archived but not deleted.`:'No appointments or notes on record.'}</span>
   ${n?`<button class="btn s d" data-act="staffArchive" data-s="${s.id}">Archive staff member</button>`:`<button class="btn s d" data-act="staffDelete" data-s="${s.id}">Delete staff member</button>`}</div>`}
async function staffSignOff(s){const u=(UI.staffUsers||[]).find(x=>x.staff_id===s.id);if(!u||!window.SYNC||!SYNC.access)return true;
  try{await SYNC.access({action:'remove',staff_id:s.id});UI.staffUsers=null;return true}catch(e){toast("Couldn't remove their sign-in: "+e.message,6000);return false}}
ACT.staffArchive=el=>{const s=ST(el.dataset.s);if(!s)return;askYes('Archive '+s.name+'?',s.name+' will be taken off the schedule, online booking and staff lists, and their sign-in will be removed. Their past appointments, notes and receipts stay on record. You can restore them later.','Archive',async()=>{
  if(D.appts.some(a=>a.stid===s.id&&a.date>=TODAY&&a.status==='booked'))return toast(s.name+' still has upcoming booked visits. Move or cancel those first.',6000);
  if(!await staffSignOff(s))return;s.archived=true;s.bookable=false;s.online=false;audit('Archived staff member '+s.name);UI.staffSel=D.me;UI.topDirty=true;save();render();toast(s.name+' archived')},true)};
ACT.staffRestore=el=>{const s=ST(el.dataset.s);if(!s)return;s.archived=false;audit('Restored staff member '+s.name);UI.topDirty=true;save();render();toast(s.name+' restored. Tick “Sees patients” and invite them again if they need it.',6000)};
ACT.staffDelete=el=>{const s=ST(el.dataset.s);if(!s||staffRefs(s.id))return;askYes('Delete '+s.name+'?',s.name+' will be removed from your staff list'+((UI.staffUsers||[]).some(x=>x.staff_id===s.id)?' and their sign-in removed':'')+'. This can\u2019t be undone.','Delete',async()=>{
  if(!await staffSignOff(s))return;D.services.forEach(v=>{v.staff=(v.staff||[]).filter(x=>x!==s.id)});D.staff=D.staff.filter(x=>x.id!==s.id);
  audit('Deleted staff member '+s.name);UI.staffSel=D.me;UI.topDirty=true;save();render();toast(s.name+' deleted')},true)};
var clin=s=>s.access==='admin'||s.access==='practitioner';
ACT.setAccess=async el=>{const s=ST(el.dataset.s),old=s.access;s.access=el.value;
  // reception and billing staff don't see patients: no schedule, not on online booking (unless they have booked visits)
  if(!clin(s)&&!D.appts.some(a=>a.stid===s.id&&a.date>=TODAY&&a.status==='booked')){s.bookable=false;s.online=false;if(/physio|therap/i.test(s.title||''))s.title=s.access==='billing'?'Billing':'Reception'}
  save();UI.topDirty=true;
  const u=(UI.staffUsers||[]).find(x=>x.staff_id===s.id);if(!u){render();return toast('Access saved')}
  try{await SYNC.access({action:'setrole',staff_id:s.id,role:s.access});audit('Changed access for '+s.name+' to '+s.access);UI.staffUsers=null;render();toast('Access updated')}catch(e){s.access=old;save();render();toast(e.message)}};
function loginBlock(s){const u=(UI.staffUsers||[]).find(x=>x.staff_id===s.id);
  if(!UI.staffUsers)return'<p class="hint">Checking sign-in access…</p>';
  if(u)return`<div class="note" style="margin-top:10px">Signs in as <b>${esc(u.email||'')}</b> · ${u.role==='frontdesk'?'Front desk':cap(u.role)} access ${s.id===D.me?'(this is you)':`<button class="link" data-act="accessRemove" data-s="${s.id}" style="margin-left:8px">Remove sign-in</button>`}</div>`;
  return`<div class="note" style="margin-top:10px">No sign-in yet. Add their email above, then <button class="link" data-act="accessInvite" data-s="${s.id}">send a sign-in invite</button>.</div>`}
ACT.accessInvite=async el=>{const s=ST(el.dataset.s);if(!s.email)return toast('Add their email first');el.disabled=true;
  try{const r=await SYNC.access({action:'invite',email:s.email,staff_id:s.id,role:s.access});UI.staffUsers=null;render();toast(r.message||'Invite sent to '+s.email)}catch(e){el.disabled=false;toast(e.message)}};
ACT.accessRemove=el=>{const s=ST(el.dataset.s);drawer('Remove sign-in?',`<p>${esc(s.name)} will be signed out and can no longer open the clinic system. Their profile, schedule and past notes stay.</p>`,`<button class="btn p" data-act="doAccessRemove" data-s="${s.id}">Remove sign-in</button><button class="btn" data-act="closeDrawer">Cancel</button>`)};
ACT.doAccessRemove=async el=>{el.disabled=true;try{await SYNC.access({action:'remove',staff_id:el.dataset.s});audit('Removed sign-in for '+stName(el.dataset.s));UI.staffUsers=null;ACT.closeDrawer();render();toast('Sign-in removed')}catch(e){el.disabled=false;toast(e.message)}};
ACT.staffPhoto=el=>{const f=el.files&&el.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const W=360,sc=Math.min(1,W/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*sc);c.height=Math.round(im.height*sc);c.getContext('2d').drawImage(im,0,0,c.width,c.height);ST(el.dataset.s).photo=c.toDataURL('image/jpeg',0.82);save();render();toast('Photo saved')};im.onerror=()=>toast('That file is not a picture we can read');im.src=r.result};r.readAsDataURL(f)};
ACT.staffPhotoDel=el=>{delete ST(el.dataset.s).photo;save();render()};
ACT.staffPane=el=>{UI.staffPane=el.dataset.v;render()};
ACT.staffSel=el=>{UI.staffSel=el.dataset.v||el.value;render();scrollTo({top:0})};
ACT.addStaff=()=>{const nid=uid();UI.staffSel=nid;D.staff.push({id:nid,name:'New staff member',title:'Physiotherapist',reg:'',access:'practitioner',color:'#b86b00',bookable:true,online:true,email:'',bio:'',shifts:{1:{s:'09:00',e:'17:00',bs:'12:00',be:'12:30'}},off:[]});D.services.filter(v=>v.cat==='Physiotherapy').forEach(v=>v.staff.push(nid));save();render();toast('Added. Check which services they offer in the Services tab.')};
ACT.shiftOn=el=>{const s=ST(el.dataset.s),d=el.dataset.d;if(el.checked)s.shifts[d]={s:'09:00',e:'17:00',bs:'12:00',be:'12:30'};else delete s.shifts[d];save();render()};
ACT.shiftSet=el=>{const h=ST(el.dataset.s).shifts[el.dataset.d];h[el.dataset.k]=el.value;if(el.dataset.k==='bs'&&!el.value)h.be='';if(toMin(h.e)<=toMin(h.s)){toast('End must be after start');h.e=toT(toMin(h.s)+60)}save();render()};
ACT.addOff=el=>{const v=$('#off_'+el.dataset.s).value;if(!v)return toast('Pick a date');const s=ST(el.dataset.s);if(!s.off.includes(v))s.off.push(v);s.off.sort();const n=D.appts.filter(a=>a.stid===s.id&&a.date===v&&a.status==='booked').length;save();render();toast(n?`Day off added. ${n} booked visits that day need rescheduling.`:'Day off added')};
ACT.delOff=el=>{const s=ST(el.dataset.s);s.off=s.off.filter(d=>d!==el.dataset.d);save();render()};

// Services: a table grouped by category; each treatment opens in a side panel to edit
const WHO_L={any:['Anyone',''],new:['New patients','t-blue'],returning:['Returning','t-ok']};
STAB.services=()=>{const cats=[...new Set(D.services.map(v=>v.cat||'Other'))].sort((x,y)=>x.localeCompare(y)),q=(UI.svQ||'').toLowerCase();
  const offers=v=>v.staff.map(ST).filter(Boolean),row=v=>{const w=WHO_L[v.who||'any']||WHO_L.any,nx=v.next&&SV(v.next);
    return`<tr class="svrow" data-act="svEdit" data-v="${v.id}" tabindex="0"><td><span class="dot" style="background:${esc(svColor(v))}"></span> <b>${esc(v.name)}</b>${v.desc?`<div class="hint" style="margin:2px 0 0">${esc(v.desc)}</div>`:''}</td>
     <td class="num">${v.mins} min</td><td class="num">${money(v.price)}</td><td><span class="tag ${w[1]}">${w[0]}</span>${nx?`<div class="hint" style="margin:3px 0 0">then ${esc(nx.name)}</div>`:''}</td>
     <td>${offers(v).length?offers(v).map(x=>`<span class="tag" title="${esc(x.name)}"><span class="dot" style="background:${esc(x.color)}"></span> ${esc(x.name.split(' ')[0])}</span>`).join(' '):'<span class="tag t-warn">Nobody yet</span>'}</td>
     <td>${v.online?(offers(v).some(x=>x.online)?'<span class="tag t-ok">Online</span>':'<span class="tag t-warn" title="Tick who offers it">Hidden</span>'):'<span class="tag">Staff only</span>'}</td></tr>`};
  const table=l=>`<div class="tablewrap"><table class="stack svtable"><thead><tr><th>Treatment</th><th class="num">Length</th><th class="num">Price</th><th>Who can book</th><th>Offered by</th><th>Booking page</th></tr></thead><tbody>${l.map(row).join('')}</tbody></table></div>`;
  const found=q?D.services.filter(v=>(v.name+' '+(v.cat||'')).toLowerCase().includes(q)):[];
  return`<div class="bar"><span class="grow sub">Treatments are grouped by category, as on the booking page. Open a category to edit its description and treatments.</span><button class="btn" data-act="svNewCat">Add category</button></div>
  <div class="card" style="margin-bottom:14px;padding:12px 14px"><input id="svQ" data-live="svQ" value="${esc(UI.svQ||'')}" placeholder="Search all treatments" style="max-width:320px"></div>
  ${q?`<div class="card" style="padding:0;overflow:hidden">${found.length?table(found):'<p class="empty" style="padding:16px">No treatments match.</p>'}</div>`:`<div class="card accwrap">${cats.map(c=>{const l=D.services.filter(v=>(v.cat||'Other')===c),on=l.filter(v=>v.online&&offers(v).some(x=>x.online)).length,key='svc_'+c;
    return sec(key,esc(c),`${l.length} treatment${l.length===1?'':'s'} · ${on?on+' on the booking page':'<span style="color:var(--coral)">none on the booking page</span>'}`,`
     <label for="cd_${esc(key)}" style="margin-top:0">Description on the booking page</label><textarea id="cd_${esc(key)}" data-act="catDesc" data-c="${esc(c)}" style="min-height:58px" placeholder="A sentence or two about this kind of care">${esc((D.clinic.cats||{})[c]||'')}</textarea>
     <div class="bar" style="margin:14px 0 6px"><b class="grow">Treatments</b><button class="btn s p" data-act="addService" data-c="${esc(c)}">Add treatment</button></div>
     <div class="card" style="padding:0;overflow:hidden;box-shadow:none">${table(l)}</div>`)}).join('')}</div>`}
  <div class="card" style="margin-top:16px"><div class="bar" style="margin:0"><div class="grow"><b>Schedule colours</b><p class="hint" style="margin:4px 0 0">Each treatment's colour is set in its panel. You can also colour the schedule by payer or by therapist.</p></div>
    <select data-path="clinic.schedColor" style="width:auto"><option value="service" ${colorBy()==='service'?'selected':''}>Colour by treatment</option><option value="payer" ${colorBy()==='payer'?'selected':''}>Colour by payer</option><option value="staff" ${colorBy()==='staff'?'selected':''}>Colour by therapist</option></select></div></div>`};
ACT.svNewCat=()=>{drawer('Add a category',`<label for="ncN" style="margin-top:0">Category name</label><input id="ncN" placeholder="e.g. Massage therapy" maxlength="40"><p class="hint">It appears on the booking page once it has a treatment someone offers.</p>`,`<button class="btn p" data-act="svNewCatGo">Add category and first treatment</button>`)};
ACT.svNewCatGo=()=>{const c=($('#ncN').value||'').trim();if(!c)return toast('Give the category a name');ACT.closeDrawer();(UI.open||(UI.open={}))['svc_'+c]=true;ACT.addService({dataset:{c}})};
ACT.svCat=el=>{UI.svCat=el.dataset.v;render()};
ACT.svEdit=el=>{const v=SV(el.dataset.v);if(!v)return;const used=D.appts.some(a=>a.sid===v.id);
  drawer(esc(v.name),`<div class="row"><div style="grid-column:span 2"><label>Treatment name</label><input data-edit="services|${v.id}|name" value="${esc(v.name)}"></div><div><label>Category</label><input data-edit="services|${v.id}|cat" value="${esc(v.cat)}" list="svCats"><datalist id="svCats">${[...new Set(D.services.map(x=>x.cat))].map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div></div>
   <div class="row"><div><label>Minutes</label><input type="number" step="5" min="5" data-edit="services|${v.id}|mins|n" value="${v.mins}"></div><div><label>Price ($)</label><input type="number" min="0" step="0.01" data-edit="services|${v.id}|price|n" value="${v.price}"></div><div><label>Colour</label><input type="color" class="swatch" data-edit="services|${v.id}|color" value="${svColor(v)}"></div></div>
   <label>Description on booking page</label><input data-edit="services|${v.id}|desc" value="${esc(v.desc)}" placeholder="One line: who it's for">
   <h3 style="margin-top:18px">Online booking</h3>
   <div class="row"><div><label for="svw">Who can book it online</label><select id="svw" data-edit="services|${v.id}|who">${[['any','Anyone'],['new','New patients (assessment)'],['returning','Returning patients (follow-up)']].map(([k,l])=>`<option value="${k}" ${(v.who||'any')===k?'selected':''}>${l}</option>`).join('')}</select></div>
    <div><label for="svn">Follow-up booked after this</label><select id="svn" data-edit="services|${v.id}|next"><option value="">Same treatment</option>${D.services.filter(x=>x.id!==v.id).map(x=>`<option value="${x.id}" ${v.next===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div></div>
   <label class="chk" style="margin-top:10px"><input type="checkbox" data-edit="services|${v.id}|online|b" ${v.online?'checked':''}> Bookable online</label>
   <h3 style="margin-top:18px">Who offers it</h3><div class="msgrid">${D.staff.filter(s=>s.bookable).map(s=>`<label class="chk"><input type="checkbox" data-act="svStaff" data-v="${v.id}" data-s="${s.id}" ${v.staff.includes(s.id)?'checked':''}> ${esc(s.name)}</label>`).join('')||'<span class="sub">No one sees patients yet.</span>'}</div>
   <h3 style="margin-top:18px">Visit</h3><div class="row"><div><label>Visit types</label>${['in-person','in-home','virtual'].map(m=>`<label class="chk"><input type="checkbox" data-act="svMode" data-v="${v.id}" data-m="${m}" ${v.modes.includes(m)?'checked':''}> ${modeLabel(m)}</label>`).join('')}</div>
    <div><label>Chart template</label><select data-edit="services|${v.id}|tpl">${D.templates.map(t=>`<option value="${t.id}" ${t.id===v.tpl?'selected':''}>${esc(t.name)}</option>`).join('')}</select><label class="chk" style="margin-top:10px"><input type="checkbox" data-edit="services|${v.id}|room|b" ${v.room?'checked':''}> Needs a room</label></div></div>`,
   `<button class="btn p" data-act="svDone">Done</button>${used?'<span class="hint">Booked before, so it can\'t be deleted. Untick "Bookable online" to hide it.</span>':`<button class="btn d" data-act="svDel" data-v="${v.id}">Delete treatment</button>`}`,true);UI.pendingRender=true};
ACT.svDone=()=>{ACT.closeDrawer();render()};
ACT.svDel=el=>{const v=SV(el.dataset.v);if(!v||D.appts.some(a=>a.sid===v.id))return;D.services=D.services.filter(x=>x!==v);D.services.forEach(x=>{if(x.next===v.id)x.next=''});audit('Deleted treatment '+v.name);save();ACT.closeDrawer();render();toast('Treatment deleted')};
ACT.addService=el=>{const id=uid(),c=(el&&el.dataset&&el.dataset.c)||'Physiotherapy';(UI.open||(UI.open={}))['svc_'+c]=true;D.services.push({id,name:'New treatment',cat:c,mins:30,price:60,staff:[],modes:['in-person'],online:false,room:false,tpl:'t2',desc:'',who:'any',next:''});save();render();ACT.svEdit({dataset:{v:id}})};
ACT.svStaff=el=>{const v=SV(el.dataset.v),s=el.dataset.s;v.staff=el.checked?[...new Set([...v.staff,s])]:v.staff.filter(x=>x!==s);save()};
ACT.svMode=el=>{const v=SV(el.dataset.v),m=el.dataset.m;v.modes=el.checked?[...new Set([...v.modes,m])]:v.modes.filter(x=>x!==m);if(!v.modes.length){v.modes=[m];el.checked=true;toast('A service needs at least one visit type')}save()};

STAB.rooms=()=>`<div class="bar"><span class="grow sub">In-person visits are given a free room automatically so two people are never booked into the same room.</span><button class="btn" data-act="addRoom">Add room</button></div>
 <table class="stack"><thead><tr><th>Room</th><th>Booked today</th><th></th></tr></thead><tbody>${D.rooms.map(r=>`<tr><td><input data-edit="rooms|${r.id}|name" value="${esc(r.name)}"></td><td>${D.appts.filter(a=>a.room===r.id&&a.date===TODAY&&apLive(a)).length} visits</td><td><button class="btn s d" data-act="delRoom" data-r="${r.id}">Remove</button></td></tr>`).join('')}</tbody></table>`;
ACT.addRoom=()=>{D.rooms.push({id:uid(),name:'New room'});save();render()};
ACT.delRoom=el=>{D.rooms=D.rooms.filter(r=>r.id!==el.dataset.r);save();render()};

STAB.templates=()=>`<div class="grid g2"><div><div class="bar"><h3 class="grow" style="margin:0">Chart templates</h3><button class="btn s" data-act="editTpl" data-t="">New template</button></div>
  <div class="list">${D.templates.map(t=>`<div class="item"><div class="m"><b>${esc(t.name)}</b><small>${t.fields.length} fields · used by ${D.services.filter(v=>v.tpl===t.id).map(v=>esc(v.name)).join(', ')||'no service'}</small></div><button class="btn s" data-act="editTpl" data-t="${t.id}">Edit</button></div>`).join('')}</div></div>
 <div>${phSetupHTML()}</div></div>`;
/* ---------- smart phrases in Setup: every phrase (built-in and the clinic's own), grouped by the box it shows next to ----------
   The first change to a built-in phrase copies all built-ins into the clinic's own list, so each can then be edited, moved or removed. */
function phAll(){const own=D.phrases.map((x,i)=>({...x,i}));if(D.clinic.phMat||D.clinic.phDefOff)return own;
  const out=[...own];Object.entries(PH_DEF).forEach(([c,l])=>l.forEach(([k,t],n)=>{if(!own.some(o=>phCatOf(o)===c&&(o.k.toLowerCase()===k.toLowerCase()||o.t===t)))out.push({k,t,c,b:c+'.'+n})}));return out}
function phBoxName(c){return(PH_BOX.find(b=>b[0]===c)||[])[1]||(c&&c.startsWith('k:')?'Box: '+c.slice(2):'Side panel (any box)')}
function phSetupHTML(){const all=phAll(),groups={};all.forEach(x=>{const c=phCatOf(x);(groups[c]=groups[c]||[]).push(x)});
  const order=[...PH_BOX.map(b=>b[0]),...Object.keys(groups).filter(c=>c&&!PH_BOX.some(b=>b[0]===c)),''];UI.phOpen=UI.phOpen||{};
  const ref=x=>x.b!=null?`data-b="${x.b}"`:`data-i="${x.i}"`;
  const row=x=>`<div class="card" style="margin-bottom:8px;padding:10px 12px"><div class="bar" style="margin:0 0 6px"><input data-act="phraseSet" ${ref(x)} data-k="k" value="${esc(x.k)}" aria-label="Button name" style="max-width:190px">
   <select data-act="phraseSet" ${ref(x)} data-k="c" aria-label="Show next to" style="max-width:200px"><option value="" ${phCatOf(x)?'':'selected'}>Side panel (any box)</option>${PH_BOX.map(([v,n])=>`<option value="${v}" ${phCatOf(x)===v?'selected':''}>${n}</option>`).join('')}${phCatOf(x).startsWith('k:')?`<option selected value="${esc(x.c)}">${esc(phBoxName(x.c))}</option>`:''}</select>
   ${x.b!=null?'<span class="tag" title="Built-in phrase">Built-in</span>':''}<span class="grow"></span><button class="btn s d" data-act="delPhrase" ${ref(x)}>Remove</button></div>
   <textarea data-act="phraseSet" ${ref(x)} data-k="t" style="min-height:48px" aria-label="Phrase text">${esc(x.t)}</textarea></div>`;
  return`<div class="bar"><h3 class="grow" style="margin:0">Smart phrases</h3><button class="btn s" data-act="addPhrase">Add phrase</button></div>
   <p class="hint">Each phrase shows next to its box in every chart. Change the name or text, pick another box to move it, or remove it. Therapists can also add phrases from the chart with “+ Add”.</p>
   ${D.clinic.phMat?`<button class="btn s" data-act="phRestore">Put back missing built-in phrases</button>`:`<label class="chk"><input type="checkbox" data-act="phDef" ${D.clinic.phDefOff?'':'checked'}> Show built-in phrases</label>`}
   ${order.filter(c=>groups[c]&&groups[c].length).map(c=>`<details class="phgrp" ${UI.phOpen[c]?'open':''} data-c="${esc(c)}"><summary><b>${esc(phBoxName(c))}</b> <span class="sub">${groups[c].length}</span></summary>${groups[c].map(row).join('')}</details>`).join('')}`}
// copy the built-ins into the clinic's own list (once), then return the clinic-list index for the phrase the button points at
function phReal(el){if(el.dataset.i!=null)return+el.dataset.i;const[c,n]=String(el.dataset.b).split('.'),d=(PH_DEF[c]||[])[+n];if(!d)return-1;
  phAll().filter(x=>x.b!=null).forEach(x=>D.phrases.push({k:x.k,t:x.t,c:x.c}));D.clinic.phMat=true;return D.phrases.findIndex(x=>x.c===c&&x.k===d[0]&&x.t===d[1])}
ACT.addPhrase=()=>{D.phrases.push({k:'New phrase',t:'',c:''});UI.phOpen=UI.phOpen||{};UI.phOpen['']=true;save();render()};
ACT.delPhrase=el=>{const i=phReal(el);if(i>=0)D.phrases.splice(i,1);save();render()};
ACT.phDef=el=>{D.clinic.phDefOff=!el.checked;save();render()};
ACT.phRestore=()=>{let n=0;Object.entries(PH_DEF).forEach(([c,l])=>l.forEach(([k,t])=>{if(!D.phrases.some(o=>phCatOf(o)===c&&(o.k.toLowerCase()===k.toLowerCase()||o.t===t))){D.phrases.push({k,t,c});n++}}));save();render();toast(n?n+' built-in phrases put back':'All built-in phrases are already there')};
ACT.phraseSet=el=>{const wasB=el.dataset.b!=null,i=phReal(el);if(i<0)return;D.phrases[i][el.dataset.k]=el.value;save();if(wasB||el.dataset.k==='c')render()};
var FTYPES={text:'Long text',short:'Short text',scale:'0–10 scale',yesno:'Yes / no',checks:'Checklist'};
ACT.editTpl=el=>{UI.tplEdit=JSON.parse(JSON.stringify(TPL(el.dataset.t)||{id:'',name:'New template',fields:[{k:'s',l:'Subjective',t:'text'}]}));drawTpl()};
function drawTpl(){const t=UI.tplEdit;
  drawer('Chart template',`<label for="tpN">Template name</label><input id="tpN" value="${esc(t.name)}" data-act="tplName">
   <h3>Fields</h3>${t.fields.map((f,i)=>`<div class="card" style="margin-bottom:8px;padding:12px"><div class="row"><div style="grid-column:span 2"><input value="${esc(f.l)}" data-act="tplF" data-i="${i}" data-k="l" aria-label="Field label"></div><div><select data-act="tplF" data-i="${i}" data-k="t">${Object.entries(FTYPES).map(([k,l])=>`<option value="${k}" ${k===f.t?'selected':''}>${l}</option>`).join('')}</select></div></div>
    ${f.t==='checks'?`<input style="margin-top:6px" value="${esc((f.o||[]).join(', '))}" data-act="tplF" data-i="${i}" data-k="o" placeholder="Options, comma separated">`:''}
    <div class="bar" style="margin:6px 0 0"><button class="btn s" data-act="tplMove" data-i="${i}" data-d="-1" ${i?'':'disabled'}>Move up</button><button class="btn s" data-act="tplMove" data-i="${i}" data-d="1" ${i<t.fields.length-1?'':'disabled'}>Move down</button><button class="btn s d" data-act="tplDel" data-i="${i}">Remove</button></div></div>`).join('')}
   <button class="btn" data-act="tplAdd">Add field</button>`,`<button class="btn p" data-act="tplSave">Save template</button>`)}
ACT.tplName=el=>{UI.tplEdit.name=el.value};
ACT.tplF=el=>{const f=UI.tplEdit.fields[+el.dataset.i];if(el.dataset.k==='o')f.o=el.value.split(',').map(s=>s.trim()).filter(Boolean);else f[el.dataset.k]=el.value;if(el.dataset.k==='t'){if(f.t==='checks'&&!f.o)f.o=['Option 1','Option 2'];drawTpl()}};
ACT.tplAdd=()=>{UI.tplEdit.fields.push({k:'f'+uid(),l:'New field',t:'text'});drawTpl()};
ACT.tplDel=el=>{UI.tplEdit.fields.splice(+el.dataset.i,1);drawTpl()};
ACT.tplMove=el=>{const f=UI.tplEdit.fields,i=+el.dataset.i,j=i+ +el.dataset.d;[f[i],f[j]]=[f[j],f[i]];drawTpl()};
ACT.tplSave=()=>{const t=UI.tplEdit;t.name=$('#tpN').value||t.name;if(!t.id){t.id=uid();D.templates.push(t)}else D.templates[D.templates.findIndex(x=>x.id===t.id)]=t;save();ACT.closeDrawer();render();toast('Template saved')};

STAB.forms=()=>`<div class="bar"><span class="grow sub">Sent automatically when a visit is booked. Answers land in the patient file before they arrive.</span><button class="btn" data-act="editForm" data-f="">New form</button></div>
 <div class="list">${D.forms.map(f=>`<div class="item"><div class="m"><b>${esc(f.name)}</b><small>${f.qs.length} questions · sent ${f.when==='first'?'before the first visit':f.when==='every'?'before every visit':'when booking '+esc((SV(f.when.split(':')[1])||{}).name||'a service')} · ${D.responses.filter(r=>r.fid===f.id&&r.status==='complete').length} completed</small></div><button class="btn s" data-act="editForm" data-f="${f.id}">Edit</button></div>`).join('')}</div>`;
var QTYPES={short:'Short answer',long:'Paragraph',choice:'Pick one',scale:'0–10 scale',yesno:'Yes / no'};
ACT.editForm=el=>{UI.formEdit=JSON.parse(JSON.stringify(D.forms.find(f=>f.id===el.dataset.f)||{id:'',name:'New form',when:'first',consent:'',qs:[{id:uid(),q:'Question',t:'short'}]}));drawForm()};
function drawForm(){const f=UI.formEdit;
  drawer('Intake form',`<label for="fmN">Form name</label><input id="fmN" value="${esc(f.name)}" data-act="fmSet" data-k="name">
   <label for="fmW">Send</label><select id="fmW" data-act="fmSet" data-k="when"><option value="first" ${f.when==='first'?'selected':''}>Before a patient's first visit</option><option value="every" ${f.when==='every'?'selected':''}>Before every visit</option>${D.services.map(v=>`<option value="service:${v.id}" ${f.when==='service:'+v.id?'selected':''}>When booking ${esc(v.name)}</option>`).join('')}</select>
   <h3>Questions</h3>${f.qs.map((q,i)=>`<div class="card" style="margin-bottom:8px;padding:12px"><div class="row"><div style="grid-column:span 2"><input value="${esc(q.q)}" data-act="fmQ" data-i="${i}" data-k="q"></div><div><select data-act="fmQ" data-i="${i}" data-k="t">${Object.entries(QTYPES).map(([k,l])=>`<option value="${k}" ${k===q.t?'selected':''}>${l}</option>`).join('')}</select></div></div>
    ${q.t==='choice'?`<input style="margin-top:6px" value="${esc((q.o||[]).join(', '))}" data-act="fmQ" data-i="${i}" data-k="o" placeholder="Choices, comma separated">`:''}<div class="bar" style="margin:6px 0 0"><button class="btn s d" data-act="fmDel" data-i="${i}">Remove</button></div></div>`).join('')}
   <button class="btn" data-act="fmAdd">Add question</button>
   <label for="fmC">Consent the patient signs</label><textarea id="fmC" data-act="fmSet" data-k="consent">${esc(f.consent)}</textarea>`,`<button class="btn p" data-act="fmSave">Save form</button>`)}
ACT.fmSet=el=>{UI.formEdit[el.dataset.k]=el.value};
ACT.fmQ=el=>{const q=UI.formEdit.qs[+el.dataset.i];if(el.dataset.k==='o')q.o=el.value.split(',').map(s=>s.trim()).filter(Boolean);else q[el.dataset.k]=el.value;if(el.dataset.k==='t'){if(q.t==='choice'&&!q.o)q.o=['Option 1','Option 2'];drawForm()}};
ACT.fmAdd=()=>{UI.formEdit.qs.push({id:uid(),q:'New question',t:'short'});drawForm()};
ACT.fmDel=el=>{UI.formEdit.qs.splice(+el.dataset.i,1);drawForm()};
ACT.fmSave=()=>{const f=UI.formEdit;if(!f.id){f.id=uid();D.forms.push(f)}else D.forms[D.forms.findIndex(x=>x.id===f.id)]=f;save();ACT.closeDrawer();render();toast('Form saved')};

/* email sending account: entered here, kept encrypted on the server, never readable by the website */
function mailCard(){const m=D.mail||{},set=m.configured||m.active,adm=D.role==='admin',ed=UI.mailEdit||!set;
  const state=m.error?`<span class="tag t-bad">Stopped</span> ${esc(m.error)}`:set?`<span class="tag t-ok">On</span> Sending from <b>${esc(m.user||'')}</b>${m.lastRun?` · last checked ${esc(m.lastRun)}`:''}`:'<span class="tag">Off</span> No email account connected yet';
  return`<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Email sending account</h3><p style="margin:4px 0 10px">${state}</p>
   ${!adm?'<p class="hint">Only an admin can change the email account.</p>':ed?`
   <p class="hint">Use a Gmail address. In that Google account, turn on 2-Step Verification, then create an app password at <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">myaccount.google.com/apppasswords</a> and paste the 16 letters here. It's stored encrypted and can't be viewed again, only replaced.</p>
   <div class="row"><div><label for="mlU">Gmail address</label><input id="mlU" type="email" autocomplete="off" value="${esc(m.user||D.clinic.email||'')}"></div>
   <div><label for="mlP">App password</label><input id="mlP" type="password" autocomplete="new-password" placeholder="16 letters" spellcheck="false"></div></div>
   <div class="bar" style="margin-top:12px"><button class="btn p" data-act="mailSave">Save and send test email</button>${set?'<button class="btn" data-act="mailCancel">Cancel</button>':''}</div>`
   :`<div class="bar"><button class="btn" data-act="mailTest">Send test email</button><button class="btn" data-act="mailChange">Change email account</button><button class="btn d" data-act="mailOff">Turn off email</button></div>`}</div>`}
ACT.staffEv=el=>{const n=D.notif.staff=D.notif.staff||{};n.ev=n.ev||{};n.ev[el.dataset.w]=n.ev[el.dataset.w]||{};n.ev[el.dataset.w][el.dataset.e]=el.checked;save()};
ACT.mailChange=()=>{UI.mailEdit=true;render()};
ACT.mailCancel=()=>{UI.mailEdit=false;render()};
async function mailTestRun(){const{data,error}=await SYNC.sb.functions.invoke('send-mail',{body:{test:true}});
  let j=data;if(error){try{j=await error.context.json()}catch(e){j={error:error.message}}}
  if(j&&j.ok)return toast('Test email sent to '+((D.mail||{}).user||'your inbox')+'. Check your inbox.');
  toast((j&&(j.error||j.note))||'Test email failed',5000)}
ACT.mailSave=async el=>{const u=$('#mlU').value.trim(),pw=$('#mlP').value.replace(/\s/g,'');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u))return toast('Enter the Gmail address');
  if(pw.length!==16)return toast('The app password is 16 letters (spaces are fine)');
  el.disabled=true;el.textContent='Saving…';
  const{error}=await SYNC.sb.rpc('set_mail_login',{p_user:u,p_pass:pw});
  if(error){el.disabled=false;el.textContent='Save and send test email';return toast(/permission denied|JWT|401/i.test(error.message+(error.code||''))?'You have been signed out. Refresh the page and sign in again, then try once more.':error.message,6000)}
  $('#mlP').value='';D.mail={...(D.mail||{}),user:u,configured:true,error:undefined};UI.mailEdit=false;audit('Changed the email sending account to '+u);render();
  await mailTestRun()};
ACT.mailTest=()=>mailTestRun();
ACT.mailOff=async el=>{if(!(el&&el.dataset&&el.dataset.ok))return askYes('Turn off email?','Confirmations, reminders and receipts will stop until you connect an account again.','Turn off email',()=>ACT.mailOff({dataset:{ok:1}}),1);
  const{error}=await SYNC.sb.rpc('clear_mail_login');if(error)return toast(error.message,5000);
  D.mail={...(D.mail||{}),active:false,configured:false};audit('Turned off email sending');render();toast('Email turned off')};
STAB.notif=()=>{['cancel','noshow'].forEach(k=>{if(!D.notif[k])D.notif[k]={on:true};D.notif.tpl=D.notif.tpl||{};if(!D.notif.tpl[k])D.notif.tpl[k]=TPL_DEF[k]});const N='notif',_n=NOTSENT,row=(k,title,desc,extra,tpls)=>`<div class="card" style="margin-bottom:12px"><label class="chk" style="font-weight:700"><input type="checkbox" data-path="${N}.${k}.on|b" ${D.notif[k].on?'checked':''}> ${title}</label><p class="hint">${desc}</p>${extra||''}${(tpls||[]).map(([t,l])=>`<label>${l}</label><textarea data-path="${N}.tpl.${t}" style="min-height:58px">${esc(D.notif.tpl[t])}</textarea>`).join('')}</div>`;
 return`${_n}${mailCard()}<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Staff notifications</h3>
   <p class="hint">Choose which schedule changes send an email, and to whom. Nobody is emailed about a change they made themselves. Emails show only the time and visit type, never the patient's name or health details.</p>
   <table class="evtable"><thead><tr><th></th><th>Therapist</th><th>Clinic inbox</th></tr></thead><tbody>${Object.entries(STAFF_EV).map(([k,l])=>`<tr><td>${l}</td>${['t','c'].map(w=>`<td><input type="checkbox" aria-label="${l}: ${w==='t'?'therapist':'clinic inbox'}" data-act="staffEv" data-w="${w}" data-e="${k}" ${staffEv(w,k)?'checked':''}></td>`).join('')}</tr>`).join('')}</tbody></table>
   <p class="hint" style="margin-bottom:0">Therapist emails go to the address in Setup › Staff (each person can also be turned off there). Clinic inbox: ${esc(D.clinic.email||(D.mail||{}).user||'the sending Gmail')}.</p></div>
 <p class="sub">Placeholders: {first} {service} {practitioner} {date} {time} {link} {amount} {fee}. Texts go only to patients who allow them.</p>
 ${row('confirm','Booking confirmation','Sent as soon as a visit is booked, by staff or online.',chk('notif.confirm.sms','Also send by text'),[['confirm','Email']])}
 ${row('reminder','Appointment reminders','The biggest cut to no-shows.',`<div class="row"><div><label>Email, hours before</label>${inp('notif.reminder.emailHrs','number','min="1"')}</div><div><label>Text, hours before</label>${inp('notif.reminder.smsHrs','number','min="1"')}</div></div>`,[['reminder','Email'],['sms','Text']])}
 ${row('intake','Unfinished intake form nudge','Sent the day before if the form is still not done.','',[['intake','Email']])}
 ${row('cancel','Cancellation','Sent when staff cancel a visit and leave "Let the patient know" ticked. {fee} adds the late-fee sentence when one is charged.','',[['cancel','Email']])}
 ${row('noshow','Missed appointment','Sent when you mark a no-show and leave "Email the patient" ticked. {fee} adds the missed-visit fee sentence when one is charged.','',[['noshow','Email']])}
 ${row('rebook','Return visit reminder','For patients with no future visit booked.',`<label>Weeks after last visit</label>${inp('notif.rebook.weeks','number','min="1"')}`,[['rebook','Email']])}
 ${row('payment','Payment reminder','For balances still owing.',`<label>Days after the invoice</label>${inp('notif.payment.days','number','min="1"')}`,[['payment','Email']])}
 ${row('review','Review request','Sent once, after a patient’s first checkout. Helps your Google listing.',`<label>Google review link</label>${inp('notif.review.link','url')}`,[['review','Email']])}
 ${row('waitlist','Waitlist alerts','Sent to matching waitlisted patients when a spot opens.','',[['waitlist','Email and text']])}`};
ACT.toggleNotif=el=>{D.notif[el.dataset.k].on=el.checked;save()};

STAB.security=()=>{const log=D.audit.filter(x=>!UI.auditQ||(x.who+x.what+pname(PT(x.pid))).toLowerCase().includes(UI.auditQ.toLowerCase())).slice(0,150);
  const ROLES=[['practitioner','Practitioner'],['frontdesk','Front desk'],['billing','Billing']];
  const fixed=[['See schedule and book','Within what they can see'],['Check in and check out',''],['Clinic setup and staff','Admin only'],['Audit log','Admin only']];
  const tick=(r,k)=>`<input type="checkbox" class="permbox" data-act="permRole" data-r="${r}" data-k="${k}" ${rolePerm(r,k)?'checked':''} aria-label="${esc(PERM_KEYS.find(x=>x[0]===k)[1])}: ${r}">`;
  const people=D.staff.filter(s=>s.access!=='admin'&&!s.archived);
  const pick=(s,k)=>{const v=s.perm&&typeof s.perm[k]==='boolean'?String(s.perm[k]):'';return`<select data-act="permStaff" data-s="${s.id}" data-k="${k}" class="permsel ${v?'set':''}"><option value="" ${v===''?'selected':''}>Role (${rolePerm(s.access,k)?'yes':'no'})</option><option value="true" ${v==='true'?'selected':''}>Yes</option><option value="false" ${v==='false'?'selected':''}>No</option></select>`};
  return`<div class="grid g2"><div class="card"><h3>What each role can do</h3><p class="sub" style="margin-top:0">Tick or untick to change a role. Admin always has everything.</p>
   <div class="tablewrap"><table class="permtable"><thead><tr><th></th><th>Admin</th>${ROLES.map(r=>`<th>${r[1]}</th>`).join('')}</tr></thead><tbody>
   ${PERM_KEYS.map(([k,l,h])=>`<tr><td>${l}${h?`<div class="hint" style="margin:2px 0 0">${h}</div>`:''}</td><td>✓</td>${ROLES.map(r=>`<td>${tick(r[0],k)}</td>`).join('')}</tr>`).join('')}
   ${fixed.map(([l,h])=>`<tr class="fixed"><td>${l}${h?`<div class="hint" style="margin:2px 0 0">${h}</div>`:''}</td><td>✓</td>${ROLES.map(()=>`<td>${l.startsWith('Clinic')||l.startsWith('Audit')?'—':'✓'}</td>`).join('')}</tr>`).join('')}
   </tbody></table></div><p class="hint">Set each person's role in Staff & hours. Changes apply the next time they open or refresh the admin.</p></div>
 <div class="card"><h3>Privacy and security</h3><ul style="margin:0;padding-left:18px"><li>Data stored in Canada (Supabase, Montreal region), encrypted at rest and in transit</li><li>Two-step verification required for every staff sign-in</li><li>Automatic sign-out after 15 minutes without activity</li><li>The permissions above are enforced by the database, not just hidden on screen</li><li>Signed chart notes locked; changes only as addenda. Chart notes, invoices and patients can't be deleted</li><li>Patient record views and changes logged below</li></ul><p class="hint">These support your duties under Ontario's PHIPA and the College's record-keeping standard. Turn on daily backups in Supabase when you move to a paid plan.</p></div></div>
 <div class="card" style="margin-top:16px"><h3>Exceptions for individual people</h3><p class="sub" style="margin-top:0">Override the role for one person, for example a therapist who should only see their own schedule.</p>
   ${people.length?`<div class="tablewrap"><table class="permtable"><thead><tr><th>Person</th>${PERM_KEYS.map(x=>`<th>${x[1]}</th>`).join('')}</tr></thead><tbody>${people.map(s=>`<tr><td><b>${esc(s.name)}</b><div class="hint" style="margin:2px 0 0">${s.access==='frontdesk'?'Front desk':cap(s.access)}</div></td>${PERM_KEYS.map(x=>`<td>${pick(s,x[0])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="empty">Only admins so far.</p>'}</div>
 <h2>Audit log</h2><input placeholder="Filter by person, action or patient" data-live="auditQ" value="${esc(UI.auditQ||'')}" id="auditQ" style="max-width:380px">
 <table class="stack" style="margin-top:10px"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Patient</th></tr></thead><tbody>${log.map(x=>`<tr><td style="white-space:nowrap">${esc(x.at)}</td><td>${esc(x.who)}</td><td>${esc(x.what)}</td><td>${x.pid?esc(pname(PT(x.pid))):'—'}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">Nothing logged.</td></tr>'}</tbody></table>`};

STAB.data=()=>`<div class="grid g2"><div class="card"><h3>Export everything</h3><p class="sub">Copies all clinic data as JSON, for your own records or a move to other software.</p><button class="btn" data-act="exportAll">Copy all data</button></div>
 <div class="card"><h3>Moving from Jane</h3><p class="sub">Export your patients, appointments and invoices from Jane as CSV files and send them over. They'll be imported so you start with your full history.</p></div></div>`;
ACT.exportAll=()=>copyText(JSON.stringify(D,null,1));
ACT._unusedReset=()=>{drawer('Reset sample data?','<p>This replaces everything in this prototype with fresh sample data.</p>','<button class="btn p" data-act="doReset">Reset</button><button class="btn" data-act="closeDrawer">Cancel</button>')};


ACT.catDesc=el=>{D.clinic.cats=D.clinic.cats||{};D.clinic.cats[el.dataset.c]=el.value;save()};

ACT.permRole=el=>{const{r,k}=el.dataset;D.perms=D.perms||{};D.perms[r]={...(D.perms[r]||{}),[k]:el.checked};audit(`Permission "${PERM_KEYS.find(x=>x[0]===k)[1]}" ${el.checked?'given to':'removed from'} ${r==='frontdesk'?'front desk':r}`);save();render();toast('Saved')};
ACT.permStaff=el=>{const s=ST(el.dataset.s),k=el.dataset.k,v=el.value;s.perm={...(s.perm||{})};if(v==='')delete s.perm[k];else s.perm[k]=v==='true';if(!Object.keys(s.perm).length)delete s.perm;
  audit(`Permission "${PERM_KEYS.find(x=>x[0]===k)[1]}" for ${s.name}: ${v===''?'same as role':v==='true'?'yes':'no'}`);save();render();toast('Saved')};
document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.classList&&d.classList.contains('phgrp')){UI.phOpen=UI.phOpen||{};UI.phOpen[d.dataset.c]=d.open}},true);
