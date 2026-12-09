/* patient-facing: booking site, patient portal, self check-in */
UI.pb={};UI.portalPid='pt0';UI.potab='appts';

function brand(){return`<div class="brandbar"><span class="av" style="background:${esc(D.clinic.color)};box-shadow:inset -6px -6px 0 var(--coral)"></span><div class="grow"><b style="font-size:18px">${esc(D.clinic.name)}</b><div class="sub" style="font-size:13.5px">${esc(D.clinic.tagline)}</div></div></div>`}
function pubSlots(stid,date,mins){return freeSlots(stid,date,mins,{online:true})}

VIEW.booking=()=>{
  const B=UI.pb,P=D.clinic.policy;
  const svcs=D.services.filter(v=>v.online&&v.staff.some(s=>ST(s)&&ST(s).online));
  let step=B.done?5:!B.sid?1:!B.stid?2:!B.time?3:4,body='';
  if(step===1){const cats=[...new Set(svcs.map(v=>v.cat))];
    body=`<h2>What would you like to book?</h2>${cats.map(c=>`<h3>${esc(c)}</h3><div class="opts">${svcs.filter(v=>v.cat===c).map(v=>`<button class="opt" data-act="pb" data-k="sid" data-v="${v.id}"><div class="m"><b>${esc(v.name)}</b><span>${esc(v.desc)}</span></div><span style="text-align:right;white-space:nowrap"><b style="color:var(--ink)">${v.price?money(v.price):'Free'}</b>${v.mins} min${v.modes.includes('virtual')?' · video available':''}</span></button>`).join('')}</div>`).join('')}`}
  if(step===2){const v=SV(B.sid),who=v.staff.filter(s=>ST(s).online);
    body=`<h2>Who would you like to see?</h2><div class="opts">${who.length>1?`<button class="opt" data-act="pb" data-k="stid" data-v="any"><span class="av" style="background:var(--mute)">★</span><div class="m"><b>First available</b><span>The soonest opening with anyone who offers this</span></div></button>`:''}
     ${who.map(id=>{const s=ST(id);return`<button class="opt" data-act="pb" data-k="stid" data-v="${id}">${av(s.name,s.color)}<div class="m"><b>${esc(s.name)}</b><span>${esc(s.title)}${s.bio?' · '+esc(s.bio):''}</span></div></button>`}).join('')}</div>
     ${v.modes.length>1?`<h2>How would you like to be seen?</h2><div class="seg">${v.modes.map(m=>`<button class="${(B.mode||v.modes[0])===m?'on':''}" data-act="pbMode" data-v="${m}">${m==='virtual'?'Video visit from home':'In person at the clinic'}</button>`).join('')}</div>`:''}`}
  if(step===3){const v=SV(B.sid),who=B.stid==='any'?v.staff.filter(s=>ST(s).online):[B.stid];
    const days=[...Array(Math.min(P.maxDays,42))].map((_,i)=>addDays(TODAY,i));
    const has=d=>who.some(s=>pubSlots(s,d,v.mins).length);
    if(!B.date||!has(B.date))B.date=days.find(has)||TODAY;
    const map={};who.forEach(s=>pubSlots(s,B.date,v.mins).forEach(t=>{(map[t]=map[t]||[]).push(s)}));
    const ts=Object.keys(map).sort();
    const groups=[['Morning',t=>toMin(t)<720],['Afternoon',t=>toMin(t)>=720&&toMin(t)<1020],['Evening',t=>toMin(t)>=1020]];
    body=`<h2>Pick a day and time</h2><div class="days">${days.map(d=>{const dt=new Date(d+'T12:00'),ok=has(d);return`<button class="${d===B.date?'on':''}" data-act="pb" data-k="date" data-v="${d}" ${ok?'':'disabled style="opacity:.35"'}><small>${DAYS[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${dt.toLocaleDateString('en-CA',{month:'short'})}</small></button>`}).join('')}</div>
     ${groups.map(([l,f])=>{const g=ts.filter(f);return g.length?`<h3>${l}</h3><div class="slots" style="margin-top:6px">${g.map(t=>`<button data-act="pb" data-k="time" data-v="${t}|${map[t][0]}">${fmtT(t)}</button>`).join('')}</div>`:''}).join('')||'<p class="sub">No openings this day.</p>'}
     <div class="note" style="margin-top:18px">Can't find a time that works? <button class="link" data-act="pbWait">Join the waitlist</button> and we'll text you if something opens up.</div>`}
  if(step===4){const v=SV(B.sid),f=D.forms.find(x=>x.id==='f1');
    body=`<div class="next"><div class="m"><b>${esc(v.name)}</b><br>${fmtDL(B.date)} at ${fmtT(B.time)}<br>${esc(stName(B.pr))} · ${B.mode==='virtual'?'Video visit':'In person, '+esc(D.clinic.address)} · ${v.price?money(v.price)+', paid after your visit':'Free'}</div><button class="btn s" data-act="pb" data-k="time" data-v="">Change</button></div>
     <form id="pbf" data-submit="pbSubmit"><div class="seg" style="margin:6px 0 4px"><button type="button" class="${B.returning?'':'on'}" data-act="pbRet" data-v="0">I'm new here</button><button type="button" class="${B.returning?'on':''}" data-act="pbRet" data-v="1">I've been before</button></div>
     ${B.returning?`<div class="row"><div><label for="bE">Email you used before</label><input id="bE" type="email" required autocomplete="email"></div><div><label for="bD">Date of birth</label><input id="bD" type="date" required></div></div><p class="hint">Demo tip: try aarav.patel@example.com</p>`:
     `<div class="row"><div><label for="bF">First name</label><input id="bF" required autocomplete="given-name"></div><div><label for="bL">Last name</label><input id="bL" required autocomplete="family-name"></div></div>
     <div class="row"><div><label for="bE">Email</label><input id="bE" type="email" required autocomplete="email"></div><div><label for="bP">Mobile phone</label><input id="bP" type="tel" required autocomplete="tel"></div><div><label for="bD">Date of birth</label><input id="bD" type="date" required></div></div>
     <label class="chk"><input type="checkbox" id="bSms" checked> Text me reminders</label>
     <h2>Before your first visit</h2>${f.qs.map(q=>`<label for="q_${q.id}">${esc(q.q)}</label>${qInput(q)}`).join('')}
     <h3>Insurance (optional)</h3><div class="row"><div><input id="bIns" placeholder="Insurer, e.g. Sun Life"></div><div><input id="bMem" placeholder="Member / certificate #"></div></div>
     <label class="chk" style="margin-top:16px;align-items:flex-start"><input type="checkbox" id="bC" required> <span>${esc(f.consent)}</span></label>`}
     ${P.cardRequired?`<div class="note">A card is kept on file to hold your booking. In the live version you enter it on a secure payment form here.</div>`:''}
     <div class="note" style="margin-top:12px">${esc(P.text)}</div>
     <div class="bar"><button class="btn p big" type="submit">Confirm booking</button></div></form>`}
  if(step===5){const a=B.done;body=`<div class="card" style="text-align:center;padding:34px"><div class="av" style="background:var(--ok);margin:0 auto 12px;width:56px;height:56px;font-size:26px">✓</div><h2 style="margin:0">You're booked, ${esc(PT(a.pid).first)}</h2>
    <p>${esc(SV(a.sid).name)} with ${esc(stName(a.stid))}<br><b>${fmtDL(a.date)} at ${fmtT(a.start)}</b><br>${a.mode==='virtual'?'Video visit: your secure link is in your email':esc(D.clinic.address)}</p>
    <p class="sub">We've emailed your confirmation. You'll get a reminder ${D.notif.reminder.emailHrs} hours before. Change or cancel anytime in your patient portal.</p>
    <div class="bar" style="justify-content:center"><button class="btn" data-act="pbAgain">Book another</button><button class="btn" data-act="toPortal" data-p="${a.pid}">Open patient portal</button><button class="btn p" data-act="toSched" data-d="${a.date}">Staff view: see it on the schedule</button></div></div>`}
  const labels=['Service','Practitioner','Time','Your details'];
  return`<div class="pub"><p class="hint" style="margin:0">Patient view · this is the booking page on ${esc(site())}</p>${brand()}
   ${step<5?`<div class="steps">${labels.map((l,i)=>`<span class="${i+1<step?'done':i+1===step?'on':''}">${l}</span>`).join('')}</div>${step>1?'<button class="btn s" data-act="pbBack" style="margin-top:8px">‹ Back</button>':''}`:''}${body}</div>`;
};
function qInput(q,val){const id='q_'+q.id;
  if(q.t==='long')return`<textarea id="${id}">${esc(val||'')}</textarea>`;
  if(q.t==='choice')return`<select id="${id}">${q.o.map(o=>`<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  if(q.t==='scale')return`<input id="${id}" type="number" min="0" max="10" value="${esc(val||5)}">`;
  if(q.t==='yesno')return`<select id="${id}"><option>No</option><option ${val==='Yes'?'selected':''}>Yes</option></select>`;
  return`<input id="${id}" value="${esc(val||'')}">`}
ACT.pb=el=>{const B=UI.pb,k=el.dataset.k,v=el.dataset.v;
  if(k==='sid'){UI.pb={sid:v,mode:SV(v).modes[0]};const who=SV(v).staff.filter(s=>ST(s).online);if(who.length===1)UI.pb.stid=who[0]}
  else if(k==='stid')B.stid=v;
  else if(k==='date'){B.date=v;delete B.time}
  else if(k==='time'){if(!v)delete B.time;else{const[t,s]=v.split('|');B.time=t;B.pr=s}}
  render();window.scrollTo(0,0)};
ACT.pbMode=el=>{UI.pb.mode=el.dataset.v;render()};
ACT.pbRet=el=>{UI.pb.returning=el.dataset.v==='1';render()};
ACT.pbBack=()=>{const B=UI.pb;if(B.time)delete B.time;else if(B.stid&&SV(B.sid).staff.filter(s=>ST(s).online).length>1){delete B.stid;delete B.date}else UI.pb={};render()};
ACT.pbAgain=()=>{UI.pb={};render()};
ACT.toSched=el=>{UI.sched.date=el.dataset.d;UI.sched.view='day';UI.schedScrolled=false;location.hash='schedule'};
ACT.toPortal=el=>{UI.portalPid=el.dataset.p;UI.potab='appts';location.hash='portal'};
ACT.pbWait=()=>{const B=UI.pb;drawer('Join the waitlist',`<p class="sub">${esc(SV(B.sid).name)}${B.stid&&B.stid!=='any'?' with '+esc(stName(B.stid)):''}</p>
  <div class="row"><div><label for="wE">Email</label><input id="wE" type="email"></div><div><label for="wTm">Best time</label><select id="wTm"><option>any</option><option>morning</option><option>afternoon</option><option>evening</option></select></div></div>
  <label>Days that work</label><div class="chips">${[1,2,3,4,5,6].map(d=>`<label class="chk" style="margin:0 10px 0 0"><input type="checkbox" class="wD" value="${d}" checked> ${DAYS[d]}</label>`).join('')}</div><p class="hint">Demo: use an existing patient email such as emily.tremblay@example.com</p>`,
  `<button class="btn p" data-act="pbWaitSave">Join waitlist</button>`)};
ACT.pbWaitSave=()=>{const p=D.patients.find(x=>x.email.toLowerCase()===$('#wE').value.trim().toLowerCase());if(!p)return toast('We could not find that email. New patients: please book a first visit.');
  const B=UI.pb;D.waitlist.push({id:uid(),pid:p.id,sid:B.sid,stid:B.stid||'any',days:$$('.wD:checked').map(x=>+x.value),time:$('#wTm').value,until:addDays(TODAY,30),note:'Joined online',notified:''});save();ACT.closeDrawer();toast("You're on the waitlist. We'll text you if a spot opens.")};
ACT.pbSubmit=()=>{
  const B=UI.pb,v=SV(B.sid);
  if(!pubSlots(B.pr,B.date,v.mins).includes(B.time)){toast('Sorry, that time was just taken. Please pick another.');delete B.time;return render()}
  let p;const email=$('#bE').value.trim().toLowerCase();
  if(B.returning){p=D.patients.find(x=>x.email.toLowerCase()===email);if(!p)return toast('We could not find that email. Try again or choose "I’m new here".')}
  else{p=D.patients.find(x=>x.email.toLowerCase()===email);
    if(!p){if(!D.clinic.policy.newPatientsOnline)return toast('Please call the clinic to book your first visit.');
      p={id:uid(),first:$('#bF').value.trim(),last:$('#bL').value.trim(),pref:'',dob:$('#bD').value,sex:'',email,phone:$('#bP').value.trim(),address:'',emerg:'',alert:'',tags:[],remind:{email:true,sms:$('#bSms').checked},card:'',created:TODAY,plan:null,files:[],family:''};D.patients.push(p)}
    const f=D.forms.find(x=>x.id==='f1'),a={};f.qs.forEach(q=>a[q.id]=$('#q_'+q.id).value);
    D.responses=D.responses.filter(r=>!(r.pid===p.id&&r.fid==='f1'&&r.status!=='complete'));D.responses.push({id:uid(),pid:p.id,fid:'f1',status:'complete',sent:TODAY,done:TODAY,a});
    if($('#bIns').value.trim())D.policies.push({id:uid(),pid:p.id,insurer:$('#bIns').value.trim(),plan:'',member:$('#bMem').value.trim(),holder:'Self',coverage:80,max:500,direct:false})}
  const ap={id:uid(),pid:p.id,sid:B.sid,stid:B.pr,date:B.date,start:B.time,mode:B.mode||v.modes[0],room:'',status:'booked',inv:'',notes:'',via:'online',created:TODAY,grp:''};
  if(ap.mode!=='virtual'&&v.room){const r=freeRoom(ap.date,ap.start,v.mins);ap.room=r?r.id:''}
  D.appts.push(ap);send('Confirmation','Email',p.id,fillTpl(D.notif.tpl.confirm,ap));if(p.remind.sms&&D.notif.confirm.sms)send('Confirmation','SMS',p.id,fillTpl(D.notif.tpl.sms,ap));
  if(B.sid==='v4'&&!D.responses.some(r=>r.pid===p.id&&r.fid==='f2'))D.responses.push({id:uid(),pid:p.id,fid:'f2',status:'sent',sent:TODAY,done:'',a:{}});
  D.audit.unshift({at:nowStamp(),who:'Patient (online booking)',what:'Booked online',pid:p.id});
  save();UI.pb={done:ap};render();window.scrollTo(0,0)};

/* ---------- patient portal ---------- */
VIEW.portal=()=>{
  const p=PT(UI.portalPid)||D.patients[0];UI.portalPid=p.id;
  const up=D.appts.filter(a=>a.pid===p.id&&a.status==='booked'&&a.date>=TODAY).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  const past=D.appts.filter(a=>a.pid===p.id&&a.status==='arrived').sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start)).slice(0,6);
  const forms=D.responses.filter(r=>r.pid===p.id&&r.status!=='complete');
  const tabs=[['appts','Appointments'],['forms','Forms'+(forms.length?' ('+forms.length+')':'')],['receipts','Receipts'],['msgs','Messages'],['pkgs','Packages'],['profile','My details']];
  let body='';
  if(UI.potab==='appts'){
    if(UI.prs){const a=AP(UI.prs.aid),v=SV(a.sid);if(!UI.prs.date)UI.prs.date=TODAY;
      const days=[...Array(21)].map((_,i)=>addDays(TODAY,i)),sl=freeSlots(a.stid,UI.prs.date,v.mins,{online:true,ignore:a.id});
      body=`<h2>Pick a new time</h2><p class="sub">${esc(v.name)} with ${esc(stName(a.stid))} · now ${fmtD(a.date)} ${fmtT(a.start)}</p>
       <div class="days" style="margin-top:12px">${days.map(d=>{const ok=freeSlots(a.stid,d,v.mins,{online:true,ignore:a.id}).length;const dt=new Date(d+'T12:00');return`<button class="${d===UI.prs.date?'on':''}" data-act="prsDay" data-v="${d}" ${ok?'':'disabled style="opacity:.35"'}><small>${DAYS[dt.getDay()]}</small><b>${dt.getDate()}</b><small>${dt.toLocaleDateString('en-CA',{month:'short'})}</small></button>`}).join('')}</div>
       <div class="slots">${sl.map(t=>`<button data-act="prsPick" data-v="${t}">${fmtT(t)}</button>`).join('')||'<p class="sub">No openings this day.</p>'}</div><div class="bar"><button class="btn" data-act="prsCancel">Keep my current time</button></div>`}
    else body=`<div class="bar"><h2 class="grow" style="margin:0">Upcoming</h2><button class="btn p" data-act="go" data-r="booking">Book a visit</button></div>
     <div class="list">${up.map(a=>{const hrs=(new Date(a.date+'T'+a.start)-new Date())/36e5,late=hrs<D.clinic.policy.cancelHrs;
      return`<div class="item"><div class="m"><b>${fmtDL(a.date)} at ${fmtT(a.start)}</b><small>${esc(SV(a.sid).name)} · ${esc(stName(a.stid))} · ${a.mode==='virtual'?'Video visit':'In person'}</small>${late?`<small style="color:var(--warn)">Less than ${D.clinic.policy.cancelHrs} hours away: please call to change it.</small>`:''}</div>
       ${VIDEO_ON&&a.mode==='virtual'&&a.date===TODAY?`<button class="btn s p" data-act="ptJoin">Join video</button>`:''}${late?'':`<button class="btn s" data-act="prsStart" data-a="${a.id}">Reschedule</button><button class="btn s d" data-act="ptCancel" data-a="${a.id}">Cancel</button>`}</div>`}).join('')||'<div class="empty card">Nothing booked.</div>'}</div>
     <h2>Past visits</h2><div class="list">${past.map(a=>`<div class="item"><div class="m"><b>${fmtD(a.date)}</b><small>${esc(SV(a.sid).name)} · ${esc(stName(a.stid))}</small></div></div>`).join('')||'<p class="sub">None yet.</p>'}</div>`}
  if(UI.potab==='forms')body=forms.map(r=>{const f=D.forms.find(x=>x.id===r.fid);return`<div class="card" style="margin-bottom:12px"><h3>${esc(f.name)}</h3><form data-submit="ptForm" data-r="${r.id}">${f.qs.map(q=>`<label for="q_${q.id}">${esc(q.q)}</label>${qInput(q)}`).join('')}<label class="chk" style="margin-top:14px;align-items:flex-start"><input type="checkbox" required> <span>${esc(f.consent)}</span></label><div class="bar"><button class="btn p" type="submit">Submit form</button></div></form></div>`}).join('')||'<div class="empty card">All your forms are done.</div>';
  if(UI.potab==='receipts'){const l=D.invoices.filter(i=>i.pid===p.id).sort((a,b)=>b.date.localeCompare(a.date));const bal=ptBalance(p.id);
    body=`${bal>0?`<div class="next"><div class="m">You have a balance of <b>${money(bal)}</b>.</div><button class="btn p" data-act="ptPay">Pay now</button></div>`:''}<table class="stack"><thead><tr><th>Date</th><th>Receipt</th><th>For</th><th class="n">Total</th><th></th></tr></thead><tbody>${l.map(i=>`<tr><td>${fmtD(i.date)}</td><td>${esc(i.num)}</td><td>${esc(i.items.map(x=>x.desc.replace(/ · .*/,'')).join(', '))}</td><td class="n">${money(i.total)}</td><td><button class="btn s" data-act="ptReceipt" data-i="${i.id}">View</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">No receipts yet.</td></tr>'}</tbody></table><p class="hint">Download receipts here to submit to your insurer.</p>`}
  if(UI.potab==='msgs'){const ms=D.messages.filter(m=>m.pid===p.id).sort((a,b)=>a.at.localeCompare(b.at));
    body=`<div class="card" style="padding:0;overflow:hidden"><div class="bubbles">${ms.map(m=>`<div class="bub ${m.from==='patient'?'me':''}">${esc(m.text)}<small>${m.from==='patient'?'You':esc(D.clinic.name)} · ${esc(m.at)}</small></div>`).join('')||'<p class="sub">Send the clinic a secure message.</p>'}</div><div class="compose"><input id="ptMsg" placeholder="Message the clinic" data-enter="ptSend"><button class="btn p" data-act="ptSend">Send</button></div></div>`}
  if(UI.potab==='pkgs'){const l=D.ppk.filter(x=>x.pid===p.id);body=l.map(x=>`<div class="item"><div class="m"><b>${esc(PKG(x.kid).name)}</b><small>${x.left} visits left · expires ${fmtD(x.exp)}</small></div></div>`).join('')||'<div class="empty card">No packages. Ask at the front desk about package savings.</div>'}
  if(UI.potab==='profile')body=`<div class="card"><div class="row"><div><label for="ppE">Email</label><input id="ppE" value="${esc(p.email)}"></div><div><label for="ppP">Mobile</label><input id="ppP" value="${esc(p.phone)}"></div></div><label for="ppA">Address</label><input id="ppA" value="${esc(p.address)}"><label for="ppM">Emergency contact</label><input id="ppM" value="${esc(p.emerg)}">
    <label>Reminders</label><label class="chk"><input type="checkbox" id="ppRE" ${p.remind.email?'checked':''}> Email</label><label class="chk"><input type="checkbox" id="ppRS" ${p.remind.sms?'checked':''}> Text message</label><div class="bar"><button class="btn p" data-act="ptSave">Save</button></div></div>`;
  return`<div class="pub"><p class="hint" style="margin:0">Patient view · what patients see after signing in</p>${brand()}
   <div class="bar"><span class="grow"><b style="font-size:20px">Hi ${esc(p.pref||p.first)}</b></span><label class="sub" for="pps" style="margin:0">Demo: signed in as</label><select id="pps" data-act="portalAs" style="width:auto">${ptOptions(p.id)}</select></div>
   <div class="tabs">${tabs.map(([k,l])=>`<button class="${UI.potab===k?'on':''}" data-act="potab" data-v="${k}">${l}</button>`).join('')}</div>${body}</div>`;
};
ACT.portalAs=el=>{UI.portalPid=el.value;UI.prs=null;render()};
ACT.potab=el=>{UI.potab=el.dataset.v;UI.prs=null;render()};
ACT.prsStart=el=>{UI.prs={aid:el.dataset.a};render()};
ACT.prsDay=el=>{UI.prs.date=el.dataset.v;render()};
ACT.prsCancel=()=>{UI.prs=null;render()};
ACT.prsPick=el=>{const a=AP(UI.prs.aid);a.date=UI.prs.date;a.start=el.dataset.v;const v=SV(a.sid);if(a.mode!=='virtual'&&v.room){const r=freeRoom(a.date,a.start,v.mins,a.id);a.room=r?r.id:''}
  send('Rescheduled','Email',a.pid,fillTpl('Your {service} is now {date} at {time} with {practitioner}.',a));D.audit.unshift({at:nowStamp(),who:'Patient (portal)',what:'Rescheduled online',pid:a.pid});UI.prs=null;save();render();toast('Your appointment has been moved')};
ACT.ptCancel=el=>{const a=AP(el.dataset.a);drawer('Cancel this visit?',`<p>${esc(SV(a.sid).name)}<br>${fmtDL(a.date)} at ${fmtT(a.start)}</p>`,`<button class="btn p" data-act="ptDoCancel" data-a="${a.id}">Yes, cancel</button><button class="btn" data-act="closeDrawer">Keep it</button>`)};
ACT.ptDoCancel=el=>{const a=AP(el.dataset.a);a.status='cancelled';a.cancel='Cancelled by patient online';D.audit.unshift({at:nowStamp(),who:'Patient (portal)',what:'Cancelled online',pid:a.pid});save();ACT.closeDrawer();render();
  const m=waitMatches(a.date,a.start,SV(a.sid).mins,a.stid);toast(m.length?'Cancelled. '+m.length+' waitlisted patients can be offered this spot (staff view).':'Your visit has been cancelled')};
ACT.ptJoin=()=>toast('In the live version this opens the secure video room');
ACT.ptPay=()=>toast('In the live version this opens a secure card payment page');
ACT.ptReceipt=el=>{const i=INV(el.dataset.i);drawer('Receipt',`<pre>${esc(receiptText(i))}</pre>`,`<button class="btn p" data-act="copyReceipt" data-i="${i.id}">Copy</button>`)};
ACT.ptSend=()=>{const t=$('#ptMsg').value.trim();if(!t)return;D.messages.push({id:uid(),pid:UI.portalPid,from:'patient',text:t,at:nowStamp(),read:false});save();render();toast('Sent. The clinic will reply here.')};
ACT.ptSave=()=>{const p=PT(UI.portalPid);Object.assign(p,{email:$('#ppE').value.trim(),phone:$('#ppP').value.trim(),address:$('#ppA').value,emerg:$('#ppM').value,remind:{email:$('#ppRE').checked,sms:$('#ppRS').checked}});D.audit.unshift({at:nowStamp(),who:'Patient (portal)',what:'Updated own details',pid:p.id});save();toast('Details saved')};
ACT.ptForm=el=>{const r=D.responses.find(x=>x.id===el.dataset.r),f=D.forms.find(x=>x.id===r.fid);const ans={};f.qs.forEach(q=>ans[q.id]=$('#q_'+q.id).value);saveAnswers(r,ans);r.status='complete';r.done=TODAY;save();render();toast('Thank you, your form is submitted')};

/* ---------- self check-in ---------- */
VIEW.checkin=()=>{
  const r=UI.ci;
  return`<div class="pub" style="max-width:560px"><p class="hint" style="margin:0">Patient view · tablet at the front desk</p>${brand()}
   ${r&&r.ok?`<div class="card" style="text-align:center;padding:34px"><div class="av" style="background:var(--ok);margin:0 auto 12px;width:64px;height:64px;font-size:30px">✓</div><h1>Thanks, ${esc(r.name)}</h1><p>You're checked in for ${fmtT(r.time)} with ${esc(r.with)}.<br>Please have a seat, we'll be right with you.</p>${r.forms?`<div class="note warn">Your intake form isn't finished yet. You can complete it on this tablet while you wait.</div>`:''}<button class="btn big" data-act="ciReset" style="margin-top:12px">Done</button></div>`:
   `<div class="card"><h1>Welcome! Check in here</h1><p class="sub">Enter your last name and date of birth.</p>
    <form data-submit="ciGo"><label for="ciL">Last name</label><input id="ciL" required autocomplete="off"><label for="ciD">Date of birth</label><input id="ciD" type="date" required>
    ${r&&r.err?`<div class="note warn" style="margin-top:12px">${esc(r.err)}</div>`:''}<div class="bar"><button class="btn p big" type="submit" style="width:100%">Check in</button></div></form>
    <p class="hint">Demo: patients with a visit today: ${D.appts.filter(a=>a.date===TODAY&&a.status==='booked').slice(0,3).map(a=>{const p=PT(a.pid);return esc(p.last)+' / '+esc(p.dob)}).join(' · ')||'none left today'}</p></div>`}</div>`;
};
ACT.ciGo=()=>{const l=$('#ciL').value.trim().toLowerCase(),d=$('#ciD').value;
  const p=D.patients.find(x=>x.last.toLowerCase()===l&&x.dob===d);
  const a=p&&D.appts.filter(x=>x.pid===p.id&&x.date===TODAY&&x.status==='booked').sort((x,y)=>x.start.localeCompare(y.start))[0];
  if(!a){UI.ci={err:'We couldn’t find a visit today with those details. Please see the front desk.'};return render()}
  a.status='arrived';a.arrivedAt=nowStamp();D.audit.unshift({at:nowStamp(),who:'Patient (self check-in)',what:'Checked in',pid:p.id});save();
  UI.ci={ok:1,name:p.pref||p.first,time:a.start,with:stName(a.stid),forms:D.responses.some(r=>r.pid===p.id&&r.status!=='complete')};render()};
ACT.ciReset=()=>{UI.ci=null;render()};
