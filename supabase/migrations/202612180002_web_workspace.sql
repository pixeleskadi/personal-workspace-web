create schema if not exists workspace_experiment_private;
revoke all on schema workspace_experiment_private from public, anon, authenticated;

create table workspace_experiment_private.administrator (
  fixed boolean primary key default true check (fixed),
  account_id uuid not null unique references auth.users(id) on delete restrict
);
alter table workspace_experiment_private.administrator enable row level security;
revoke all on workspace_experiment_private.administrator from public, anon, authenticated;

create function public.web_workspace_is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from workspace_experiment_private.administrator a
    join auth.users u on u.id = a.account_id
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.web_workspace_is_admin() from public, anon, authenticated;
grant execute on function public.web_workspace_is_admin() to authenticated;

create function public.web_workspace_members()
returns table(account_id uuid, email text, joined_at timestamptz, is_admin boolean)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text, u.created_at, a.account_id is not null
  from auth.users u
  left join workspace_experiment_private.administrator a on a.account_id = u.id
  where (select public.web_workspace_is_admin()) and u.email_confirmed_at is not null
  order by u.created_at, u.id;
$$;
revoke all on function public.web_workspace_members() from public, anon, authenticated;
grant execute on function public.web_workspace_members() to authenticated;

create table public.web_workspace_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('page', 'database')),
  title text not null default 'Untitled' check (char_length(title) between 1 and 200),
  body jsonb not null default '{}' check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 2000000),
  revision integer not null default 0 check (revision >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index web_workspace_owner_updates on public.web_workspace_items(owner_id, updated_at desc);
alter table public.web_workspace_items enable row level security;
revoke all on public.web_workspace_items from public, anon, authenticated;
grant select on public.web_workspace_items to authenticated;
grant insert(kind, title, body) on public.web_workspace_items to authenticated;
grant update(title, body, archived_at) on public.web_workspace_items to authenticated;

create function workspace_experiment_private.is_verified() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null);
$$;
revoke all on function workspace_experiment_private.is_verified() from public, anon, authenticated;
grant execute on function workspace_experiment_private.is_verified() to authenticated;

create policy "Verified owners read web items" on public.web_workspace_items
  for select to authenticated using (
    owner_id = (select auth.uid()) and (select workspace_experiment_private.is_verified())
  );
create policy "Verified owners create web items" on public.web_workspace_items
  for insert to authenticated with check (
    owner_id = (select auth.uid()) and (select workspace_experiment_private.is_verified())
  );
create policy "Verified owners update web items" on public.web_workspace_items
  for update to authenticated using (
    owner_id = (select auth.uid()) and (select workspace_experiment_private.is_verified())
  ) with check (
    owner_id = (select auth.uid()) and (select workspace_experiment_private.is_verified())
  );

create function workspace_experiment_private.touch_item() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function workspace_experiment_private.touch_item() from public, anon, authenticated;
create trigger web_workspace_touch before update on public.web_workspace_items
for each row execute function workspace_experiment_private.touch_item();
