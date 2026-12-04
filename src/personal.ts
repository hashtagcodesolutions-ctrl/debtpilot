import {actual,cents,money,shift,scheduledDates,cashWindow} from "./engine.ts";
import type {Data, Settings} from "./types.ts";

const dayMs=86400000;
const diff=(a:string,b:string)=>Math.round((Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/dayMs);
const max=(a:bigint,b:bigint)=>a>b?a:b;
const min=(a:bigint,b:bigint)=>a<b?a:b;
const q=(a:bigint[],f:number)=>[...a].sort((x,y)=>x===y?0:x<y?-1:1)[Math.max(0,Math.ceil(a.length*f)-1)]??0n;
const monday=(date:string)=>shift(date,-((new Date(date+"T00:00:00Z").getUTCDay()+6)%7));

/** Trained locally from posted, non-reversed records. No demo data, no network, no unposted estimates. */
export function trainPersonal(data:Data,today:string){
 const enabled=data.learning!==false;
 const expenses=new Map<string,bigint>(), days=new Set<string>(), closedDays=new Set<string>(), salary:bigint[]=[];
 const weekNow=monday(today), earliest=shift(weekNow,-84);
 if(enabled&&!data.sample){
  const schedules=new Map(data.scheduled.map(x=>[x.id,x]));
  for(const e of actual(data,today).eligible){
   if(e.kind==="expense"&&!e.scheduledId&&e.spendType==="flexible"&&e.date>=earliest&&e.date<today){
    days.add(e.date);
    const week=monday(e.date);
    if(week<weekNow){closedDays.add(e.date);expenses.set(week,(expenses.get(week)??0n)+cents(e.amount));}
   }
   if(e.kind==="income"&&e.scheduledId&&e.scheduledDate&&schedules.get(e.scheduledId)?.kind==="salary"&&e.date>=shift(today,-365)){
    salary.push(BigInt(Math.min(180,Math.max(0,diff(e.date,e.scheduledDate)))));
   }
  }
 }
 const weekly=[...expenses.values()];
 const active=weekly.length>=3&&closedDays.size>=8;
 const typical=active?q(weekly,.5):0n;
 return {enabled,active,observedWeeks:weekly.length,days:days.size,salaryReports:salary.length,
  weekly:money(typical),daily:money((typical+6n)/7n),shock:money(active?max(0n,q(weekly,.9)-typical):0n),
  delay:salary.length>=3?Number(q(salary,.9)):0};
}

export function payday(data:Data,today:string,o:Settings){
 const trained=trainPersonal(data,today), ss=actual(data,today);
 const posted=new Set(ss.eligible.filter(e=>e.scheduledId&&e.scheduledDate).map(e=>e.scheduledId+"|"+e.scheduledDate));
 const upcoming=data.scheduled.filter(f=>f.kind==="salary"&&!f.canceled)
  .flatMap(f=>scheduledDates(f,today,shift(today,60)).filter(date=>!posted.has(f.id+"|"+date))
   .map(date=>({date,name:f.name,amount:f.amount}))).sort((a,b)=>a.date.localeCompare(b.date));
 const next=upcoming[0]??null;
 const end=next?.date??shift(today,30);
 const draftDelay=Math.max(3,trained.delay,o.salaryDelay);
 // The detailed chart covers the next pay cycle; longer delays are withheld from extra payments.
 const stressEnd=next?shift(next.date,Math.min(35,draftDelay)):end;
 const plain={...o,mode:"recovery",scenario:"conservative",salaryDelay:0,projectDelay:0,extraShock:"0",approveCuts:false,adaptiveDailyFlex:"0"} as const;
 const current=cashWindow(data,today,end,{...plain,adaptiveDailyFlex:trained.daily});
 const proposed={...plain,mode:"accelerated",reduceFlex:o.reduceFlex,approveCuts:true} as const;
 // The draft removes only user-labelled flexible costs; no minimums or essentials are moved.
 const cut=cents(trained.daily)*BigInt(100-o.reduceFlex)/100n;
 const reserveGuard=cashWindow(data,today,stressEnd,{...plain,
  salaryDelay:draftDelay,extraShock:money(max(max(cents(trained.shock),cents(o.extraShock)),cents(data.buffer))),
  adaptiveDailyFlex:trained.daily});
 const safetyIssue=reserveGuard.issues.find(x=>x.code==="reserve"||x.code==="minimum"||x.code==="deadline");
 const slack=reserveGuard.points.reduce((a,p)=>min(a,cents(p.low,true)-cents(p.reserve)),ss.cash);
 const limit=!next||draftDelay>35||safetyIssue?0n:max(0n,slack);
 const cap=o.mode==="recovery"?0n:limit;
 const draftSettings={...proposed,mode:o.mode==="recovery"?"recovery" as const:"accelerated" as const,strategy:o.strategy,adaptiveDailyFlex:money(cut),extraTodayLimit:money(cap)};
 const recommendation=cashWindow(data,today,end,draftSettings,true);
 const recommendedFirst=recommendation.issues.find(x=>x.code==="reserve"||x.code==="minimum"||x.code==="deadline");
 const actualRows=ss.eligible.filter(e=>["income","payment","expense"].includes(e.kind));
 const from=data.baseDate>shift(today,-21)?data.baseDate:shift(today,-21);
 let cash=cents(data.opening,true);
 const change=(e:typeof actualRows[number])=>cents(e.amount)*(e.kind==="income"?1n:-1n);
 for(const e of actualRows)if(e.date<from)cash+=change(e);
 const history:{date:string;cash:string}[]=[{date:from,cash:money(cash)}];
 const daily=new Map<string,bigint>();for(const e of actualRows)if(e.date>=from)daily.set(e.date,(daily.get(e.date)??0n)+change(e));
 for(let d=from;d<=today;d=shift(d,1)){cash+=daily.get(d)??0n;history.push({date:d,cash:money(cash)});}
 return {trained,next,end,stressEnd,draftDelay,current,recommendation,draftSettings,reserveGuard,history,safetyIssue,recommendedFirst,limit:money(cap)};
}
