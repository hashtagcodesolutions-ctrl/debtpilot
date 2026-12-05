import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const markup=readFileSync(new URL("../web/index.html",import.meta.url),"utf8");
const bootstrap=readFileSync(new URL("../web/cloud-bootstrap.js",import.meta.url),"utf8").replace(/^import .*;$/gm,"");
const origin="https://debtpilot.example";
const request={preventDefault(){}};
function mount({user=null, owner=false, logoutError=null, pageOrigin=origin, signIn=null, load=null,demoOnly=false}={}){
 const elements=new Map(Array.from(markup.matchAll(/<[^>]+ id="([^"]+)"[^>]*>/g),([tag,id])=>[id,{hidden:/\bhidden\b/.test(tag),value:"",textContent:"",disabled:false,focus(){},append(){}}]));
 const calls=[];
 const client={
  auth:{async getUser(){return {data:{user}}},onAuthStateChange(){},
   async signInWithPassword(p){calls.push(["signin",p]);return signIn?signIn():{data:{session:{user}}}},
   async signOut(){calls.push(["signout"]);return {error:logoutError}}},
  async rpc(name){calls.push([name]);return {data:owner}},
  from(){calls.push(["ledger"]);return {select(){return {eq(){return {async maybeSingle(){return load?load():{data:null}}}}}}}}};
 const document={getElementById:id=>elements.get(id),createElement:()=>({})};
 const location={origin:pageOrigin,href:pageOrigin+"/",pathname:"/",replace:x=>calls.push(["navigate",x])};
 const context={createClient:()=>{if(demoOnly)throw Error("Demo mode opened Supabase");return client},deployment:{url:"x",key:"y",origin,version:"test",demoOnly},document,location,history:{},URL,URLSearchParams,TextEncoder,window:{},Blob};
 const source=bootstrap.replaceAll('await import("./app.js");','await Promise.resolve();').replace(/^start\(\)/m,"globalThis.ready=start()");
 runInNewContext(source,context);
 return {elements,calls,ready:context.ready};
}
test("owner sign-in has no self-service registration or anonymous entry",async()=>{
 const {elements:e,calls,ready}=mount();
 await ready;
 assert.equal(e.get("password-login").hidden,false);
 assert.equal(e.has("auth-mode"),false);
 assert.equal(e.get("product").hidden,true);
 e.get("auth-email").value="owner@example.com";
 e.get("password").value="123";
 await e.get("password-login").onsubmit(request);
 assert.deepEqual(calls,[]);
 e.get("password").value="testing-only-54-N";
 await e.get("password-login").onsubmit(request);
 assert.equal(calls[0][0],"signin");
 assert.equal(calls[0][1].email,"owner@example.com");
 assert.equal(e.get("password").value,"");
});

test("only the confirmed named owner can load data; log out hides it",async()=>{
 const member={id:"identity",email_confirmed_at:"date",is_anonymous:false};
 for (const u of [mount({user:member}),mount({user:{...member,is_anonymous:true},owner:true}),mount({user:{...member,email_confirmed_at:null},owner:true})]){
  await u.ready;
  assert.deepEqual(u.calls,[["debtpilot_is_owner"],["signout"]]);
  assert.equal(u.elements.get("product").hidden,true);
 }
 const p=mount({user:member,owner:true});
 await p.ready;
 assert.equal(p.elements.get("product").hidden,false);
 assert.equal(p.elements.get("sign-out").hidden,false);
 await p.elements.get("sign-out").onclick();
 assert.equal(p.elements.get("product").hidden,true);
 assert.deepEqual(p.calls,[["debtpilot_is_owner"],["ledger"],["signout"],["navigate","/"]]);
});
test("preview origins cannot launch sign-up, login, or workspace loading", async()=>{
 const {elements,calls,ready}=mount({pageOrigin:"https://preview.example"});
 await ready;
 assert.equal(elements.get("password-login").hidden,true);
 assert.equal(elements.get("product").hidden,true);
 assert.deepEqual(calls,[]);
});

test("sign-in shows both progress stages, prevents duplicate submission and opens in place",async()=>{
 const member={id:"identity",email_confirmed_at:"date",is_anonymous:false};
 const auth=Promise.withResolvers(), ledger=Promise.withResolvers(), loading=Promise.withResolvers();
 const {elements:e,calls,ready}=mount({owner:true, signIn:()=>auth.promise,load:()=>{loading.resolve();return ledger.promise}});
 await ready;
 e.get("auth-email").value="owner@example.com";
 e.get("password").value="testing-only-54-N";
 const result=e.get("password-login").onsubmit(request);
 assert.equal(e.get("password-submit").disabled,true);
 assert.equal(e.get("password-progress").hidden,false);
 await e.get("password-login").onsubmit(request);
 assert.equal(calls.length,1);
 auth.resolve({data:{user:member,session:{user:member}}});
 await loading.promise;
 assert.equal(e.get("auth-progress").hidden,false);
 assert.match(e.get("auth-status").textContent,/Loading your private workspace/);
 assert.equal(e.get("product").hidden,true);
 ledger.resolve({data:null});
 await result;
 assert.equal(e.get("product").hidden,false);
 assert.equal(e.get("auth-gate").hidden,true);
 assert.equal(e.get("password").value,"");
 assert.deepEqual(calls.map(x=>x[0]),["signin","debtpilot_is_owner","ledger"]);
});

test("incorrect credentials stop the spinner and can be retried",async()=>{
 const {elements:e,calls,ready}=mount({signIn:()=>({error:{status:400}})});
 await ready;
 e.get("password").value="testing-only-54-N";
 await e.get("password-login").onsubmit(request);
 assert.equal(e.get("password-submit").disabled,false);
 assert.equal(e.get("password-progress").hidden,true);
 assert.equal(e.get("password-login").hidden,false);
 assert.equal(e.get("password").value,"");
 assert.match(e.get("auth-status").textContent,/Email or password is incorrect/);
 assert.deepEqual(calls.map(x=>x[0]),["signin"]);
});

test("demo mode opens the app before initializing Supabase",async()=>{
 const {elements:e,calls,ready}=mount({demoOnly:true});
 await ready;
 assert.equal(e.get("product").hidden,false);
 assert.equal(e.get("auth-gate").hidden,true);
 assert.equal(e.get("sign-out").hidden,true);
 assert.deepEqual(calls,[]);
});
test("demo mode is not enabled on the wrong origin",async()=>{
 const {elements:e,calls,ready}=mount({demoOnly:true,pageOrigin:"https://preview.example"});
 await ready;
 assert.equal(e.get("product").hidden,true);
 assert.deepEqual(calls,[]);
});
