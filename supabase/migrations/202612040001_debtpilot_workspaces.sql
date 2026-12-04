begin;
create table public.debtpilot_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload @> '{"version":1,"sample":false}'::jsonb
    and payload ?& array['loans','scheduled','entries','baseDate','opening','floor','buffer','reserveDays']
    and jsonb_typeof(payload -> 'loans') = 'array'
    and jsonb_typeof(payload -> 'scheduled') = 'array'
    and jsonb_typeof(payload -> 'entries') = 'array'
    and octet_length(payload::text) <= 2000000
  )
);
alter table public.debtpilot_workspaces enable row level security;
alter table public.debtpilot_workspaces force row level security;
revoke all on public.debtpilot_workspaces from public, anon, authenticated;
grant select, insert on public.debtpilot_workspaces to authenticated;
grant update (revision,payload) on public.debtpilot_workspaces to authenticated;
create policy debtpilot_read_own on public.debtpilot_workspaces for select to authenticated using ((select auth.uid()) = user_id);
create policy debtpilot_insert_own on public.debtpilot_workspaces for insert to authenticated with check ((select auth.uid()) = user_id);
create policy debtpilot_update_own on public.debtpilot_workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
