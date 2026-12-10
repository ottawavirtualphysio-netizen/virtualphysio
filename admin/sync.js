/* sync: sign-in with two-step verification, loading data, saving changes, live updates */
var SYNC=(()=>{
  const SB_URL='https://urecpzainasjfyhfqqpa.supabase.co', SB_KEY='sb_publishable_Vy-FNQ-0RKTYVi7dgNi0-g_oQdwVqSd';
  const START_HASH=location.hash;
  const linkType=(START_HASH.match(/type=(invite|recovery|signup|magiclink)/)||[])[1]||'';
  const sb=supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
  const COLLS=['staff','rooms','services','templates','forms','packages','products','patients','policies','appts','charts','invoices','ppk','gift','waitlist','messages','tasks','outbox','responses','answers','reviews','blocks','presets','reports','uploads','payrates'];
  const CONFIG=['settings','staff','rooms','services','templates','forms','packages'];
  const idOf=(c,x)=>c==='gift'?x.code:x.id;
  const snap=new Map();
  let timer=null,saving=false,again=false,dirty=false,status='saved',lastErr='',idleT=null,user=null;

  const stable=v=>{if(Array.isArray(v))return'['+v.map(stable).join(',')+']';if(v&&typeof v==='object')return'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';return JSON.stringify(v===undefined?null:v)};
  const writable=c=>D.role==='admin'||(!CONFIG.includes(c)&&(c!=='charts'||D.role==='practitioner'));
  function settingsItems(){return[['clinic',D.clinic],['notif',D.notif],['phrases',{list:D.phrases}],['perms',D.perms]]}

  /* ---------- auth screens ---------- */
  const box=()=>$('#auth');
  /* sign-in branding: change these three for another clinic's copy */
  const BRAND={name:'Virtual Physio',logo:'/Logo.png',site:'/'};
  function screen(html){$('.shell').style.display='none';box().style.display='grid';
    box().innerHTML=`<aside class="authside"><div class="authbrand"><span class="authlogo"><img src="${BRAND.logo}" alt=""></span><b>${esc(BRAND.name)}</b></div>
      <div class="authpitch"><h2>Your clinic, in one place.</h2><p>Schedule, online booking, charting and billing for the ${esc(BRAND.name)} team.</p>
      <ul><li><i>✓</i>Patient records stay encrypted and in Canada</li><li><i>✓</i>Two-step verification on every account</li><li><i>✓</i>Automatic sign-out after 15 minutes idle</li></ul></div>
      <p class="authfoot">© ${new Date().getFullYear()} ${esc(BRAND.name)} · <a href="${BRAND.site}">Back to website</a></p></aside>
      <main class="authmain"><div class="authcard"><div class="authbrand mob"><span class="authlogo"><img src="${BRAND.logo}" alt=""></span><b>${esc(BRAND.name)}</b></div>${html}
      <p class="authsecure"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5l-9-4zm0 10.9h7c-.5 4.1-3.3 7.8-7 8.9v-8.9H5V6.3l7-3.1v8.7z"/></svg> Secure staff area. Your connection is encrypted.</p></div></main>`;
    box().querySelectorAll('input[type=password]').forEach(i=>{const w=document.createElement('div');w.className='pwwrap';i.parentNode.insertBefore(w,i);w.appendChild(i);
      const b=document.createElement('button');b.type='button';b.className='pweye';b.textContent='Show';b.setAttribute('aria-label','Show password');
      b.onclick=()=>{const s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Hide':'Show';b.setAttribute('aria-label',s?'Hide password':'Show password')};w.appendChild(b)});
    const f=box().querySelector('input');if(f)f.focus()}
  const msg=(t,bad)=>{const m=$('#authMsg');if(m){m.textContent=t;m.className='note'+(bad?' warn':'');m.style.display=t?'block':'none'}};
  function showLogin(note){
    screen(`<h1>Welcome back</h1><p class="sub">Sign in to your staff account.</p>
     <form id="loginF"><label for="lE">Email</label><input id="lE" type="email" autocomplete="username" required>
     <label for="lP">Password</label><input id="lP" type="password" autocomplete="current-password" required>
     <div id="authMsg" class="note" style="display:none;margin-top:12px"></div>
     <button class="btn p big" style="width:100%;margin-top:16px" type="submit">Sign in</button></form>
     <p style="text-align:center;margin-bottom:0"><button class="link" id="forgot">Forgot your password?</button></p>`);
    if(note)msg(note);
    $('#loginF').onsubmit=async e=>{e.preventDefault();msg('Signing in…');
      const{error}=await sb.auth.signInWithPassword({email:$('#lE').value.trim(),password:$('#lP').value});
      if(error)return msg(error.message==='Invalid login credentials'?'Email or password is not right.':error.message,true);
      mfaStep()};
    $('#forgot').onclick=async()=>{const em=$('#lE').value.trim();if(!em)return msg('Type your email above first, then click Forgot password.',true);
      const{error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+'/admin/'});msg(error?error.message:'If that email has a staff account, a reset link is on its way.',!!error)};
  }
  function showSetPassword(){
    screen(`<h1>${linkType==='invite'?'Welcome! Choose your password':'Choose a new password'}</h1><p class="sub">At least 12 characters. You'll set up two-step verification next.</p>
     <form id="pwF"><label for="p1">New password</label><input id="p1" type="password" autocomplete="new-password" minlength="12" required>
     <label for="p2">Type it again</label><input id="p2" type="password" autocomplete="new-password" minlength="12" required>
     <div id="authMsg" class="note" style="display:none;margin-top:12px"></div><button class="btn p big" style="width:100%;margin-top:16px" type="submit">Save password</button></form>`);
    $('#pwF').onsubmit=async e=>{e.preventDefault();if($('#p1').value!==$('#p2').value)return msg('The two passwords do not match.',true);
      const{error}=await sb.auth.updateUser({password:$('#p1').value});if(error)return msg(error.message,true);mfaStep()};
  }
  async function mfaStep(){
    const{data:lvl}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(lvl&&lvl.currentLevel==='aal2')return afterAuth();
    const{data:f,error}=await sb.auth.mfa.listFactors();if(error)return showLogin(error.message);
    const ok=(f.totp||[]).find(x=>x.status==='verified');
    if(ok)return showChallenge(ok.id);
    for(const x of (f.all||[]).filter(x=>x.status!=='verified'))await sb.auth.mfa.unenroll({factorId:x.id});
    const{data:en,error:e2}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Authenticator app'});
    if(e2)return showLogin(e2.message);
    screen(`<h1>Set up two-step verification</h1><p class="sub">Patient records need a second step at sign-in. Open an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or 1Password), tap add, and scan this code.</p>
     <div style="text-align:center;margin:14px 0"><img src="${esc(en.totp.qr_code)}" alt="QR code for your authenticator app" width="190" height="190" style="background:#fff;padding:8px;border-radius:10px"></div>
     <p class="hint" style="text-align:center">Can't scan? Enter this key instead:<br><code style="font-size:14px">${esc(en.totp.secret)}</code></p>
     <form id="mfaF"><label for="mc">6-digit code from the app</label><input id="mc" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>
     <div id="authMsg" class="note" style="display:none;margin-top:12px"></div><button class="btn p big" style="width:100%;margin-top:16px" type="submit">Turn on and continue</button></form>`);
    $('#mfaF').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.mfa.challengeAndVerify({factorId:en.id,code:$('#mc').value.trim()});if(error)return msg('That code did not work. Check the time on your phone and try the newest code.',true);afterAuth()};
  }
  function showChallenge(fid){
    screen(`<h1>Enter your code</h1><p class="sub">Open your authenticator app and type the 6-digit code for ${esc(BRAND.name)}.</p>
     <form id="mfaF"><label for="mc">Code</label><input id="mc" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>
     <div id="authMsg" class="note" style="display:none;margin-top:12px"></div><button class="btn p big" style="width:100%;margin-top:16px" type="submit">Continue</button></form>
     <p style="text-align:center"><button class="link" id="other">Sign in as someone else</button></p><p class="hint" style="text-align:center">Lost your phone? Ask the clinic admin to reset your two-step verification.</p>`);
    $('#mfaF').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.mfa.challengeAndVerify({factorId:fid,code:$('#mc').value.trim()});if(error)return msg('That code did not work. Try the newest one.',true);afterAuth()};
    $('#other').onclick=signOut;
  }
  async function afterAuth(){
    const{data:{user:u}}=await sb.auth.getUser();user=u;
    const{data:rows,error}=await sb.from('staff_users').select('staff_id,role').eq('user_id',u.id);
    if(error||!rows||!rows.length)return screen(`<h1>Not linked yet</h1><p>Your sign-in works, but it isn't connected to a staff profile. Ask the clinic admin to add you in Setup › Staff.</p><button class="btn" id="so">Sign out</button>`),$('#so').onclick=signOut;
    screen('<h1>Loading the clinic…</h1><p class="sub" id="ldp">Opening records</p>');
    D=emptyD();D.me=rows[0].staff_id;D.role=rows[0].role;
    try{await loadAll()}catch(e){return screen(`<h1>Couldn't load</h1><div class="note warn">${esc(e.message)}</div><button class="btn" onclick="location.reload()">Try again</button>`)}
    if(!ST(D.me))D.staff.push({id:D.me,name:u.email,title:'',reg:'',access:D.role,color:'#5b6676',bookable:false,online:false,email:u.email,bio:'',shifts:{},off:[]});
    subscribe();idle();catchUp();
    box().style.display='none';$('.shell').style.display='';
    if(linkType&&!/^#[a-z-]+$/.test(location.hash))history.replaceState(null,'',location.pathname+'#today');
    UI.topDirty=true;render();
    audit('Signed in');
  }
  async function signOut(){try{await sb.auth.signOut()}catch(e){}location.href=location.pathname}

  /* ---------- load ---------- */
  async function loadAll(){
    snap.clear();let from=0;const P=1000;
    for(;;){const{data,error}=await sb.from('records').select('coll,id,data,updated_at').order('coll').order('id').range(from,from+P-1);
      if(error)throw error;
      data.forEach(r=>{snap.set(r.coll+'|'+r.id,stable(r.data));put(r.coll,r.id,r.data);if(r.updated_at>lastSeen)lastSeen=r.updated_at});
      const l=$('#ldp');if(l)l.textContent=(from+data.length)+' records';
      if(data.length<P)break;from+=P}
    D.outbox.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    if(D.role==='admin'){const{data}=await sb.from('audit_log').select('at,who,what,pid').order('at',{ascending:false}).limit(400);
      D.audit=(data||[]).map(x=>({at:ymd(new Date(x.at))+' '+pad(new Date(x.at).getHours())+':'+pad(new Date(x.at).getMinutes()),who:x.who||'',what:x.what,pid:x.pid||''}))}
  }
  function put(coll,id,data){
    if(coll==='settings'){if(id==='clinic')D.clinic={...emptyD().clinic,...data,policy:{...emptyD().clinic.policy,...(data.policy||{})}};if(id==='notif')D.notif=data;if(id==='phrases')D.phrases=data.list||[];if(id==='mail')D.mail=data;if(id==='perms')D.perms=data||{};return}
    if(!D[coll])return;
    const i=D[coll].findIndex(x=>idOf(coll,x)===id);if(i>=0)D[coll][i]=data;else D[coll].push(data);
  }

  /* ---------- save ---------- */
  function queue(){dirty=true;setStatus('saving');clearTimeout(timer);timer=setTimeout(flush,350)}
  async function flush(){
    if(saving){again=true;return}saving=true;again=false;
    const ups=[],dels=[],seen=new Set();
    if(D.role==='admin')settingsItems().forEach(([id,obj])=>{const k='settings|'+id,s=stable(obj);seen.add(k);if(snap.get(k)!==s)ups.push({coll:'settings',id,data:obj,_s:s})});
    COLLS.filter(writable).forEach(c=>D[c].forEach(x=>{const id=idOf(c,x);if(!id)return;const k=c+'|'+id,s=stable(x);seen.add(k);if(snap.get(k)!==s)ups.push({coll:c,id,data:JSON.parse(s),_s:s})}));
    for(const k of snap.keys()){const[c,id]=k.split('|');if(!seen.has(k)&&(c==='settings'?D.role==='admin':COLLS.includes(c)&&writable(c))&&!['charts','invoices','patients','settings'].includes(c))dels.push([c,id])}
    try{
      for(let i=0;i<ups.length;i+=200){const part=ups.slice(i,i+200);
        const{error}=await sb.from('records').upsert(part.map(({coll,id,data})=>({coll,id,data})));if(error)throw error;
        part.forEach(u=>snap.set(u.coll+'|'+u.id,u._s))}
      const by={};dels.forEach(([c,id])=>(by[c]=by[c]||[]).push(id));
      for(const c in by){const{error}=await sb.from('records').delete().eq('coll',c).in('id',by[c]);if(error)throw error;by[c].forEach(id=>snap.delete(c+'|'+id))}
      dirty=false;lastErr='';setStatus('saved');
    }catch(e){lastErr=e.message||String(e);setStatus('error');setTimeout(()=>{if(dirty)flush()},5000)}
    saving=false;if(again)flush();
  }
  function setStatus(s){status=s;const el=$('#syncState');if(!el)return;
    el.textContent=s==='saving'?'Saving…':s==='error'?'Not saved, retrying':'All changes saved';el.className='sync '+s;el.title=lastErr}
  addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});

  /* ---------- live updates from other staff ---------- */
  function subscribe(){
    sb.channel('records-live').on('postgres_changes',{event:'*',schema:'public',table:'records'},p=>{
      if(p.eventType==='DELETE'){const o=p.old||{};if(!o.coll)return;const k=o.coll+'|'+o.id;if(!snap.has(k))return;snap.delete(k);
        if(D[o.coll])D[o.coll]=D[o.coll].filter(x=>idOf(o.coll,x)!==o.id)}
      else{const n=p.new;const k=n.coll+'|'+n.id,s=stable(n.data);if(snap.get(k)===s)return;snap.set(k,s);put(n.coll,n.id,n.data)}
      softRender()}).subscribe();
  }
  /* safety net for missed live updates: every 30 s, and when the tab comes back, fetch anything changed since the newest record we have */
  let lastSeen='',catching=false;
  async function pull(){if(catching||!lastSeen)return;catching=true;
    try{const{data,error}=await sb.from('records').select('coll,id,data,updated_at').gt('updated_at',lastSeen).order('updated_at').limit(500);
      if(!error&&data&&data.length){let changed=false;data.forEach(r=>{if(r.updated_at>lastSeen)lastSeen=r.updated_at;const k=r.coll+'|'+r.id,st=stable(r.data);if(snap.get(k)===st)return;
        if(dirty&&r.coll!=='settings'){const mine=(D[r.coll]||[]).find(x=>idOf(r.coll,x)===r.id);if(mine&&stable(mine)!==snap.get(k))return}
        snap.set(k,st);put(r.coll,r.id,r.data);changed=true});if(changed)softRender()}}catch(e){}
    catching=false}
  function catchUp(){setInterval(()=>{if(!document.hidden)pull()},30000);addEventListener('focus',pull);document.addEventListener('visibilitychange',()=>{if(!document.hidden)pull()})}
  function softRender(){const f=document.activeElement;if(drawerOpen()||(f&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))){UI.pendingRender=true;return}render()}

  /* ---------- sign out when idle ---------- */
  function idle(){const reset=()=>{clearTimeout(idleT);idleT=setTimeout(async()=>{if(dirty)await flush();await sb.auth.signOut();location.href=location.pathname+'?idle=1'},15*60*1000)};
    ['click','keydown','mousemove','touchstart','scroll'].forEach(ev=>addEventListener(ev,reset,{passive:true}));reset()}

  /* ---------- helpers used by the app ---------- */
  async function nextInv(){const{data,error}=await sb.rpc('next_invoice_number');if(error){toast('Could not get an invoice number: '+error.message);return'INV-'+Date.now()}return'INV-'+data}
  function auditRemote(e){sb.from('audit_log').insert({who:e.who,what:e.what,pid:e.pid||null,user_id:user?user.id:undefined}).then(({error})=>{if(error)console.warn('audit',error.message)})}
  async function staffUsers(){const{data}=await sb.from('staff_users').select('user_id,staff_id,role,email');return data||[]}
  async function access(body){const{data,error}=await sb.functions.invoke('staff-access',{body:{...body,redirect:location.origin+'/admin/'}});
    if(error){let m=error.message;try{const j=await error.context.json();m=j.error||m}catch(x){}throw new Error(m)}return data}

  async function boot(){
    const wasIdle=new URLSearchParams(location.search).get('idle');if(wasIdle)history.replaceState(null,'',location.pathname);
    const{data:{session}}=await sb.auth.getSession();
    const wasOut=new URLSearchParams(location.search).get('out');if(wasOut)history.replaceState(null,'',location.pathname);
    if(!session)return showLogin(wasIdle?'You were signed out after 15 minutes without activity.':wasOut?'You were signed out (on another tab or after a while). Sign in again to continue.':'');
    if(linkType==='invite'||linkType==='recovery')return showSetPassword();
    mfaStep();
    /* signed out elsewhere (another tab, idle timer, or the session ended): go straight to sign-in instead of failing quietly */
    sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&$('.shell').style.display!=='none'){location.href=location.pathname+'?out=1'}});
  }
  // exact phone/email lookup of one patient (for staff limited to their own patients, and to catch duplicates)
  async function findPatient(q){const{data,error}=await sb.rpc('find_patient',{q});if(error)throw new Error(error.message);if(!data)return null;
    const k='patients|'+data.id;if(!snap.has(k))snap.set(k,stable(data.data));put('patients',data.id,data.data);return data.data}
  return{boot,queue,flush,audit:auditRemote,nextInv,findPatient,signOut,staffUsers,access,status:()=>status,sb};
})();
