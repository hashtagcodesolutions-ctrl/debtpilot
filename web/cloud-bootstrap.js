import {createClient} from "@supabase/supabase-js";
import {deployment} from "./deploy-config.js";
import {actual} from "./engine.js";

const shell=document.getElementById("product");
const gate=document.getElementById("auth-gate");
const status=document.getElementById("auth-status");
const login=document.getElementById("password-login");
const submit=document.getElementById("password-submit");
const email=document.getElementById("auth-email");
const password=document.getElementById("password");
const close=document.getElementById("sign-out");
const version=document.getElementById("release-version");
const progress=document.getElementById("auth-progress");
const buttonProgress=document.getElementById("password-progress");
const passwordLabel=document.getElementById("password-label");
const reload=document.getElementById("auth-retry");
version.textContent=deployment.version;
reload.onclick=()=>location.reload();

function hardHide(){
 shell.hidden=true;
 document.getElementById("main").textContent="";
 const dialog=document.getElementById("modal");
 if(dialog.open)dialog.close();
 gate.hidden=false;
}
function feedback(text,working=false){
 progress.hidden=!working;
 status.textContent=text;
}
function showGate(text,allowLogin=false,allowReload=false,working=false){
 hardHide();
 feedback(text,working);
 login.hidden=!allowLogin;
 reload.hidden=!allowReload;
}

async function start(){
 if(!deployment.origin||(!deployment.demoOnly&&(!deployment.url||!deployment.key))){
  showGate("This release is not connected to Supabase. No financial data can be entered.",false,false);
  return;
 }
 if(deployment.origin&&location.origin!==deployment.origin){
  showGate("Use the published DebtPilot address to sign in. Preview logins are disabled.");
  const a=document.createElement("a");a.textContent="Open published DebtPilot";a.href=deployment.origin+"/";status.append(" ",a);return;
 }
 if(deployment.demoOnly===true){
  showGate("Opening the demo…",false,false,true);
  window.releaseDemoMode=true;
  await import("./app.js");
  shell.hidden=false;gate.hidden=true;
  return;
 }
 const boundedFetch=(input,options={})=>{
  if(typeof AbortSignal.timeout!=="function"||typeof AbortSignal.any!=="function")return fetch(input,options);
  const deadline=AbortSignal.timeout(18000);
  return fetch(input,{...options,signal:options.signal?AbortSignal.any([options.signal,deadline]):deadline});
 };
 const client=createClient(deployment.url,deployment.key,{global:{fetch:boundedFetch},auth:{flowType:"pkce",detectSessionInUrl:false,persistSession:true,autoRefreshToken:true,storageKey:"debtpilot-owner-session-v1"}});
 let active="",revision=0,busy=false;
 let removed=false;
 login.onsubmit=async(event)=>{
  event.preventDefault();
  if(submit.disabled)return;
  const secret=password.value;
  if([...secret].length<12||new TextEncoder().encode(secret).length>72){
   feedback("Use your DebtPilot password with at least 12 characters.");
   password.focus();
   return;
  }
  submit.disabled=true;
  buttonProgress.hidden=false;
  passwordLabel.textContent="Signing in…";
  feedback("Checking your email and password…");
  try{
   const {data,error}=await client.auth.signInWithPassword({email:email.value.trim(),password:secret});
   if(error||!data?.session){
    feedback(error?.status===429?"Too many attempts. Wait a moment and try again.":error?.status===400||error?.status===401?"Email or password is incorrect.":"Sign-in is unavailable. Check your connection and try again.");
    return;
   }
   showGate("Verifying your access…",false,false,true);
   await openWorkspace(data.user??data.session.user);
  }catch{
   if(login.hidden)showGate("The workspace could not be opened securely. Reload to retry.",false,true);
   else feedback("Sign-in is unavailable. Try again.");
  }finally{
   password.value="";
   submit.disabled=false;
   buttonProgress.hidden=true;
   passwordLabel.textContent="Sign in";
  }
 };
 const signout=async()=>{
  active="";removed=true;window.releaseVault=undefined;
  showGate("Signing out…",false,false,true);
  const {error}=await client.auth.signOut({scope:"local"});
  if(error){
   showGate("The workspace is hidden. Sign-out could not be confirmed. Reconnect and retry.",false,false);
   reload.textContent="Retry sign-out";reload.hidden=false;reload.onclick=signout;
  }else location.replace(location.pathname);
 };
 close.onclick=signout;
 client.auth.onAuthStateChange((_event,session)=>{
  if(active&&session?.user?.id!==active){active="";removed=true;hardHide();location.reload();}
 });
 async function openWorkspace(user){
 if(!user?.id){showGate("Sign in to open your private workspace.",true);return;}
 feedback("Verifying your access…",true);
 const id=user.id;active=id;
 const grant=await client.rpc("debtpilot_is_owner");
 if(removed)return;
 if(grant.error){showGate("Could not verify owner access. No financial data was loaded.",false,true);return;}
 if(grant.data!==true||user.is_anonymous!==false||!user.email_confirmed_at){
  active="";
  await client.auth.signOut({scope:"local"});
  showGate("This account cannot open the DebtPilot workspace.",true);
  return;
 }
 feedback("Loading your private workspace…",true);
 const table=()=>client.from("debtpilot_workspaces");
 const loaded=await table().select("payload,revision").eq("user_id",id).maybeSingle();
 if(removed)return;
 if(loaded.error){showGate("We could not open your workspace. Nothing was overwritten.",false,true);return;}
 const initial=loaded.data?.payload??null;
 if(initial)actual(initial,new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
 revision=loaded.data?.revision??0;
 window.releaseVault=Object.freeze({
  initial,
  async save(payload){
   if(active!==id||removed)throw new Error("Sign in again before saving.");
   if(busy)throw new Error("A save is already running.");
   if(new Blob([JSON.stringify(payload)]).size>1950000)throw new Error("Workspace exceeds the save limit.");
   busy=true;
   try{
    const value={...payload,sample:false};
    const q=revision===0?await table().insert({user_id:id,payload:value,revision:1}).select("revision").single():
     await table().update({payload:value,revision:revision+1}).eq("user_id",id).eq("revision",revision).select("revision").maybeSingle();
    if(active!==id||removed)throw new Error("Sign in again before saving.");
    if(q.error?.code==="23505"||(!q.error&&!q.data))throw new Error("A newer version was saved elsewhere. Reload before trying again.");
    if(q.error)throw new Error("Could not save to your account. Your change was not applied here; retry or reload to check the last saved copy.");
    revision=q.data.revision;
   }finally{busy=false;}
  }
 });
 if(removed)return;
 await import("./app.js");
 if(removed)return;
 shell.hidden=false;gate.hidden=true;close.hidden=false;
 }
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user){showGate("Sign in to open your private workspace.",true);return;}
 await openWorkspace(user);
}
start().catch(()=>showGate("The workspace could not be opened securely. Reload to retry.",false,true));
