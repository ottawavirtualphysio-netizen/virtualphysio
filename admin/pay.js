// Therapist pay: each therapist gets a % of what was billed.
// Visits: "direct request" % (patient asked for them, ticked on the appointment, or the therapist's own patient) or the regular %.
// Forms and letters (Reports): the forms %, on the fee recorded for each signed report.
// Visits count in the pay period their invoice is dated in; reports count by the date they were signed.
const PR=id=>(D.payrates||(D.payrates=[])).find(r=>r.id===id)||{id,reg:'',dir:'',form:''};
const pct=v=>v===''||v==null||isNaN(+v)?null:+v;
function payPeriod(d){const y=d.slice(0,7),day=+d.slice(8,10),last=new Date(+d.slice(0,4),+d.slice(5,7),0).getDate();
  return day<=15?{from:y+'-01',to:y+'-15'}:{from:y+'-16',to:y+'-'+String(last).padStart(2,'0')}}
const pFix=p=>({from:p.from.length===7?p.from+'-01':p.from,to:p.to});
function payShift(p,n){let d=n>0?addDays(p.to,1):addDays(p.from,-1);return pFix(payPeriod(d))}
const isDirect=a=>!!a.direct||(PT(a.pid)||{}).own===a.stid;
// billed amount for the visit part of an invoice: service lines after discount; a visit covered by a package counts at its full price
function visitBilled(i){if(!(i.items||[]).length)return +(+i.total||0).toFixed(2);
  const lines=i.items.filter(x=>x.kind==='service'||(!x.kind&&!(x.ref&&(D.products||[]).some(p=>p.id===x.ref))));const sum=lines.reduce((s,x)=>s+(+x.qty||1)*((+x.price>0)?+x.price:(x.pkg?(+x.base||0):0)),0);return +(sum*(1-(+i.disc||0)/100)).toFixed(2)}
function payRun(P){const rows={};const row=s=>rows[s]||(rows[s]={stid:s,reg:{n:0,amt:0,l:[]},dir:{n:0,amt:0,l:[]},form:{n:0,amt:0,l:[]},unbilled:[]});
  D.invoices.filter(i=>!i.void&&i.aid&&i.date>=P.from&&i.date<=P.to).forEach(i=>{const a=AP(i.aid);if(!a)return;const amt=visitBilled(i);if(!(amt>0))return;
    const k=isDirect(a)?'dir':'reg',r=row(a.stid)[k];r.n++;r.amt+=amt;r.l.push({date:a.date,pid:a.pid,what:SV(a.sid).name,inv:i.num,amt,why:k==='dir'?(a.direct?(a.via==='online'?'Chosen online':'Ticked as direct'):'Own patient'):''})});
  (D.reports||[]).filter(r=>r.signedAt&&r.signedAt>=P.from&&r.signedAt<=P.to).forEach(r=>{const x=row(r.by).form,amt=+r.fee||0;x.n++;x.amt+=amt;x.l.push({date:r.signedAt,pid:r.pid,what:RTYPES[r.type].name,rid:r.id,amt})});
  D.appts.filter(a=>a.status==='arrived'&&!a.inv&&a.date>=P.from&&a.date<=P.to).forEach(a=>row(a.stid).unbilled.push(a));
  return D.staff.filter(s=>s.bookable||rows[s.id]).map(s=>{const r=row(s.id),R=PR(s.id),pay=(k,p)=>p==null?null:+(r[k].amt*p/100).toFixed(2);
    const out={s,R,r,pReg:pay('reg',pct(R.reg)),pDir:pay('dir',pct(R.dir)),pForm:pay('form',pct(R.form))};out.total=+(['pReg','pDir','pForm'].reduce((t,k)=>t+(out[k]||0),0)).toFixed(2);out.missing=[['reg','regular'],['dir','direct request'],['form','forms']].filter(([k])=>r[k].n&&pct(R[k])==null).map(x=>x[1]);return out})
    .filter(o=>o.s.bookable||o.r.reg.n||o.r.dir.n||o.r.form.n)}
function payView(){if(!can('pay'))return'<div class="note">Only admins and bookkeepers can see therapist pay.</div>';
  UI.payP=UI.payP||pFix(payPeriod(TODAY));const P=UI.payP,L=payRun(P),tot=L.reduce((t,o)=>t+o.total,0),fd=d=>fmtD(d,{month:'short',day:'numeric',year:'numeric'});
  const cell=(x,p,pay)=>`<td class="n">${x.n}</td><td class="n">${money(x.amt)}</td><td class="n">${p==null?'<span class="tag t-warn">set %</span>':p+'%'}</td><td class="n"><b>${pay==null?'—':money(pay)}</b></td>`;
  return`<div class="bar"><button class="btn s" data-act="payNav" data-v="-1" aria-label="Previous pay period">‹</button><b style="min-width:220px;text-align:center">${fd(P.from)} – ${fd(P.to)}</b><button class="btn s" data-act="payNav" data-v="1" aria-label="Next pay period">›</button>
    <span class="grow"></span><button class="btn" data-act="payRates">Pay split %</button><button class="btn p" data-act="payCSV">Download for accountant (CSV)</button></div>
   <p class="sub" style="margin:4px 0 12px">Visits count by the date they were billed; forms by the date they were signed. Pay is the therapist’s % of the billed amount.</p>
   <div class="kpis" style="margin-bottom:14px"><div class="kpi"><small>Total to pay</small><b>${money(tot)}</b></div><div class="kpi"><small>Visits billed</small><b>${L.reduce((t,o)=>t+o.r.reg.n+o.r.dir.n,0)}</b></div><div class="kpi"><small>Forms signed</small><b>${L.reduce((t,o)=>t+o.r.form.n,0)}</b></div></div>
   <div style="overflow-x:auto"><table class="paytab"><thead><tr><th rowspan="2">Therapist</th><th colspan="4" class="grp">Regular visits</th><th colspan="4" class="grp">Direct requests</th><th colspan="4" class="grp">Forms and letters</th><th rowspan="2" class="n">Total pay</th></tr>
    <tr>${'<th class="n">#</th><th class="n">Billed</th><th class="n">%</th><th class="n">Pay</th>'.repeat(3)}</tr></thead><tbody>
    ${L.map(o=>`<tr><td><b>${esc(o.s.name)}</b>${o.missing.length?`<br><span class="tag t-warn">No % for ${o.missing.join(', ')}</span>`:''}${o.r.unbilled.length?`<br><span class="tag t-bad">${o.r.unbilled.length} visit${o.r.unbilled.length>1?'s':''} not billed</span>`:''}</td>${cell(o.r.reg,pct(o.R.reg),o.pReg)}${cell(o.r.dir,pct(o.R.dir),o.pDir)}${cell(o.r.form,pct(o.R.form),o.pForm)}<td class="n"><b>${money(o.total)}</b></td></tr>`).join('')||'<tr><td colspan="14" class="empty">No therapists.</td></tr>'}</tbody></table></div>
   ${L.map(o=>{const all=[...o.r.reg.l.map(x=>({...x,k:'Regular',p:pct(o.R.reg)})),...o.r.dir.l.map(x=>({...x,k:'Direct',p:pct(o.R.dir)})),...o.r.form.l.map(x=>({...x,k:'Form',p:pct(o.R.form)}))].sort((a,b)=>a.date.localeCompare(b.date));
     if(!all.length&&!o.r.unbilled.length)return'';
     return`<details class="card" style="margin-top:12px"><summary><b>${esc(o.s.name)}</b> · ${all.length} item${all.length===1?'':'s'} · ${money(o.total)}</summary>
      <table class="stack" style="margin-top:8px"><thead><tr><th>Date</th><th>Patient</th><th>What</th><th>Type</th><th class="n">Billed</th><th class="n">%</th><th class="n">Pay</th></tr></thead><tbody>
      ${all.map(x=>`<tr><td>${fmtD(x.date)}</td><td>${esc(pname(PT(x.pid)))}</td><td>${esc(x.what)}${x.inv?' <span class="sub">'+esc(x.inv)+'</span>':''}</td><td>${x.k}${x.why?'<br><span class="sub">'+x.why+'</span>':''}</td>
        <td class="n">${x.rid?`<input type="number" min="0" step="0.01" value="${x.amt||''}" data-act="payFee" data-r="${x.rid}" aria-label="Fee for this form" style="width:92px;text-align:right" placeholder="Fee">`:money(x.amt)}</td><td class="n">${x.p==null?'—':x.p+'%'}</td><td class="n">${x.p==null?'—':money(x.amt*x.p/100)}</td></tr>`).join('')}
      </tbody></table>
      ${o.r.unbilled.length?`<p class="hint" style="margin-top:8px">Checked in but not billed yet (they count once billed): ${o.r.unbilled.map(a=>`<button class="link" data-act="appt" data-a="${a.id}">${fmtD(a.date)} ${esc(pname(PT(a.pid)))}</button>`).join(', ')}</p>`:''}
      ${o.r.form.l.some(x=>!x.amt)?'<p class="hint">Enter a fee for each form above: forms pay is the % of that fee. Set default fees under Pay split %.</p>':''}</details>`}).join('')}`}
ACT.payNav=el=>{UI.payP=payShift(UI.payP,+el.dataset.v);render()};
ACT.payFee=el=>{const r=RPT(el.dataset.r);if(!r||!can('pay'))return;r.fee=el.value===''?'':Math.max(0,+el.value);audit('Set fee for '+RTYPES[r.type].name,r.pid);save();render()};
ACT.payRates=()=>{if(!can('pay'))return;const ff=(D.clinic.formFees||{});
  drawer('Pay split %',`<p class="sub" style="margin-top:0">Each therapist’s share of what was billed. Only admins and bookkeepers see these.</p>
   <table class="stack"><thead><tr><th>Therapist</th><th>Regular visits %</th><th>Direct requests %</th><th>Forms and letters %</th></tr></thead><tbody>
   ${D.staff.filter(s=>s.bookable).map(s=>{const R=PR(s.id);return`<tr><td><b>${esc(s.name)}</b></td>${['reg','dir','form'].map(k=>`<td><input type="number" min="0" max="100" step="0.5" data-pr="${s.id}|${k}" value="${esc(R[k])}" aria-label="${esc(s.name)} ${k==='reg'?'regular':k==='dir'?'direct request':'forms'} percent" style="width:90px"></td>`).join('')}</tr>`}).join('')}</tbody></table>
   <h3>Default fee for each form</h3><p class="hint" style="margin-top:-4px">Filled in when a report is signed. You can change any one in the pay report.</p>
   <div class="row">${Object.entries(RTYPES).map(([k,t])=>`<div><label for="ff_${k}">${esc(t.name.replace(/^MSK program of care: /,'MSK: '))}</label><input type="number" min="0" step="0.01" id="ff_${k}" value="${esc(ff[k]??'')}"></div>`).join('')}</div>`,
   `<button class="btn p" data-act="payRatesSave">Save</button>`,true)};
ACT.payRatesSave=()=>{if(!can('pay'))return;let bad='';
  $$('[data-pr]').forEach(x=>{const[id,k]=x.dataset.pr.split('|'),v=x.value.trim();if(v!==''&&(isNaN(+v)||+v<0||+v>100))bad=ST(id).name;
    let R=(D.payrates||(D.payrates=[])).find(r=>r.id===id);if(!R){R={id,reg:'',dir:'',form:''};D.payrates.push(R)}R[k]=v===''?'':+v});
  if(bad)return toast('Percentages must be between 0 and 100 ('+bad+')');
  D.clinic.formFees={};Object.keys(RTYPES).forEach(k=>{const v=$('#ff_'+k).value;if(v!=='')D.clinic.formFees[k]=Math.max(0,+v)});
  audit('Changed pay split percentages');save();ACT.closeDrawer();render();toast('Pay split saved')};
ACT.payCSV=()=>{const P=UI.payP,L=payRun(P),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"',rows=[['Pay period',P.from+' to '+P.to],[],['Therapist','Regular visits','Regular billed','Regular %','Regular pay','Direct visits','Direct billed','Direct %','Direct pay','Forms','Forms billed','Forms %','Forms pay','Total pay']];
  L.forEach(o=>rows.push([o.s.name,o.r.reg.n,o.r.reg.amt.toFixed(2),o.R.reg,(o.pReg??'').toString(),o.r.dir.n,o.r.dir.amt.toFixed(2),o.R.dir,(o.pDir??'').toString(),o.r.form.n,o.r.form.amt.toFixed(2),o.R.form,(o.pForm??'').toString(),o.total.toFixed(2)]));
  rows.push([],['Detail'],['Therapist','Date','Patient','Item','Type','Invoice','Billed','%','Pay']);
  L.forEach(o=>[['reg','Regular'],['dir','Direct request'],['form','Form']].forEach(([k,n])=>o.r[k].l.forEach(x=>{const p=pct(o.R[k]);rows.push([o.s.name,x.date,pname(PT(x.pid)),x.what,n,x.inv||'',x.amt.toFixed(2),p??'',p==null?'':(x.amt*p/100).toFixed(2)])})));
  const csv=rows.map(r=>r.map(q).join(',')).join('\r\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv'}));a.download=`Therapist pay ${P.from} to ${P.to}.csv`;document.body.appendChild(a);a.click();a.remove();
  audit('Downloaded therapist pay '+P.from+' to '+P.to)};
