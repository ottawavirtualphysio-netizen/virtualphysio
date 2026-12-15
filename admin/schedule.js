/* schedule: today, calendar, appointment flow */
UI.sched={date:TODAY,view:'day',staff:'all',wstaff:'s1'};

function nextAction(a,full){
  const st=apStage(a),v=SV(a.sid),ch=chartOf(a.id);
  // people without front desk tasks (usually therapists) get the chart instead of check in / check out / invoice
  if(!can('desk')&&st!=='cancelled'&&st!=='noshow'){
    if(st==='booked'&&a.date>TODAY)return {l:'Upcoming',b:''};
    // not checked in yet: no chart button, the patient may still be a no-show or cancel (a draft already started stays reachable)
    if(st==='booked'&&!ch)return {l:'Reception checks the patient in first',b:'<span class="tag">Not checked in</span>'};
    const vid=VIDEO_ON&&st==='booked'&&a.mode==='virtual'?`<button class="btn" data-act="video" data-a="${a.id}">Start video</button> `:'';
    const cb=can('chart')?`<button class="btn ${ch&&ch.signed?'':'p'}" data-act="chart" data-a="${a.id}">${ch?(ch.signed?'View chart':'Finish chart'):'Start chart'}</button>`:'';
    return {l:ch&&ch.signed?'Chart signed':ch?'Chart not signed yet':st==='booked'?(a.mode==='virtual'?'Start the video when the patient joins':'Reception checks the patient in'):'Chart not written yet',b:vid+cb};
  }
  if(st==='booked'){
    if(a.date>TODAY)return {l:'Upcoming',b:''};
    return {l:VIDEO_ON&&a.mode==='virtual'?'Start the video visit when the patient joins':'Check the patient in when they arrive',b:VIDEO_ON&&a.mode==='virtual'?`<button class="btn p" data-act="video" data-a="${a.id}">Start video</button> <button class="btn" data-act="arrive" data-a="${a.id}">Check in</button>`:`<button class="btn p" data-act="arrive" data-a="${a.id}">Check in</button>`};
  }
  if(st==='arrived'){
    const chartBtn=can('chart')?`<button class="btn ${ch&&ch.signed?'':'p'}" data-act="chart" data-a="${a.id}">${ch?(ch.signed?'View chart':'Finish chart'):'Start chart'}</button>`:'';
    return {l:!can('chart')?(ch&&ch.signed?'Visit done. Check the patient out to take payment.':'With the therapist now. Check out when the visit ends.'):ch&&ch.signed?'Chart signed. Check the patient out to take payment.':'Write the chart note, then check out.',b:chartBtn+` <button class="btn ${ch&&ch.signed||!can('chart')?'p':''}" data-act="checkout" data-a="${a.id}">Check out</button>`};
  }
  if(st==='done'){const i=INV(a.inv),cb=can('chart')?` <button class="btn ${ch&&ch.signed?'':'p'}" data-act="chart" data-a="${a.id}">${ch?(ch.signed?'View chart':'Finish chart'):'Start chart'}</button>`:'';
    return {l:(i?`${i.num} · ${invState(i)==='paid'?'paid in full':money(invDue(i))+' owing'}`:'Done')+(!can('chart')||(ch&&ch.signed)?'':ch?' · chart not signed yet':' · chart not written yet'),b:`<button class="btn" data-act="invoice" data-i="${a.inv}">Invoice</button>${cb}`};}
  return {l:st==='noshow'?'Marked as a no-show':'Cancelled'+(a.cancel?': '+esc(a.cancel):''),b:''};
}

/* ---------- Today ---------- */
VIEW.today=()=>{
  // whose patients to show: everyone, or one therapist (staff limited to their own schedule always see just their own)
  const own=!can('all'),working=bookStaff().filter(s=>s.shifts[dow(TODAY)]&&!s.off.includes(TODAY)||D.appts.some(a=>a.stid===s.id&&a.date===TODAY&&apLive(a)));
  if(UI.todayWho===undefined)UI.todayWho='all';if(UI.todayWho!=='all'&&!working.some(s=>s.id===UI.todayWho))UI.todayWho='all';
  const who=own&&me().bookable?D.me:UI.todayWho,mine=who!=='all';
  const list=D.appts.filter(a=>a.date===TODAY&&apLive(a)&&(!mine||a.stid===who)).sort((a,b)=>a.start.localeCompare(b.start)||a.stid.localeCompare(b.stid));
  const done=list.filter(a=>a.inv).length,arrived=list.filter(a=>apStage(a)==='arrived').length;
  const canC=can('chart'),unsigned=canC?D.charts.filter(c=>!c.signed&&(D.role!=='practitioner'||c.by===D.me)):[];
  const noNote=canC?unCharted().filter(a=>D.role!=='practitioner'||a.stid===D.me):[];
  const owing=D.invoices.filter(i=>invDue(i)>0);
  const unread=D.messages.filter(m=>m.from==='patient'&&!m.read);
  const upcoming=D.appts.filter(a=>a.date>=TODAY&&a.date<=addDays(TODAY,7)&&a.status==='booked');
  const pending=D.responses.filter(r=>r.status==='sent'&&upcoming.some(a=>a.pid===r.pid));
  const low=D.products.filter(p=>p.stock<=p.low);
  const gaps=openGapsToday();
  const h=new Date().getHours();
  const tasks=D.tasks.filter(t=>!t.done).sort((a,b)=>a.due.localeCompare(b.due));
  return `<div class="hihead"><h1>Good ${h<12?'morning':h<17?'afternoon':'evening'}, ${esc(me().name.replace(/^Sample:\s*/,'').split(' ')[0])}</h1><p class="sub">${fmtDL(TODAY)}</p></div>
  ${(()=>{const n=list.find(a=>apStage(a)==='booked'&&toMin(a.start)>=new Date().getHours()*60+new Date().getMinutes()-15)||list.find(a=>apStage(a)==='arrived');if(!n)return'';const p=PT(n.pid),v=SV(n.sid),na=nextAction(n),mins=toMin(n.start)-(new Date().getHours()*60+new Date().getMinutes());
    return`<div class="nextup">${av(pname(p),ST(n.stid).color)}<div class="m"><small>${apStage(n)==='arrived'?'With you now':mins>0?'Next up in '+(mins>=60?Math.floor(mins/60)+' h '+(mins%60)+' min':mins+' min'):'Next up'}</small><b style="font-size:19px">${esc(pname(p))}</b><small>${fmtT(n.start)} · ${esc(v.name)} · ${esc(modeLabel(n.mode))}${n.mode==='in-home'&&(n.address||p.address)?' · '+esc(n.address||p.address):''}</small></div><div class="bar" style="margin:0">${na.b}<button class="btn ghost" data-act="appt" data-a="${n.id}">Details</button></div></div>`})()}
  <div class="kpis">
   <div class="kpi"><b>${list.length}</b><span>appointments today</span></div>
   <div class="kpi"><b>${arrived}</b><span>in clinic now</span></div>
   <div class="kpi"><b>${done} / ${list.length}</b><span>checked out</span></div>
   ${canC?`<div class="kpi ${unsigned.length+noNote.length?'alert':''}"><b>${unsigned.length+noNote.length}</b><span>visits to chart</span></div>`:''}
   <div class="kpi ${unread.length?'alert':''}"><b>${unread.length}</b><span>unread messages</span></div>
  </div>
  <div class="grid todaygrid">
   <div><div class="bar"><h2 style="margin:0" class="grow">Today's patients</h2>${!own&&working.length>1?`<div class="chips" role="group" aria-label="Show patients of">${[['all','Everyone','']].concat(working.map(x=>[x.id,x.id===D.me?x.name+' (me)':x.name,x.color])).map(([id,l,c])=>`<button class="chip ${who===id?'on':''}" data-act="todayWho" data-v="${id}" aria-pressed="${who===id}">${c?`<span class="dot" style="background:${esc(c)}"></span> `:''}${esc(l)}</button>`).join('')}</div>`:''}</div>
   <div class="list">${todayRows(list,who,a=>{const p=PT(a.pid),v=SV(a.sid),na=nextAction(a),s=ST(a.stid);
     return`<div class="item" style="box-shadow:inset 4px 0 0 ${esc(s.color)},var(--shadow)"><div class="t">${fmtT(a.start)}</div>${av(pname(p),s.color)}<div class="m"><button class="link" data-act="appt" data-a="${a.id}">${esc(pname(p))}</button> ${stageTag(a)} ${a.mode==='virtual'?'<span class="tag">Video</span>':a.mode==='in-home'?'<span class="tag">Home visit</span>':''} ${isFirstVisit(a)?'<span class="tag t-warn">New patient</span>':''}${p.alert?` <span class="tag t-bad">${esc(p.alert)}</span>`:''}${intakeTag(a)}${apStage(a)==='booked'&&typeMismatch(a)?` <span class="tag t-warn" title="${esc(typeMismatch(a))}">Check visit type</span>`:''}<small>${esc(v.name)} · ${esc(s.name)}${a.room?' · '+esc((ROOM(a.room)||{}).name||''):''}${a.mode==='in-home'&&(a.address||p.address)?' · '+esc(a.address||p.address):''}</small></div><div>${na.b}</div></div>`})||`<div class="empty card"><b style="display:block;color:var(--ink);font-size:17px;margin-bottom:4px">No appointments today</b>Enjoy the breathing room, or book someone in.<div style="margin-top:12px"><button class="btn p" data-act="book" data-s="${(D.staff.find(s=>s.bookable)||{}).id||''}" data-d="${TODAY}" data-t="">New appointment</button></div></div>`}</div></div>
   <div>
    <div class="card"><h3>Needs attention</h3>
     ${noNote.length&&can('chart')?`<p><button class="link" data-act="chartsTab" data-v="todo">${noNote.length} visit${noNote.length>1?'s':''} with no chart note</button></p>`:''}
     ${unsigned.length&&can('chart')?`<p><button class="link" data-act="chartsTab" data-v="unsigned">${unsigned.length} chart note${unsigned.length>1?'s':''} to sign</button></p>`:''}
     ${(()=>{if(!can('chart'))return'';const due=(D.reports||[]).filter(r=>r.due&&['draft','signed'].includes(r.status)&&r.due<=addDays(TODAY,1)&&(can('all')||r.by===D.me));if(!due.length)return'';const late=due.filter(r=>r.due<TODAY).length;
       return due.map(r=>`<p><button class="link" data-act="patient" data-p="${r.pid}" data-tab="reports">${esc(pname(PT(r.pid)))}: WSIB ${esc(RTYPES[r.type].name.replace(/^MSK program of care: /,''))}</button> <span class="tag ${r.due<TODAY?'t-bad':'t-warn'}">${r.due<TODAY?'Late, due '+fmtD(r.due):r.due===TODAY?'Due today':'Due tomorrow'}</span></p>`).join('')})()}
     ${unread.length?`<p><a href="#messages">${unread.length} unread message${unread.length>1?'s':''}</a></p>`:''}
     ${owing.length?`<p><button class="link" data-act="billTab" data-t="owing">${owing.length} invoices owing ${money(owing.reduce((s,i)=>s+invDue(i),0))}</button></p>`:''}
     ${pending.length?`<p><button class="link" data-act="go" data-r="forms">${pending.length} intake form${pending.length>1?'s':''} not done for visits this week</button></p>`:''}
     ${gaps.length?`<p><a href="#waitlist">${gaps.length} open spot${gaps.length>1?'s':''} today with waitlist matches</a></p>`:''}
     ${low.length?`<p><button class="link" data-act="billTab" data-t="products">${low.length} product${low.length>1?'s':''} low in stock</button></p>`:''}
     ${!(unsigned.length||noNote.length||unread.length||owing.length||pending.length||gaps.length||low.length)?'<p class="sub">All caught up.</p>':''}
    </div>
    <div class="card" style="margin-top:14px"><div class="bar" style="margin:0 0 6px"><h3 class="grow" style="margin:0">Messages${unread.length?` <span class="tag t-bad">${unread.length} new</span>`:''}</h3><a class="btn s" href="#messages">Open messages</a></div>
     ${(()=>{const by={};unread.slice().sort((x,y)=>String(y.at).localeCompare(String(x.at))).forEach(m=>{(by[m.pid]=by[m.pid]||[]).push(m)});const ks=Object.keys(by);if(!ks.length)return'<p class="sub">No new messages from patients.</p>';
       const when=at=>{const[d,t]=String(at||'').split(' ');return d?(d===TODAY?'Today':fmtD(d))+(t?', '+fmtT(t):''):''};
       return ks.slice(0,4).map(pid=>{const l=by[pid],m=l[0],p=PT(pid),tx=String(m.text||'');return`<p style="margin:0 0 10px"><a href="#messages"><b>${esc(p?pname(p):'Patient')}</b></a>${l.length>1?` <span class="tag">${l.length}</span>`:''} <span class="hint">${esc(when(m.at))}</span><span class="sub" style="display:block">${esc(tx.length>90?tx.slice(0,90)+'…':tx)}</span></p>`}).join('')+(ks.length>4?`<p class="sub" style="margin:0"><a href="#messages">${ks.length-4} more</a></p>`:'')})()}
    </div>
    <div class="card" style="margin-top:14px"><div class="bar" style="margin:0 0 6px"><h3 class="grow" style="margin:0">Tasks</h3><button class="btn s" data-act="newTask">Add task</button></div>
     ${tasks.map(t=>`<label class="chk" style="align-items:flex-start"><input type="checkbox" data-act="taskDone" data-k="${t.id}"> <span>${esc(t.text)}<span class="hint" style="display:block">${t.due<=TODAY?'<b style="color:var(--coral)">Due '+(t.due<TODAY?fmtD(t.due):'today')+'</b>':'Due '+fmtD(t.due)} · ${esc(stName(t.who))}</span></span></label>`).join('')||'<p class="sub">No open tasks.</p>'}
    </div>
   </div>
  </div>`;
};
ACT.todayWho=el=>{UI.todayWho=el.dataset.v;render()};
function isFirstVisit(a){return !D.appts.some(x=>x.pid===a.pid&&apLive(x)&&x.status!=='noshow'&&(x.date+x.start)<(a.date+a.start))}
function openGapsToday(){
  const out=[];
  bookStaff().forEach(s=>{const fs=freeSlots(s.id,TODAY,45,{step:30});fs.forEach(t=>{if(waitMatches(TODAY,t,45,s.id).length)out.push([s.id,t])})});
  return out;
}

/* small icons on appointment blocks (hover shows what they mean) */
// a follow-up booked for someone with no earlier visit, or long after their last visit
function typeMismatch(a,fv){const v=SV(a.sid);if(!v||v.who!=='returning')return'';if(fv===undefined?isFirstVisit(a):fv)return'Check: follow-up booked for a new patient';
  const m=+((D.clinic.policy||{}).reassessMonths??6);if(!m)return'';const last=D.appts.filter(x=>x.pid===a.pid&&x.id!==a.id&&x.status==='arrived'&&x.date<a.date).map(x=>x.date).sort().pop();
  return last&&last<addDays(a.date,-Math.round(m*30.4))?'Check: last visit over '+m+' months ago, may need a new assessment':''}
var IC={check:'<path d="M10 2l8 15H2zM10 8v4M10 14.5v.5"/>',video:'<path d="M2 6h9v8H2zM11 9l5-3v8l-5-3"/>',new:'<path d="M9 2l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z"/>',owing:'<path d="M10 2v16M14 5H8a3 3 0 000 6h4a3 3 0 010 6H5"/>',note:'<path d="M3 4h14v9H8l-4 3v-3H3z"/>',ins:'<path d="M3 7h14v9H3zM7 7V4h6v3"/>',form:'<path d="M5 3h10v15H5zM8 7h4M8 10h4M8 13h2"/>',chart:'<path d="M4 16l1-4 8-8 3 3-8 8zM12 5l3 3"/>'};
function apIcons(a,st,i,ch){const L=[];
  if(a.mode==='virtual')L.push(['video','Video visit']);
  const fv=isFirstVisit(a);if(fv)L.push(['new','New patient']);
  if(apStage(a)==='booked'&&typeMismatch(a,fv))L.push(['check',typeMismatch(a,fv)]);
  if(D.policies.some(x=>x.pid===a.pid))L.push(['ins','Insurance on file']);
  if(i&&invDue(i)>0)L.push(['owing','Money owing']);
  if(a.notes)L.push(['note','Has a note']);
  if(D.responses.some(r=>r.pid===a.pid&&r.status==='sent'))L.push(['form','Intake form not done']);
  if(st==='arrived'&&!ch)L.push(['chart','Chart note needed']);
  return{t:L.map(x=>x[1]),h:L.map(([k,t])=>`<svg viewBox="0 0 20 20" aria-label="${t}"><title>${t}</title>${IC[k]}</svg>`).join('')}}
function schedLegend(cols){const m=colorBy();let items=[];
  if(m==='service'){const ids=[...new Set(D.appts.filter(a=>cols.some(c=>c.date===a.date&&c.st.id===a.stid)).map(a=>a.sid))];const list=(ids.length?ids.map(SV):D.services).filter(Boolean);items=list.map(v=>[svColor(v),v.name])}
  else if(m==='payer')items=Object.values(PAYER).map(([n,c])=>[c,n]);
  else items=bookStaff().map(s=>[s.color,s.name]);
  return`<div class="legend2"><div class="lg"><b>${m==='service'?'Treatments':m==='payer'?'Payer':'Therapists'}</b>${items.map(([c,n])=>`<span><i style="background:${esc(c)}"></i>${esc(n)}</span>`).join('')}</div>
   <div class="lg"><b>Status</b><span><i class="dot" style="background:#9aa5b5"></i>Booked</span><span><i class="dot" style="background:#2f9e44"></i>Arrived (green outline)</span><span><i class="dot" style="background:#5b6676"></i>Checked out (faded)</span><span><i class="dot" style="background:var(--coral)"></i>No-show</span></div>
   <div class="lg"><b>Icons</b>${[['video','Video'],['new','New patient'],['ins','Insurance'],['owing','Owing'],['note','Note'],['form','Intake not done'],['chart','Chart needed'],['check','Check visit type']].map(([k,t])=>`<span><svg class="lgi" viewBox="0 0 20 20" aria-hidden="true">${IC[k]}</svg>${t}</span>`).join('')}</div>
   <div class="lg lgr"><label for="colBy">Colour by</label><select id="colBy" data-act="colBy" ${D.role==='admin'?'':'disabled title="Only an admin can change this"'}><option value="service" ${m==='service'?'selected':''}>Treatment</option><option value="payer" ${m==='payer'?'selected':''}>Payer</option><option value="staff" ${m==='staff'?'selected':''}>Therapist</option></select>
   <label class="chk" style="margin:0;font-size:13px"><input type="checkbox" data-act="toggleCancelled" ${UI.showCancelled?'checked':''}> Show cancelled</label></div></div>`}
ACT.colBy=el=>{D.clinic.schedColor=el.value;save();render()};

/* Today list: appointments plus open time and blocked time between them, per therapist */
function todayRows(list,who,item){const mine=who&&who!=='all';
  const nowM=new Date().getHours()*60+new Date().getMinutes(),step=+D.clinic.policy.slotStep||15;
  const people=bookStaff().filter(s=>(!mine||s.id===who)&&s.shifts[dow(TODAY)]&&!s.off.includes(TODAY));
  const multi=people.length>1,rows=list.map(a=>({t:toMin(a.start),k:0,h:item(a)}));
  const fmtLen=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':''):m+' min';
  people.forEach(s=>{const sh=s.shifts[dow(TODAY)];let busy=D.appts.filter(a=>a.stid===s.id&&a.date===TODAY&&apLive(a)&&a.status!=='noshow').map(a=>[toMin(a.start),apEnd(a),'a']);
    blocksFor(s.id,TODAY).forEach(b=>busy.push(b.all?[toMin(sh.s),toMin(sh.e),'b',b]:[toMin(b.s),toMin(b.e),'b',b]));
    if(sh.bs&&sh.be)busy.push([toMin(sh.bs),toMin(sh.be),'b',{reason:'Break'}]);
    busy.sort((x,y)=>x[0]-y[0]);
    busy.filter(x=>x[2]==='b'&&x[1]>nowM).forEach(([b0,b1,,b])=>rows.push({t:b0,k:1,h:`<div class="item gaprow blkrow"><div class="t">${fmtT(toT(b0))}</div><div class="gapic"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M7 4v12M13 4v12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></div><div class="m"><b>${esc(b.reason||'Blocked')}</b>${multi?` · ${esc(s.name)}`:''}<small>${fmtT(toT(b0))}–${fmtT(toT(b1))}</small></div><div></div></div>`}));
    let cur=Math.max(toMin(sh.s),nowM-(nowM%step)+(nowM%step?step:0)),end=toMin(sh.e);
    const add=(g0,g1)=>{if(g1-g0<step)return;const free=freeSlots(s.id,TODAY,step).filter(t=>toMin(t)>=g0&&toMin(t)<g1);if(!free.length)return;
      const wl=waitMatches(TODAY,toT(g0),g1-g0,s.id).length;
      rows.push({t:g0,k:2,h:`<div class="item gaprow"><div class="t">${fmtT(toT(g0))}</div><div class="gapic">+</div><div class="m"><b>Open · ${fmtLen(g1-g0)}</b>${multi?` · ${esc(s.name)}`:''}<small>${fmtT(toT(g0))}–${fmtT(toT(g1))}${wl?` · <button class="link" data-act="gapWait" data-s="${s.id}" data-t="${toT(g0)}" data-m="${g1-g0}">${wl} on the waitlist could fit</button>`:''}</small></div><div class="gapbtns"><button class="btn s p" data-act="book" data-s="${s.id}" data-d="${TODAY}" data-t="${toT(g0)}">Book</button><button class="btn s" data-act="gapBlock" data-s="${s.id}" data-t="${toT(g0)}" data-e="${toT(g1)}">Block</button></div></div>`})};
    busy.forEach(([b0,b1])=>{if(b1<=cur)return;if(b0>cur)add(cur,Math.min(b0,end));cur=Math.max(cur,b1)});
    if(cur<end)add(cur,end)});
  return rows.sort((x,y)=>x.t-y.t||x.k-y.k).map(r=>r.h).join('')}
ACT.gapBlock=el=>{const{s,t,e}=el.dataset;bookDrawer({kind:'block',stid:s,date:TODAY,start:t,bs:t,be:e})};
ACT.gapWait=el=>{const{s,t,m}=el.dataset;waitlistOffer(TODAY,t,s,+m,'')};
/* ---------- Schedule ---------- */
VIEW.schedule=()=>{
  const S=UI.sched,isDay=S.view==='day';
  const vis=bookStaff();let staff=vis.filter(s=>S.staff==='all'||S.staff===s.id);if(!staff.length)staff=vis;
  let cols;
  if(isDay)cols=staff.map(s=>({key:s.id,date:S.date,st:s,title:esc(s.name),sub:(()=>{const sh=s.shifts[dow(S.date)];return s.off.includes(S.date)?'Time off':sh?fmtT(sh.s)+'–'+fmtT(sh.e):'Not working'})()}));
  else{const st=vis.find(x=>x.id===S.wstaff)||vis.find(x=>x.id===D.me)||staff[0],start=addDays(S.date,-((dow(S.date)+6)%7));cols=[0,1,2,3,4,5,6].map(i=>{const d=addDays(start,i);return{key:d,date:d,st,title:fmtD(d,{weekday:'short',day:'numeric'}),sub:st.shifts[dow(d)]&&!st.off.includes(d)?fmtT(st.shifts[dow(d)].s)+'–'+fmtT(st.shifts[dow(d)].e):'Off',today:d===TODAY}})}
  const[lo,hi]=schedRange(cols);UI.schedLo=lo;
  const PX=1.25,H=(hi-lo)*PX,y=m=>(m-lo)*PX;
  let times='',lines='';for(let m=lo+60;m<hi;m+=60){times+=`<div style="top:${y(m)}px">${fmtT(toT(m))}</div>`;lines+=`<div class="hl" style="top:${y(m)}px"></div><div class="hl half" style="top:${y(m-30)}px"></div>`}
  const n=new Date(),nowM=n.getHours()*60+n.getMinutes();
  const body=cols.map(c=>{
    const s=c.st,sh=s.shifts[dow(c.date)],off=!sh||s.off.includes(c.date);
    let bg='';
    if(off)bg=`<div class="off" style="top:0;height:${H}px"></div>`;
    else{bg=`<div class="off" style="top:0;height:${y(toMin(sh.s))}px"></div><div class="off" style="top:${y(toMin(sh.e))}px;height:${H-y(toMin(sh.e))}px"></div>`;
      if(sh.bs&&sh.be)bg+=`<div class="brk" style="top:${y(toMin(sh.bs))}px;height:${(toMin(sh.be)-toMin(sh.bs))*PX}px">Break</div>`;
      for(let m=toMin(sh.s);m<toMin(sh.e);m+=15)if(!(sh.bs&&m>=toMin(sh.bs)&&m<toMin(sh.be)))bg+=`<button class="slotbtn" style="top:${y(m)}px;height:${15*PX}px" data-act="book" data-s="${s.id}" data-d="${c.date}" data-t="${toT(m)}" aria-label="Book ${esc(s.name)} ${fmtD(c.date)} ${fmtT(toT(m))}"></button>`}
    const aps=D.appts.filter(a=>a.stid===s.id&&a.date===c.date&&(a.status!=='cancelled'||UI.showCancelled)).map(a=>{
      const v=SV(a.sid),p=PT(a.pid),h=v.mins*PX-2,st=apStage(a),i=INV(a.inv),ch=chartOf(a.id);
      const ics=apIcons(a,st,i,ch);
      return`<button class="ap st-${st}" style="--c:${esc(apColor(a))};top:${y(toMin(a.start))}px;height:${h}px" data-act="appt" data-a="${a.id}" title="${esc(pname(p)+' · '+fmtT(a.start)+' · '+v.name+(ics.t.length?' · '+ics.t.join(', '):''))}">${h>34?`<span class="ics">${ics.h}</span><b>${esc(pname(p))}</b><span class="apl">${fmtT(a.start)} · ${esc(v.name)}</span>`:`<span class="ics">${ics.h}</span><b style="display:inline">${esc(pname(p))}</b> · ${fmtT(a.start)}`}</button>`}).join('');
    const blks=blocksFor(s.id,c.date).map(b=>{const bs=b.all?toMin(sh?sh.s:'09:00'):toMin(b.s),be=b.all?toMin(sh?sh.e:'17:00'):toMin(b.e),h=(be-bs)*PX-2;
      return`<button class="blk" style="top:${y(bs)}px;height:${h}px" data-act="openBlock" data-b="${b.id}"><b>${esc(b.reason||'Blocked')}</b>${h>30?(b.all?'All day':fmtT(b.s)+'–'+fmtT(b.e)):''}</button>`}).join('');
    const nowLine=c.date===TODAY&&nowM>lo&&nowM<hi?`<div class="now" style="top:${y(nowM)}px"></div>`:'';
    return`<div class="col" style="height:${H}px">${lines}${bg}${blks}${aps}${nowLine}</div>`}).join('');
  const dayAps=D.appts.filter(a=>(isDay?a.date===S.date:cols.some(c=>c.date===a.date)&&a.stid===cols[0].st.id)&&apLive(a)&&a.status!=='noshow');
  return `<div class="bar" style="margin-top:0"><div><h1>${isDay?(S.date===TODAY?'Today':fmtD(S.date,{weekday:'long',month:'long',day:'numeric'})):'Week of '+fmtD(cols[0].date,{month:'long',day:'numeric'})}</h1>
   <p class="sub">${dayAps.length} appointments · ${money(dayAps.reduce((s,a)=>s+SV(a.sid).price,0))} booked</p></div><span class="grow"></span>
   <button class="btn p" data-act="book" data-s="${isDay?(staff[0]||D.staff[0]).id:cols[0].st.id}" data-d="${S.date}" data-t="">New appointment</button></div>
  <div class="bar"><button class="btn" data-act="schedNav" data-n="-1" aria-label="Previous">‹</button><button class="btn" data-act="schedNav" data-n="0">Today</button><button class="btn" data-act="schedNav" data-n="1" aria-label="Next">›</button>
   <input type="date" value="${S.date}" data-act="schedJump" style="width:auto">
   <div class="seg"><button class="${isDay?'on':''}" data-act="schedView" data-v="day">Day</button><button class="${isDay?'':'on'}" data-act="schedView" data-v="week">Week</button></div>
   <span class="grow"></span>
   <div class="chips">${vis.length<2?'':isDay?`<button class="chip ${S.staff==='all'?'on':''}" data-act="schedStaff" data-s="all">Everyone</button>`:''}${vis.length<2?'':vis.map(s=>`<button class="chip ${(isDay?S.staff===s.id:cols[0].st.id===s.id)?'on':''}" data-act="schedStaff" data-s="${s.id}"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name.replace(/^Sample:\s*/,''))}</button>`).join('')}</div></div>
  <div class="sched" id="schedGrid" style="grid-template-columns:62px repeat(${cols.length},minmax(${isDay?170:120}px,1fr))">
   <div class="hd" style="border-left:0;left:0;z-index:4"></div>${cols.map(c=>`<div class="hd ${c.today?'today':''}">${isDay?`<span class="dot" style="background:${esc(c.st.color)}"></span> `:''}${c.title}<small>${esc(c.sub)}</small>${waitChips(c.date,c.st.id)}</div>`).join('')}
   <div class="times" style="height:${H}px">${times}</div>${body}</div>
  ${schedLegend(cols)}`;
};
VIEW.schedule.after=()=>{const g=$('#schedGrid');if(g&&!UI.schedScrolled){const S=UI.sched;let target=0;if(S.date===TODAY){const n=new Date();target=n.getHours()*60-60}
  const lo=UI.schedLo||0;g.scrollTop=Math.max(0,(target-lo)*1.25-10);UI.schedScrolled=true}};
ACT.schedNav=el=>{const n=+el.dataset.n,S=UI.sched;S.date=n===0?TODAY:addDays(S.date,n*(S.view==='week'?7:1));UI.schedScrolled=false;render()};
ACT.schedJump=el=>{if(el.value){UI.sched.date=el.value;UI.schedScrolled=false;render()}};
ACT.schedView=el=>{UI.sched.view=el.dataset.v;if(el.dataset.v==='week'&&UI.sched.staff!=='all')UI.sched.wstaff=UI.sched.staff;render()};
ACT.schedStaff=el=>{const s=el.dataset.s;if(UI.sched.view==='week')UI.sched.wstaff=s;else UI.sched.staff=s;render()};
ACT.toggleCancelled=el=>{UI.showCancelled=el.checked;render()};

/* ---------- appointment drawer ---------- */
ACT.appt=el=>openAppt(el.dataset.a);
function openAppt(id){
  const a=AP(id);if(!a)return;UI.drawer=['appt',id];
  const p=PT(a.pid),v=SV(a.sid),s=ST(a.stid),na=nextAction(a,true),st=apStage(a),ch=chartOf(a.id);
  const resp=D.responses.find(r=>r.pid===a.pid&&r.fid==='f1');
  const pol=D.policies.filter(x=>x.pid===a.pid);
  const pk=D.ppk.filter(x=>x.pid===a.pid&&x.left>0);
  const steps=[['Booked',true],['Arrived',st==='arrived'||st==='done'],['Charted',!!(ch&&ch.signed)],['Paid',st==='done'&&INV(a.inv)&&invDue(INV(a.inv))<=0]];
  const live=st==='booked'||st==='arrived';
  drawer(esc(pname(p)),`
   <p class="sub">${esc(v.name)} · ${v.mins} min · ${money(v.price)}<br><b style="color:var(--ink)">${fmtDL(a.date)}, ${fmtT(a.start)}–${fmtT(toT(apEnd(a)))}</b><br>${esc(s.name)}${a.direct?' <span class="tag t-blue">Direct request</span>':''} · ${a.mode==='virtual'?'Video visit':a.mode==='in-home'?'Home visit'+(a.address||p.address?': '+esc(a.address||p.address):''):esc((ROOM(a.room)||{name:'In clinic'}).name)}</p>
   ${st!=='cancelled'&&st!=='noshow'?`<div class="steps">${steps.map(([l,on],i)=>`<span class="${on?'done':steps.findIndex(x=>!x[1])===i?'on':''}">${l}</span>`).join('')}</div>`:''}
   ${na.b||st==='cancelled'||st==='noshow'?`<div class="next"><div class="m">${na.l}</div>${na.b}</div>`:''}
   ${p.alert?`<div class="note warn">Alert: ${esc(p.alert)}</div>`:''}
   <div class="grid g2" style="margin-top:12px">
    <div><h3>Patient</h3><p style="margin:0">${esc(p.phone)}<br>${esc(p.email)}<br>${isFirstVisit(a)?'<span class="tag t-warn">First visit</span>':''} ${p.card?'<span class="tag">'+esc(p.card)+' on file</span>':''}</p>
     <p><button class="link" data-act="patient" data-p="${p.id}">Open patient file</button></p></div>
    <div><h3>Before the visit</h3><p style="margin:0">Intake form: ${resp?(resp.status==='complete'?'<span class="tag t-ok">Complete</span>':'<span class="tag t-warn">Not done yet</span>'):'<span class="tag t-bad">Not sent</span>'}${can('intake')&&D.responses.some(r=>r.pid===a.pid)?` <button class="btn s" data-act="viewForms" data-p="${a.pid}">View forms</button>`:''}<br>
     Insurance: ${pol.length?pol.map(x=>esc(x.insurer)+(x.direct?' (direct bill)':'')).join(', '):'None on file'}<br>
     ${pk.length?'Package credits: '+pk.map(x=>esc(PKG(x.kid).name)+' ('+esc(ppkLabel(x))+')').join(', '):''}</p>
     ${resp&&resp.status!=='complete'?`<button class="btn s" data-act="resendIntake" data-p="${p.id}">Resend intake form</button>`:''}</div>
   </div>
   <label for="apNotes">Appointment notes (front desk, not part of the chart)</label><textarea id="apNotes" data-act="apNotes" data-a="${a.id}" placeholder="e.g. Parking validated, bring MRI report">${esc(a.notes)}</textarea>
   <p class="hint">Booked ${a.via==='online'?'online by the patient':'by staff'}${a.grp?' · part of a repeating series':''}${a.cancel?' · Reason: '+esc(a.cancel):''}</p>`,
   `${live?`<button class="btn" data-act="reschedule" data-a="${a.id}">Change or reschedule</button><button class="btn" data-act="cancelAppt" data-a="${a.id}">Cancel</button>${a.date<=TODAY&&st==='booked'&&can('desk')?`<button class="btn d" data-act="noShow" data-a="${a.id}">No-show</button>`:''}`:''}
    ${st==='arrived'&&can('desk')?`<button class="btn" data-act="unarrive" data-a="${a.id}">Undo check-in</button>`:''}
    <button class="btn" data-act="bookNext" data-a="${a.id}">Book next visit</button><button class="btn" data-act="msgPatient" data-p="${p.id}">Message</button>${VIDEO_ON&&a.mode==='virtual'&&live?`<button class="btn" data-act="copyVideo" data-a="${a.id}">Copy video link</button>`:''}`);
}
ACT.apNotes=el=>{AP(el.dataset.a).notes=el.value;save()};
ACT.arrive=el=>{const a=AP(el.dataset.a);a.status='arrived';a.arrivedAt=nowStamp();audit('Checked in patient',a.pid);save();toast(pname(PT(a.pid))+' checked in');refresh()};
ACT.unarrive=el=>{const a=AP(el.dataset.a);a.status='booked';save();refresh()};
// intake status on Today: done (open it), not filled (resend), or never sent for a new patient (send)
function intakeTag(a){const rs=D.responses.filter(r=>r.pid===a.pid&&(r.fid==='f1'||!r.fid));
  if(rs.some(r=>r.status==='complete'))return can('intake')?` <button class="tag t-ok" style="border:0;cursor:pointer" data-act="viewForms" data-p="${a.pid}">Intake ✓</button>`:` <span class="tag t-ok">Intake ✓</span>`;
  if(a.status==='cancelled'||a.status==='noshow'||a.inv)return'';
  const open=rs.find(r=>r.status!=='complete');
  if(open)return` <span class="tag t-bad">Intake not filled</span> <button class="link" style="font-size:13px" data-act="intakeNudge" data-p="${a.pid}" data-a="${a.id}">Resend</button>`;
  return isFirstVisit(a)?` <span class="tag t-bad">No intake form</span> <button class="link" style="font-size:13px" data-act="intakeNudge" data-p="${a.pid}" data-a="${a.id}">Send</button>`:''}
ACT.intakeNudge=el=>{const p=PT(el.dataset.p),a=AP(el.dataset.a)||{pid:p.id,date:TODAY};
  if(!D.responses.some(r=>r.pid===p.id&&r.fid==='f1'))D.responses.push({id:uid(),pid:p.id,fid:'f1',status:'sent',sent:TODAY,done:'',a:{}});
  if(!p.email){save();render();return toast('No email on file for '+pname(p)+'. Ask them to fill it in at check-in.')}
  send('Intake form','Email',p.id,fillTpl(D.notif.tpl.intake,a));audit('Sent intake form',p.id);save();render();toast('Intake form sent to '+p.email)};
ACT.resendIntake=el=>{const p=PT(el.dataset.p);const a=D.appts.find(x=>x.pid===p.id&&x.date>=TODAY&&x.status==='booked')||{pid:p.id,date:TODAY};send('Intake form','Email',p.id,fillTpl(D.notif.tpl.intake,a));save();toast('Intake form sent to '+p.email)};
ACT.copyVideo=el=>{copyText('https://'+site()+'/visit/'+el.dataset.a)};
ACT.noShow=el=>{
  const a=AP(el.dataset.a),fee=D.clinic.policy.noShowFee;
  drawer('Mark as no-show',`<p>${esc(pname(PT(a.pid)))} · ${fmtD(a.date)} ${fmtT(a.start)}</p>
   ${fee?`<label class="chk"><input type="checkbox" id="nsFee" checked> Charge missed appointment fee (${money(fee)})</label>`:''}
   <label class="chk"><input type="checkbox" id="nsMsg" ${notifOn('noshow')?'checked':''}> Email the patient to rebook</label>`,
   `<button class="btn p" data-act="doNoShow" data-a="${a.id}">Mark no-show</button><button class="btn" data-act="appt" data-a="${a.id}">Back</button>`);
};
ACT.doNoShow=async el=>{el.disabled=true;const a=AP(el.dataset.a);const fee=$('#nsFee')&&$('#nsFee').checked,msg=$('#nsMsg').checked;a.status='noshow';
  if(fee){const inv={id:uid(),num:await nextInvNum(),pid:a.pid,aid:a.id,date:TODAY,items:[{kind:'fee',desc:'Missed appointment fee',qty:1,price:D.clinic.policy.noShowFee}],disc:0,total:D.clinic.policy.noShowFee,claim:null,pays:[],note:''};D.invoices.push(inv);a.inv=inv.id}
  if(msg)send('Missed visit','Email',a.pid,fillTpl(tplFor('noshow'),a,{fee:fee?' A missed appointment fee of '+money(D.clinic.policy.noShowFee)+' has been added to your account, as per our cancellation policy.':''}),a.id);
  audit('Marked no-show',a.pid);save();openAppt(a.id);render();toast('Marked as no-show')};
ACT.cancelAppt=el=>{
  const a=AP(el.dataset.a),hrs=(new Date(a.date+'T'+a.start)-new Date())/36e5,late=hrs<D.clinic.policy.cancelHrs&&hrs>-2,fee=D.clinic.policy.lateFee;
  drawer('Cancel appointment',`<p>${esc(pname(PT(a.pid)))} · ${esc(SV(a.sid).name)}<br>${fmtD(a.date)} at ${fmtT(a.start)}</p>
   <label for="cR">Reason</label><select id="cR"><option>Patient request</option><option>Patient was sick</option><option>Practitioner unavailable</option><option>Booked in error</option><option>Weather</option><option>Other</option></select>
   ${late&&fee?`<div class="note warn" style="margin-top:12px">This is inside the ${D.clinic.policy.cancelHrs}-hour cancellation window.</div><label class="chk"><input type="checkbox" id="cFee" checked> Charge late cancellation fee (${money(fee)})</label>`:''}
   <label class="chk"><input type="checkbox" id="cMsg" ${notifOn('cancel')?'checked':''}> Let the patient know by email</label>
   ${a.grp?`<label class="chk"><input type="checkbox" id="cAll"> Also cancel the rest of this repeating series</label>`:''}`,
   `<button class="btn p" data-act="doCancel" data-a="${a.id}">Cancel appointment</button><button class="btn" data-act="appt" data-a="${a.id}">Keep it</button>`);
};
ACT.doCancel=async el=>{
  el.disabled=true;const a=AP(el.dataset.a),reason=$('#cR').value,feeOn=$('#cFee')&&$('#cFee').checked,msgOn=$('#cMsg').checked;
  const set=[a];if($('#cAll')&&$('#cAll').checked)D.appts.filter(x=>x.grp===a.grp&&x.id!==a.id&&x.date>=a.date&&x.status==='booked').forEach(x=>set.push(x));
  set.forEach(x=>{x.status='cancelled';x.cancel=reason});
  if(feeOn){const inv={id:uid(),num:await nextInvNum(),pid:a.pid,aid:a.id,date:TODAY,items:[{kind:'fee',desc:'Late cancellation fee',qty:1,price:D.clinic.policy.lateFee}],disc:0,total:D.clinic.policy.lateFee,claim:null,pays:[],note:''};D.invoices.push(inv);a.inv=inv.id}
  if(msgOn)send('Cancellation','Email',a.pid,fillTpl(tplFor('cancel'),a,{fee:feeOn?' As this was within '+D.clinic.policy.cancelHrs+' hours of your visit, a late cancellation fee of '+money(D.clinic.policy.lateFee)+' has been added to your account.':''}),a.id);
  staffNotify('cancel',set);
  audit('Cancelled appointment ('+reason+')',a.pid);save();render();
  const m=waitMatches(a.date,a.start,SV(a.sid).mins,a.stid);
  if(m.length&&a.date>=TODAY&&D.notif.waitlist.on)waitlistOffer(a.date,a.start,a.stid,SV(a.sid).mins,set.length>1?set.length+' appointments cancelled.':'Appointment cancelled.');
  else{ACT.closeDrawer();toast(set.length>1?set.length+' appointments cancelled':'Appointment cancelled')}
};

/* ---------- booking drawer ---------- */
ACT.book=el=>bookDrawer({stid:el.dataset.s,date:el.dataset.d||UI.sched.date,start:el.dataset.t,pid:el.dataset.p});
ACT.bookNext=el=>{const a=AP(el.dataset.a);bookDrawer({stid:a.stid,date:addDays(a.date>=TODAY?a.date:TODAY,7),start:a.start,pid:a.pid,sid:a.sid==='v1'?'v2':a.sid,mode:a.mode})};
ACT.reschedule=el=>{const a=AP(el.dataset.a);bookDrawer({stid:a.stid,date:a.date,start:a.start,pid:a.pid,sid:a.sid,mode:a.mode,resched:a.id})};
function bookDrawer(o){
  UI.bk={kind:o.kind||'appt',bs:o.bs||'',be:o.be||'',reason:'Break',all:false,stid:o.stid||(bookStaff().find(s=>s.id===D.me)||bookStaff()[0]||D.staff.find(s=>s.bookable)).id,date:o.date||TODAY,start:o.start||'',pid:o.pid||'',sid:o.sid||'',mode:o.mode||'',resched:o.resched||'',newPt:false,rep:'none',repN:6};
  const B=UI.bk;if(!B.sid||!SV(B.sid).staff.includes(B.stid))B.sid=(D.services.find(v=>v.staff.includes(B.stid))||D.services[0]).id;
  if(!B.mode||!SV(B.sid).modes.includes(B.mode))B.mode=SV(B.sid).modes[0];
  drawBook0();
}
// typed text (new patient name, email, mobile, notes) survives when the drawer redraws after changing practitioner, service, date or time
const BK_KEEP=['nF','nL','nE','nP','bkN','bkFind','bkC','bkI'];
function drawBook(){
  const kept={};BK_KEEP.forEach(id=>{const e=document.getElementById(id);if(e)kept[id]=e.type==='checkbox'?e.checked:e.value});
  drawBook0();
  BK_KEEP.forEach(id=>{const e=document.getElementById(id);if(e&&id in kept){if(e.type==='checkbox')e.checked=kept[id];else e.value=kept[id]}});
}
function drawBook0(){
  if(UI.bk.kind==='block')return drawBlock();
  const B=UI.bk,v=SV(B.sid),a=B.resched?AP(B.resched):null;
  const slots=freeSlots(B.stid,B.date,v.mins,{ignore:B.resched});
  if(!B.start&&slots.length)B.start=slots[0];
  const c=B.start?clash(B.stid,B.date,B.start,v.mins,B.resched):null;
  const bc=B.start&&!c?blockClash(B.stid,B.date,B.start,toT(toMin(B.start)+v.mins)):null;
  const sh=ST(B.stid).shifts[dow(B.date)];
  const outside=B.start&&(!sh||toMin(B.start)<toMin(sh.s)||toMin(B.start)+v.mins>toMin(sh.e));
  drawer(a?'Change appointment':'New appointment',`
   ${a?'':kindSeg()}
   ${a?`<p class="sub">${esc(pname(PT(a.pid)))} · currently ${fmtD(a.date)} ${fmtT(a.start)}</p>`:`
   <div class="bar" style="margin-top:0"><label style="margin:0" class="grow">Patient</label><button class="link" data-act="bkNewPt">${B.newPt?'Choose an existing patient':'+ New patient'}</button></div>
   ${B.newPt?`<div class="row"><div><label for="nF">First name</label><input id="nF"></div><div><label for="nL">Last name</label><input id="nL"></div></div><div class="row"><div><label for="nE">Email</label><input id="nE" type="email"></div><div><label for="nP">Mobile</label><input id="nP" type="tel"></div></div>`
    :`<select id="bkPt" data-act="bkSet" data-k="pid"><option value="">Choose a patient…</option>${ptOptions(B.pid)}</select>${can('all')?'':`<div class="bar" style="margin:8px 0 0"><input id="bkFind" style="flex:1;width:auto" placeholder="Existing patient? Exact phone or email" autocomplete="off"><button class="btn s" data-act="bkFind">Find</button></div><p class="hint" style="margin:4px 0 0">You only see your own patients. Type their full phone number or email to book someone already on file.</p>`}`}`}
   <div class="row"><div><label for="bkSt">Practitioner</label><select id="bkSt" data-act="bkSet" data-k="stid">${stOptions(B.stid,true)}</select></div>
   <div><label for="bkSv">Service</label><select id="bkSv" data-act="bkSet" data-k="sid" ${a&&a.inv?'disabled title="Already checked out"':''}>${svOptions(B.sid,D.services.some(x=>x.staff.includes(B.stid))?B.stid:'')}</select></div></div>
   <label class="chk" style="margin-top:6px"><input type="checkbox" id="bkDir" ${(a?a.direct:B.direct)?'checked':''} onchange="UI.bk.direct=this.checked"> Direct request: the patient asked for this therapist</label>
   ${a&&a.inv?'<p class="hint">This visit is already checked out, so its treatment can only be changed on the invoice.</p>':''}
   ${a||D.services.some(x=>x.staff.includes(B.stid))?'':`<div class="note warn" style="margin-top:10px">${esc(ST(B.stid).name)} isn't set up to offer any services yet, so all services are shown. To fix it, go to Setup › Services and tick ${esc(ST(B.stid).name)} under "Who offers it". ${can('setup')?'<button class="link" data-act="goServices">Open Services</button>':''}</div>`}
   <label>Visit type</label><div class="seg">${v.modes.map(m=>`<button class="${B.mode===m?'on':''}" data-act="bkMode" data-v="${m}">${modeLabel(m)}</button>`).join('')}</div>
   <div class="row"><div><label for="bkD">Date</label><input type="date" id="bkD" value="${B.date}" data-act="bkSet" data-k="date"></div><div><label for="bkT">Time</label><select id="bkT" data-act="bkSet" data-k="start"><option value="">Pick a time</option>${timeOptions(B.start)}</select></div></div>
   <label>Open times for ${esc(ST(B.stid).name)} on ${fmtD(B.date)}</label>
   <div class="chips">${slots.slice(0,40).map(t=>`<button class="chip ${t===B.start?'on':''}" data-act="bkTime" data-v="${t}">${fmtT(t)}</button>`).join('')||'<span class="sub">No openings this day.</span>'}</div>
   ${c?`<div class="note warn" style="margin-top:12px">Overlaps ${esc(pname(PT(c.pid)))} at ${fmtT(c.start)}. You can still double-book.</div>`:bc?`<div class="note warn" style="margin-top:12px">This is in blocked time (${esc(bc.reason||'Blocked')}). You can still book it.</div>`:outside?`<div class="note warn" style="margin-top:12px">Outside ${esc(ST(B.stid).name)}'s working hours.</div>`:''}
   ${a?'':`<label for="bkRep">Repeat</label><div class="row"><select id="bkRep" data-act="bkSet" data-k="rep"><option value="none">Does not repeat</option><option value="7" ${B.rep==='7'?'selected':''}>Every week</option><option value="14" ${B.rep==='14'?'selected':''}>Every 2 weeks</option></select>
   ${B.rep!=='none'?`<select id="bkRepN" data-act="bkSet" data-k="repN">${[2,3,4,5,6,8,10,12].map(n=>`<option ${+B.repN===n?'selected':''}>${n}</option>`).join('')}</select>`:''}</div>${B.rep!=='none'?'<p class="hint">Number of visits in total. Any that clash are skipped and listed for you.</p>':''}
   <label for="bkN">Notes</label><input id="bkN" placeholder="Optional">
   <label class="chk" style="margin-top:14px"><input type="checkbox" id="bkC" checked> Send confirmation (email${D.notif.confirm.sms?' and text':''}) <span class="hint">· queued until email is connected</span></label>
   <label class="chk"><input type="checkbox" id="bkI" checked> Send intake form if not done</label>`}
   ${a?`<label class="chk" style="margin-top:14px"><input type="checkbox" id="bkC" checked> Tell the patient about the new time</label>`:''}`,
   `<button class="btn p big" data-act="bkSave">${a?'Save changes':'Book appointment'}</button>`);
}
ACT.bkNewPt=()=>{UI.bk.newPt=!UI.bk.newPt;UI.bk.dupOk=false;drawBook()};
// one existing patient by exact phone or email: the visible list first, then (for staff limited to their own patients) the clinic's records
const digits10=v=>String(v||'').replace(/\D/g,'').slice(-10);
function localMatch(email,phone){const e=String(email||'').trim().toLowerCase(),ph=digits10(phone);
  return D.patients.find(p=>(e&&String(p.email||'').trim().toLowerCase()===e)||(ph.length===10&&digits10(p.phone)===ph))}
async function findDup(email,phone){const m=localMatch(email,phone);if(m||can('all'))return m||null;
  for(const q of [String(email||'').trim(),String(phone||'').trim()]){if(!q||(q.indexOf('@')<0&&digits10(q).length<10))continue;const r=window.SYNC&&SYNC.findPatient?await SYNC.findPatient(q):null;if(r)return r}return null}
function dupNote(p){let n=$('#dupNote');if(!n){n=document.createElement('div');n.id='dupNote';n.className='note warn';n.style.marginTop='10px';const at=$('#nP');(at?at.closest('.row'):$('#drawer .body')||$('#drawer')).after(n)}
  n.innerHTML=`<b>${esc(pname(p))} is already on file</b> with this ${digits10($('#nP').value).length===10&&digits10(p.phone)===digits10($('#nP').value)?'phone number':'email'}${p.dob?' (born '+fmtD(p.dob,{year:'numeric',month:'short',day:'numeric'})+')':''}. Book them instead of making a second file?<div class="bar" style="margin:8px 0 0"><button class="btn p s" data-act="bkUseDup" data-p="${p.id}">Book ${esc(p.first||pname(p))}</button><button class="btn s" data-act="bkDupOk">It's a different person, create a new file</button></div>`;n.scrollIntoView({block:'nearest'})}
ACT.bkUseDup=el=>{KEEP.d.clear();UI.bk.newPt=false;UI.bk.pid=el.dataset.p;UI.bk.dupOk=false;drawBook();toast('Booking '+pname(PT(el.dataset.p)))};
ACT.bkDupOk=()=>{UI.bk.dupOk=true;ACT.bkSave()};
ACT.bkFind=async()=>{const q=($('#bkFind').value||'').trim();if(!q)return toast('Type their full phone number or email');
  if(q.indexOf('@')<0&&digits10(q).length<10)return toast('Type the full 10-digit phone number');
  const m=localMatch(q.indexOf('@')>=0?q:'',q.indexOf('@')<0?q:'');if(m){UI.bk.pid=m.id;drawBook();return}
  try{const p=await SYNC.findPatient(q);if(!p)return toast('No patient on file with that exact '+(q.indexOf('@')>=0?'email':'phone number'));UI.bk.pid=p.id||UI.bk.pid;drawBook();toast('Found '+pname(p))}catch(e){toast(e.message)}};
ACT.bkSet=el=>{const B=UI.bk,k=el.dataset.k;B[k]=el.value;
  if(k==='stid'&&!SV(B.sid).staff.includes(B.stid))B.sid=(D.services.find(v=>v.staff.includes(B.stid))||SV(B.sid)||D.services[0]).id;
  if(k==='sid'||k==='stid'){if(!SV(B.sid).modes.includes(B.mode))B.mode=SV(B.sid).modes[0]}
  if(k==='stid'||k==='date'||(k==='sid'&&!B.resched))B.start='';
  if(k!=='pid')drawBook()};
ACT.bkMode=el=>{UI.bk.mode=el.dataset.v;drawBook()};
ACT.bkTime=el=>{UI.bk.start=el.dataset.v;drawBook()};
ACT.bkSave=async()=>{
  const B=UI.bk,v=SV(B.sid);
  if(!B.start)return toast('Pick a time');
  if(B.resched){const a=AP(B.resched);const old=fmtD(a.date)+' '+fmtT(a.start),was={date:a.date,start:a.start,stid:a.stid,sid:a.sid,mode:a.mode};
    Object.assign(a,{stid:B.stid,date:B.date,start:B.start,direct:!!($('#bkDir')&&$('#bkDir').checked)});if(!a.inv)Object.assign(a,{sid:B.sid,mode:B.mode||a.mode});
    const moved=was.date!==a.date||was.start!==a.start||was.stid!==a.stid,svcChanged=was.sid!==a.sid||was.mode!==a.mode;
    if(moved)staffNotify('resched',a,was);
    if(a.mode!=='virtual'&&v.room){const r=freeRoom(a.date,a.start,v.mins,a.id);a.room=r?r.id:a.room}
    if($('#bkC').checked&&(moved||svcChanged))send('Rescheduled','Email',a.pid,fillTpl(moved?'Your {service} has moved to {date} at {time} with {practitioner}.':'Your appointment on {date} at {time} with {practitioner} is now a {service}.',a),a.id);
    audit((moved?'Rescheduled appointment from '+old:'')+(moved&&svcChanged?'; ':'')+(svcChanged?'Changed visit to '+SV(a.sid).name+' ('+modeLabel(a.mode)+')':''),a.pid);save();UI.sched.date=a.date;UI.schedScrolled=false;render();openAppt(a.id);return toast(moved?'Appointment moved':svcChanged?'Appointment updated':'No changes')}
  let pid=B.pid;
  if(B.newPt){const f=$('#nF').value.trim(),l=$('#nL').value.trim();if(!f||!l)return toast('Enter the patient’s first and last name');
    if(!B.dupOk){let dup=null;try{dup=await findDup($('#nE').value,$('#nP').value)}catch(e){return toast(e.message)}if(dup)return dupNote(dup)}
    const p={id:uid(),first:f,last:l,pref:'',dob:'',sex:'',email:$('#nE').value.trim(),phone:$('#nP').value.trim(),address:'',emerg:'',alert:'',tags:[],remind:{email:true,sms:true},card:'',created:TODAY,plan:null,files:[],family:''};D.patients.push(p);pid=p.id;audit('Created patient',pid)}
  if(!pid)return toast('Choose a patient');
  const n=B.rep==='none'?1:+B.repN,gap=B.rep==='none'?0:+B.rep,grp=n>1?uid():'',made=[],skipped=[];
  for(let i=0;i<n;i++){const date=addDays(B.date,i*gap);
    if(i>0&&clash(B.stid,date,B.start,v.mins)){skipped.push(date);continue}
    const a={id:uid(),pid,sid:B.sid,stid:B.stid,date,start:B.start,mode:B.mode,room:'',status:'booked',inv:'',notes:$('#bkN').value,via:'staff',created:TODAY,createdAt:nowStamp(),grp,direct:!!($('#bkDir')&&$('#bkDir').checked)};
    if(a.mode!=='virtual'&&v.room){const r=freeRoom(date,B.start,v.mins);a.room=r?r.id:''}
    D.appts.push(a);made.push(a)}
  const a=made[0];
  if($('#bkC').checked){send('Confirmation','Email',pid,fillTpl(D.notif.tpl.confirm,a)+(n>1?` (${made.length} visits booked)`:''),a.id);if(D.notif.confirm.sms&&PT(pid).remind.sms)send('Confirmation','SMS',pid,fillTpl(D.notif.tpl.sms,a))}
  if($('#bkI').checked&&!D.responses.some(r=>r.pid===pid&&r.fid==='f1')){D.responses.push({id:uid(),pid,fid:'f1',status:'sent',sent:TODAY,done:'',a:{}});send('Intake form','Email',pid,fillTpl(D.notif.tpl.intake,a))}
  if(SV(B.sid).id==='v4'&&!D.responses.some(r=>r.pid===pid&&r.fid==='f2')){D.responses.push({id:uid(),pid,fid:'f2',status:'sent',sent:TODAY,done:'',a:{}})}
  staffNotify('book',made);
  audit('Booked '+made.length+' appointment'+(made.length>1?'s':''),pid);save();
  UI.sched.date=a.date;UI.schedScrolled=false;render();openAppt(a.id);
  toast(made.length>1?`${made.length} visits booked${skipped.length?', '+skipped.length+' skipped (clash)':''}`:'Appointment booked');
};

/* ---------- waitlist matching ---------- */
/* visible hours: from earliest shift start to latest shift end of the people shown, widened for any appointment or block outside that */
function schedRange(cols){
  let lo=24*60,hi=0;
  cols.forEach(c=>{const sh=c.st.shifts[dow(c.date)];if(sh&&!c.st.off.includes(c.date)){lo=Math.min(lo,toMin(sh.s));hi=Math.max(hi,toMin(sh.e))}
    D.appts.filter(a=>a.stid===c.st.id&&a.date===c.date&&(a.status!=='cancelled'||UI.showCancelled)).forEach(a=>{lo=Math.min(lo,toMin(a.start));hi=Math.max(hi,apEnd(a))});
    blocksFor(c.st.id,c.date).filter(b=>!b.all).forEach(b=>{lo=Math.min(lo,toMin(b.s));hi=Math.max(hi,toMin(b.e))})});
  if(lo>=hi){lo=9*60;hi=17*60}
  return[Math.floor(lo/60)*60,Math.min(24*60,Math.ceil(hi/60)*60)];
}
/* waitlisted patients who could be seen by this person on this day */
function waitFor(date,stid){
  if(date<TODAY)return[];
  return(D.waitlist||[]).filter(w=>{const v=SV(w.sid);if(!v||v.id==='?')return false;
    if(w.stid==='any'?!(v.staff||[]).includes(stid):w.stid!==stid)return false;
    if(!(w.days||[]).includes(dow(date))||(w.until&&date>w.until))return false;
    if(D.appts.some(a=>a.pid===w.pid&&a.date===date&&apLive(a)))return false;
    return true});
}
function waitOpen(w,date,stid){const v=SV(w.sid);return freeSlots(stid,date,v.mins).filter(t=>w.time==='any'||tod(t)===w.time)}
function waitChips(date,stid){
  const ws=waitFor(date,stid);if(!ws.length)return'';
  const show=ws.slice(0,3);
  return`<div class="wl">${show.map(w=>{const n=waitOpen(w,date,stid).length;return`<button class="wlchip ${n?'':'nofit'}" data-act="waitDay" data-w="${w.id}" data-d="${date}" data-s="${stid}" title="${esc(pname(PT(w.pid)))} · ${esc(SV(w.sid).name)} · ${w.time==='any'?'any time':w.time}${n?' · '+n+' open times':' · no open time that fits'}"><i></i>${(()=>{const q=PT(w.pid)||{};return esc((q.pref||q.first||'?')+' '+(q.last||'').slice(0,1))})()}<span>${w.time==='any'?'any':w.time.slice(0,2)==='mo'?'am':w.time.slice(0,2)==='af'?'pm':'eve'}</span></button>`}).join('')}${ws.length>3?`<button class="wlchip more" data-act="waitDayAll" data-d="${date}" data-s="${stid}">+${ws.length-3} more</button>`:''}</div>`;
}
ACT.waitDayAll=el=>{const{d,s}=el.dataset,ws=waitFor(d,s);
  drawer('Waitlist · '+fmtD(d,{weekday:'short',month:'short',day:'numeric'}),`<p class="sub">${esc(stName(s))} · ${ws.length} waiting patients could fit this day.</p><div class="list">${ws.map(w=>{const n=waitOpen(w,d,s).length;return`<div class="item"><div class="m"><b>${esc(pname(PT(w.pid)))}</b><small>${esc(SV(w.sid).name)} · ${w.time==='any'?'any time':w.time} · ${n?n+' open times':'no open time that fits'}</small></div><button class="btn s ${n?'p':''}" data-act="waitDay" data-w="${w.id}" data-d="${d}" data-s="${s}">Choose time</button></div>`}).join('')}</div>`,`<button class="btn" data-act="closeDrawer">Close</button>`)};
function waitMode(w,v){const nt=w.note||'';return /video|virtual/i.test(nt)&&v.modes.includes('virtual')?'virtual':/home/i.test(nt)&&v.modes.includes('in-home')?'in-home':/clinic|in.?person/i.test(nt)&&v.modes.includes('in-person')?'in-person':v.modes[0]}
ACT.wlSvc=el=>{UI.wsel.sid=el.value;ACT.waitDay({dataset:{w:UI.wsel.wid,d:UI.wsel.d,s:UI.wsel.s}})};
ACT.wlMode=el=>{UI.wsel.mode=el.dataset.v;ACT.waitDay({dataset:{w:UI.wsel.wid,d:UI.wsel.d,s:UI.wsel.s}})};
ACT.waitDay=el=>{const{w:wid,d,s}=el.dataset,w=D.waitlist.find(x=>x.id===wid);if(!w)return toast('No longer on the waitlist');
  /* staff can book a different treatment or visit type than the one requested */
  if(!UI.wsel||UI.wsel.wid!==wid)UI.wsel={wid,sid:w.sid,mode:''};UI.wsel.d=d;UI.wsel.s=s;
  const sv=SV(UI.wsel.sid)||SV(w.sid),wq={...w,sid:sv.id};
  if(!sv.modes.includes(UI.wsel.mode))UI.wsel.mode=waitMode(w,sv);
  const p=PT(w.pid),v=sv,slots=waitOpen(wq,d,s),other=freeSlots(s,d,v.mins).filter(t=>!slots.includes(t));
  const pick=`<div class="row"><div><label for="wlSv">Treatment to book</label><select id="wlSv" data-act="wlSvc">${svOptions(sv.id,D.services.some(x=>x.staff.includes(s))?s:'')}</select></div>
   <div><label>Visit type</label><div class="seg">${sv.modes.map(m=>`<button class="${UI.wsel.mode===m?'on':''}" data-act="wlMode" data-v="${m}">${modeLabel(m)}</button>`).join('')}</div></div></div>${sv.id!==w.sid?`<p class="hint">They asked for ${esc(SV(w.sid).name)}; you're booking ${esc(sv.name)} (${sv.mins} min).</p>`:''}`;
  const btn=t=>`<button class="btn s slotpick" data-act="waitBookNow" data-w="${w.id}" data-d="${d}" data-s="${s}" data-t="${t}">${fmtT(t)}</button>`;
  drawer('Book from waitlist',`<div class="note"><b>${esc(pname(p))}</b> is waiting for <b>${esc(SV(w.sid).name)}</b> (${SV(w.sid).mins} min).<br><small>Prefers ${w.time==='any'?'any time':w.time} · ${(w.days||[]).map(x=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][x]).join(', ')}${w.until?' · until '+fmtD(w.until):''}${w.stid==='any'?' · any therapist':''}<br>${w.via==='online'?'Requested online by the patient':w.by?'Added by '+esc(stName(w.by)):'Added by staff'}${w.created?' on '+fmtD(w.created):''}${w.note?'<br>“'+esc(w.note)+'”':''}</small></div>
   ${pick}
   <h3 style="margin:14px 0 6px">${esc(stName(s))} · ${fmtD(d,{weekday:'long',month:'long',day:'numeric'})}</h3>
   ${slots.length?`<p class="sub">Click a time to book it right away.</p><div class="slotgrid">${slots.map(btn).join('')}</div>`:`<p class="sub">No open time that matches their ${w.time} preference.</p>`}
   ${other.length?`<details ${slots.length?'':'open'}><summary class="sub" style="cursor:pointer;margin:10px 0 6px">Other open times (${other.length})</summary><div class="slotgrid">${other.map(btn).join('')}</div></details>`:''}
   ${!slots.length&&!other.length?'<p class="sub">This day is fully booked.</p>':''}
   <label class="chk" style="margin-top:14px"><input type="checkbox" id="wlRemove" checked> Take them off the waitlist after booking</label>
   <label class="chk"><input type="checkbox" id="wlConfirm" checked> Send booking confirmation</label>`,
   `<button class="btn" data-act="waitBook" data-w="${w.id}" data-d="${d}" data-t="${slots[0]||other[0]||''}" data-s="${s}">Open full booking form</button><button class="btn" data-act="closeDrawer">Cancel</button>`)};
ACT.waitBookNow=el=>{const{w:wid,d,s,t}=el.dataset,w=D.waitlist.find(x=>x.id===wid);if(!w)return toast('No longer on the waitlist');
  const sel=UI.wsel&&UI.wsel.wid===wid?UI.wsel:null,v=SV(sel?sel.sid:w.sid)||SV(w.sid);if(!freeSlots(s,d,v.mins).includes(t)){toast('That time was just taken');return ACT.waitDay(el)}
  const pref=sel&&v.modes.includes(sel.mode)?sel.mode:waitMode(w,v);
  const a={id:uid(),pid:w.pid,sid:v.id,stid:s,date:d,start:t,mode:pref,room:'',status:'booked',inv:'',notes:'Booked from waitlist',direct:w.stid!=='any',via:'staff',created:TODAY,createdAt:nowStamp(),grp:''};
  D.appts.push(a);staffNotify('book',a);
  const rm=$('#wlRemove')?.checked!==false,cf=$('#wlConfirm')?.checked!==false;
  if(rm)D.waitlist=D.waitlist.filter(x=>x.id!==w.id);
  if(cf&&D.notif&&D.notif.tpl&&D.notif.tpl.confirm){send('Confirmation','Email',w.pid,fillTpl(D.notif.tpl.confirm,a),a.id)}
  audit('Booked from waitlist: '+v.name+' '+d+' '+t,w.pid);save();
  ACT.closeDrawer();render();openAppt(a.id);toast(pname(PT(w.pid))+' booked '+fmtD(d,{weekday:'short',month:'short',day:'numeric'})+' at '+fmtT(t))};

function tod(t){const m=toMin(t);return m<720?'morning':m<1020?'afternoon':'evening'}
function waitMatches(date,start,mins,stid){
  return D.waitlist.filter(w=>{const v=SV(w.sid);if(!v||v.mins>mins)return false;
    if(w.stid==='any'?!v.staff.includes(stid):w.stid!==stid)return false;
    if(!w.days.includes(dow(date))||date>w.until)return false;
    if(w.time!=='any'&&w.time!==tod(start))return false;
    if(D.appts.some(a=>a.pid===w.pid&&a.date===date&&apLive(a)))return false;
    return true});
}
function waitlistOffer(date,start,stid,mins,msg){
  const m=waitMatches(date,start,mins,stid);
  drawer('Fill this spot from the waitlist',`<div class="note">${esc(msg||'')} ${esc(stName(stid))} is now free ${fmtD(date)} at ${fmtT(start)}.</div>
   <p>${m.length} waitlisted patient${m.length>1?'s':''} match. Notify them all and the first to book gets it, or book one directly.</p>
   <div class="list">${m.map(w=>`<div class="item"><div class="m"><b>${esc(pname(PT(w.pid)))}</b><small>${esc(SV(w.sid).name)} · ${w.time==='any'?'any time':w.time}${w.note?' · '+esc(w.note):''}</small></div><button class="btn s" data-act="waitBook" data-w="${w.id}" data-d="${date}" data-t="${start}" data-s="${stid}">Book</button></div>`).join('')}</div>`,
   `<button class="btn p" data-act="waitNotify" data-d="${date}" data-t="${start}" data-s="${stid}" data-m="${mins}">Notify all ${m.length}</button><button class="btn" data-act="closeDrawer">Not now</button>`);
}
ACT.waitNotify=el=>{const{d,t,s,m}=el.dataset;const list=waitMatches(d,t,+m,s);list.forEach(w=>{const a={pid:w.pid,sid:w.sid,stid:s,date:d,start:t};send('Waitlist alert','Email',w.pid,fillTpl(D.notif.tpl.waitlist,a));if(PT(w.pid).remind.sms)send('Waitlist alert','SMS',w.pid,fillTpl(D.notif.tpl.waitlist,a));w.notified=nowStamp()});save();ACT.closeDrawer();render();toast(list.length+' patients notified')};
ACT.waitBook=el=>{const w=D.waitlist.find(x=>x.id===el.dataset.w),sel=UI.wsel&&UI.wsel.wid===w.id?UI.wsel:null;bookDrawer({stid:el.dataset.s,date:el.dataset.d,start:el.dataset.t,pid:w.pid,sid:sel?sel.sid:w.sid,mode:sel?sel.mode:''})};

/* tasks */
ACT.newTask=()=>drawer('New task',`<label for="tkT">Task</label><input id="tkT"><div class="row"><div><label for="tkD">Due</label><input type="date" id="tkD" value="${TODAY}"></div><div><label for="tkW">Assigned to</label><select id="tkW">${stOptions(D.me)}</select></div></div><label for="tkP">Related patient (optional)</label><select id="tkP"><option value="">None</option>${ptOptions()}</select>`,`<button class="btn p" data-act="saveTask">Add task</button>`);
ACT.saveTask=()=>{const t=$('#tkT').value.trim();if(!t)return toast('Describe the task');D.tasks.push({id:uid(),text:t,due:$('#tkD').value||TODAY,who:$('#tkW').value,done:false,pid:$('#tkP').value});save();ACT.closeDrawer();render();toast('Task added')};
ACT.taskDone=el=>{const t=D.tasks.find(x=>x.id===el.dataset.k);t.done=true;save();setTimeout(render,250);toast('Task done')};

/* ---------- blocked time (breaks, meetings, travel) ---------- */
var BLOCK_REASONS=['Break','Lunch','Meeting','Travel','Admin time','Personal','Training'];
function blocksFor(stid,date){return(D.blocks||[]).filter(b=>b.stid===stid&&b.date===date)}
function blockRange(b){const sh=(ST(b.stid)||{shifts:{}}).shifts[dow(b.date)];return b.all?[0,24*60]:[toMin(b.s),toMin(b.e)]}
function blockClash(stid,date,s,e,ignore){const a=toMin(s),z=toMin(e);return blocksFor(stid,date).find(b=>b.id!==ignore&&(()=>{const[x,y]=blockRange(b);return a<y&&z>x})())}
function kindSeg(){const k=UI.bk.kind;return`<div class="seg" style="margin-bottom:6px"><button class="${k==='appt'?'on':''}" data-act="bkKind" data-v="appt">Appointment</button><button class="${k==='block'?'on':''}" data-act="bkKind" data-v="block">Block time</button></div>`}
ACT.bkKind=el=>{UI.bk.kind=el.dataset.v;drawBook()};
ACT.blockTime=()=>bookDrawer({kind:'block',stid:(bookStaff().find(s=>s.id===D.me)||bookStaff()[0]||D.staff.find(s=>s.bookable)).id,date:UI.sched.date});
function drawBlock(){
  const B=UI.bk,ed=B.editId?D.blocks.find(x=>x.id===B.editId):null;
  if(!B.bs){B.bs=B.start||'12:00';B.be=toT(Math.min(toMin(B.bs)+60,23*60+45))}
  const hits=B.all?D.appts.filter(a=>a.stid===B.stid&&a.date===B.date&&a.status==='booked'):D.appts.filter(a=>a.stid===B.stid&&a.date===B.date&&a.status==='booked'&&toMin(a.start)<toMin(B.be)&&apEnd(a)>toMin(B.bs));
  drawer(ed?'Edit blocked time':'Block time',`
   ${ed?'':kindSeg()}
   <p class="sub">Blocked time can't be booked online. You can still book over it yourself.</p>
   <label for="blSt">Practitioner</label><select id="blSt" data-act="blSet" data-k="stid">${stOptions(B.stid,true)}</select>
   <label>Reason</label><div class="chips">${BLOCK_REASONS.map(r=>`<button class="chip ${B.reason===r?'on':''}" data-act="blReason" data-v="${r}">${r}</button>`).join('')}</div>
   <input id="blR" style="margin-top:8px" value="${esc(B.reason)}" data-act="blSet" data-k="reason" placeholder="Or type a reason">
   <label for="blD">Date</label><input type="date" id="blD" value="${B.date}" data-act="blSet" data-k="date">
   <label class="chk" style="margin-top:12px"><input type="checkbox" data-act="blAll" ${B.all?'checked':''}> All day</label>
   ${B.all?'':`<div class="row"><div><label for="blS">From</label><select id="blS" data-act="blSet" data-k="bs">${timeOptions(B.bs,'06:00','22:00')}</select></div><div><label for="blE">To</label><select id="blE" data-act="blSet" data-k="be">${timeOptions(B.be,'06:15','23:00')}</select></div></div>`}
   ${ed?'':`<label for="blRep">Repeat</label><div class="row"><select id="blRep" data-act="blSet" data-k="rep"><option value="none">Just this day</option><option value="1" ${B.rep==='1'?'selected':''}>Every day (Mon–Sat)</option><option value="7" ${B.rep==='7'?'selected':''}>Every week</option></select>
   ${B.rep!=='none'?`<select data-act="blSet" data-k="repN">${[2,4,6,8,12,26,52].map(n=>`<option ${+B.repN===n?'selected':''}>${n}</option>`).join('')}</select>`:''}</div>${B.rep!=='none'?`<p class="hint">How many ${B.rep==='1'?'working days':'weeks'} in total.</p>`:''}`}
   ${hits.length?`<div class="note warn" style="margin-top:12px">${hits.length} booked appointment${hits.length>1?'s':''} already in this time: ${hits.map(a=>esc(pname(PT(a.pid)))+' '+fmtT(a.start)).join(', ')}. Blocking won't move them.</div>`:''}`,
   `<button class="btn p big" data-act="blSave">${ed?'Save':'Block time'}</button>${ed?`<button class="btn d" data-act="blDelete" data-b="${ed.id}">Remove block</button>`:''}`);
}
ACT.blSet=el=>{const B=UI.bk;B[el.dataset.k]=el.value;if(el.dataset.k==='bs'&&toMin(B.be)<=toMin(B.bs))B.be=toT(toMin(B.bs)+30);if(el.dataset.k!=='reason')drawBlock()};
ACT.blReason=el=>{UI.bk.reason=el.dataset.v;drawBlock()};
ACT.blAll=el=>{UI.bk.all=el.checked;drawBlock()};
ACT.blSave=()=>{
  const B=UI.bk;B.reason=($('#blR').value||'').trim()||'Blocked';
  if(!B.all&&toMin(B.be)<=toMin(B.bs))return toast('End time must be after the start time');
  if(!D.blocks)D.blocks=[];
  if(B.editId){Object.assign(D.blocks.find(x=>x.id===B.editId),{stid:B.stid,date:B.date,s:B.bs,e:B.be,all:B.all,reason:B.reason});save();ACT.closeDrawer();render();return toast('Saved')}
  const n=B.rep==='none'?1:+B.repN,grp=n>1?uid():'',made=[];let d=B.date;
  while(made.length<n){if(B.rep!=='1'||dow(d)!==0)made.push({id:uid(),stid:B.stid,date:d,s:B.bs,e:B.be,all:B.all,reason:B.reason,grp});d=addDays(d,B.rep==='7'?7:1);if(made.length>400)break}
  D.blocks.push(...made);save();UI.sched.date=B.date;ACT.closeDrawer();render();toast(made.length>1?made.length+' blocks added':'Time blocked');
};
ACT.openBlock=el=>{const b=D.blocks.find(x=>x.id===el.dataset.b);if(!b)return;
  UI.bk={kind:'block',editId:b.id,stid:b.stid,date:b.date,bs:b.s||'09:00',be:b.e||'10:00',all:!!b.all,reason:b.reason,rep:'none',repN:4,grp:b.grp};drawBlock()};
ACT.blDelete=el=>{const b=D.blocks.find(x=>x.id===el.dataset.b);
  if(b.grp&&D.blocks.filter(x=>x.grp===b.grp&&x.date>b.date).length)return drawer('Remove block',`<p>This block repeats. Remove just this one, or this one and all later ones?</p>`,`<button class="btn p" data-act="blDel" data-b="${b.id}" data-all="0">Just this one</button><button class="btn" data-act="blDel" data-b="${b.id}" data-all="1">This and later ones</button>`);
  ACT.blDel({dataset:{b:b.id,all:'0'}})};
ACT.blDel=el=>{const b=D.blocks.find(x=>x.id===el.dataset.b);D.blocks=D.blocks.filter(x=>el.dataset.all==='1'?!(x.grp===b.grp&&x.date>=b.date):x.id!==b.id);save();ACT.closeDrawer();render();toast('Block removed')};

ACT.goServices=()=>{ACT.closeDrawer();UI.stab='services';location.hash='setup'};

/* ---------- My schedule: a practitioner changes their own hours, time off and treatments ---------- */
// saved through the database's own checks (set_my_hours / set_my_time_off / set_my_services), never by editing Setup records directly
async function selfSave(fn,args,local){
  if(SYNC.sb){const{error}=await SYNC.sb.rpc(fn,args);if(error)throw new Error(error.message)}
  local()}
const DOW=[1,2,3,4,5,6,0];
function myClashes(s,shifts,off){const end=addDays(TODAY,90);
  return D.appts.filter(a=>a.stid===s.id&&a.status==='booked'&&a.date>=TODAY&&a.date<=end).filter(a=>{const h=shifts[dow(a.date)],st=toMin(a.start),en=st+SV(a.sid).mins;
    return off.includes(a.date)||!h||st<toMin(h.s)||en>toMin(h.e)||(h.bs&&h.be&&st<toMin(h.be)&&en>toMin(h.bs))}).sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start))}
VIEW.mysched=()=>{const s=me();
  if(!s||!s.bookable||!can('selfedit'))return'<h1>My schedule</h1><div class="note">Only practitioners with a schedule can change their own hours here. Ask an admin.</div>';
  if(!UI.ms||UI.ms.id!==s.id)UI.ms={id:s.id,shifts:JSON.parse(JSON.stringify(s.shifts||{})),svc:D.services.filter(v=>v.staff.includes(s.id)).map(v=>v.id)};
  const M=UI.ms,dirtyH=JSON.stringify(M.shifts)!==JSON.stringify(s.shifts||{}),mineSvc=D.services.filter(v=>v.staff.includes(s.id)).map(v=>v.id),dirtyS=JSON.stringify([...M.svc].sort())!==JSON.stringify([...mineSvc].sort());
  const clash=myClashes(s,M.shifts,s.off||[]),offUp=(s.off||[]).filter(d=>d>=TODAY);
  const cats=[...new Set(D.services.map(v=>v.cat||'Other'))];
  return`<h1>My schedule</h1><p class="sub">Your own hours, time off and treatments. Online booking updates right away.</p>
  ${clash.length?`<div class="card" style="margin:0 0 16px;border-left:4px solid var(--coral)"><h3>${clash.length} booked visit${clash.length>1?'s':''} outside your hours or on time off</h3><p class="sub" style="margin-top:0">These patients are still booked. Reception has a task to move them, or open one to change it.</p>
    ${clash.slice(0,12).map(a=>`<p style="margin:4px 0"><button class="link" data-act="appt" data-a="${a.id}">${fmtD(a.date,{weekday:'short',month:'short',day:'numeric'})} ${fmtT(a.start)}: ${esc(pname(PT(a.pid)))}</button> · ${esc(SV(a.sid).name)}</p>`).join('')}</div>`:''}

  <div class="card accwrap">
  ${sec('ms_hours','Weekly hours',hoursSummary(s.shifts)+(dirtyH?' · <b style="color:var(--coral)">not saved</b>':''),`<table class="stack"><thead><tr><th>Day</th><th>Works</th><th>Start</th><th>End</th><th>Break from</th><th>Break to</th></tr></thead><tbody>${DOW.map(d=>{const h=M.shifts[d];return`<tr><td><b>${DAYS[d]}</b></td><td><input type="checkbox" data-act="msOn" data-d="${d}" ${h?'checked':''} aria-label="Works on ${DAYS[d]}"></td>
     ${h?['s','e','bs','be'].map(k=>`<td><select data-act="msSet" data-d="${d}" data-k="${k}" aria-label="${DAYS[d]} ${k}">${k[0]==='b'?'<option value="">None</option>':''}${timeOptions(h[k],'06:00','22:00')}</select></td>`).join(''):'<td colspan="4" class="sub">Off</td>'}</tr>`}).join('')}</tbody></table>
    <div class="bar"><button class="btn p" data-act="msSaveHours" ${dirtyH?'':'disabled'}>Save hours</button>${dirtyH?'<button class="btn" data-act="msUndo">Undo changes</button><span class="sub">Not saved yet</span>':''}</div>`)}
  ${sec('ms_off','Time off',offSummary(s.off),`<p class="sub" style="margin-top:0">Patients can't book you on these days.</p>
    <div class="row"><div><label for="msFrom">From</label><input type="date" id="msFrom" min="${TODAY}"></div><div><label for="msTo">To (optional)</label><input type="date" id="msTo" min="${TODAY}"></div></div>
    <div class="bar"><button class="btn p" data-act="msAddOff">Add time off</button></div>
    <div class="chips">${offUp.map(d=>`<span class="chip">${fmtD(d,{weekday:'short',month:'short',day:'numeric'})} <button class="link" data-act="msDelOff" data-d="${d}" aria-label="Remove ${fmtD(d)}">✕</button></span>`).join('')||'<span class="sub">No time off booked.</span>'}</div>`)}
  ${sec('ms_svc','Treatments I offer',mineSvc.length+' treatment'+(mineSvc.length===1?'':'s')+(dirtyS?' · <b style="color:var(--coral)">not saved</b>':''),`<p class="sub" style="margin-top:0">Patients can book you only for what's ticked.</p>
   ${cats.map(c=>`<p class="hint" style="margin:12px 0 4px;font-weight:700;text-transform:uppercase;letter-spacing:.4px">${esc(c)}</p><div class="msgrid">${D.services.filter(v=>(v.cat||'Other')===c).map(v=>`<label class="chk"><input type="checkbox" data-act="msSvc" data-v="${v.id}" ${M.svc.includes(v.id)?'checked':''}> <span>${esc(v.name)} <small class="sub">${v.mins} min</small></span></label>`).join('')}</div>`).join('')}
   <div class="bar" style="margin-top:12px"><button class="btn p" data-act="msSaveSvc" ${dirtyS?'':'disabled'}>Save treatments</button>${dirtyS?'<span class="sub">Not saved yet</span>':''}</div>`)}
  </div>${can('chart')&&typeof sigCard==='function'?`<div style="margin-top:16px">${sigCard(s,true)}</div>`:''}`};
ACT.msOn=el=>{const d=el.dataset.d;if(el.checked)UI.ms.shifts[d]={s:'09:00',e:'17:00',bs:'',be:''};else delete UI.ms.shifts[d];render()};
ACT.msSet=el=>{const h=UI.ms.shifts[el.dataset.d],k=el.dataset.k;h[k]=el.value;if(k==='bs'&&!el.value)h.be='';if(k==='bs'&&el.value&&!h.be)h.be=toT(toMin(el.value)+30);
  if(toMin(h.e)<=toMin(h.s)){toast('End must be after start');h.e=toT(toMin(h.s)+60)}if(h.bs&&h.be&&toMin(h.be)<=toMin(h.bs))h.be=toT(toMin(h.bs)+30);render()};
ACT.msUndo=()=>{UI.ms=null;render()};
ACT.msSvc=el=>{const v=el.dataset.v;UI.ms.svc=el.checked?[...new Set([...UI.ms.svc,v])]:UI.ms.svc.filter(x=>x!==v);render()};
function msTask(s,what){const n=myClashes(s,s.shifts||{},s.off||[]).length;if(!n)return;const adm=D.staff.find(x=>x.access==='frontdesk')||D.staff.find(x=>x.access==='admin')||s;
  D.tasks.push({id:uid(),text:`${s.name} ${what}: ${n} booked visit${n>1?'s':''} now fall outside their hours or on time off. Please move them.`,due:TODAY,who:adm.id,done:false,pid:''});save()}
ACT.msSaveHours=async el=>{const s=me(),sh=JSON.parse(JSON.stringify(UI.ms.shifts));el.disabled=true;
  try{await selfSave('set_my_hours',{p:sh},()=>{s.shifts=sh});msTask(s,'changed their hours');toast('Hours saved. Online booking is updated.');render()}catch(e){el.disabled=false;toast(e.message)}};
ACT.msSaveSvc=async el=>{const s=me(),ids=[...UI.ms.svc];el.disabled=true;
  try{await selfSave('set_my_services',{p:ids},()=>{D.services.forEach(v=>{const on=ids.includes(v.id),has=v.staff.includes(s.id);if(on&&!has)v.staff.push(s.id);if(!on&&has)v.staff=v.staff.filter(x=>x!==s.id)})});toast('Treatments saved');render()}catch(e){el.disabled=false;toast(e.message)}};
async function msOff(list,msg){const s=me();try{await selfSave('set_my_time_off',{p:list},()=>{s.off=[...list].sort()});toast(msg);return true}catch(e){toast(e.message);return false}}
ACT.msAddOff=async()=>{const f=$('#msFrom').value,t=$('#msTo').value||f;if(!f)return toast('Pick a start date');if(t<f)return toast('The end date is before the start date');
  const days=[];for(let d=f;d<=t;d=addDays(d,1)){days.push(d);if(days.length>120)break}const s=me();
  if(await msOff([...new Set([...(s.off||[]),...days])],days.length>1?`${days.length} days off added`:'Day off added')){msTask(s,'added time off');render()}};
ACT.msDelOff=async el=>{const s=me();if(await msOff((s.off||[]).filter(d=>d!==el.dataset.d),'Day off removed'))render()};
