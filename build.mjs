import {readFileSync,writeFileSync,mkdirSync,readdirSync,copyFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const w=x=>new URL(x,import.meta.url);
mkdirSync(w("./dist/"),{recursive:true});
for(const f of readdirSync(w("./web/")))copyFileSync(w("./web/"+f),w("./dist/"+f));
for(const name of ["engine","personal"]){
 const ts=readFileSync(w("./src/"+name+".ts"),"utf8");
 writeFileSync(w("./dist/"+name+".js"),stripTypeScriptTypes(ts).replaceAll('./engine.ts','./engine.js'));
}
