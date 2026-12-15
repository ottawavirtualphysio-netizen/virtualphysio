/* comms: messages, automated notifications, waitlist, telehealth */
UI.mtab='inbox';

function convo(pid){
  const p=PT(pid),ms=D.messages.filter(m=>m.pid===pid).sort((a,b)=>a.at.localeCompare(b.at));
  ms.forEach(m=>{if(m.from==='patient')m.read=true});
  return`<div class="conv"><div class="bubbles" id="bubbles">${ms.map(m=>`<div class="bub ${m.from==='clinic'?'me':''}">${m.up?'<span aria-hidden="true">\u{1F4CE} </span>':''}${esc(m.text)}${m.up&&(D.uploads||[]).some(u=>u.id===m.up)?`<br><button class="btn s" style="margin-top:6px" data-act="upOpen" data-u="${esc(m.up)}">Open document</button> <button class="link" data-act="patient" data-p="${m.pid}" data-tab="files">All files</button>`:''}<small>${m.from==='clinic'?esc(m.by||D.clinic.name):esc(pname(p))} · ${esc(m.at)}</small></div>`).join('')||'<p class="sub">No messages yet. Messages are sent through the secure patient portal, not regular email.</p>'}</div>
   <div class="compose"><input id="msgT" placeholder="Write a secure message to ${esc(pname(p))}" data-enter="sendMsg" data-p="${pid}"><button class="btn p" data-act="sendMsg" data-p="${pid}">Send</button></div></div>`;
}
ACT.sendMsg=el=>{const t=$('#msgT').value.trim();if(!t)return;D.messages.push({id:uid(),pid:el.dataset.p,from:'clinic',by:me().name,text:t,at:nowStamp(),read:true});send('Portal message','Email',el.dataset.p,'You have a new secure message from '+D.clinic.name);audit('Sent secure message',el.dataset.p);save();render()};
ACT.msgPatient=el=>{UI.mpid=el.dataset.p;UI.mtab='inbox';if(drawerOpen())ACT.closeDrawer();if(location.hash!=='#messages')location.hash='messages';else render()};
VIEW.messages=()=>{
  const unread=D.messages.filter(m=>m.from==='patient'&&!m.read).length;
  let body='';
  if(UI.mtab==='inbox'){
    const ids=[...new Set(D.messages.slice().sort((a,b)=>b.at.localeCompare(a.at)).map(m=>m.pid))];
    if(UI.mpid&&!ids.includes(UI.mpid))ids.unshift(UI.mpid);
    if(!UI.mpid)UI.mpid=ids[0];
    body=`<div class="msgs"><div class="threads"><div style="padding:10px"><select data-act="newThread"><option value="">New message to…</option>${ptOptions()}</select></div>${ids.map(pid=>{const last=D.messages.filter(m=>m.pid===pid).sort((a,b)=>b.at.localeCompare(a.at))[0],un=D.messages.some(m=>m.pid===pid&&m.from==='patient'&&!m.read);
      return`<button class="${pid===UI.mpid?'on':''}" data-act="thread" data-p="${pid}"><b>${esc(pname(PT(pid)))}</b>${un?' <span class="tag t-bad">New</span>':''}<small>${last?esc(last.text):'New conversation'}</small></button>`}).join('')}</div>
     ${UI.mpid?`<div><div class="bar" style="padding:10px 14px;margin:0;border-bottom:1px solid var(--line)"><b class="grow">${esc(pname(PT(UI.mpid)))}</b><button class="btn s" data-act="patient" data-p="${UI.mpid}">Patient file</button></div>${convo(UI.mpid)}</div>`:'<div class="empty">No conversations.</div>'}</div>`;
    save();
  } else {
    body=`${NOTSENT}<div class="bar"><span class="grow sub">Everything the system will send automatically or on your behalf.</span><button class="btn p" data-act="runReminders">Send due reminders now</button></div>
     <table class="stack"><thead><tr><th>When</th><th>Type</th><th>Channel</th><th>To</th><th>Status</th><th>Message</th></tr></thead><tbody>${D.outbox.slice(0,120).map(o=>`<tr><td style="white-space:nowrap">${esc(o.sentAt||o.at)}</td><td>${esc(o.kind)}</td><td>${esc(o.ch)}</td><td>${o.toStaff?(o.toStaff==='clinic'?'Clinic inbox':'Staff: '+esc(stName(o.toStaff))):esc(pname(PT(o.to)))}</td><td>${outStatus(o)}</td><td>${esc(o.body)}${o.att?`<br><small class="sub">Attachment: ${esc(o.att.name)}</small>`:''}</td></tr>`).join('')||'<tr><td colspan="6" class="empty">Nothing sent yet.</td></tr>'}</tbody></table>`;
  }
  return`<h1>Messages</h1><p class="sub">Secure messages with patients, and the reminders the clinic sends</p>${UI.mtab==='inbox'?'<div class="livenote">Patients read and reply when they sign in on the booking page. We email them a heads-up, never the message itself.</div>':''}
   <div class="tabs"><button class="${UI.mtab==='inbox'?'on':''}" data-act="mtab" data-v="inbox">Conversations${unread?' ('+unread+')':''}</button><button class="${UI.mtab==='out'?'on':''}" data-act="mtab" data-v="out">Sent reminders and notifications</button></div>${body}`;
};
VIEW.messages.after=()=>{const b=$('#bubbles');if(b)b.scrollTop=b.scrollHeight};
ACT.mtab=el=>{UI.mtab=el.dataset.v;render()};
ACT.thread=el=>{UI.mpid=el.dataset.p;render()};
ACT.newThread=el=>{if(el.value){UI.mpid=el.value;render()}};
function outStatus(o){const s=o.status||'queued',t={sent:['t-ok','Sent'],failed:['t-bad','Failed'],skipped:['','Not sent'],hold:['t-warn','Preparing PDF…'],queued:['t-warn',mailOn()&&o.ch==='Email'?'Sending…':'Waiting']}[s]||['',s];
  return`<span class="tag ${t[0]}" title="${esc(o.note||o.toEmail||'')}">${t[1]}</span>${o.note&&s!=='sent'?`<br><small class="sub">${esc(o.note)}</small>`:''}`}
ACT.runReminders=()=>{
  const N=D.notif,now=new Date();let n=0;
  if(N.reminder.on)D.appts.filter(a=>a.status==='booked').forEach(a=>{const h=(new Date(a.date+'T'+a.start)-now)/36e5,p=PT(a.pid);if(h<=0)return;
    if(h<=N.reminder.emailHrs&&!a.remE&&p.remind.email){send('Reminder','Email',a.pid,fillTpl(N.tpl.reminder,a));a.remE=1;n++}
    if(h<=N.reminder.smsHrs&&!a.remS&&p.remind.sms){send('Reminder','SMS',a.pid,fillTpl(N.tpl.sms,a));a.remS=1;n++}});
  if(N.intake.on)D.responses.filter(r=>r.status==='sent').forEach(r=>{const a=D.appts.find(x=>x.pid===r.pid&&x.status==='booked'&&x.date>=TODAY&&x.date<=addDays(TODAY,1));if(a&&!r.nudged){send('Intake reminder','Email',r.pid,fillTpl(N.tpl.intake,a));r.nudged=1;n++}});
  if(N.rebook.on)D.patients.forEach(p=>{const lv=lastVisit(p.id);if(lv&&!nextVisit(p.id)&&lv.date<=addDays(TODAY,-7*N.rebook.weeks)&&!p.rebookSent){send('Return visit reminder','Email',p.id,fillTpl(N.tpl.rebook,{pid:p.id,date:TODAY}),lv.id);p.rebookSent=TODAY;n++}});
  if(N.payment.on)D.invoices.filter(i=>invDue(i)>0&&i.pid&&i.date<=addDays(TODAY,-N.payment.days)&&!i.req).forEach(i=>{send('Payment reminder','Email',i.pid,fillTpl(N.tpl.payment,{pid:i.pid,date:TODAY},{amount:money(invDue(i)),link:site()+'/pay'}));i.req=TODAY;n++});
  save();render();toast(n?n+' reminders sent':'Nothing due right now');
};

/* ---------- waitlist ---------- */
function waitFirstSlot(w){
  const v=SV(w.sid);if(!v)return null;
  for(let i=0;i<21;i++){const d=addDays(TODAY,i);if(d>w.until)break;if(!w.days.includes(dow(d)))continue;
    for(const stid of (w.stid==='any'?v.staff:[w.stid])){const s=freeSlots(stid,d,v.mins,{step:30}).find(t=>w.time==='any'||tod(t)===w.time);if(s)return{d,t:s,stid}}}
  return null;
}
VIEW.waitlist=()=>{
  const list=D.waitlist.filter(w=>w.until>=TODAY);
  return`<div class="bar" style="margin-top:0"><div class="grow"><h1>Waitlist</h1><p class="sub">Patients who want an earlier or specific time. When a visit is cancelled, matching patients can be alerted right away.</p></div><button class="btn p" data-act="editWait" data-w="">Add to waitlist</button></div>
  <label class="chk"><input type="checkbox" data-act="toggleNotif" data-k="waitlist" ${D.notif.waitlist.on?'checked':''}> Offer the waitlist automatically whenever an appointment is cancelled</label>
  <div class="list" style="margin-top:14px">${list.map(w=>{const s=waitFirstSlot(w),v=SV(w.sid);return`<div class="item"><div class="m"><b>${esc(pname(PT(w.pid)))}</b>${w.notified?` <span class="tag t-blue">Alerted ${esc(w.notified)}</span>`:''}<small>${esc(v.name)} · ${w.stid==='any'?'any practitioner':esc(stName(w.stid))} · ${w.days.map(d=>DAYS[d]).join(', ')} · ${w.time==='any'?'any time':w.time} · until ${fmtD(w.until)}${w.note?' · '+esc(w.note):''}</small>
    ${s?`<small style="color:var(--ok)">Open now: ${fmtD(s.d)} at ${fmtT(s.t)} with ${esc(stName(s.stid))}</small>`:'<small>No matching opening yet</small>'}</div>
    <div class="bar" style="margin:0">${s?`<button class="btn s p" data-act="waitBook" data-w="${w.id}" data-d="${s.d}" data-t="${s.t}" data-s="${s.stid}">Book it</button><button class="btn s" data-act="waitOffer" data-w="${w.id}" data-d="${s.d}" data-t="${s.t}" data-s="${s.stid}">Offer by text/email</button>`:''}<button class="btn s" data-act="editWait" data-w="${w.id}">Edit</button><button class="btn s d" data-act="delWait" data-w="${w.id}">Remove</button></div></div>`}).join('')||'<div class="empty card">Nobody is waiting.</div>'}</div>`;
};
ACT.waitOffer=el=>{const w=D.waitlist.find(x=>x.id===el.dataset.w),a={pid:w.pid,sid:w.sid,stid:el.dataset.s,date:el.dataset.d,start:el.dataset.t};send('Waitlist alert','Email',w.pid,fillTpl(D.notif.tpl.waitlist,a));if(PT(w.pid).remind.sms)send('Waitlist alert','SMS',w.pid,fillTpl(D.notif.tpl.waitlist,a));w.notified=nowStamp();save();render();toast('Offer sent')};
ACT.delWait=el=>{const w=D.waitlist.find(x=>x.id===el.dataset.w);D.waitlist=D.waitlist.filter(x=>x.id!==el.dataset.w);if(w)audit('Removed from waitlist',w.pid);save();render()};
ACT.editWait=el=>{const w=D.waitlist.find(x=>x.id===el.dataset.w)||{pid:'',sid:'v2',stid:'any',days:[1,2,3,4,5,6],time:'any',until:addDays(TODAY,30),note:''};
  drawer(w.id?'Edit waitlist entry':'Add to waitlist',`<label for="wP">Patient</label><select id="wP">${ptOptions(w.pid)}</select>
   <label for="wS">Service</label><select id="wS">${svOptions(w.sid)}</select>
   <label for="wT">Practitioner</label><select id="wT"><option value="any">Anyone who offers it</option>${stOptions(w.stid,true)}</select>
   <label>Days that work</label><div class="chips">${[1,2,3,4,5,6,0].map(d=>`<label class="chk" style="margin:0 10px 0 0"><input type="checkbox" class="wD" value="${d}" ${w.days.includes(d)?'checked':''}> ${DAYS[d]}</label>`).join('')}</div>
   <div class="row"><div><label for="wTm">Time of day</label><select id="wTm">${['any','morning','afternoon','evening'].map(t=>`<option ${t===w.time?'selected':''}>${t}</option>`).join('')}</select></div><div><label for="wU">Waiting until</label><input type="date" id="wU" value="${w.until}"></div></div>
   <label for="wN">Note</label><input id="wN" value="${esc(w.note)}">`,`<button class="btn p" data-act="saveWait" data-w="${w.id||''}">Save</button>`)};
ACT.saveWait=el=>{let w=D.waitlist.find(x=>x.id===el.dataset.w),isNew=!w;if(!w){w={id:uid(),notified:'',via:'staff',created:TODAY,by:D.me};D.waitlist.push(w)}
  Object.assign(w,{pid:$('#wP').value,sid:$('#wS').value,stid:$('#wT').value,days:$$('.wD:checked').map(x=>+x.value),time:$('#wTm').value,until:$('#wU').value||addDays(TODAY,30),note:$('#wN').value});audit(isNew?'Added to waitlist':'Changed waitlist request',w.pid);save();ACT.closeDrawer();render();toast('Waitlist saved')};

/* ---------- telehealth ---------- */
ACT.video=el=>{UI.video=el.dataset.a;UI.vStart=null;if(drawerOpen())ACT.closeDrawer();if(location.hash!=='#telehealth')location.hash='telehealth';else render()};
VIEW.telehealth=()=>{
  const list=D.appts.filter(a=>a.mode==='virtual'&&a.date>=TODAY&&a.date<=addDays(TODAY,7)&&apLive(a)&&a.status!=='noshow').sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  const a=AP(UI.video);
  if(a){const p=PT(a.pid),live=!!UI.vStart;
    return`<button class="btn s" data-act="leaveRoom">‹ All video visits</button><h1 style="margin-top:12px">Video visit · ${esc(pname(p))}</h1><p class="sub">${esc(SV(a.sid).name)} · ${fmtD(a.date)} ${fmtT(a.start)} · secure link ${esc(site())}/visit/${esc(a.id)}</p>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;margin-top:14px">
     <div class="stage">${live?`<div class="tm" id="vTimer">00:00</div>`:''}<div class="them">${av(pname(p),'#0f8a7e')}${live?esc(pname(p)):'Waiting room'}<div style="font-size:14px;font-weight:500;opacity:.75;margin-top:6px">${live?'Connected':'Patient joined and is waiting'}</div></div>
      <div class="me">You</div><div class="ctl">${live?`<button data-act="vToggle" data-k="Mic">Mute</button><button data-act="vToggle" data-k="Camera">Camera off</button><button data-act="vToggle" data-k="Share">Share screen</button><button class="end" data-act="vEnd">End visit</button>`:`<button style="background:#1f47c8" data-act="vAdmit">Admit patient</button>`}</div></div>
     <div class="card"><h3>During the visit</h3><p class="sub">Open the chart beside the call so you can document as you go.</p>${can('chart')?`<button class="btn p" data-act="chart" data-a="${a.id}" style="width:100%;margin:6px 0">Open chart</button>`:''}<button class="btn" data-act="copyVideo" data-a="${a.id}" style="width:100%;margin:6px 0">Copy patient link</button>
      <h3>In-call chat</h3><div class="note" id="vChat">${(UI.vChat||[]).map(x=>esc(x)).join('<br>')||'No messages'}</div><div class="bar"><input id="vMsg" placeholder="Send a link or note"><button class="btn s" data-act="vSay">Send</button></div></div></div>
    <p class="hint">The built-in video room is coming soon. Until then, run the call in your usual video tool and use this page to open the chart and time the visit.</p>`}
  return`<h1>Video visits</h1><p class="sub">Virtual appointments in the next 7 days.</p><div class="livenote">The built-in video room is coming soon. Until then, send patients your usual video link.</div>
   <div class="list" style="margin-top:14px">${list.map(a=>`<div class="item"><div class="t">${a.date===TODAY?fmtT(a.start):fmtD(a.date,{weekday:'short',day:'numeric'})}</div><div class="m"><b>${esc(pname(PT(a.pid)))}</b> ${stageTag(a)}<small>${esc(SV(a.sid).name)} · ${esc(stName(a.stid))}${a.date!==TODAY?' · '+fmtT(a.start):''}</small></div>${a.date===TODAY&&!a.inv?`<button class="btn p s" data-act="video" data-a="${a.id}">Open room</button>`:''}<button class="btn s" data-act="copyVideo" data-a="${a.id}">Copy link</button></div>`).join('')||'<div class="empty card">No video visits this week.</div>'}</div>`;
};
VIEW.telehealth.after=()=>{clearInterval(UI.vTick);if(UI.vStart)UI.vTick=setInterval(()=>{const t=$('#vTimer');if(!t)return clearInterval(UI.vTick);const s=Math.floor((Date.now()-UI.vStart)/1000);t.textContent=pad(Math.floor(s/60))+':'+pad(s%60)},1000)};
ACT.leaveRoom=()=>{UI.video=null;UI.vStart=null;render()};
ACT.vAdmit=()=>{UI.vStart=Date.now();UI.vChat=[];const a=AP(UI.video);if(a.status==='booked'){a.status='arrived';audit('Started video visit',a.pid);save()}render()};
ACT.vToggle=el=>{el.classList.toggle('on');el.style.background=el.classList.contains('on')?'#ffffff55':'';toast(el.dataset.k+(el.classList.contains('on')?' off':' on'))};
ACT.vSay=()=>{const t=$('#vMsg').value.trim();if(!t)return;(UI.vChat=UI.vChat||[]).push('You: '+t);$('#vChat').innerHTML=UI.vChat.map(esc).join('<br>');$('#vMsg').value=''};
ACT.vEnd=()=>{const a=AP(UI.video),mins=Math.round((Date.now()-UI.vStart)/60000);UI.vStart=null;clearInterval(UI.vTick);audit('Ended video visit ('+mins+' min)',a.pid);save();render();openAppt(a.id);toast('Visit ended. Finish the chart and check out.')};
