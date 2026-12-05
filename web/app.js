import {payday} from "./personal.js";
import {actual,cashWindow,cents,money,monthShift,plan,readyOccurrences,shift} from "./engine.js";
const $=s=>document.getElementById(s),today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const demoOnly=window.releaseDemoMode===true;
const key="debtpilot-sado-v1",dateFmt=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}),num=new Intl.NumberFormat("en-LK",{maximumFractionDigits:2});
const fmt=x=>"Rs. "+num.format(Number(x)),fd=s=>s?dateFmt.format(new Date(s+"T00:00:00Z")):"Not found";
const h=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>crypto.randomUUID?.()??String(Date.now())+"-"+Math.random().toString(36).slice(2);
const loanDefault=()=>({id:uid(),name:"",type:"Personal",original:"0",principal:"0",interest:"0",fees:"0",method:"none",rate:"0",anchor:shift(today,1),minimum:"0",due:"",deadline:"",priority:3,reason:"",lateFee:"0",earlyFee:"0",partial:true,quote:"",quoteDate:"",rateChanges:[]});
const blank=()=>({version:1,baseDate:today,opening:"0",floor:"0",buffer:"0",reserveDays:0,loans:[],scheduled:[],entries:[],sample:false});
function sample(){
 const data={...blank(),baseDate:shift(today,-8),opening:"75000",floor:"30000",buffer:"10000",reserveDays:5,sample:true};
 const loan=(id,name,original,principal,rate,minimum,due,priority,type)=>({...loanDefault(),id,name,original,principal,rate,minimum,due,priority,type,method:rate==="0"?"none":"monthly"});
 data.loans=[loan("loan-a","Personal loan","100000","60000","2","8500",shift(today,8),5,"Personal"),loan("loan-b","Bank loan","110000","70000","1","6500",shift(today,12),3,"Bank"),loan("loan-c","Friend loan","60000","50000","0","0","",2,"Friend / family")];
 data.scheduled=[
  {id:"salary",name:"Monthly salary",kind:"salary",amount:"200000",date:shift(today,6),repeat:true,category:"Salary"},
  {id:"home",name:"Home and essentials",kind:"essential",amount:"65000",date:shift(today,10),repeat:true,category:"Living"},
  {id:"travel",name:"Travel and groceries",kind:"essential",amount:"25000",date:shift(today,19),repeat:true,category:"Living"},
  {id:"flex",name:"Flexible spending",kind:"flexible",amount:"20000",date:shift(today,23),repeat:true,category:"Lifestyle"},
  {id:"project",name:"Client project",kind:"confirmed",amount:"40000",date:shift(today,15),repeat:false,category:"Projects"},
  {id:"possible",name:"New freelance project",kind:"uncertain",amount:"35000",date:shift(today,27),repeat:false,category:"Projects"}];
 data.entries=[{id:"demo-food",date:shift(today,-3),kind:"expense",name:"Groceries",amount:"5300",category:"Food"},{id:"demo-transport",date:shift(today,-1),kind:"expense",name:"Transport",amount:"2200",category:"Travel"}];
 return data;
}
const demoCases={overview:"Mixed loans and cash flow",tight:"Cash shortfall before payday",freelance:"Delayed project income",paid:"Loans paid off",noSalary:"No upcoming salary"};
function demoData(preview){
 const d=sample();
 d.savingsGoal="50000";
 d.loans.push(
  {...loanDefault(),id:"demo-card",name:"Sample credit card",type:"Credit card",original:"70000",principal:"42000",interest:"1500",fees:"400",method:"daily",rate:"22",minimum:"4000",due:shift(today,10),lateFee:"500"},
  {...loanDefault(),id:"demo-lease",name:"Sample lease",type:"Lease",original:"60000",principal:"30000",method:"flat",minimum:"2800",due:shift(today,17),quote:"32000",quoteDate:shift(today,40),earlyFee:"200",partial:false},
  {...loanDefault(),id:"demo-settled",name:"Settled sample loan",original:"15000",principal:"0",archived:true}
 );
 d.entries.push(
  {id:"demo-receipt",date:shift(today,-2),kind:"income",name:"Received sample project",amount:"23000",category:"Projects"},
  {id:"demo-payment",date:shift(today,-1),kind:"payment",name:"Sample loan repayment",amount:"5500",loanId:"loan-a"},
  {id:"demo-duplicate",date:shift(today,-3),kind:"expense",name:"Duplicate purchase example",amount:"900",category:"Lifestyle",spendType:"flexible"},
  {id:"demo-undo",date:shift(today,-1),kind:"reversal",name:"Reversed duplicate purchase",amount:"900",reversalOf:"demo-duplicate"}
 );
 d.scheduled.push({id:"demo-due",name:"Unposted sample cash receipt",kind:"confirmed",amount:"8000",date:today,repeat:false,canceled:false,category:"Projects"});
 if(preview==="tight"){d.opening="10000";d.floor="45000";d.buffer="17000";d.scheduled=d.scheduled.map(x=>x.kind==="essential"?{...x,date:shift(today,2)}:x);}
 if(preview==="freelance"){d.opening="38000";d.scheduled=d.scheduled.map(x=>x.kind==="confirmed"?{...x,kind:"uncertain",date:shift(today,42),amount:"95000"}:x);}
 if(preview==="paid"){d.loans=d.loans.map(x=>({...x,principal:"0",interest:"0",fees:"0",archived:true}));d.entries=d.entries.filter(e=>e.kind!=="payment");}
 if(preview==="noSalary")d.scheduled=d.scheduled.filter(x=>x.kind!=="salary");
 return d;
}
const vault=window.releaseVault;
let localOK=true,saving=false, demoCase="overview", data=vault?(vault.initial??blank()):demoOnly?demoData(demoCase):sample();
try{const old=vault||demoOnly?null:localStorage.getItem(key);if(old){const v=JSON.parse(old);actual(v,today);data=v;}}catch{localOK=false;}
const defaults={goal:3,custom:"",mode:"balanced",strategy:"adaptive",scenario:"conservative",salaryDelay:0,projectDelay:0,reduceFlex:25,extraShock:"0",approveCuts:false};
let config={...defaults}, view="home", base=null, current=null, payView=null, paydayDay="", paydayStress=false, financial=null, timer=null, afterSubmit=null;
const TABS=[["home","Home","M3 10 12 3l9 7v10h-6v-6H9v6H3z"],["loans","Loans","m2 8 10-5 10 5-10 5z M2 12l10 5 10-5M2 16l10 5 10-5"],["activity","Activity","M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5"],["forecast","Forecast","M3 18l6-6 4 4 8-10M15 6h6v6"]];
const kinds={salary:"Fixed salary",confirmed:"Confirmed project",uncertain:"Uncertain income",essential:"Essential expense",flexible:"Flexible expense"};
const entries={income:"Income received",expense:"Expense paid",payment:"Loan payment",interest:"Lender interest",fee:"Lender fee",reversal:"Reversal"};
const method={none:"Interest-free",monthly:"Monthly reducing",daily:"Daily · annual ACT/365",flat:"Flat / lender quote",unknown:"Unknown terms"};
const risk={TARGET_FEASIBLE:"Target feasible in this forecast",UNVERIFIED_TERMS:"Verify lender terms first",CASH_OR_CONTRACT_CONFLICT:"Cash or payment conflict",TARGET_NOT_FOUND:"Target not found by this search"};
const actions=()=>[...financial.live.values()].filter(x=>x.p+x.i+x.f>0n);
const val=(s,v)=>'<input name="'+s+'" value="'+h(v)+'">';
function notice(s){$("toast").textContent=s;clearTimeout(timer);timer=setTimeout(()=>$("toast").textContent="",3000);}
async function save(candidate){
 actual(candidate,today);
 if(vault){candidate={...candidate,sample:false};await vault.save(candidate);}
 else if(demoOnly){candidate={...candidate,sample:true};}
 else try{localStorage.setItem(key,JSON.stringify(candidate));localOK=true;}catch{localOK=false;notice("Browser storage is unavailable. Download a backup.");}
 data=candidate;refresh();render();
}
function refresh(){
 financial=actual(data,today);
 payView=payday(data,today,config);
 const policy={extraTodayLimit:payView.limit,adaptiveDailyFlex:payView.trained.daily};
 const pinned={...config,...policy,scenario:"conservative",salaryDelay:0,projectDelay:0,extraShock:"0",approveCuts:false};
 const draft={...config,...policy};
 base=plan(data,today,pinned,view==="forecast");
 current=JSON.stringify(draft)===JSON.stringify(pinned)?base:plan(data,today,draft,view==="forecast");
 if(view==="forecast"){
  payView.recommendation=cashWindow(data,today,payView.end,{...payView.draftSettings,extraTodayLimit:base.safeNow,strategy:base.publishedStrategy},true);
  savePaydaySnapshot();
 }
}
const diag=$("modal");
function dialog(title,body,fn,buttons="",submitLabel="Save"){
 $("modal-title").textContent=title;
 $("fields").innerHTML=body;
 $("form-error").hidden=true;
 $("form-buttons").innerHTML='<button type="submit" class="btn primary">'+h(submitLabel)+'</button>'+buttons;
 afterSubmit=fn;
 if(!diag.open)diag.showModal();
 $("form-body").scrollTop=0;
}
function error(e){
 const msg=$("form-error");
 msg.textContent=e.message??String(e);
 msg.hidden=false;
 if(diag.open)msg.scrollIntoView({block:"nearest"});
}
$("form").addEventListener("submit",async ev=>{
 ev.preventDefault();
 if(saving)return;
 saving=true;
 const form=ev.target, btn=form.querySelector("[type=submit]"), label=btn.textContent;
 const enabled=[...form.querySelectorAll("button")].filter(x=>!x.disabled);
 enabled.forEach(x=>x.disabled=true);btn.textContent="Saving…";
 $("form-error").hidden=true;
 try{await afterSubmit?.(new FormData(form));if(diag.open)diag.close();}
 catch(e){error(e);}
 finally{saving=false;enabled.forEach(x=>x.disabled=false);btn.textContent=label;}
});
diag.addEventListener("cancel",event=>{if(saving)event.preventDefault();});
$("close").onclick=()=>{if(!saving)diag.close();}; $("settings").onclick=showSettings;
function opts(map,value){return Object.entries(map).map(([v,t])=>'<option value="'+h(v)+'"'+(String(value)===v?' selected':'')+'>'+h(t)+'</option>').join("");}
function fld(label,name,value,type="text",more=""){
 return '<label>'+h(label)+'<input name="'+h(name)+'" type="'+type+'" value="'+h(value)+'" '+more+'></label>';
}
const amt=(l,k,v)=>fld(l,k,v,"text",'inputmode="decimal" autocomplete="off"');
const sel=(label,name,map,value)=>'<label>'+h(label)+'<select name="'+h(name)+'">'+opts(map,value)+'</select></label>';
const read=(f,n)=>String(f.get(n)??"").trim();
const moneyField=(f,n,optional=false)=>{const x=read(f,n);return !x&&optional?"":money(cents(x));};
const btn=(a,t,c="")=>'<button type="button" class="btn '+c+'" data-action="'+h(a)+'">'+h(t)+'</button>';
const link=(a,t)=>'<button type="button" class="text-btn" data-action="'+h(a)+'">'+h(t)+'</button>';
function settingsForm(){
 return '<section class="setting-block"><h3>Starting balance</h3><div class="controls">'+
 amt("Opening cash (Rs.)","opening",data.opening)+fld("Opening balance date","baseDate",data.baseDate,"date",'required max="'+today+'"')+
 '</div></section><section class="setting-block"><h3>Cash reserve</h3><div class="controls">'+
 amt("Cash minimum (Rs.)","floor",data.floor)+amt("Flexible buffer (Rs.)","buffer",data.buffer)+
 amt("Savings target (optional)","savingsGoal",data.savingsGoal??"0")+fld("Reserve days","days",data.reserveDays,"number",'min="0" max="60" required')+
 '</div><p class="caption">Your reserve protects your cash minimum or the essential expenses due within this window, whichever is higher.</p></section>'+
 '<section class="setting-block"><h3>Personal forecasts</h3><label class="check"><input type="checkbox" name="learning" '+(data.learning!==false?"checked":"")+'> Learn from my recorded activity</label><p class="caption">The personal model runs in this browser.</p></section>'+
 '<details class="detail backup-options"><summary>Backups and workspace</summary><p class="caption">'+
 (demoOnly?"Demo changes are temporary and never reach your account.":vault?"Your ledger syncs to your private account.":"Your ledger is saved in this browser.")+
 ' Backups are not encrypted. Keep them private.</p><div class="actions"><button class="btn" type="button" id="export">Export backup</button><button class="btn" type="button" id="import">Import backup</button></div>'+
 '<button class="text-btn danger-action" type="button" id="new">Start blank</button></details><p class="caption"><a href="https://chatgpt.com/share/6b11e1cc-e46c-83e8-9564-bdfaa5166bed" target="_blank" rel="noopener">Forecast research</a></p>';
}
function showSettings(){
 dialog("Settings",settingsForm(),async f=>{
  const next={...data,opening:money(cents(read(f,"opening"),true)),baseDate:read(f,"baseDate"),floor:moneyField(f,"floor"),buffer:moneyField(f,"buffer"),reserveDays:Number(read(f,"days")),savingsGoal:moneyField(f,"savingsGoal",true)||"0",learning:f.has("learning")};
  await save(next);notice("Settings saved.");
 },"","Save settings");
 $("export").onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="debtpilot-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);};
 if(demoOnly){
  $("import").disabled=true;$("import").title="Backup import is unavailable in the demo.";
  $("new").textContent="Reset demo";$("new").onclick=()=>{try{switchDemo(demoCase);diag.close();notice("Demo reset.");}catch(e){error(e);}};
  return;
 }
 $("import").onclick=()=>{const pick=document.createElement("input");pick.type="file";pick.accept=".json,application/json";pick.onchange=async()=>{try{const file=pick.files?.[0];if(!file)return;if(file.size>2e6)throw new Error("Backup is too large.");const v=JSON.parse(await file.text());actual(v,today);if(!confirm(vault?"Replace the ledger in your DebtPilot account with this backup?":"Replace the ledger in this browser with this backup?"))return;clearPaydaySnapshots();await save(v);diag.close();notice("Backup imported.");}catch(e){error(e);}};pick.click();};
 $("new").onclick=async()=>{try{if(confirm(vault?"Erase the ledger in your DebtPilot account and start blank? Export a backup first.":"Erase the ledger in this browser and start blank? Export a backup first.")){clearPaydaySnapshots();await save(blank());diag.close();notice("Blank workspace created.");}}catch(e){error(e);}};
}
function loanForm(id){
 const existing=data.loans.find(l=>l.id===id), l=existing??loanDefault();
 const locked=!!existing&&data.entries.some(e=>e.loanId===id&&e.kind!=="reversal");
 const original=fld("Original amount","original",l.original,"text",'inputmode="decimal"');
 const core=locked?"<p class='caption'>Opening balances are locked after activity is posted. Record lender interest, a fee or a reversal in Activity instead of rewriting history.</p>":"";
 const more='<details class="detail"><summary>Settlement, fees and rate changes</summary><div class="controls">'+amt("Late fee","lateFee",l.lateFee)+amt("Early settlement fee","earlyFee",l.earlyFee)+
 amt("Verified payoff quote (optional)","quote",l.quote)+fld("Quote valid through","quoteDate",l.quoteDate,"date")+fld("Effective date for a new rate","rateDate","","date")+amt("New rate (%)","newRate","")+
 '<label class="check wide"><input name="partial" type="checkbox" '+(l.partial?"checked":"")+'> Allow partial extra repayments</label></div><p class="caption">A flat or unverified loan needs a verified lender quote for early settlement. An entry here is not a payment.</p></details>';
 dialog(existing?"Edit loan":"Add loan",core+'<div class="controls">'+fld("Loan name","name",l.name,"text",'required maxlength="60"')+sel("Loan type","type",{"Personal":"Personal","Bank":"Bank","Credit card":"Credit card","Friend / family":"Friend / family","Lease":"Lease","Other":"Other"},l.type)+
 original+(locked?"":amt("Opening principal","principal",l.principal)+amt("Opening accrued interest","interest",l.interest)+amt("Opening lender fees","fees",l.fees))+
 sel("Interest method","method",method,l.method)+amt("Rate (%) · monthly or annual above","rate",l.rate)+fld("Monthly interest anchor","anchor",l.anchor,"date")+
 amt("Monthly minimum","minimum",l.minimum)+fld("First minimum due","due",l.due,"date")+fld("Hard settlement deadline","deadline",l.deadline,"date")+
 sel("Personal priority","priority",{1:"1 · Low",2:"2 · Flexible",3:"3 · Normal",4:"4 · High",5:"5 · Urgent"},l.priority)+fld("Priority reason","reason",l.reason,"text",'maxlength="100"')+'</div>'+more,async f=>{
  const rateDate=read(f,"rateDate"),newRate=read(f,"newRate");
  let rateChanges=[...l.rateChanges??[]];if(rateDate||newRate){if(!rateDate||!newRate)throw new Error("Specify both the new rate and effective date.");rateChanges=rateChanges.filter(x=>x.date!==rateDate);rateChanges.push({date:rateDate,rate:newRate});}
  const next={...l,name:read(f,"name"),type:read(f,"type"),original:moneyField(f,"original"),
   principal:locked?l.principal:moneyField(f,"principal"),interest:locked?l.interest:moneyField(f,"interest"),fees:locked?l.fees:moneyField(f,"fees"),method:read(f,"method"),rate:read(f,"rate")||"0",anchor:read(f,"anchor"),minimum:moneyField(f,"minimum"),due:read(f,"due"),deadline:read(f,"deadline"),priority:Number(read(f,"priority")),reason:read(f,"reason"),lateFee:moneyField(f,"lateFee"),earlyFee:moneyField(f,"earlyFee"),partial:f.has("partial"),quote:moneyField(f,"quote",true),quoteDate:read(f,"quoteDate"),rateChanges};
  if(cents(next.minimum)>0n&&!next.due)throw new Error("Enter a due date for the monthly minimum.");
  if(next.method==="monthly"&&!next.anchor)throw new Error("Enter the lender’s monthly interest anchor.");
  const copy=structuredClone(data);copy.loans=existing?copy.loans.map(x=>x.id===id?next:x):[...copy.loans,next];await save(copy);notice("Loan saved; forecast updated.");
 },existing?'<button class="btn" type="button" id="archive">'+(l.archived?"Restore":"Archive settled loan")+"</button>":"");
 if(existing)$("archive").onclick=async()=>{try{const x=financial.live.get(id);if(!l.archived&&x.p+x.i+x.f>0n)throw new Error("Only settled loans can be archived. Record the actual payment first.");await save({...data,loans:data.loans.map(q=>q.id===id?{...q,archived:!q.archived}:q)});diag.close();notice(l.archived?"Loan restored.":"Settled loan archived.");}catch(e){error(e);}};
}
function scheduledForm(id){
 const x=data.scheduled.find(e=>e.id===id)??{id:uid(),name:"",kind:"salary",amount:"0",date:today,repeat:false,category:"",canceled:false};
 dialog(id?"Edit scheduled income or bill":"Schedule income or a bill",'<div class="controls">'+fld("Name","name",x.name,"text",'required maxlength="60"')+sel("Type","kind",kinds,x.kind)+amt("Amount (Rs.)","amount",x.amount)+fld("First forecast date","date",x.date,"date","required")+fld("Category","category",x.category,"text",'maxlength="42"')+sel("Repeating salary rule","payrollRule",{"date":"Same day of month (clamped)","month-end":"Last calendar day","last-weekday":"Last Mon–Fri (no holiday adjustment)"},x.payrollRule??"date")+
 '<label class="check"><input type="checkbox" name="repeat" '+(x.repeat?"checked":"")+'> Repeat monthly</label><label class="check wide"><input type="checkbox" name="canceled" '+(x.canceled?"checked":"")+'> Cancel future occurrences</label></div>',async f=>{
  const y={...x,name:read(f,"name"),kind:read(f,"kind"),amount:moneyField(f,"amount"),date:read(f,"date"),category:read(f,"category"),repeat:f.has("repeat"),canceled:f.has("canceled"),payrollRule:read(f,"payrollRule")};
  await save({...data,scheduled:id?data.scheduled.map(v=>v.id===id?y:v):[...data.scheduled,y]});notice("Schedule saved.");
 });
}
function addEntry(pre={}){
 const ready=readyOccurrences(data,today);
 const binding={"":"Not linked",...Object.fromEntries(ready.map(x=>[x.id+"|"+x.date,x.name+" · "+fd(x.date)]))};
 const loanOptions={"":"Choose a loan",...Object.fromEntries(data.loans.filter(x=>!x.archived).map(x=>[x.id,x.name]))};
 const ek={...entries};delete ek.reversal;
 const title={expense:"Add expense",income:"Add income",payment:"Record payment"}[pre.kind]??"Record activity";
 dialog(title,'<div class="controls entry-fields">'+
 sel("Type","kind",ek,pre.kind??"expense")+amt("Amount (Rs.)","amount",pre.amount??"")+
 fld("Description","name",pre.name??"","text",'required maxlength="70"')+fld("Date","date",today,"date",'required max="'+today+'"')+
 sel("Loan","loanId",loanOptions,pre.loanId??"")+
 '</div><details class="detail entry-options"><summary>More details</summary><div class="controls">'+fld("Category","category",pre.category??"","text",'maxlength="42"')+
 sel("Expense type","spendType",{"":"Unclassified","flexible":"Flexible · e.g. dining, shopping","essential":"Essential"},pre.spendType??"")+
 fld("Minimum due date","minimumDate",pre.minimumDate??"","date")+sel("Match a scheduled item","linked",binding,pre.linked??"")+
 '</div></details><p class="caption">Record payments after they happen. DebtPilot never sends money.</p>',async f=>{
  const kind=read(f,"kind"),linked=read(f,"linked");const [scheduledId,scheduledDate]=linked.split("|");
  if(linked&&!["income","expense"].includes(kind))throw new Error("Only an actual receipt or expense can match that schedule.");
  const match=ready.find(x=>linked===x.id+"|"+x.date);
  if(match&&((["salary","confirmed","uncertain"].includes(match.kind))!==(kind==="income")))throw new Error("Choose a matching income or an expense type.");
  const loanId=read(f,"loanId"), minimumDate=read(f,"minimumDate");
  if(minimumDate&&kind!=="payment")throw new Error("Only loan payments can match a minimum.");
  const e={id:uid(),date:read(f,"date"),kind,name:read(f,"name"),amount:moneyField(f,"amount"),category:read(f,"category"),spendType:kind==="expense"?(read(f,"spendType")||undefined):undefined,loanId:loanId||undefined,scheduledId:scheduledId||undefined,scheduledDate:scheduledDate||minimumDate||undefined};
  await save({...data,entries:[...data.entries,e]});notice("Activity saved.");
 },"","Save activity");
 const form=$("form");
 const syncEntryFields=()=>{
  const kind=form.elements.kind.value;
  const usesLoan=["payment","interest","fee"].includes(kind);
  const conditions={loanId:usesLoan,spendType:kind==="expense",minimumDate:kind==="payment",linked:!usesLoan};
  for(const [name,visible] of Object.entries(conditions)){
   const field=form.elements[name];
   field.disabled=!visible;
   field.closest("label").hidden=!visible;
  }
  form.elements.loanId.required=usesLoan;
 };
 form.elements.kind.addEventListener("change",syncEntryFields);
 syncEntryFields();
}

function reverseEntry(id){
 const e=data.entries.find(e=>e.id===id);if(!e)return;
 dialog("Reverse this entry?",'<p class="caption">'+h(e.name)+" · "+h(fmt(e.amount))+". The original stays in Activity. Only its financial effect is removed.</p>",async()=>{
  const r={id:uid(),date:today,kind:"reversal",name:"Reversal: "+e.name,amount:e.amount,reversalOf:e.id};
  await save({...data,entries:[...data.entries,r]});notice("Entry reversed.");
 });
}
const rowIcon={"↓":"M12 3v17m-6-6 6 6 6-6","↑":"M12 21V4m-6 6 6-6 6 6","↗":"M6 18 18 6m-7 0h7v7","▣":"M3 6h18v12H3z M3 10h18","·":"M5 12h14"};
function row(icon,title,sub,amount,cl=""){
 return '<div class="row"><span class="tile '+cl+'" aria-hidden="true"><svg class="ico" viewBox="0 0 24 24"><path d="'+(rowIcon[icon]||rowIcon["·"])+'"/></svg>'+'</span><div><strong>'+h(title)+'</strong><small>'+h(sub)+'</small></div>'+amount+'</div>';
}
const am=(v,c="")=>'<strong class="amount '+c+'">'+h(fmt(v))+'</strong>';
const head=(t,p)=>'<section class="intro"><p class="eyebrow">DebtPilot workspace</p><h1>'+t+'</h1><p>'+p+'</p></section>';
const quickEntry=()=>'<section class="quick-entry" aria-label="Quick entry"><h2>Quick entry</h2><div class="quick-actions">'+btn("entry:expense","＋ Expense","primary")+btn("entry:income","＋ Income")+btn("entry:payment","＋ Payment")+'</div></section>';
function home(){
 const open=[...financial.live.values()].reduce((a,x)=>a+x.p+x.i+x.f,0n);
 const original=data.loans.reduce((a,l)=>a+cents(l.original),0n), pct=original>0n?Math.max(0,Math.min(100,Number((original-open)*100n/original))):0;
 const now=base.points[0], mo=today.slice(0,7);
 const spent=financial.eligible.filter(x=>x.kind==="expense"&&x.date.startsWith(mo)).reduce((a,x)=>a+cents(x.amount),0n);
 const planRows=base.payments.filter(p=>p.kind==="required"||p.date!==today||cents(base.safeNow)>0n).slice(0,5).map(p=>row(p.kind==="required"?"▣":"↗",p.name,fd(p.date)+" · "+p.reason,am(p.amount))).join("");
 const conflict=base.issues.find(i=>i.code==="reserve"||i.code==="minimum"||i.code==="deadline");
 const label=data.sample?"Fictional demo · LKR":vault?"Private account · LKR":"This browser · LKR";
 return '<section class="intro dashboard-intro"><p class="eyebrow">Cash flow overview</p><h1>Your money plan</h1><p>Keep cash for what’s due, then see what you can safely repay.</p></section>'+
 '<div class="dashboard-grid"><section class="hero debt-hero"><div class="debt-copy"><p class="eyebrow">'+h(label)+(localOK?"":" · storage unavailable")+'</p><h2>Debt progress</h2><div class="hero-facts"><div><span>Outstanding debt</span><strong>'+h(fmt(money(open)))+'</strong></div><div><span>Estimated debt-free</span><strong>'+h(base.feasibleDate?fd(base.feasibleDate):"Not yet projected")+'</strong></div></div></div>'+
 '<div class="payoff-ring" role="progressbar" aria-label="Estimated debt progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><svg viewBox="0 0 112 112" aria-hidden="true"><defs><linearGradient id="debt-ring" x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#ffc2f8"/><stop offset="1" stop-color="#a069ff"/></linearGradient></defs><circle class="ring-track" cx="56" cy="56" r="47"/>'+(pct?'<circle class="ring-value" cx="56" cy="56" r="47" pathLength="100" stroke-dasharray="'+pct+' 100"/>':'')+'</svg><div><strong>'+pct+'%</strong><span>paid off</span></div></div></section>'+
 '<section class="cash-summary" aria-label="Cash available and safe extra"><div><p class="eyebrow">Available cash</p><div class="cash-total">'+h(fmt(base.open))+'</div><p class="caption">Safe extra today <strong>'+h(fmt(base.safeNow))+'</strong></p></div><button class="orb-action" type="button" data-action="entry:expense" aria-label="Record expense"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></section></div>'+
 quickEntry()+
 '<div class="metrics home-metrics">'+[["Expenses recorded this month",fmt(money(spent))],["Protected cash",fmt(now.reserve)]].map(([a,b])=>'<div class="metric"><span>'+h(a)+'</span><strong>'+h(b)+'</strong></div>').join("")+'</div>'+
 '<div class="payday-link"><p>'+ (payView.next?'Next scheduled salary: <strong>'+h(fd(payView.next.date))+'</strong>':'Set up a salary date to forecast payday.')+'</p><a class="btn" href="#forecast">Open Payday Forecast <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M9 6h9v9"/></svg></a></div>'+
 (conflict?'<p class="alert">'+h(conflict.name)+" · "+h(fd(conflict.date))+" · short by "+h(fmt(conflict.amount))+". Review the forecast before adding an extra payment.</p>":"")+
 '<section class="section"><h2>Next payments</h2><p class="caption">Recommendations only. Actual balances change when you record a payment.</p>'+(planRows||'<p class="empty">No upcoming payments found. Check income, loan terms and minimum dates.</p>')+'</section>';
}
function loans(){
 const rows=[...financial.live.values()].sort((a,b)=>Number(!!a.loan.archived)-Number(!!b.loan.archived)).map(x=>{
  const l=x.loan, outstanding=x.p+x.i+x.f;
  return '<details class="detail loan-card"><summary><span class="loan-label">'+h(l.name)+(l.archived?' <small>Archived</small>':'')+'</span><span class="loan-total">'+h(fmt(money(outstanding)))+'</span></summary>'+
   '<p class="caption">'+h(l.type)+' · '+h(method[l.method])+' · Personal priority '+l.priority+(l.reason?' · '+h(l.reason):'')+'</p>'+
   '<p class="caption">Principal '+h(fmt(money(x.p)))+' · Interest '+h(fmt(money(x.i)))+' · Fees '+h(fmt(money(x.f)))+'</p>'+
   '<p class="caption">Minimum '+h(fmt(l.minimum))+(l.due?' · first due '+h(fd(l.due)):'')+(l.deadline?' · hard deadline '+h(fd(l.deadline)):'')+'</p><div class="actions">'+
   btn("loan:"+l.id,"Edit loan")+(!l.archived&&outstanding>0n?btn("pay:"+l.id,"Record payment","primary"):"")+'</div></details>';
 }).join("");
 return head("Loans","Keep lender terms and actual balances in one place.")+btn("loan","+ Add loan","primary full")+'<section class="section"><h2>Loan master</h2>'+(rows||'<p class="empty">Add a loan to set its terms, minimums and priority.</p>')+'</section>';
}
function activity(){
 let prev="";
 const actualRows=[...data.entries].reverse().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>{
  const header=e.date!==prev?'<div class="dayhead">'+h(fd(e.date))+'</div>':"";prev=e.date;
  const voided=financial.reversed.has(e.id), c=e.kind==="expense"?"warm":"";
  return header+row(e.kind==="income"?"↓":e.kind==="payment"?"▣":e.kind==="expense"?"↑":"·",e.name,entries[e.kind]+(e.category?' · '+e.category:'')+(e.spendType?' · '+e.spendType:'')+(voided?" · Reversed":""),am(e.amount,e.kind==="income"?"income":""),c)+(!voided&&e.kind!=="reversal"?link("reverse:"+e.id,"Reverse entry"):"");
 }).join("");
 const schedules=data.scheduled.map(x=>row(x.kind==="essential"||x.kind==="flexible"?"↑":"↓",x.name,kinds[x.kind]+(x.repeat?" · Monthly":" · One-off")+" · "+fd(x.date)+(x.canceled?" · Canceled":""),am(x.amount))+
 link("schedule:"+x.id,"Edit schedule")).join("");
 const occurrences=readyOccurrences(data,today).slice(0,6).map(x=>link("received:"+x.id+"|"+x.date,"Record "+x.name+" · "+fd(x.date))).join("");
 const selected=financial.eligible.filter(x=>x.date.startsWith(today.slice(0,7)));
 const sumKind=k=>fmt(money(selected.filter(e=>e.kind===k).reduce((n,x)=>n+cents(x.amount),0n)));
 return head("Activity","Your income, expenses and payments.")+'<div class="actions">'+btn("schedule","Schedule income or bill")+'</div>'+quickEntry()+
 '<section class="section"><h2>This month</h2><div class="metrics">'+["income","expense","payment"].map(k=>'<div class="metric"><span>'+h(entries[k])+'</span><strong>'+h(sumKind(k))+'</strong></div>').join("")+'</div></section>'+
 (occurrences?'<section class="section"><h2>Due to record</h2>'+occurrences+'</section>':"")+
 '<section class="section"><h2>Actual entries</h2>'+(actualRows||'<p class="empty">No posted activity yet.</p>')+'</section><section class="section"><h2>Scheduled cash flow</h2>'+
 (schedules||'<p class="empty">Add a fixed salary, estimated project payment or repeating expense.</p>')+'</section>';
}
function chart(points,type,goal){
 const last=Math.min(points.length-1,Math.max(92,points.findIndex(p=>p.date>=goal)+30));
 const list=points.slice(0,last+1), values=list.map(p=>Number(p[type])),floor=list.map(p=>Number(p.reserve)),lo=Math.min(0,...values),hi=Math.max(1,...values,...(type==="low"?floor:[]));
 const x=i=>42+i/Math.max(list.length-1,1)*301, y=n=>131-(n-lo)/(hi-lo)*115;
 const path=xs=>xs.map((v,i)=>(i?"L":"M")+x(i).toFixed(1)+","+y(v).toFixed(1)).join(" ");
 let grid="",labels="";
 for(let i=0;i<=4;i++){const n=lo+(hi-lo)*i/4,yy=y(n);grid+='<line class="grid" x1="42" x2="343" y1="'+yy+'" y2="'+yy+'"/>';labels+='<text x="39" y="'+(yy+3)+'" text-anchor="end">'+h(Math.round(n/1000)+"k")+'</text>';}
 [0,Math.floor(last/3),Math.floor(2*last/3),last].forEach((idx,j)=>{const date=list[idx].date, short=new Intl.DateTimeFormat("en-GB",{month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));labels+='<text x="'+x(idx)+'" y="149" text-anchor="'+(j===0?"start":j===3?"end":"middle")+'">'+h(short)+'</text>';});
 const ps=path(values), fill=ps+" L "+x(last)+",131 L 42,131 Z";
 return '<svg viewBox="0 0 350 157" role="img" aria-label="'+(type==="low"?"Lowest projected cash and protected reserve":"Projected outstanding debt")+'" class="chart">'+grid+'<path class="area" d="'+fill+'"/><path class="curve" d="'+ps+'"/>'+(type==="low"?'<path class="floor" d="'+path(floor)+'"/>':'')+labels+'</svg>';
}
const snapshotId="debtpilot-payday-snapshot-v1";
const clearPaydaySnapshots=()=>{if(demoOnly)return;try{localStorage.removeItem(snapshotId);}catch{}};
const readSnapshots=()=>{if(demoOnly)return [];try{const a=JSON.parse(localStorage.getItem(snapshotId)||"[]");return Array.isArray(a)?a.filter(q=>q&&typeof q.date==="string"&&typeof q.payday==="string"&&typeof q.currentLow==="string"&&typeof q.extra==="string"):[];}catch{return [];}};
function savePaydaySnapshot(){
 if(demoOnly)return;
 if(vault||data.sample||!payView.next)return;
 try{
  const prior=readSnapshots();
  if(prior.some(x=>x.date===today))return;
  localStorage.setItem(snapshotId,JSON.stringify([...prior,{date:today,payday:payView.next.date,currentLow:payView.current.points.at(-1).low,extra:base.safeNow}].slice(-90)));
 }catch{}
}
const paydayPoint=(q,d)=>q.points.find(x=>x.date===d);
function payDetail(day){
 const {current,recommendation,reserveGuard}=payView;
 const c=paydayPoint(current,day), r=paydayPoint(recommendation,day), s=paydayPoint(reserveGuard,day);
 const stressOnly=paydayStress&&!c;
 const items=[...new Set(stressOnly?(reserveGuard.reasons[day]||[]):[...(current.reasons[day]||[]),...(recommendation.reasons[day]||[])])];
 const balances=[c&&"Current low "+fmt(c.low),r&&"Draft low "+fmt(r.low),s&&paydayStress&&"Stress low "+fmt(s.low)].filter(Boolean);
 return '<p>'+h(balances.join(" · "))+'</p>'+(items.length?'<ul>'+items.map(x=>'<li>'+h(x)+'</li>').join("")+'</ul>':'<p>No dated income or obligations in this view.</p>');
}
function paydayChart(v){
 const from=v.history[0].date, end=paydayStress?v.stressEnd:v.end;
 const day=(s)=>Date.parse(s+"T00:00:00Z")/86400000, span=Math.max(1,day(end)-day(from));
 const assets=[
  [v.history.map(p=>[p.date,Number(p.cash)]),"actual"],
  [[[today,Number(v.current.open)],...v.current.points.flatMap(p=>[[p.date,Number(p.low)],[p.date,Number(p.cash)]])],"current"],
  [[[today,Number(v.recommendation.open)],...v.recommendation.points.flatMap(p=>[[p.date,Number(p.low)],[p.date,Number(p.cash)]])],"recommended"],
  [v.current.points.map(p=>[p.date,Number(p.reserve)]),"reserve"],
 ];
 if(paydayStress)assets.push([[[today,Number(v.reserveGuard.open)],...v.reserveGuard.points.flatMap(p=>[[p.date,Number(p.low)],[p.date,Number(p.cash)]])],"stress"]);
 const values=assets.flatMap(([xs])=>xs.map(x=>x[1])), low=Math.min(0,...values),high=Math.max(1,...values);
 const X=s=>51+(day(s)-day(from))*293/span, Y=n=>137-(n-low)/(high-low)*110;
 const path=xs=>xs.map(([d,n],i)=>(i?'H':'M')+X(d).toFixed(1)+(i?'V':',')+Y(n).toFixed(1)).join(' ');
 const labels=[0,1,2,3].map(j=>{const n=low+(high-low)*j/3;const yy=Y(n).toFixed(1);return '<line class="grid" x1="51" y1="'+yy+'" x2="344" y2="'+yy+'"/><text x="47" y="'+(Number(yy)+3)+'" text-anchor="end">'+h(new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1}).format(n))+'</text>';}).join("");
 const marker=(date,name)=>'<line class="pay-marker" x1="'+X(date)+'" x2="'+X(date)+'" y1="25" y2="137"/><text x="'+Math.min(340,Math.max(55,X(date)))+'" y="'+(date===today?12:23)+'" text-anchor="'+(X(date)>310?'end':'middle')+'">'+name+'</text>';
 return '<svg viewBox="0 0 350 160" role="img" aria-label="Daily cash balance: posted actuals, current path, recommended draft, and cash floor'+(paydayStress?', with a stress scenario':'')+'" class="chart payday-chart">'+labels+assets.map(([xs,cls])=>'<path class="pay-'+cls+'" d="'+path(xs)+'"/>').join("")+marker(today,"Today")+(v.next?marker(v.next.date,"Payday"):"")+
 '<text x="51" y="153">'+h(fd(from))+'</text><text x="344" y="153" text-anchor="end">'+h(fd(end))+'</text></svg>';
}
function renderPayday(){
 const v=payView,t=v.trained, now=v.safetyIssue;
 const all=(paydayStress?v.reserveGuard:v.current).points, dates=all.map(p=>p.date);
 const first=v.current.issues.find(i=>i.code==="reserve"||i.code==="minimum"||i.code==="deadline");
 const day=dates.includes(paydayDay)?paydayDay:(first?.date||v.next?.date||v.end);
 paydayDay=day;
 const recent=data.sample||vault?undefined:readSnapshots().filter(x=>x.date!==today).at(-1);
 const nextAction=!v.next?"Schedule a fixed salary to check the next payday. Extra payments stay at zero until then.":
  now?"Hold extra payments. "+now.name+" falls short by "+fmt(now.amount)+" on "+fd(now.date)+" in the stress test.":
  cents(base.safeNow)>0n?"The plan found up to "+fmt(base.safeNow)+" for extra repayments today. Review the loan and lender terms first.":
  "No extra payment is recommended today. Keep cash available for essentials and loan minimums.";
 const model=!t.enabled?"Off":data.sample?"Sample data excluded":t.active?"Learning from your posted activity":"Collecting activity · conservative fallback";
 return '<section class="section payday" id="payday"><div class="pay-header"><div><h2>Payday Forecast</h2><p class="caption">'+(v.next?h(v.next.name)+' · '+h(fmt(v.next.amount))+' · '+h(fd(v.next.date)):'No upcoming salary in the next 60 days')+'</p></div><label class="check pay-toggle"><input type="checkbox" id="pay-stress" '+(paydayStress?'checked':'')+'> Stress test</label></div>'+
 '<div class="pay-legend"><span class="l-actual">Actual</span><span class="l-current">Current path</span><span class="l-recommended">Recommended draft</span><span class="l-reserve">Safe zone floor</span>'+(paydayStress?'<span class="l-stress">Stress</span>':'')+'</div>'+paydayChart(v)+
 '<div class="metrics"><div class="metric"><span>Safe extra today</span><strong>'+h(fmt(base.safeNow))+'</strong></div><div class="metric"><span>Current low on payday'+(!v.next?' horizon':'')+'</span><strong>'+h(fmt(v.current.points.at(-1).low))+'</strong></div>'+
 '<div class="metric"><span>First current-path risk</span><strong>'+h(fd(first?.date))+'</strong></div><div class="metric"><span>Savings target (not the cash floor)</span><strong>'+(cents(data.savingsGoal||"0")?h(fmt(data.savingsGoal)):"Not set")+'</strong></div></div>'+
 '<p class="'+(now?"alert":"good")+'"><strong>Next action</strong> · '+h(nextAction)+'</p>'+
 '<p class="caption">Draft tests a '+h(config.reduceFlex)+'% cut to flexible spending. No project money is spendable before it posts. Stress assumes no draft cuts, delays salary by '+h(v.draftDelay)+' days, and uses the larger of your buffer, entered shock, or learned spending swing. Same-day bills are assumed to clear before unposted income.</p>'+
 '<label class="pay-select">Inspect a date<select id="pay-day">'+dates.map(x=>'<option value="'+h(x)+'" '+(x===day?'selected':'')+'>'+h(fd(x))+'</option>').join("")+'</select></label><div id="pay-detail" class="pay-detail">'+payDetail(day)+'</div>'+
 '<details class="detail"><summary>Personal model · '+h(model)+'</summary><p class="caption">'+h(t.observedWeeks)+' logged weeks · '+h(t.days)+' flexible-spending days · '+h(t.salaryReports)+' linked salary receipts. It recalculates when you log or reverse activity. Flexible estimates start after 3 finished logged weeks and 8 logged days; salary-delay estimates start after 3 linked receipts. Unlogged days are not treated as observed zero-spend days.</p>'+
 (t.active?'<p class="caption">Typical unlinked flexible spend: '+h(fmt(t.weekly))+' per logged week. Learned stress uplift: '+h(fmt(t.shock))+'. These are estimates from what you log, not guarantees.</p>':'')+
 '<p class="caption">For spending, choose Flexible or Essential when recording an expense. Link salary deposits to their scheduled occurrence so the model can learn timing. The model cannot lower the cash floor, skip essentials or skip minimums. Turn learning off in Settings.</p></details>'+
 (recent?'<p class="caption">Previous forecast saved '+h(fd(recent.date))+': estimated '+h(fmt(recent.currentLow))+' low on '+h(fd(recent.payday))+' · suggested extra '+h(fmt(recent.extra))+'.</p>':'')+'</section>';
}

function forecast(){
 const q=current, conditional=config.scenario!=="conservative";
 const budget=conditional?"Conditional forecast. Unreceived project income is never safe to spend today.":"Conservative income includes fixed salary only; posted receipts are already in your cash.";
 const options=[1,3,6,12,24,36].map(n=>'<button class="btn" type="button" data-action="goal:'+n+'" aria-pressed="'+(config.goal===n&&!config.custom)+'">'+n+'m</button>').join("");
 const cs=["conservative","expected","optimistic"].map(x=>'<button class="btn" type="button" data-action="scenario:'+x+'" aria-pressed="'+(config.scenario===x)+'">'+h(x[0].toUpperCase()+x.slice(1))+'</button>').join("");
 const rows=q.months.slice(0,36).map((m,i)=>'<details class="detail"><summary>'+h(m.month)+' · '+h(fmt(m.amount))+'</summary>'+m.loans.map(l=>row("▣",l.name,"Required and extra payments",am(l.amount))).join("")+
 '<p class="caption">Dates and amounts</p>'+q.payments.filter(p=>p.date.startsWith(m.month)).map(p=>'<p class="caption">'+h(fd(p.date))+' · '+h(p.name)+' · '+h(fmt(p.amount))+' · '+h(p.reason)+'</p>').join("")+'</details>').join("");
 const notable=q.issues.filter((x,i,arr)=>x.code!=="reserve"||arr.findIndex(y=>y.code==="reserve")===i).slice(0,7);
 let alerts=notable.map(x=>'<p class="alert">'+h(x.code==="terms"?"Unverified loan terms":x.code==="minimum"?"Required payment shortfall":x.code==="deadline"?"Hard deadline missed":"Reserve shortfall")+' · '+h(x.name)+' · '+h(fd(x.date))+(x.code==="terms"?"":" · "+h(fmt(x.amount)))+'</p>').join("");
 const compare=config.salaryDelay||config.projectDelay||cents(config.extraShock)||config.scenario!=="conservative"||config.approveCuts;
 return head("Forecast","See how you could become debt-free, without spending the reserve.")+renderPayday()+
 '<section class="section"><h2>Target timeline</h2><div class="choice">'+options+'</div><div class="controls section">'+fld("1–36 months","goal-input",config.goal,"number",'min="1" max="36"')+
 fld("Or custom target date","target-input",config.custom,"date",'min="'+today+'" max="'+monthShift(today,36)+'"')+
 sel("Repayment mode","planning-mode",{conservative:"Conservative",balanced:"Balanced",accelerated:"Accelerated",deadline:"Target deadline",recovery:"Recovery · stop extras"},config.mode)+
 sel("Loan order","strategy",{adaptive:"SADO adaptive",avalanche:"Highest cost",snowball:"Smallest balance",manual:"Manual priority"},config.strategy)+'</div></section>'+
 '<section class="section"><h2>Income scenarios</h2><div class="choice scenarios">'+cs+'</div><p class="caption">'+h(budget)+'</p></section>'+
 '<details class="detail"><summary>What if salary is late or a bill is higher?</summary><form id="what-form"><div class="controls">'+fld("Salary delay (days)","salaryDelay",config.salaryDelay,"number",'min="0" max="180"')+
 fld("Project delay (days)","projectDelay",config.projectDelay,"number",'min="0" max="180"')+amt("One-off extra expense in 3 days","extraShock",config.extraShock)+
 fld("Flexible spending reduction (%)","reduceFlex",config.reduceFlex,"number",'min="0" max="100"')+'<label class="check wide"><input name="approveCuts" type="checkbox" '+(config.approveCuts?"checked":"")+'> Allow these cuts in Accelerated simulation only</label></div><div class="actions"><button class="btn primary" type="submit">Test scenario</button>'+btn("resetwhat","Reset scenario")+'</div><p class="caption">This does not change your records.</p></form></details>'+
 '<div class="'+(q.status==="TARGET_FEASIBLE"?"good":"alert")+'"><strong>'+h(risk[q.status])+'</strong><br>Target '+h(fd(q.goal))+' · Earliest feasible found '+h(fd(q.feasibleDate))+(q.gap?'<br>An extra '+h(fmt(q.gap.amount))+' on '+h(fd(q.gap.date))+' made this target feasible in a test. This is not a minimum.':"")+
 (compare?'<br>Baseline '+h(fd(base.feasibleDate))+' · Draft '+h(fd(q.feasibleDate)):'')+'</div>'+
 '<div class="metrics">'+[["Lowest forecast cash",fmt(q.minCash)],["Remaining at target",fmt(q.targetDebt)],["Forecast interest",fmt(q.totalInterest)],["Forecast lender fees",fmt(q.totalFees)]].map(([a,b])=>'<div class="metric"><span>'+h(a)+'</span><strong>'+h(b)+'</strong></div>').join("")+'</div>'+alerts+
 '<div class="forecast-grid"><section class="section"><h2>Projected debt</h2>'+chart(q.points,"debt",q.goal)+'</section><section class="section"><h2>Cash safety</h2>'+chart(q.points,"low",q.goal)+'<p class="caption">Dashed line = protected cash. Chart shows daily lows.</p></section></div>'+
 '<section class="section"><h2>Month-by-month payments</h2><p class="caption">Strategy: '+h(q.publishedStrategy)+'. Expand a month to see loan allocations.</p>'+(rows||'<p class="empty">No repayments found in this forecast.</p>')+'</section>'+
 '<section class="section"><h2>Strategy comparison</h2><table class="smalltable"><thead><tr><th>Strategy</th><th>Projected payoff</th><th>Interest + fees</th></tr></thead><tbody>'+
 q.alternatives.map(a=>'<tr class="'+(a.strategy===q.publishedStrategy?"highlight":"")+'"><td>'+h(a.strategy)+'</td><td>'+h(a.safe?fd(a.date):"Not safe")+'</td><td>'+h(fmt(a.cost))+'</td></tr>').join("")+'</tbody></table><p class="caption">Bounded rule-based comparison. It does not prove every possible plan infeasible.</p></section>';
}
const demoBanner=()=>'<section class="demo-mode" aria-label="Demo controls"><p><strong>Demo mode · Sign-in paused</strong><br>Fictional data only. Edits reset when you reload or switch scenarios.</p>'+
 '<label>Demo scenario<select id="demo-scenario">'+opts(demoCases,demoCase)+'</select></label></section>';
function switchDemo(id){
 if(!Object.hasOwn(demoCases,id))return;
 const next=demoData(id);
 actual(next,today);
 demoCase=id;data=next;config={...defaults};paydayDay="";paydayStress=false;
 refresh();render();
}
function render(){
 $("product").dataset.view=view;
 $("nav").innerHTML=TABS.map(([id,t,icon])=>'<a href="#'+id+'" '+(id===view?'aria-current="page"':'')+'><span class="nav-icon"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg></span><span>'+t+'</span></a>').join("");
 $("main").innerHTML=(demoOnly?demoBanner():"")+({home,loans,activity,forecast}[view])()+'<p class="footer">'+(demoOnly?'Demo data only':vault?'Private signed-in workspace':'Browser-local workspace')+' · estimates only · no bank connection or automatic payments. · '+h($("release-version").textContent)+'</p>';
 if(demoOnly)$("demo-scenario").onchange=e=>{try{switchDemo(e.target.value);$("demo-scenario").focus({preventScroll:true});}catch(err){notice(err.message);}};

 if(view==="forecast"){
  $("pay-day").onchange=e=>{paydayDay=e.target.value;$("pay-detail").innerHTML=payDetail(paydayDay);};
  $("pay-stress").onchange=e=>{paydayStress=e.target.checked;render();$("pay-stress").focus({preventScroll:true});};
  const f=$("what-form");f.onsubmit=ev=>{ev.preventDefault();try{const v=new FormData(f);applyConfig({salaryDelay:Number(read(v,"salaryDelay")),projectDelay:Number(read(v,"projectDelay")),reduceFlex:Number(read(v,"reduceFlex")),extraShock:moneyField(v,"extraShock"),approveCuts:v.has("approveCuts")});$("what-form").parentElement.open=true;}catch(e){notice(e.message);}};
  for(const [n,k,number] of [["goal-input","goal",true],["target-input","custom",false],["planning-mode","mode",false],["strategy","strategy",false]]){
   document.querySelector('[name="'+n+'"]').onchange=e=>{try{applyConfig({...(k==="goal"?{custom:""}:{}),[k]:number?Number(e.target.value):e.target.value});}catch(x){notice(x.message);render();}};
  }
 }
}
function applyConfig(part){const prior=config;config={...prior,...part};try{refresh();render();}catch(e){config=prior;refresh();throw e;}}
function route(){const hash=location.hash.slice(1);view=TABS.some(x=>x[0]===hash)?hash:"home";refresh();render();window.scrollTo(0,0);}
window.addEventListener("hashchange",route);
$("main").addEventListener("click",ev=>{
 const key=ev.target.closest("[data-action]")?.dataset.action;if(!key)return;
 const [a,...rest]=key.split(":"),id=rest.join(":");
 try{
  if(a==="entry")addEntry({kind:id||"expense"});
  if(a==="loan")loanForm(id);
  if(a==="schedule")scheduledForm(id);
  if(a==="reverse")reverseEntry(id);
  if(a==="pay"){const l=data.loans.find(x=>x.id===id);if(l)addEntry({kind:"payment",loanId:id,name:l.name+" repayment"});}
  if(a==="received"){
   const r=readyOccurrences(data,today).find(x=>id===x.id+"|"+x.date);
   if(r)addEntry({kind:["salary","confirmed","uncertain"].includes(r.kind)?"income":"expense",name:r.name,amount:r.amount,category:r.category,linked:id});
  }
  if(a==="goal")applyConfig({goal:Number(id),custom:""});
  if(a==="scenario")applyConfig({scenario:id});
  if(a==="resetwhat")applyConfig({salaryDelay:0,projectDelay:0,extraShock:"0",approveCuts:false});
 }catch(e){notice(e.message);}
});
route();
if(!vault&&!demoOnly&&"serviceWorker" in navigator&&(location.protocol==="https:"||["localhost","127.0.0.1"].includes(location.hostname)))navigator.serviceWorker.register("./sw.js").catch(()=>{});
