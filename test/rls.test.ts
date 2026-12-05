import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("Postgres isolation: anonymous denied; two users cannot read, insert or write each other's workspace",async()=>{
 const db=new PGlite();
 const a="9da9327f-5e15-43c5-be02-a5cef6322bb1",b="9da9327f-5e15-43c5-be02-a5cef6322bb2";
 const payload=JSON.stringify({version:1,sample:false,loans:[],scheduled:[],entries:[],opening:"0",baseDate:"2026-12-04",floor:"0",buffer:"0",reserveDays:0});
 try {
  await db.exec(`create schema auth;
    create role anon; create role authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table auth.users (id uuid primary key);
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${a}'),('${b}');`);
  await db.exec(await readFile(new URL("../supabase/migrations/202612040001_debtpilot_workspaces.sql",import.meta.url),"utf8"));
  const use=async(id:string)=>{await db.exec("reset role; set role authenticated");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  const insert=(id:string)=>db.query("insert into public.debtpilot_workspaces(user_id,payload) values ($1,$2::jsonb)",[id,payload]);
  await db.exec("set role anon");await assert.rejects(db.query("select * from public.debtpilot_workspaces"),/permission denied/);
  await use(a);
  await assert.rejects(insert(b),/row-level security/);
  await insert(a);
  await assert.rejects(db.query("update public.debtpilot_workspaces set user_id=$1",[b]),/permission denied/);
  await use(b);
  await insert(b);
  assert.deepEqual((await db.query("select user_id from public.debtpilot_workspaces")).rows,[{user_id:b}]);
  assert.equal((await db.query("update public.debtpilot_workspaces set revision=2 where user_id=$1 returning revision",[a])).rows.length,0);
  assert.deepEqual((await db.query("update public.debtpilot_workspaces set revision=2 where user_id=$1 and revision=1 returning revision",[b])).rows,[{revision:2}]);
  assert.deepEqual((await db.query("update public.debtpilot_workspaces set revision=2 where user_id=$1 and revision=1 returning revision",[b])).rows,[]);
  await assert.rejects(db.query("delete from public.debtpilot_workspaces"),/permission denied/);
 }finally{await db.close();}
});

test("owner restriction fails closed and denies other confirmed or anonymous sessions", async()=>{
 const db=new PGlite();
 const a="9da9327f-5e15-43c5-be02-a5cef6322bb1",b="9da9327f-5e15-43c5-be02-a5cef6322bb2";
 const payload=JSON.stringify({version:1,sample:false,loans:[],scheduled:[],entries:[],opening:"0",baseDate:"2026-12-05",floor:"0",buffer:"0",reserveDays:0});
 try{
  await db.exec(`create schema auth;
    create role anon;create role authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
    create table auth.users(id uuid primary key);
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${a}'),('${b}');`);
  for(const migration of ["202612040001_debtpilot_workspaces","202612050001_debtpilot_owner"]){
   await db.exec(await readFile(new URL("../supabase/migrations/"+migration+".sql",import.meta.url),"utf8"));
  }
  const use=async(id:string,anon:boolean)=>{await db.exec("reset role;set role authenticated");await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({is_anonymous:anon})]);};
  const insert=(id:string)=>db.query("insert into public.debtpilot_workspaces(user_id,payload) values ($1,$2::jsonb)",[id,payload]);
  await db.exec("set role anon");
  await assert.rejects(db.query("select public.debtpilot_is_owner()"),/permission denied/);
  await use(a,false);
  await assert.rejects(insert(a),/row-level security/);
  await db.exec("reset role");
  await db.query("insert into debtpilot_private.owner(user_id) values ($1)",[a]);
  await use(a,false);
  await insert(a);
  assert.deepEqual((await db.query("update public.debtpilot_workspaces set revision=2 returning revision")).rows,[{revision:2}]);
  for(const [id,anon] of [[b,false],[a,true]] as const){
   await use(id,anon);
   assert.deepEqual((await db.query("select user_id from public.debtpilot_workspaces")).rows,[]);
   assert.deepEqual((await db.query("update public.debtpilot_workspaces set revision=3 returning revision")).rows,[]);
   await assert.rejects(insert(id),/row-level security/);
   await assert.rejects(db.query("select * from debtpilot_private.owner"),/permission denied/);
  }
  await use(a,false);
  assert.deepEqual((await db.query("select user_id,revision from public.debtpilot_workspaces")).rows,[{user_id:a,revision:2}]);
 }finally{await db.close();}
});
