/* money: checkout, invoices, insurance claims, packages, products, gift cards, reports */
UI.btab='owing';UI.rrange='month';UI.payDay=TODAY;
var METHODS=['Card','Debit','Cash','E-transfer','Card on file','Gift card','WSIB','Insurer cheque'];
/* gift cards: long random codes, checked against the balance (including anything already used in this checkout), refunds go back on the card */
const GC_ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newGiftCode(){let c;do{const r=crypto.getRandomValues(new Uint8Array(8));c='GIFT-'+[...r].map((x,i)=>(i===4?'-':'')+GC_ABC[x%GC_ABC.length]).join('')}while(D.gift.some(g=>g.code===c));return c}
const gcKey=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^GIFT/,'');
const findGift=c=>{const k=gcKey(c);return k.length>=4?D.gift.find(g=>gcKey(g.code)===k):null};
function giftCheck(code,amt,already){const g=findGift(code);if(!g)return{err:'Gift card not found. Check the code.'};const left=+(g.bal-(already||0)).toFixed(2);
  if(left<=0)return{err:'This gift card has no balance left.'};if(amt>left+0.004)return{err:'This gift card only has '+money(left)+' left.'};return{g}}

/* ---------- checkout ---------- */
function polLeft(po){return Math.max(0,po.max-D.invoices.filter(i=>i.claim&&i.claim.po===po.id&&i.claim.status!=='rejected'&&i.date.slice(0,4)===TODAY.slice(0,4)).reduce((s,i)=>s+i.claim.amt,0))}
ACT.checkout=el=>checkoutDrawer(el.dataset.a);
// a payment saved without a date (old or imported data) takes its invoice's date, so totals and reports don't break
// repair older or partial invoice records so every page can read them
function fixPays(){(D.outbox||[]).forEach(o=>{if(o.status==='hold'&&!(window.HOLDING&&HOLDING.has(o.id)))o.status='queued'});D.invoices.forEach(i=>{
  if(!Array.isArray(i.items))i.items=Array.isArray(i.lines)?i.lines.map(l=>({kind:'service',desc:l.desc||l.d||'',qty:+(l.qty??l.q??1)||1,price:+(l.price??l.p??0)||0})):[];
  if(i.total==null)i.total=i.items.reduce((s,x)=>s+(+x.qty||1)*(+x.price||0),0);if(i.disc==null)i.disc=0;
  (i.pays||(i.pays=[])).forEach(p=>{if(!p.date)p.date=p.d||i.date||TODAY;if(p.amt==null&&p.a!=null)p.amt=+p.a;if(!p.m&&p.method)p.m=p.method})})}
// Package credits can be per treatment (e.g. 1 initial + 4 follow-ups): package.per = {serviceId: visits}; a sold package keeps lefts = {serviceId: left}.
const pkCovers=k=>k.per?Object.keys(k.per).filter(s=>+k.per[s]>0):(k.svc||[]);
function ppkLeftFor(x,sid){const k=PKG(x.kid)||{};if(x.lefts)return +x.lefts[sid]||0;return (k.svc||[]).includes(sid)?x.left:0}
function ppkUse(x,sid){if(x.lefts&&x.lefts[sid]>0)x.lefts[sid]--;x.left--}
function ppkLabel(x){if(!x.lefts)return x.left+' left';const e=Object.entries(x.lefts).filter(([,n])=>n>0);const l=e.map(([s,n])=>{const w=shortSvc(s);return n+' '+(n>1&&!/s$/.test(w)?w+'s':w)});return l.length?(l.length>1?l.slice(0,-1).join(', ')+' and '+l.at(-1):l[0])+' left':'none left'}
function shortSvc(sid){const v=SV(sid)||{};return String(v.name||'visit').replace(/^(physiotherapy|physio)\s+/i,'').toLowerCase()}
function ppkNew(pk,pid){const x={id:uid(),kid:pk.id,pid,left:pk.count,bought:TODAY,exp:addDays(TODAY,pk.days)};if(pk.per){x.lefts={};pkCovers(pk).forEach(s=>x.lefts[s]=+pk.per[s]);x.left=Object.values(x.lefts).reduce((a,b)=>a+b,0)}return x}
// a sold package: credits left per treatment and every visit that used one
function ppkHist(x){const out=[];D.invoices.forEach(i=>(i.items||[]).forEach(it=>{if(it.pkg===x.id){const a=AP(i.aid);out.push({date:i.date,sid:it.ref||(a&&a.sid),stid:a?a.stid:'',inv:i})}}));return out.sort((a,b)=>a.date.localeCompare(b.date))}
function ppkDrawer(id){const x=D.ppk.find(z=>z.id===id);if(!x)return;const k=PKG(x.kid)||{},p=PT(x.pid),h=ppkHist(x),ed=UI.ppkEdit===id;UI.drawer=['ppk',id];
  const rows=x.lefts?Object.entries(x.lefts).map(([sid,n])=>({sid,name:(SV(sid)||{}).name||'Visit',left:+n||0,of:+((k.per||{})[sid])||0})):[{sid:'',name:'Visits',left:+x.left||0,of:+k.count||0}];
  const exp=x.exp<TODAY;
  drawer(esc(k.name||'Package')+' · '+esc(pname(p)),`
   <p class="sub">Bought ${fmtD(x.bought)}${x.inv?' on '+esc(x.inv):''} · ${exp?'<span class="tag t-bad">Expired '+fmtD(x.exp)+'</span>':'Expires '+fmtD(x.exp)}</p>
   <h3>What's left</h3><table><thead><tr><th>Treatment</th><th class="n">Included</th><th class="n">Used</th><th class="n">Left</th></tr></thead><tbody>
   ${rows.map(r=>{const used=h.filter(u=>!r.sid||u.sid===r.sid).length;return`<tr><td>${esc(r.name)}</td><td class="n">${r.of||'—'}</td><td class="n">${used}</td><td class="n">${ed?`<input type="number" min="0" style="width:70px" class="ppkN" data-s="${r.sid}" value="${r.left}">`:`<b>${r.left}</b>`}</td></tr>`}).join('')}</tbody></table>
   ${ed?`<div class="row"><div><label for="ppkExp">Expires</label><input type="date" id="ppkExp" value="${x.exp}"></div><div><label for="ppkWhy">Reason for the change</label><input id="ppkWhy" placeholder="e.g. visit taken before the package was sold"></div></div>`:''}
   <h3>Visits used (${h.length})</h3>${h.length?`<table><thead><tr><th>Date</th><th>Treatment</th><th>Therapist</th><th>Invoice</th></tr></thead><tbody>${h.map(u=>`<tr><td>${fmtD(u.date)}</td><td>${esc((SV(u.sid)||{}).name||'Visit')}</td><td>${esc(u.stid?stName(u.stid):'')}</td><td><button class="link" data-act="invoice" data-i="${u.inv.id}">${esc(u.inv.num)}</button></td></tr>`).join('')}</tbody></table>`:'<p class="sub">No visits used yet.</p>'}
   ${(x.adj||[]).length?`<h3>Changes</h3>${x.adj.map(a=>`<p class="sub" style="margin:4px 0">${esc(a.at)} · ${esc(a.by)}: ${esc(a.what)}${a.why?' — '+esc(a.why):''}</p>`).join('')}`:''}
   <p class="sub" style="margin-top:14px">${esc(p?p.first:'The patient')} can see what's left and the visits used in their online account.</p>`,
   ed?`<button class="btn p" data-act="ppkSave" data-k="${id}">Save</button><button class="btn" data-act="ppkEdit" data-k="">Cancel</button>`
     :(can('billing')?`<button class="btn" data-act="ppkEdit" data-k="${id}">Correct credits or expiry</button>`:''))}
ACT.ppkOpen=el=>{UI.ppkEdit='';ppkDrawer(el.dataset.k)};
ACT.ppkEdit=el=>{const id=el.dataset.k||UI.drawer[1];UI.ppkEdit=el.dataset.k||'';ppkDrawer(id)};
ACT.ppkSave=el=>{const x=D.ppk.find(z=>z.id===el.dataset.k);if(!x)return;const why=$('#ppkWhy').value.trim();if(!why)return toast('Add a reason for the change');
  const ch=[];$$('.ppkN').forEach(i=>{const n=Math.max(0,parseInt(i.value)||0),s=i.dataset.s;if(s&&x.lefts){if(+x.lefts[s]!==n){ch.push(((SV(s)||{}).name||'Visit')+' '+x.lefts[s]+' → '+n);x.lefts[s]=n}}else if(!s&&+x.left!==n){ch.push('Visits '+x.left+' → '+n);x.left=n}});
  if(x.lefts)x.left=Object.values(x.lefts).reduce((a,b)=>a+(+b||0),0);
  const e=$('#ppkExp').value;if(e&&e!==x.exp){ch.push('Expiry '+fmtD(x.exp)+' → '+fmtD(e));x.exp=e}
  if(!ch.length){UI.ppkEdit='';return ppkDrawer(x.id)}
  (x.adj=x.adj||[]).push({at:TODAY,by:me().name,what:ch.join(', '),why});audit('Package corrected for '+pname(PT(x.pid))+': '+ch.join(', '),x.pid);UI.ppkEdit='';save();render();ppkDrawer(x.id);toast('Package updated')};
ACT.sale=el=>{UI.co={aid:'',pid:el.dataset.p||'',items:[],disc:0,po:'',pays:[],note:''};drawCheckout()};
function checkoutDrawer(aid){
  const a=AP(aid),v=SV(a.sid),p=PT(a.pid);
  const pp=D.ppk.find(x=>x.pid===a.pid&&x.exp>=TODAY&&ppkLeftFor(x,v.id)>0);
  const po=D.policies.find(x=>x.pid===a.pid&&x.direct);
  UI.co={aid,pid:a.pid,items:[{kind:'service',ref:v.id,desc:v.name+' · '+stName(a.stid),qty:1,price:pp?0:v.price,pkg:pp?pp.id:'',base:v.price}],disc:0,po:po&&!pp?po.id:'',pays:[],note:''};
  drawCheckout();
}
function coCalc(){
  const C=UI.co,sub=C.items.reduce((s,x)=>s+x.qty*x.price,0),disc=+(sub*C.disc/100).toFixed(2),total=+(sub-disc).toFixed(2);
  let ins=0;
  if(C.po){const po=POL(C.po);const svc=C.items.filter(x=>x.kind==='service').reduce((s,x)=>s+x.qty*x.price,0)*(1-C.disc/100);
    const used=D.invoices.filter(i=>i.claim&&i.claim.po===po.id&&i.claim.status!=='rejected'&&i.date.slice(0,4)===TODAY.slice(0,4)).reduce((s,i)=>s+i.claim.amt,0);
    ins=+Math.max(0,Math.min(svc*po.coverage/100,po.max-used)).toFixed(2);
    if(C.appr!=null&&C.appr!=='')ins=+Math.max(0,Math.min(+C.appr||0,total)).toFixed(2)}
  const paid=C.pays.reduce((s,x)=>s+x.amt,0),pt=+(total-ins).toFixed(2);
  return{sub,disc,total,ins,pt,paid,left:+(pt-paid).toFixed(2),approved:!!(C.po&&C.appr!=null&&C.appr!=='')};
}
function drawCheckout(){
  const C=UI.co,p=PT(C.pid),a=AP(C.aid),k=coCalc();
  const pols=C.pid?D.policies.filter(x=>x.pid===C.pid):[];
  const pkAvail=C.pid?D.ppk.filter(x=>x.pid===C.pid&&x.left>0&&x.exp>=TODAY):[];
  const svcItem=C.items.find(x=>x.kind==='service');
  const usable=svcItem?pkAvail.filter(x=>ppkLeftFor(x,svcItem.ref)>0):[];
  drawer(a?'Check out · '+esc(pname(p)):'New sale',`
   ${a?`<p class="sub">${fmtD(a.date)} ${fmtT(a.start)} · ${esc(stName(a.stid))}</p>`:`<label for="coPt">Patient</label><select id="coPt" data-act="coPt"><option value="">Walk-in / no patient</option>${ptOptions(C.pid)}</select>`}
   <table style="margin-top:10px"><thead><tr><th>Item</th><th style="width:70px">Qty</th><th style="width:110px" class="n">Price</th><th style="width:40px"></th></tr></thead><tbody>
   ${C.items.map((x,i)=>`<tr><td>${esc(x.desc)}${x.pkg?`<br><span class="tag t-ok">Paid with package credit</span>`:''}</td><td><input type="number" min="1" value="${x.qty}" data-act="coQty" data-i="${i}" ${x.kind!=='product'?'disabled':''}></td><td><input type="number" min="0" step="0.01" value="${x.price}" data-act="coPrice" data-i="${i}" style="text-align:right" ${x.pkg?'disabled':''}></td><td><button class="btn s" data-act="coDel" data-i="${i}" aria-label="Remove">✕</button></td></tr>`).join('')||'<tr><td colspan="4" class="sub">Add something below.</td></tr>'}</tbody></table>
   ${usable.length&&svcItem?`<label class="chk" style="margin-top:10px"><input type="checkbox" data-act="coPkg" ${svcItem.pkg?'checked':''}> Use package credit: ${esc(PKG(usable[0].kid).name)} (${ppkLabel(usable[0])})</label>`:''}
   <div class="row" style="margin-top:8px">
    <div><label for="coProd">Add product</label><select id="coProd" data-act="coAddProd"><option value="">Choose…</option>${D.products.map(x=>`<option value="${x.id}" ${x.stock<1?'disabled':''}>${esc(x.name)} · ${money(x.price)} · ${x.stock} in stock</option>`).join('')}</select></div>
    <div><label for="coPk">Sell package / membership</label><select id="coPk" data-act="coAddPkg"><option value="">Choose…</option>${D.packages.map(x=>`<option value="${x.id}">${esc(x.name)} · ${money(x.price)}</option>`).join('')}</select></div>
    <div><label for="coGc">Sell gift card ($)</label><div class="bar" style="margin:0;flex-wrap:nowrap"><input type="number" id="coGc" min="5" placeholder="Amount"><button class="btn s" data-act="coAddGift">Add</button></div></div></div>
   <div class="row"><div><label for="coDisc">Discount %</label><input type="number" id="coDisc" min="0" max="100" value="${C.disc}" data-act="coDisc"></div>
    <div><label for="coPo">Direct bill insurance</label><select id="coPo" data-act="coPo"><option value="">No insurance</option>${pols.map(x=>`<option value="${x.id}" ${x.id===C.po?'selected':''} ${x.direct?'':'disabled'}>${esc(x.insurer)} · ${x.coverage}% · ${money(polLeft(x))} left this year${x.direct?'':' (patient submits)'}</option>`).join('')}</select>${C.pid?`<div class="bar" style="margin:6px 0 0;gap:8px"><button class="btn s" data-act="coInsAdd">+ Add insurance</button>${C.po?`<button class="btn s" data-act="coInsEdit">Edit ${esc(POL(C.po).insurer)}</button>`:''}${pols.length&&!pols.some(x=>x.direct)?'<span class="sub">Not direct billed: the patient claims with their receipt.</span>':''}</div>`:''}</div></div>
   ${C.po?telusBox(C,k):''}
   <div class="card" style="margin-top:16px;background:var(--soft);border:0">
    <table><tr><td>Subtotal</td><td class="n">${money(k.sub)}</td></tr>${k.disc?`<tr><td>Discount</td><td class="n">-${money(k.disc)}</td></tr>`:''}<tr><td><b>Total</b></td><td class="n"><b>${money(k.total)}</b></td></tr>
    ${C.po&&k.ins===0&&!k.approved?`<tr><td colspan="2"><span class="tag t-warn">${esc(POL(C.po).insurer)} annual maximum reached, patient pays in full</span></td></tr>`:''}
    ${C.po?`<tr><td>${esc(POL(C.po).insurer)} ${k.approved?'approved':'<span class="sub">estimate, not approved yet</span>'}</td><td class="n">-${money(k.ins)}</td></tr>`:''}<tr><td><b>Patient pays</b></td><td class="n"><b>${money(k.pt)}</b></td></tr>
    ${C.pays.map((x,i)=>`<tr><td>Paid · ${esc(x.m)}${x.code?' '+esc(x.code):''} <button class="link" data-act="coUnpay" data-i="${i}">remove</button></td><td class="n">-${money(x.amt)}</td></tr>`).join('')}
    <tr><td><b>${k.left>0?'Still to pay':'Change / credit'}</b></td><td class="n" style="font-size:20px;font-weight:800;color:${k.left>0?'var(--coral)':'var(--ok)'}">${money(Math.abs(k.left))}</td></tr></table></div>
   ${k.left>0?`<h3>Take payment</h3><div class="row"><div><select id="coM" data-act="coMethod">${METHODS.filter(m=>m!=='Card on file'||(p&&p.card)).map(m=>`<option ${m===UI.coM?'selected':''}>${m}${m==='Card on file'?' ('+esc(p.card)+')':''}</option>`).join('')}</select></div>
    ${UI.coM==='Gift card'?`<div><input id="coCode" placeholder="Gift card code"></div>`:''}<div><input type="number" id="coAmt" step="0.01" value="${k.left}"></div><div><button class="btn p" data-act="coPay" style="width:100%">Add payment</button></div></div>`:''}
   <label for="coNote">Invoice note</label><input id="coNote" value="${esc(C.note)}" data-act="coNote" placeholder="Optional, shows on receipt">`,
   `<button class="btn ${k.left<=0?'ok':'p'} big" data-act="coDone">${k.left<=0?'Complete checkout':'Finish, leave '+money(k.left)+' owing'}</button>`);
}
ACT.coPt=el=>{UI.co.pid=el.value;drawCheckout()};
ACT.coQty=el=>{UI.co.items[+el.dataset.i].qty=Math.max(1,+el.value||1);drawCheckout()};
ACT.coPrice=el=>{UI.co.items[+el.dataset.i].price=Math.max(0,+el.value||0);drawCheckout()};
ACT.coDel=el=>{UI.co.items.splice(+el.dataset.i,1);drawCheckout()};
ACT.coPkg=el=>{const C=UI.co,it=C.items.find(x=>x.kind==='service');const pp=D.ppk.find(x=>x.pid===C.pid&&x.exp>=TODAY&&ppkLeftFor(x,it.ref)>0);
  if(el.checked&&pp){it.pkg=pp.id;it.price=0;C.po=''}else{it.pkg='';it.price=it.base}drawCheckout()};
ACT.coAddProd=el=>{const x=D.products.find(p=>p.id===el.value);if(x){const ex=UI.co.items.find(i=>i.ref===x.id);if(ex)ex.qty++;else UI.co.items.push({kind:'product',ref:x.id,desc:x.name,qty:1,price:x.price})}drawCheckout()};
ACT.coAddPkg=el=>{const x=PKG(el.value);if(x)UI.co.items.push({kind:'package',ref:x.id,desc:x.name+(x.type==='membership'?' (first month)':''),qty:1,price:x.price});drawCheckout()};
ACT.coAddGift=()=>{const v=+$('#coGc').value;if(!(v>0))return toast('Enter an amount');UI.co.items.push({kind:'gift',desc:'Gift card',qty:1,price:v});drawCheckout()};
ACT.coDisc=el=>{UI.co.disc=Math.min(100,Math.max(0,+el.value||0));drawCheckout()};
// add or edit the patient's insurance from checkout, then come straight back to checkout
ACT.coInsAdd=()=>{UI.poBack='co';ACT.editPolicy({dataset:{p:UI.co.pid,o:''}})};
ACT.coInsEdit=()=>{UI.poBack='co';ACT.editPolicy({dataset:{p:UI.co.pid,o:UI.co.po}})};
ACT.poBackCo=()=>{UI.poBack=null;drawCheckout()};
ACT.coPo=el=>{UI.co.po=el.value;UI.co.appr=null;UI.co.ref='';drawCheckout()};
// direct billing, done by hand on TELUS eClaims for now: copy the details, submit there, type back what they approved
function claimDetails(pid,po,a,items,total){const p=PT(pid)||{},s=a?ST(a.stid):null;
  return[`Patient: ${pname(p)}${p.dob?' (DOB '+p.dob+')':''}`,`Insurer: ${po.insurer}${po.member?' · member '+po.member:''}${po.plan?' · plan '+po.plan:''}${po.holder&&po.holder!=='Self'?' · holder: '+po.holder:''}`,
    `Date of service: ${a?a.date:TODAY}`,`Service: ${items.map(x=>x.desc).join(', ')}`,s?`Practitioner: ${s.name}${s.reg?' · registration '+s.reg:''}`:'',`Amount: ${money(total)}`].filter(Boolean).join('\n')}
function telusBox(C,k){const po=POL(C.po);return`<div class="note" style="margin-top:12px"><b style="color:var(--ink)">Direct billing ${esc(po.insurer)}</b>
   <ol style="margin:6px 0 8px 18px;padding:0"><li>Submit this visit on TELUS eClaims.</li><li>Type what ${esc(po.insurer)} approved and the TELUS claim number below.</li><li>Take the rest from the patient.</li></ol>
   <button class="btn s" data-act="coCopyClaim">Copy visit details for TELUS</button>
   <div class="row" style="margin-top:8px"><div><label for="coAppr" style="margin-top:0">Approved by ${esc(po.insurer)} ($)</label><input type="number" id="coAppr" min="0" step="0.01" data-act="coAppr" value="${C.appr!=null?esc(C.appr):''}" placeholder="Estimate ${money(k.ins)}"></div>
    <div><label for="coRef" style="margin-top:0">TELUS claim number</label><input id="coRef" data-act="coRef" value="${esc(C.ref||'')}" maxlength="40" placeholder="From the TELUS response"></div></div>
   <p class="hint" style="margin:6px 0 0">${C.ref?'Saved as submitted. Mark it paid when the deposit arrives.':'No claim number yet? It\u2019s saved under Billing \u203a Insurance claims \u203a To submit, so you can send it later.'}</p></div>`}
ACT.coAppr=el=>{UI.co.appr=el.value===''?null:el.value;drawCheckout();const x=$('#coAppr');if(x){x.focus();try{x.setSelectionRange(99,99)}catch(e){}}};
ACT.coRef=el=>{UI.co.ref=el.value.trim();drawCheckout()};
ACT.coCopyClaim=()=>{const C=UI.co,k=coCalc(),po=POL(C.po);copyText(claimDetails(C.pid,po,AP(C.aid),C.items,k.total))};
ACT.coMethod=el=>{UI.coM=el.value.replace(/ \(.*$/,'');drawCheckout()};
ACT.coNote=el=>{UI.co.note=el.value};
ACT.coPay=()=>{const m=($('#coM').value||'Card').replace(/ \(.*$/,''),amt=+(+$('#coAmt').value).toFixed(2);if(!(amt>0))return toast('Enter an amount');
  let code='';if(m==='Gift card'){const g0=findGift($('#coCode').value);const used=g0?UI.co.pays.filter(x=>x.code===g0.code).reduce((t,x)=>t+x.amt,0):0;const r=giftCheck($('#coCode').value,amt,used);if(r.err)return toast(r.err);code=r.g.code}
  UI.co.pays.push({m,amt,code,date:TODAY});drawCheckout()};
ACT.coUnpay=el=>{UI.co.pays.splice(+el.dataset.i,1);drawCheckout()};
ACT.coDone=async el=>{if(el)el.disabled=true;
  const C=UI.co,k=coCalc(),a=AP(C.aid);
  if(!C.items.length)return toast('Nothing to check out');
  const po=C.po?POL(C.po):null;
  const inv={id:uid(),num:await nextInvNum(),pid:C.pid,aid:C.aid,date:a?a.date:TODAY,items:C.items.map(x=>({...x})),disc:C.disc,total:k.total,
    claim:po&&k.ins>0?{po:po.id,amt:k.ins,est:!k.approved,status:C.ref?'submitted':'tosubmit',ref:C.ref||'',at:TODAY}:null,pays:C.pays.map(x=>({m:x.m,amt:x.amt,date:TODAY,code:x.code})),note:C.note};
  if(k.left<0){inv.pays[inv.pays.length-1].amt=+(inv.pays[inv.pays.length-1].amt+k.left).toFixed(2)}
  const made=[];
  inv.items.forEach(x=>{
    if(x.kind==='product'){const pr=D.products.find(p=>p.id===x.ref);if(pr)pr.stock=Math.max(0,pr.stock-x.qty)}
    if(x.pkg){const pp=D.ppk.find(p=>p.id===x.pkg);if(pp)ppkUse(pp,x.ref)}
    if(x.kind==='package'&&C.pid){const pk=PKG(x.ref);D.ppk.push({...ppkNew(pk,C.pid),inv:inv.num})}
    if(x.kind==='gift'){const code=newGiftCode();D.gift.push({code,orig:x.price,bal:x.price,to:C.pid?pname(PT(C.pid)):'',pid:C.pid||'',issued:TODAY,inv:inv.num,log:[{d:TODAY,amt:x.price,what:'Issued '+inv.num}]});x.desc='Gift card '+code;made.push(code)}});
  inv.pays.forEach(x=>{if(x.code){const g=D.gift.find(z=>z.code===x.code);if(g){g.bal=+Math.max(0,g.bal-x.amt).toFixed(2);(g.log=g.log||[]).push({d:TODAY,amt:-x.amt,what:'Used on '+inv.num})}}});
  D.invoices.push(inv);if(a){a.inv=inv.id;if(a.status==='booked')a.status='arrived'}
  if(C.pid){send('Receipt','Email',C.pid,'Receipt '+inv.num+' for '+money(k.total)+' from '+D.clinic.name,inv.aid||'');receiptAttach(D.outbox[0],inv);
    if(a&&D.notif.review.on&&!D.outbox.some(o=>o.to===C.pid&&o.kind==='Review request'))send('Review request','Email',C.pid,fillTpl(D.notif.tpl.review,a,{link:D.notif.review.link}))}
  audit('Checked out '+inv.num,C.pid);save();render();
  if(a)openAppt(a.id);else invoiceDrawer(inv.id);
  toast(made.length?'Done. Gift card '+made.join(', ')+' created':'Checkout complete'+(invDue(inv)>0?', '+money(invDue(inv))+' owing':''));
};

/* ---------- invoices ---------- */
ACT.invoice=el=>invoiceDrawer(el.dataset.i);
function invoiceDrawer(id){
  const i=INV(id),p=PT(i.pid),a=AP(i.aid),due=invDue(i);
  drawer(esc(i.num),`<p class="sub">${p?esc(pname(p))+' · ':''}${fmtDL(i.date)}${a?' · '+esc(stName(a.stid)):''}</p> ${stateTag(invState(i))}
   <table style="margin-top:12px"><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr></thead><tbody>${i.items.map(x=>`<tr><td>${esc(x.desc)}${x.pkg?' <span class="tag t-ok">Package credit</span>':''}</td><td class="n">${x.qty}</td><td class="n">${money(x.qty*x.price)}</td></tr>`).join('')}
   ${i.disc?`<tr><td colspan="2">Discount ${i.disc}%</td><td class="n">-${money(i.items.reduce((s,x)=>s+x.qty*x.price,0)*i.disc/100)}</td></tr>`:''}
   <tr><td colspan="2"><b>Total</b></td><td class="n"><b>${money(i.total)}</b></td></tr>
   ${i.claim?`<tr><td colspan="2">${esc((POL(i.claim.po)||{insurer:'Insurer'}).insurer)} ${telusRef(i.claim)?'· TELUS '+esc(telusRef(i.claim)):''} ${claimTag(i.claim)}${i.claim.est&&i.claim.status!=='paid'?' <span class="hint">(estimate)</span>':''}</td><td class="n">${i.claim.status==='rejected'?'<s>'+money(i.claim.amt)+'</s>':'-'+money(i.claim.amt)}</td></tr>`:''}
   ${i.pays.map(x=>`<tr><td colspan="2">${x.amt<0?'Refund':'Payment'} · ${esc(x.m)} · ${fmtD(x.date)}</td><td class="n">${x.amt<0?'+'+money(-x.amt):'-'+money(x.amt)}</td></tr>`).join('')}
   <tr><td colspan="2"><b>Patient owes</b></td><td class="n" style="font-weight:800;color:${due>0?'var(--coral)':'var(--ok)'}">${money(Math.max(0,due))}</td></tr></tbody></table>
   ${i.note?`<p class="hint">Note: ${esc(i.note)}</p>`:''}
   ${due>0?`<h3>Take payment</h3><div class="row"><select id="ipM" data-act="ipM">${METHODS.filter(m=>m!=='Card on file'||(p&&p.card)).map(m=>`<option>${m}</option>`).join('')}</select><input id="ipCode" placeholder="Gift card code" style="display:none"><input type="number" id="ipA" step="0.01" value="${due}"><button class="btn p" data-act="invPay" data-i="${i.id}">Record payment</button></div>`:''}
   ${i.claim?claimActions(i):''}`,
   `<button class="btn p" data-act="pdfDownload" data-i="${i.id}">Download PDF</button><button class="btn" data-act="pdfPrint" data-i="${i.id}">Print</button>${p?`<button class="btn" data-act="emailReceipt" data-i="${i.id}">Email to patient</button>`:''}<button class="btn" data-act="receipt" data-i="${i.id}">Receipt text</button>${invPaid(i)>0?`<button class="btn d" data-act="refund" data-i="${i.id}">Refund</button>`:''}${a?`<button class="btn" data-act="appt" data-a="${a.id}">Appointment</button>`:''}`);
}
ACT.ipM=el=>{const c=$('#ipCode');if(c){c.style.display=el.value==='Gift card'?'':'none';if(el.value==='Gift card')c.focus()}};
ACT.invPay=el=>{const i=INV(el.dataset.i),amt=+(+$('#ipA').value).toFixed(2),m=$('#ipM').value;if(!(amt>0))return toast('Enter an amount');
  let code='';if(m==='Gift card'){const r=giftCheck($('#ipCode').value,amt,0);if(r.err)return toast(r.err);code=r.g.code;r.g.bal=+(r.g.bal-amt).toFixed(2);(r.g.log=r.g.log||[]).push({d:TODAY,amt:-amt,what:'Used on '+i.num})}
  i.pays.push({m,amt,date:TODAY,...(code?{code}:{})});audit('Recorded payment on '+i.num,i.pid);save();render();invoiceDrawer(i.id);toast('Payment recorded')};
ACT.refund=el=>{const i=INV(el.dataset.i);drawer('Refund '+esc(i.num),`<label for="rfA">Amount</label><input type="number" id="rfA" step="0.01" value="${invPaid(i)}"><label for="rfM">Refund to</label><select id="rfM" data-act="rfM">${METHODS.filter(m=>m!=='Card on file').map(m=>`<option>${m}</option>`).join('')}</select><input id="rfCode" placeholder="Gift card code" value="${esc((i.pays.find(x=>x.code)||{}).code||'')}" style="display:none;margin-top:8px"><p class="hint" id="rfHint" style="display:none">The amount goes back on this gift card. Leave empty to issue a new gift card for it.</p>`,`<button class="btn p" data-act="doRefund" data-i="${i.id}">Record refund</button><button class="btn" data-act="invoice" data-i="${i.id}">Back</button>`)};
ACT.rfM=el=>{const on=el.value==='Gift card';$('#rfCode').style.display=on?'':'none';$('#rfHint').style.display=on?'':'none'};
ACT.doRefund=el=>{const i=INV(el.dataset.i),amt=Math.min(invPaid(i),+$('#rfA').value||0),m=$('#rfM').value;if(!(amt>0))return toast('Enter an amount');
  let code='';if(m==='Gift card'){const typed=($('#rfCode').value||'').trim();let g=typed?findGift(typed):null;if(typed&&!g)return toast('Gift card not found. Check the code.');
    if(!g){g={code:newGiftCode(),orig:amt,bal:0,to:i.pid?pname(PT(i.pid)):'',pid:i.pid||'',issued:TODAY,inv:i.num,log:[]};D.gift.push(g)}
    g.bal=+(g.bal+amt).toFixed(2);(g.log=g.log||[]).push({d:TODAY,amt,what:'Refund from '+i.num});code=g.code}
  i.pays.push({m,amt:-amt,date:TODAY,...(code?{code}:{})});if(code)toast('Refunded '+money(amt)+' to gift card '+code);audit('Refunded '+money(amt)+' on '+i.num,i.pid);save();render();invoiceDrawer(i.id);toast('Refund recorded')};
// claim steps: To submit (send on TELUS) -> Submitted (waiting for the deposit) -> Paid or Rejected
var telusRef=c=>c&&c.ref&&!/^CLM-\d+$/.test(c.ref)?c.ref:'';
var CLAIM_L={tosubmit:['To submit','t-warn'],submitted:['Submitted','t-blue'],paid:['Paid','t-ok'],rejected:['Rejected','t-bad']};
var claimTag=c=>{const l=CLAIM_L[c.status]||[cap(c.status),''];return`<span class="tag ${l[1]}">${l[0]}</span>`};
function claimActions(i){const c=i.claim,po=POL(c.po)||{insurer:'the insurer'};
  if(c.status==='tosubmit')return`<h3>Insurance claim: not sent yet</h3><p class="sub" style="margin-top:0">Submit it on TELUS eClaims, then type what ${esc(po.insurer)} approved and the claim number.</p>
    <button class="btn s" data-act="claimCopy" data-i="${i.id}">Copy visit details for TELUS</button>
    <div class="row" style="margin-top:8px"><div><label for="clA" style="margin-top:0">Approved ($)</label><input type="number" id="clA" min="0" step="0.01" value="${c.amt}"></div><div><label for="clR" style="margin-top:0">TELUS claim number</label><input id="clR" maxlength="40"></div></div>
    <div class="bar"><button class="btn p" data-act="claimSubmit" data-i="${i.id}">Mark submitted</button><button class="btn d" data-act="claimReject" data-i="${i.id}">Insurer declined</button></div>
    <p class="hint">If the approved amount is lower, the difference moves to what the patient owes.</p>`;
  if(c.status==='submitted')return`<h3>Insurance claim: waiting for payment</h3><p class="sub" style="margin-top:0">Submitted${c.subAt?' '+fmtD(c.subAt):''}${telusRef(c)?' · TELUS '+esc(telusRef(c)):''}. When ${esc(po.insurer)}'s deposit arrives, check the amount and mark it received.</p>
    <div class="row"><div><label for="clP" style="margin-top:0">Amount received ($)</label><input type="number" id="clP" min="0" step="0.01" value="${c.amt}"></div><div></div></div>
    <div class="bar"><button class="btn p" data-act="claimPaid" data-i="${i.id}">Payment received</button><button class="btn d" data-act="claimReject" data-i="${i.id}">Claim rejected</button></div>
    <p class="hint">If they paid less, the shortfall moves to what the patient owes. If rejected, the whole amount does.</p>`;
  if(c.status==='paid')return`<p class="hint">${esc(po.insurer)} paid ${money(c.amt)}${c.paidAt?' on '+fmtD(c.paidAt):''}.${c.billed&&c.billed>c.amt?' Billed '+money(c.billed)+'; the shortfall moved to the patient.':''}</p>`;
  return`<p class="hint">${esc(po.insurer)} rejected this claim${c.rejAt?' on '+fmtD(c.rejAt):''}. The amount moved to what the patient owes.</p><button class="btn s" data-act="claimReopen" data-i="${i.id}">Re-open claim</button>`}
ACT.claimCopy=el=>{const i=INV(el.dataset.i);copyText(claimDetails(i.pid,POL(i.claim.po)||{insurer:''},AP(i.aid),i.items,i.total))};
ACT.claimSubmit=el=>{const i=INV(el.dataset.i),c=i.claim,amt=+(+$('#clA').value).toFixed(2),ref=($('#clR').value||'').trim();
  if(!(amt>=0)||amt>i.total)return toast('Enter the approved amount');if(!ref)return toast('Enter the TELUS claim number');
  if(amt!==c.amt)c.billed=c.billed||c.amt;Object.assign(c,{amt,ref,status:'submitted',est:false,subAt:TODAY});audit('Claim submitted on TELUS for '+i.num+' ('+money(amt)+', '+ref+')',i.pid);save();render();invoiceDrawer(i.id);toast('Claim marked submitted')};
ACT.claimPaid=el=>{const i=INV(el.dataset.i),c=i.claim,got=+(+$('#clP').value).toFixed(2);if(!(got>=0))return toast('Enter the amount received');
  if(got<c.amt){c.billed=c.billed||c.amt}c.amt=Math.min(got,i.total);Object.assign(c,{status:'paid',paidAt:TODAY,at:TODAY});audit('Insurer payment received for '+i.num+' ('+money(got)+')',i.pid);save();render();invoiceDrawer(i.id);
  toast(invDue(i)>0?'Recorded. '+money(invDue(i))+' moved to the patient':'Payment recorded')};
ACT.claimReject=el=>{const i=INV(el.dataset.i);Object.assign(i.claim,{status:'rejected',rejAt:TODAY,at:TODAY});audit('Claim rejected for '+i.num,i.pid);save();render();invoiceDrawer(i.id);toast(money(invDue(i))+' moved to the patient')};
ACT.claimReopen=el=>{const i=INV(el.dataset.i);i.claim.status=telusRef(i.claim)?'submitted':'tosubmit';audit('Claim re-opened for '+i.num,i.pid);save();render();invoiceDrawer(i.id)};
ACT.claimSet=el=>{const i=INV(el.dataset.i);if(el.dataset.s==='rejected')return ACT.claimReject(el);i.claim.status=el.dataset.s;i.claim.at=TODAY;if(el.dataset.s==='paid')i.claim.paidAt=TODAY;audit('Claim '+el.dataset.s+' on '+i.num,i.pid);save();render();if(drawerOpen())invoiceDrawer(i.id)};
function receiptText(i){const p=PT(i.pid)||{},a=AP(i.aid),s=a?ST(a.stid):null;
  return`${D.clinic.name.toUpperCase()}\n${D.clinic.address}${D.clinic.phone?' · '+D.clinic.phone:''}\n\nRECEIPT ${i.num}\nDate of service: ${i.date}\nPatient: ${pname(p)}${p.dob?'  (DOB '+p.dob+')':''}\n${s?`Practitioner: ${s.name.replace(/^Sample:\s*/,'')}, ${s.title}\nCollege registration #: ${s.reg||'(add in Setup › Staff)'}\n`:''}\n${i.items.map(x=>`${x.desc}  x${x.qty}  ${money(x.qty*x.price)}`).join('\n')}\n${i.disc?'Discount '+i.disc+'%\n':''}Total: ${money(i.total)}\n${i.claim&&i.claim.status!=='rejected'?`Billed to ${POL(i.claim.po).insurer}: ${money(i.claim.amt)}\n`:''}${i.pays.map(x=>`${x.amt<0?'Refunded':'Paid'} ${x.date} by ${x.m}: ${money(Math.abs(x.amt))}`).join('\n')}\nBalance owing: ${money(Math.max(0,invDue(i)))}`}
// the checkout receipt email carries the PDF receipt: held back for the second it takes to make the PDF, then queued
var HOLDING=new Set();
function receiptAttach(o,inv){const p=PT(inv.pid);if(!o||!p||!p.email)return;o.status='hold';HOLDING.add(o.id);
  const paid=invDue(inv)<=0.004;o.subject=(paid?'Your receipt ':'Your invoice ')+inv.num+' from '+D.clinic.name;
  o.body=`Hi ${p.pref||p.first},\n\nThank you for your visit. Your ${paid?'receipt':'invoice'} ${inv.num} for ${money(inv.total)} is attached as a PDF${paid?' (keep it for your insurance claim)':'. Balance owing: '+money(invDue(inv))}.\n\n${D.clinic.name}`;
  invoicePDF(inv,'b64').then(b64=>{if(b64)o.att={name:pdfName(inv),b64}}).catch(()=>{}).finally(()=>{HOLDING.delete(o.id);if(o.status==='hold')o.status='queued';save()})}
ACT.receipt=el=>{const i=INV(el.dataset.i),t=receiptText(i);drawer('Receipt '+esc(i.num),`<pre>${esc(t)}</pre><p class="hint">Insurers need the practitioner's College registration number on every receipt.</p>`,`<button class="btn p" data-act="pdfDownload" data-i="${i.id}">Download PDF</button><button class="btn" data-act="copyReceipt" data-i="${i.id}">Copy text</button><button class="btn" data-act="invoice" data-i="${i.id}">Back</button>`)};
ACT.copyReceipt=el=>copyText(receiptText(INV(el.dataset.i)));
ACT.emailReceipt=async el=>{const i=INV(el.dataset.i),p=PT(i.pid);
  if(!p||!p.email)return toast('Add an email address to this patient first');
  if(mailOn()){const b64=await invoicePDF(i,'b64');if(!b64)return;const paid=invDue(i)<=0.004;
    D.outbox.unshift({id:uid(),at:nowStamp(),ch:'Email',to:p.id,kind:paid?'Receipt':'Invoice',...(i.aid?{aid:i.aid}:{}),subject:(paid?'Your receipt ':'Your invoice ')+i.num+' from '+D.clinic.name,
      body:`Hi ${p.pref||p.first},\n\nYour ${paid?'receipt':'invoice'} ${i.num} for your visit on ${fmtD(i.date,{month:'long',day:'numeric',year:'numeric'})} is attached.${paid?'':' Balance owing: '+money(invDue(i))+'.'}\n\nThank you,\n${D.clinic.name}`,
      status:'queued',att:{name:pdfName(i),b64}});
    audit('Emailed '+i.num+' to patient',i.pid);save();render();return toast((paid?'Receipt':'Invoice')+' will be emailed to '+p.email+' within a few minutes')}
  const ok=await invoicePDF(i,'download');if(!ok)return;
  const paid=invDue(i)<=0.004,subj=(paid?'Receipt ':'Invoice ')+i.num+' from '+D.clinic.name;
  const body=`Hi ${p.pref||p.first},\n\nPlease find your ${paid?'receipt':'invoice'} ${i.num} for your visit on ${fmtD(i.date,{month:'long',day:'numeric',year:'numeric'})} attached.${paid?'':' Balance owing: '+money(invDue(i))+'.'}\n\nThank you,\n${D.clinic.name}${D.clinic.phone?'\n'+D.clinic.phone:''}`;
  audit('Emailed '+i.num+' to patient',i.pid);
  location.href='mailto:'+encodeURIComponent(p.email)+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body);
  drawer('Attach the PDF',`<p>Your email app should now be open with a message to <b>${esc(p.email)}</b>.</p><p>The PDF <b>${esc(pdfName(i))}</b> was just saved to your Downloads folder. Drag it into the email (or click the paperclip) before sending.</p><p class="hint">Once an email service is connected, receipts will send automatically with the PDF attached.</p>`,`<button class="btn p" data-act="invoice" data-i="${i.id}">Done</button>`)};

/* ---------- PDF invoices and receipts ---------- */
function loadScript(src){return new Promise((res,rej)=>{if(document.querySelector(`script[src="${src}"]`))return res();const t=document.createElement('script');t.src=src;t.onload=res;t.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(t)})}
var LOGO_SRC='/Logo.png';
async function logoData(){if(UI.logo!==undefined)return UI.logo;try{const src=LOGO_SRC.startsWith('data:')?LOGO_SRC:await (async()=>{const b=await (await fetch(LOGO_SRC)).blob();return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})})();const im=new Image();im.src=src;await im.decode();UI.logoR=im.width/im.height;
  /* shrink and flatten to a small JPEG so PDFs stay light for emailing */
  const W=Math.min(360,im.width),H=Math.round(W/UI.logoR),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(im,0,0,W,H);UI.logo=c.toDataURL('image/jpeg',0.9)}catch(e){UI.logo=null}return UI.logo}
var pdfName=i=>(invDue(i)<=0.004?'Receipt':'Invoice')+'-'+i.num+'-'+(pname(PT(i.pid))||'patient').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-')+'.pdf';
ACT.pdfDownload=el=>invoicePDF(INV(el.dataset.i),'download');
ACT.pdfPrint=el=>invoicePDF(INV(el.dataset.i),'print');
async function invoicePDF(i,how,docIn){
  try{await loadScript('vendor/jspdf.umd.min.js?v=2.5.2')}catch(e){toast(e.message);return false}
  const{jsPDF}=window.jspdf,doc=docIn||new jsPDF({unit:'pt',format:'letter'}),W=612,M=50;
  const clean=t=>Array.isArray(t)?t.map(clean):String(t).replace(/[\u00b7\u2022]/g,'-').replace(/[\u2013\u2014]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\u203a/g,'>').normalize('NFC');
  if(!doc._clean){doc._clean=1;const _text=doc.text.bind(doc),_split=doc.splitTextToSize.bind(doc);doc.text=(t,...r)=>_text(clean(t),...r);doc.splitTextToSize=(t,...r)=>_split(clean(t),...r);}
  const p=PT(i.pid)||{},a=AP(i.aid),s=a?ST(a.stid):null,c=D.clinic,paid=invDue(i)<=0.004;
  const ink=[20,26,34],mute=[91,102,118],blue=[31,71,200];
  let y=M;
  const logo=await logoData();
  if(logo){const h=46,w=Math.min(140,h*(UI.logoR||1));doc.addImage(logo,'JPEG',M,y,w,h);}
  doc.setFont('helvetica','bold');doc.setFontSize(22);doc.setTextColor(...blue);doc.text(paid?'RECEIPT':'INVOICE',W-M,y+18,{align:'right'});
  doc.setFontSize(10);doc.setTextColor(...mute);doc.setFont('helvetica','normal');
  doc.text([i.num,'Issued '+fmtD(TODAY,{year:'numeric',month:'short',day:'numeric'})],W-M,y+34,{align:'right'});
  y+=64;
  doc.setTextColor(...ink);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(c.name||'Virtual Physio',M,y);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...mute);
  const cl=[c.address,c.phone,c.email,site()].filter(Boolean);doc.text(cl,M,y+14);
  y+=14+cl.length*12+18;
  const col2=W/2+10;
  doc.setFontSize(9);doc.setTextColor(...mute);doc.text('BILLED TO',M,y);doc.text('PROVIDER',col2,y);
  doc.setFontSize(10.5);doc.setTextColor(...ink);
  const bt=[pname(p),p.dob?'Date of birth: '+p.dob:'',p.address||'',p.email||''].filter(Boolean);
  const pr=s?[s.name+(s.title?', '+s.title:''),'College registration #: '+(s.reg||'not added yet'),'Date of service: '+fmtD(i.date,{year:'numeric',month:'long',day:'numeric'}),a?(a.mode==='virtual'?'Video visit':a.mode==='in-home'?'Home visit':'In clinic'):'']:['Date: '+fmtD(i.date,{year:'numeric',month:'long',day:'numeric'})];
  doc.text(bt,M,y+15);doc.text(pr.filter(Boolean),col2,y+15);
  y+=15+Math.max(bt.length,pr.length)*13+20;
  /* items */
  doc.setFillColor(244,246,250);doc.rect(M,y,W-2*M,22,'F');
  doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(...mute);
  doc.text('DESCRIPTION',M+8,y+15);doc.text('QTY',W-M-150,y+15,{align:'right'});doc.text('AMOUNT',W-M-8,y+15,{align:'right'});
  y+=22;doc.setFont('helvetica','normal');doc.setFontSize(10.5);doc.setTextColor(...ink);
  i.items.forEach(x=>{const d=doc.splitTextToSize(x.desc+(x.pkg?' (package credit)':''),W-2*M-200);doc.text(d,M+8,y+16);doc.text(String(x.qty),W-M-150,y+16,{align:'right'});doc.text(money(x.qty*x.price),W-M-8,y+16,{align:'right'});y+=8+d.length*13;doc.setDrawColor(227,231,238);doc.line(M,y,W-M,y)});
  y+=10;
  const row=(l,v,bold,color)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...(color||ink));doc.text(l,W-M-150,y+12,{align:'right'});doc.text(v,W-M-8,y+12,{align:'right'});y+=18};
  const sub=i.items.reduce((t,x)=>t+x.qty*x.price,0);
  if(i.disc){row('Subtotal',money(sub));row('Discount '+i.disc+'%','-'+money(sub*i.disc/100))}
  row('Total',money(i.total),true);
  if(i.claim&&i.claim.status!=='rejected')row('Billed to '+(POL(i.claim.po)||{insurer:'insurer'}).insurer,'-'+money(i.claim.amt));
  i.pays.forEach(x=>row((x.amt<0?'Refunded ':'Paid ')+fmtD(x.date,{month:'short',day:'numeric'})+' · '+x.m,(x.amt<0?'+':'-')+money(Math.abs(x.amt))));
  y+=4;doc.setDrawColor(...ink);doc.line(W-M-260,y,W-M,y);y+=6;
  row('Balance owing',money(Math.max(0,invDue(i))),true,paid?[18,122,74]:[217,74,47]);
  if(i.claim&&(i.claim.status==='submitted'||i.claim.status==='tosubmit')){doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text('Billed directly to '+(POL(i.claim.po)||{insurer:'insurer'}).insurer+', waiting for their payment.',W-M-8,y+10,{align:'right'});doc.setFontSize(10.5);y+=18}
  if(i.claim&&i.claim.status==='rejected'){doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text('Insurance claim was not approved; amount is payable by the patient.',W-M-8,y+10,{align:'right'});doc.setFontSize(10.5);y+=18}
  if(i.note){y+=10;doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...mute);doc.text(doc.splitTextToSize('Note: '+i.note,W-2*M),M,y+12);y+=20}
  doc.setFontSize(9);doc.setTextColor(...mute);doc.setFont('helvetica','normal');
  doc.text(doc.splitTextToSize('Services provided by the registered practitioner named above. Keep this '+(paid?'receipt':'invoice')+' for your insurance claim. Thank you for choosing '+(c.name||'Virtual Physio')+'.',W-2*M),M,742);
  if(docIn)return true;
  if(how==='b64')return doc.output('datauristring').split(',')[1];
  if(how==='print'){const url=doc.output('bloburl');const w=window.open(url,'_blank');if(!w){doc.save(pdfName(i));toast('Pop-up blocked, so the PDF was downloaded instead')}else setTimeout(()=>{try{w.print()}catch(e){}},700)}
  else{doc.save(pdfName(i));toast('PDF saved to your Downloads')}
  audit((how==='print'?'Printed ':'Downloaded ')+i.num,i.pid);
  return true;
}
ACT.payBalance=el=>{const l=D.invoices.filter(i=>i.pid===el.dataset.p&&invDue(i)>0).sort((a,b)=>a.date.localeCompare(b.date));if(l.length)invoiceDrawer(l[0].id)};
ACT.payRequest=el=>{const p=PT(el.dataset.p);send('Payment request','Email',p.id,fillTpl(D.notif.tpl.payment,{pid:p.id,date:TODAY},{amount:money(ptBalance(p.id)),link:site()+'/pay'}));if(p.remind.sms)send('Payment request','SMS',p.id,D.clinic.name+': balance '+money(ptBalance(p.id))+'. Pay at '+site()+'/pay');save();toast('Payment request sent')};
ACT.statement=el=>{const p=PT(el.dataset.p),l=D.invoices.filter(i=>i.pid===p.id).sort((a,b)=>a.date.localeCompare(b.date));
  const t=`${D.clinic.name} · Statement for ${pname(p)}\nPrinted ${TODAY}\n\n`+l.map(i=>`${i.date}  ${i.num}  ${i.items.map(x=>x.desc).join(', ')}\n   Total ${money(i.total)}  Insurer ${money(claimAmt(i))}  Paid ${money(invPaid(i))}  Owing ${money(Math.max(0,invDue(i)))}`).join('\n')+`\n\nBalance owing: ${money(ptBalance(p.id))}`;
  drawer('Statement',`<pre>${esc(t)}</pre>`,`<button class="btn p" data-act="copyStmt">Copy</button>`);UI.stmt=t};
ACT.copyStmt=()=>copyText(UI.stmt);
function invTable(list){return`<table class="stack"><thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Items</th><th>Status</th><th class="n">Total</th><th class="n">Owing</th></tr></thead><tbody>
  ${list.map(i=>`<tr class="click" data-act="invoice" data-i="${i.id}"><td>${esc(i.num)}</td><td>${fmtD(i.date)}</td><td>${esc(pname(PT(i.pid)))}</td><td>${esc(i.items.map(x=>x.desc.replace(/ · .*/,'')).join(', '))}</td><td>${stateTag(invState(i))}</td><td class="n">${money(i.total)}</td><td class="n" style="${invDue(i)>0?'color:var(--coral);font-weight:700':''}">${money(Math.max(0,invDue(i)))}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">Nothing here.</td></tr>'}</tbody></table>`}
function claimTable(list){const ord={tosubmit:0,submitted:1,rejected:2,paid:3};
  return`<table class="stack"><thead><tr><th>Date</th><th>Patient</th><th>Insurer</th><th>TELUS claim #</th><th>Status</th><th class="n">Amount</th><th></th></tr></thead><tbody>
  ${list.sort((a,b)=>(ord[a.claim.status]??9)-(ord[b.claim.status]??9)||b.date.localeCompare(a.date)).map(i=>`<tr class="click" data-act="invoice" data-i="${i.id}"><td>${fmtD(i.date)}</td><td>${esc(pname(PT(i.pid)))}</td><td>${esc((POL(i.claim.po)||{insurer:'—'}).insurer)}</td><td>${esc(telusRef(i.claim))||'<span class="sub">—</span>'}</td><td>${claimTag(i.claim)}</td><td class="n">${money(i.claim.amt)}${i.claim.est&&i.claim.status==='tosubmit'?'<div class="hint">estimate</div>':''}</td><td>${i.claim.status==='tosubmit'?'<span class="btn s">Submit</span>':i.claim.status==='submitted'?'<span class="btn s">Mark paid</span>':''}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">No claims.</td></tr>'}</tbody></table>`}

/* ---------- billing page ---------- */
ACT.billTab=el=>{UI.btab=el.dataset.t||el.value;if(location.hash!=='#billing')location.hash='billing';else render()};
VIEW.billing=()=>{
  if(!can('billing'))return'<h1>Billing</h1><div class="note">Your role cannot see billing.</div>';
  const owing=D.invoices.filter(i=>invDue(i)>0),ins=D.invoices.filter(i=>i.claim&&(i.claim.status==='submitted'||i.claim.status==='tosubmit')),toSub=ins.filter(i=>i.claim.status==='tosubmit');
  fixPays();const mo=TODAY.slice(0,7),coll=D.invoices.reduce((s,i)=>s+i.pays.filter(p=>String(p.date||'').startsWith(mo)).reduce((t,p)=>t+p.amt,0),0);
  const tabs=[['owing','Owing'],['invoices','All invoices'],['day','Day end'],['claims','Insurance claims'],['packages','Packages & memberships'],['products','Products & inventory'],['gift','Gift cards'],...(can('pay')?[['pay','Therapist pay']]:[])];
  let body='';
  if(UI.btab==='pay')body=payView();
  if(UI.btab==='owing')body=`<div class="bar"><span class="grow sub">${owing.length} invoices with a patient balance</span>${owing.length?`<button class="btn" data-act="bulkPayReq">Email payment requests to all</button>`:''}</div>${invTable(owing.sort((a,b)=>a.date.localeCompare(b.date)))}`;
  if(UI.btab==='invoices')body=`<div class="bar"><span class="grow sub">Latest 60 invoices</span><button class="btn" data-act="sale" data-p="">New sale</button></div>${invTable(D.invoices.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.num.localeCompare(a.num)).slice(0,60))}`;
  if(UI.btab==='day'){const pays=[];D.invoices.forEach(i=>i.pays.filter(p=>p.date===UI.payDay).forEach(p=>pays.push({i,p})));
    const by={};pays.forEach(({p})=>by[p.m]=(by[p.m]||0)+p.amt);const tot=pays.reduce((s,x)=>s+x.p.amt,0);
    body=`<div class="bar"><label for="pd" style="margin:0">Day</label><input type="date" id="pd" value="${UI.payDay}" data-act="payDay" style="width:auto"></div>
     <div class="kpis"><div class="kpi"><b>${money(tot)}</b><span>collected</span></div>${Object.entries(by).map(([m,v])=>`<div class="kpi"><b>${money(v)}</b><span>${esc(m)}</span></div>`).join('')}</div>
     <p class="hint">Match these totals to the card terminal and cash drawer before closing.</p>
     <table class="stack"><thead><tr><th>Invoice</th><th>Patient</th><th>Method</th><th class="n">Amount</th></tr></thead><tbody>${pays.map(({i,p})=>`<tr class="click" data-act="invoice" data-i="${i.id}"><td>${esc(i.num)}</td><td>${esc(pname(PT(i.pid)))}</td><td>${esc(p.m)}</td><td class="n">${money(p.amt)}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">No payments this day.</td></tr>'}</tbody></table>`}
  if(UI.btab==='claims'){const all=D.invoices.filter(i=>i.claim);body=`<div class="kpis"><div class="kpi ${toSub.length?'alert':''}"><b>${toSub.length}</b><span>to submit on TELUS</span></div><div class="kpi"><b>${money(ins.filter(i=>i.claim.status==='submitted').reduce((s,i)=>s+i.claim.amt,0))}</b><span>submitted, waiting for payment</span></div><div class="kpi"><b>${all.filter(i=>i.claim.status==='rejected').length}</b><span>rejected claims to follow up</span></div></div>${claimTable(all)}`}
  if(UI.btab==='packages')body=`<div class="bar"><span class="grow sub">Sell these at checkout. Credits are used automatically for matching visits.</span><button class="btn" data-act="editPkg" data-k="">New package or membership</button></div>
   <table class="stack"><thead><tr><th>Name</th><th>Type</th><th>Covers</th><th>Visits</th><th class="n">Price</th><th>Valid</th><th></th></tr></thead><tbody>${D.packages.map(k=>`<tr><td><b>${esc(k.name)}</b></td><td>${k.type==='membership'?'Membership (monthly)':'Package'}</td><td>${pkCovers(k).map(s=>esc((SV(s)||{name:'(deleted)'}).name)+(k.per?' <b>×'+k.per[s]+'</b>':'')).join('<br>')}</td><td>${k.count}${k.type==='membership'?' / month':''}</td><td class="n">${money(k.price)}</td><td>${k.days} days</td><td><button class="btn s" data-act="editPkg" data-k="${k.id}">Edit</button></td></tr>`).join('')}</tbody></table>
   <h2>Sold to patients</h2><table class="stack"><thead><tr><th>Patient</th><th>Package</th><th>Bought</th><th>Left</th><th>Expires</th></tr></thead><tbody>${D.ppk.map(x=>`<tr><td><button class="link" data-act="patient" data-p="${x.pid}">${esc(pname(PT(x.pid)))}</button></td><td><button class="link" data-act="ppkOpen" data-k="${x.id}">${esc(PKG(x.kid).name)}</button></td><td>${fmtD(x.bought)}</td><td>${esc(ppkLabel(x).replace(/ left$/,''))}</td><td>${x.exp<TODAY?'<span class="tag t-bad">Expired</span>':fmtD(x.exp)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">None sold yet.</td></tr>'}</tbody></table>`;
  if(UI.btab==='products')body=`<div class="bar"><span class="grow sub">Stock goes down automatically when you sell at checkout.</span><button class="btn" data-act="addProduct">Add product</button></div>
   <table class="stack"><thead><tr><th>Product</th><th>SKU</th><th>Price</th><th>In stock</th><th>Reorder at</th><th></th></tr></thead><tbody>${D.products.map(x=>`<tr><td><input value="${esc(x.name)}" data-edit="products|${x.id}|name"></td><td><input value="${esc(x.sku)}" data-edit="products|${x.id}|sku" style="max-width:110px"></td><td><input type="number" min="0" step="0.01" value="${x.price}" data-edit="products|${x.id}|price|n" style="max-width:100px"></td><td><input type="number" min="0" value="${x.stock}" data-edit="products|${x.id}|stock|n" style="max-width:90px"></td><td><input type="number" min="0" value="${x.low}" data-edit="products|${x.id}|low|n" style="max-width:90px"></td><td style="white-space:nowrap">${x.stock<=x.low?'<span class="tag t-bad">Reorder</span> ':''}<button class="btn s d" data-act="delProduct" data-id="${x.id}" aria-label="Delete ${esc(x.name)}">Delete</button></td></tr>`).join('')}</tbody></table>`;
  if(UI.btab==='gift'){const live=D.gift.filter(g=>g.bal>0.004),q=UI.gcQ||'',hit=q?findGift(q):null;
    body=`<div class="kpis"><div class="kpi"><b>${money(live.reduce((t,g)=>t+g.bal,0))}</b><span>unused gift card balance (${live.length} card${live.length===1?'':'s'})</span></div></div>
   <div class="card" style="margin-bottom:14px"><div class="bar" style="margin:0;flex-wrap:wrap"><label for="gcQ" style="margin:0">Check a gift card</label><input id="gcQ" data-live="gcQ" value="${esc(q)}" placeholder="Type or scan the code" style="max-width:260px"><span class="grow">${q?(hit?`<b>${esc(hit.code)}</b>: <b style="color:var(--ok)">${money(hit.bal)}</b> left of ${money(hit.orig)}`:'<span style="color:var(--coral)">No gift card with that code</span>'):''}</span><button class="btn" data-act="sale" data-p="">Sell gift card</button></div>
   <p class="hint" style="margin:8px 0 0">Gift cards in Ontario can't expire. Patients use them at checkout by choosing Gift card and typing the code.</p></div>
   <table class="stack"><thead><tr><th>Code</th><th>Bought by</th><th>Issued</th><th class="n">Original</th><th class="n">Balance</th><th></th></tr></thead><tbody>${D.gift.slice().sort((a,b)=>String(b.issued).localeCompare(String(a.issued))).map(g=>`<tr><td><b>${esc(g.code)}</b>${(g.log||[]).length>1?`<div class="hint">${(g.log||[]).slice(-3).map(l=>esc(fmtD(l.d)+' '+l.what+' '+(l.amt>0?'+':'')+money(l.amt))).join('<br>')}</div>`:''}</td><td>${esc(g.to)||'—'}</td><td>${fmtD(g.issued)}</td><td class="n">${money(g.orig)}</td><td class="n"><b>${money(g.bal)}</b></td><td><button class="btn s" data-act="gcPrint" data-c="${esc(g.code)}">Print</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">No gift cards yet.</td></tr>'}</tbody></table>`}
  return`<div class="bar" style="margin-top:0"><div class="grow"><h1>Billing</h1><p class="sub">Invoices, payments, insurance and sales</p></div><button class="btn p" data-act="sale" data-p="">New sale</button></div>
   <div class="kpis"><div class="kpi ${owing.length?'alert':''}"><b>${money(owing.reduce((s,i)=>s+invDue(i),0))}</b><span>owed by patients</span></div><div class="kpi"><b>${money(ins.reduce((s,i)=>s+i.claim.amt,0))}</b><span>owed by insurers</span></div><div class="kpi"><b>${money(coll)}</b><span>collected this month</span></div></div>
   <div class="bar billnav"><label for="bTab">Show</label><select id="bTab" data-act="billTab" aria-label="Billing section">${tabs.map(([k,l])=>`<option value="${k}" ${UI.btab===k?'selected':''}>${l}${k==='owing'&&owing.length?' ('+owing.length+')':k==='claims'&&toSub.length?' ('+toSub.length+' to submit)':''}</option>`).join('')}</select></div>${body}`;
};
ACT.payDay=el=>{UI.payDay=el.value||TODAY;render()};
ACT.bulkPayReq=()=>{const ids=[...new Set(D.invoices.filter(i=>invDue(i)>0&&i.pid).map(i=>i.pid))];ids.forEach(pid=>send('Payment request','Email',pid,fillTpl(D.notif.tpl.payment,{pid,date:TODAY},{amount:money(ptBalance(pid)),link:site()+'/pay'})));save();toast(ids.length+' payment requests sent')};
ACT.delProduct=el=>{const x=D.products.find(p=>p.id===el.dataset.id);if(!x)return;
  const sold=D.invoices.some(i=>(i.items||[]).some(t=>t.kind==='product'&&t.ref===x.id));
  if(!el.dataset.ok)return askYes('Delete this product?',`Remove ${x.name} from your product list?${sold?' Past invoices that include it stay as they are.':''}`,'Delete',()=>ACT.delProduct({dataset:{id:x.id,ok:1}}),1);
  D.products=D.products.filter(p=>p.id!==x.id);if(window.SYNC&&SYNC.remove)SYNC.remove('products',x.id);audit('Deleted product '+x.name);save();render();toast('Product deleted')};
ACT.addProduct=()=>{D.products.push({id:uid(),name:'New product',sku:'',price:0,stock:0,low:2});save();render()};
ACT.editPkg=el=>{const k=PKG(el.dataset.k)||{name:'',type:'package',svc:[],count:5,price:0,days:180};
  drawer(k.id?'Edit package':'New package or membership',`<label for="pkN">Name</label><input id="pkN" value="${esc(k.name)}">
   <label>Type</label><div class="seg"><button class="${k.type==='package'?'on':''}" data-act="pkType" data-v="package">Package (prepaid visits)</button><button class="${k.type==='membership'?'on':''}" data-act="pkType" data-v="membership">Membership (monthly)</button></div><input type="hidden" id="pkT" value="${k.type}">
   <label>Visits of each treatment</label><p class="hint" style="margin-top:-4px">Enter how many visits of each treatment are included, e.g. 1 initial assessment and 4 follow-ups. Leave 0 for treatments it doesn\u2019t cover.</p>
   <div class="pkgrid">${D.services.map(v=>{const n=k.per?(+k.per[v.id]||0):((k.svc||[]).includes(v.id)?'':0);return`<label class="pkrow"><span>${esc(v.name)} <span class="sub">${money(v.price)}</span></span><input type="number" min="0" max="99" class="pkS" data-v="${v.id}" value="${n}" placeholder="0" aria-label="Visits of ${esc(v.name)}"></label>`}).join('')}</div>
   <p class="sub" id="pkSum" style="margin:6px 0 0"></p>
   <div class="row"><div><label for="pkP">Price ($)</label><input type="number" min="0" id="pkP" value="${k.price}"></div><div><label for="pkD">Valid for (days)</label><input type="number" min="1" id="pkD" value="${k.days}"></div></div>
   ${!k.per&&k.id&&(k.svc||[]).length?`<p class="hint">This package used to share ${k.count} visits across its treatments. Enter the visits for each treatment above, then save.</p>`:''}`,
   `<button class="btn p" data-act="savePkg" data-k="${k.id||''}">Save</button>`);const dr=$('#drawer');if(dr)dr.oninput=ACT.pkSum;ACT.pkSum()};
ACT.pkType=el=>{$('#pkT').value=el.dataset.v;el.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===el))};
ACT.savePkg=el=>{const per={};$$('.pkS').forEach(x=>{const n=Math.max(0,Math.min(99,Math.round(+x.value||0)));if(n)per[x.dataset.v]=n});
  const count=Object.values(per).reduce((a,b)=>a+b,0);if(!count)return toast('Enter at least one visit for one treatment');
  let k=PKG(el.dataset.k);if(!k){k={id:uid()};D.packages.push(k)}
  Object.assign(k,{name:$('#pkN').value.trim()||'Package',type:$('#pkT').value,per,svc:Object.keys(per),count,price:Math.max(0,+$('#pkP').value||0),days:Math.max(1,+$('#pkD').value||30)});
  audit('Saved package '+k.name);save();ACT.closeDrawer();render();toast('Saved')};
ACT.pkSum=()=>{const t=$$('.pkS').reduce((a,x)=>a+Math.max(0,+x.value||0),0),e=$('#pkSum');if(e)e.textContent=t?t+' visit'+(t>1?'s':'')+' in total'+($('#pkT').value==='membership'?' each month':''):''};

/* ---------- reports ---------- */
function rangeOf(r){const d=new Date();const y=d.getFullYear(),m=d.getMonth();
  if(r==='month')return[ymd(new Date(y,m,1)),TODAY,'This month'];
  if(r==='last')return[ymd(new Date(y,m-1,1)),ymd(new Date(y,m,0)),'Last month'];
  if(r==='30')return[addDays(TODAY,-29),TODAY,'Last 30 days'];
  if(r==='week')return[addDays(TODAY,-((dow(TODAY)+6)%7)),TODAY,'This week'];
  return[y+'-01-01',TODAY,'This year']}
VIEW.reports=()=>{fixPays();
  if(!can('reports'))return'<h1>Reports</h1><div class="note">Your role cannot see reports.</div>';
  const[from,to,label]=rangeOf(UI.rrange),inR=d=>d>=from&&d<=to;
  const aps=D.appts.filter(a=>inR(a.date)),seen=aps.filter(a=>a.status==='arrived'),ns=aps.filter(a=>a.status==='noshow'),cx=aps.filter(a=>a.status==='cancelled');
  const invs=D.invoices.filter(i=>inR(i.date)),sales=invs.reduce((s,i)=>s+i.total,0);
  const pays=[];D.invoices.forEach(i=>i.pays.filter(p=>inR(p.date)).forEach(p=>pays.push({i,p})));
  const coll=pays.reduce((s,x)=>s+x.p.amt,0)+D.invoices.filter(i=>i.claim&&i.claim.status==='paid'&&inR(i.claim.at||i.date)).reduce((s,i)=>s+i.claim.amt,0);
  const newPts=D.patients.filter(p=>inR(p.created)).length;
  const online=aps.filter(a=>a.via==='online').length;
  let avail=0,booked=0;for(let d=from;d<=to;d=addDays(d,1))D.staff.filter(s=>s.bookable).forEach(s=>{const sh=s.shifts[dow(d)];if(sh&&!s.off.includes(d))avail+=toMin(sh.e)-toMin(sh.s)-(sh.bs?toMin(sh.be)-toMin(sh.bs):0)});
  aps.filter(a=>apLive(a)).forEach(a=>booked+=SV(a.sid).mins);
  const bars=(rows,fmt)=>{const mx=Math.max(1,...rows.map(r=>r[1]));return rows.map(([l,v])=>`<div class="barrow"><span>${esc(l)}</span><div class="tr"><i style="width:${v/mx*100}%"></i></div><span class="v">${fmt(v)}</span></div>`).join('')||'<p class="sub">No data.</p>'};
  const byStaff=D.staff.filter(s=>s.bookable).map(s=>[s.name.replace(/^Sample:\s*/,''),invs.filter(i=>{const a=AP(i.aid);return a&&a.stid===s.id}).reduce((t,i)=>t+i.total,0)]);
  const bySvc=D.services.map(v=>[v.name,seen.filter(a=>a.sid===v.id).length]).filter(r=>r[1]).sort((a,b)=>b[1]-a[1]);
  const byM={};pays.forEach(({p})=>byM[p.m]=(byM[p.m]||0)+p.amt);
  const byDay=[1,2,3,4,5,6,0].map(d=>[DAYS[d],seen.filter(a=>dow(a.date)===d).length]);
  const aging=[[0,30],[31,60],[61,90],[91,9999]].map(([a,b])=>[b>9000?'91+ days':a+'–'+b+' days',D.invoices.filter(i=>{const age=(new Date(TODAY)-new Date(i.date))/864e5;return invDue(i)>0&&age>=a&&age<=b}).reduce((s,i)=>s+invDue(i),0)]);
  const stars=D.reviews.length?D.reviews.reduce((s,r)=>s+r.stars,0)/D.reviews.length:0;
  return`<div class="bar" style="margin-top:0"><div class="grow"><h1>Reports</h1><p class="sub">${label}: ${fmtD(from)} – ${fmtD(to)}</p></div>
   <div class="seg">${[['week','Week'],['month','This month'],['last','Last month'],['30','30 days'],['year','Year']].map(([k,l])=>`<button class="${UI.rrange===k?'on':''}" data-act="rrange" data-v="${k}">${l}</button>`).join('')}</div>
   <button class="btn" data-act="csv">Copy appointments as CSV</button></div>
  <div class="kpis"><div class="kpi"><b>${money(coll)}</b><span>collected</span></div><div class="kpi"><b>${money(sales)}</b><span>invoiced</span></div><div class="kpi"><b>${seen.length}</b><span>visits completed</span></div><div class="kpi"><b>${seen.length?money(sales/seen.length):'$0'}</b><span>average per visit</span></div>
   <div class="kpi"><b>${avail?Math.round(booked/avail*100):0}%</b><span>of practitioner hours booked</span></div><div class="kpi ${ns.length?'alert':''}"><b>${aps.length?Math.round(ns.length/aps.length*100):0}%</b><span>no-show rate (${ns.length})</span></div><div class="kpi"><b>${aps.length?Math.round(cx.length/aps.length*100):0}%</b><span>cancelled (${cx.length})</span></div><div class="kpi"><b>${newPts}</b><span>new patients</span></div><div class="kpi"><b>${aps.length?Math.round(online/aps.length*100):0}%</b><span>booked online</span></div><div class="kpi"><b>${stars.toFixed(1)} / 5</b><span>${D.reviews.length} reviews</span></div></div>
  <div class="card" style="margin-bottom:16px"><h3>Direct requests by therapist</h3><p class="hint" style="margin-top:0">Visits seen (checked in) where the patient asked for that therapist, for compensation.</p>
   <table class="stack"><thead><tr><th>Therapist</th><th class="num">Visits seen</th><th class="num">Direct requests</th><th class="num">Share</th></tr></thead><tbody>${D.staff.filter(s=>s.bookable).map(s=>{const sv=seen.filter(a=>a.stid===s.id),dr=sv.filter(a=>a.direct).length;return`<tr><td>${esc(s.name)}</td><td class="num">${sv.length}</td><td class="num"><b>${dr}</b></td><td class="num">${sv.length?Math.round(dr*100/sv.length)+'%':'—'}</td></tr>`}).join('')}</tbody></table></div>
  <div class="grid g2"><div class="card"><h3>Sales by practitioner</h3>${bars(byStaff,money)}</div><div class="card"><h3>Visits by service</h3>${bars(bySvc,v=>v)}</div>
   <div class="card"><h3>Payments by method</h3>${bars(Object.entries(byM),money)}</div><div class="card"><h3>Visits by weekday</h3>${bars(byDay,v=>v)}</div>
   <div class="card"><h3>Patient balances by age</h3>${bars(aging,money)}<p class="hint">Older balances are harder to collect. Use Billing › Owing to send payment requests.</p></div>
   <div class="card"><h3>Retention</h3>${(()=>{const seenP=[...new Set(seen.map(a=>a.pid))],re=seenP.filter(pid=>nextVisit(pid));return`<p style="margin:0"><b style="font-size:24px">${seenP.length?Math.round(re.length/seenP.length*100):0}%</b> of patients seen in this period have a future visit booked.</p><p class="hint">${seenP.length-re.length} have nothing booked. Return-visit reminders can bring them back.</p>`})()}</div></div>`;
};
ACT.rrange=el=>{UI.rrange=el.dataset.v;render()};
ACT.csv=()=>{const[from,to]=rangeOf(UI.rrange);const rows=[['Date','Time','Patient','Service','Practitioner','Status','Booked via','Invoice','Total']].concat(D.appts.filter(a=>a.date>=from&&a.date<=to).map(a=>{const i=INV(a.inv);return[a.date,a.start,pname(PT(a.pid)),SV(a.sid).name,stName(a.stid),STAGE[apStage(a)][0],a.via,i?i.num:'',i?i.total:'']}));
  copyText(rows.map(r=>r.map(c=>/[",\n]/.test(String(c))?'"'+String(c).replace(/"/g,'""')+'"':c).join(',')).join('\n'))};

/* ---------- receipts for insurance: one PDF with a summary page, then every receipt ---------- */
ACT.insStmt=el=>{const p=PT(el.dataset.p),yrs=[...new Set(D.invoices.filter(i=>i.pid===p.id&&!i.void).map(i=>i.date.slice(0,4)))].sort().reverse();
  if(!yrs.length)return toast('No invoices for this patient yet');const y0=yrs[0];
  drawer('Receipts for insurance',`<p class="sub" style="margin-top:0">One PDF for ${esc(pname(p))}: a summary page listing every visit, then each receipt. Patients send this to their insurer, or the clinic keeps it for direct-billing records.</p>
   <div class="row"><div><label for="isF">From</label><input type="date" id="isF" value="${y0}-01-01"></div><div><label for="isT">To</label><input type="date" id="isT" value="${y0===TODAY.slice(0,4)?TODAY:y0+'-12-31'}"></div></div>
   <div class="chips" style="margin-top:8px">${yrs.map(y=>`<button class="chip" data-act="insYear" data-y="${y}">${y}</button>`).join('')}</div>
   <label class="chk" style="margin-top:12px"><input type="checkbox" id="isP" checked> Paid receipts only (leave out anything still owing)</label>`,
   `<button class="btn p" data-act="insGo" data-p="${p.id}">Download PDF</button>`)};
ACT.insYear=el=>{const y=el.dataset.y;$('#isF').value=y+'-01-01';$('#isT').value=y===TODAY.slice(0,4)?TODAY:y+'-12-31'};
ACT.insGo=async el=>{const p=PT(el.dataset.p),f=$('#isF').value,t=$('#isT').value,paidOnly=$('#isP').checked;
  const l=D.invoices.filter(i=>i.pid===p.id&&!i.void&&i.date>=f&&i.date<=t&&(!paidOnly||invDue(i)<=0.004)).sort((a,b)=>a.date.localeCompare(b.date));
  if(!l.length)return toast('No '+(paidOnly?'paid ':'')+'receipts in those dates');
  el.disabled=true;try{await insPDF(p,l,f,t)}finally{el.disabled=false}};
async function insPDF(p,l,f,t){
  try{await loadScript('vendor/jspdf.umd.min.js?v=2.5.2')}catch(e){return toast(e.message)}
  const{jsPDF}=window.jspdf,doc=new jsPDF({unit:'pt',format:'letter'}),W=612,M=50,ink=[20,26,34],mute=[91,102,118],blue=[31,71,200],c=D.clinic;
  const clean=x=>Array.isArray(x)?x.map(clean):String(x).replace(/[·•]/g,'-').replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').normalize('NFC');
  const _text=doc.text.bind(doc),_split=doc.splitTextToSize.bind(doc);doc.text=(x,...r)=>_text(clean(x),...r);doc.splitTextToSize=(x,...r)=>_split(clean(x),...r);doc._clean=1;
  const D2=d=>fmtD(d,{year:'numeric',month:'short',day:'numeric'});let y=M;
  const logo=await logoData();if(logo){const h=40,w=Math.min(130,h*(UI.logoR||1));doc.addImage(logo,'JPEG',M,y,w,h)}
  doc.setFont('helvetica','bold');doc.setFontSize(17);doc.setTextColor(...blue);doc.text('STATEMENT FOR INSURANCE',W-M,y+16,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...mute);doc.text(['Visits '+D2(f)+' to '+D2(t),'Issued '+D2(TODAY)],W-M,y+32,{align:'right'});
  y+=62;doc.setTextColor(...ink);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(c.name||'Virtual Physio',M,y);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...mute);doc.text([c.address,c.phone,c.email].filter(Boolean),M,y+14);
  doc.setFontSize(9);doc.text('PATIENT',W/2+10,y);doc.setFontSize(10.5);doc.setTextColor(...ink);doc.text([pname(p),p.dob?'Date of birth: '+p.dob:'',p.address||''].filter(Boolean),W/2+10,y+14);
  y+=62;const cols=[[M,'DATE'],[M+78,'RECEIPT'],[M+148,'SERVICE / PRACTITIONER'],[W-M-130,'TOTAL'],[W-M-65,'INSURER'],[W-M,'PATIENT PAID']];
  const head=()=>{doc.setFillColor(244,246,250);doc.rect(M,y,W-2*M,20,'F');doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...mute);cols.forEach(([x,h],k)=>doc.text(h,k>2?x-(k===5?6:0):x+(k===0?6:0),y+13,k>2?{align:'right'}:{}));y+=20;doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.setTextColor(...ink)};
  head();let tt=0,ti=0,tp=0;
  l.forEach(i=>{const a=AP(i.aid),s=a?ST(a.stid):null,ins=i.claim&&i.claim.status!=='rejected'?i.claim.amt:0,pd=invPaid(i);tt+=i.total;ti+=ins;tp+=pd;
    const svc=doc.splitTextToSize(i.items.map(x=>x.desc).join(', '),W-2*M-148-150),who=s?s.name+(s.title?', '+s.title:'')+(s.reg?' (Reg # '+s.reg+')':''):'';
    const h=Math.max(1,svc.length)*12+(who?12:0)+8;if(y+h>720){doc.addPage();y=M;head()}
    doc.text(fmtD(i.date,{year:'numeric',month:'short',day:'numeric'}),M+6,y+13);doc.text(i.num,M+78,y+13);doc.text(svc,M+148,y+13);if(who){doc.setTextColor(...mute);doc.setFontSize(8.5);doc.text(doc.splitTextToSize(who,W-2*M-148-150)[0],M+148,y+13+svc.length*12);doc.setTextColor(...ink);doc.setFontSize(9.5)}
    doc.text(money(i.total),W-M-130,y+13,{align:'right'});doc.text(ins?money(ins):'-',W-M-65,y+13,{align:'right'});doc.text(money(pd),W-M-6,y+13,{align:'right'});
    y+=h;doc.setDrawColor(227,231,238);doc.line(M,y,W-M,y)});
  y+=6;doc.setFont('helvetica','bold');doc.text(l.length+' visit'+(l.length>1?'s':''),M+6,y+13);doc.text(money(tt),W-M-130,y+13,{align:'right'});doc.text(ti?money(ti):'-',W-M-65,y+13,{align:'right'});doc.text(money(tp),W-M-6,y+13,{align:'right'});
  y+=34;doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(...mute);
  doc.text(doc.splitTextToSize('"Insurer" is the amount the clinic billed directly to the insurance plan. "Patient paid" is what the patient paid and can claim from their plan. The individual receipts follow on the next pages.',W-2*M),M,y);
  for(const i of l){doc.addPage();await invoicePDF(i,'stmt',doc)}
  doc.save('Insurance-receipts-'+(pname(p)||'patient').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,'-')+'-'+f.slice(0,4)+(t.slice(0,4)!==f.slice(0,4)?'-'+t.slice(0,4):'')+'.pdf');
  audit('Downloaded insurance receipts ('+l.length+')',p.id);save();toast('PDF saved to your Downloads')}

ACT.gcPrint=el=>{const g=D.gift.find(x=>x.code===el.dataset.c);if(!g)return;const c=D.clinic,w=window.open('','_blank');if(!w)return toast('Allow pop-ups to print');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Gift card ${esc(g.code)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:40px;color:#141a22}.card{max-width:520px;border:2px solid ${esc(c.color||'#1f47c8')};border-radius:18px;padding:30px}.amt{font-size:44px;font-weight:800;color:${esc(c.color||'#1f47c8')};margin:10px 0}.code{font:700 22px ui-monospace,monospace;letter-spacing:2px;background:#f4f6fa;border-radius:10px;padding:10px 14px;display:inline-block}small{color:#5b6676}</style></head>
   <body><div class="card"><b style="font-size:20px">${esc(c.name||'Virtual Physio')}</b><div><small>Gift card</small></div><div class="amt">${money(g.bal)}</div><div class="code">${esc(g.code)}</div>
   <p><small>Use this code to pay for any service or product${c.phone?'. Questions? '+esc(c.phone):''}. No expiry date. Keep this card safe; anyone with the code can use the balance.</small></p></div></body></html>`);
  w.document.close();setTimeout(()=>{w.focus();w.print()},300);audit('Printed gift card '+g.code,g.pid||'');save()};