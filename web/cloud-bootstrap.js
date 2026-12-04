import {createClient} from "@supabase/supabase-js";
import {deployment} from "./deploy-config.js";
import {actual} from "./engine.js";

const shell=document.getElementById("product");
const gate=document.getElementById("auth-gate");
const status=document.getElementById("auth-status");
const google=document.getElementById("google");
const close=document.getElementById("sign-out");
const version=document.getElementById("release-version");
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
function showGate(text,allowGoogle=false,allowReload=false){
 hardHide();
 status.textContent=text;
 google.hidden=!allowGoogle;
 reload.hidden=!allowReload;
}

async function start(){
 if(!deployment.url||!deployment.key){
  showGate("This release is not connected to Supabase. No financial data can be entered.",false,false);
  return;
 }
 if(deployment.origin&&location.origin!==deployment.origin){
  showGate("Use the published DebtPilot address to sign in. Preview logins are disabled.");
  const a=document.createElement("a");a.textContent="Open published DebtPilot";a.href=deployment.origin+"/";status.append(" ",a);return;
 }
 const client=createClient(deployment.url,deployment.key,{auth:{flowType:"pkce",detectSessionInUrl:true,persistSession:true,autoRefreshToken:true,storageKey:"debtpilot-google-session-v1"}});
 let active="",revision=0,busy=false;
 let removed=false;
 google.onclick=async()=>{
  google.disabled=true;
  const {error}=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+"/",scopes:"openid email profile"}});
  if(error){status.textContent="Google sign-in could not start. Try again.";google.disabled=false;}
 };
 const signout=async()=>{
  active="";removed=true;window.releaseVault=undefined;
  showGate("Signing out…",false,false);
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
 const callback=new URL(location.href);
 if(callback.searchParams.has("error")||new URLSearchParams(callback.hash.slice(1)).has("error")){
  history.replaceState(null,"",location.pathname);
  showGate("Google sign-in was not completed. Try again with an approved account.",true);
  return;
 }
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user){showGate("Sign in to open your private workspace.",true);return;}
 const id=user.id;active=id;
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
start().catch(()=>showGate("The workspace could not be opened securely. Reload to retry.",false,true));
