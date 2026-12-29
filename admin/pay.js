// Therapist pay: each therapist gets a % of what was billed.
// Visits: "direct request" % (patient asked for them, ticked on the appointment, or the therapist's own patient) or the regular %.
// Forms and letters (Reports): the forms %, on the fee recorded for each signed report.
// Visits count in the pay period their invoice is dated in; reports count by the date they were signed.
// pay categories, in report order. Initial = a treatment marked "New patients" in Setup; pelvic floor = its Pelvic floor category.
var PAYK=[['iReg','Initial','Initial assessment, regular'],['iDir','Initial (direct)','Initial assessment, direct request'],['fu','Follow-up','Follow-up visits'],['pI','Pelvic initial','Pelvic floor initial, regular'],['pDir','Pelvic initial (direct)','Pelvic floor initial, direct request'],['pF','Pelvic follow-up','Pelvic floor follow-up'],['form','Forms','Forms and letters']];
const PR=id=>{const r=(D.payrates||(D.payrates=[])).find(x=>x.id===id)||{id};
  // older settings had only regular and direct: use them as the starting point
  const o={id,sent:r.sent||{}};PAYK.forEach(([k])=>{o[k]=r[k]!==undefined?r[k]:(k==='iDir'||k==='pDir')?(r.dir??''):k==='form'?(r.form??''):(r.reg??'')});return o};
const isPelvic=v=>/pelvic/i.test((v.cat||'')+' '+(v.name||''));
const isInitial=v=>v.who==='new';
function payKind(a){const v=SV(a.sid)||{};if(isPelvic(v))return !isInitial(v)?'pF':isDirect(a)?'pDir':'pI';if(!isInitial(v))return'fu';return isDirect(a)?'iDir':'iReg'}
const pct=v=>v===''||v==null||isNaN(+v)?null:+v;
function payPeriod(d){const y=d.slice(0,7),day=+d.slice(8,10),last=new Date(+d.slice(0,4),+d.slice(5,7),0).getDate();
  return day<=15?{from:y+'-01',to:y+'-15'}:{from:y+'-16',to:y+'-'+String(last).padStart(2,'0')}}
const pFix=p=>({from:p.from.length===7?p.from+'-01':p.from,to:p.to});
function payShift(p,n){let d=n>0?addDays(p.to,1):addDays(p.from,-1);return pFix(payPeriod(d))}
const isDirect=a=>!!a.direct||(PT(a.pid)||{}).own===a.stid;
// billed amount for the visit part of an invoice: service lines after discount; a visit covered by a package counts at its full price
function visitBilled(i){if(!(i.items||[]).length)return +(+i.total||0).toFixed(2);
  const lines=i.items.filter(x=>x.kind==='service'||(!x.kind&&!(x.ref&&(D.products||[]).some(p=>p.id===x.ref))));const sum=lines.reduce((s,x)=>s+(+x.qty||1)*((+x.price>0)?+x.price:(x.pkg?(+x.base||0):0)),0);return +(sum*(1-(+i.disc||0)/100)).toFixed(2)}
/* WSIB visits and WSIB forms only count once WSIB has paid: a visit when its invoice is paid in full (counted in the period of the
   last payment), a WSIB form when it is marked paid. Until then they show as "Waiting for WSIB". */
var WSIB_FORMS=['faf','msk1','msk2','msk3'];
// a WSIB visit: a WSIB treatment, a WSIB claim # or WSIB tag on the patient, or paid by WSIB. Private visits are paid at checkout, so they still count straight away.
function isWsibVisit(a,i){const p=PT(a.pid)||{};return payerOf(a)==='wsib'||!!(p.wsib&&String(p.wsib.claim||'').trim())||(p.tags||[]).some(t=>/wsib/i.test(t))||(i.pays||[]).some(x=>x.m==='WSIB')||(i.claim&&/wsib/i.test((POL(i.claim.po)||{}).insurer||''))}
function paidOnDate(i){if(invDue(i)>0.004)return'';const d=(i.pays||[]).map(x=>x.date||'').filter(Boolean).sort().pop();return d||i.date}
function payRun(P){const rows={};const row=s=>rows[s]||(rows[s]={stid:s,c:Object.fromEntries(PAYK.map(([k])=>[k,{n:0,amt:0,l:[]}])),unbilled:[],wait:[]});
  D.invoices.filter(i=>!i.void&&i.aid).forEach(i=>{const a=AP(i.aid);if(!a)return;const amt=visitBilled(i);if(!(amt>0))return;
    const ws=isWsibVisit(a,i),when=ws?paidOnDate(i):i.date;
    if(ws&&!when){if(i.date<=P.to)row(a.stid).wait.push({date:a.date,pid:a.pid,what:SV(a.sid).name,inv:i.num,iid:i.id,amt,due:invDue(i)});return}
    if(when<P.from||when>P.to)return;
    const k=payKind(a),x=row(a.stid).c[k];x.n++;x.amt+=amt;x.l.push({date:a.date,pid:a.pid,what:SV(a.sid).name,inv:i.num,amt,why:ws?'WSIB paid '+fmtD(when,{month:'short',day:'numeric'}):(k==='iDir'||k==='pDir')?(a.direct?(a.via==='online'?'Chosen online':'Ticked as direct'):'Own patient'):''})});
  (D.reports||[]).filter(r=>r.signedAt).forEach(r=>{const ws=WSIB_FORMS.includes(r.type),when=ws?(r.wsibPaid||''):r.signedAt,amt=+r.fee||0;
    if(ws&&!when){if(r.signedAt<=P.to&&amt>0)row(r.by).wait.push({date:r.signedAt,pid:r.pid,what:RTYPES[r.type].name,rid:r.id,amt});return}
    if(when<P.from||when>P.to)return;const x=row(r.by).c.form;x.n++;x.amt+=amt;x.l.push({date:r.signedAt,pid:r.pid,what:RTYPES[r.type].name,rid:r.id,amt,why:ws?'WSIB paid '+fmtD(when,{month:'short',day:'numeric'}):''})});
  D.appts.filter(a=>a.status==='arrived'&&!a.inv&&a.date>=P.from&&a.date<=P.to).forEach(a=>row(a.stid).unbilled.push(a));
  return D.staff.filter(s=>s.bookable||rows[s.id]).map(s=>{const r=row(s.id),R=PR(s.id),pay={};let total=0;
    PAYK.forEach(([k])=>{const p=pct(R[k]);pay[k]=p==null?null:+(r.c[k].amt*p/100).toFixed(2);total+=pay[k]||0});
    return{s,R,r,pay,total:+total.toFixed(2),missing:PAYK.filter(([k])=>r.c[k].n&&pct(R[k])==null).map(x=>x[1].toLowerCase())}})
   .filter(o=>o.s.bookable||PAYK.some(([k])=>o.r.c[k].n))}
function payView(){if(!can('pay'))return'<div class="note">Only admins and bookkeepers can see therapist pay.</div>';
  UI.payP=UI.payP||pFix(payPeriod(TODAY));const P=UI.payP,L=payRun(P),tot=L.reduce((t,o)=>t+o.total,0),fd=d=>fmtD(d,{month:'short',day:'numeric',year:'numeric'}),open=UI.payOpen;
  const nVis=L.reduce((t,o)=>t+PAYK.filter(([k])=>k!=='form').reduce((u,[k])=>u+o.r.c[k].n,0),0),nForm=L.reduce((t,o)=>t+o.r.c.form.n,0);
  const cell=(o,k)=>{const x=o.r.c[k];return x.n?`<td class="n"><b>${o.pay[k]==null?'<span class="tag t-warn">set %</span>':money(o.pay[k])}</b><br><span class="sub">${x.n} · ${money(x.amt)}</span></td>`:'<td class="n sub">—</td>'};
  let h=`<div class="bar"><button class="btn s" data-act="payNav" data-v="-1" aria-label="Previous pay period">‹</button><b style="min-width:220px;text-align:center">${fd(P.from)} – ${fd(P.to)}</b><button class="btn s" data-act="payNav" data-v="1" aria-label="Next pay period">›</button>
    <span class="grow"></span><button class="btn" data-act="payRates">Pay split %</button><button class="btn" data-act="payEmailAll">Email all statements</button><button class="btn p" data-act="payCSV">Download for accountant (CSV)</button></div>
   <p class="sub" style="margin:4px 0 12px">Each cell: pay, then number of visits · amount billed. Click a therapist for the detailed report. Direct requests count once, on the initial assessment; follow-ups are paid at the follow-up rate.</p>
   <div class="kpis" style="margin-bottom:14px"><div class="kpi"><small>Total to pay</small><b>${money(tot)}</b></div><div class="kpi"><small>Visits billed</small><b>${nVis}</b></div><div class="kpi"><small>Forms signed</small><b>${nForm}</b></div></div>
   <div style="overflow-x:auto"><table class="paytab"><thead><tr><th>Therapist</th>${PAYK.map(([,n])=>`<th class="n">${n}</th>`).join('')}<th class="n">Total pay</th></tr></thead><tbody>
    ${L.map(o=>`<tr class="click${open===o.s.id?' on':''}" data-act="payOpen" data-s="${o.s.id}" tabindex="0" aria-expanded="${open===o.s.id}"><td><b>${esc(o.s.name)}</b> <span class="sub">${open===o.s.id?'▾':'▸'}</span>${o.missing.length?`<br><span class="tag t-warn">No % for ${o.missing.join(', ')}</span>`:''}${o.r.unbilled.length?`<br><span class="tag t-bad">${o.r.unbilled.length} visit${o.r.unbilled.length>1?'s':''} not billed</span>`:''}${o.r.wait.length?`<br><span class="tag t-warn">${o.r.wait.length} waiting for WSIB</span>`:''}${(o.R.sent||{})[P.from]?`<br><span class="tag t-ok">Statement emailed ${fmtD(o.R.sent[P.from])}</span>`:''}</td>${PAYK.map(([k])=>cell(o,k)).join('')}<td class="n"><b>${money(o.total)}</b></td></tr>`).join('')||'<tr><td colspan="9" class="empty">No therapists.</td></tr>'}
    ${L.length>1?`<tr class="tot"><td><b>All therapists</b></td>${PAYK.map(([k])=>{const t=L.reduce((u,o)=>u+(o.pay[k]||0),0),n=L.reduce((u,o)=>u+o.r.c[k].n,0);return n?`<td class="n"><b>${money(t)}</b><br><span class="sub">${n}</span></td>`:'<td class="n sub">—</td>'}).join('')}<td class="n"><b>${money(tot)}</b></td></tr>`:''}</tbody></table></div>`;
  const o=L.find(x=>x.s.id===open);
  if(o){h+=`<div class="card" style="margin-top:14px"><div class="bar" style="margin:0 0 6px"><h3 class="grow" style="margin:0">${esc(o.s.name)}: detailed report</h3>${(o.R.sent||{})[P.from]?`<span class="tag t-ok">Emailed ${fmtD(o.R.sent[P.from])}</span>`:''}<button class="btn s" data-act="payStmt" data-s="${o.s.id}">Download PDF</button><button class="btn s p" data-act="payEmail" data-s="${o.s.id}">${(o.R.sent||{})[P.from]?'Email again':'Email to '+esc(o.s.name.split(' ')[0])}</button><button class="btn s" data-act="payOpen" data-s="${o.s.id}">Close</button></div>
     <table class="stack"><thead><tr><th>Type</th><th class="n">Visits</th><th class="n">Billed</th><th class="n">%</th><th class="n">Pay</th></tr></thead><tbody>
     ${PAYK.map(([k,,long])=>{const x=o.r.c[k],p=pct(o.R[k]);return`<tr><td>${long}</td><td class="n">${x.n}</td><td class="n">${money(x.amt)}</td><td class="n">${p==null?'<span class="tag t-warn">not set</span>':p+'%'}</td><td class="n"><b>${o.pay[k]==null?'—':money(o.pay[k])}</b></td></tr>`}).join('')}
     <tr class="tot"><td><b>Total</b></td><td class="n">${PAYK.reduce((t,[k])=>t+o.r.c[k].n,0)}</td><td class="n">${money(PAYK.reduce((t,[k])=>t+o.r.c[k].amt,0))}</td><td></td><td class="n"><b>${money(o.total)}</b></td></tr></tbody></table>
     ${PAYK.filter(([k])=>o.r.c[k].l.length).map(([k,,long])=>{const p=pct(o.R[k]);return`<h3>${long} <span class="sub">(${o.r.c[k].n})</span></h3><table class="stack"><thead><tr><th>Date</th><th>Patient</th><th>What</th><th class="n">Billed</th><th class="n">Pay</th></tr></thead><tbody>
       ${o.r.c[k].l.sort((a,b)=>a.date.localeCompare(b.date)).map(x=>`<tr><td>${fmtD(x.date)}</td><td>${esc(pname(PT(x.pid)))}</td><td>${esc(x.what)}${x.inv?' <span class="sub">'+esc(x.inv)+'</span>':''}${x.why?'<br><span class="sub">'+x.why+'</span>':''}</td>
        <td class="n">${x.rid?`<input type="number" min="0" step="0.01" value="${x.amt||''}" data-act="payFee" data-r="${x.rid}" aria-label="Fee for this form" style="width:92px;text-align:right" placeholder="Fee">`:money(x.amt)}</td><td class="n">${p==null?'—':money(x.amt*p/100)}</td></tr>`).join('')}</tbody></table>`}).join('')}
     ${o.r.wait.length?`<h4 style="margin:14px 0 6px">Waiting for WSIB payment <span class="sub">(not in this pay; counted in the period WSIB pays)</span></h4><table class="stack"><thead><tr><th>Date</th><th>Patient</th><th>Visit or form</th><th class="n">Billed</th><th></th></tr></thead><tbody>${o.r.wait.map(w=>`<tr><td>${fmtD(w.date)}</td><td>${esc(pname(PT(w.pid)))}</td><td>${esc(w.what)}${w.inv?` <span class="sub">${esc(w.inv)}</span>`:''}</td><td class="n">${money(w.amt)}</td><td>${w.iid?`<button class="btn s" data-act="invoice" data-i="${w.iid}">${w.due>0?'Record WSIB payment':'Open'}</button>`:`<button class="btn s" data-act="wsibPaid" data-r="${w.rid}">Mark paid by WSIB</button>`}</td></tr>`).join('')}</tbody></table>`:''}
     ${o.r.unbilled.length?`<p class="hint" style="margin-top:10px">Checked in but not billed yet (they count once billed): ${o.r.unbilled.map(a=>`<button class="link" data-act="appt" data-a="${a.id}">${fmtD(a.date)} ${esc(pname(PT(a.pid)))}</button>`).join(', ')}</p>`:''}
     ${o.r.c.form.l.some(x=>!x.amt)?'<p class="hint">Enter a fee for each form: forms pay is the % of that fee. Set default fees under Pay split %.</p>':''}</div>`}
  return h}
ACT.payOpen=el=>{UI.payOpen=UI.payOpen===el.dataset.s?null:el.dataset.s;render();if(UI.payOpen){const c=$$('#view .card h3').find(x=>/detailed report/.test(x.textContent));if(c)c.scrollIntoView({block:'nearest'})}};
ACT.payNav=el=>{UI.payP=payShift(UI.payP,+el.dataset.v);render()};
ACT.payFee=el=>{const r=RPT(el.dataset.r);if(!r||!can('pay'))return;r.fee=el.value===''?'':Math.max(0,+el.value);audit('Set fee for '+RTYPES[r.type].name,r.pid);save();render()};
ACT.payRates=()=>{if(!can('pay'))return;const ff=(D.clinic.formFees||{});
  drawer('Pay split %',`<p class="sub" style="margin-top:0">Each therapist’s share of what was billed. Only admins and bookkeepers see these.</p>
   <div style="overflow-x:auto"><table class="stack"><thead><tr><th>Therapist</th>${PAYK.map(([,n])=>`<th>${n} %</th>`).join('')}</tr></thead><tbody>
   ${D.staff.filter(s=>s.bookable).map(s=>{const R=PR(s.id);return`<tr><td><b>${esc(s.name)}</b></td>${PAYK.map(([k,,long])=>`<td><input type="number" min="0" max="100" step="0.5" data-pr="${s.id}|${k}" value="${esc(R[k])}" aria-label="${esc(s.name)}: ${long} percent" style="width:76px"></td>`).join('')}</tr>`}).join('')}</tbody></table></div>
   <h3>Default fee for each form</h3><p class="hint" style="margin-top:-4px">Filled in when a report is signed. You can change any one in the pay report.</p>
   <div class="row">${Object.entries(RTYPES).map(([k,t])=>`<div><label for="ff_${k}">${esc(t.name.replace(/^MSK program of care: /,'MSK: '))}</label><input type="number" min="0" step="0.01" id="ff_${k}" value="${esc(ff[k]??'')}"></div>`).join('')}</div>`,
   `<button class="btn p" data-act="payRatesSave">Save</button>`,true)};
ACT.payRatesSave=()=>{if(!can('pay'))return;let bad='';
  $$('[data-pr]').forEach(x=>{const[id,k]=x.dataset.pr.split('|'),v=x.value.trim();if(v!==''&&(isNaN(+v)||+v<0||+v>100))bad=ST(id).name;
    let R=(D.payrates||(D.payrates=[])).find(r=>r.id===id);if(!R){R={id};D.payrates.push(R)}Object.assign(R,Object.fromEntries(PAYK.map(([q])=>[q,R[q]!==undefined?R[q]:PR(id)[q]])));R[k]=v===''?'':+v});
  if(bad)return toast('Percentages must be between 0 and 100 ('+bad+')');
  D.clinic.formFees={};Object.keys(RTYPES).forEach(k=>{const v=$('#ff_'+k).value;if(v!=='')D.clinic.formFees[k]=Math.max(0,+v)});
  audit('Changed pay split percentages');save();ACT.closeDrawer();render();toast('Pay split saved')};
ACT.payCSV=()=>{const P=UI.payP,L=payRun(P),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"',rows=[['Pay period',P.from+' to '+P.to],[],['Therapist',...PAYK.flatMap(([,,l])=>[l+' #',l+' billed',l+' %',l+' pay']),'Total pay']];
  L.forEach(o=>rows.push([o.s.name,...PAYK.flatMap(([k])=>[o.r.c[k].n,o.r.c[k].amt.toFixed(2),o.R[k],o.pay[k]==null?'':o.pay[k].toFixed(2)]),o.total.toFixed(2)]));
  rows.push([],['Detail'],['Therapist','Date','Patient','Item','Type','Invoice','Billed','%','Pay']);
  L.forEach(o=>PAYK.forEach(([k,,l])=>o.r.c[k].l.forEach(x=>{const p=pct(o.R[k]);rows.push([o.s.name,x.date,pname(PT(x.pid)),x.what,l+(x.why?' ('+x.why+')':''),x.inv||'',x.amt.toFixed(2),p??'',p==null?'':(x.amt*p/100).toFixed(2)])})));
  const csv=rows.map(r=>r.map(q).join(',')).join('\r\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));a.download=`Therapist pay ${P.from} to ${P.to}.csv`;document.body.appendChild(a);a.click();a.remove();
  audit('Downloaded therapist pay '+P.from+' to '+P.to)};

// ---- pay statements: a PDF per therapist per period, downloaded or emailed to them
const shortName=p=>p?((p.pref||p.first||'')+' '+(p.last?p.last[0]+'.':'')).trim():'';
async function payPDF(o,P,mode){try{await loadScript('vendor/jspdf.umd.min.js?v=2.5.2')}catch(e){toast(e.message);return null}
  const{jsPDF}=window.jspdf,doc=new jsPDF({unit:'pt',format:'letter'}),W=612,M=54,ink=[20,26,34],mute=[91,102,118],c=D.clinic||{},fd=d=>fmtD(d,{year:'numeric',month:'long',day:'numeric'});
  const clean=s=>String(s).replace(/[·•]/g,'-').replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').normalize('NFC');
  let y=50;const logo=await logoData();if(logo){const h=38,w=Math.min(130,h*(UI.logoR||1));doc.addImage(logo,'JPEG',M,y,w,h)}
  doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...ink);doc.text(clean(c.name||'Virtual Physio'),W-M,y+12,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text([c.address,c.phone,c.email].filter(Boolean).map(clean),W-M,y+26,{align:'right'});
  y+=64;doc.setFont('helvetica','bold');doc.setFontSize(18);doc.setTextColor(...ink);doc.text('Pay statement',M,y);
  y+=20;doc.setFont('helvetica','normal');doc.setFontSize(11);doc.text(clean(`${o.s.name}  -  ${fd(P.from)} to ${fd(P.to)}`),M,y);
  y+=14;doc.setFontSize(9);doc.setTextColor(...mute);doc.text(clean('Your share of what was billed for your visits in this period, and of the fee for forms you signed.'),M,y);
  // summary
  y+=22;const cols=[M,M+250,M+320,M+410,M+460,W-M];
  const hdr=(l,yy)=>{doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(...mute);l.forEach((t,i)=>doc.text(t,i?cols[i+1]:cols[0],yy,i?{align:'right'}:{}));doc.setDrawColor(220,224,230);doc.line(M,yy+5,W-M,yy+5)};
  hdr(['Type','Visits','Billed','%','Pay'],y);y+=20;doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...ink);
  PAYK.forEach(([k,,long])=>{const x=o.r.c[k],p=pct(o.R[k]);if(!x.n)return;doc.text(clean(long),M,y);doc.text(String(x.n),cols[2],y,{align:'right'});doc.text(money(x.amt),cols[3],y,{align:'right'});doc.text(p==null?'-':p+'%',cols[4],y,{align:'right'});doc.text(o.pay[k]==null?'-':money(o.pay[k]),cols[5],y,{align:'right'});y+=16});
  if(!PAYK.some(([k])=>o.r.c[k].n)){doc.setTextColor(...mute);doc.text('Nothing billed in this period.',M,y);y+=16}
  doc.setDrawColor(150,156,166);doc.line(M,y-6,W-M,y-6);y+=8;doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(...ink);doc.text('Total pay',M,y);doc.text(money(o.total),cols[5],y,{align:'right'});
  // detail
  y+=30;doc.setFontSize(11);doc.text('Detail',M,y);y+=16;
  const dcx=[M,M+48,M+112,M+296,W-M-56,W-M];
  const dh2=()=>{doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.setTextColor(...mute);[['Date',0],['Patient',1],['Treatment or form',2],['Type',3]].forEach(([t,i])=>doc.text(t,dcx[i],y));doc.text('Billed',dcx[4],y,{align:'right'});doc.text('Pay',dcx[5],y,{align:'right'});doc.setDrawColor(220,224,230);doc.line(M,y+4,W-M,y+4);y+=16};
  dh2();doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(...ink);
  const lines=PAYK.flatMap(([k,short])=>o.r.c[k].l.map(x=>({...x,k:short,p:pct(o.R[k])}))).sort((a,b)=>a.date.localeCompare(b.date));
  lines.forEach(x=>{if(y>735){doc.addPage();y=60;dh2();doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(...ink)}
    doc.text(fmtD(x.date,{month:'short',day:'numeric'}),dcx[0],y);doc.text(clean(shortName(PT(x.pid))),dcx[1],y);doc.text(doc.splitTextToSize(clean(x.what),178)[0],dcx[2],y);doc.text(doc.splitTextToSize(clean(x.k),104)[0],dcx[3],y);
    doc.text(money(x.amt),dcx[4],y,{align:'right'});doc.text(x.p==null?'-':money(x.amt*x.p/100),dcx[5],y,{align:'right'});y+=14});
  if(o.r.unbilled.length){y+=8;doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(doc.splitTextToSize(clean(`${o.r.unbilled.length} visit${o.r.unbilled.length>1?'s':''} checked in but not billed yet will be included in the period they are billed.`),W-2*M),M,y)}
  if(o.r.wait.length){y+=14;doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(doc.splitTextToSize(clean(`${o.r.wait.length} WSIB visit${o.r.wait.length>1?'s or forms':' or form'} (${money(o.r.wait.reduce((t,w)=>t+w.amt,0))} billed) will be included in the pay period when WSIB pays.`),W-2*M),M,y)}
  doc.setFontSize(8);doc.setTextColor(...mute);doc.text(clean(`Prepared ${fd(TODAY)}. Questions? Contact ${c.email||'the clinic'}.`),M,770);
  const fn=`Pay statement - ${o.s.name} - ${P.from} to ${P.to}.pdf`.replace(/[^\w .()-]+/g,'');
  if(mode==='b64')return{fn,b64:doc.output('datauristring').split(',')[1]};doc.save(fn);return true}
const payRow=id=>payRun(UI.payP).find(o=>o.s.id===id);
ACT.payStmt=async el=>{if(!can('pay'))return;const o=payRow(el.dataset.s);if(o){await payPDF(o,UI.payP);audit('Downloaded pay statement for '+o.s.name)}};
async function payEmailOne(o){const P=UI.payP;if(!o.s.email)return o.s.name+' has no email address in Setup';if(o.missing.length)return o.s.name+' has no % set for '+o.missing.join(', ');
  const f=await payPDF(o,P,'b64');if(!f)return'Could not make the PDF';const fd=d=>fmtD(d,{month:'short',day:'numeric'});
  D.outbox.unshift({id:uid(),at:nowStamp(),ch:'Email',to:'',toStaff:o.s.id,kind:'Pay statement',subject:`Your pay statement: ${fd(P.from)} to ${fd(P.to)}`,
    body:`Hi ${o.s.name.split(' ')[0]},\n\nYour pay statement for ${fd(P.from)} to ${fd(P.to)} is attached.\n\nIf anything looks wrong, reply to this email.\n\nThank you,\n${D.clinic.name}`,status:'queued',att:{name:f.fn,b64:f.b64}});
  let R=(D.payrates||(D.payrates=[])).find(r=>r.id===o.s.id);if(!R){R=Object.assign({},PR(o.s.id));D.payrates.push(R)}(R.sent||(R.sent={}))[P.from]=TODAY;
  audit('Emailed pay statement to '+o.s.name+' ('+P.from+' to '+P.to+')');return''}
ACT.payEmail=async el=>{if(!can('pay'))return;const o=payRow(el.dataset.s);if(!o)return;
  if(!el.dataset.ok)return askYes('Email pay statement?',`Send ${o.s.name} their pay statement (${money(o.total)}) for this period, as a PDF attachment${o.s.email?' to '+o.s.email:''}?`,'Send',()=>ACT.payEmail({dataset:{s:o.s.id,ok:1}}));
  const err=await payEmailOne(o);if(err)return toast(err,5000);save();render();toast(mailOn()?'Pay statement emailed to '+o.s.name:'Added to the email list. It sends once email is switched on.',4500)};
ACT.payEmailAll=async el=>{if(!can('pay'))return;const P=UI.payP,all=payRun(P).filter(o=>o.total>0||PAYK.some(([k])=>o.r.c[k].n)),done=all.filter(o=>(o.R.sent||{})[P.from]),L=all.filter(o=>!(o.R.sent||{})[P.from]);
  if(!all.length)return toast('Nothing to send for this period');if(!L.length)return toast('All statements for this period were already emailed. Use Email again on a therapist to resend.',5000);
  if(!el.dataset.ok)return askYes('Email all pay statements?',`Send ${L.length} pay statement${L.length>1?'s':''} for this period: ${L.map(o=>o.s.name+' '+money(o.total)).join(', ')}.${done.length?' Already emailed, not sent again: '+done.map(o=>o.s.name).join(', ')+'.':''}`,'Send all',()=>ACT.payEmailAll({dataset:{ok:1}}));
  const errs=[];let n=0;for(const o of L){const e=await payEmailOne(o);if(e)errs.push(e);else n++}save();render();
  toast((n?`${n} pay statement${n>1?'s':''} emailed.`:'')+(errs.length?' Not sent: '+errs.join('; '):''),7000)};
ACT.wsibPaid=el=>{const r=(D.reports||[]).find(x=>x.id===el.dataset.r);if(!r||!can('pay'))return;askYes('Mark as paid by WSIB?','This '+RTYPES[r.type].name+' will count in the pay period for today.','Mark paid',()=>{r.wsibPaid=TODAY;audit('WSIB payment received for '+RTYPES[r.type].name,r.pid);save();render();toast('Marked paid by WSIB')})};
