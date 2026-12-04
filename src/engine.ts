import type {Data, Entry, Loan, Settings, Scheduled} from "./types.ts";
const DAY=86400000;
const RATE=100000000n;
const max=(a:bigint,b:bigint)=>a>b?a:b;
const min=(a:bigint,b:bigint)=>a<b?a:b;
const plus=(a:bigint)=>max(a,0n);
const total=(a:bigint[])=>a.reduce((x,y)=>x+y,0n);
const by=(a:string,b:string)=>a===b?0:a<b?-1:1;
const keyOrder=(a:bigint,b:bigint)=>a===b?0:a>b?-1:1;
export function cents(s:string,neg=false):bigint{
 if(typeof s!=="string"||!/^-?\d{1,14}(\.\d{1,2})?$/.test(s)||(!neg&&s.startsWith("-")))throw new Error("Enter a valid amount with up to two decimal places.");
 const [w,f=""]=(s.startsWith("-")?s.slice(1):s).split(".");
 return (BigInt(w)*100n+BigInt(f.padEnd(2,"0")))*(s.startsWith("-")?-1n:1n);
}
export function money(n:bigint):string{const v=n<0n?-n:n;return (n<0n?"-":"")+(v/100n)+"."+(v%100n).toString().padStart(2,"0");}
function pct(s:string):bigint{
 if(typeof s!=="string"||!/^\d{1,3}(\.\d{1,6})?$/.test(s))throw new Error("Enter an explicit interest percentage (up to six decimals).");
 const [a,b=""]=s.split(".");return BigInt(a)*1000000n+BigInt(b.padEnd(6,"0"));
}
function d(s:string){const t=Date.parse(s+"T00:00:00Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(t)||iso(t)!==s)throw new Error("Invalid date: "+s);return t;}
const iso=(n:number)=>new Date(n).toISOString().slice(0,10);
export const shift=(s:string,n:number)=>iso(d(s)+n*DAY);
export function monthShift(s:string,n:number){
 const original=new Date(d(s));const x=new Date(Date.UTC(original.getUTCFullYear(),original.getUTCMonth()+n+1,0));
 x.setUTCDate(Math.min(x.getUTCDate(),original.getUTCDate()));return x.toISOString().slice(0,10);
}
export function scheduledDates(f:Scheduled,start:string,end:string){
 if(!f.repeat||f.kind!=="salary"||!f.payrollRule||f.payrollRule==="date")return monthlyDue(f.date,start,end,f.repeat);
 const dates:string[]=[];
 const month=f.date.slice(0,7)+"-01";
 for(let i=0;i<400;i++){
  let date=shift(monthShift(month,i+1),-1);
  if(f.payrollRule==="last-weekday"){
   const weekday=new Date(d(date)).getUTCDay();
   if(weekday===0)date=shift(date,-2);
   else if(weekday===6)date=shift(date,-1);
  }
  if(date>end)break;
  if(date>=f.date&&date>=start)dates.push(date);
 }
 return dates;
}
const valid=(xs:{id:string}[])=>xs.length===new Set(xs.map(x=>x.id)).size&&xs.every(x=>typeof x.id==="string"&&x.id.length>0);
const positive=(s:string)=>{const n=cents(s);if(n===0n)throw new Error("Amount must be above zero.");return n;};
const kindValues=["salary","confirmed","uncertain","essential","flexible"];
type LState={loan:Loan;p:bigint;i:bigint;f:bigint;sub:bigint;paid:boolean};
const owing=(l:LState)=>l.p+l.i+l.f;
const monthlyDue=(base:string,start:string,end:string,repeat:boolean)=>{
 const dates:string[]=[];
 for(let i=0;i<400;i++){
  const date=monthShift(base,i);
  if(date>end)break;
  if(date>=start)dates.push(date);
  if(!repeat)break;
 }
 return dates;
};
function assertData(s:Data,today:string){
 if(s.version!==1||!Array.isArray(s.loans)||!Array.isArray(s.scheduled)||!Array.isArray(s.entries))throw new Error("Unsupported backup format.");
 if(d(s.baseDate)>d(today))throw new Error("Opening date is in the future.");
 if(d(today)-d(s.baseDate)>3650*DAY)throw new Error("Opening date must be within the last ten years.");
 if(s.loans.length>75||s.entries.length>3000||s.scheduled.length>200||!valid(s.loans)||!valid(s.entries)||!valid(s.scheduled))throw new Error("Invalid or duplicate records, or file is too large.");
 cents(s.opening,true);cents(s.floor);cents(s.buffer);if(s.savingsGoal!==undefined)cents(s.savingsGoal);
 if(!Number.isSafeInteger(s.reserveDays)||s.reserveDays<0||s.reserveDays>60)throw new Error("Dynamic reserve days must be 0 to 60.");
 for(const l of s.loans){
  if(!l.name?.trim()||!["none","monthly","daily","flat","unknown"].includes(l.method)||!Number.isInteger(l.priority)||l.priority<1||l.priority>5)throw new Error("Invalid loan details: "+l.name);
  for(const a of [l.original,l.principal,l.interest,l.fees,l.minimum,l.earlyFee,l.lateFee])cents(a);
  if(["monthly","daily"].includes(l.method))pct(l.rate);
  if(l.anchor)d(l.anchor);if(l.due)d(l.due);if(l.deadline)d(l.deadline);
  if(l.quote){positive(l.quote);d(l.quoteDate);}
  if(l.rateChanges){if(new Set(l.rateChanges.map(x=>x.date)).size!==l.rateChanges.length)throw new Error("Duplicate interest effective date");for(const ch of l.rateChanges){d(ch.date);pct(ch.rate);}}
 }
 for(const t of s.scheduled){d(t.date);positive(t.amount);if(!t.name?.trim()||!kindValues.includes(t.kind))throw new Error("Invalid scheduled entry.");}
 for(const t of s.entries){d(t.date);if(t.date<s.baseDate||t.date>today)throw new Error("Actual activity must be between opening date and today.");if(!["income","expense","payment","interest","fee","reversal"].includes(t.kind)||!t.name?.trim())throw new Error("Invalid activity.");positive(t.amount);}
}
function payParts(l:LState,value:bigint){
 const fee=min(value,l.f),interest=min(value-fee,l.i),principal=min(value-fee-interest,l.p);
 l.f-=fee;l.i-=interest;l.p-=principal;l.paid=owing(l)===0n&&l.loan.method!=="unknown"&&l.loan.method!=="flat";
 return {fee,interest,principal};
}
type Options={eligible:Entry[]; reversed:Set<string>};
function normalizedEntries(entries:Entry[]):Options{
 const lookup=new Map(entries.map(e=>[e.id,e]));
 const reversed=new Set<string>();
 for(const r of entries)if(r.kind==="reversal"){
  const t=lookup.get(r.reversalOf??"");
  if(!t||t.kind==="reversal"||reversed.has(t.id)||r.date<t.date||t.amount!==r.amount)throw new Error("Invalid or duplicate reversal: "+r.name);
  reversed.add(t.id);
 }
 const eligible=entries.filter(e=>e.kind!=="reversal"&&!reversed.has(e.id));
 const marks=eligible.filter(e=>e.scheduledId).map(e=>e.scheduledId+"|"+e.scheduledDate);
 if(new Set(marks).size!==marks.length)throw new Error("This occurrence has already been recorded.");
 return {eligible,reversed};
}
export function actual(s:Data,today:string){
 assertData(s,today);
 const {eligible,reversed}=normalizedEntries(s.entries);
 const live=new Map<string,LState>(s.loans.map(loan=>[loan.id,{loan,p:cents(loan.principal),i:cents(loan.interest),f:cents(loan.fees),paid:false,sub:0n}]));
 for(const l of live.values())l.paid=owing(l)===0n;
 let cash=cents(s.opening,true);
 for(const e of eligible.sort((a,b)=>by(a.date,b.date)||s.entries.indexOf(a)-s.entries.indexOf(b))){
  const a=cents(e.amount);const l=live.get(e.loanId??"");
  if(e.kind==="income"){cash+=a;continue;}if(e.kind==="expense"){cash-=a;continue;}
  if(!l)throw new Error("Loan activity needs a valid loan.");
  if(e.kind==="payment"){
   if(a>owing(l))throw new Error("Payment exceeds the recorded balance of "+l.loan.name+". Record verified charges first.");
   payParts(l,a);if(owing(l)===0n)l.paid=true;cash-=a;
  }else if(e.kind==="interest"){l.i+=a;l.paid=false;}else if(e.kind==="fee"){l.f+=a;l.paid=false;}
 }
 return {cash,live,eligible,reversed};
}
type Flow={id:string;kind:Scheduled["kind"]|"shock"|"funding";amount:bigint;date:string;name:string};
type Pay={date:string;id:string;name:string;amount:string;principal:string;interest:string;fee:string;reason:string;kind:"required"|"extra"|"settlement"};
type Issue={date:string;code:"reserve"|"minimum"|"deadline"|"terms"|"data";amount:string;name:string};
function validateSettings(o:Settings,today:string){
 if(!Number.isSafeInteger(o.goal)||o.goal<1||o.goal>36)throw new Error("Target must be 1–36 months.");
 const goal=o.custom||monthShift(today,o.goal);if(d(goal)<d(today)||d(goal)>d(monthShift(today,36)))throw new Error("Target date must be within the next 36 months.");
 if(!["conservative","balanced","accelerated","deadline","recovery"].includes(o.mode)||!["adaptive","avalanche","snowball","manual"].includes(o.strategy)||!["conservative","expected","optimistic"].includes(o.scenario))throw new Error("Invalid plan mode.");
 for(const v of [o.salaryDelay,o.projectDelay])if(!Number.isInteger(v)||v<0||v>180)throw new Error("Delay must be 0–180 days.");
 if(!Number.isInteger(o.reduceFlex)||o.reduceFlex<0||o.reduceFlex>100)throw new Error("Reduction should be 0–100%.");
 cents(o.extraShock);if(o.extraTodayLimit!==undefined)cents(o.extraTodayLimit);if(o.adaptiveDailyFlex!==undefined)cents(o.adaptiveDailyFlex);return goal;
}
const active=(s:ReturnType<typeof actual>)=>[...s.live.values()].filter(l=>!l.loan.archived||owing(l)>0n);
function applicableRate(l:Loan,date:string){
 const latest=(l.rateChanges??[]).filter(x=>x.date<=date).sort((a,b)=>by(a.date,b.date)).at(-1);
 return pct(latest?.rate??l.rate);
}
function anniversary(base:string,date:string){
 if(!base)return false;
 const a=new Date(d(base)),b=new Date(d(date));
 const i=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();
 return i>=0&&monthShift(base,i)===date;
}
function accrue(l:LState,date:string,today:string){
 if(l.paid||l.p===0n||date<=today)return 0n;
 if(l.loan.method==="monthly"&&anniversary(l.loan.anchor,date)){
  const charge=(l.p*applicableRate(l.loan,date)+RATE/2n)/RATE;l.i+=charge;return charge;
 }
 if(l.loan.method==="daily"){
  // ACT/365 fixed, accrued with precision and rounded on cumulative posting.
  const base=RATE*365n;
  l.sub+=l.p*applicableRate(l.loan,date);
  const posted=(l.sub+base/2n)/base;
  l.i+=posted;l.sub-=posted*base;return posted;
 }
 return 0n;
}
function quote(l:LState,date:string){
 return l.loan.quote&&date<=l.loan.quoteDate?cents(l.loan.quote):null;
}
function requiredRank(a:LState,b:LState){
 return by(a.loan.deadline||"~",b.loan.deadline||"~")||b.loan.priority-a.loan.priority||by(a.loan.id,b.loan.id);
}
function rank(a:LState,b:LState,o:Settings,date:string){
 const hard=by(a.loan.deadline||"~",b.loan.deadline||"~");if(hard)return hard;
 const ra=["monthly","daily"].includes(a.loan.method)?applicableRate(a.loan,date)*(a.loan.method==="monthly"?12n:1n):0n;
 const rb=["monthly","daily"].includes(b.loan.method)?applicableRate(b.loan,date)*(b.loan.method==="monthly"?12n:1n):0n;
 const weight=(l:LState,r:bigint)=>{
  const next=l.loan.due?monthlyDue(l.loan.due,date,shift(date,32),true)[0]:null;
  const days=next?Math.min(30,Math.max(0,Math.round((d(next)-d(date))/DAY))):30;
  const cost=min(1000n,r/30000n);
  const urgency=BigInt(30-days)*1000n/30n;
  const personal=BigInt(l.loan.priority-1)*250n;
  const relief=min(1000n,cents(l.loan.minimum)*10000n/max(1n,owing(l)));
  return 35n*cost+30n*urgency+20n*personal+15n*relief;
 };
 return (o.strategy==="manual"?b.loan.priority-a.loan.priority:o.strategy==="snowball"?keyOrder(owing(b),owing(a)):
  o.strategy==="avalanche"?keyOrder(ra,rb):keyOrder(weight(a,ra),weight(b,rb)))||requiredRank(a,b);
}
function flowList(s:Data,ss:ReturnType<typeof actual>,today:string,end:string,o:Settings,funding:bigint):Flow[]{
 const matched=new Set(ss.eligible.filter(e=>e.scheduledId&&e.scheduledDate).map(e=>e.scheduledId+"|"+e.scheduledDate));
 const h:Flow[]=[];
 for(const f of s.scheduled)if(!f.canceled){
  const delay=f.kind==="salary"?o.salaryDelay:["confirmed","uncertain"].includes(f.kind)?o.projectDelay:0;
  if(f.kind==="confirmed"&&o.scenario==="conservative")continue;
  if(f.kind==="uncertain"&&o.scenario!=="optimistic")continue;
  for(const date of scheduledDates(f,shift(today,-delay),end)){
   const when=shift(date,delay);
   if(when<today||when>end||matched.has(f.id+"|"+date))continue;
   const keep=f.kind==="flexible"&&o.mode==="accelerated"&&o.approveCuts?100-o.reduceFlex:100;
   h.push({id:f.id,kind:f.kind,date:when,name:f.name,amount:cents(f.amount)*BigInt(keep)/100n});
  }
 }
 const extraFlex=cents(o.adaptiveDailyFlex??"0");
 if(extraFlex>0n)for(let day=shift(today,1);day<=end;day=shift(day,1)){
  h.push({id:"adaptive-flex",kind:"flexible",date:day,name:"Estimated unlinked flexible spending",amount:extraFlex});
 }
 if(cents(o.extraShock)>0n)h.push({id:"shock",kind:"shock",date:shift(today,3),name:"What-if expense",amount:cents(o.extraShock)});
 if(funding>0n)h.push({id:"funding",kind:"funding",date:today,name:"Test opening-cash addition",amount:funding});
 return h;
}
type Model=ReturnType<typeof timeline>;
function timeline(s:Data,today:string,goal:string,end:string,o:Settings,auto:boolean,funding=0n,todayOnly=false){
 const reasons:Record<string,string[]>=Object.create(null);
 const ss=actual(s,today);const loans=active(ss).map(l=>({...l}));const flows=flowList(s,ss,today,end,o,funding);
 const fixedFloor=cents(s.floor), flex=cents(s.buffer);
 const byDate=new Map<string,Flow[]>();
 for(const f of flows){const row=byDate.get(f.date)??[];row.push(f);byDate.set(f.date,row);}
 const loanDue=new Map<string,LState[]>();
 const posted=new Map<string,bigint>();
 // Posted installments can be linked to their due date so they are never counted twice.
 for(const e of ss.eligible)if(e.kind==="payment"&&e.loanId&&e.scheduledDate){
  const key=e.loanId+"|"+e.scheduledDate;posted.set(key,(posted.get(key)??0n)+cents(e.amount));
 }
 for(const l of loans)if(l.loan.due&&cents(l.loan.minimum))for(const date of monthlyDue(l.loan.due,today,end,true)){
  const row=loanDue.get(date)??[];row.push(l);loanDue.set(date,row);
 }
 const open=ss.cash, points:{date:string;cash:string;low:string;debt:string;reserve:string}[]=[],payments:Pay[]=[],issues:Issue[]=[];
 const days=new Map<number,string>(), floors=new Map<string,bigint>(), dEnd=d(end);
 const essentialByDate=new Map<number,bigint>();
 for(const f of flows)if(f.kind==="essential"){const t=d(f.date);essentialByDate.set(t,(essentialByDate.get(t)??0n)+f.amount);}
 let reserveRolling=0n; const initial=d(today);
 for(let n=1;n<=s.reserveDays;n++)reserveRolling+=essentialByDate.get(initial+n*DAY)??0n;
 for(let t=initial;t<=dEnd;t+=DAY){
  const date=iso(t);days.set(t,date);floors.set(date,max(fixedFloor,reserveRolling));
  if(s.reserveDays)reserveRolling+=(essentialByDate.get(t+(s.reserveDays+1)*DAY)??0n)-(essentialByDate.get(t+DAY)??0n);
 }
 const floorAt=(date:string)=>floors.get(date)??fixedFloor;
 const realMonthlyCap=o.mode==="conservative"?flex+flex/2n:o.mode==="balanced"?flex:o.mode==="accelerated"?(o.approveCuts?flex*BigInt(100-o.reduceFlex)/100n:flex):0n;
 let cash=open,interest=0n,fees=0n,firstBreach:string|null=null,minCash=open,debtFree:string|null=null,atGoal=0n,atGoalClosed=false,conditional=0n,protectedOpening=0n, extraToday=0n;
 const starting=total(loans.map(owing)); const missing=new Set<string>();
 for(let ts=initial;ts<=dEnd;ts+=DAY){
  const date=days.get(ts)!, floor=floorAt(date);
  let low=cash;
  const see=()=>{low=min(cash,low);};
  const thisFlows=byDate.get(date)??[];
  reasons[date]=[...thisFlows.filter(f=>f.amount>0n&&f.kind!=="funding").map(f=>(["salary","confirmed","uncertain"].includes(f.kind)?"+ ":"− ")+money(f.amount)+" · "+f.name),
    ...(loanDue.get(date)??[]).filter(l=>!l.paid&&plus(cents(l.loan.minimum)-(posted.get(l.loan.id+"|"+date)??0n))>0n).map(l=>l.loan.name+" · minimum due")];
  for(const f of thisFlows.filter(f=>f.kind==="funding")){cash+=f.amount;low=cash;}
  for(const l of loans){
   interest+=accrue(l,date,today);
   if(!l.paid&&(["unknown","flat"].includes(l.loan.method)||(!l.loan.anchor&&l.loan.method==="monthly"))&&quote(l,date)===null)missing.add(l.loan.name);
  }
  for(const f of thisFlows.filter(f=>["essential","flexible","shock"].includes(f.kind))){cash-=f.amount;see();}
  const mark=(l:LState,value:bigint,kind:Pay["kind"],reason:string)=>{
   const p=payParts(l,value);cash-=value;see();
   payments.push({date,id:l.loan.id,name:l.loan.name,amount:money(value),principal:money(p.principal),interest:money(p.interest),fee:money(p.fee),kind,reason});
  };
  for(const l of (loanDue.get(date)??[]).sort(requiredRank)){
   if(l.paid)continue;
   const due=min(owing(l),plus(cents(l.loan.minimum)-(posted.get(l.loan.id+"|"+date)??0n)));
   if(!due)continue;
   // If mandatory minimum cannot be fully covered, record only an affordable prefix and flag the remainder.
   const permitted=min(due,plus(cash));
   if(permitted)mark(l,permitted,"required","Scheduled minimum");
   if(permitted<due){issues.push({date,code:"minimum",amount:money(due-permitted),name:l.loan.name});l.f+=cents(l.loan.lateFee);fees+=cents(l.loan.lateFee);}
  }
  // Unknown same-day times: obligations precede forecast receipts.
  const receipts=thisFlows.filter(f=>["salary","confirmed","uncertain"].includes(f.kind));
  for(const f of receipts){cash+=f.amount;see();if(f.kind!=="salary")conditional+=f.amount;}
  // Project receipts are eligible only for what-if analysis, never attached to the conservative plan.
  function capacity() {
   let cashFuture=cash;
   let slack=cash-floor-realMonthlyCap;
   for(let next=ts+DAY;next<=dEnd;next+=DAY){
    const nd=days.get(next)!, future=byDate.get(nd)??[];
    const due=total((loanDue.get(nd)??[]).filter(l=>!l.paid).map(l=>min(owing(l),plus(cents(l.loan.minimum)-(posted.get(l.loan.id+"|"+nd)??0n)))));
    cashFuture-=total(future.filter(f=>["essential","flexible","shock"].includes(f.kind)).map(f=>f.amount))+due;
    slack=min(slack,cashFuture-floorAt(nd)-realMonthlyCap);
    const futureReceipts=future.filter(f=>["salary","confirmed","uncertain"].includes(f.kind));
    cashFuture+=total(futureReceipts.map(f=>f.amount));
   }
   return plus(slack);
  }
  if(date===today&&loans.some(l=>!l.paid)){
   const actualAfterBills=cash-total(receipts.map(f=>f.amount));
   protectedOpening=min(plus(actualAfterBills-floor-realMonthlyCap),capacity());
   if(o.extraTodayLimit!==undefined)protectedOpening=min(protectedOpening,cents(o.extraTodayLimit));
  }
  const wantsPay=date===today||receipts.length>0||loans.some(l=>l.loan.deadline===date);
  if(wantsPay&&auto&&(!todayOnly||date===today)&&o.mode!=="recovery"&&low>=floor&&!issues.some(i=>i.code==="minimum"||i.code==="reserve")){
   for(const l of loans.filter(l=>!l.paid).sort((a,b)=>rank(a,b,o,date))){
    const usable=date===today?min(capacity(),plus(protectedOpening-extraToday)):capacity();
    if(!usable)break;
    const q=quote(l,date),special=["flat","unknown"].includes(l.loan.method)||(!l.loan.anchor&&l.loan.method==="monthly");
    if(special||!l.loan.partial){
     if(q===null||q>usable)continue;
     mark(l,q,"settlement","Entered lender settlement figure");l.p=0n;l.i=0n;l.f=0n;l.paid=true;missing.delete(l.loan.name);
     if(date===today)extraToday+=q;continue;
    }
    const fee=owing(l)+cents(l.loan.earlyFee)<=usable?cents(l.loan.earlyFee):0n;
    // An expensive early closure requires a truly urgent contractual deadline or stronger cost evidence.
    const annual=["monthly","daily"].includes(l.loan.method)?applicableRate(l.loan,date)*(l.loan.method==="monthly"?12n:1n):0n;
    const likelySaving=l.p*annual*BigInt(Math.max(0,Math.round((d(end)-ts)/DAY)))/(365n*RATE);
    if(fee>likelySaving&&(!l.loan.deadline||l.loan.deadline>date))continue;
    let value=min(usable,owing(l)+fee);
    if(cents(l.loan.earlyFee)>0n&&!fee&&value>=owing(l))value=plus(owing(l)-1n);
    if(value===0n)continue;
    l.f+=fee;fees+=fee;
    mark(l,value,fee?"settlement":"extra",l.loan.deadline?"Hard commitment "+l.loan.deadline:o.strategy==="snowball"?"Small balance / installment relief":o.strategy==="manual"?"Manual priority":"Cost, urgency and available cash");
    if(date===today)extraToday+=value;
   }
  }
  if(low<floor){if(!firstBreach)firstBreach=date;issues.push({date,code:"reserve",amount:money(floor-low),name:"Protected cash"});}
  for(const l of loans)if(!l.paid&&l.loan.deadline&&l.loan.deadline<=date&&(l.loan.deadline===date||date===today))issues.push({date,code:"deadline",name:l.loan.name,amount:money(owing(l))});
  minCash=min(minCash,low);
  const debt=total(loans.map(owing)),cleared=loans.every(l=>l.paid);
  if(cleared&&!debtFree)debtFree=date;
  if(date===goal){atGoal=debt;atGoalClosed=cleared;}
  points.push({date,cash:money(cash),low:money(low),debt:money(debt),reserve:money(floor)});
 }
 for(const name of missing)issues.push({date:today,code:"terms",name,amount:"0.00"});
 return {open:money(open),starting:money(starting),conditional:money(conditional),minCash:money(minCash),firstBreach,debtFree,targetDebt:money(atGoal),atGoalClosed,
  totalInterest:money(interest),totalFees:money(fees),safeNow:money(extraToday),points,payments,issues,reasons};
}
function safe(p:Model,goal?:string){return !p.issues.some(i=>(!goal||i.date<=goal)&&["reserve","minimum","deadline","terms"].includes(i.code));}
export function plan(s:Data,today:string,o:Settings,withGap=true){
 let goal=validateSettings(o,today),end=monthShift(today,36);
 if(goal>end)end=goal;
 const candidates=[...new Set([o.strategy,"adaptive","avalanche","snowball","manual"])] as Settings["strategy"][];
 const reports=(o.strategy==="adaptive"&&o.mode!=="recovery"?candidates:[o.strategy]).map(strategy=>({strategy,p:timeline(s,today,goal,end,{...o,strategy},true)}));
 reports.sort((a,b)=>Number(!safe(a.p))-Number(!safe(b.p))||
  Number(!a.p.atGoalClosed)-Number(!b.p.atGoalClosed)||
  by(a.p.debtFree??"~",b.p.debtFree??"~")||
  keyOrder(cents(b.p.totalInterest)+cents(b.p.totalFees),cents(a.p.totalInterest)+cents(a.p.totalFees)));
 const picked=reports[0],p=picked.p;
 const before=p.issues.filter(i=>i.date<=goal);
 const status=before.some(i=>i.code==="terms")?"UNVERIFIED_TERMS":p.atGoalClosed&&safe(p,goal)?"TARGET_FEASIBLE":before.some(i=>i.code==="minimum"||i.code==="deadline"||i.code==="reserve")?"CASH_OR_CONTRACT_CONFLICT":"TARGET_NOT_FOUND";
 let gap:null|{amount:string;date:string}=null;
 if(withGap&&o.scenario==="conservative"&&status!=="TARGET_FEASIBLE"&&status!=="UNVERIFIED_TERMS"&&o.mode!=="recovery"){
  const short=max(100n,cents(p.targetDebt)+total(before.filter(i=>i.code==="minimum").map(i=>cents(i.amount)))+before.reduce((n,i)=>i.code==="reserve"?max(n,cents(i.amount)):n,0n));
  for(const increment of [short,short*2n,short*4n]){
   const alt=timeline(s,today,goal,end,{...o,strategy:picked.strategy},true,increment);
   if(alt.atGoalClosed&&safe(alt,goal)){gap={amount:money(increment),date:today};break;}
  }
 }
 const months=new Map<string,{month:string;amount:bigint;loans:Map<string,bigint>}>();
 for(const x of p.payments){const key=x.date.slice(0,7),v=months.get(key)??{month:key,amount:0n,loans:new Map()};v.amount+=cents(x.amount);v.loans.set(x.name,(v.loans.get(x.name)??0n)+cents(x.amount));months.set(key,v);}
 return {...p,goal,status,gap,publishedStrategy:picked.strategy,feasibleDate:p.debtFree&&safe(p,p.debtFree)?p.debtFree:null,
  safeNow:o.scenario==="conservative"&&!p.firstBreach&&!p.issues.some(i=>i.code==="minimum"||i.code==="deadline")?p.safeNow:"0.00",
  months:[...months.values()].map(x=>({...x,amount:money(x.amount),loans:[...x.loans].map(([name,v])=>({name,amount:money(v)}))})),
  alternatives:reports.map(x=>({strategy:x.strategy,date:x.p.debtFree,cost:money(cents(x.p.totalFees)+cents(x.p.totalInterest)),safe:safe(x.p)}))};
}
export function cashWindow(s:Data,today:string,end:string,o:Settings,allowExtra=false){
 if(end<today||end>shift(today,100))throw new Error("Payday view must end within 100 days.");
 return timeline(s,today,end,end,o,allowExtra,0n,true);
}
export function readyOccurrences(s:Data,today:string){
 const a=actual(s,today);
 const seen=new Set(a.eligible.filter(e=>e.scheduledId).map(e=>e.scheduledId+"|"+e.scheduledDate));
 return s.scheduled.filter(e=>!e.canceled).flatMap(e=>scheduledDates(e,s.baseDate,today)
  .filter(date=>!seen.has(e.id+"|"+date)).map(date=>({ ...e,date}))).sort((a,b)=>by(b.date,a.date)).slice(0,30);
}
