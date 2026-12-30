/* core: helpers, data, store, shell */
var $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
var esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
var pad=n=>String(n).padStart(2,'0');
var ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
var addDays=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return ymd(d)};
var dow=s=>new Date(s+'T12:00').getDay();
var toMin=t=>{const[h,m]=String(t).split(':').map(Number);return h*60+(m||0)};
var toT=m=>pad(Math.floor(m/60))+':'+pad(m%60);
var fmtT=t=>{let[h,m]=String(t).split(':').map(Number);const ap=h>=12?'pm':'am';h=h%12||12;return h+':'+pad(m)+' '+ap};
var fmtD=(s,o)=>s?new Date(s+'T12:00').toLocaleDateString('en-CA',o||{weekday:'short',month:'short',day:'numeric'}):'—';
var fmtDL=s=>fmtD(s,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
var money=n=>(n<0?'-$':'$')+Math.abs(Number(n)||0).toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2});
var uid=()=>Math.random().toString(36).slice(2,9);
var nowStamp=()=>{const d=new Date();return ymd(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
var TODAY=ymd(new Date());
var DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
var initials=n=>String(n||'?').replace(/^Sample:\s*/,'').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
var cap=s=>s?s[0].toUpperCase()+s.slice(1):'';

var ICONS={
 today:'<path d="M3 12l9-8 9 8M5 10v10h14V10"/>',
 schedule:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 patients:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M22 20c0-3-2-5-5-5"/>',
 messages:'<path d="M4 5h16v11H8l-4 4z"/>',
 waitlist:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 billing:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
 reports:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 telehealth:'<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3"/>',
 setup:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
 booking:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 portal:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
 checkin:'<path d="M4 12l5 5L20 6"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>'
};
var icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]||''}</svg>`;

/* ---------- clinic data (loaded from the database after sign-in) ---------- */
function emptyD(){return{v:3,role:'',me:'',clinic:{schedColor:'service',name:'Virtual Physio',tagline:'',phone:'',email:'',address:'',color:'#1f47c8',policy:{cancelHrs:24,lateFee:0,noShowFee:0,leadHrs:12,maxDays:60,slotStep:15,buffer:15,cardRequired:false,showPrices:false,selfManage:false,accounts:false,reassessMonths:6,newPatientsOnline:true,text:''}},
  notif:{confirm:{on:true,email:true,sms:false},reminder:{on:true,emailHrs:24,smsHrs:2},intake:{on:true},rebook:{on:false,weeks:4},payment:{on:false,days:7},review:{on:false,link:''},waitlist:{on:true},tpl:{confirm:'',reminder:'',sms:'',intake:'',rebook:'',payment:'',review:'',waitlist:''}},
  phrases:[],perms:{},staff:[],rooms:[],services:[],templates:[],forms:[],packages:[],products:[],patients:[],policies:[],appts:[],charts:[],invoices:[],ppk:[],gift:[],waitlist:[],messages:[],answers:[],tasks:[],outbox:[],responses:[],reviews:[],blocks:[],presets:[],reports:[],uploads:[],payrates:[],audit:[]}}
var D=emptyD();
function save(){try{keepClear();if(UI.chartC&&window.CHART0)CHART0.set(UI.chartC,JSON.stringify(UI.chartC.f||{}))}catch(e){}if(window.SYNC)SYNC.queue()}
var ST=id=>D.staff.find(x=>x.id===id), SV=id=>D.services.find(x=>x.id===id)||(id?{id,name:'Removed service',cat:'',mins:30,price:0,staff:[],modes:['in-home'],online:false,room:false,tpl:'t2',desc:''}:undefined), PT=id=>D.patients.find(x=>x.id===id),
    AP=id=>D.appts.find(x=>x.id===id), INV=id=>D.invoices.find(x=>x.id===id), TPL=id=>D.templates.find(x=>x.id===id),
    ROOM=id=>D.rooms.find(x=>x.id===id), PKG=id=>D.packages.find(x=>x.id===id), POL=id=>D.policies.find(x=>x.id===id);
var pname=p=>p?(p.pref||p.first)+' '+p.last:'Unknown';
var stName=id=>(ST(id)||{}).name||'—';
var me=()=>ST(D.me)||D.staff[0]||{id:'',name:'Staff',bookable:false,color:'#5b6676'};
// permissions: admin has everything; others use their own setting, else their role's setting (Setup > Permissions), else these defaults.
// The database enforces the same rules (my_perm / can_see), so this only shapes the screens.
// built-in video room isn't ready: hide the Video visits page and all video buttons until it is
var VIDEO_ON=false;
// popular Canadian health plans (same list as the online booking page)
var INSURERS=['Sun Life','Manulife','Canada Life','Green Shield Canada','Blue Cross','Desjardins Insurance','iA Financial Group (Industrial Alliance)','Beneva','Equitable Life','Empire Life','RBC Insurance','Claim Secure','Chambers Plan','GroupHEALTH','Johnson Insurance','Veterans Affairs Canada','WSIB (work injury)','Auto insurance (car accident)'];
var PERM_KEYS=[['all','See the whole clinic','Everyone\'s schedule and all patients. Off: only their own appointments, their own patients and those patients\' notes.'],['chart','Read and write chart notes',''],['intake','Read intake form answers','Health details patients give before a visit. Off: they still see whether the form is done and can send or resend it.'],['desk','Front desk tasks on Today','Check in, check out and invoice buttons. Off: they get the chart button instead.'],['selfedit','Change their own hours, time off and treatments','On the My schedule page. Only their own; admins can change anyone in Setup.'],['billing','Billing, invoices, claims',''],['reports','Reports',''],['pay','See therapist pay','Pay split percentages and the therapist pay report.']];
var PERM_DEF={practitioner:{all:true,chart:true,intake:true,desk:false,selfedit:true,billing:true,reports:true,pay:false},frontdesk:{all:true,chart:false,intake:false,desk:true,selfedit:false,billing:true,reports:false,pay:false},billing:{all:true,chart:false,intake:false,desk:true,selfedit:false,billing:true,reports:true,pay:true}};
var rolePerm=(role,k)=>role==='admin'?true:(D.perms&&D.perms[role]&&typeof D.perms[role][k]==='boolean')?D.perms[role][k]:!!(PERM_DEF[role]||{})[k];
var staffPerm=(s,k)=>s&&s.access==='admin'?true:(s&&s.perm&&typeof s.perm[k]==='boolean')?s.perm[k]:rolePerm(s?s.access:'',k);
var can=what=>{if(D.role==='admin')return true;if(what==='setup'||what==='audit')return false;const s=ST(D.me);return s&&s.perm&&typeof s.perm[what]==='boolean'?s.perm[what]:rolePerm(D.role,what)};
// therapists whose columns this person can see and book into
// fold-out section: closed until clicked; remembers which ones are open while you edit
var sec=(k,title,summary,body)=>{const o=UI.open||(UI.open={});return`<details class="acc"${o[k]?' open':''}><summary data-act="accT" data-k="${esc(k)}"><span class="acct">${title}</span><span class="accs">${summary||''}</span></summary><div class="accb">${o[k]?body:''}</div></details>`};
var hoursSummary=sh=>{const d=[1,2,3,4,5,6,0].filter(x=>sh&&sh[x]);if(!d.length)return'Not working any days';const f=sh[d[0]],same=d.every(x=>sh[x].s===f.s&&sh[x].e===f.e);return`${d.length} day${d.length>1?'s':''} a week${same?` · ${fmtT(f.s)}–${fmtT(f.e)}`:''}`};
var offSummary=off=>{const n=(off||[]).filter(d=>d>=TODAY).length;return n?`${n} day${n>1?'s':''} coming up`:'None booked'};
var bookStaff=()=>D.staff.filter(s=>s.bookable&&(can('all')||s.id===D.me));
var MODE={virtual:'Video','in-home':'In home','in-person':'In clinic'};var modeLabel=m=>MODE[m]||m;
async function nextInvNum(){return window.SYNC?await SYNC.nextInv():'INV-'+Date.now()}
function audit(what,pid){const e={at:nowStamp(),who:me().name+' ('+D.role+')',what,pid:pid||''};D.audit.unshift(e);if(D.audit.length>400)D.audit.length=400;if(window.SYNC)SYNC.audit(e)}
function send(kind,ch,pid,body,aid){D.outbox.unshift({id:uid(),at:nowStamp(),ch,to:pid,kind,body,status:'queued',...(aid?{aid}:{})})}
/* appointment colours: by treatment (default), payer or therapist */
var SVC_PALETTE=['#2a9d8f','#3b6fd8','#8e5bd0','#e07a5f','#c9961a','#4f9d3a','#c2477c','#5b7690'];
function svColor(v){if(v&&v.color)return v.color;const n=((v&&v.name)||'').toLowerCase();
  if(/\bmva\b|motor vehicle/.test(n))return'#d1477a';if(/wsib/.test(n))return'#e07a1f';if(/acupunct|needl/.test(n))return'#8e5bd0';if(/pelvic/.test(n))return'#e07a5f';if(/assess|initial/.test(n))return'#2a9d8f';if(/follow|subsequent|treatment/.test(n))return'#3b6fd8';
  const i=Math.max(0,D.services.findIndex(x=>x.id===(v&&v.id)));return SVC_PALETTE[i%SVC_PALETTE.length]}
var PAYER={mva:['MVA (auto insurance)','#d1477a'],wsib:['WSIB','#e07a1f'],ins:['Insurance on file','#3b6fd8'],self:['Self-pay','#7a8699']};
function payerOf(a){const v=SV(a.sid)||{},n=(v.name||'')+' '+(v.cat||'');if(/\bmva\b|motor vehicle|auto accident/i.test(n))return'mva';if(/\bwsib\b/i.test(n))return'wsib';return D.policies.some(x=>x.pid===a.pid)?'ins':'self'}
var colorBy=()=>D.clinic.schedColor||'service';
function apColor(a){const m=colorBy();if(m==='staff')return(ST(a.stid)||{}).color||'#5b6676';if(m==='payer')return PAYER[payerOf(a)][1];return svColor(SV(a.sid))}
/* staff emails about schedule changes. No patient name or health details, only the time and visit type. */
var STAFF_EV={online:'New booking made online by a patient',staff:'New booking made by staff',resched:'Appointment moved',cancel:'Appointment cancelled'};
var STAFF_EV_DEF={t:{online:true,staff:true,resched:true,cancel:true},c:{online:true,staff:false,resched:false,cancel:false}};
function staffEv(who,ev){const m=(((D.notif||{}).staff||{}).ev||{})[who]||{};return m[ev]!==undefined?!!m[ev]:STAFF_EV_DEF[who][ev]}
function staffNotify(kind,list,old){const ev=kind==='book'?'staff':kind;list=[].concat(list).filter(Boolean);if(!list.length)return;
  const a=list[0],v=SV(a.sid)||{},when=x=>fmtD(x.date,{weekday:'short',month:'short',day:'numeric'})+' at '+fmtT(x.start),by=me().name+(D.role==='frontdesk'?' (front desk)':'');
  const what=`${v.name||'Appointment'} (${modeLabel(a.mode)}, ${v.mins||''} min)`,more=list.length>1?` (${list.length} visits)`:'';
  const head={book:'New booking',resched:'Appointment moved',cancel:'Appointment cancelled'}[kind];
  const body=who=>`${head} for ${who}: ${when(a)}${more}. ${what}.${PT(a.pid)?' Patient: '+(((PT(a.pid).pref||PT(a.pid).first||'')+' '+(PT(a.pid).last?PT(a.pid).last[0]+'.':'')).trim())+'.':''}${kind==='resched'&&old?` Was ${when(old)}${old.stid!==a.stid?' with '+stName(old.stid):''}.`:''}\n${kind==='cancel'?'Cancelled':kind==='resched'?'Moved':'Booked'} by ${by}.\n\nOpen the admin to see the details: ${site()}/admin/`;
  // details for the email card: patient as first name + last initial only
  const pt=PT(a.pid)||{},ptShort=((pt.pref||pt.first||'')+' '+(pt.last?pt.last[0]+'.':'')).trim();
  const sc={kind,aid:a.id,date:a.date,start:a.start,service:v.name||'Appointment',mins:v.mins||0,mode:a.mode,with:stName(a.stid),patient:ptShort,by,count:list.length,was:kind==='resched'&&old?{date:old.date,start:old.start,with:old.stid!==a.stid?stName(old.stid):''}:null};
  const q=(toStaff,who)=>D.outbox.unshift({id:uid(),at:nowStamp(),ch:'Email',to:'',toStaff,kind:'Staff · '+head,subject:`${when(a)} · ${head}${ptShort?' · '+ptShort:''}`,body:body(who),sc:{...sc,to:toStaff==='clinic'?'team':who},status:'queued'});
  const ids=[...new Set([a.stid,old&&old.stid].filter(Boolean))];
  if(staffEv('t',ev))ids.forEach(id=>{const s=ST(id);if(s&&s.email&&s.notify!==false&&id!==D.me)q(id,s.name)});
  const inbox=String(D.clinic.email||(D.mail||{}).user||'').toLowerCase(),mine=String(me().email||'').toLowerCase();
  if(staffEv('c',ev)&&!(inbox&&mine&&inbox===mine))q('clinic',stName(a.stid))}
var site=()=>String((D.clinic&&D.clinic.website)||'virtualphysio.ca').trim().replace(/^https?:\/\//,'').replace(/\/+$/,'');
// default wording for messages that need their own text (editable in Setup > Notifications)
var TPL_DEF={noshow:'Hi {first}, we missed you at your {service} with {practitioner} today at {time}. If something came up, no problem. You can book a new time whenever you\'re ready.{fee}',
  cancel:'Hi {first}, your {service} with {practitioner} on {date} at {time} has been cancelled.{fee} You can book a new time whenever you\'re ready.'};
var tplFor=k=>(D.notif.tpl&&String(D.notif.tpl[k]||'').trim())||TPL_DEF[k];
var notifOn=k=>!D.notif[k]||D.notif[k].on!==false;
function fillTpl(t,a,extra){const p=PT(a.pid)||{},v=SV(a.sid)||{};return t.replace(/\{(\w+)\}/g,(m,k)=>({first:p.pref||p.first,service:v.name,practitioner:stName(a.stid),date:fmtD(a.date),time:fmtT(a.start||'09:00'),link:site()+'/book',...(extra||{})})[k]??m)}

/* invoices */
var invPaid=i=>i.pays.reduce((s,p)=>s+p.amt,0);
var claimAmt=i=>i.claim&&i.claim.status!=='rejected'?i.claim.amt:0;
var invDue=i=>+(i.total-claimAmt(i)-invPaid(i)).toFixed(2);
var invState=i=>invDue(i)<=0.004?(i.claim&&(i.claim.status==='submitted'||i.claim.status==='tosubmit')?'insurer':'paid'):invPaid(i)>0?'partial':'unpaid';
var stateTag=s=>({paid:'<span class="tag t-ok">Paid</span>',partial:'<span class="tag t-warn">Partly paid</span>',unpaid:'<span class="tag t-bad">Owing</span>',insurer:'<span class="tag t-blue">Waiting on insurer</span>'})[s];
var ptBalance=pid=>D.invoices.filter(i=>i.pid===pid).reduce((s,i)=>s+Math.max(0,invDue(i)),0);

/* appointments */
var apEnd=a=>toMin(a.start)+(SV(a.sid)||{mins:30}).mins;
var apLive=a=>a.status!=='cancelled';
function apStage(a){if(a.status==='cancelled')return'cancelled';if(a.status==='noshow')return'noshow';if(a.inv)return'done';if(a.status==='arrived')return'arrived';return'booked'}
var STAGE={booked:['Booked','t-blue'],arrived:['Arrived','t-warn'],done:['Checked out','t-ok'],noshow:['No-show','t-bad'],cancelled:['Cancelled','t-bad']};
var stageTag=a=>{const[l,c]=STAGE[apStage(a)];return`<span class="tag ${c}">${l}</span>`};
// intake answers are kept apart from the form status so only people allowed to read them get them
var ansOf=r=>((D.answers||[]).find(x=>x.id===r.id)||{}).a||r.a||{};
function saveAnswers(r,a){D.answers=D.answers||[];const x=D.answers.find(y=>y.id===r.id);if(x){x.a=a;x.at=TODAY}else D.answers.push({id:r.id,rid:r.id,pid:r.pid,fid:r.fid,a,at:TODAY});delete r.a}
var chartOf=aid=>D.charts.find(c=>c.aid===aid);
// a visit that happened (checked in or checked out) and has no chart note yet
var nowHM=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
var hasStarted=a=>a.date<TODAY||(a.date===TODAY&&String(a.start)<=nowHM());
// only visits that were checked in need a note: a visit never checked in may still be a no-show or a cancellation
var unCharted=()=>D.appts.filter(a=>{const st=apStage(a);return(st==='arrived'||st==='done')&&a.date<=TODAY&&!chartOf(a.id)}).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start));
var visitState=a=>a.inv?'checked out':a.status==='arrived'?'checked in':'not checked in';

/* availability */
function freeSlots(stid,date,mins,opt){
  opt=opt||{};const s=ST(stid);if(!s||!s.bookable)return[];
  const sh=s.shifts[dow(date)];if(!sh||s.off.includes(date))return[];
  const buf=+(D.clinic.policy.buffer||0);const busy=D.appts.filter(a=>a.stid===stid&&a.date===date&&apLive(a)&&a.status!=='noshow'&&a.id!==opt.ignore).map(a=>[toMin(a.start)-buf,apEnd(a)+buf]);
  (D.blocks||[]).filter(b=>b.stid===stid&&b.date===date).forEach(b=>busy.push(b.all?[0,1440]:[toMin(b.s),toMin(b.e)]));
  if(sh.bs&&sh.be)busy.push([toMin(sh.bs),toMin(sh.be)]);
  const out=[],n=new Date(),step=opt.step||D.clinic.policy.slotStep;
  let earliest=-1;
  if(date===TODAY)earliest=n.getHours()*60+n.getMinutes()+(opt.online?D.clinic.policy.leadHrs*60:0);
  for(let m=toMin(sh.s);m+mins<=toMin(sh.e);m+=step){
    if(m<=earliest)continue;
    if(busy.some(([a,b])=>m<b&&m+mins>a))continue;
    out.push(toT(m));
  }
  return out;
}
function freeRoom(date,start,mins,ignore){
  const s=toMin(start);
  return D.rooms.find(r=>!D.appts.some(a=>a.room===r.id&&a.date===date&&apLive(a)&&a.id!==ignore&&s<apEnd(a)&&s+mins>toMin(a.start)));
}
function clash(stid,date,start,mins,ignore){
  const s=toMin(start);
  return D.appts.find(a=>a.stid===stid&&a.date===date&&apLive(a)&&a.id!==ignore&&s<apEnd(a)&&s+mins>toMin(a.start));
}

/* ---------- UI plumbing ---------- */
var ACT={},VIEW={},UI={route:'today',drawer:null};
function toast(m,ms){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',ms||2600)}
// Typed text survives redraws. Anything typed into a plain field (not one already tied to saved data) is remembered while
// the same drawer or page stays open, and put back after the screen redraws (e.g. after picking another practitioner,
// template or date). Forgotten when the drawer closes, the page or patient changes, or anything is saved.
var KEEP={d:new Map(),m:new Map(),dk:null,mk:null};
const KEEPA=['pr','lim','limv','lims','n','s','v'];
function keepKey(el){if(el.id)return'#'+CSS.escape(el.id);for(const a of KEEPA){const v=el.getAttribute('data-'+a);if(v!=null)return el.tagName.toLowerCase()+'[data-'+a+'="'+CSS.escape(v)+'"]'}return''}
function keepable(el){return!!(el&&keepKey(el)&&/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&!el.dataset.act&&!el.dataset.edit&&!el.dataset.path&&!el.dataset.live&&!('nokeep' in el.dataset)&&!/^(file|password|hidden|button|submit|reset)$/.test(el.type))}
function keepRec(e){const el=e.target;if(!keepable(el))return;const v=el.type==='checkbox'||el.type==='radio'?el.checked:el.value;
  const k=keepKey(el);if(el.closest('#drawer'))KEEP.d.set(k,v);else if(el.closest('#view'))KEEP.m.set(k,v)}
document.addEventListener('input',keepRec,true);document.addEventListener('change',keepRec,true);
function keepPut(root,map){if(!root||!map.size)return;map.forEach((v,k)=>{const e=root.querySelector(k);if(!keepable(e))return;if(e.type==='checkbox'||e.type==='radio')e.checked=!!v;else if(e.tagName!=='SELECT'||[...e.options].some(o=>o.value===v))e.value=v})}
function keepClear(){KEEP.d.clear();KEEP.m.clear()}
function keepMainKey(){return location.hash+'|'+(UI.pid||'')+'|'+(UI.ptab||'')}
function drawer(title,body,foot,wide){
  const d=$('#drawer');d.classList.toggle('wide',!!wide);
  if(!d.classList.contains('on')||KEEP.dk!==title)KEEP.d.clear();KEEP.dk=title;
  d.innerHTML=`<div class="dh"><h2>${title}</h2><button class="btn s" data-act="closeDrawer">Close</button></div><div class="db">${body}</div>${foot?`<div class="df">${foot}</div>`:''}`;
  d.classList.add('on');$('#scrim').classList.add('on');d.scrollTop=0;
  keepPut(d,KEEP.d);
}
ACT.closeDrawer=()=>{KEEP.d.clear();UI.poBack=null;$('#drawer').classList.remove('on');$('#scrim').classList.remove('on');UI.drawer=null;if(UI.pendingRender){UI.pendingRender=false;render()}};
function mailOn(){const m=D.mail;return !!(m&&(m.configured||m.active)&&!m.error)}
function notSent(){const m=D.mail||{};
  if(m.error)return`<div class="livenote" style="border-color:var(--coral);background:var(--coralBg);color:var(--ink)"><b>Emails have stopped.</b> ${esc(m.error)}</div>`;
  if(mailOn())return`<div class="livenote" style="border-color:var(--ok);background:var(--okBg);color:var(--ink)"><b>Emails are on.</b> Confirmations, reminders and receipts go out from ${esc(m.user||'your Gmail')} within a few minutes. Texts are not connected, so text messages are skipped.</div>`;
  return'<div class="livenote">Emails and texts are not being sent yet. They are listed here so you can see what will go out once email is switched on.</div>'}
Object.defineProperty(window,'NOTSENT',{get:notSent,configurable:true});
var drawerOpen=()=>$('#drawer').classList.contains('on');
function av(name,color){return`<span class="av" style="background:${esc(color||'#5b6676')}">${esc(initials(name))}</span>`}
function ptOptions(sel){return D.patients.slice().sort((a,b)=>pname(a).localeCompare(pname(b))).map(p=>`<option value="${p.id}" ${p.id===sel?'selected':''}>${esc(pname(p))} · ${esc(p.phone)}</option>`).join('')}
function stOptions(sel,onlyBookable){return D.staff.filter(s=>(!s.archived||s.id===sel)&&(!onlyBookable||(s.bookable&&(can('all')||s.id===D.me)))).map(s=>`<option value="${s.id}" ${s.id===sel?'selected':''}>${esc(s.name)}</option>`).join('')}
function svOptions(sel,stid){return D.services.filter(v=>!stid||v.staff.includes(stid)).map(v=>`<option value="${v.id}" ${v.id===sel?'selected':''}>${esc(v.name)} · ${v.mins} min · ${money(v.price)}</option>`).join('')}
function timeOptions(sel,from,to){let o='';for(let m=toMin(from||'07:00');m<=toMin(to||'21:00');m+=15)o+=`<option value="${toT(m)}" ${toT(m)===sel?'selected':''}>${fmtT(toT(m))}</option>`;return o}
function copyText(txt){try{navigator.clipboard.writeText(txt).then(()=>toast('Copied'),()=>toast('Copy blocked: select the text and copy it'))}catch(e){toast('Copy blocked: select the text and copy it')}}
ACT.accT=(el,e)=>{e&&e.preventDefault();const o=UI.open||(UI.open={});o[el.dataset.k]=!o[el.dataset.k];render()};
