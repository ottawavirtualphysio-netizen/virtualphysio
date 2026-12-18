/* app: shell, routing, events */
var NAV=[['Clinic'],['today','Today'],['schedule','Schedule'],['mysched','My schedule'],['patients','Patients'],['charts','Charts'],['messages','Messages'],['waitlist','Waitlist'],['billing','Billing'],['reports','Reports'],['telehealth','Video visits'],['Admin'],['setup','Setup'],['Patient view'],['/book','Online booking page'],['checkin','Self check-in']];
var ICONMAP={charts:'billing',telehealth:'telehealth'};
ICONS.charts='<path d="M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6"/>';
var ROUTES=['today','schedule','mysched','patients','patient','charts','messages','waitlist','billing','reports','telehealth','setup','checkin'];
ICONS['/book']=ICONS.booking;
ICONS.mysched='<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
function route(){const h=location.hash.slice(1);return ROUTES.includes(h)&&(h!=='telehealth'||VIDEO_ON)?h:'today'}

function drawSide(){
  const r=route(),unread=D.messages.filter(m=>m.from==='patient'&&!m.read).length,uns=D.charts.filter(c=>!c.signed).length,wl=D.waitlist.filter(w=>w.until>=TODAY).length;
  const badge={messages:unread,charts:can('chart')?uns:0};
  $('#side').innerHTML=`<div class="logo"><img src="/Logo.png" alt="${esc(D.clinic.name)}"><span>Clinic</span></div>`+NAV.filter((n,i,a)=>{if(n[0]==='telehealth')return VIDEO_ON;if(n[0]==='mysched')return !!(me()&&me().bookable&&can('selfedit'));const need={charts:'chart',billing:'billing',reports:'reports',setup:'setup'}[n[0]];if(need)return can(need);if(n.length===1){const nx=a.slice(i+1).find(x=>x.length===1||!({charts:'chart',billing:'billing',reports:'reports',setup:'setup'}[x[0]])||can({charts:'chart',billing:'billing',reports:'reports',setup:'setup'}[x[0]]));return nx&&nx.length>1}return true}).map(n=> n.length===1?`<div class="sec">${n[0]}</div>`:`<a href="${n[0][0]==='/'?n[0]:'#'+n[0]}"${n[0][0]==='/'?' target="_blank" rel="noopener"':''} class="${r===n[0]||(r==='patient'&&n[0]==='patients')?'on':''}" title="${n[1]}">${icon(n[0])}<span class="lbl">${n[1]}</span>${badge[n[0]]?`<span class="badge">${badge[n[0]]}</span>`:''}</a>`).join('')+`<div class="prodemo">Signed in as ${esc(me().name)}<br><button class="link" data-act="signOut">Sign out</button></div>`;
}
function drawTop(){
  const pub=route()==='checkin';
  $('#top').innerHTML=`<div class="search">${icon('search')}<input id="gsearch" placeholder="Find a patient" autocomplete="off" data-live="gsearch" aria-label="Find a patient"><div class="results" id="gres" hidden></div></div>
   <span class="grow"></span>
   ${pub?'':`<div class="menu" id="newMenu"><button class="btn p" data-act="newMenu">+ New</button><div class="pop">
    <button data-act="book" data-s="${(bookStaff().find(s=>s.id===D.me)||bookStaff()[0]||D.staff[0]).id}" data-d="${TODAY}" data-t="">Appointment</button><button data-act="blockTime">Block time</button><button data-act="editPatient" data-p="">Patient</button><button data-act="sale" data-p="">Sale or gift card</button><button data-act="editWait" data-w="">Waitlist entry</button><button data-act="newTask">Task</button></div></div>`}
   <span class="sync saved" id="syncState">All changes saved</span>
   <span class="who" style="text-align:right;line-height:1.25">${esc(me().name)}<small style="display:block;color:var(--mute);font-weight:500;font-size:12px">${D.role==='frontdesk'?'Front desk':cap(D.role)}</small></span><span class="uav" aria-hidden="true">${esc(initials(me().name))}</span><button class="btn s" data-act="signOut">Sign out</button>`;
}
/* ---------- browser Back/Forward and refresh ----------
   Each place (page, patient and tab, charts tab, billing section, setup tab, message thread) is a step in the browser's
   history, so the browser's Back and Forward buttons move between them, and a refresh opens the same place again. */
var HKEYS={patient:['pid','ptab'],charts:['ctab'],billing:['btab'],setup:['stab'],messages:['mpid']};
function histState(){const r=route(),o={};(HKEYS[r]||[]).forEach(k=>{if(UI[k])o[k]=UI[k]});return o}
function histKey(h,st){const r=(h||'#today').slice(1);return r+'|'+(HKEYS[r]||[]).map(k=>(st&&st[k])||'').join('/')}
function histSync(){try{const st=histState(),k=histKey(location.hash,st),hs=history.state&&history.state.vp;
  if(!hs)history.replaceState({vp:st},'',location.hash||'#today');
  else if(histKey(location.hash,hs)!==k)history.pushState({vp:st},'',location.hash||'#today')}catch(e){}}
function histRestore(st){if(!st)return;Object.entries(st).forEach(([k,v])=>{if(v)UI[k]=v})}
try{histRestore(history.state&&history.state.vp)}catch(e){}
addEventListener('popstate',e=>{const st=e.state&&e.state.vp;if(!st)return;histRestore(st);if(drawerOpen())ACT.closeDrawer();render()});
// leaving or refreshing with an unsaved chart or unsaved typing asks first
addEventListener('beforeunload',e=>{try{const chart=UI.chartC&&UI.drawer&&UI.drawer[0]==='chart'&&!UI.chartC.signed&&$('#chartForm');
  let dirty=drawerOpen()&&KEEP.d.size>0;if(chart){readChart();dirty=dirty||chartFilled(UI.chartC.f)&&JSON.stringify(UI.chartC.f||{})!==CHART0.get(UI.chartC)}
  if(dirty){e.preventDefault();e.returnValue=''}}catch(x){}});
function render(){try{if(typeof fixPays==='function')fixPays()}catch(e){}
  document.documentElement.dataset.look=(D.clinic&&D.clinic.look)||'clinic';try{localStorage.setItem('vp_look',document.documentElement.dataset.look)}catch(e){}
  const r=route();UI.route=r;
  drawSide();
  if(!$('#gsearch')||UI.lastTopRoute!==(r==='checkin')||UI.topDirty){drawTop();UI.lastTopRoute=r==='checkin';UI.topDirty=false}
  const y=window.scrollY,same=UI.lastRoute===r;
  const mk=keepMainKey();if(KEEP.mk!==mk)KEEP.m.clear();KEEP.mk=mk;
  try{$('#view').innerHTML=VIEW[r]()}catch(e){$('#view').innerHTML=`<div class="note warn">Something went wrong drawing this page: ${esc(e.message)}</div>`;console.error(e)}
  keepPut($('#view'),KEEP.m);
  if(VIEW[r].after)VIEW[r].after();
  if(same)window.scrollTo(0,y);else window.scrollTo(0,0);
  UI.lastRoute=r;
  histSync();
}
function refresh(){render();if(UI.drawer&&UI.drawer[0]==='appt')openAppt(UI.drawer[1])}
ACT.go=el=>{let r=el.dataset.r;if(r==='forms'){UI.ctab='forms';r='charts'}if(r==='charts'&&el.dataset.r==='charts')UI.ctab='unsigned';if(drawerOpen())ACT.closeDrawer();if(location.hash==='#'+r)render();else location.hash=r};
ACT.newMenu=()=>$('#newMenu').classList.toggle('on');
ACT.signOut=async()=>{if(SYNC.status()!=='saved')await SYNC.flush();SYNC.signOut()};
ACT.role=el=>{const s=ST(el.value);D.me=s.id;D.role=s.access;save();ACT.closeDrawer();UI.topDirty=true;render();toast('Now viewing as '+s.name.replace(/^Sample:\s*/,'')+' ('+(s.access==='frontdesk'?'front desk':s.access)+')')};

function searchResults(q){
  const box=$('#gres');q=q.trim().toLowerCase();
  if(!q){box.hidden=true;return}
  const l=D.patients.filter(p=>(pname(p)+' '+p.first+' '+p.last+' '+p.email+' '+p.phone).toLowerCase().includes(q)).slice(0,8);
  box.innerHTML=l.map(p=>{const nx=nextVisit(p.id);return`<button data-act="patient" data-p="${p.id}"><b>${esc(pname(p))}</b><small>${esc(p.phone)} · ${nx?'Next '+fmtD(nx.date):'No visit booked'}</small></button>`}).join('')||`<div class="empty" style="padding:14px">No match. <button class="link" data-act="editPatient" data-p="">Add a new patient</button></div>`;
  box.hidden=false;
}

/* ---------- events ---------- */
const FIELD=x=>/^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName);
document.addEventListener('click',e=>{
  if(e.target.id==='modal'){ACT.closeModal();return}
  const el=e.target.closest('[data-act]');
  if(!e.target.closest('#newMenu'))$('#newMenu')&&$('#newMenu').classList.remove('on');
  if(!e.target.closest('.search'))$('#gres')&&($('#gres').hidden=true);
  if(!el||FIELD(el))return;
  const fn=ACT[el.dataset.act];if(!fn)return;
  if(el.tagName==='A'||el.tagName==='TR'||el.type==='submit')e.preventDefault();
  if(el.closest('#gres')){$('#gres').hidden=true;$('#gsearch').value=''}
  if(el.closest('#newMenu'))$('#newMenu').classList.remove('on');
  const before=place();fn(el,e);if(el.dataset.act!=='navBack')notePlace(before);
});
document.addEventListener('change',e=>{
  const el=e.target;if(!FIELD(el))return;
  if(el.dataset.act&&ACT[el.dataset.act])return ACT[el.dataset.act](el,e);
  if(el.dataset.edit){const[col,id,field,type]=el.dataset.edit.split('|');const o=D[col].find(x=>x.id===id);if(!o)return;
    o[field]=type==='n'?Math.max(0,+el.value||0):type==='b'?el.checked:el.value;save();
    if(['name','color','access','bookable'].includes(field)&&col==='staff')UI.topDirty=true;
    if(col==='staff'&&field==='name')$$(`[data-stname="${id}"]`).forEach(x=>x.textContent=o.name);
    if(col==='staff'&&(field==='bookable'||field==='online')||col==='products')render();else drawSide();return}
  if(el.dataset.path){const[p,type]=el.dataset.path.split('|');setPath(D,p,type==='n'?Math.max(0,+el.value||0):type==='b'?el.checked:el.value);save();drawSide();return}
});
document.addEventListener('input',e=>{
  const el=e.target,k=el.dataset.live;if(!k)return;
  if(k==='gsearch')return searchResults(el.value);
  UI[k]=el.value;const pos=el.selectionStart;render();const n=document.querySelector(`[data-live="${k}"]`);if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}
});
document.addEventListener('submit',e=>{const f=e.target;if(!f.dataset.submit)return;e.preventDefault();ACT[f.dataset.submit](f,e)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if($('#modal.on')){ACT.closeModal();return}if(drawerOpen())ACT.closeDrawer();$('#gres')&&($('#gres').hidden=true)}
  if(e.key==='Enter'&&e.target.dataset&&e.target.dataset.enter){e.preventDefault();ACT[e.target.dataset.enter](e.target,e)}
  if(e.key==='Enter'&&e.target.classList&&(e.target.classList.contains('svrow')||e.target.classList.contains('click'))){e.preventDefault();e.target.click()}
  if(e.key==='Enter'&&e.target.id==='gsearch'){const b=$('#gres button');if(b)b.click()}
  if(e.key==='/'&&!FIELD(document.activeElement)&&!drawerOpen()){e.preventDefault();$('#gsearch')&&$('#gsearch').focus()}
});
addEventListener('hashchange',()=>{if(drawerOpen())ACT.closeDrawer();if(route()==='schedule')UI.schedScrolled=false;render();if(UI.afterNav){const d=UI.afterNav;UI.afterNav=null;reopenDrawer(d)}});
/* ---------- Back: step back to exactly where you were (page, tab, and the panel that was open) ---------- */
UI.hist=[];
function place(){const d=drawerOpen()&&UI.drawer?UI.drawer.slice(0,2):null;return{h:location.hash||'#today',pid:UI.pid,ptab:UI.ptab,ctab:UI.ctab,dr:d}}
const placeKey=p=>[p.h,p.h==='#patient'?p.pid+'/'+p.ptab:'',p.h==='#charts'?p.ctab:'',p.dr?p.dr.join(':'):''].join('|');
function notePlace(before){const now=place();if(placeKey(now)===placeKey(before))return;
  // just closing a panel isn't a step to go back to
  if(!now.dr&&before.dr&&placeKey({...before,dr:null})===placeKey(now))return backBtn();
  UI.hist.push(before);if(UI.hist.length>30)UI.hist.shift();backBtn()}
const PLACE_NAME={'#today':'Today','#schedule':'Schedule','#patients':'Patients','#charts':'Charts','#billing':'Billing','#messages':'Messages','#waitlist':'Waitlist','#reports':'Reports','#setup':'Setup','#mysched':'My schedule'};
function backLabel(){const cur=placeKey(place());const p=[...UI.hist].reverse().find(x=>placeKey(x)!==cur);if(!p)return'Back';if(p.dr)return p.dr[0]==='chart'?'Chart':p.dr[0]==='ptc'?'Charts list':'Appointment';if(p.h==='#patient'){if(location.hash==='#patient'&&p.pid===UI.pid)return({overview:'Overview',appts:'Appointments',charts:'Chart',billing:'Billing',insurance:'Insurance',forms:'Forms',messages:'Messages',files:'Files'})[p.ptab]||'Back';return PT(p.pid)?pname(PT(p.pid)):'Patient'}return PLACE_NAME[p.h]||'Back'}
// a Back button in the open panel when the step before it was another panel
function backBtn(){const vb=$('#view [data-act="navBack"]');if(vb&&UI.hist.length)vb.textContent='‹ '+backLabel();const h=$('#drawer.on .dh');if(!h)return;const old=h.querySelector('[data-act="navBack"]');if(old)old.remove();
  const p=UI.hist[UI.hist.length-1];if(p&&p.dr)h.insertAdjacentHTML('afterbegin',`<button class="btn s" data-act="navBack" style="margin-right:8px">‹ ${esc(backLabel())}</button>`)}
function reopenDrawer(d){if(!d)return;if(d[0]==='chart'){const c=D.charts.find(x=>x.id===d[1]);if(c)chartEditor(c)}else if(d[0]==='appt'&&AP(d[1]))openAppt(d[1]);else if(d[0]==='ptc')ACT.ptCharts({dataset:{p:d[1]}});else if(d[0]==='report'&&RPT(d[1]))openReport(RPT(d[1]));else if(d[0]==='ppk')ppkDrawer(d[1]);backBtn()}
ACT.navBack=()=>{const cur=placeKey(place());let p=UI.hist.pop();while(p&&placeKey(p)===cur)p=UI.hist.pop();if(!p)return ACT.go({dataset:{r:'patients'}});
  if(UI.chartC&&UI.drawer&&UI.drawer[0]==='chart'&&!UI.chartC.signed&&$('#chartForm')){readChart();const c=UI.chartC;if(chartFilled(c.f)){if(c._new){delete c._new;D.charts.push(c)}save();toast('Draft saved')}}
  UI.pid=p.pid;UI.ptab=p.ptab;UI.ctab=p.ctab;
  if(location.hash!==p.h){UI.afterNav=p.dr;location.hash=p.h.slice(1)}else{if(drawerOpen())ACT.closeDrawer();render();reopenDrawer(p.dr)}window.scrollTo(0,0)};
setInterval(()=>{const n=ymd(new Date());if(n!==TODAY){TODAY=n}if(UI.route==='schedule'&&!drawerOpen()&&document.activeElement.tagName!=='INPUT'){const g=$('#schedGrid'),st=g&&g.scrollTop;render();if(g&&$('#schedGrid'))$('#schedGrid').scrollTop=st}},120000);
SYNC.boot();
