import {readFileSync,writeFileSync,mkdirSync,readdirSync,copyFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const w=x=>new URL(x,import.meta.url);
mkdirSync(w("./dist/"),{recursive:true});
for(const f of readdirSync(w("./web/")))copyFileSync(w("./web/"+f),w("./dist/"+f));
for(const name of ["engine","personal"]){
 const ts=readFileSync(w("./src/"+name+".ts"),"utf8");
 writeFileSync(w("./dist/"+name+".js"),stripTypeScriptTypes(ts).replaceAll('./engine.ts','./engine.js'));
}


const url=process.env.SUPABASE_URL??"", key=process.env.SUPABASE_PUBLISHABLE_KEY??"";
const origin=(process.env.DEBTPILOT_ORIGIN||(process.env.CONTEXT==="production" ? process.env.URL : "")||"").replace(/\/$/,"");
const required=process.env.DEBTPILOT_REQUIRE_CONFIG==="true" || process.env.CONTEXT==="production";
if(required&&(!url||!key||!origin))throw new Error("Production requires SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and DEBTPILOT_ORIGIN.");
if(url&&!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))throw new Error("Only the exact hosted Supabase HTTPS project URL can be used.");
if(key&&!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw new Error("Use the Supabase publishable key (never a secret or service-role key).");
if(origin&&(!/^https:\/\/[a-z0-9][a-z0-9.-]+$/.test(origin)||new URL(origin).origin!==origin))throw new Error("Use the exact HTTPS production origin without a trailing slash.");
const version=JSON.parse(readFileSync(w("./package.json"),"utf8")).version;
const commit=(process.env.COMMIT_REF??process.env.GITHUB_SHA??"").match(/^[0-9a-f]{7,64}$/i)?.[0]?.slice(0,10);
const mode=process.env.DEBTPILOT_DEMO_MODE??"false";
if(!["true","false"].includes(mode))throw new Error("DEBTPILOT_DEMO_MODE must be true or false.");
const demoOnly=mode==="true" && process.env.CONTEXT==="production";
const config={url:demoOnly?"":url,key:demoOnly?"":key,origin,demoOnly,version:"v"+version+(commit?" · "+commit:"")};
writeFileSync(w("./dist/deploy-config.js"),"export const deployment = "+JSON.stringify(config)+";\n");
const {build}=await import("esbuild");
await build({entryPoints:["dist/cloud-bootstrap.js"], outfile:"dist/cloud-bootstrap.bundle.js", bundle:true,
 format:"esm", platform:"browser", target:["es2022"], minify:true,
 external:["./app.js","./engine.js"]});
writeFileSync(w("./dist/index.html"),readFileSync(w("./dist/index.html"),"utf8").replace("./cloud-bootstrap.js","./cloud-bootstrap.bundle.js"));

// Keep cloud configuration and CSP in one build, for both Git and manual Netlify releases.
const headers=`/*
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'${url&&!demoOnly?" "+url:""}; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Robots-Tag: noindex, nofollow
/
  Cache-Control: no-cache, max-age=0, must-revalidate
/index.html
  Cache-Control: no-cache, max-age=0, must-revalidate
/*.js
  Cache-Control: public, max-age=0, must-revalidate
/app.css
  Cache-Control: public, max-age=0, must-revalidate
`;
writeFileSync(w("./dist/_headers"),headers);
