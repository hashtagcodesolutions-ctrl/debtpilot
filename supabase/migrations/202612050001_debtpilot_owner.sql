begin;
create schema debtpilot_private;
revoke all on schema debtpilot_private from public, anon, authenticated;
create table debtpilot_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
alter table debtpilot_private.owner enable row level security;
revoke all on debtpilot_private.owner from public, anon, authenticated;
create function public.debtpilot_is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from debtpilot_private.owner
    where user_id = (select auth.uid())
  )
  and coalesce((select auth.jwt()) ->> 'is_anonymous', 'true') = 'false';
$$;
revoke all on function public.debtpilot_is_owner() from public, anon, authenticated;
grant execute on function public.debtpilot_is_owner() to authenticated;
create policy debtpilot_require_owner on public.debtpilot_workspaces
as restrictive for all to authenticated
using ((select public.debtpilot_is_owner()))
with check ((select public.debtpilot_is_owner()));
commit;
