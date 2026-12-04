import test from "node:test";
import assert from "node:assert/strict";
import {actual,cents,plan,scheduledDates} from "../src/engine.ts";
import {payday,trainPersonal} from "../src/personal.ts";
import type {Data, Entry, Scheduled, Settings} from "../src/types.ts";
const today="2026-12-04";
const salary:Scheduled={id:"pay",kind:"salary",date:"2026-07-01",name:"Salary",amount:"120000",repeat:true,category:"Salary",payrollRule:"month-end"};
const options:Settings={goal:3,custom:"",mode:"balanced",strategy:"adaptive",salaryDelay:0,projectDelay:0,scenario:"conservative",reduceFlex:25,extraShock:"0",approveCuts:false};
const base=():Data=>({version:1,baseDate:"2026-07-01",opening:"95000",floor:"30000",buffer:"0",reserveDays:0,loans:[],scheduled:[salary],entries:[],sample:false});
const expenses=():Entry[]=>["2026-11-02","2026-11-04","2026-11-06","2026-11-09","2026-11-11","2026-11-13","2026-11-16","2026-11-18","2026-11-20"].map((date,i)=>({id:"expense"+i,date,name:"Flex",kind:"expense",amount:i<6?"100":"300",spendType:"flexible"}));
test("month-end and last Mon–Fri payroll rules handle February and calendar rollover",()=>{
 assert.deepEqual(scheduledDates(salary,"2027-01-01","2027-03-31"),["2027-01-31","2027-02-28","2027-03-31"]);
 assert.deepEqual(scheduledDates({...salary,payrollRule:"last-weekday"},"2027-01-01","2027-03-31"),["2027-01-29","2027-02-26","2027-03-31"]);
});
test("cold start, opt-out and demo data never drive learning",()=>{
 const x=base();x.entries=expenses().slice(0,5);assert.equal(trainPersonal(x,today).active,false);
 x.entries=expenses();assert.equal(trainPersonal({...x,learning:false},today).daily,"0.00");assert.equal(trainPersonal({...x,sample:true},today).daily,"0.00");
});
test("closed weeks train a median and an upper recorded swing; reversals retrain",()=>{
 const x=base();x.entries=expenses();
 const t=trainPersonal(x,today);assert.equal(t.active,true);assert.equal(t.observedWeeks,3);assert.equal(t.weekly,"300.00");assert.equal(t.shock,"600.00");
 x.entries.push({id:"reverse",kind:"reversal",date:today,amount:"300",name:"Correction",reversalOf:"expense8"});
 assert.equal(trainPersonal(x,today).shock,"300.00");
});
test("linked expense does not train a second spending deduction",()=>{
 const x=base();x.entries=expenses().map((e,i)=>({...e,scheduledId:"bill",scheduledDate:e.date}));
 assert.equal(trainPersonal(x,today).daily,"0.00");
});
test("salary delay only learns from posted matched receipts, and only after three",()=>{
 const x=base();x.entries=["2026-08-31","2026-09-30","2026-10-31"].map((d,i)=>({id:"pay"+i,date:["2026-09-01","2026-10-04","2026-11-02"][i],scheduledDate:d,scheduledId:"pay",kind:"income",name:"Salary",amount:"120000"}));
 assert.equal(trainPersonal({...x,entries:x.entries.slice(0,2)},today).delay,0);assert.equal(trainPersonal(x,today).delay,4);
 assert.equal(payday(x,today,options).draftDelay,4);
});
test("personal cash view anchors in actuals and ignores unreceived projects",()=>{
 const x=base();x.entries=expenses();
 const next={id:"project",kind:"confirmed" as const,date:"2026-12-08",name:"Project",amount:"999999",repeat:false,category:"Projects"};
 const p=payday(x,today,options), b=payday({...x,scheduled:[...x.scheduled,next]},today,{...options,scenario:"optimistic"});
 assert.equal(cents(p.history.at(-1)!.cash,true),actual(x,today).cash);
 assert.equal(p.next?.date,"2026-12-31");assert.deepEqual(b.reserveGuard.points,p.reserveGuard.points);
});
test("95k sketch: current low 20k; 25k draft flex leaves 40k; stress vetoes extras without assuming cuts",()=>{
 const x=base();
 x.scheduled.push({id:"living",kind:"essential",date:"2026-12-11",name:"Bills/minimum illustration",amount:"30000",repeat:false,category:"Home"});
 x.scheduled.push({id:"flex",kind:"flexible",date:"2026-12-15",name:"Flexible",amount:"45000",repeat:false,category:"Lifestyle"});
 const p=payday(x,today,{...options,reduceFlex:44,extraShock:"15000"});
 assert.equal(p.current.points.at(-1)?.low,"20000.00");
 assert.equal(p.recommendation.points.at(-1)?.low,"39800.00");
 assert.equal(p.reserveGuard.points.at(-1)?.low,"5000.00");
 assert.equal(p.limit,"0.00");
 assert.equal(p.safetyIssue?.date,"2026-12-15");
});
test("no payroll event prevents extra-payment suggestion while missing income is investigated",()=>{
 const x=base();x.scheduled=[];
 const p=payday(x,today,options);assert.equal(p.limit,"0.00");assert.equal(p.next,null);
});
test("payday safety cap limits regular engine optional today, never minimums or floor",()=>{
 const x=base();x.opening="200000";
 x.loans=[{id:"loan",name:"Loan",type:"Personal",original:"20000",principal:"20000",interest:"0",fees:"0",method:"none",rate:"0",anchor:"",minimum:"1000",due:today,deadline:"",priority:3,reason:"",lateFee:"0",earlyFee:"0",partial:true,quote:"",quoteDate:""}];
 assert.ok(cents(plan(x,today,options,false).safeNow)>0n);
 const p=plan(x,today,{...options,extraTodayLimit:"0"},false);
 assert.equal(p.safeNow,"0.00");assert.equal(p.points[0].reserve,"30000.00");
 assert.equal(p.payments.find(y=>y.date===today)?.kind,"required");
 assert.equal(p.payments.find(y=>y.date===today)?.amount,"1000.00");
});
